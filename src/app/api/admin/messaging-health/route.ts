import {requireMasterOwner} from '@/lib/security/master-owner';
import {AccessError,accessFailure} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
import {privateHeaders} from '@/lib/security/http';
import {messagingCompanies,messagingHealth,type MessagingCompany} from '@/lib/master-dashboard/messaging-health';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 try{
  const params=new URL(request.url).searchParams,scope=params.get('company');
  if([...params.keys()].some(key=>key!=='company')||scope&&!messagingCompanies.includes(scope as MessagingCompany))throw new AccessError(400,'INVALID_COMPANY');
  const actor=await requireMasterOwner(request);
  const {data:{session},error}=await actor.supabase.auth.getSession();
  if(error||!session||session.user.id!==actor.user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
  const config=await authConfiguration();
  const response=await fetch(`${config.url}/rest/v1/rpc/app_messaging_health`,{method:'POST',headers:{apikey:config.key,Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'},body:JSON.stringify({p_company:scope||null}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw new AccessError(response.status===401?401:response.status===403?403:503,'MESSAGING_HEALTH_UNAVAILABLE');
  return Response.json(messagingHealth(await response.json(),scope as MessagingCompany|null),{headers:privateHeaders});
 }catch(error){return accessFailure(error);}
}
