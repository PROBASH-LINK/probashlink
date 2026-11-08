import {isCompanyId,type CompanyId} from '@/lib/companies/catalog';
import {thawabetDashboardSnapshot} from '@/lib/companies/dashboard-adapter';
import {ReadFailure,readJsonWithRetry} from '@/lib/dashboard/read-json';
import type {ManagementProfile} from '@/components/command-center/ManagementNavigation';
import type {Copy,OperationTask,OperationsSnapshot} from './model';

const record=(value:unknown):value is Record<string,unknown>=>typeof value==='object'&&value!==null&&!Array.isArray(value);
const invalid=()=>new Error('OPERATIONS_DATA_UNVERIFIED');
const count=(value:unknown):number=>{if(typeof value!=='number'||!Number.isSafeInteger(value)||value<0)throw invalid();return value;};
const text=(bn:string,en:string):Copy=>({bn,en});
const requiredStages=['medical','visa','permission','manpower','ticket'] as const;

export function operationsCanRead(company:CompanyId,profile:ManagementProfile):boolean{
 return isCompanyId(company)&&['Admin','Operations'].includes(profile.role??'')&&(profile.role!=='Operations'||typeof profile.username==='string'&&!!profile.username.trim()&&typeof profile.name==='string'&&!!profile.name.trim())&&(typeof profile.id==='string'?profile.id.trim().length>0:typeof profile.id==='number'&&Number.isSafeInteger(profile.id)&&profile.id>0);
}
export function operationsIdentity(company:CompanyId,profile:ManagementProfile,sessionScope:string):string{
 return JSON.stringify([sessionScope,company,String(profile.id),profile.username??'',profile.role??'']);
}
export function operationsRequestKey(identity:string,revision:number):string{return JSON.stringify([identity,revision]);}

