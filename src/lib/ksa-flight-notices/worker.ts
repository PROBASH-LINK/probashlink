import 'server-only';
import {createHash} from 'node:crypto';
import {attachment} from './attachment';
import {exactTemplate,FLIGHT_PHONE,FLIGHT_WABA,GRAPH,ID,messagePayload,photoTemplateApproved,parameters,PHONE,sameNotice,templates,validJob,WAID,type NoticeJob,type TemplateKey} from './model';

type Store={
  rpc:(name:string,args?:Record<string,unknown>)=>PromiseLike<{data:unknown;error:unknown}>;
  storage:Parameters<typeof attachment>[1];
};
const isRecord = (value: unknown): value is Record<string,unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
type Sender={company?:string;enabled?:boolean;phoneId:string;wabaId:string;version:string;token:string};
const validSender=(c:unknown):c is Sender=>isRecord(c)&&c.company==='alislah'&&c.enabled===true&&c.phoneId===FLIGHT_PHONE&&c.wabaId===FLIGHT_WABA&&c.version==='v25.0'&&typeof c.token==='string'&&c.token.length>=20&&c.token.length<=4096&&!/\s/.test(c.token);
const approvedKeys=Object.keys(templates) as TemplateKey[];
const auth=(c:Sender)=>({Authorization:'Bearer '+c.token});
export const manifestVersion='alislah-flight-bn-v1';
function observations(inventory:unknown[]){
  const result=[];
  for(const key of approvedKeys){
    const matches=inventory.filter(r=>isRecord(r)&&r.name===templates[key].name&&r.language==='bn');
    if(matches.length!==1||!exactTemplate(matches[0],key))return null;
    const row=matches[0] as {id:string;name:string;language:string;category:string;status:string;components:{type:string;format?:string;text?:string;buttons?:{type:string;text:string;url?:string}[]}[]};
    if(typeof row.id!=='string'||!/^\d{5,32}$/.test(row.id))return null;
    const header=row.components.find(r=>r.type==='HEADER'),body=row.components.find(r=>r.type==='BODY')!,button=row.components.find(r=>r.type==='BUTTONS')!.buttons![0];
    const canonical={name:row.name,language:row.language,category:row.category,components:[
      ...(header?[{type:'HEADER',format:header.format}]:[]),{type:'BODY',text:body.text},{type:'BUTTONS',buttons:[{type:button.type,text:button.text,...(button.type==='URL'?{url:button.url}:{})}]},
    ]};
    const sha256=createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
    result.push({name:row.name,templateId:row.id,status:row.status,language:row.language,category:row.category,wabaId:FLIGHT_WABA,phoneId:FLIGHT_PHONE,sha256});
  }
  return result;
}
async function inventory(c:Sender,transport:typeof fetch){
  let after='';const seen:unknown[]=[];
  for(let page=0;page<8;page++){
    const params=new URLSearchParams({fields:'id,name,status,category,language,components',limit:'100',...(after?{after}:{})});
    const response=await transport(GRAPH+'/'+FLIGHT_WABA+'/message_templates?'+params,{headers:auth(c),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(9000)});
    if(!response.ok)return null;
    const data=await response.json();if(!Array.isArray(data.data))return null;seen.push(...data.data);
    if(!data.paging?.next){
      const required=observations(seen);
      return required && {required,photoApproved:photoTemplateApproved(seen)};
    }
    after=data.paging.cursors?.after;if(typeof after!=='string'||!after||after.length>2048)return null;
  }
  return null;
}
async function uploadMedia(store:Store,c:Sender,j:NoticeJob,transport:typeof fetch){
  const file=await attachment(j,store.storage);
  const form=new FormData();form.set('messaging_product','whatsapp');form.set('type','application/pdf');
  form.set('file',new Blob([new Uint8Array(file.bytes)],{type:'application/pdf'}),file.name);
  const response=await transport(GRAPH+'/'+FLIGHT_PHONE+'/media',{method:'POST',headers:auth(c),body:form,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error('FLIGHT_MEDIA_UNAVAILABLE');
  const data=await response.json();if(typeof data.id!=='string'||!/^\d{5,40}$/.test(data.id))throw Error('FLIGHT_MEDIA_UNVERIFIED');return {id:data.id,name:file.name};
}
async function rpc(store:Store,name:string,args:Record<string,unknown>={}){
  const result=await store.rpc(name,args);
  if(result.error)throw Error('FLIGHT_NOTICE_STORE_UNAVAILABLE');return result.data;
}
export async function dispatchFlightNotices(store:Store,transport:typeof fetch=fetch,deadline=Date.now()+105000,
  photoSenderConfigured=/^[a-f0-9]{64}$/.test(process.env.ALISLAH_PICKUP_WORKER_SHA256??'')){
  const counts={accepted:0,blocked:0,unknown:0,rejected:0,deferred:0};
  const gate=await rpc(store,'alislah_ksa_template_probe');
  if(!isRecord(gate)||gate.manifestVersion!==manifestVersion||(!gate.armed&&!gate.enabled))return {state:'idle',...counts};
  if(gate.enabled && await rpc(store,'alislah_ksa_notice_gate')!==true)return{state:'idle',...counts};
  const sender=await rpc(store,'alislah_ksa_notice_sender');
  if(!validSender(sender))return {state:'sender_unverified',...counts};
  const verified=await inventory(sender,transport);
  if(!verified)return {state:'template_approval_required',...counts};
  if(!gate.enabled){
    const result=await rpc(store,'alislah_ksa_template_review',{p_manifest_version:manifestVersion,p_observations:verified.required});
    if(!isRecord(result)||result.ok!==true||result.enabled!==true)return{state:'activation_pending',...counts};
    if(await rpc(store,'alislah_ksa_notice_gate')!==true)return{state:'enabled_for_future_assignments',...counts};
  }
  for(let n=0;n<4&&Date.now()+37000<deadline;n++){
    const claimed=await rpc(store,'alislah_ksa_notice_claim',{p_limit:1});
    if(!Array.isArray(claimed)||claimed.length>1)throw Error('FLIGHT_NOTICE_INVALID_CLAIM');
    if(!claimed.length)break;
    const j=claimed[0];
    if(!isRecord(j)||typeof j.jobId!=='string'||typeof j.leaseId!=='string'||!ID.test(j.jobId)||!ID.test(j.leaseId))throw Error('FLIGHT_NOTICE_INVALID_CLAIM');
    const lease={p_job_id:j.jobId,p_lease_id:j.leaseId};
    async function finish(outcome:'accepted'|'known_failed'|'blocked'|'unknown'|'defer',providerId:string|null=null){
      const r=await rpc(store,'alislah_ksa_notice_finish',{...lease,p_outcome:outcome,p_provider_id:providerId});
      if(!isRecord(r)||r.ok!==true)throw Error('FLIGHT_NOTICE_RESULT_UNCONFIRMED');
    }
    if(!validJob(j)||!j.phone||!PHONE.test(j.phone)||!j.bindingRef||
      (j.role!=='saudi_rep'&&!PHONE.test(j.representativePhone??''))){
      await finish('blocked');counts.blocked++;continue;
    }
    try{parameters(j);}catch{await finish('blocked');counts.blocked++;continue;}
    const bound=await rpc(store,'alislah_ksa_notice_bind',{...lease,p_phone:j.phone,p_source:j.bindingRef});
    if(!isRecord(bound)||bound.ok!==true){await rpc(store,'alislah_ksa_notice_finish',{...lease,p_outcome:'blocked',p_provider_id:null});counts.blocked++;continue;}
    let media:{id:string;name:string}|undefined;
    try{
      if(j.kind==='ticket')media=await uploadMedia(store,sender,j,transport);
    }catch{await finish('defer');counts.deferred++;continue;}
    const freshSender=await rpc(store,'alislah_ksa_notice_sender');
    if(!validSender(freshSender)||freshSender.token!==sender.token||Date.now()+14000>=deadline){
      await finish('defer');counts.deferred++;continue;
    }
    // This one-time DB transition re-checks assignment version, sender and recipient consent.
    // Only a confirmed durable begin permits the provider message POST.
    const current=await rpc(store,'alislah_ksa_notice_context',lease);
    if(!current){await rpc(store,'alislah_ksa_notice_finish',{...lease,p_outcome:'blocked',p_provider_id:null});counts.blocked++;continue;}
    if(!validJob(current)||!sameNotice(j,current)){await finish('blocked');counts.blocked++;continue;}
    const payload=messagePayload(current,media,photoSenderConfigured && verified.photoApproved);
    let result:Response,body:{messages?:{id?:string}[];contacts?:{wa_id?:string}[];error?:{code?:number;is_transient?:boolean}};
    try{
      result=await transport(GRAPH+'/'+FLIGHT_PHONE+'/messages',{method:'POST',headers:{...auth(freshSender),'Content-Type':'application/json'},body:JSON.stringify(payload),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000)});
      body=await result.json();
    }catch{await finish('unknown');counts.unknown++;continue;}
    const id=body.messages?.length===1?body.messages[0]?.id:undefined;
    const sameRecipient=body.contacts===undefined || (Array.isArray(body.contacts)&&body.contacts.length===1&&body.contacts[0]?.wa_id===current.phone!.slice(1));
    if(result.ok&&sameRecipient&&typeof id==='string'&&WAID.test(id)){await finish('accepted',id);counts.accepted++;continue;}
    if(!result.ok&&result.status>=400&&result.status<500&&result.status!==408&&result.status!==429&&Number.isInteger(body.error?.code)&&body.error?.is_transient!==true){
      await finish('known_failed');counts.rejected++;
    }else{await finish('unknown');counts.unknown++;}
  }
  return {state:'processed',...counts};
}
