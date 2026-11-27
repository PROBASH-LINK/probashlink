import {accessFailure, AccessError} from '@/lib/security/access';
import {privateHeaders, readJson} from '@/lib/security/http';
import {linkContext} from '@/lib/bkash/server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Customer: what the pay page shows for a link token. Returns only the public view of the intent. */
export async function POST(request: Request) {
  try {
    const body = await readJson(request, 512);
    if (Object.keys(body).length !== 1) throw new AccessError(404, 'PAYMENT_LINK_UNAVAILABLE');
    return Response.json(await linkContext(request, body.token), {headers: {...privateHeaders, 'Referrer-Policy': 'no-referrer'}});
  } catch (error) {return accessFailure(error);}
}
