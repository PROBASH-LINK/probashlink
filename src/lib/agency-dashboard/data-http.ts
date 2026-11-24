import { workspaceReadOrigin, workspaceSameOrigin } from '@/lib/security/workspace-origin';
import { AccessError } from '@/lib/security/access';
import { readJson } from '@/lib/security/http';

export function agencyRequest(request:Request,write=false) {
  if (!(write ? workspaceSameOrigin : workspaceReadOrigin)(request,process.env.APP_ORIGIN)) throw new AccessError(403,'ORIGIN_DENIED');
  const query=new URL(request.url).searchParams;
  if (request.headers.has('x-organization-id') || (write&&query.size))throw new AccessError(400,'INVALID_AGENCY_QUERY');
  return query;
}
export async function agencyBody(request:Request) {
  agencyRequest(request,true);
  return readJson(request,8192);
}
