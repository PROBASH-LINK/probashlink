import { AccessError } from '@/lib/security/access';
import { workspaceReadOrigin, workspaceSameOrigin } from '@/lib/security/workspace-origin';
import { readJson } from '@/lib/security/http';
import { invalid } from './data';
export function staffRequest(request:Request,write=false) {
  if(!(write?workspaceSameOrigin:workspaceReadOrigin)(request,process.env.APP_ORIGIN))throw new AccessError(403,'ORIGIN_DENIED');
  const p=new URL(request.url).searchParams;
  if(request.headers.has('x-organization-id')||(write&&p.size))return invalid();
  return p;
}
export function staffBody(request:Request) {staffRequest(request,true);return readJson(request,4096);}
