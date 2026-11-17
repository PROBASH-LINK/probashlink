import {handleCompanyOverview} from './handler.ts';
type Config=Parameters<typeof handleCompanyOverview>[1];
export async function handleCompanyReport(request:Request,config:Config,transport:typeof fetch=fetch){
 const access=await handleCompanyOverview(request,config,transport);if(!access.ok)return access;
 const info=await access.json();const headers={'Content-Type':'application/json','Cache-Control':'private, no-store'};
 const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
 if(!['owner','admin','hr','staff'].includes(info.role))return reply({error:'COMPANY_ACCESS_DENIED'},403);
 try{
  // Fetch the verified identity; the service-only RPC receives no caller-supplied UUID.
  const auth=await transport(`${config.centralUrl}/auth/v1/user`,{headers:{apikey:config.centralPublicKey,Authorization:request.headers.get('authorization')||''},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!auth.ok)return reply({error:'SIGN_IN_REQUIRED'},401);const user=await auth.json();
  const response=await transport(`${config.databaseUrl}/rest/v1/rpc/company_workspace_report`,{method:'POST',headers:{apikey:config.serviceKey,Authorization:`Bearer ${config.serviceKey}`,'Content-Type':'application/json'},body:JSON.stringify({p_auth_user_id:user.id}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});
  if(!response.ok)return reply({error:'DATA_UNAVAILABLE'},response.status===403?403:503);
  const report=await response.json();if(report.company!=='thawabet')return reply({error:'DATA_UNAVAILABLE'},503);
  const stateResponse=await transport(`${config.databaseUrl}/rest/v1/rpc/company_messaging_readiness`,{method:'POST',headers:{apikey:config.serviceKey,Authorization:`Bearer ${config.serviceKey}`,'Content-Type':'application/json'},body:JSON.stringify({p_auth_user_id:user.id}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!stateResponse.ok)return reply({error:'DATA_UNAVAILABLE'},503);
  const state=await stateResponse.json();
  if(state.company!=='thawabet'||!Number.isSafeInteger(state.conversations)||state.conversations<0)return reply({error:'DATA_UNAVAILABLE'},503);
  return reply({...report,conversations:state.conversations,messaging:state});
 }catch{return reply({error:'SERVICE_UNAVAILABLE'},503);}
}

