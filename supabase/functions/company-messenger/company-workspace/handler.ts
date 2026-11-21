type Config={centralUrl:string;centralPublicKey:string;databaseUrl:string;serviceKey:string};
const headers={'Content-Type':'application/json','Cache-Control':'private, no-store'};
export async function handleCompanyOverview(request:Request,config:Config,transport:typeof fetch=fetch):Promise<Response>{
 const reply=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers});
 if(request.method!=='GET')return reply({error:'METHOD_NOT_ALLOWED'},405);
 const authorization=request.headers.get('authorization')||'';
 if(!/^Bearer [A-Za-z0-9._-]+$/.test(authorization)||authorization.length>10000)return reply({error:'SIGN_IN_REQUIRED'},401);
 if(config.centralUrl!=='https://qxuxaymcsrjpzjserwzd.supabase.co'||config.databaseUrl!=='https://qxuxaymcsrjpzjserwzd.supabase.co'||!config.centralPublicKey||!config.serviceKey)return reply({error:'SERVICE_UNAVAILABLE'},503);
 try{
  const centralHeaders={apikey:config.centralPublicKey,Authorization:authorization};
  // Verify against the central Auth service, never decoded browser claims.
  const identity=await transport(`${config.centralUrl}/auth/v1/user`,{headers:centralHeaders,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!identity.ok)return reply({error:'SIGN_IN_REQUIRED'},401);
  const user=await identity.json();
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(user?.id)||!user.email_confirmed_at)return reply({error:'SIGN_IN_REQUIRED'},401);
  // Resolve the current authenticated session against the separate Thawabet membership.
  // A Thawabet employee must not need an AL ISLAH membership to pass this gateway.
  const membership=await transport(`${config.centralUrl}/rest/v1/rpc/app_my_thawabet_access`,{method:'POST',headers:{...centralHeaders,'Content-Type':'application/json'},body:'{}',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!membership.ok)return reply({error:'ACCESS_DENIED'},403);
  const member=await membership.json();if(member?.company!=='thawabet'||!['owner','admin','hr','staff','operations'].includes(member.role))return reply({error:'ACCESS_DENIED'},403);
  // Operations enters only the assigned-conversation endpoints. Each handler
  // still authorizes its exact conversation via its existing service RPC.
  if(member.role==='operations'){
   if(!['send'].includes(new URL(request.url).pathname.split('/').at(-1)||''))return reply({error:'ACCESS_DENIED'},403);
   return reply({company:'thawabet',role:'operations',profile:{id:member.id,name:member.name,username:member.username,authUserId:user.id}});
  }
  const data=await transport(`${config.databaseUrl}/rest/v1/rpc/company_workspace_overview`,{method:'POST',headers:{apikey:config.serviceKey,Authorization:`Bearer ${config.serviceKey}`,'Content-Type':'application/json'},body:JSON.stringify({p_auth_user_id:user.id}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!data.ok)return reply({error:data.status===403?'ACCESS_DENIED':'DATA_UNAVAILABLE'},data.status===403?403:503);
  const value=await data.json();
  if(value?.company!=='thawabet'||!['owner','admin','hr','staff'].includes(value.role)||!Number.isSafeInteger(value.leads)||value.leads<0||!Number.isSafeInteger(value.newLeads)||value.newLeads<0||value.newLeads>value.leads)return reply({error:'DATA_UNAVAILABLE'},503);
  return reply({company:'thawabet',role:value.role,leads:value.leads,newLeads:value.newLeads,profile:{id:member.id,name:member.name,username:member.username}});
 }catch{return reply({error:'SERVICE_UNAVAILABLE'},503);}
}
