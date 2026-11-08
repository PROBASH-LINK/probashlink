/** Preparation-only domain rules. Caller must authorize from real session and
 * atomically persist revision + outbox. This module never sends or stores data. */
export type Stage='payment_pending'|'verification_pending'|'account_pending'|'schedule_pending'|'exam_pending'|'failed'|'certificate_pending'|'mofa_finger_pending';
export type Job={id:string;companyId:string;passportId:number;revision:number;source:'manual'|'medical_fit';stage:Stage;attempt:number;examDate?:string;result?:'pass'|'fail';scheduleId?:string;certificateId?:string;history:{attempt:number;examDate:string;scheduleId:string;result:'fail'}[]};
export type Event={kind:'proof_submitted'|'payment_approved'|'account_submitted'}|{kind:'schedule_uploaded';examDate:string;documentId:string}|{kind:'result_saved';result:'pass'|'fail'}|{kind:'certificate_uploaded';documentId:string};
type Kind='payment_request'|'payment_receipt'|'it_account'|'schedule'|'certificate'|'mofa_finger';
type Notice={key:string;kind:Kind;audience:string;attachment?:string};
function fail():never{throw Error('INVALID_TAKAMOL_TRANSITION')}
function date(v:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v+'T00:00:00Z'))||new Date(v+'T00:00:00Z').toISOString().slice(0,10)!==v)throw Error('INVALID_EXAM_DATE')}
function doc(v:string){if(typeof v!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(v))throw Error('INVALID_DOCUMENT_REFERENCE');return v}
function notices(j:Job,kind:Kind,attachment?:string):Notice[]{return (['it_account','mofa_finger'].includes(kind)?['company_it_operator']:kind==='payment_receipt'?['passenger_or_agent']:['passenger_or_agent','assigned_staff']).map(a=>({key:[j.companyId,j.id,kind,kind==='schedule'?j.attempt:1,a].join(':'),kind,audience:a,...(attachment?{attachment}:{})}))}
export function initialTakamolJob(i:{id:string;companyId:string;passportId:number;source:'manual'|'medical_fit';medicalFit:boolean}){
 if(!i.id||!i.companyId||!Number.isSafeInteger(i.passportId)||i.passportId<1||!['manual','medical_fit'].includes(i.source)||(i.source==='medical_fit'&&!i.medicalFit))fail();
 const job:Job={id:i.id,companyId:i.companyId,passportId:i.passportId,revision:1,source:i.source,stage:'payment_pending',attempt:0,history:[]};
 return {job,notices:i.source==='medical_fit'?notices(job,'payment_request'):[]};
}
export function transitionTakamol(current:Job,event:Event,expectedRevision:number){
 if(current.revision!==expectedRevision)throw Error('TAKAMOL_CHANGED');
 const job:Job={...current,history:current.history.map(x=>({...x}))};let out:Notice[]=[];
 switch(event.kind){
 case 'proof_submitted':if(job.stage!=='payment_pending')fail();job.stage='verification_pending';break;
 case 'payment_approved':if(job.stage!=='verification_pending')fail();job.stage='account_pending';out=[...notices(job,'payment_receipt'),...notices(job,'it_account')];break;
 case 'account_submitted':if(job.stage!=='account_pending')fail();job.stage='schedule_pending';break;
 case 'schedule_uploaded':
  if(!['schedule_pending','failed'].includes(job.stage))fail();date(event.examDate);doc(event.documentId);
  if(job.stage==='failed'){if(!job.scheduleId||!job.examDate||job.result!=='fail')fail();job.history.push({attempt:job.attempt,examDate:job.examDate,scheduleId:job.scheduleId,result:'fail'})}
  job.attempt++;job.examDate=event.examDate;job.scheduleId=event.documentId;delete job.result;job.stage='exam_pending';out=notices(job,'schedule',event.documentId);break;
 case 'result_saved':if(job.stage!=='exam_pending'||!['pass','fail'].includes(event.result))fail();job.result=event.result;job.stage=event.result==='pass'?'certificate_pending':'failed';break;
 case 'certificate_uploaded':if(job.stage!=='certificate_pending'||job.result!=='pass')fail();job.certificateId=doc(event.documentId);job.stage='mofa_finger_pending';out=[...notices(job,'certificate',event.documentId),...notices(job,'mofa_finger',event.documentId)];break;
 default:fail();
 }
 job.revision++;return {job,notices:out};
}
export function takamolResultDue(job:Job,now:Date){if(job.stage!=='exam_pending'||job.result||!job.examDate)return false;date(job.examDate);return now.getTime()>=Date.parse(job.examDate+'T18:00:00+06:00')}
