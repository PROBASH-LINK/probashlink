import 'server-only';
import {createHash} from 'node:crypto';
import {AccessError, accessFailure} from '@/lib/security/access';
import {privateHeaders, readJson} from '@/lib/security/http';
import {isUuid, sameOrigin} from '@/lib/security/policy';
import {ownerPilotOrigin} from '@/lib/security/owner-pilot';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {authConfiguration} from '@/lib/security/auth-config';
import {passportReaderService} from '@/lib/passport-reader/server';
import {validateVisaPdfBytes} from '@/lib/okala-visa/notice-pdf';
import {validateOkalaImageBytes} from '@/lib/okala-visa/image-validation';

type ProofKind = 'payment' | 'iqama' | 'kafala';
type ProofPolicy = {
  kind: ProofKind;
  bucket: string;
  collection: 'payments' | 'evidence';
  linkedPath: string;
  nameField:string;
  pathField:string;
  inputFields:string[];
};
const policies:Record<ProofKind,ProofPolicy> = {
  payment:{kind:'payment',bucket:'alislah-ksa-payment-slips',collection:'payments',linkedPath:'slipPath',nameField:'slipName',pathField:'slipPath',inputFields:['name','amount','date','method','note','expectedDue']},
  iqama:{kind:'iqama',bucket:'alislah-ksa-passenger-evidence',collection:'evidence',linkedPath:'path',nameField:'evidenceName',pathField:'evidencePath',inputFields:['key','revision','iqama']},
  kafala:{kind:'kafala',bucket:'alislah-ksa-passenger-evidence',collection:'evidence',linkedPath:'path',nameField:'evidenceName',pathField:'evidencePath',inputFields:['key','revision','providerConfirmed','confirmationNote']},
};
const limit = 10 * 1024 * 1024;
const extensions: Record<string, string> = {'image/png':'png', 'image/jpeg':'jpg', 'application/pdf':'pdf'};

function storage(bucket:string) {return passportReaderService().storage.from(bucket);}

async function verifiedBytes(bucket:string, path: string, mime: string, expected?: {size: number; hash: string}) {
  const {data, error} = await storage(bucket).download(path);
  if (error || !data || !data.size || data.size > limit) throw new AccessError(404, 'SLIP_UNAVAILABLE');
  const bytes = new Uint8Array(await data.arrayBuffer());
  if (expected && (bytes.length !== expected.size || createHash('sha256').update(bytes).digest('hex') !== expected.hash)) {
    throw new AccessError(409, 'SLIP_CHANGED');
  }
  try {
    if (mime === 'application/pdf') await validateVisaPdfBytes(bytes, bytes.length);
    else await validateOkalaImageBytes(bytes, mime, bytes.length);
  } catch {
    throw new AccessError(422, 'INVALID_SLIP');
  }
  return bytes;
}

