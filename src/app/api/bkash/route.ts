import {accessFailure, AccessError} from '@/lib/security/access';
import {privateHeaders, readJson} from '@/lib/security/http';
import {validIntentId} from '@/lib/bkash/model';
import {createIntent, listIntents, refreshIntent} from '@/lib/bkash/server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Staff: the AL ISLAH bKash ledger. */
export async function GET(request: Request) {
  try {return Response.json(await listIntents(request), {headers: privateHeaders});}
  catch (error) {return accessFailure(error);}
}
/** Staff: {action:'create', purpose, customerName, passportNo?, mobile?, amount, note?} or {action:'refresh', id}. */
export async function POST(request: Request) {
  try {
    const body = await readJson(request, 4096);
    const {action, ...rest} = body;
    if (action === 'create') return Response.json(await createIntent(request, rest), {headers: privateHeaders});
    if (action === 'refresh') {
      if (!validIntentId(rest.id)) throw new AccessError(400, 'INVALID_INTENT');
      return Response.json({intent: await refreshIntent(request, rest.id)}, {headers: privateHeaders});
    }
    throw new AccessError(400, 'INVALID_ACTION');
  } catch (error) {return accessFailure(error);}
}
