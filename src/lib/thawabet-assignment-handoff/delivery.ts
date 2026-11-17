import 'server-only';
import {assignmentTemplates,approvedAssignmentTemplate,validHandoffJob,assignmentPayload} from './templates';
type Store={rpc:(name:string,args:Record<string,unknown>)=>PromiseLike<{data:unknown;error:unknown}>};
type HandoffConfig={disabled?:boolean;phoneId?:string;wabaId?:string;version?:string;token?:string;enabled?:boolean;approvalPending?:boolean;fallback?:boolean;pageTokens?:Record<string,string>};
export async function runAssignmentHandoff(store:Store,fetcher:typeof fetch=fetch){
 const rpc=async(action:string,data:Record<string,unknown>={})=>{const r=await store.rpc('app_thawabet_handoff_worker',{p_action:action,p_data:data});if(r.error)throw Error('HANDOFF_STORE_UNAVAILABLE');return r.data;};
 const finish=async(data:Record<string,unknown>)=>{if(await rpc('result',data)!==true)throw Error('HANDOFF_RESULT_UNCONFIRMED');};
 const c=await rpc('config') as HandoffConfig|null;if(c?.disabled)return {state:'disabled'};
 if(c?.phoneId!=='1312386295300804'||c.wabaId!=='1661821438631595'||c.version!=='v25.0'||typeof c.token!=='string'||c.token.length<20||c.token.length>4096||/\s/.test(c.token))return {state:'setup_required'};
 const read=async(url:string,token:string,body?:unknown)=>{const r=await fetcher(url,{method:body?'POST':'GET',headers:{Authorization:`Bearer ${token}`,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});const data=await r.json();return {ok:r.ok,status:r.status,data};};
 // Inventory errors are not template rejection; defer rather than sending a second path on uncertain inventory.
 const templates:unknown[]=[];let after:string|undefined;
 for(let page=0;page<5;page++){
  const inventory=await read(`https://graph.facebook.com/v25.0/${c.wabaId}/message_templates?fields=name,status,category,language,components&limit=100${after?'&after='+encodeURIComponent(after):''}`,c.token);
  if(!inventory.ok||!Array.isArray(inventory.data?.data))return {state:'template_inventory_unavailable'};
  templates.push(...inventory.data.data);
  if(!inventory.data.paging?.next)break;
  after=inventory.data.paging.cursors?.after;
  if(typeof after!=='string'||!after||after.length>2000||page===4)return {state:'template_inventory_incomplete'};
 }
 const approved={customer:templates.some(t=>approvedAssignmentTemplate(t,'customer')),staff:templates.some(t=>approvedAssignmentTemplate(t,'staff'))};
 if(c.enabled===false){
  if(c.approvalPending!==true||!approved.staff)return {state:'awaiting_staff_template'};
  if(await rpc('activate',{template:assignmentTemplates.staff.name,verification:'approved_exact_utility_bn'})!==true)return {state:'activation_deferred'};
 }
 let accepted=0,deferred=0,uncertain=0;
 for(let i=0;i<4;i++){
  const j=await rpc('claim');if(!j)break;if(!validHandoffJob(j))throw Error('INVALID_HANDOFF_JOB');
  const mode=approved[j.audience]?'template':j.audience==='customer'&&c.fallback===true&&j.windowOpen?'session':null;
  const token=mode==='session'&&j.sourceChannel!=='whatsapp'?c.pageTokens?.[j.sourceChannel]:c.token;
  if(!mode||typeof token!=='string'||token.length<20){await rpc('release',{id:j.id,lease:j.lease,reason:'TEMPLATE_OR_SESSION_UNAVAILABLE'});deferred++;continue;}
  if(await rpc('begin',{id:j.id,lease:j.lease,mode})!==true){deferred++;continue;}
  const account=mode==='session'?j.sourceAccount:c.phoneId;
  let outcome:Awaited<ReturnType<typeof read>>;
  try{outcome=await read(`https://graph.facebook.com/v25.0/${account}/messages`,token,assignmentPayload(j,mode));}
  catch{await finish({id:j.id,lease:j.lease,state:'uncertain',reason:'SEND_OUTCOME_UNKNOWN'});uncertain++;continue;}
  const providerId=mode==='session'&&j.sourceChannel!=='whatsapp'?outcome.data?.message_id:outcome.data?.messages?.[0]?.id;
  if(outcome.ok&&typeof providerId==='string'&&providerId.length>0){await finish({id:j.id,lease:j.lease,state:'accepted',providerId});accepted++;}
  else{await finish({id:j.id,lease:j.lease,state:outcome.ok||outcome.status>=500?'uncertain':'failed',reason:outcome.ok?'PROVIDER_ID_MISSING':'META_REJECTED'});if(outcome.ok||outcome.status>=500)uncertain++;}
 }
 return {state:'processed',accepted,deferred,uncertain};
}
