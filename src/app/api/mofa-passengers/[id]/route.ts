import {mofaPassengerRpc,mofaSaveRpc} from '@/lib/mofa-passengers/manual';
import {AccessError, accessFailure} from '@/lib/security/access';
import {privateHeaders, readJson} from '@/lib/security/http';
import {isUuid} from '@/lib/security/policy';
import {requireMedicalPaymentActor} from '@/lib/medical-payments/server';
import {mofaFields} from '@/lib/mofa-passengers/model';
import {mofaCall, mofaCountry, mofaDigits, mofaRecordId, mofaResponse} from '@/lib/mofa-passengers/server';
import {mofaFingerResponse} from '@/lib/mofa-passengers/finger';
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
type Context = {params: Promise<{id:string}>};
export async function GET(request: Request, {params}: Context) {try {
  const actor = await requireMedicalPaymentActor('alislah', request);
  const id = mofaRecordId((await params).id), q = new URL(request.url).searchParams;
  if ([...q.keys()].some(k => k !== 'country' || q.getAll(k).length !== 1)) throw new AccessError(400, 'INVALID_MOFA_INPUT');
  const country = mofaCountry(q.get('country'));
  const base = mofaResponse(await mofaCall(actor, mofaPassengerRpc(), {p_id:id,p_country:country}), id, country);
  return Response.json(await mofaFingerResponse(actor,base), {headers:privateHeaders});
} catch (e) {return accessFailure(e);}}
export async function POST(request: Request, {params}: Context) {try {
  if (request.headers.get('origin') !== new URL(request.url).origin) throw new AccessError(403, 'ORIGIN_DENIED');
  const actor = await requireMedicalPaymentActor('alislah', request), id = mofaRecordId((await params).id);
  const body = await readJson(request, 2048), country = mofaCountry(body.country);
  if (Object.keys(body).some(k => !['country','revision','requestId','field','value'].includes(k)) || !Number.isSafeInteger(body.revision) || Number(body.revision) < 0 || !isUuid(body.requestId) || !mofaFields.includes(body.field as typeof mofaFields[number])) throw new AccessError(400, 'INVALID_MOFA_INPUT');
  let value:string; try {value=mofaDigits(body.value);} catch {throw new AccessError(400, 'INVALID_MOFA_INPUT');}
  const result = await mofaCall(actor, mofaSaveRpc(), {p_id:id,p_country:country,p_revision:body.revision,p_request:body.requestId,p_field:body.field,p_value:value});
  return Response.json(await mofaFingerResponse(actor,mofaResponse(result,id,country)), {headers:privateHeaders});
} catch (e) {return accessFailure(e);}}
