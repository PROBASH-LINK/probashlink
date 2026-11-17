import { createHash } from 'node:crypto';
import { passportReaderService } from '@/lib/passport-reader/server';
import { AccessError } from '@/lib/security/access';
import { sameOrigin } from '@/lib/security/policy';
import { readBody } from '@/lib/security/http';
import { tripHeaders, tripHost } from '@/lib/ksa-work/trip-access';
import { readPickupPhotoContext } from '@/lib/ksa-work/pickup-photo-context';
import { pickupInputLimit, preparePickupImage } from '@/lib/ksa-work/pickup-photo-image';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
type Context = { params: Promise<{ token: string }> };
function failure(error: unknown) {
  return Response.json({ ok: false, error: error instanceof AccessError ? error.code : 'PICKUP_UNAVAILABLE' },
    { status: error instanceof AccessError ? error.status : 503, headers: tripHeaders });
}

export async function GET(request: Request, { params }: Context) {
  try {
    const context = await readPickupPhotoContext(request, (await params).token);
    if (!context) throw new AccessError(404, 'PICKUP_UNAVAILABLE');
    return Response.json(context, { headers: tripHeaders });
  } catch (error) { return failure(error); }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const token = (await params).token;
    if (!sameOrigin(request, tripHost)) throw new AccessError(403, 'ORIGIN_REQUIRED');
    const context = await readPickupPhotoContext(request, token);
    if (!context) throw new AccessError(404, 'PICKUP_UNAVAILABLE');
    const type = request.headers.get('content-type') || '';
    if (type.length > 300 || !/^multipart\/form-data\s*;/i.test(type)) throw new AccessError(415, 'PHOTO_REQUIRED');
    // Enforce a bounded read also when the client omitted Content-Length.
    const body = await readBody(request, pickupInputLimit + 16_384);
    let form: FormData;
    try { form = await new Response(new Blob([new Uint8Array(body)]), { headers: { 'Content-Type': type } }).formData(); }
    catch { throw new AccessError(400, 'PHOTO_REQUIRED'); }
    const file = form.get('photo');
    if (!(file instanceof Blob) || Array.from(form.keys()).length !== 1) throw new AccessError(400, 'ONE_PHOTO_REQUIRED');
    const image = await preparePickupImage(file);
    const { data, error } = await passportReaderService().rpc('alislah_pickup_photo_submit', {
      p_token: token, p_base64: image.toString('base64'), p_sha256: createHash('sha256').update(image).digest('hex'),
    });
    if (error) throw new AccessError(error.code === '40001' ? 409 : 503, 'PICKUP_UNAVAILABLE');
    if (!data) throw new AccessError(404, 'PICKUP_UNAVAILABLE');
    if (data.conflict) throw new AccessError(409, 'PHOTO_ALREADY_SUBMITTED');
    if (data.ok !== true || data.received !== true || data.uploaded !== true) throw new AccessError(503, 'PICKUP_UNAVAILABLE');
    return Response.json({ ok: true, received: true, uploaded: true, duplicate: data.duplicate === true, groupStatus: data.groupStatus }, { headers: tripHeaders });
  } catch (error) { return failure(error); }
}
