import {handleCompanyOverview} from './handler.ts';
type Config=Parameters<typeof handleCompanyOverview>[1]&{allowWrites?:boolean};
/** Narrow, authenticated bridge. Browser-supplied actor/company identifiers are ignored. */
export async function handleLeadCenter(request:Request,config:Config,transport:typeof fetch=fetch){
 const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
 if(!['GET','POST'].includes(request.method))return reply({error:'METHOD_NOT_ALLOWED'},405);
 if(request.method==='POST'&&!config.allowWrites)return reply({error:'WRITES_NOT_ENABLED'},403);
 try{
  const authorization=request.headers.get('authorization')||'';
  const access=await handleCompanyOverview(new Request(request.url,{headers:{Authorization:authorization}}),config,transport);if(!access.ok)return access;const actor=await access.json();
  const identity=await transport(`${config.centralUrl}/auth/v1/user`,{headers:{apikey:config.centralPublicKey,Authorization:authorization},redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!identity.ok)return reply({error:'SIGN_IN_REQUIRED'},401);const user=await identity.json();
  const query=new URL(request.url).searchParams;let rpc:string;let args:Record<string,unknown>={p_auth_user_id:user.id};
  if(request.method==='GET'){
   const section=query.get('section');
   if(section==='followups'){rpc='company_followup_list';args.p_filters=Object.fromEntries(['period','page','search','country'].filter(k=>query.has(k)).map(k=>[k,query.get(k)]));}
   else if(section==='report'){rpc='company_lead_center_report';Object.assign(args,{p_from:query.get('from'),p_to:query.get('to'),p_staff:query.get('staff')||null,p_source:query.get('source')||null});}
   else if(section==='health'){rpc='company_assignment_health';}
   else if(section==='controls'){rpc='company_chat_controls';args.p_action='eligible';}
   else return reply({error:'INVALID_FILTER'},400);
  }else{
   if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'INVALID_INPUT'},400);
   const raw=await request.text();if(raw.length>8000)return reply({error:'INVALID_INPUT'},400);const value=JSON.parse(raw);
   if(actor.role==='operations'&&value?.action!=='call-outcome')return reply({error:'ACCESS_DENIED'},403);
   if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.requestId)||!value.data||typeof value.data!=='object'||Array.isArray(value.data))return reply({error:'INVALID_INPUT'},400);
   args={...args,p_request_id:value.requestId,p_data:value.data};
   if(value.action==='call-outcome')rpc='company_lead_call_outcome';
   else if(['takeover','reassign'].includes(value.action)){rpc='company_chat_controls';args.p_action=value.action;}
   else return reply({error:'INVALID_ACTION'},400);
  }
  const response=await transport(`${config.databaseUrl}/rest/v1/rpc/${rpc}`,{method:'POST',headers:{apikey:config.serviceKey,Authorization:`Bearer ${config.serviceKey}`,'Content-Type':'application/json'},body:JSON.stringify(args),redirect:'error',signal:AbortSignal.timeout(18000)});
  const result=await response.json();
  if(!response.ok){const known=['42501','40001','22023','22007','22008','22P02'];return reply({error:known.includes(result.code)?result.message:'SERVICE_UNAVAILABLE'},result.code==='42501'?403:result.code==='40001'?409:known.includes(result.code)?400:503);}
  if(result.company!=='thawabet')return reply({error:'INVALID_COMPANY_RESPONSE'},503);
  return reply(result);
 }catch{return reply({error:'SERVICE_UNAVAILABLE'},503);}
}