export async function postKsaDocument(request: Request, kind:ProofKind) {
  try {
    if (!sameOrigin(request)) throw new AccessError(403, 'ORIGIN_REQUIRED');
    if (previewRuntime(process.env) || process.env.VERCEL_ENV==='preview' || (await authConfiguration()).preview) throw new AccessError(403, 'PREVIEW_READ_ONLY');
    const actor = await requireMasterOwner(request);
    const policy=policies[kind];
    const b = await readJson(request, 8192);
    if (!isUuid(b.requestId) || typeof b.mime !== 'string' || !Object.hasOwn(extensions, b.mime) ||
      typeof b.size !== 'number' || !Number.isSafeInteger(b.size) || b.size < 1 || b.size > limit ||
      typeof b.hash !== 'string' || !/^[a-f0-9]{64}$/.test(b.hash) ||
      !['prepare','verify'].includes(String(b.stage))) throw new AccessError(422, 'INVALID_SLIP');
    const path = `alislah/${actor.user.id}/${b.requestId}.${extensions[b.mime]}`;
    const files = storage(policy.bucket);
    const staged = 'incoming/' + path;
    const exists = async (target:string) => {
      const entry = await files.exists(target);
      const failure = entry.error as {status?:number;statusCode?:string;originalError?:{status?:number}} | null;
      const missing = entry.data === false && ['400','404'].includes(String(failure?.status ?? failure?.statusCode ?? failure?.originalError?.status));
      if (typeof entry.data !== 'boolean' || (failure && !missing)) throw new AccessError(503,'SLIP_STORAGE_UNAVAILABLE');
      return entry.data;
    };
    if (b.stage === 'prepare') {
      if (await exists(path) || await exists(staged)) return Response.json({uploadPath:staged,token:null}, {headers:privateHeaders});
      const signed = await files.createSignedUploadUrl(staged, {upsert:false});
      if (signed.error || signed.data.path !== staged || !signed.data.token) throw new AccessError(503, 'SLIP_UPLOAD_UNAVAILABLE');
      return Response.json({uploadPath:staged,token:signed.data.token}, {headers:privateHeaders});
    }

    const expected = {size:b.size, hash:b.hash};
    const payment = kind==='payment' ? b.payment : b.input;
    if (!payment || typeof payment !== 'object' || Array.isArray(payment) || typeof b.slipName !== 'string' ||
        !b.slipName.trim() || b.slipName.length>200 || /[\x00-\x1f\x7f/\\]/.test(b.slipName)) throw new AccessError(422,'INVALID_PAYMENT');
    const input = payment as Record<string,unknown>;
    if (Object.keys(input).some(key=>!policy.inputFields.includes(key))) throw new AccessError(400,'INVALID_PAYMENT');
    if (await exists(path)) {
      await verifiedBytes(policy.bucket,path,b.mime,expected);
    } else {
      let bytes: Uint8Array;
      try {bytes = await verifiedBytes(policy.bucket,staged,b.mime,expected);}
      catch (cause) {if (cause instanceof AccessError && cause.status===422) await files.remove([staged]);throw cause;}
      const stored = await files.upload(path,bytes,{contentType:b.mime,upsert:false});
      if (stored.error) await verifiedBytes(policy.bucket,path,b.mime,expected);
    }
    const result = await actor.supabase.rpc('alislah_ksa_work_save',{
      p_request_id:b.requestId,p_action:kind,p_input:{...input,[policy.nameField]:b.slipName,[policy.pathField]:path},
    });
    if (result.error || result.data?.ok!==true) {
      const definitive = ['42501','22023','PT409','23505','PT404','23514'].includes(result.error?.code ?? '');
      // A concurrent retry may already be committing the validated object. Never remove a
      // final path on an uncertain outcome; the signed-view endpoint requires a ledger link.
      if (definitive) await files.remove([staged]);
      throw new AccessError(definitive?409:503,definitive?'PAYMENT_CHANGED':'PAYMENT_UNCONFIRMED');
    }
    await files.remove([staged]);
    return Response.json({ok:true}, {headers:privateHeaders});
  } catch (error) {return accessFailure(error);}
}

export async function getKsaDocument(request: Request, kind:ProofKind) {
  try {
    const actor = await requireMasterOwner(request);
    const policy=policies[kind];
    const path = new URL(request.url).searchParams.get('path') ?? '';
    const [company,actorId,fileName,...rest] = path.split('/');
    const [requestId,extension,...extra] = (fileName ?? '').split('.');
    const mime = ({jpg:'image/jpeg', jpeg:'image/jpeg', png:'image/png', pdf:'application/pdf'} as Record<string,string>)[extension];
    if (company !== 'alislah' || !isUuid(actorId) || !isUuid(requestId) || !mime || rest.length || extra.length) throw new AccessError(404,'SLIP_UNAVAILABLE');
    const {data,error} = await actor.supabase.rpc('alislah_ksa_work_read');
    if (error || data?.company !== 'alislah' || !Array.isArray(data[policy.collection])) throw new AccessError(403,'LEDGER_ACCESS_REQUIRED');
    if (!data[policy.collection].some((row:Record<string,unknown>)=>row[policy.linkedPath]===path && (kind==='payment'||row.kind===kind))) throw new AccessError(404,'SLIP_UNAVAILABLE');
    const signed = await storage(policy.bucket).createSignedUrl(path, 60);
    if (signed.error || !signed.data.signedUrl) throw new AccessError(503,'SLIP_UNAVAILABLE');
    const url=new URL(signed.data.signedUrl);
    if (url.origin!==ownerPilotOrigin || url.pathname!=='/storage/v1/object/sign/'+policy.bucket+'/'+path || !url.searchParams.get('token') || url.username || url.password || url.hash) throw new AccessError(503,'SLIP_UNAVAILABLE');
    return new Response(null,{status:302,headers:{...privateHeaders,Location:url.toString()}});
  } catch (error) {return accessFailure(error);}
}
