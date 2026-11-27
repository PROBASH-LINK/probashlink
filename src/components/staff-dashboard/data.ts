import {isCompanyId,type CompanyId} from '@/lib/companies/catalog';
import {ReadFailure,readJsonWithRetry} from '@/lib/dashboard/read-json';
import type {ManagementProfile} from '@/components/command-center/ManagementNavigation';
import type {Copy,StaffFilter,StaffSnapshot,StaffState,StaffTask} from './model';

export type StaffReadOptions={filter:StaffFilter;query:string;page:number};
const pageSize=30;
const record=(value:unknown):value is Record<string,unknown>=>typeof value==='object'&&value!==null&&!Array.isArray(value);
const invalid=()=>new Error('STAFF_DATA_UNVERIFIED');
const copy=(bn:string,en:string):Copy=>({bn,en});
const nonempty=(value:unknown):value is string=>typeof value==='string'&&value.trim().length>0;
const count=(value:unknown):number=>{if(typeof value!=='number'||!Number.isSafeInteger(value)||value<0)throw invalid();return value;};
function day(value:unknown):string|null{
 if(value===null||value===undefined||value==='')return null;
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(`${value}T12:00:00Z`))||new Date(`${value}T12:00:00Z`).toISOString().slice(0,10)!==value)throw invalid();
 return value;
}
function instant(value:unknown):string|null{
 if(value===null||value===undefined||value==='')return null;
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T/.test(value)||!Number.isFinite(Date.parse(value)))throw invalid();
 return value;
}
function optionsValid(options:StaffReadOptions){
 return ['all','today','overdue','new'].includes(options.filter)&&Number.isSafeInteger(options.page)&&options.page>=0&&options.page<=10000&&typeof options.query==='string'&&options.query.length<=120&&!/[\u0000-\u001f\u007f]/.test(options.query);
}
export function staffCanRead(company:CompanyId,profile:ManagementProfile):boolean{
 return isCompanyId(company)&&profile.role==='Staff'&&nonempty(profile.username)&&nonempty(profile.name)&&(typeof profile.id==='string'?profile.id.trim().length>0:typeof profile.id==='number'&&Number.isSafeInteger(profile.id)&&profile.id>0);
}
export function staffIdentity(company:CompanyId,profile:ManagementProfile,sessionScope:string):string{
 return JSON.stringify([sessionScope,company,String(profile.id),profile.username??'',profile.name,profile.role??'']);
}
export function staffRequestKey(identity:string,options:StaffReadOptions&{revision:number}):string{
 return JSON.stringify([identity,options.filter,options.query,options.page,options.revision]);
}
function task(row:Record<string,unknown>,profile:ManagementProfile,company:CompanyId):StaffTask{
 const id=typeof row.id==='number'&&Number.isSafeInteger(row.id)&&row.id>0?String(row.id):typeof row.id==='string'&&/^[1-9]\d{0,17}$/.test(row.id)&&Number.isSafeInteger(Number(row.id))?row.id:null;
 const identities=company==='alislah'?[profile.username,profile.name].filter(nonempty):[profile.username];
 if(!id||!nonempty(row.assigned_to)||!identities.includes(row.assigned_to)||!nonempty(row.status))throw invalid();
 const dueDate=day(row.next_followup_date),created=instant(row.created_at);
 const customer=typeof row.name==='string'&&row.name.trim()?row.name.trim():'Unnamed lead';
 const status=row.status;
 const state:StaffState=status==='Verified'?'done':status==='New'?'todo':['Contacted','Interested','Will Visit Office'].includes(status)?'waiting':'unknown';
 const title=status==='Verified'?copy('যাচাইকৃত লিড দেখুন','Review verified lead'):status==='New'?copy('নতুন গ্রাহকের সাথে যোগাযোগ করুন','Contact the new lead'):dueDate?copy('নির্ধারিত ফলো-আপ করুন','Follow up with the customer'):copy('লিডের বর্তমান তথ্য দেখুন','Review the lead details');
 const visitDate=status==='Will Visit Office'?day(row.visit_date):null;
 const country=row.target_country??row.country;
 const trade=nonempty(row.trade)?row.trade:undefined;
 const details=[trade,country].filter(nonempty).join(' · ');
 return {id:`lead-${id}`,reference:`LEAD-${id}`,recordId:id,kind:visitDate?'appointment':'lead',visitDate:visitDate??undefined,title:visitDate?copy('অফিসে সাক্ষাতের প্রস্তুতি নিন','Prepare for the office visit'):title,customer,state,status,owner:row.assigned_to,dueDate,
  phone:nonempty(row.mobile)?row.mobile:undefined,country:nonempty(country)?country:undefined,
  service:trade?copy(trade,trade):undefined,
  description:details?copy(details,details):copy('নির্ধারিত যোগাযোগ ও নথিভুক্ত তথ্য মূল লিডে দেখুন।','Open the lead to view its recorded details and plan the next contact.'),destination:'leads',documents:[],
  activity:created?[{id:`created-${id}`,label:copy('লিড তৈরি হয়েছে','Lead created'),at:created}]:[],
 };
}

