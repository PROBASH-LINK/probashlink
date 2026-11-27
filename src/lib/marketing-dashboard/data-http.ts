import {AccessError} from '@/lib/security/access';
import {readJson} from '@/lib/security/http';
import {workspaceReadOrigin,workspaceSameOrigin} from '@/lib/security/workspace-origin';
import {invalid} from './data';
export function marketingRequest(request:Request,write=false){
  if(!(write?workspaceSameOrigin:workspaceReadOrigin)(request,process.env.APP_ORIGIN))throw new AccessError(403,'ORIGIN_DENIED');
  const params=new URL(request.url).searchParams;
  if(request.headers.has('x-organization-id')||(write&&params.size!==0))return invalid();
  return params;
}
export function marketingBody(request:Request){marketingRequest(request,true);return readJson(request,12288);}
