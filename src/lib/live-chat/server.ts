import {previewRuntime,previewActionAllowed,previewWriteCode} from '@/lib/security/preview-write-policy';
import 'server-only';
import { AccessError, requirePermission } from '@/lib/security/access';
import { authConfiguration } from '@/lib/security/auth-config';
export async function workspace(request:Request,action:string,data:unknown){
 if(!previewActionAllowed(previewRuntime(process.env),'workspace',action))throw new AccessError(403,previewWriteCode);
 const {supabase,user,organizationId}=await requirePermission('portal.management',request);
 const config=await authConfiguration();
 if(!previewActionAllowed(config.preview,'workspace',action))throw new AccessError(403,previewWriteCode);
 const {data:{session}}=await supabase.auth.getSession();
 if(!session||session.user.id!==user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
 // The preview identity transport intentionally blocks arbitrary database RPCs.
 // This exact endpoint still executes with the user's JWT and database permissions.
 const response=await fetch(`${config.url}/rest/v1/rpc/app_chat_workspace`,{method:'POST',headers:{apikey:config.key,Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'},body:JSON.stringify({p_action:action,p_data:data}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
if(!response.ok&&action==='rename'){const failure=await response.json().catch(()=>null);if(failure?.message==='CHAT_NAME_CHANGED')throw new AccessError(409,'CHAT_NAME_CHANGED');if(failure?.code==='42501')throw new AccessError(403,'RESOURCE_ACCESS_DENIED');if(failure?.code==='22023')throw new AccessError(400,'INVALID_CHAT_NAME');}
 if(!response.ok)throw new AccessError(response.status===401?401:(action==='list'||action==='eligible')&&response.status===403?403:503,'CHAT_UNAVAILABLE');
 const result=await response.json();
 return action==='list'||action==='eligible'?{...result,draftScope:{userId:user.id,company:'alislah',organizationId}}:result;
}