/** The server applies assignment scope; every returned row is checked again before display. */
export function parseStaffSnapshot(value:unknown,company:CompanyId,profile:ManagementProfile,options:StaffReadOptions):StaffSnapshot{
 if(!staffCanRead(company,profile)||!optionsValid(options)||!record(value)||!Array.isArray(value.rows)||value.rows.length>pageSize||value.page!==options.page)throw invalid();
 if(company==='alislah'?(value.company!==undefined&&value.company!==company):value.company!==company)throw invalid();
 const today=day(value.today),total=count(value.total);if(!today)throw invalid();
 if(total<value.rows.length||(value.rows.length>0&&total<options.page*pageSize+value.rows.length)||(options.page===0&&total>0&&value.rows.length===0))throw invalid();
 const tasks=value.rows.map(row=>{if(!record(row))throw invalid();return task(row,profile,company);});
 if(new Set(tasks.map(row=>row.id)).size!==tasks.length)throw invalid();
 for(const item of tasks){
  if(options.filter==='new'&&item.status!=='New')throw invalid();
  if(options.filter==='today'&&(item.dueDate!==today||['Not Interested','Recycled'].includes(item.status)))throw invalid();
  if(options.filter==='overdue'&&(!item.dueDate||item.dueDate>=today||!['New','Contacted','Interested','Will Visit Office'].includes(item.status)))throw invalid();
 }
 return {company,checkedAt:new Date().toISOString(),scope:copy('শুধু আপনার বরাদ্দ করা লিড · সব দেশ','Only your assigned leads · All countries'),tasks,total,page:options.page,pageSize,
  metrics:[
   {id:'assigned',label:copy('আমার লিড','My leads'),note:copy('সব বরাদ্দ করা লিড','All assigned leads'),value:options.filter==='all'&&!options.query?total:null,tone:'primary'},
   {id:'today',label:copy('আজকের ফলো-আপ','Follow-ups today'),note:copy('আজ যোগাযোগ নির্ধারিত','Scheduled for today'),value:options.filter==='today'&&!options.query?total:null,tone:'waiting'},
   {id:'overdue',label:copy('সময় পেরিয়েছে','Overdue'),note:copy('ফলো-আপের তারিখ পেরিয়েছে','Missed follow-up date'),value:options.filter==='overdue'&&!options.query?total:null,tone:'waiting'},
  ],inbox:{unread:null,groupUnread:null,items:[]},
 };
}
export async function loadStaffSnapshot(company:CompanyId,profile:ManagementProfile,options:StaffReadOptions,signal:AbortSignal):Promise<StaffSnapshot>{
 if(!staffCanRead(company,profile))throw new ReadFailure(403,'STAFF_ACCESS_UNAVAILABLE');
 if(!optionsValid(options))throw invalid();
 if(signal.aborted)throw new DOMException('Aborted','AbortError');
 const endpoint=company==='alislah'?'/api/lead-center':`/api/companies/${company}/read-model`;
 const jobs=new Map<string,{options:StaffReadOptions;promise:Promise<StaffSnapshot>}>();
 function read(request:StaffReadOptions,verifiedOnly=false){
  const key=JSON.stringify([request.filter,request.query,request.page,verifiedOnly]);const existing=jobs.get(key);if(existing)return existing.promise;
  const query=new URLSearchParams({view:company==='alislah'?'inbox':'lead-inbox',status:request.filter,page:String(request.page),country:'All'});
  if(request.query)query.set('search',request.query);
  if(verifiedOnly)query.set('lead_status','Verified');
  const promise=readJsonWithRetry(`${endpoint}?${query}`,signal).then(value=>{if(signal.aborted)throw new DOMException('Aborted','AbortError');return parseStaffSnapshot(value,company,profile,request);});
  jobs.set(key,{options:request,promise});return promise;
 }
 const selected=read(options),assigned=read({filter:'all',query:'',page:0}),today=read({filter:'today',query:'',page:0}),overdue=read({filter:'overdue',query:'',page:0});
 const verified=read({filter:'all',query:'',page:0},true);
 const [snapshot,allCount,todayCount,overdueCount,verifiedCount]=await Promise.all([selected,assigned,today,overdue,verified]);
 if(signal.aborted)throw new DOMException('Aborted','AbortError');
 const values=[allCount.total,todayCount.total,overdueCount.total];
 if(values.some(value=>value===null)||todayCount.total!>allCount.total!||overdueCount.total!>allCount.total!||
  verifiedCount.total===null||verifiedCount.total>allCount.total!||verifiedCount.tasks.some(item=>item.status!=='Verified'))throw invalid();
 const metrics=snapshot.metrics.map((metric,index)=>({...metric,value:values[index]}));
 metrics.push({id:'verified',label:copy('যাচাইকৃত লিড','Verified leads'),note:copy('বর্তমান বরাদ্দ থেকে','From assigned leads'),value:verifiedCount.total,tone:'done'});
 return {...snapshot,metrics};
}
