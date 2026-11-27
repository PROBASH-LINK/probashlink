import { accessFailure } from '@/lib/security/access';
import { privateHeaders } from '@/lib/security/http';
import { currentAccess, dashboardContract, selectAuthority } from '@/lib/access-control/server';

export async function GET(request: Request) {
  try {
    const { choices } = await currentAccess();
    const params = new URL(request.url).searchParams;
    const needsSelection = choices.length > 1 && !params.has('role') && !params.has('agency');
    const selected = needsSelection ? null : dashboardContract(selectAuthority(choices, params.get('role'), params.get('agency')));
    return Response.json({ choices: choices.map(({ role, agencyId }) => ({ role, agencyId })), selected }, { headers: privateHeaders });
  } catch (error) { return accessFailure(error); }
}
