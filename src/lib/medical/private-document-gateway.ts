import 'server-only';
import { createHash } from 'node:crypto';
import { scanMedicalBytes } from './private-document-scanner';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AccessError } from '@/lib/security/access';
import { isUuid } from '@/lib/security/policy';
import { privateHeaders, readBody, readJson } from '@/lib/security/http';
import { requiredDocumentKinds, type DocumentKind } from './task';
import { maxMedicalDocumentBytes, validateMedicalDocument } from './document-validation';

const bucket = 'medical-collection-private';

function denied(): never { throw new AccessError(403, 'MEDICAL_DOCUMENT_DENIED'); }
function unavailable(): never { throw new AccessError(503, 'MEDICAL_DOCUMENT_UNAVAILABLE'); }
function invalid(): never { throw new AccessError(400, 'INVALID_MEDICAL_DOCUMENT'); }
function uuid(value: unknown) { return isUuid(value) ? value.toLowerCase() : invalid(); }
function slot(value: unknown) {
  return requiredDocumentKinds.includes(value as DocumentKind) ? value as DocumentKind : invalid();
}
function revision(value: unknown) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value < 2147483647 ? value : invalid();
}
function hash(bytes: Uint8Array) { return createHash('sha256').update(bytes).digest('hex'); }
function safeResult(value: unknown) {
  return Response.json(value, { headers: privateHeaders });
}

// This adapter accepts only a separately provisioned disposable local Supabase.
// The existing dashboard, local fixture cookie and production service keys cannot enable it.
export function documentConnections(request: Request) {
  const origin = new URL(request.url);
  const url = process.env.MEDICAL_DISPOSABLE_SUPABASE_URL ?? '';
  if (process.env.NODE_ENV !== 'development' || process.env.APP_ENV !== 'medical-disposable' ||
      process.env.MEDICAL_DISPOSABLE_DOCUMENTS !== '1' || process.env.VERCEL ||
      process.env.PROBASHLINK_LOCAL_READ_ONLY === 'true' ||
      !['http://localhost:3028','http://127.0.0.1:3028'].includes(origin.origin) ||
      request.headers.get('host') !== '127.0.0.1:3028' || !/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(url))
    throw new AccessError(404, 'NOT_FOUND');
  if (request.headers.get('origin') !== 'http://127.0.0.1:3028') denied();
  const token = request.headers.get('authorization');
  if (!token || !/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) denied();
  const pub = process.env.MEDICAL_DISPOSABLE_PUBLISHABLE_KEY;
  const broker = process.env.MEDICAL_DISPOSABLE_STORAGE_SERVICE_KEY;
  if (!pub || !broker) unavailable();
  const auth = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
  const localFetch: typeof fetch = (input, init) => fetch(input, {...init, redirect:'error'});
  return { caller: createClient(url, pub, { auth, global: { fetch:localFetch, headers: { Authorization: token } } }),
    broker: createClient(url, broker, { auth, global:{fetch:localFetch} }) };
}

async function rpc(client: SupabaseClient, name: string, params: Record<string,unknown>) {
  const { data,error } = await client.rpc(name, params);
  if (error) {
    if (error.code === '42501' || error.code === 'P0002') denied();
    if (error.code === '40001' || error.code === '23505') throw new AccessError(409,'DOCUMENT_REVISION_CONFLICT');
    if (error.code === '23514' || error.code.startsWith('22')) invalid();
    unavailable();
  }
  return data;
}

