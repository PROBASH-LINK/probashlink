import {selectedAi} from '@/lib/ai-center/selection';
import {companies} from '@/lib/companies/catalog';
import 'server-only';
import {thawabetPublicKnowledge} from './thawabet-knowledge';
import {AccessError} from '@/lib/security/access';
import {type ThawabetAiContext} from './thawabet-server';
import {commandDeclarations,type CommandPorts,type CommandToolResult} from '@/lib/ai-center/command-tools';
import {commandInput,commandId,commandUuid,commandText,commandPhone,commandObject,resolveCommandDate,commandToday} from '@/lib/ai-center/command-validation';
import {generateCommandReply} from '@/lib/ai-center/command-server';
import {requireAiOwner} from '@/lib/ai-center/server';
import {credentials} from '@/lib/ai-center/credentials';
import {googleRequest} from '@/lib/ai-center/provider';
import {enterPlayground} from '@/lib/ai-center/playground';
import {issueCommandApproval} from '@/lib/ai-center/command-approval';
import {companyApprovalOwner} from './company';
import type {CommandSource} from '@/lib/ai-center/command-types';
import {createMedicalCommandTools} from '@/lib/ai-center/command-medical';
type Row=Record<string,unknown>;

export const thawabetPolicy='Operate only on Thawabet records. Permanent staff ownership is unchanged. AI may continue after assignment; after staff replies AI pauses for one hour. Normal WhatsApp 24-hour window applies; no template bypass. The review actions propose_followup and propose_whatsapp create drafts, never execute. Separately get_medical_check_status reads the selected company and start_medical_check can queue a server Wafid check after an explicit current instruction; queueing never means FIT or saved. Medical tools cannot configure or accept report values. Settings and knowledge approval use separate owner controls. Never claim job success or delivery without a verified result.';
export async function runThawabetCommand(context:ThawabetAiContext,request:Request,body:Record<string,unknown>){
 const company=context.company,identity=companies[company],root=`/management/companies/${company}?module=`;
 const input=commandInput(body);const release=enterPlayground(context.actor.user.id);
 try{
 const owner=await requireAiOwner(request),secret=await credentials(owner);
 const ai=await selectedAi(owner),model=ai.model;
 const sources:CommandSource[]=[];const footnotes=new Set<string>();let ambiguous=false;
 const leads=new Map<number,Row>(),chats=new Map<string,Row>();const now=new Date();
 const source=(label:string,module:string)=>{if(!sources.some(s=>s.label===label))sources.push({label,href:root+module});};
 const knowledge=async()=>{
 const fresh=await context.read('state');
 if(!Array.isArray(fresh.knowledge)||fresh.knowledge.length>200)throw new AccessError(409,'AI_COLLECTION_LIMIT');
 return thawabetPublicKnowledge(fresh.knowledge,fresh.shared_business_knowledge,company);
 };
 const medicalTools=createMedicalCommandTools(async()=>{const {createMedicalCheckPort}=await import('@/lib/medical-reports/server');return createMedicalCheckPort(company,request);},input.message,company);
 const declarations=commandDeclarations.filter(d=>['get_medical_check_status','start_medical_check','get_priorities','find_leads','get_followups','get_passport_work','find_passports','get_business_facts','get_lead_chat_report','find_whatsapp','propose_followup','propose_whatsapp'].includes(d.name));
 async function run(name:string,raw:unknown):Promise<CommandToolResult>{
 const declaration=declarations.find(d=>d.name===name);if(!declaration)throw new AccessError(400,'AI_TOOL_DENIED');
 const args=commandObject(raw,Object.keys(declaration.parameters.properties));
 if(name==='get_medical_check_status'||name==='start_medical_check'){
  const result=await medicalTools(name,args);if('clarification' in result)return result;
  sources.push({label:'Wafid চেকের বর্তমান অবস্থা',href:`/admin/ai/workspace?company=${company}`});
  return {medicalCheck:result};
 }
 if(name==='get_priorities'){
  source('Company business report','reports');
  const {staff,...report}=await context.read('report');
  footnotes.add('Staff directory-এর সংখ্যা পুরোনো সংরক্ষিত রেকর্ডসহ; এটি সক্রিয় login account-এর সংখ্যা নয়।');
  return {data:{...report,staffDirectoryRecords:staff,staffCountScope:'Stored directory records including historical staff; active login account count is not provided.'}};
 }
 if(name==='get_business_facts'){source('Company approved knowledge','connections');return {data:await knowledge()};}
 if(name==='get_passport_work'||name==='find_passports'){
  if(name==='find_passports'&&!['name','passport_no'].includes(String(args.field)))return {clarification:'Company passport search-এর জন্য passport number বা নাম দিন।'};
  const result=await context.read('passports',{search:name==='find_passports'?commandText(args.query,80):''});
  source('Company passport records','passports');footnotes.add('পাসপোর্টের তালিকা প্রথম পৃষ্ঠার নমুনা; status একা বিলম্বের কারণ প্রমাণ করে না।');
  return {data:{total:result.total,rows:Array.isArray(result.rows)?result.rows.map((r:Row)=>Object.fromEntries(['id','name','passport_no','status','medical_status','takamol_status','visa_status','bmet_status'].map(k=>[k,r[k]??null]))):[],scope:'First page only'}};
 }
 if(name==='find_leads'||name==='get_followups'){
  const filters:Row={status:'all'};
  if(name==='find_leads'){
   if(args.field==='id')filters.id=commandId(Number(args.query));else if(['name','mobile'].includes(String(args.field)))filters.search=commandText(args.query,80);else throw new AccessError(400,'AI_TOOL_DENIED');
  }else{
   if(!['today','overdue'].includes(String(args.when))||args.assignedTo)return {clarification:'Company follow-up-এর জন্য today বা overdue বলুন। নির্দিষ্ট lead-এর জন্য Lead ID দিন।'};
   filters.status=args.when;
  }
  const result=await context.read('leads',filters);if(!Array.isArray(result.rows)||!Number.isSafeInteger(result.total))throw new AccessError(503,'COMPANY_DATA_UNAVAILABLE');
  if(name==='find_leads'&&result.total!==1)ambiguous=true;
  result.rows.forEach((r:Row)=>leads.set(Number(r.id),r));source('Company leads & follow-ups','leads&view=followups');
  footnotes.add('Lead তালিকায় সর্বোচ্চ ৩০টি রেকর্ড দেখানো হয়; total সম্পূর্ণ matching গণনা।');
  return {data:{...result,shown:result.rows.length,complete:result.total<=result.rows.length}};
 }
 if(name==='find_whatsapp'||name==='get_lead_chat_report'){
  const filters:Row={};
  if(name==='find_whatsapp'){if(!['id','phone','name'].includes(String(args.field)))throw new AccessError(400,'AI_TOOL_DENIED');filters.field=args.field;filters.query=args.field==='phone'?commandPhone(args.query):commandText(args.query,120);filters.channel='whatsapp';}
  else if(args.conversationId){filters.field='id';filters.query=commandUuid(args.conversationId);}else if(args.leadId||args.assignedTo)return {clarification:'এই chat রিপোর্টে সঠিক conversation ID দিন, অথবা পুরো সাম্প্রতিক chat report চান।'};
  const result=await context.read('chats',filters);
  if(name==='find_whatsapp'&&result.total!==1)ambiguous=true;
  result.rows.forEach((r:Row)=>chats.set(String(r.id),r));source('Company conversation status','leads');
  footnotes.add('Chat রিপোর্ট সর্বশেষ ২০টি matching conversation-এর নমুনা; unread মানেই উত্তর বাকি নয়।');
  return {data:result};
 }
 if(ambiguous)return {clarification:'একাধিক বা শূন্য রেকর্ড পাওয়া গেছে। সঠিক Lead ID বা conversation ID দিয়ে নতুন নির্দেশ দিন।'};
 if(name==='propose_followup'){
  const id=commandId(args.leadId),lead=leads.get(id);if(!lead)return {clarification:'আগে সঠিক Lead ID দিয়ে বর্তমান lead যাচাই করুন।'};
  const nextDate=resolveCommandDate(args.nextDate,now);const days=(Date.parse(nextDate)-Date.parse(commandToday(now)))/86400000;
  if(days<0||days>366)throw new AccessError(400,'INVALID_FOLLOWUP_DATE');
  return {action:{kind:'followup',leadId:id,leadName:String(lead.name||''),assignedTo:String(lead.assigned_to||''),currentDate:typeof lead.next_followup_date==='string'?lead.next_followup_date.slice(0,10):null,nextDate,reason:commandText(args.reason,500)}};
 }
 if(name==='propose_whatsapp'){
  const id=commandUuid(args.conversationId),chat=chats.get(id);if(!chat||chat.channel!=='whatsapp')return {clarification:'সঠিক WhatsApp conversation ID দিয়ে আগে কথোপকথন যাচাই করুন।'};
  return {action:{kind:'whatsapp',conversationId:id,contactName:String(chat.contact_name||'Customer'),to:commandPhone(chat.phone_number),text:commandText(args.text,1500),reason:commandText(args.reason,500)}};
 }
 throw new AccessError(400,'AI_TOOL_DENIED');
 }
 const ports={knowledge,read:async()=>{throw new AccessError(403,'AI_TOOL_DENIED');},overview:async()=>{throw new AccessError(403,'AI_TOOL_DENIED');}} as CommandPorts;
 const reply=await generateCommandReply(input,ports,b=>googleRequest(`/models/${model}:generateContent`,ai.key,b),now,{company:`${identity.name} ${identity.license}`,companyKey:company,policy:thawabetPolicy.replaceAll('Thawabet',identity.name),declarations,registry:{sources,get footnotes(){return [...footnotes];},run,get ambiguous(){return ambiguous;}}});
 reply.sources=reply.sources.map(s=>s.href===root+'connections'?{...s,href:`/admin/ai/control?company=${company}`}:s);
 return reply.action?{...reply,approval:issueCommandApproval(reply.action,companyApprovalOwner(owner.userId,company),secret.gemini_api_key)}:reply;
 }finally{release();}
}
