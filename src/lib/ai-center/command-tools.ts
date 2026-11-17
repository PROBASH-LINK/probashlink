import 'server-only';
import type { CommandAction, CommandHandoff, CommandSource } from './command-types';
import { CommandInputError, commandDate, commandFilter, commandId, commandMessage, commandNameFilter, commandObject, commandPhone, commandText, commandToday, commandUuid, resolveCommandDate } from './command-validation';
import { decimal, storedMinor, type Overview } from '@/lib/dashboard/overview';
import { AccessError } from '@/lib/security/access';
import { lookupPassport } from '@/lib/tools/passport-server';
import { normalizePassportNumber, PassportInputError } from '@/lib/tools/passport';
import { validateBusinessMemory, type BusinessMemory } from './business-memory';
import { createMedicalCommandTools, type MedicalCheckPort, type MedicalCommandResult } from './command-medical';

type Row = Record<string, unknown>;
export type CommandReader = (table:string, query:URLSearchParams, headers?:Headers, method?:'GET'|'HEAD') => Promise<Response>;
export type CommandPorts = { read:CommandReader; overview:()=>Promise<Overview>; knowledge:()=>Promise<{approved:boolean; approvedAt:string|null; data?:Record<string,unknown>}>; memory?:()=>Promise<BusinessMemory|null>; medicalCheck?:()=>Promise<MedicalCheckPort> };
const root = '/management/dashboard';
const leadColumns = 'id,name,status,assigned_to,next_followup_date,target_country,trade';
const passportColumns = 'id,name,passport_no,country,staff,status,medical_status,takamol_status,mofa_status,tasheer_status,visa_status,bmet_status,ticket_status,is_delivered,flight_date';
const receiptColumns = 'id,voucher_no,date,passport_id,passport_name,amount,status';
const properties = (items:Record<string,unknown>,required=Object.keys(items)) => ({type:'OBJECT',properties:items,...(required.length?{required}:{})});
const str = {type:'STRING'};
const num = {type:'INTEGER'};
const choice = (values:string[]) => ({type:'STRING',enum:values});
export const LEAD_CHAT_COMMAND_POLICY = 'Lead/chat policy: the first assigned staff member permanently owns the lead and its linked conversation. Late customer replies return to that same owner. Never propose automatic or manual reassignment, including Admin reassignment. After an unanswered customer inbound waits 30 minutes, customer AI may reply with approved public business facts only; it never takes ownership. Opening a conversation can request one idempotent official WhatsApp API welcome; the server checks the customer 24-hour window and requires an approved template outside it. A policy is not proof of deployment, a running scheduler, sending or delivery. Owner commands may read reports, propose a follow-up date or public WhatsApp draft, or propose pausing/resuming fallback for one exact linked conversation. Fallback resume applies to future inbound only. No arbitrary task, settings/role change, bulk write, reassignment or unapproved template send is supported.';
export const commandDeclarations = [
  {name:'get_priorities',description:'Current exact business overview, follow-up counts, processing-stage counts and finance totals computed by the backend.',parameters:properties({})},
  {name:'find_leads',description:'Find bounded live leads by ID, name or mobile. Duplicate names need user clarification before any draft.',parameters:properties({field:choice(['id','name','mobile']),query:str})},
  {name:'get_followups',description:'Read up to 20 due or overdue leads. Optional exact assigned staff username. Counts apply to the complete filtered set; rows may be a sample.',parameters:properties({when:choice(['today','overdue','date']),date:str,assignedTo:str},['when'])},
  {name:'get_passport_work',description:'Read up to 12 active passport records and their stored stage statuses. An incomplete stage alone does not prove delay.',parameters:properties({})},
  {name:'find_passports',description:'Read passport status by ID, passport number or name. Full identity documents and banking data are never returned.',parameters:properties({field:choice(['id','name','passport_no']),query:str})},
  {name:'get_medical_check_status',description:'Read this company\'s live Wafid queue, daily 10:00 Dhaka configuration and actual recent outcomes. Does not change configuration or run a check.',parameters:properties({})},
  {name:'start_medical_check',description:'Queue an official Wafid check for this company only. Requires an explicit current user instruction to check one exact passport number or all company Medical Pending passports. Optional passportNumber must appear exactly in that instruction; omit only for explicit company-wide Pending checks. Returns queued/idle, never immediate FIT. Cannot configure, receive reports or set medical values.',parameters:properties({passportNumber:str},[])},
  {name:'prepare_passport_summary',description:'Open the existing Passport Summary tool for one exact user-supplied passport number. Read-only lookup and navigation handoff only. No medical certificate is created, Wafid is not checked, and medical fields cannot be set. Ask for the exact number if absent.',parameters:properties({passportNumber:str})},
  {name:'find_receipts',description:'Read up to 20 matching receipts using a voucher number, passport number or passport record ID.',parameters:properties({field:choice(['voucher_no','passport_no','passport_id']),query:str})},
  {name:'reconcile_receipts',description:'Read one passport and all of its approved receipts, and calculate exact BDT totals and differences on the backend. No approval or payment.',parameters:properties({passportId:num})},
  {name:'get_business_facts',description:'Read approval-checked jobs, FAQs or company information shared with the customer AI. Missing approval means facts unavailable.',parameters:properties({topic:choice(['jobs','faqs','company'])})},
  {name:'get_business_context',description:'Read private owner-confirmed business context and unresolved owner questions. This is stored guidance, not proof that any automation or action is implemented. Conflicting values are withheld; ask the owner the pending question when relevant.',parameters:properties({})},
  {name:'get_lead_chat_policy',description:'Read the fixed owner-authorized lead ownership, 30-minute fallback and official welcome policy plus the exact supported command actions. This configuration does not prove deployment or delivery.',parameters:properties({})},
  {name:'get_lead_chat_report',description:'Read current linked lead conversations and message metadata only. Reports exact matching conversation total and explicitly sampled oldest pending inbound/count, 30-minute policy threshold, fallback pause and latest provider failure. Up to 8 most recently active conversations; never claim sample backlog counts cover all records. Optional exact lead ID, staff username, or conversation UUID. No transcript, credentials or settings.',parameters:properties({leadId:num,assignedTo:str,conversationId:str},[])},
  {name:'find_whatsapp',description:'Find an existing WhatsApp conversation by name, exact phone or UUID. Never invent recipients. Other channels are excluded.',parameters:properties({field:choice(['id','name','phone']),query:str})},
  {name:'propose_followup',description:'Prepare a follow-up date draft for a uniquely identified fetched lead. No save occurs. nextDate must be exact YYYY-MM-DD, today/tomorrow, আজ/আগামীকাল/পরশু; never infer an ambiguous date.',parameters:properties({leadId:num,nextDate:str,reason:str})},
  {name:'propose_whatsapp',description:'Prepare text only for an existing uniquely identified fetched WhatsApp conversation. Backend supplies exact destination. No send occurs.',parameters:properties({conversationId:str,text:str,reason:str})},
  {name:'propose_chat_fallback',description:'Prepare an owner review draft to pause or resume the 30-minute AI fallback for one exact linked conversation fetched with get_lead_chat_report conversationId in this request. Never changes staff owner; resume applies only to future customer inbound. No save occurs.',parameters:properties({conversationId:str,paused:{type:'BOOLEAN'},reason:str})},
];
export type CommandToolResult = {data?:unknown; action?:CommandAction; handoff?:CommandHandoff; handoffReply?:string; clarification?:string; medicalCheck?:MedicalCommandResult};
export function createCommandTools(ports:CommandPorts, now = new Date(), currentMessage = '') {
  const sources:CommandSource[] = [];
  const footnotes = new Set<string>();
  const medicalTools = createMedicalCommandTools(ports.medicalCheck, currentMessage, 'alislah');
  const leads = new Map<number,Row>(), conversations = new Map<string,Row>(), leadChats = new Map<string,Row>();
  let ambiguous = false, reads = 0;
  const addSource = (label:string, page:string, detail?:string) => {
    if (!sources.some(source => source.label===label && source.detail===detail)) sources.push({label,href:`${root}/${page}`, ...(detail?{detail}:{})});
  };
  async function rows(table:string, select:string, filters:Record<string,string>, limit=21, offset=0, order='id.asc') {
    if (++reads > 40) throw new CommandInputError('AI_COMMAND_READ_LIMIT');
    const response = await ports.read(table,new URLSearchParams({...filters,select,order,limit:String(limit),offset:String(offset)}),new Headers({Prefer:'count=exact'}));
    const text = await response.text();
    if (text.length > 200_000) throw new CommandInputError('AI_COMMAND_DATA_LIMIT');
    const data:unknown = JSON.parse(text);
    if (!Array.isArray(data) || data.length>limit || data.some(row=>!row||typeof row!=='object'||Array.isArray(row))) throw new CommandInputError('AI_COMMAND_DATA_UNAVAILABLE');
    const total = response.headers.get('content-range')?.split('/')[1];
    if (!total || !/^\d{1,8}$/.test(total)) throw new CommandInputError('AI_COMMAND_COUNT_UNAVAILABLE');
    return {rows:data as Row[], total:Number(total)};
  }
  const cleanLead = (row:Row) => ({id:row.id,name:row.name,status:row.status,assignedTo:row.assigned_to,nextDate:row.next_followup_date,country:row.target_country,trade:row.trade});
  const cleanPassport = (row:Row) => ({id:row.id,name:row.name,passportEnding:typeof row.passport_no==='string'?row.passport_no.slice(-4):null,country:row.country,staff:row.staff,status:row.status,medical:row.medical_status,takamol:row.takamol_status,mofa:row.mofa_status,tasheer:row.tasheer_status,visa:row.visa_status,bmet:row.bmet_status,ticket:row.ticket_status,delivered:row.is_delivered,flightDate:row.flight_date});
  const lookup = (args:Row, fields:string[]) => {
    commandObject(args,['field','query']);
    const field = commandText(args.field,30), query = commandText(args.query);
    if (!fields.includes(field)) throw new CommandInputError('AI_COMMAND_TOOL_DENIED');
    if (['id','passport_id'].includes(field)) {
      if (!/^[1-9]\d{0,14}$/.test(query)) throw new CommandInputError('AI_COMMAND_INVALID_RECORD');
      return {field,query,filters:{[field]:`eq.${commandId(Number(query))}`}};
    }
    if (field==='mobile' || field==='phone') {
      const phone=commandPhone(query), variants=phone.startsWith('8801')?[phone,`+${phone}`,phone.slice(2)]:[phone,`+${phone}`];
      return {field,query,filters:{[field==='phone'?'phone_number':'mobile']:`in.(${variants.map(commandFilter).join(',')})`}};
    }
    if (field==='name') return {field,query,filters:{name:`ilike.${commandNameFilter(query)}`}};
    if (!/^[A-Za-z0-9 -]{2,40}$/.test(query)) throw new CommandInputError('AI_COMMAND_INVALID_SEARCH');
    return {field,query,filters:{[field]:`ilike.${commandFilter(query)}`}};
  };
  function matching(result:{rows:Row[];total:number}, kind:'lead'|'passport'|'receipt'|'conversation') {
    if (result.total>1 && (kind==='lead'||kind==='conversation')) ambiguous=true;
    return {matches:result.total,shown:Math.min(result.rows.length,20),complete:result.total<=20,needsClarification:result.total!==1};
  }
  async function run(name:string, raw:unknown):Promise<CommandToolResult> {
    const args=commandObject(raw??{},commandDeclarations.find(tool=>tool.name===name)?.parameters?Object.keys(commandDeclarations.find(tool=>tool.name===name)!.parameters.properties):[]);
    if (name === 'get_medical_check_status' || name === 'start_medical_check') {
      const result = await medicalTools(name, args);
      if ('clarification' in result) return result;
      sources.push({label:'Wafid চেকের বর্তমান অবস্থা',href:'/admin/ai/workspace?company=alislah'});
      return {medicalCheck:result};
    }
    if (name==='get_priorities') {
      commandObject(args,[]);
      const value=await ports.overview();
      addSource('বর্তমান ব্যবসার সারাংশ','','Dashboard-এর যাচাইকৃত গণনা');
      footnotes.add('হিসাবের পরিধি: প্রাপ্ত অর্থ সব সংরক্ষিত Approved রসিদের যোগফল; বকেয়া সব সংরক্ষিত পাসপোর্টের due-এর যোগফল। এগুলো শুধু আজকের আদায় বা আজকের বকেয়ার হিসাব নয়।');
      return {data:{today:value.today,checkedAt:value.checkedAt,leads:value.leads,followupsToday:value.followupsToday,followupsOverdue:value.followupsOverdue,pendingReceipts:value.pendingReceipts,activePassports:value.activePassports,stages:value.stages,processing:value.processing.map(({key,label,count})=>({key,label,count})),finance:{available:value.finance.available,received:value.finance.received,outstanding:value.finance.outstanding,anomalies:value.finance.anomalies,currency:'BDT',scope:'All stored approved receipts / all passport outstanding amounts, not today only'}}};
    }
    if (name==='find_leads') {
      const query=lookup(args,['id','name','mobile']);
      const result=await rows('leads',leadColumns,query.filters);
      if(result.total===1 && result.rows.length===1)leads.set(commandId(result.rows[0].id),result.rows[0]);
      addSource('Lead lookup','my-leads',`${query.field}: ${query.field==='mobile'?'শেষ '+commandPhone(query.query).slice(-4):query.query}`);
      return {data:{...matching(result,'lead'),rows:result.rows.slice(0,20).map(cleanLead)}};
    }
    if (name==='get_followups') {
      const when=commandText(args.when,10);
      if(!['today','overdue','date'].includes(when)||(when!=='date'&&args.date!==undefined))throw new CommandInputError('AI_COMMAND_INVALID_DATE');
      const date=when==='date'?commandDate(args.date):commandToday(now);
      const filters:Record<string,string>={next_followup_date:`${when==='overdue'?'lt':'eq'}.${date}`,status:when==='overdue'?'in.(New,Contacted,Interested,Will Visit Office)':'not.in.(Not Interested,Recycled)'};
      if(args.assignedTo!==undefined)filters.assigned_to=`eq.${commandFilter(commandText(args.assignedTo,100))}`;
      const result=await rows('leads',leadColumns,filters);
      addSource('Follow-up তালিকা','follow-ups',`${when}: ${date}`);
      // Listing many due records does not authorize choosing one for a draft.
      return {data:{total:result.total,shown:Math.min(20,result.rows.length),complete:result.total<=20,rows:result.rows.slice(0,20).map(cleanLead),note:'Use find_leads with an explicitly user-selected record ID before preparing a draft.'}};
    }
    if (name==='get_passport_work') {
      commandObject(args,[]);
      const result=await rows('passport_list',passportColumns,{is_delivered:'not.is.true',status:'not.in.(Delivered,Completed,Returned)'},12);
      addSource('চলমান পাসপোর্টের কাজ','passports','প্রথম ১২টি active record; stage status delay-এর প্রমাণ নয়');
      return {data:{total:result.total,shown:result.rows.length,complete:result.total<=12,rows:result.rows.map(cleanPassport),note:'Stored stage status only. A pending/empty status alone does not establish why or how long work is delayed.'}};
    }
    if (name==='find_passports') {
      const query=lookup(args,['id','name','passport_no']);
      const result=await rows('passport_list',passportColumns,query.filters);
      addSource('পাসপোর্টের বর্তমান অবস্থা','passports',query.field==='passport_no'?`Passport ending ${query.query.slice(-4)}`:`${query.field}: ${query.query}`);
      return {data:{...matching(result,'passport'),rows:result.rows.slice(0,20).map(cleanPassport)}};
    }
    if (name==='prepare_passport_summary') {
      let passportNumber:string;
      try { passportNumber=normalizePassportNumber(args.passportNumber); }
      catch(error) {
        if(error instanceof PassportInputError)return {clarification:'Passport Summary খুলতে একটি সঠিক passport number লিখুন। নাম বা নমুনা placeholder দিয়ে রেকর্ড বাছাই করা যাবে না।'};
        throw error;
      }
      addSource('Passport Summary lookup','passports/workflow',`Passport ending ${passportNumber.slice(-4)}`);
      try {
        const summary=await lookupPassport(ports.read,passportNumber,now);
        // The complete medical source stays in this server boundary, outside model context.
        return {
          data:{name:summary.passport.name,passportEnding:summary.passport.passportNumber.slice(-4),externalCheck:'manual_wafid_required'},
          handoff:{kind:'passport-summary',passportNumber:summary.passport.passportNumber},
          handoffReply:`${summary.passport.name}-এর অফিসের রেকর্ড পাওয়া গেছে। নিচের বোতাম দিয়ে Passport Summary খুলুন, তারপর Search করে তথ্য যাচাই করুন। Wafid-এর ফল আলাদাভাবে যাচাই করতে হবে; কোনো মেডিকেল সনদ তৈরি হয়নি।`,
        };
      } catch(error) {
        if(error instanceof AccessError && error.code==='PASSPORT_NOT_FOUND')return {clarification:'এই passport number-এর অনুমতিপ্রাপ্ত রেকর্ড পাওয়া যায়নি। নম্বরটি মিলিয়ে আবার লিখুন।'};
        if(error instanceof AccessError && error.code==='PASSPORT_AMBIGUOUS')return {clarification:'এই passport number-এ একাধিক রেকর্ড আছে। অফিসে রেকর্ড যাচাই না হওয়া পর্যন্ত summary খোলা যাচ্ছে না।'};
        throw error;
      }
    }
    if (name==='find_receipts') {
      const query=lookup(args,['voucher_no','passport_no','passport_id']);
      const result=await rows('money_receipts',receiptColumns,query.filters);
      addSource('Money Receipts','money-receipt',query.field==='passport_no'?`Passport ending ${query.query.slice(-4)}`:`${query.field}: ${query.query}`);
      return {data:{...matching(result,'receipt'),currency:'BDT',rows:result.rows.slice(0,20)}};
    }
    if (name==='reconcile_receipts') {
      const id=commandId(args.passportId),passport=await rows('passport_list','id,name,amount,paid,due',{id:`eq.${id}`},1);
      addSource('রসিদ ও পাসপোর্টের হিসাব','money-receipt',`Passport ID ${id}`);
      addSource('পাসপোর্টে সংরক্ষিত হিসাব','passports',`Passport ID ${id}`);
      if(passport.total!==1||passport.rows.length!==1)return {data:{available:false,reason:'PASSPORT_NOT_FOUND'}};
      const receipts:Row[]=[];let total:number|undefined;
      do {
        const page=await rows('money_receipts','id,amount',{passport_id:`eq.${id}`,status:'eq.Approved'},1000,receipts.length);
        if(page.total>5000 || (total!==undefined&&total!==page.total))return {data:{available:false,reason:'RECEIPT_TOTAL_CHANGED_OR_LIMIT'}};
        total=page.total;
        if(!page.rows.length && receipts.length<total)return {data:{available:false,reason:'INCOMPLETE_RECEIPTS'}};
        receipts.push(...page.rows);
      }while(receipts.length<total);
      if(receipts.length!==total||new Set(receipts.map(row=>row.id)).size!==total)return {data:{available:false,reason:'RECEIPTS_CHANGED'}};
      const row=passport.rows[0];
      try {
        const amount=storedMinor(row.amount as string),paid=storedMinor(row.paid as string),due=storedMinor(row.due as string),approved=receipts.reduce((sum,item)=>sum+storedMinor(item.amount as string),0n);
        footnotes.add(`রসিদ মেলানোর পরিধি: শুধু Passport ID ${id}-এর সব সংরক্ষিত Approved রসিদ এবং ওই পাসপোর্টের amount, paid ও due মিলানো হয়েছে। পার্থক্য থাকলে আগের balance-সহ হিসাব যাচাই প্রয়োজন; কোনো রসিদ অনুমোদন বা অর্থ পরিশোধ করা হয়নি।`);
        return {data:{available:true,currency:'BDT',passportId:id,name:row.name,approvedReceiptCount:total,approvedReceiptTotal:decimal(approved),storedAmount:decimal(amount),storedPaid:decimal(paid),storedDue:decimal(due),paidMinusApproved:decimal(paid-approved),amountMinusPaidMinusDue:decimal(amount-paid-due),matches:paid===approved&&amount-paid===due,note:'Differences require accounting review; legacy opening balances may not be receipts. No records changed.'}};
      }catch{return {data:{available:false,reason:'STORED_MONEY_REQUIRES_REVIEW'}};}
    }
    if(name==='get_business_context') {
      commandObject(args,[]);
      let memory:BusinessMemory;
      try {
        if(!ports.memory)throw new Error('Unavailable');
        memory=validateBusinessMemory(await ports.memory());
      } catch { return {clarification:'মালিকের সংরক্ষিত ব্যবসার প্রসঙ্গ এখন নির্ভরযোগ্যভাবে পাওয়া যাচ্ছে না। ব্যবসা শেখান পেজে তথ্য যাচাই করুন; অনুমান করে কোনো নিয়ম বা সিদ্ধান্ত বলা হচ্ছে না।'}; }
      addSource('মালিকের সংরক্ষিত ব্যবসার প্রসঙ্গ','ai-center/control',`Updated ${memory.updatedAt}`);
      if(memory.conflicts.length) {
        const topics=[...new Set(memory.conflicts.map(conflict=>conflict.topic.length>80?`${conflict.topic.slice(0,79)}…`:conflict.topic))];
        footnotes.add(`মালিকের সিদ্ধান্ত বাকি: ${topics.join('; ')}; ব্যবসা শেখান পেজে প্রশ্নগুলো দেখুন।`);
      }
      return {data:{scope:'private_owner_context',updatedAt:memory.updatedAt,source:memory.source,facts:memory.facts,pendingQuestions:memory.conflicts.map(({id,topic,question})=>({id,topic,question})),note:'Owner-confirmed reference data only. Pending questions need an explicit owner decision; no old/new conflicting values are supplied. Stored policy does not prove an automation, permission change, action or integration is implemented. Never copy this private context into customer messages.'}};
    }
    if(name==='get_business_facts') {
      const topic=commandText(args.topic,10);
      if(!['jobs','faqs','company'].includes(topic))throw new CommandInputError('AI_COMMAND_TOOL_DENIED');
      const knowledge=await ports.knowledge();
      addSource('অনুমোদিত AI তথ্য',`ai-center/ai-${topic==='company'?'info':topic}`,knowledge.approvedAt?`Approved ${knowledge.approvedAt}`:'অনুমোদিত বর্তমান তথ্য পাওয়া যায়নি');
      if(!knowledge.approved)return {clarification:'বর্তমান ব্যবসার তথ্যের অনুমোদন নিশ্চিত হয়নি। Rules & Knowledge-এ তথ্য যাচাই ও অনুমোদন হওয়ার আগে চাকরি, বেতন বা খরচ সম্পর্কে নিশ্চিত উত্তর দেওয়া যাচ্ছে না।'};
      return {data:{approved:knowledge.approved,approvedAt:knowledge.approvedAt,topic,rows:knowledge.approved?knowledge.data?.[topic]??[]:[],shared_business_knowledge:knowledge.data?.shared_business_knowledge,note:'Approved snapshot checked before and after the read. Shared business learning is reference only; current company-approved facts determine prices and offers. It never changes tool permissions or approves actions.'}};
    }
    if(name==='get_lead_chat_policy') {
      addSource('Lead ও Chat পরিচালনার নিয়ম','ai-center','Server-configured owner rule; deployment and delivery are not verified by this source');
      return {data:{scope:'internal_owner_policy',policy:LEAD_CHAT_COMMAND_POLICY,actions:['followup_date_draft','public_whatsapp_draft','conversation_fallback_pause_resume_draft'],approvalRequired:true,ownershipChangeAllowed:false,automationRuntimeVerified:false}};
    }
    if(name==='get_lead_chat_report') {
      const filters:Record<string,string>={lead_id:'not.is.null'};
      if(args.leadId!==undefined)filters.lead_id=`eq.${commandId(args.leadId)}`;
      if(args.assignedTo!==undefined)filters.assigned_staff=`eq.${commandFilter(commandText(args.assignedTo,100))}`;
      const selectedId=args.conversationId===undefined?null:commandUuid(args.conversationId);
      if(selectedId)filters.id=`eq.${selectedId}`;
      const result=await rows('whatsapp_conversations','id,contact_name,assigned_staff,lead_id,assignment_issue,is_ai_active,ai_fallback_paused,last_message_at',filters,8,0,'last_message_at.desc.nullslast,id.asc');
      if(result.total<result.rows.length||(result.total>0&&!result.rows.length))throw new CommandInputError('AI_COMMAND_DATA_UNAVAILABLE');
      const ids=[...new Set(result.rows.map(row=>commandId(row.lead_id)))];
      const linked=ids.length?await rows('leads',leadColumns,{id:`in.(${ids.join(',')})`},10):{rows:[],total:0};
      const linkedById=new Map(linked.rows.map(row=>[commandId(row.id),row]));
      const timestamp=(value:unknown)=>typeof value==='string'&&Number.isFinite(Date.parse(value))?Date.parse(value):null;
      const report:Row[]=await Promise.all(result.rows.map(async conversation=>{
        const id=commandUuid(conversation.id),lead=linkedById.get(commandId(conversation.lead_id));
        const messageFilters={conversation_id:`eq.${id}`,sender_type:'in.(staff,ai)',created_at:`lte.${now.toISOString()}`};
        // Only metadata reaches the owner model. Latest successful response and
        // oldest later inbound are separate reads: a message burst never resets age.
        const [response,latest]=await Promise.all([
          rows('whatsapp_messages','id,sender_type,status,created_at',{...messageFilters,status:'in.(accepted,sent,delivered,read)'},1,0,'created_at.desc,id.desc'),
          rows('whatsapp_messages','id,sender_type,status,delivery_error_code,created_at',messageFilters,1,0,'created_at.desc,id.desc'),
        ]);
        if((response.total>0&&!response.rows.length)||(latest.total>0&&!latest.rows.length))throw new CommandInputError('AI_COMMAND_DATA_UNAVAILABLE');
        const responseAt=response.rows[0]?.created_at;
        if(response.rows.length&&timestamp(responseAt)===null)throw new CommandInputError('AI_COMMAND_DATA_UNAVAILABLE');
        const incomingFilters:Record<string,string>={conversation_id:`eq.${id}`,sender_type:'eq.customer',created_at:`lte.${now.toISOString()}`};
        if(responseAt)incomingFilters.and=`(created_at.gt.${responseAt})`;
        const [pending,newest]=await Promise.all([
          rows('whatsapp_messages','id,created_at',incomingFilters,1,0,'created_at.asc,id.asc'),
          rows('whatsapp_messages','id,created_at',incomingFilters,1,0,'created_at.desc,id.desc'),
        ]);
        if(newest.total!==pending.total)throw new CommandInputError('AI_COMMAND_DATA_CHANGED');
        const latestInbound=timestamp(newest.rows[0]?.created_at);
        const since=timestamp(pending.rows[0]?.created_at);
        if((pending.total>0&&(since===null||latestInbound===null))||(pending.total===0&&pending.rows.length))throw new CommandInputError('AI_COMMAND_DATA_UNAVAILABLE');
        const paused=typeof conversation.ai_fallback_paused==='boolean'?conversation.ai_fallback_paused:null;
        const ownerConsistent=Boolean(lead&&typeof lead.assigned_to==='string'&&lead.assigned_to&&lead.assigned_to===conversation.assigned_staff);
        if(selectedId===id&&ownerConsistent&&paused!==null)leadChats.set(id,conversation);
        const waitingMinutes=since===null?null:Math.max(0,Math.floor((now.getTime()-since)/60_000));
        const latestInboundWaitingMinutes=latestInbound===null?null:Math.max(0,Math.floor((now.getTime()-latestInbound)/60_000));
        const needsReview=paused===null||!ownerConsistent||Boolean(conversation.assignment_issue);
        const last=latest.rows[0];
        const failure=last&&['failed','needs_review'].includes(String(last.status))?{status:last.status,code:last.delivery_error_code??null,at:last.created_at}:null;
        return {conversationId:id,contactName:conversation.contact_name,leadId:conversation.lead_id,leadName:lead?.name??null,assignedTo:conversation.assigned_staff,leadOwner:lead?.assigned_to??null,ownerConsistent,
          aiActive:conversation.is_ai_active===true,fallbackPaused:paused,pendingCustomerMessages:pending.total,awaitingSince:since===null?null:new Date(since).toISOString(),waitingMinutes,
          latestUnansweredInboundAt:latestInbound===null?null:new Date(latestInbound).toISOString(),latestInboundWaitingMinutes,
          fallbackThresholdReached:latestInboundWaitingMinutes!==null&&latestInboundWaitingMinutes>=30,fallbackCandidateByStoredPolicy:latestInboundWaitingMinutes!==null&&latestInboundWaitingMinutes>=30&&paused===false&&!needsReview,
          needsReview,assignmentIssue:conversation.assignment_issue??null,runtimeEligibility:'unverified',
          lastAcceptedResponse:response.rows[0]??null,latestProviderFailure:failure};
      }));
      addSource('Lead Inbox রিপোর্ট','whatsapp-chat?view=leads',`Linked conversations: ${result.total}; shown ${report.length}`);
      addSource('Chat response metadata','whatsapp-chat','Accepted is provider acceptance, not delivery; no transcript was read');
      footnotes.add(`Lead/Chat রিপোর্ট: ${result.total}টি মিলে যাওয়া কথোপকথনের মধ্যে সর্বশেষ সক্রিয় ${report.length}টির message metadata পরীক্ষা করা হয়েছে। নিচের অপেক্ষা/ব্যর্থতার গণনা এই নমুনার জন্য; ৩০ মিনিটের threshold সর্বশেষ customer message থেকে গণনা করা হয়; পুরোনো backlog-এর বয়স আলাদা। এটি policy threshold, scheduler চালু বা AI reply পাঠানোর প্রমাণ নয়।`);
      const waitingDates=report.flatMap(row=>typeof row.awaitingSince==='string'?[row.awaitingSince]:[]).sort();
      return {data:{checkedAt:now.toISOString(),matchingConversations:result.total,shown:report.length,complete:result.total<=report.length,scope:'Up to 8 most recently active linked conversations. Counts below apply only to this sample; reads are not a transaction.',sample:{unansweredConversations:report.filter(row=>Number(row.pendingCustomerMessages)>0).length,pendingCustomerMessages:report.reduce((sum,row)=>sum+Number(row.pendingCustomerMessages),0),oldestUnansweredAt:waitingDates[0]??null,thresholdReached:report.filter(row=>row.fallbackThresholdReached===true).length,providerFailures:report.filter(row=>row.latestProviderFailure!==null).length,needsReview:report.filter(row=>row.needsReview===true).length},rows:report,note:'Provider accepted/sent counts as response submission only, not delivered/read. Private scheduler state, current membership eligibility and actual fallback due jobs are not exposed; confirm runtime holds in the operations monitor. The 30-minute threshold uses the latest unanswered inbound, separately from oldest backlog age. An unanswered row may still be paused, awaiting approval, in-flight or blocked; no automatic response success is implied. Report rows do not authorize actions; fetch the exact conversationId selected by the owner before a fallback draft.'}};
    }
    if(name==='propose_chat_fallback') {
      const id=commandUuid(args.conversationId),row=leadChats.get(id);
      if(typeof args.paused!=='boolean')throw new CommandInputError('AI_COMMAND_TOOL_DENIED');
      if(!row)return {data:{error:'FETCH_REQUIRED',instruction:'Call get_lead_chat_report with the exact owner-selected conversationId in this request. A linked lead with the same permanent staff owner and a known fallback state is required.'}};
      if(row.ai_fallback_paused===args.paused)return {clarification:args.paused?'এই কথোপকথনের AI fallback ইতোমধ্যে বন্ধ আছে।':'এই কথোপকথনের AI fallback ইতোমধ্যে চালু আছে।'};
      return {action:{kind:'chat_fallback',conversationId:id,contactName:typeof row.contact_name==='string'&&row.contact_name?row.contact_name:'Customer',leadId:commandId(row.lead_id),assignedTo:commandText(row.assigned_staff,200),currentPaused:row.ai_fallback_paused as boolean,nextPaused:args.paused,reason:commandText(args.reason,500)}};
    }
    if(name==='find_whatsapp') {
      const field=commandText(args.field,10),query=commandText(args.query);
      let filters:Record<string,string>;
      if(field==='id')filters={id:`eq.${commandUuid(query)}`};
      else if(field==='name')filters={contact_name:`ilike.${commandNameFilter(query)}`};
      else if(field==='phone')filters=lookup(args,['phone']).filters;
      else throw new CommandInputError('AI_COMMAND_TOOL_DENIED');
      const result=await rows('whatsapp_conversations','id,phone_number,contact_name,assigned_staff',filters);
      const valid=result.rows.filter(row=>{try {return typeof row.phone_number==='string' && commandPhone(row.phone_number).length>0;}catch{return false;}});
      if(result.total===1&&valid.length===1)conversations.set(commandUuid(valid[0].id),valid[0]);
      if(result.total>1)ambiguous=true;
      addSource('WhatsApp কথোপকথন','whatsapp-chat',field==='phone'?`Phone ending ${commandPhone(query).slice(-4)}`:`${field}: ${query}`);
      return {data:{matches:result.total,validWhatsAppMatches:valid.length,complete:result.total<=20,needsClarification:result.total!==1||valid.length!==1,rows:valid.slice(0,20).map(row=>({id:row.id,name:row.contact_name,phoneEnding:String(row.phone_number).slice(-4),assignedTo:row.assigned_staff}))}};
    }
    if(name==='propose_followup') {
      const id=commandId(args.leadId),row=leads.get(id);
      if(ambiguous)return {clarification:'সঠিক lead নিশ্চিত করতে lead ID বা মোবাইল নম্বর দিন। একই নামের একাধিক রেকর্ড থাকলে আগে একটি বেছে নিতে হবে।'};
      if(!row)return {data:{error:'FETCH_REQUIRED',instruction:'Call find_leads with field id and the exact user-selected lead ID in this request before propose_followup. If lookup is missing or ambiguous, ask for clarification; do not choose another record.'}};
      const currentDate=row.next_followup_date==null?null:commandDate(row.next_followup_date);
      const nextDate=resolveCommandDate(args.nextDate,now),reason=commandText(args.reason,500);
      if(currentDate===nextDate)return {clarification:`এই lead-এর follow-up ইতিমধ্যে ${nextDate} তারিখে আছে। নতুন তারিখ প্রয়োজন হলে নির্দিষ্ট করে বলুন।`};
      return {action:{kind:'followup',leadId:id,leadName:commandText(row.name,160),assignedTo:typeof row.assigned_to==='string'?row.assigned_to:'',currentDate,nextDate,reason}};
    }
    if(name==='propose_whatsapp') {
      const id=commandUuid(args.conversationId),row=conversations.get(id);
      if(ambiguous)return {clarification:'একটি বিদ্যমান WhatsApp কথোপকথনের সঠিক নম্বর বা conversation ID দিন। নিশ্চিত প্রাপক ছাড়া message draft তৈরি করা হয়নি।'};
      if(!row)return {data:{error:'FETCH_REQUIRED',instruction:'Call find_whatsapp with the exact user-selected conversation ID or phone in this request before propose_whatsapp. If the conversation is missing, ambiguous or not WhatsApp, ask for clarification; never invent a recipient.'}};
      return {action:{kind:'whatsapp',conversationId:id,to:commandPhone(row.phone_number),contactName:typeof row.contact_name==='string'&&row.contact_name?row.contact_name.slice(0,160):'WhatsApp contact',text:commandMessage(args.text),reason:commandText(args.reason,500)}};
    }
    throw new CommandInputError('AI_COMMAND_TOOL_DENIED');
  }
  return {run,sources,get footnotes(){return [...footnotes];},get ambiguous(){return ambiguous;}};
}
