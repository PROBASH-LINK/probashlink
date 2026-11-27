import type {AgencyCard,BoardSnapshot,MatrixSnapshot,PassportDetail,QueueFilter,QueueSnapshot,RegistrySnapshot,StageCatalogEntry,StageCount,StageStatus} from './contracts';

/** Preview (sample data). Shown only outside Vercel while the engine migration is not in the Central project, and
 * always under a visible banner. Numbers follow the shape of AL ISLAH's live passport_list distribution (28 Nov 2026);
 * passport numbers are plainly synthetic. Nothing here is a record of a real person. */
export const sampleUserId='00000000-0000-4000-8000-00000000d3e0';
const asOf='2026-11-28T06:00:00+06:00';

export const sampleCatalog:StageCatalogEntry[]=[
  {key:'medical',labelBn:'মেডিকেল',labelEn:'Medical',country:'Saudi Arabia',position:1,kind:'paid_service',validityDays:null,stuckAfterDays:null,active:true},
  {key:'takamul',labelBn:'তাকামুল',labelEn:'Takamol',country:'Saudi Arabia',position:2,kind:'paid_service',validityDays:null,stuckAfterDays:null,active:true},
  {key:'police',labelBn:'পুলিশ ক্লিয়ারেন্স',labelEn:'Police Clearance',country:'Saudi Arabia',position:3,kind:'processing',validityDays:null,stuckAfterDays:null,active:true},
  {key:'mofa',labelBn:'মোফা ও ফিঙ্গার',labelEn:'MOFA & Finger',country:'Saudi Arabia',position:4,kind:'processing',validityDays:null,stuckAfterDays:null,active:true},
  {key:'okala',labelBn:'ওকালা',labelEn:'OKALA',country:'Saudi Arabia',position:5,kind:'processing',validityDays:null,stuckAfterDays:null,active:true},
  {key:'visa',labelBn:'ভিসা',labelEn:'Visa',country:'Saudi Arabia',position:6,kind:'processing',validityDays:null,stuckAfterDays:null,active:true},
  {key:'manpower',labelBn:'ম্যানপাওয়ার (BMET)',labelEn:'Manpower (BMET)',country:'Saudi Arabia',position:7,kind:'paid_service',validityDays:null,stuckAfterDays:null,active:true},
  {key:'ticket',labelBn:'ফ্লাইট / টিকিট',labelEn:'Flight / Ticket',country:'Saudi Arabia',position:8,kind:'processing',validityDays:null,stuckAfterDays:null,active:true},
];

const zero=():StageCount=>({pending:0,scheduled:0,inProgress:0,done:0,failed:0,notApplicable:0,open:0,overdue:0,stuck:0,expiring:0});
function counts(partial:Partial<Record<string,Partial<StageCount>>>):Record<string,StageCount> {
  const result:Record<string,StageCount>={};
  for(const stage of sampleCatalog){
    const c={...zero(),...(partial[stage.key]??{})};
    c.open=c.pending+c.scheduled+c.inProgress;
    result[stage.key]=c;
  }
  return result;
}
const emptyCounts=()=>counts({});

const alislahCounts=counts({
  medical:{done:452,pending:69,failed:1},
  takamul:{pending:296,inProgress:221,done:2,notApplicable:3},
  police:{pending:347,done:175},
  mofa:{pending:312,scheduled:160,done:50,overdue:120},
  okala:{pending:522},
  visa:{pending:331,inProgress:107,done:84},
  manpower:{pending:510,inProgress:11,done:1},
  ticket:{pending:522},
});

