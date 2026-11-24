import {AccessError} from '@/lib/security/access';
import {privateHeaders, readBody, readJson} from '@/lib/security/http';
import {isUuid} from '@/lib/security/policy';
import {validRequestKey} from '@/lib/medical/customer-order';
import {documentStore} from '@/lib/medical/document-store';
import {DocumentError, documentCheck, documentReviewReasons, type DocumentDecision} from '@/lib/medical/document-types';
import {maxMedicalDocumentBytes, validateMedicalDocument} from '@/lib/medical/document-validation';
import {documentRequestHost, PartnerFixtureError, requireDocumentActor} from '@/lib/medical/partner-session';
import {requiredDocumentKinds, type DocumentKind} from '@/lib/medical/task';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const maxUploadBody = maxMedicalDocumentBytes + 16 * 1024;
const json = (value: unknown) => Response.json(value, {headers: privateHeaders});

function failure(error: unknown) {
  const headers = new Headers(privateHeaders);
  if (error instanceof PartnerFixtureError || error instanceof AccessError) {
    if (error.status === 429) headers.set('Retry-After', '60');
    return Response.json({error: error.code.toLowerCase()}, {status: error.status, headers});
  }
  if (error instanceof DocumentError) {
    const statuses = {invalid_input: 400, forbidden: 403, not_found: 404, conflict: 409, revision_conflict: 409,
      capture_expired: 409, invalid_transition: 409, access_expired: 410};
    return Response.json({error: error.code}, {status: statuses[error.code], headers});
  }
  return Response.json({error:'preview_unavailable'}, {status:503, headers});
}

function exact(keys: Iterable<string>, expected: string[]) {
  const supplied = [...keys];
  documentCheck(supplied.length === expected.length && expected.every(key => supplied.includes(key)));
}
function offer(value: unknown): string {
  documentCheck(typeof value === 'string' && value.startsWith('OFFER-') && isUuid(value.slice(6)));
  return value;
}
function kindOf(value: unknown): DocumentKind {
  documentCheck(requiredDocumentKinds.includes(value as DocumentKind));
  return value as DocumentKind;
}
function version(value: unknown, minimum: number): number {
  documentCheck(typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum);
  return value;
}
function requestKey(value: unknown) {
  documentCheck(validRequestKey(value));
  return value;
}
function roleOf(value: unknown) {
  documentCheck(value === 'partner' || value === 'manager');
  return value;
}

export async function GET(request: Request) {
  try {
    documentRequestHost(request);
    const query = new URL(request.url).searchParams;
    exact(query.keys(), ['view']);
    const role = roleOf(query.get('view'));
    const actor = requireDocumentActor(request, role);
    const store = documentStore();
    return json({tasks: role === 'partner' ? store.partnerTasks(actor) : store.reviewQueue(actor)});
  } catch (error) { return failure(error); }
}