/** Only existing summary fields are displayed; this never constructs individual case tasks. */
export function parseOperationsSnapshot(value:unknown,company:CompanyId):OperationsSnapshot{
 if(!isCompanyId(company))throw invalid();
 if(!record(value)||(value.company!==undefined&&value.company!==company))throw invalid();
 const overview:unknown=company==='alislah'?value:thawabetDashboardSnapshot(value,company);
 if(!record(overview)||typeof overview.checkedAt!=='string'||!Number.isFinite(Date.parse(overview.checkedAt))||typeof overview.today!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(overview.today)||new Date(`${overview.today}T12:00:00Z`).toISOString().slice(0,10)!==overview.today)throw invalid();
 const passports=count(overview.passports),active=count(overview.activePassports),leads=count(overview.leads),today=count(overview.followupsToday),overdue=count(overview.followupsOverdue);
 if(active>passports||today>leads||overdue>leads||!Array.isArray(overview.processing)||overview.processing.length>50)throw invalid();
 const stages=new Map<string,number>();
 for(const stage of overview.processing){
  if(!record(stage)||typeof stage.key!=='string'||!stage.key||stages.has(stage.key))throw invalid();
  const value=count(stage.count);if(value>passports)throw invalid();stages.set(stage.key,value);
 }
 if(requiredStages.some(stage=>!stages.has(stage)))throw invalid();
 const tasks:OperationTask[]=[];
 const add=(task:OperationTask)=>{if(task.count!==undefined&&task.count>0)tasks.push(task);};
 const summarySteps=[text('বর্তমান তালিকা খুলে রেকর্ডের অবস্থা দেখুন।','Open the existing list and check the record status.'),text('যে রেকর্ডে কাজ করবেন, তার অনুমোদিত ফর্ম ব্যবহার করুন।','Use the existing authorized form for the record you work on.')];
 add({id:'summary-followups-overdue',kind:'summary',title:text('সময়সীমা পেরোনো ফলো-আপ','Overdue follow-ups'),reference:'Follow-up summary',category:'followup',state:'attention',count:overdue,description:text('এই কোম্পানির নির্ধারিত তারিখ পেরোনো ফলো-আপের সংখ্যা। দায়িত্ব ও পরবর্তী কাজ মূল তালিকায় দেখুন।','Company follow-ups past their scheduled date. Check owners and next actions in the existing list.'),steps:summarySteps,destination:'followups'});
 add({id:'summary-followups-today',kind:'summary',title:text('আজ নির্ধারিত ফলো-আপ','Follow-ups scheduled today'),reference:'Follow-up summary',category:'followup',state:'waiting',count:today,description:text('আজ যোগাযোগের জন্য নির্ধারিত রেকর্ডের সারাংশ; পৃথক কাজ বা ব্যক্তির ডেডলাইন নয়।','Summary of records scheduled for follow-up today; not an individual task or personal deadline.'),steps:summarySteps,destination:'followups'});
 add({id:'summary-active-passports',kind:'summary',title:text('চলমান পাসপোর্ট','Active passports'),reference:'Passport summary',category:'processing',state:'active',count:active,description:text('এই কোম্পানির চলমান পাসপোর্ট রেকর্ড। অগ্রগতির ধাপগুলো মূল ওয়ার্কফ্লোতে দেখুন।','Active passport records for this company. Check individual stages in the existing workflow.'),steps:summarySteps,destination:'passports'});
 const definitions:Array<{key:typeof requiredStages[number];title:Copy;category:OperationTask['category'];state:OperationTask['state'];destination:OperationTask['destination'];reference:string}>=[
  {key:'medical',title:text('মেডিকেল FIT নথিভুক্ত','Medical FIT recorded'),category:'medical',state:'done',destination:'medical',reference:'Medical status = FIT'},
  {key:'visa',title:text('ভিসা স্ট্যাম্পিং নথিভুক্ত','Visa stamping recorded'),category:'processing',state:'done',destination:'workflow',reference:'Visa stamping summary'},
  {key:'permission',title:text('BMET অনুমতির কাজ চলছে','BMET permission processing'),category:'bmet',state:'active',destination:'bmet',reference:'BMET permission summary'},
  {key:'manpower',title:text('ম্যানপাওয়ার কার্ড নথিভুক্ত','Manpower card recorded'),category:'bmet',state:'done',destination:'bmet',reference:'Manpower card summary'},
  {key:'ticket',title:text('টিকেট ইস্যু নথিভুক্ত','Ticket issued recorded'),category:'processing',state:'done',destination:'workflow',reference:'Ticket issued summary'},
 ];
 for(const stage of definitions)add({id:`summary-${stage.key}`,kind:'summary',title:stage.title,reference:stage.reference,category:stage.category,state:stage.state,destination:(company==='mahmuda'||company==='ayman')&&(stage.destination==='medical'||stage.destination==='bmet')?'workflow':stage.destination,count:stages.get(stage.key)!,description:text('অফিসের নথিভুক্ত status-এর গণনা। একই পাসপোর্ট একাধিক ধাপে থাকতে পারে; এটি সম্পূর্ণ কেস শেষ হওয়ার নিশ্চয়তা নয়।','Count of recorded status values. One passport can appear in several stages; this does not confirm completion of the whole case.'),steps:summarySteps});
 return {
  company,checkedAt:overview.checkedAt,
  scope:text('এই কোম্পানির অনুমোদিত সারাংশ','Authorized company-wide summary'),
  queueNote:text('এগুলো রেকর্ডের সারাংশ, পৃথক কাজ নয়। ধাপগুলোর সংখ্যা যোগ করলে মোট কেস পাওয়া যাবে না।','These are record summaries, not individual tasks. Stage counts overlap and must not be added into a case total.'),
  metrics:[
   {id:'active',label:text('চলমান পাসপোর্ট','Active passports'),note:text('কোম্পানির নথিভুক্ত রেকর্ড','Company records'),value:active,tone:'neutral'},
   {id:'overdue',label:text('ফলো-আপ বাকি','Overdue follow-ups'),note:text('নির্ধারিত তারিখ পেরিয়েছে','Past the scheduled date'),value:overdue,tone:'danger'},
   {id:'today',label:text('আজকের ফলো-আপ','Today’s follow-ups'),note:text('আজ নির্ধারিত যোগাযোগ','Scheduled for today'),value:today,tone:'amber'},
   {id:'visa',label:text('ভিসা স্ট্যাম্পিং','Visa stamping'),note:text('নথিভুক্ত status-এর গণনা','Count of recorded status'),value:stages.get('visa')!,tone:'success'},
  ],tasks,
  channels:[{id:'whatsapp',name:text('WhatsApp','WhatsApp')},{id:'messenger',name:text('Messenger','Messenger')},{id:'website',name:text('ওয়েবসাইট চ্যাট','Website chat')}].map(channel=>({...channel,id:channel.id as 'whatsapp'|'messenger'|'website',state:'unknown',status:text('অবস্থা যাচাই হয়নি','Status not verified'),detail:text('এই সারাংশে সংযোগ বা চ্যানেলভিত্তিক সংখ্যা নেই।','This summary does not provide connection health or per-channel counts.'),count:null})),
 };
}