export const sampleAgencies:AgencyCard[]=[
  {id:'alislah',name:'AL ISLAH INTERNATIONAL',license:'RL-1628',logoUrl:null,brandColor:'#007f68',active:true,position:1,configured:true,legacyFeeStages:['medical','takamul','manpower'],accessState:'active',ratesMissing:[],passports:522,counts:alislahCounts},
  {id:'srp',name:'SRP INTERNATIONAL',license:'RL-33',logoUrl:null,brandColor:'#004b32',active:true,position:2,configured:true,legacyFeeStages:[],accessState:'active',ratesMissing:[],passports:0,counts:emptyCounts()},
  {id:'thawabet',name:'THAWABET RECRUITING AGENCY',license:'RL-1439',logoUrl:null,brandColor:'#3058bb',active:true,position:3,configured:true,legacyFeeStages:[],accessState:'active',ratesMissing:[],passports:0,counts:emptyCounts()},
  {id:'mahmuda',name:'MAHMUDA GLOBAL',license:null,logoUrl:null,brandColor:'#071221',active:true,position:4,configured:true,legacyFeeStages:[],accessState:'active',ratesMissing:[],passports:0,counts:emptyCounts()},
  {id:'ayman',name:'FLY AYMAN',license:null,logoUrl:null,brandColor:'#10263d',active:true,position:5,configured:true,legacyFeeStages:[],accessState:'active',ratesMissing:[],passports:0,counts:emptyCounts()},
];

const masterContext=(company:string)=>({userId:sampleUserId,company,role:'master',master:true,canEdit:true,source:'master' as const});

export function sampleRegistry():RegistrySnapshot {return {master:true,userId:sampleUserId,agencies:clone(sampleAgencies),catalog:clone(sampleCatalog)};}
export function sampleMatrix():MatrixSnapshot {return {context:masterContext('all'),catalog:clone(sampleCatalog),agencies:clone(sampleAgencies)};}
export function sampleBoard(company:string):BoardSnapshot|null {
  const agency=sampleAgencies.find(a=>a.id===company);
  return agency?{context:masterContext(company),catalog:clone(sampleCatalog),agency:clone(agency)}:null;
}

/** Six synthetic candidates for the AL ISLAH queues; every other sample agency starts empty, as the brief says. */
const samplePassports=[
  {id:'00000000-0000-4000-8000-0000000a0001',passportNo:'SAMPLE-0001',candidateName:'নমুনা প্রার্থী ১ · Sample candidate 1',staffName:'Sample staff A',legacy:901001},
  {id:'00000000-0000-4000-8000-0000000a0002',passportNo:'SAMPLE-0002',candidateName:'নমুনা প্রার্থী ২ · Sample candidate 2',staffName:'Sample staff A',legacy:901002},
  {id:'00000000-0000-4000-8000-0000000a0003',passportNo:'SAMPLE-0003',candidateName:'নমুনা প্রার্থী ৩ · Sample candidate 3',staffName:'Sample staff B',legacy:901003},
  {id:'00000000-0000-4000-8000-0000000a0004',passportNo:'SAMPLE-0004',candidateName:'নমুনা প্রার্থী ৪ · Sample candidate 4',staffName:'Sample staff B',legacy:901004},
  {id:'00000000-0000-4000-8000-0000000a0005',passportNo:'SAMPLE-0005',candidateName:'নমুনা প্রার্থী ৫ · Sample candidate 5',staffName:'Sample staff C',legacy:901005},
  {id:'00000000-0000-4000-8000-0000000a0006',passportNo:'SAMPLE-0006',candidateName:'নমুনা প্রার্থী ৬ · Sample candidate 6',staffName:'Sample staff C',legacy:901006},
];
const sampleStates:Record<string,Array<{status:StageStatus;scheduledFor:string|null;note:string|null}>>={
  medical:[s('done'),s('done'),s('done'),s('pending'),s('done'),s('failed','UNFIT reported by the centre')],
  takamul:[s('in_progress',null,'Trade: WAREHOUSE WORKER'),s('done'),s('pending'),s('pending'),s('in_progress',null,'Trade: LOAD-UNLOAD WORKER'),s('not_applicable',null,'NON-TAKAMOL (MOFA READY)')],
  police:[s('done'),s('done'),s('pending'),s('pending'),s('done'),s('pending')],
  mofa:[s('scheduled','2026-11-20'),s('done'),s('pending'),s('pending'),s('scheduled','2026-12-04'),s('pending')],
  okala:[s('pending'),s('in_progress'),s('pending'),s('pending'),s('pending'),s('pending')],
  visa:[s('pending'),s('in_progress'),s('pending'),s('pending'),s('pending'),s('pending')],
  manpower:[s('pending'),s('pending'),s('pending'),s('pending'),s('pending'),s('pending')],
  ticket:[s('pending'),s('pending'),s('pending'),s('pending'),s('pending'),s('pending')],
};
function s(status:StageStatus,scheduledFor:string|null=null,note:string|null=null){return {status,scheduledFor,note};}

