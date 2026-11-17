import {handleCompanyOverview} from './handler.ts';
type Config=Parameters<typeof handleCompanyOverview>[1];
export async function handleCompanyGroup(request:Request,config:Config,transport:typeof fetch=fetch){
 const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
 if(request.method!=='POST')return reply({error:'METHOD_NOT_ALLOWED'},405);
 if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'INVALID_INPUT'},400);
 const access=await handleCompanyOverview(new Request(request.url,{headers:{Authorization:request.headers.get("authorization")||""}}),config,transport);if(!access.ok)return access;
 await access.json();
 try{
 const raw=await request.text();if(raw.length>18000)return reply({error:'INVALID_INPUT'},400);const data=JSON.parse(raw);
 const uuid=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
 if(!['send','read','chat_read'].includes(data.action)||(data.action==='send'&&(!uuid(data.requestId)||typeof data.body!=='string'||!data.body.trim()||data.body.trim().length>4000))||(data.action==='read'&&!uuid(data.messageId))||(data.action==='chat_read'&&(!uuid(data.conversationId)||typeof data.through!=='string'||!Number.isFinite(Date.parse(data.through)))))return reply({error:'INVALID_INPUT'},400);
 const identity=await transport(`${config.centralUrl}/auth/v1/user`,{headers:{apikey:config.centralPublicKey,Authorization:request.headers.get('authorization')||''},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
 if(!identity.ok)return reply({error:'SIGN_IN_REQUIRED'},401);const user=await identity.json();
 const response=await transport(`${config.databaseUrl}/rest/v1/rpc/${data.action==='chat_read'?'company_chat_read':'company_staff_group_write'}`,{method:'POST',headers:{apikey:config.serviceKey,Authorization:`Bearer ${config.serviceKey}`,'Content-Type':'application/json'},body:JSON.stringify(data.action==='chat_read'?{p_auth_user_id:user.id,p_conversation_id:data.conversationId,p_through:data.through}:{p_auth_user_id:user.id,p_action:data.action,p_request_id:data.action==='send'?data.requestId:null,p_body:data.action==='send'?data.body:null,p_message_id:data.action==='read'?data.messageId:null}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});
 if(!response.ok)return reply({error:'SAVE_NOT_CONFIRMED'},503);
 const value=await response.json();if(value.company!=='thawabet')return reply({error:'SAVE_NOT_CONFIRMED'},503);return reply(value);
 }catch{return reply({error:'SAVE_NOT_CONFIRMED'},503);}
}

