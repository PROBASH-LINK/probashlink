import {isIsolatedCompanyId,type IsolatedCompanyId} from '@/lib/companies/catalog';
import 'server-only';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {AccessError} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
import {previewRuntime} from '@/lib/security/preview-write-policy';
export async function thawabetAiContext(request?:Request,company:IsolatedCompanyId='thawabet'){
 if(!isIsolatedCompanyId(company))throw new AccessError(404,'COMPANY_NOT_FOUND');
 const actor=await requireMasterOwner(request);requireCompanyWorkspaces();
 const {data:{session},error}=await actor.supabase.auth.getSession();
 if(error||!session||session.user.id!==actor.user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
 const config=await authConfiguration();
 async function rpc(name:'master_thawabet_ai_read'|'master_thawabet_ai_write',args:Record<string,unknown>){
  if(name==='master_thawabet_ai_write'&&previewRuntime(process.env))throw new AccessError(403,'PREVIEW_READ_ONLY');
  const response=await fetch(`${config.url}/rest/v1/rpc/${name.replace('thawabet',company)}`,{method:'POST',headers:{apikey:config.key,Authorization:`Bearer ${session!.access_token}`,'Content-Type':'application/json'},body:JSON.stringify(args),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
  const data=await response.json();
  if(!response.ok)throw new AccessError(response.status===401?401:response.status===403?403:409,['RECORD_CHANGED','REQUEST_CONFLICT','KNOWLEDGE_REQUIRED','MASTER_ACCESS_DENIED','COMPANY_ACCESS_DENIED'].includes(data.message)?data.message:'COMPANY_DATA_UNAVAILABLE');
  if(data.company!==company)throw new AccessError(503,'COMPANY_DATA_UNAVAILABLE');
  return data;
 }
 const read=(resource:string,filters:Record<string,unknown>={})=>rpc('master_thawabet_ai_read',{p_resource:resource,p_filters:filters});
 // This read verifies active company membership before any other operation/provider use.
 await read('report');
 return {company,actor,read,write:(requestId:string,operation:string,input:Record<string,unknown>)=>rpc('master_thawabet_ai_write',{p_request_id:requestId,p_operation:operation,p_input:input})};
}
export type ThawabetAiContext=Awaited<ReturnType<typeof thawabetAiContext>>;