export function sampleQueue(company:string,stage:string,filter:QueueFilter={}):QueueSnapshot|null {
  const entry=sampleCatalog.find(c=>c.key===stage);
  if(!entry||!sampleAgencies.some(a=>a.id===company))return null;
  const status=filter.status??'open';
  const needle=(filter.search??'').trim().toLowerCase();
  const items=company!=='alislah'?[]:samplePassports.map((p,index)=>{
    const state=sampleStates[stage][index];
    return {stateId:index*10+entry.position,passportId:p.id,passportNo:p.passportNo,candidateName:p.candidateName,staffName:p.staffName,legacyPassportId:p.legacy,
      status:state.status,scheduledFor:state.scheduledFor,statusSince:asOf,note:state.note,orderId:null,revision:1,updatedAt:asOf,
      overdue:state.status==='scheduled'&&state.scheduledFor!==null&&state.scheduledFor<'2026-11-28'};
  }).filter(item=>status==='all'||(status==='open'?['pending','scheduled','in_progress'].includes(item.status):item.status===status))
    .filter(item=>!needle||item.passportNo.toLowerCase().includes(needle)||item.candidateName.toLowerCase().includes(needle));
  return {context:masterContext(company),stage:{key:entry.key,labelBn:entry.labelBn,labelEn:entry.labelEn,kind:entry.kind},items,nextCursor:null,canEdit:true};
}

export function samplePassport(company:string,id:string):PassportDetail|null {
  const index=samplePassports.findIndex(p=>p.id===id);
  if(index<0||company!=='alislah')return null;
  const p=samplePassports[index];
  const stages=sampleCatalog.map(entry=>{const state=sampleStates[entry.key][index];return {stage:entry.key,labelBn:entry.labelBn,labelEn:entry.labelEn,kind:entry.kind,position:entry.position,status:state.status,scheduledFor:state.scheduledFor,statusSince:asOf,note:state.note,orderId:null,revision:1};});
  const events=stages.flatMap((stage,i)=>{
    const base=[{id:i*2+1,stage:stage.stage,previousStatus:null,status:'pending' as StageStatus,previousScheduledFor:null,scheduledFor:null,note:null,actor:null,source:'backfill',at:asOf}];
    return stage.status==='pending'?base:[...base,{id:i*2+2,stage:stage.stage,previousStatus:'pending' as StageStatus,status:stage.status,previousScheduledFor:null,scheduledFor:stage.scheduledFor,note:stage.note,actor:null,source:'backfill',at:asOf}];
  }).reverse();
  return {context:masterContext(company),passport:{id:p.id,passportNo:p.passportNo,candidateName:p.candidateName,country:'Saudi Arabia',staffName:p.staffName,legacyPassportId:p.legacy,createdAt:asOf},stages,events};
}

/** What provisioning returns in the sample mode: a sixth card with nothing counted yet. */
export function sampleProvisionedAgency(existing:AgencyCard[],input:{slug:string;name:string;license?:string|null;brandColor?:string|null;logoUrl?:string|null}):AgencyCard {
  return {id:input.slug,name:input.name,license:input.license??null,logoUrl:input.logoUrl??null,brandColor:input.brandColor??null,active:true,position:Math.max(0,...existing.map(a=>a.position))+1,
    configured:true,legacyFeeStages:[],accessState:'active',ratesMissing:['medical','takamul','manpower'],passports:0,counts:emptyCounts()};
}

function clone<T>(value:T):T {return JSON.parse(JSON.stringify(value)) as T;}
