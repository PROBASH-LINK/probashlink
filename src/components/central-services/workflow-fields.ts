import type {CentralConfig,CentralOrderRecord} from '@/lib/central-services/contracts';

type Service=CentralOrderRecord['service'];
export type WorkflowField={
 key:string;label:string;type:'status'|'date'|'boolean'|'reference';
 options?:readonly string[];dateKey?:string;dateLabel?:string;
};
/** The UI exposes current workflow columns by service, never a free-form patch editor. */
export const workflowFields:Record<Service,readonly WorkflowField[]>={
 medical:[
  {key:'medical_status',label:'মেডিকেলের ফল / অবস্থা',type:'status',options:['IN-PROGRESS','UNDER REVIEW','FIT','UNFIT'],dateKey:'medical_date',dateLabel:'মেডিকেলের তারিখ'},
  {key:'fit_card_status',label:'ফিট কার্ডের অবস্থা',type:'status',options:['NOT UPDATE','UPDATED']},
  {key:'medical_progress',label:'মেডিকেলের অগ্রগতি',type:'status',options:['PENDING','IN-PROGRESS','COMPLETED']},
  {key:'is_medical_done',label:'মেডিকেলের কাজ সম্পন্ন',type:'boolean'},
  {key:'medical_date',label:'মেডিকেলের তারিখ',type:'date'},
 ],
 takamul:[
  {key:'takamol_ticket_status',label:'তাকামুল পরীক্ষার কাজ / ক্যাটাগরি',type:'status',options:['LOAD-UNLOAD WORKER','WAREHOUSE WORKER','TRANSPORT CAR WORKER','PACKAGING WORKER']},
  {key:'takamol_status',label:'তাকামুল কাজের অবস্থা',type:'status',options:['PENDING','SCHEDULED','PASSED','FAILED']},
  {key:'takamol_progress',label:'তাকামুল অগ্রগতি',type:'status',options:['PENDING','PROCESSING','COMPLETED']},
  {key:'is_takamol_done',label:'তাকামুল কাজ সম্পন্ন',type:'boolean'},
  {key:'mofa_status',label:'মফা সাবমিশন',type:'status',options:['PENDING','PROCESSING','DONE']},
  {key:'tasheer_status',label:'তাসহিরের অবস্থা',type:'status',options:['MISSED','DONE']},
  {key:'visa_submission_status',label:'ভিসা সাবমিশনের অবস্থা',type:'status',options:['PENDING','PROCESSING','SUBMITTED']},
  {key:'is_in_visa_excel',label:'ভিসা processing তালিকায় যুক্ত',type:'boolean'},
  {key:'visa_status',label:'ভিসার অবস্থা',type:'status',options:['PENDING','PROCESSING','DONE'],dateKey:'visa_issued_date',dateLabel:'ভিসা ইস্যুর তারিখ'},
  {key:'visa_issued_date',label:'ভিসা ইস্যুর তারিখ',type:'date'},
 ],
 manpower:[
  {key:'bmet_training_status',label:'BMET প্রশিক্ষণের অবস্থা',type:'status',options:['PENDING','PROCESSING','DONE']},
  {key:'bmet_status',label:'মানপাওয়ারের অবস্থা',type:'status',options:['PENDING','PROCESSING','COMPLETE'],dateKey:'manpower_date',dateLabel:'মানপাওয়ারের তারিখ'},
  {key:'bmet_progress',label:'মানপাওয়ারের অগ্রগতি',type:'status',options:['PENDING','PROCESSING','COMPLETED']},
  {key:'manpower_date',label:'মানপাওয়ারের তারিখ',type:'date'},
  {key:'ticket_status',label:'টিকেটের অবস্থা',type:'status',options:['BOOKING','ISSUE'],dateKey:'flight_date',dateLabel:'ফ্লাইটের তারিখ'},
  {key:'flight_date',label:'ফ্লাইটের তারিখ',type:'date'},
  {key:'in_room_date',label:'গন্তব্যে পৌঁছানোর তারিখ',type:'date'},
  {key:'in_work_date',label:'কাজে যোগদানের তারিখ',type:'date'},
  {key:'iqama_no',label:'যাচাইকৃত ইকামা নম্বর',type:'reference'},
 ],
};
export function validWorkflowDate(value:string){
 const parsed=new Date(`${value}T00:00:00Z`);return /^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(parsed.getTime())&&parsed.toISOString().slice(0,10)===value;
}
export function workflowPatch(service:Service,key:string,value:string,dateValue=''):Record<string,string|boolean>{
 const field=workflowFields[service].find(x=>x.key===key);
 if(!field)throw Error('এই সার্ভিসে কাজের ধাপটি অনুমোদিত নয়।');
 if(field.type==='status'&&!field.options?.includes(value))throw Error('তালিকা থেকে সঠিক অবস্থা বেছে নিন।');
 if(field.type==='boolean'&&!['true','false'].includes(value))throw Error('যাচাইকৃত সিদ্ধান্ত বেছে নিন।');
 if(field.type==='reference'&&!/^[A-Z0-9-]{4,50}$/i.test(value))throw Error('যাচাইকৃত reference / নম্বর দিন।');
 if(field.type==='date'&&!validWorkflowDate(value))throw Error('সঠিক তারিখ দিন।');
 const patch:Record<string,string|boolean>={[key]:field.type==='boolean'?value==='true':value};
 if(dateValue){if(!field.dateKey||!validWorkflowDate(dateValue))throw Error('সঠিক কাজের তারিখ দিন।');patch[field.dateKey]=dateValue;}
 return patch;
}
/** Existing invoice quote wins; a pending Medical without one uses the currently displayed rate. */
export function effectiveApprovalQuote(order:CentralOrderRecord,config?:CentralConfig){
 if(order.fee.amountMinor!==null&&order.fee.rateVersion)return {amountMinor:order.fee.amountMinor,version:order.fee.rateVersion};
 if(order.fee.amountMinor!==null||order.fee.rateVersion!==null)return null;
 return config?.rates[order.service]??null;
}
export function hasActiveException(order:CentralOrderRecord,action:string,now=Date.now()){
 return order.exceptions.some(e=>e.action===action&&!e.revokedAt&&Date.parse(e.expiresAt)>now);
}
export function canPerformCentralWork(order:CentralOrderRecord,config?:CentralConfig,now=Date.now()){
 if(order.work.held||order.fee.state==='refunded')return false;
 const action=order.service==='medical'?'medical_referral':order.service==='takamul'?'takamul_start':'manpower_apply';
 const exceptional=hasActiveException(order,action,now);
 if(order.service==='medical')return (['submitted','approved'].includes(order.fee.state)||exceptional)&&order.documents.some(d=>d.kind==='passport_copy')&&!!config?.clinic&&!!config.contact;
 return order.fee.state==='approved'||exceptional;
}
export function canReleaseTakamul(order:CentralOrderRecord,config?:CentralConfig,now=Date.now()){
 return order.service==='takamul'&&!order.takamul.releasedAt&&['passed','not_applicable'].includes(order.takamul.result??'')&&canPerformCentralWork(order,config,now);
}