async function upload(request: Request, contentType: string) {
  const actor = requireDocumentActor(request, 'partner');
  // Bound framing as well as bytes before the native multipart decoder allocates fields.
  const match = /^multipart\/form-data\s*;\s*boundary=(?:"([\w'+.\/-]{1,70})"|([\w'+.\/-]{1,70}))$/i.exec(contentType);
  documentCheck(match);
  const bytes = await readBody(request, maxUploadBody);
  const delimiter = Buffer.from('\r\n--' + (match[1] ?? match[2]));
  const payload = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let count = 0;
  for (let index = payload.indexOf(delimiter); index >= 0; index = payload.indexOf(delimiter, index + delimiter.length)) {
    documentCheck(++count <= 7);
  }
  let form: FormData;
  try { form = await new Response(bytes,{headers:{'Content-Type':contentType}}).formData(); }
  catch { throw new DocumentError('invalid_input'); }
  documentCheck(form.get('action') === 'upload');
  const kind = kindOf(form.get('kind'));
  const fields = ['action', 'kind', 'offerId', 'expectedRevision', 'file', 'idempotencyKey'];
  if (kind === 'guided_camera_photo' && form.has('captureToken')) fields.push('captureToken');
  exact(form.keys(), fields);
  const offerId = offer(form.get('offerId'));
  const key = requestKey(form.get('idempotencyKey'));
  const suppliedRevision = form.get('expectedRevision');
  documentCheck(typeof suppliedRevision === 'string' && /^(0|[1-9]\d{0,8})$/.test(suppliedRevision));
  const revision = version(Number(suppliedRevision), 0);
  const token = form.get('captureToken');
  documentCheck(token === null || (typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token)), 'capture_expired');
  const file = form.get('file');
  documentCheck(file && typeof file !== 'string' && file.name.length <= 255 && file.type.length <= 100);
  const store = documentStore();
  store.authorizeUpload(actor, offerId, kind);
  let validated;
  try {
    validated = await validateMedicalDocument(kind, new Uint8Array(await file.arrayBuffer()), {
      name:file.name, mimeType:file.type,
      guidedSource: kind === 'guided_camera_photo' ? (token === null ? 'gallery' : 'camera') : undefined,
    });
  } catch (error) {
    if (error instanceof AccessError) {
      const current = requireDocumentActor(request, 'partner', false);
      store.recordUploadFailure(current, offerId, kind, revision, error.code.toLowerCase(), key);
    }
    throw error;
  }
  // Decoding is asynchronous. Require the still-active session and task again at the actual write.
  const current = requireDocumentActor(request, 'partner', false);
  return json({task: store.upload(current, offerId, kind, revision, token, validated, key)});
}

export async function POST(request: Request) {
  try {
    documentRequestHost(request);
    documentCheck(!new URL(request.url).search);
    const contentType = request.headers.get('content-type') ?? '';
    if (contentType.split(';')[0].trim().toLowerCase() === 'multipart/form-data') return await upload(request, contentType);
    const body = await readJson(request, 4096);
    switch (body.action) {
      case 'capture': {
        exact(Object.keys(body), ['action','offerId','idempotencyKey']);
        const actor = requireDocumentActor(request, 'partner');
        return json(documentStore().captureTicket(actor, offer(body.offerId), requestKey(body.idempotencyKey)));
      }
      case 'review': {
        exact(Object.keys(body), ['action','offerId','kind','revision','decision','reason','idempotencyKey']);
        const actor = requireDocumentActor(request, 'manager');
        documentCheck(typeof body.decision === 'string' && Object.hasOwn(documentReviewReasons, body.decision));
        const decision = body.decision as DocumentDecision;
        const reasons: readonly string[] = documentReviewReasons[decision];
        documentCheck(typeof body.reason === 'string' && reasons.includes(body.reason));
        return json({task: documentStore().review(actor, offer(body.offerId), kindOf(body.kind), version(body.revision,1),
          decision, body.reason, requestKey(body.idempotencyKey))});
      }
      case 'access': {
        exact(Object.keys(body), ['action','role','offerId','kind','revision','purpose','idempotencyKey']);
        const role = roleOf(body.role);
        const actor = requireDocumentActor(request, role);
        const purpose = role === 'partner' ? 'own_submission' : 'document_review';
        documentCheck(body.purpose === purpose, 'forbidden');
        return json(documentStore().issueRead(actor,offer(body.offerId),kindOf(body.kind),version(body.revision,1),
          purpose,requestKey(body.idempotencyKey)));
      }
      case 'read': {
        exact(Object.keys(body), ['action','role','token']);
        const actor = requireDocumentActor(request, roleOf(body.role));
        documentCheck(typeof body.token === 'string' && body.token.length > 0 && body.token.length <= 512);
        const object = documentStore().readPrivate(actor,body.token);
        const headers = new Headers(privateHeaders);
        headers.set('Content-Type', object.mime);
        headers.set('Content-Disposition', 'attachment');
        headers.set('Content-Security-Policy', "default-src 'none'; sandbox");
        return new Response(new Uint8Array(object.bytes), {headers});
      }
      default: throw new DocumentError('invalid_input');
    }
  } catch (error) { return failure(error); }
}
