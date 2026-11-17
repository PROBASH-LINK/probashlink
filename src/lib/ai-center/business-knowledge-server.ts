import 'server-only';
import {AccessError} from '@/lib/security/access';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {authConfiguration} from '@/lib/security/auth-config';
import {ownerPilotOrigin} from '@/lib/security/owner-pilot';
import {isCompanyId} from '@/lib/companies/catalog';

export async function businessKnowledgeAccess(scope:unknown,request:Request){
 if(scope!=='common'&&!isCompanyId(scope))throw new AccessError(400,'INVALID_COMPANY');
 const actor=await requireMasterOwner(request),config=await authConfiguration();
 if(config.url!==ownerPilotOrigin)throw new AccessError(403,'MASTER_ACCESS_DENIED');
 const {data:{session}}=await actor.supabase.auth.getSession();
 if(!session||session.user.id!==actor.user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
 return async(operation='state',requestId:string|null=null,data:Record<string,unknown>={})=>{
  const response=await fetch(`${config.url}/rest/v1/rpc/app_agent_business_knowledge`,{method:'POST',headers:{apikey:config.key,Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'},body:JSON.stringify({p_scope:scope,p_operation:operation,p_request:requestId,p_data:data}),cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(20000)});
  const value=await response.json();
  if(!response.ok)throw new AccessError(value.code==='42501'?403:value.code==='22023'?400:value.code==='PT409'?409:503,/^[A-Z_]{4,80}$/.test(value.message||'')?value.message:'KNOWLEDGE_UNAVAILABLE');
  if(value.scope!==scope)throw new AccessError(503,'KNOWLEDGE_SCOPE_MISMATCH');
  return value;
 };
}