// A raw upload carries exact digest/size so authorization precedes reading the body.
// Storage keys are server-generated UUIDs. No client controls a bucket or object URL.
export async function handleMedicalDocument(request: Request, clients: ReturnType<typeof documentConnections>,
  scanner: typeof scanMedicalBytes = scanMedicalBytes): Promise<Response> {
  const {caller,broker} = clients;
  if (request.method === 'PUT') {
    const header = (name: string) => request.headers.get('x-medical-'+name);
    const k = slot(header('slot')); const source = header('source');
    const sizeText = header('size'), baseText = header('base');
    if (!sizeText || !/^[1-9]\d{0,6}$/.test(sizeText) || Number(sizeText)>maxMedicalDocumentBytes ||
        !baseText || !/^\d{1,10}$/.test(baseText)) invalid();
    const digest = header('sha256'), mime = request.headers.get('content-type') ?? '';
    const extensions: Record<string,string> = {'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf'};
    if (!digest || !/^[a-f0-9]{64}$/.test(digest) || !Object.hasOwn(extensions,mime)) invalid();
    const cap = header('capture');
    if (k==='guided_camera_photo' ? !['camera','gallery'].includes(source ?? '') : source!=='upload') invalid();
    if ((source==='camera')!==Boolean(cap)) invalid();
    const id = uuid(await rpc(caller,'medical_storage_reserve', {
      c: header('company'), o: uuid(header('order')), k, b: revision(Number(baseText)), src: source,
      cap: cap ? uuid(cap) : null, mt: mime, n:Number(sizeText), h:digest, req:uuid(header('request')),
    }));
    const bytes = await readBody(request,Number(sizeText));
    if (bytes.length!==Number(sizeText) || hash(bytes)!==digest) invalid();
    const file = await validateMedicalDocument(k,bytes,{name:'document.'+extensions[mime],mimeType:mime,
      guidedSource: source==='camera' ? 'camera' : source==='gallery' ? 'gallery' : undefined});
    const objects = broker.storage.from(bucket);
    const {error} = await objects.upload(id,bytes,{contentType:mime,upsert:false});
    if (error) {
      const {data,error:readError} = await objects.download(id);
      if (readError || !data || data.size!==bytes.length || hash(new Uint8Array(await data.arrayBuffer()))!==digest) unavailable();
    }
    const verdict = file.disposition==='quarantined' ? 'quarantined' : await scanner(bytes);
    if (verdict !== 'clean' && verdict !== 'quarantined') unavailable();
    await rpc(broker,'medical_storage_screen',{did:id,h:digest,result:verdict});
    const result = await rpc(caller,'medical_storage_finish',{did:id});
    if (result!==verdict) unavailable();
    return safeResult({revision:Number(baseText)+1, screening:result});
  }
  const action = await readJson(request,2048);
  if (action.action==='release') {
    const released=await rpc(caller,'medical_storage_release',{c:action.company,o:uuid(action.orderId),
      k:slot(action.slot),rev:revision(action.revision)});
    if(released!==true) unavailable();
    return safeResult({released:true});
  }
  if (action.action==='camera' || action.action==='ticket') {
    const params = {c:action.company,o:uuid(action.orderId)};
    const token = action.action==='camera'
      ? await rpc(caller,'medical_storage_capture',{...params,b:revision(action.base)})
      : await rpc(caller,'medical_storage_ticket',{...params,k:slot(action.slot),rev:revision(action.revision)});
    return safeResult({token:uuid(token)});
  }
  if (action.action!=='read') invalid();
  const token = uuid(action.token);
  const file = await rpc(caller,'medical_storage_open',{token,redeem:false});
  if (!file || !isUuid(file.id) || typeof file.digest!=='string' || !/^[a-f0-9]{64}$/.test(file.digest) ||
    !Number.isSafeInteger(file.bytes) || file.bytes<1 || file.bytes>maxMedicalDocumentBytes ||
    !['application/pdf','image/jpeg','image/png','image/webp'].includes(file.mime)) unavailable();
  const {data,error} = await broker.storage.from(bucket).download(file.id);
  if (error || !data || data.size!==file.bytes) unavailable();
  const contents = await data.arrayBuffer();
  if (hash(new Uint8Array(contents))!==file.digest) unavailable();
  const final = await rpc(caller,'medical_storage_open',{token,redeem:true});
  if (final?.id!==file.id || final.digest!==file.digest || final.mime!==file.mime || final.bytes!==file.bytes) unavailable();
  return new Response(contents,{headers:{...privateHeaders,'Content-Type':file.mime,'Content-Disposition':'attachment',
    'Content-Security-Policy':"default-src 'none'; sandbox"}});
}
