import {accessFailure,AccessError} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {workspaceReadOrigin} from '@/lib/security/workspace-origin';
import {auditFilters,rpcFilters} from '@/lib/audit-center/filters';
import {auditContext,rpcFailure} from '@/lib/audit-center/server';
import {auditPage} from '@/lib/audit-center/presentation';

export const dynamic='force-dynamic';
export async function GET(request:Request){
  try{
    if(!workspaceReadOrigin(request,process.env.APP_ORIGIN)||request.headers.has('x-organization-id'))throw new AccessError(403,'ACCESS_DENIED');
    const f=auditFilters(new URL(request.url).searchParams);
    const {client,viewer,exportAllowed}=await auditContext(f);
    const {data,error}=await client.rpc('s17_audit_read',{...rpcFilters(f),p_cursor_at:f.cursorAt,p_cursor_id:f.cursorId,p_limit:f.limit});
    rpcFailure(error);
    return Response.json(auditPage(data,f,viewer,exportAllowed),{headers:privateHeaders});
  }catch(error){return accessFailure(error);}
}
