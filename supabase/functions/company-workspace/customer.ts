import {handleCompanyOverview} from './handler.ts';
type Config=Parameters<typeof handleCompanyOverview>[1]&{allowWrites?:boolean};
export async function handleCustomer(request:Request,config:Config,transport:typeof fetch=fetch){
 const reply=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store'}});
 if(!['GET','POST'].includes(request.method))return reply({error:'METHOD_NOT_ALLOWED'},405);
 if(request.method==='POST'&&!config.allowWrites)return reply({error:'WRITES_NOT_ENABLED'},403);
 try{
  const authorization=request.headers.get('authorization')||'';
  const access=await handleCompanyOverview(new Request(request.url,{headers:{Authorization:authorization}}),config,transport);if(!access.ok)return access;await access.json();
  const identity=await transport(`${config.centralUrl}/auth/v1/user`,{headers:{apikey:config.centralPublicKey,Authorization:authorization},redirect:'error',signal:AbortSignal.timeout(8000)});if(!identity.ok)return reply({error:'SIGN_IN_REQUIRED'},401);const user=await identity.json();
  const leadChat=new URL(request.url).searchParams.get('view')==='lead-chat';
  const followup=new URL(request.url).searchParams.get('view')==='followup';
  let rpc='company_customer_context',args:Record<string,unknown>={p_auth_user_id:user.id,p_conversation_id:new URL(request.url).searchParams.get('id')};
  if(leadChat){rpc='company_lead_conversation';args={p_auth_user_id:user.id,p_lead_id:Number(new URL(request.url).searchParams.get('id')),p_create:false};}
  if(followup){rpc='company_followup_conversation';args={p_auth_user_id:user.id,p_lead_id:Number(new URL(request.url).searchParams.get('id'))};}
  if(request.method==='POST'){
   const raw=await request.text();if(raw.length>10000)return reply({error:'INVALID_INPUT'},400);const input=JSON.parse(raw);
   rpc='company_customer_update';args={p_auth_user_id:user.id,p_request_id:input.data?.request_id,p_action:input.action,p_data:input.data};
   if(leadChat){rpc='company_lead_conversation';args={p_auth_user_id:user.id,p_lead_id:input.lead_id,p_create:true};}
   if(followup){rpc='company_followup_save';args={p_auth_user_id:user.id,p_request_id:input.request_id,p_data:input};}
  }
  const response=await transport(`${config.databaseUrl}/rest/v1/rpc/${rpc}`,{method:'POST',headers:{apikey:config.serviceKey,Authorization:`Bearer ${config.serviceKey}`,'Content-Type':'application/json'},body:JSON.stringify(args),redirect:'error',signal:AbortSignal.timeout(15000)});
  const data=await response.json();if(!response.ok)return reply({error:['40001','22023','42501'].includes(data.code)?data.message:'SAVE_NOT_CONFIRMED'},data.code==='40001'?409:data.code==='42501'?403:400);
  if(data?.company!=='thawabet')return reply({error:'INVALID_COMPANY_RESPONSE'},503);
  return reply(data);
 }catch{return reply({error:'SERVICE_UNAVAILABLE'},503);}
}

