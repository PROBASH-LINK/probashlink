import {createHash, timingSafeEqual} from 'node:crypto';
import {passportReaderService} from '@/lib/passport-reader/server';
import {AccessError, accessFailure} from '@/lib/security/access';
import {privateHeaders, readJson} from '@/lib/security/http';
import {isUuid} from '@/lib/security/policy';
import {previewRuntime} from '@/lib/security/preview-write-policy';

export const runtime = 'nodejs';
export const maxDuration = 30;

const results = ['accepted', 'unknown', 'defer', 'known_failed'];
const providerId = /^[A-Za-z0-9_:@.\-]{1,250}$/;

export async function POST(request: Request) {
  try {
    if (process.env.VERCEL_ENV !== 'production' || previewRuntime(process.env) ||
        new URL(request.url).hostname !== 'probashlink.com') {
      throw new AccessError(503, 'PICKUP_WORKER_DISABLED');
    }
    const expected = process.env.ALISLAH_PICKUP_WORKER_SHA256 || '';
    const token = /^Bearer ([a-f0-9]{64})$/.exec(request.headers.get('authorization') || '')?.[1];
    if (!/^[a-f0-9]{64}$/.test(expected) || !token ||
        !timingSafeEqual(createHash('sha256').update(token).digest(), Buffer.from(expected, 'hex'))) {
      throw new AccessError(401, 'WORKER_AUTH_REQUIRED');
    }

    const body = await readJson(request, 1024);
    const action = body.action;
    if (action !== 'claim' && action !== 'media' && action !== 'begin' && action !== 'finish') {
      throw new AccessError(400, 'INVALID_WORKER_ACTION');
    }
    const fields = action === 'claim' ? ['action'] : ['action', 'photoId', 'leaseId'];
    const args: Record<string, unknown> = {};
    if (action !== 'claim') {
      if (!isUuid(body.photoId) || !isUuid(body.leaseId)) throw new AccessError(400, 'INVALID_WORKER_LEASE');
      args.p_photo_id = body.photoId;
      args.p_lease_id = body.leaseId;
    }
    if (action === 'finish') {
      fields.push('result', 'providerId');
      if (typeof body.result !== 'string' || !results.includes(body.result) ||
          (body.result === 'accepted'
            ? typeof body.providerId !== 'string' || !providerId.test(body.providerId)
            : body.providerId != null)) throw new AccessError(400, 'INVALID_WORKER_RESULT');
      args.p_result = body.result;
      args.p_provider_id = body.providerId ?? null;
    }
    if (Object.keys(body).some(key => !fields.includes(key))) throw new AccessError(400, 'INVALID_WORKER_INPUT');
    const {data, error} = await passportReaderService().rpc('alislah_pickup_group_' + action, args);
    if (error) throw new AccessError(503, 'PICKUP_WORKER_UNAVAILABLE');
    return Response.json({data}, {headers: privateHeaders});
  } catch (error) {
    return accessFailure(error);
  }
}
