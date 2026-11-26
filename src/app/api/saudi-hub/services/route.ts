import {accessFailure, AccessError} from '@/lib/security/access';
import {privateHeaders, readJson} from '@/lib/security/http';
import {currentAccess, selectAuthority} from '@/lib/access-control/server';
import {parseServiceOrderBody, readServiceOrders, recordServiceOrders} from '@/lib/saudi-hub/service-orders';
import {localPassportStore, passportReaderLocalPreview} from '@/lib/passport-reader/local-preview';

// Saudi Hub service orders per passport (owner, 27 Nov 2026). The signed-in person's role on the agency comes from
// their verified grants (never from the request); the hosted RPC checks passport.edit / passport.view again and pins the
// price book version. Until the Sprint 19 migration is applied, the RPC is missing and this answers 503.
export const runtime = 'nodejs';

export async function POST(request: Request) {
  try {
    const body = await readJson(request, 8000);
    const order = parseServiceOrderBody(body);
    // Local preview: the disposable local store stands in for the Sprint 19 RPC.
    if (passportReaderLocalPreview(request.headers.get('host'))) return Response.json(localPassportStore().recordServices(order), {headers: privateHeaders});
    const {client, choices} = await currentAccess();
    const authority = selectAuthority(choices, order.role, order.agency);
    return Response.json(await recordServiceOrders(client, {...order, role: authority.role, agency: authority.agencyId ?? order.agency}), {headers: privateHeaders});
  } catch (error) { return accessFailure(error); }
}

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const agency = params.get('agency'), role = params.get('role'), passportNo = params.get('passportNo');
    if (!agency || !/^[a-z]{3,16}$/.test(agency) || (passportNo !== null && !/^[A-Z0-9]{5,20}$/i.test(passportNo))) throw new AccessError(400, 'INVALID_SERVICE_QUERY');
    if (passportReaderLocalPreview(request.headers.get('host'))) return Response.json(localPassportStore().listServices(agency, passportNo ? passportNo.toUpperCase() : null), {headers: privateHeaders});
    const {client, choices} = await currentAccess();
    const authority = selectAuthority(choices, role, agency);
    return Response.json(await readServiceOrders(client, authority.role, authority.agencyId ?? agency, passportNo ? passportNo.toUpperCase() : null), {headers: privateHeaders});
  } catch (error) { return accessFailure(error); }
}
