import 'server-only';
import {createHash} from 'node:crypto';
import {buildTakamolTemplatePlan,type TemplatePlanInput} from './template-plan';

type Sender={enabled:true;company:'alislah';phoneId:string;wabaId:string;token:string;version:'v25.0'};
type Plan=ReturnType<typeof buildTakamolTemplatePlan>;
export type TakamolDeliveryPorts={
 sender:()=>Promise<Sender|null>;
 /** Exact reviewed provider components, hashed after JSON canonicalization. */
 templateHash:(name:string)=>Promise<string|null>;
 /** Atomic durable begin: recheck recipient membership, file ownership and job,
  * enforce unique plan.key, persist payload hash BEFORE returning true.
  * Sending/uncertain/accepted rows must never return true on retry. */
 begin:(key:string,payloadHash:string,payloadText?:string)=>Promise<boolean>;
 finish:(key:string,state:'accepted'|'uncertain',providerId:string|null)=>Promise<boolean>;
 transport?:typeof fetch;
};
function record(value:unknown):value is Record<string,unknown>{return !!value&&typeof value==='object'&&!Array.isArray(value);}
function canonical(value:unknown):string{
 if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
 if(record(value))return '{'+Object.keys(value).filter(key=>key!=='example').sort().map(key=>JSON.stringify(key)+':'+canonical(value[key])).join(',')+'}';
 return JSON.stringify(value);
}
export function templateComponentsHash(components:unknown){return createHash('sha256').update(canonical(components)).digest('hex');}
function validSender(s:Sender|null):s is Sender{return !!s&&s.enabled===true&&s.company==='alislah'&&s.phoneId==='1316430438228100'&&s.wabaId==='1388377416316756'&&s.version==='v25.0'&&typeof s.token==='string'&&s.token.length>=20&&s.token.length<=4096&&!/\s/.test(s.token);}
export function approvedTakamolTemplate(response:unknown,plan:Plan,hash:string){
 return approvedTakamolTemplateName(response,plan.payload.template.name,hash);
}
export function approvedTakamolTemplateName(response:unknown,name:string,hash:string){
 if(!record(response)||!Array.isArray(response.data)||!/^[a-f0-9]{64}$/.test(hash))return false;
 const matching=response.data.filter(t=>record(t)&&t.name===name&&t.language==='bn');
 if(matching.length!==1)return false;
 const t=matching[0];
 return t.status==='APPROVED'&&t.category==='UTILITY'&&Array.isArray(t.components)&&templateComponentsHash(t.components)===hash;
}
/** No automatic POST retry. Provider acceptance is not recipient delivery.
 * Caller supplies only server-resolved records and already verified Meta media.
 * This adapter is deliberately unusable without durable begin/finish and a
 * reviewed template manifest. It never reads credentials from browser inputs. */
export async function deliverTakamolNotice(input:TemplatePlanInput,ports:TakamolDeliveryPorts){
 const plan=buildTakamolTemplatePlan(input);
 const sender=await ports.sender();
 if(!validSender(sender))return {state:'setup_required' as const};
 const hash=await ports.templateHash(plan.payload.template.name);
 if(!hash)return {state:'template_unverified' as const};
 const transport=ports.transport??fetch;
 const options=()=>({headers:{Authorization:`Bearer ${sender.token}`},cache:'no-store' as const,redirect:'error' as const,signal:AbortSignal.timeout(15000)});
 // All reads are before the irreversible send boundary.
 try{
  const response=await transport(`https://graph.facebook.com/${sender.version}/${sender.wabaId}/message_templates?name=${plan.payload.template.name}&fields=name,status,category,language,components&limit=100`,options());
  if(!response.ok||!approvedTakamolTemplate(await response.json(),plan,hash))return {state:'template_unverified' as const};
 }catch{return {state:'deferred' as const};}
 const fresh=await ports.sender();
 if(!validSender(fresh)||fresh.token!==sender.token)return {state:'setup_required' as const};
 const payload={...plan.payload,biz_opaque_callback_data:'takamol:'+createHash('sha256').update(plan.key).digest('hex')};
 const digest=createHash('sha256').update(canonical(payload)).digest('hex');
 // If begin's response is lost it may already have committed: do not POST.
 try{if(!await ports.begin(plan.key,digest,canonical(payload)))return {state:'deferred' as const};}catch{return {state:'pending_reconciliation' as const};}
 let id:string|null=null;
 try{
  const response=await transport(`https://graph.facebook.com/${sender.version}/${sender.phoneId}/messages`,{...options(),method:'POST',headers:{...options().headers,'Content-Type':'application/json'},body:JSON.stringify(payload)});
  if(!response.ok)throw Error('UNCONFIRMED');
  const data=await response.json();
  const candidate=data?.messages?.length===1?data.messages[0]?.id:null;
  if(typeof candidate!=='string'||!/^wamid\.[A-Za-z0-9+/=_-]{1,190}$/.test(candidate))throw Error('UNCONFIRMED');
  id=candidate;
 }catch{
  try{await ports.finish(plan.key,'uncertain',null);}catch{/* Durable sending state prevents retry. */}
  return {state:'uncertain' as const};
 }
 try{return {state:await ports.finish(plan.key,'accepted',id)?'accepted' as const:'pending_reconciliation' as const};}
 catch{return {state:'pending_reconciliation' as const};}
}
