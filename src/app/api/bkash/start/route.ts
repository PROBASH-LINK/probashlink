import {accessFailure, AccessError} from '@/lib/security/access';
import {privateHeaders, readJson} from '@/lib/security/http';
import {startCheckout} from '@/lib/bkash/server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Customer pressed Pay: create the bKash payment and answer with the hosted checkout URL. */
export async function POST(request: Request) {
  try {
    const body = await readJson(request, 512);
    if (Object.keys(body).length !== 1) throw new AccessError(404, 'PAYMENT_LINK_UNAVAILABLE');
    return Response.json(await startCheckout(request, body.token), {headers: {...privateHeaders, 'Referrer-Policy': 'no-referrer'}});
  } catch (error) {return accessFailure(error);}
}
