import { accessFailure } from '@/lib/security/access';
import { privateHeaders } from '@/lib/security/http';
import { currentAccess, readAssignedInquiry, selectAuthority } from '@/lib/access-control/server';

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { client, choices } = await currentAccess();
    const params = new URL(request.url).searchParams;
    const authority = selectAuthority(choices, params.get('role'), params.get('agency'));
    const { id } = await context.params;
    return Response.json(await readAssignedInquiry(client, authority, id), { headers: privateHeaders });
  } catch (error) { return accessFailure(error); }
}
