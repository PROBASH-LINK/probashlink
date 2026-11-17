import {AccessError, accessFailure} from '@/lib/security/access';
import {privateHeaders, readBody, readJson} from '@/lib/security/http';
import {financeDocumentLimit, financePassportId, financeUuid} from '@/lib/mahmuda-finance/input';
import {financeAccess, financeRead, financeCommand, financeCheckout, financeVerify, financeUpload, financeDocument} from '@/lib/mahmuda-finance/server';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;
export async function GET(request: Request) {
  try {
    const actor = await financeAccess(request), query = new URL(request.url).searchParams;
    if (query.get('view') === 'document') {
      const service = query.get('service_id'), document = query.get('document_id');
      if (!financeUuid(service) || !financeUuid(document)) throw new AccessError(400, 'INVALID_DOCUMENT');
      const file = await financeDocument(actor, service, document);
      return new Response(file.bytes as unknown as BodyInit, {headers: {...privateHeaders, 'Content-Type': file.mime, 'Content-Disposition': `attachment; filename="payment-slip-${document}.${file.extension}"`}});
    }
    if (query.has('view') && query.get('view') !== 'overview') throw new AccessError(400, 'INVALID_VIEW');
    const passport = query.get('passport_id');
    if (passport !== null && !financePassportId(passport)) throw new AccessError(400, 'INVALID_PASSPORT');
    return Response.json(await financeRead(actor, passport), {headers: privateHeaders});
  } catch (error) { return accessFailure(error); }
}
export async function POST(request: Request) {
  try {
    const actor = await financeAccess(request);
    if (request.headers.get('content-type')?.startsWith('multipart/form-data')) {
      const raw = await readBody(request, financeDocumentLimit + 100_000);
      const form = await new Response(raw as unknown as BodyInit, {headers: {'Content-Type': request.headers.get('content-type')!}}).formData();
      const service = form.get('service_id'), id = form.get('request_id'), file = form.get('file');
      if (!financeUuid(service) || !financeUuid(id) || !(file instanceof File) || file.size < 8 || file.size > financeDocumentLimit) throw new AccessError(400, 'INVALID_PAYMENT_SLIP');
      return Response.json(await financeUpload(actor, service, id, new Uint8Array(await file.arrayBuffer()), request), {headers: privateHeaders});
    }
    const input = await readJson(request, 16_384);
    if (input.action === 'checkout' || input.action === 'verify') {
      if (!financeUuid(input.serviceId)) throw new AccessError(400, 'INVALID_SERVICE');
      if (input.action === 'verify') return Response.json(await financeVerify(actor, input.serviceId, String(input.invoiceId || ''), request), {headers: privateHeaders});
      if (input.requestId !== undefined && !financeUuid(input.requestId)) throw new AccessError(400, 'INVALID_REQUEST');
      return Response.json(await financeCheckout(actor, input.serviceId, String(input.requestId || input.serviceId)), {headers: privateHeaders});
    }
    return Response.json(await financeCommand(actor, input, request), {headers: privateHeaders});
  } catch (error) { return accessFailure(error); }
}