export async function loadOperationsSnapshot(company:CompanyId,profile:ManagementProfile,signal:AbortSignal):Promise<OperationsSnapshot>{
 if(!operationsCanRead(company,profile))throw new ReadFailure(403,'OPERATIONS_ACCESS_UNAVAILABLE');
 if(signal.aborted)throw new DOMException('Aborted','AbortError');
 if(profile.role==='Operations')return loadAssignedOperationsSnapshot(company,profile,signal);
 const endpoint=company==='alislah'?'/api/dashboard/overview':`/api/companies/${company}/report`;
 const value:unknown=await readJsonWithRetry(endpoint,signal);
 if(signal.aborted)throw new DOMException('Aborted','AbortError');
 return parseOperationsSnapshot(value,company);
}

/** Assignment is enforced by the server and verified on each displayed row. No company reports are read. */
export function parseAssignedOperationsPage(value:unknown,company:CompanyId,profile:ManagementProfile,filter:'all'|'today'|'overdue'){
 if(!operationsCanRead(company,profile)||profile.role!=='Operations'||!record(value)||!Array.isArray(value.rows)||value.rows.length>30||value.page!==0||(company==='alislah'?value.company!==undefined&&value.company!==company:value.company!==company))throw invalid();
 const total=count(value.total),today=value.today;
 if(typeof today!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(today)||!Number.isFinite(Date.parse(today))||new Date(`${today}T12:00:00Z`).toISOString().slice(0,10)!==today||total<value.rows.length||(total>0&&!value.rows.length))throw invalid();
 const identities=[profile.name,profile.username],seen=new Set<string>();
 const tasks:OperationTask[]=value.rows.map(row=>{
  if(!record(row)||!(typeof row.id==='number'&&Number.isSafeInteger(row.id)&&row.id>0||typeof row.id==='string'&&/^[1-9]\d{0,17}$/.test(row.id)&&Number.isSafeInteger(Number(row.id)))||seen.has(String(row.id))||typeof row.assigned_to!=='string'||!identities.includes(row.assigned_to)||typeof row.status!=='string'||!row.status)throw invalid();
  seen.add(String(row.id));const due=row.next_followup_date;
  if(due!==undefined&&due!==null&&due!==''&&(typeof due!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(due)||!Number.isFinite(Date.parse(due))||new Date(`${due}T12:00:00Z`).toISOString().slice(0,10)!==due))throw invalid();
  const overdue=typeof due==='string'&&!!due&&due<today&&['New','Contacted','Interested','Will Visit Office'].includes(row.status);
  if(filter==='today'&&(due!==today||['Not Interested','Recycled'].includes(row.status))||filter==='overdue'&&!overdue)throw invalid();
  const name=typeof row.name==='string'&&row.name.trim()?row.name.trim():`LEAD-${row.id}`;
  return {id:`assigned-lead-${row.id}`,kind:'case',title:text(name,name),reference:`LEAD-${row.id}`,category:'followup',state:overdue?'attention':row.status==='Verified'?'done':row.status==='New'?'active':'waiting',owner:row.assigned_to,...(due?{due:String(due)}:{}),description:text('নিজের বরাদ্দ করা লিড। যোগাযোগ ও নথির সর্বশেষ অবস্থা মূল লিডে দেখুন।','Your assigned lead. Open its workspace to check the latest communication and documents.'),steps:[text('বরাদ্দ করা লিড ও কথোপকথন খুলুন।','Open your assigned lead and conversation.'),text('রেকর্ডের অনুমোদিত ফর্ম দিয়ে পরবর্তী কাজ নথিভুক্ত করুন।','Use the authorized record form to record the next step.')],destination:'followups'};
 });
 return {total,today,tasks};
}
async function loadAssignedOperationsSnapshot(company:CompanyId,profile:ManagementProfile,signal:AbortSignal):Promise<OperationsSnapshot>{
 const endpoint=company==='alislah'?'/api/lead-center':`/api/companies/${company}/read-model`;
 const [all,today,overdue]=await Promise.all((['all','today','overdue'] as const).map(async filter=>{
  const query=new URLSearchParams({view:company==='alislah'?'inbox':'lead-inbox',status:filter,page:'0',country:'All'});
  const value=await readJsonWithRetry(`${endpoint}?${query}`,signal);if(signal.aborted)throw new DOMException('Aborted','AbortError');
  return parseAssignedOperationsPage(value,company,profile,filter);
 }));
 if(all.today!==today.today||all.today!==overdue.today||today.total>all.total||overdue.total>all.total)throw invalid();
 return {company,checkedAt:new Date().toISOString(),scope:text('শুধু আপনার বরাদ্দ করা কাজ','Only your assigned work'),queueNote:text('সর্বশেষ ৩০টি বরাদ্দ করা লিড। পুরো তালিকা ও প্রসেসিং সংশ্লিষ্ট কাজের পেজে দেখুন।','The latest 30 assigned leads. Open the relevant workspace for the full list and passport processing.'),tasks:all.tasks,
  metrics:[{id:'assigned',label:text('বরাদ্দ করা লিড','Assigned leads'),note:text('শুধু নিজের দায়িত্বে','Assigned to you'),value:all.total,tone:'neutral'},{id:'overdue',label:text('ফলো-আপ বাকি','Overdue follow-ups'),note:text('নির্ধারিত তারিখ পেরিয়েছে','Past the scheduled date'),value:overdue.total,tone:'danger'},{id:'today',label:text('আজকের ফলো-আপ','Today’s follow-ups'),note:text('আজ নির্ধারিত যোগাযোগ','Scheduled for today'),value:today.total,tone:'amber'},{id:'processing',label:text('প্রসেসিং','Processing'),note:text('ওয়ার্কফ্লোতে বিস্তারিত দেখুন','Open workflow for details'),value:null,tone:'success'}],
  channels:[{id:'whatsapp',name:text('WhatsApp','WhatsApp')},{id:'messenger',name:text('Messenger','Messenger')},{id:'website',name:text('ওয়েবসাইট চ্যাট','Website chat')}].map(channel=>({...channel,id:channel.id as 'whatsapp'|'messenger'|'website',state:'unknown',status:text('ইনবক্সে দেখুন','Check inbox'),detail:text('নিজের বরাদ্দ করা কথোপকথনে ডেলিভারি ও উত্তর পাঠানোর অবস্থা দেখুন।','Check delivery and reply permissions in your assigned conversations.'),count:null}))};
}
