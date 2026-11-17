import {createHash} from 'node:crypto';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {AccessError, accessFailure} from '@/lib/security/access';
import {privateHeaders, readJson} from '@/lib/security/http';
import {previewBlockedResponse, previewRuntime} from '@/lib/security/preview-write-policy';
import {isUuid} from '@/lib/security/policy';
import {passportReaderService} from '@/lib/passport-reader/server';
import {validateVisaPdfBytes} from '@/lib/okala-visa/notice-pdf';
import {ownerPilotOrigin} from '@/lib/security/owner-pilot';
import {FLIGHT_TICKET_BUCKET, FLIGHT_TICKET_LIMIT, flightTicketFolder, validAirport, validFlightFileName, validFlightKey} from '@/lib/ksa-work/flight-ticket';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

type Actor = Awaited<ReturnType<typeof requireMasterOwner>>;
type Flight = {key: string; locked: boolean; revision: number; ticketPath: string | null; ticketName: string | null};

async function currentFlight(actor: Actor, key: unknown): Promise<Flight> {
  if (!validFlightKey(key)) throw new AccessError(400, 'INVALID_FLIGHT_KEY');
  const {data, error} = await actor.supabase.rpc('alislah_ksa_work_read');
  if (error || data?.company !== 'alislah' || data?.country !== 'Saudi Arabia' || !Array.isArray(data.flights)) {
    throw new AccessError(error?.code === '42501' ? 403 : 503, 'FLIGHT_DATA_UNAVAILABLE');
  }
  const row = data.flights.find((item: Flight) => item.key === key);
  if (!row) throw new AccessError(404, 'FLIGHT_NOT_FOUND');
  return row;
}

function storageLink(url: string, path: string, mode: 'upload/sign' | 'sign') {
  const link = new URL(url);
  if (link.origin !== ownerPilotOrigin || link.username || link.password || link.hash ||
      link.pathname !== '/storage/v1/object/' + mode + '/' + FLIGHT_TICKET_BUCKET + '/' + path ||
      !link.searchParams.get('token')) throw new AccessError(503, 'FLIGHT_STORAGE_UNAVAILABLE');
  return link.toString();
}

export async function GET(request: Request) {
  try {
    const actor = await requireMasterOwner(request);
    const row = await currentFlight(actor, new URL(request.url).searchParams.get('key'));
    const folder = flightTicketFolder(row.key) + '/';
    const id = row.ticketPath?.startsWith(folder) ? row.ticketPath.slice(folder.length) : '';
    if (!row.ticketPath || !id.endsWith('.pdf') || !isUuid(id.slice(0, -4))) throw new AccessError(404, 'TICKET_NOT_FOUND');
    const storage = passportReaderService().storage.from(FLIGHT_TICKET_BUCKET);
    const {data, error} = await storage.createSignedUrl(row.ticketPath, 60);
    if (error || !data?.signedUrl) throw new AccessError(503, 'FLIGHT_STORAGE_UNAVAILABLE');
    return new Response(null, {status: 302, headers: {...privateHeaders, Location: storageLink(data.signedUrl, row.ticketPath, 'sign')}});
  } catch (error) { return accessFailure(error); }
}

async function saveAssignment(actor: Actor, requestId: string, input: Record<string, unknown>) {
  const {data, error} = await actor.supabase.rpc('alislah_ksa_work_save', {
    p_request_id: requestId, p_action: 'assign', p_input: input,
  });
  if (error || data?.ok !== true) {
    const status = error?.code === '42501' ? 403 : error?.code === '22023' ? 400 :
      ['P0001', '23505', '40001', 'PT409'].includes(error?.code ?? '') ? 409 : 503;
    throw new AccessError(status, status === 409 ? 'FLIGHT_CHANGED' : 'FLIGHT_ASSIGNMENT_UNCONFIRMED');
  }
}

