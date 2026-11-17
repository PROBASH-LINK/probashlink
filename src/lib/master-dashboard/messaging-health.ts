export const messagingCompanies=['alislah','thawabet','srp','mahmuda','ayman'] as const;
export type MessagingCompany=typeof messagingCompanies[number];
export type HealthQueue={source:string;state:string;total:number;recent:number;oldest_at:string|null;next_eligible_at:string|null};
export type MessagingHealth={checked_at:string;companies:{company:MessagingCompany;channels:{channel:string;enabled:boolean;verified:boolean;sender_present:boolean}[];queues:HealthQueue[];outcomes:{state:string;total:number;recent:number;oldest_at:string|null}[];comments_acceptance:'separate_evidence';notification_policy:'freeform_window_only'|'sender_and_window'}[];devices:{registered:number;never_collected:number;oldest_collection:string|null;batch_limit:number}};
const count=(value:unknown):value is number=>Number.isSafeInteger(value)&&(value as number)>=0;
const date=(value:unknown)=>value===null||typeof value==='string'&&Number.isFinite(Date.parse(value));
const record=(value:unknown):value is Record<string,unknown>=>Boolean(value)&&typeof value==='object'&&!Array.isArray(value);
const sources=['manual','staff_alert','ai','mobile_push','public_comment','website_request'];
const states=['queued','pending_sender','pending_window','claimed','processing','sending','completed','complete','canceled','cancelled','failed','paused','review','uncertain','accepted','sent','delivered','read','incomplete','other'];
export function messagingHealth(value:unknown,scope:MessagingCompany|null=null):MessagingHealth{
 const fail=()=>{throw Error('MESSAGING_HEALTH_UNAVAILABLE');};
 if(!record(value)||typeof value.checked_at!=='string'||!date(value.checked_at)||!Array.isArray(value.companies)||!record(value.devices))return fail();
 const companies:MessagingHealth['companies']=[],seen=new Set<string>();
 for(const item of value.companies){
  if(!record(item)||!messagingCompanies.includes(item.company as MessagingCompany)||seen.has(String(item.company))||scope&&item.company!==scope||!Array.isArray(item.channels)||!Array.isArray(item.queues)||!Array.isArray(item.outcomes)||item.comments_acceptance!=='separate_evidence'||!['freeform_window_only','sender_and_window'].includes(String(item.notification_policy)))return fail();
  seen.add(String(item.company));
  const channels:MessagingHealth['companies'][number]['channels']=[],queues:HealthQueue[]=[],outcomes:MessagingHealth['companies'][number]['outcomes']=[];
  for(const c of item.channels){if(!record(c)||!['whatsapp','messenger','website','ultramsg','instagram'].includes(String(c.channel))||typeof c.enabled!=='boolean'||typeof c.verified!=='boolean'||typeof c.sender_present!=='boolean')return fail();channels.push({channel:String(c.channel),enabled:c.enabled,verified:c.verified,sender_present:c.sender_present});}
  for(const q of item.queues){if(!record(q)||!sources.includes(String(q.source))||!states.includes(String(q.state))||!count(q.total)||!count(q.recent)||q.recent>q.total||!date(q.oldest_at)||!date(q.next_eligible_at))return fail();queues.push({source:String(q.source),state:String(q.state),total:q.total,recent:q.recent,oldest_at:q.oldest_at as string|null,next_eligible_at:q.next_eligible_at as string|null});}
  for(const o of item.outcomes){if(!record(o)||!['failed','uncertain','pending_over_5m'].includes(String(o.state))||!count(o.total)||!count(o.recent)||o.recent>o.total||!date(o.oldest_at))return fail();outcomes.push({state:String(o.state),total:o.total,recent:o.recent,oldest_at:o.oldest_at as string|null});}
  companies.push({company:item.company as MessagingCompany,channels,queues,outcomes,comments_acceptance:'separate_evidence',notification_policy:item.notification_policy as 'freeform_window_only'|'sender_and_window'});
 }
 if(companies.length!==(scope?1:5)||!count(value.devices.registered)||!count(value.devices.never_collected)||!count(value.devices.batch_limit)||!date(value.devices.oldest_collection))return fail();
 return {checked_at:value.checked_at,companies,devices:{registered:value.devices.registered,never_collected:value.devices.never_collected,oldest_collection:value.devices.oldest_collection as string|null,batch_limit:value.devices.batch_limit}};
}
export function messagingNextAction(source:string,state:string):string{
 if(state==='pending_sender')return 'কোম্পানির verified WhatsApp sender সেটআপ সম্পন্ন করুন; এর মধ্যে Lead Center-এর কাজ দেখুন।';
 if(state==='pending_window')return 'স্টাফ নিজের WhatsApp থেকে কোম্পানিকে মেসেজ করে reply window খুলবেন; এর মধ্যে in-app কাজ দেখুন।';
 if(['uncertain','review','pending_over_5m','sending','claimed','processing'].includes(state))return 'Provider result ও callback মিলিয়ে যাচাই করুন। নিশ্চিত ফল ছাড়া একই মেসেজ আবার পাঠাবেন না।';
 if(state==='failed')return 'ব্যর্থতার কারণ ও provider result যাচাই করে নিরাপদ পরবর্তী পদক্ষেপ ঠিক করুন।';
 if(state==='paused')return 'কেন স্থগিত আছে এবং human notification policy মিলিয়ে দেখুন।';
 if(source==='website_request'&&state==='incomplete')return 'মূল request ID ও কথোপকথন মিলিয়ে দেখুন; এটি নিজে থেকেই হারানো customer প্রমাণ করে না।';
 if(source==='mobile_push'&&state==='queued')return 'Dispatcher, device session ও push provider credential readiness যাচাই করুন।';
 if(['accepted','sent'].includes(state))return 'Provider গ্রহণ করেছে; device/customer delivery আলাদা প্রমাণ প্রয়োজন।';
 return state==='queued'?'পরবর্তী eligible worker cycle-এর অপেক্ষায়।':'রেকর্ডের সংরক্ষিত অবস্থা।';
}
