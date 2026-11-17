import 'server-only';
import {AccessError} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
import {requestCompany} from '@/lib/companies/request-company';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {thawabetAiContext} from './thawabet-server';
import {aymanCommentsState,type AymanCommentsState} from './ayman-comments-contract';
export async function aymanCommentsContext(request:Request){
 if(requestCompany(request)!=='ayman')throw new AccessError(404,'COMPANY_NOT_FOUND');
 // Reuse the existing Master gate and AYMAN report membership check before RPC.
 const context=await thawabetAiContext(request,'ayman');
 const {data:{session},error}=await context.actor.supabase.auth.getSession();
 if(error||!session||session.user.id!==context.actor.user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
 const config=await authConfiguration();
 return async(args:Record<string,unknown>={}):Promise<AymanCommentsState>=>{
  if(Object.hasOwn(args,'p_enabled')&&previewRuntime(process.env))throw new AccessError(403,'PREVIEW_READ_ONLY');
  const response=await fetch(`${config.url}/rest/v1/rpc/master_ayman_comments_control`,{method:'POST',headers:{apikey:config.key,Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'},body:JSON.stringify(args),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
  const data=await response.json();
  if(!response.ok)throw new AccessError(response.status===401?401:response.status===403?403:409,['RECORD_CHANGED','COMMENT_SETUP_REQUIRED','MASTER_ACCESS_DENIED','COMPANY_ACCESS_DENIED'].includes(data?.message)?data.message:'COMPANY_DATA_UNAVAILABLE');
  try{return aymanCommentsState(data);}catch{throw new AccessError(503,'COMPANY_DATA_UNAVAILABLE');}
 };
}