export async function POST(request: Request) {
  if (previewRuntime(process.env) || process.env.VERCEL_ENV === 'preview') return previewBlockedResponse();
  try {
    const actor = await requireMasterOwner(request);
    const body = await readJson(request, 4096);
    const {phase, key, requestId, name, size, sha256, representative, flightAt, revision, arrivalAt, departureAirport, arrivalAirport} = body;
    if ((phase !== 'prepare' && phase !== 'finish') || !validFlightKey(key) || !isUuid(requestId) ||
        !validFlightFileName(name) || !Number.isSafeInteger(size) || Number(size) < 1 || Number(size) > FLIGHT_TICKET_LIMIT ||
        typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sha256) || !Number.isSafeInteger(revision) ||
        typeof representative !== 'string' || !representative.trim() || representative.length > 160 ||
        typeof flightAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(flightAt) ||
        !Number.isFinite(Date.parse(flightAt)) || !validAirport(departureAirport) || !validAirport(arrivalAirport) ||
        typeof arrivalAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(arrivalAt) ||
        !Number.isFinite(Date.parse(arrivalAt)) || Date.parse(arrivalAt) <= Date.parse(flightAt)) throw new AccessError(400, 'INVALID_FLIGHT_INPUT');

    const row = await currentFlight(actor, key);
    const finalPath = flightTicketFolder(key) + '/' + requestId + '.pdf';
    const input = {key, revision, representative, flightAt, arrivalAt, departureAirport, arrivalAirport, ticketName: name, ticketPath: finalPath};
    if (row.ticketPath === finalPath) {
      // Revalidate exactly the original accounting input under its idempotency key.
      await saveAssignment(actor, requestId, input);
      return Response.json({ok:true, assigned:true}, {headers:privateHeaders});
    }
    if (row.locked || row.revision !== revision) throw new AccessError(409, 'FLIGHT_CHANGED');
    const staged = 'incoming/' + actor.user.id + '/' + finalPath;
    const files = passportReaderService().storage.from(FLIGHT_TICKET_BUCKET);
    if (phase === 'prepare') {
      const signed = await files.createSignedUploadUrl(staged, {upsert:false});
      if (signed.error || !signed.data?.signedUrl) throw new AccessError(503, 'FLIGHT_STORAGE_UNAVAILABLE');
      return Response.json({uploadUrl:storageLink(signed.data.signedUrl, staged, 'upload/sign')}, {headers:privateHeaders});
    }

    const file = await files.download(staged);
    if (file.error || !file.data) throw new AccessError(409, 'TICKET_UPLOAD_INCOMPLETE');
    const bytes = new Uint8Array(await file.data.arrayBuffer());
    const hash = (v: Uint8Array) => createHash('sha256').update(v).digest('hex');
    if (bytes.length !== size || hash(bytes) !== sha256) throw new AccessError(409, 'TICKET_UPLOAD_MISMATCH');
    try { await validateVisaPdfBytes(bytes, size as number); }
    catch {
      await files.remove([staged]);
      throw new AccessError(422, 'INVALID_TICKET_PDF');
    }

    // Only validated PDFs get an assignable path. End users never receive an upload token for this path.
    const put = await files.upload(finalPath, bytes, {contentType:'application/pdf', upsert:false});
    if (put.error) {
      const existing = await files.download(finalPath);
      if (existing.error || !existing.data || existing.data.size !== size ||
          hash(new Uint8Array(await existing.data.arrayBuffer())) !== sha256) throw new AccessError(409, 'TICKET_UPLOAD_MISMATCH');
    }
    try {
      await saveAssignment(actor, requestId, input);
    } catch (error) {
      // Only a definitive database rejection permits cleanup; preserve retryability if the outcome is unknown.
      if (error instanceof AccessError && [400,403,409].includes(error.status)) {
        const fresh = await currentFlight(actor, key);
        if (fresh.ticketPath !== finalPath) await files.remove([finalPath, staged]);
      }
      throw error;
    }
    await files.remove([staged]);
    return Response.json({ok:true, assigned:true}, {headers:privateHeaders});
  } catch (error) { return accessFailure(error); }
}
