import {handleCompanyOverview} from './handler.ts';
type Config=Parameters<typeof handleCompanyOverview>[1]&{allowWrites?:boolean};
export async function handleCompanyMutation(request:Request,config:Config,transport:typeof fetch=fetch){
 const headers={'Content-Type':'application/json','Cache-Control':'private, no-store'};
 const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
 // Deployment requires explicit activation; no preview can turn this flag on.
 if(!config.allowWrites)return reply({error:'WRITES_NOT_ENABLED'},403);
 if(request.method!=='POST')return reply({error:'METHOD_NOT_ALLOWED'},405);
 if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'INVALID_INPUT'},400);
 const access=await handleCompanyOverview(new Request(request.url,{headers:{Authorization:request.headers.get('authorization')||''}}),config,transport);
 if(!access.ok)return access;const actor=await access.json();
 try{
  const raw=await request.text();if(raw.length>4096)return reply({error:'INVALID_INPUT'},400);const body=JSON.parse(raw);
  if(body?.action==='workflow.update'&&body.field==='police_status'&&( !['owner','admin','hr'].includes(actor.role)||actor.role==='hr'&&!['','PENDING','NO'].includes(String(body.expected??'').toUpperCase())))return reply({error:'COMPANY_ACCESS_DENIED'},403);
  if(actor.role==='operations'&&body?.action!=='lead.update')return reply({error:'ACCESS_DENIED'},403);
  if(!body||!['lead.update','workflow.update'].includes(body.action)||!Number.isSafeInteger(body.id)||body.id<1||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.requestId))return reply({error:'INVALID_INPUT'},400);
  const identity=await transport(`${config.centralUrl}/auth/v1/user`,{headers:{apikey:config.centralPublicKey,Authorization:request.headers.get('authorization')||''},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!identity.ok)return reply({error:'SIGN_IN_REQUIRED'},401);const user=await identity.json();
  const params=body.action==='lead.update'?{p_auth_user_id:user.id,p_request_id:body.requestId,p_lead_id:body.id,p_expected:body.expected,p_patch:body.patch}:{p_auth_user_id:user.id,p_request_id:body.requestId,p_passport_id:body.id,p_field:body.field,p_expected:body.expected,p_value:body.value};
  const rpc=body.action==='lead.update'?'company_workspace_update_lead':'company_workspace_update_workflow';
  const saved=await transport(`${config.databaseUrl}/rest/v1/rpc/${rpc}`,{method:'POST',headers:{apikey:config.serviceKey,Authorization:`Bearer ${config.serviceKey}`,'Content-Type':'application/json'},body:JSON.stringify(params),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});
  if(!saved.ok){const error=await saved.json().catch(()=>({}));return reply({error:error.code==='40001'?'RECORD_CHANGED':error.code==='42501'?'COMPANY_ACCESS_DENIED':error.code==='22023'?'INVALID_INPUT':'SAVE_NOT_CONFIRMED'},error.code==='40001'?409:error.code==='42501'?403:error.code==='22023'?400:503);}
  const value=await saved.json();if(value?.company!=='thawabet'||value.id!==body.id||value.saved!==true)return reply({error:'SAVE_NOT_CONFIRMED'},503);
  return reply(value);
 }catch{return reply({error:'SAVE_NOT_CONFIRMED'},503);}
}

