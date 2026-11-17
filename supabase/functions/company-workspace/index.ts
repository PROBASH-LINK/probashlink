// Assigned document reads use the user's JWT. The service key is used only after the SQL ownership check.
async function handleOperationsDocument(request:Request,config:{centralUrl:string;centralPublicKey:string;databaseUrl:string;serviceKey:string},transport:typeof fetch=fetch){
 const reply=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store','Vary':'Authorization'}});
 if(request.method!=='GET')return reply({error:'METHOD_NOT_ALLOWED'},405);
 const q=new URL(request.url).searchParams,id=q.get('id'),field=q.get('field'),authorization=request.headers.get('authorization')||'';
 if([...q.keys()].some(k=>!['view','id','field'].includes(k)||q.getAll(k).length!==1)||q.get('view')!=='operations-document'||!id||!/^[1-9]\d{0,15}$/.test(id)||!Number.isSafeInteger(Number(id))||!['passport_scan','person_photo'].includes(field||''))return reply({error:'INVALID_DOCUMENT'},400);
 if(!/^Bearer [A-Za-z0-9._-]+$/.test(authorization)||authorization.length>10000)return reply({error:'SIGN_IN_REQUIRED'},401);
 const origin='https://qxuxaymcsrjpzjserwzd.supabase.co',company='thawabet',uuid='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
 if(config.centralUrl!==origin||config.databaseUrl!==origin||!config.centralPublicKey||!config.serviceKey)return reply({error:'SERVICE_UNAVAILABLE'},503);
 try{
  const resolved=await transport(`${origin}/rest/v1/rpc/app_operations_document`,{method:'POST',headers:{apikey:config.centralPublicKey,Authorization:authorization,'Content-Type':'application/json'},body:JSON.stringify({p_company:company,p_id:id,p_field:field}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!resolved.ok)return reply({error:'DOCUMENT_ACCESS_DENIED'},resolved.status===401?401:resolved.status===403?403:503);
  const document=await resolved.json(),bucket=`${company}-operations`;
  if(!['srp','mahmuda','ayman'].includes(company)||document?.bucket!==bucket||typeof document.path!=='string'||!new RegExp(`^${uuid}/${uuid}$`).test(document.path))return reply({error:'DOCUMENT_UNAVAILABLE'},503);
  const objectPath=`/object/sign/${bucket}/${document.path}`;
  const signed=await transport(`${origin}/storage/v1${objectPath}`,{method:'POST',headers:{apikey:config.serviceKey,Authorization:`Bearer ${config.serviceKey}`,'Content-Type':'application/json'},body:JSON.stringify({expiresIn:300}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!signed.ok)return reply({error:'DOCUMENT_UNAVAILABLE'},503);
  const result=await signed.json();if(typeof result?.signedURL!=='string')return reply({error:'DOCUMENT_UNAVAILABLE'},503);
  const url=new URL(origin+'/storage/v1'+result.signedURL);
  if(url.origin!==origin||url.pathname!=='/storage/v1'+objectPath||url.username||url.password||url.hash||[...url.searchParams.keys()].some(k=>k!=='token')||url.searchParams.getAll('token').length!==1||!url.searchParams.get('token'))return reply({error:'DOCUMENT_UNAVAILABLE'},503);
  return reply({url:url.href});
 }catch{return reply({error:'DOCUMENT_UNAVAILABLE'},503);}
}

import {handleCompanyOverview} from './handler.ts';
import {handleCompanyChatParity,isChatParityView} from './chat-parity.ts';
import {handleLeadCenter} from './lead-center.ts';
import {handleCustomer} from './customer.ts';
import {handleGroupReactions} from './reactions.ts';
import {handleCompanyGroup} from './group.ts';
import {handleCompanyReadModel} from './read-models.ts';
import {handleCompanyMutation} from './mutations.ts';
import {handleCompanyReport} from './report.ts';
import {handleCompanyResources} from './resources.ts';
// Publishable project identifier; the service credential stays in Edge runtime secrets.
const handleChatParity=(request:Request,config:Parameters<typeof handleCompanyChatParity>[1])=>handleCompanyChatParity(request,config,handleCompanyOverview);
Deno.serve((request:Request)=>(new URL(request.url).searchParams.get('view')==='operations-document'?handleOperationsDocument:isChatParityView(new URL(request.url).searchParams.get("view")) ? handleChatParity : new URL(request.url).searchParams.get('view')==='lead-center'?handleLeadCenter:['customer','followup','lead-chat'].includes(new URL(request.url).searchParams.get('view')||'')?handleCustomer:new URL(request.url).searchParams.get('view')==='group-reactions'?handleGroupReactions:request.method==='POST'?(new URL(request.url).searchParams.get('view')==='group'?handleCompanyGroup:handleCompanyMutation):new URL(request.url).searchParams.get('report')==='1'?handleCompanyReport:new URL(request.url).searchParams.has('view')?handleCompanyReadModel:handleCompanyResources)(request,{
 centralUrl:'https://qxuxaymcsrjpzjserwzd.supabase.co',
 centralPublicKey:'sb_publishable_lshmg98FZ_dKO03wquEAjQ_TocDt7fK',
 databaseUrl:Deno.env.get('SUPABASE_URL')||'',
 serviceKey:Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'',
 // Production activation approved by owner on 2026-10-05. Explicit false remains an emergency stop.
  allowInternalReactions: Deno.env.get("COMPANY_CHAT_INTERNAL_REACTIONS_ENABLED") === "true",
 allowWrites:Deno.env.get('COMPANY_WORKSPACE_WRITES_ENABLED')!=='false',
}));

