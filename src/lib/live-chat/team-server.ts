import {previewRuntime,previewActionAllowed,previewWriteCode} from '@/lib/security/preview-write-policy';
import 'server-only';
import {AccessError,requirePermission} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
/** Exact, authenticated RPCs only; no service-role token or client-chosen organization. */
export async function teamRpc(request:Request,kind:'team'|'read'|'counts',data:Record<string,unknown>){
 if(!previewActionAllowed(previewRuntime(process.env),'team',kind==='counts'?'counts':kind==='read'?'group_read':String(data.p_action)))throw new AccessError(403,previewWriteCode);
 const {supabase,user,organizationId}=await requirePermission('portal.management',request);
 if(process.env.CHAT_TEAM_ENABLED==='false')throw new AccessError(503,'TEAM_CHAT_DISABLED');
 const config=await authConfiguration();
 if(!previewActionAllowed(config.preview,'team',kind==='counts'?'counts':kind==='read'?'group_read':String(data.p_action)))throw new AccessError(403,previewWriteCode);
 const {data:{session}}=await supabase.auth.getSession();
 if(!session||session.user.id!==user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
 const rpc=kind==='counts'?'app_lead_center_counts':kind==='read'?'app_staff_group_read':'app_chat_team';
 const response=await fetch(`${config.url}/rest/v1/rpc/${rpc}`,{method:'POST',headers:{apikey:config.key,Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'},body:JSON.stringify({...data,p_org:organizationId}),cache:'no-store',redirect:'error',signal:kind==='counts'?AbortSignal.any([request.signal,AbortSignal.timeout(15000)]):AbortSignal.timeout(15000)});
 if(!response.ok)throw new AccessError(response.status===401?401:503,'TEAM_CHAT_UNAVAILABLE');
 return response.json();
}
