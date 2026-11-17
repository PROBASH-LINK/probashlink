/** Pure provider plan: inputs must come from authorized server records.
 * No transport, database writes or delivery claims. AL ISLAH templates only. */
export type NoticeKind='payment_reminder'|'payment_request'|'payment_receipt'|'it_account'|'schedule'|'certificate'|'mofa_finger'|'finger_schedule';
export type Audience='passenger_or_agent'|'assigned_staff'|'company_it_operator';
type Scope={companyId:string;jobId:string;passportId:number};
type Recipient={companyId:string;audience:Audience;phone:string;active:boolean};
type Media=Scope&{kind:'receipt'|'passport'|'schedule'|'certificate'|'finger_schedule';id:string;mime:string};
export type TemplatePlanInput=Scope&{kind:NoticeKind;attempt:number;name:string;passport:string;recipient:Recipient;media?:Media;examDate?:string;fingerDate?:string;linkToken?:string};
export const takamolTemplateNames={
 payment_reminder:'alislah_takamol_payment_reminder',payment_request:'alislah_takamol_payment_request',staff_payment_request:'alislah_takamol_staff_payment_request',
 payment_receipt:'alislah_takamol_payment_receipt',it_account:'alislah_takamol_account_request',
 schedule:'alislah_takamol_schedule',certificate:'alislah_takamol_pass_certificate',mofa_finger:'alislah_takamol_mofa_finger_request',
 finger_schedule:'alislah_finger_schedule',
} as const;
const audiences:Record<NoticeKind,readonly Audience[]>={payment_reminder:['passenger_or_agent','assigned_staff'],payment_request:['passenger_or_agent','assigned_staff'],payment_receipt:['passenger_or_agent'],it_account:['company_it_operator'],schedule:['passenger_or_agent','assigned_staff'],certificate:['passenger_or_agent','assigned_staff'],mofa_finger:['company_it_operator'],finger_schedule:['passenger_or_agent','assigned_staff']};
function clean(v:string){if(typeof v!=='string'||!v.trim()||v.length>200||/[\x00-\x1f\x7f]/.test(v))throw Error('INVALID_TEMPLATE_TEXT');return v.trim();}
export function buildTakamolTemplatePlan(i:TemplatePlanInput){
 if(i.companyId!=='alislah'||i.recipient.companyId!==i.companyId||!i.recipient.active||!audiences[i.kind]?.includes(i.recipient.audience))throw Error('TAKAMOL_RECIPIENT_SCOPE');
 if(!/^[A-Za-z0-9_-]{1,128}$/.test(i.jobId)||!Number.isSafeInteger(i.passportId)||i.passportId<1||!Number.isSafeInteger(i.attempt)||i.attempt<0||!/^\+?[1-9]\d{7,14}$/.test(i.recipient.phone))throw Error('INVALID_TEMPLATE_RECORD');
 const name=clean(i.name),passport=clean(i.passport),to=i.recipient.phone.replace(/^\+/,''),components:object[]=[];
 const template=i.kind==='payment_request'&&i.recipient.audience==='assigned_staff'?takamolTemplateNames.staff_payment_request:takamolTemplateNames[i.kind];
 if(i.kind==='payment_reminder'&&i.attempt<1)throw Error('INVALID_REMINDER_ROUND');
 if(i.kind!=='payment_request'&&i.kind!=='payment_reminder'){
  const m=i.media,expected=i.kind==='it_account'?'passport':i.kind==='payment_receipt'?'receipt':i.kind==='schedule'?'schedule':i.kind==='finger_schedule'?'finger_schedule':'certificate';
  if(!m||m.companyId!==i.companyId||m.jobId!==i.jobId||m.passportId!==i.passportId||m.kind!==expected||!/^\d{1,100}$/.test(m.id))throw Error('TAKAMOL_MEDIA_SCOPE');
  const image=i.kind==='it_account';
  if(image?!['image/jpeg','image/png'].includes(m.mime):m.mime!=='application/pdf')throw Error('TAKAMOL_MEDIA_FORMAT');
  components.push({type:'header',parameters:[image?{type:'image',image:{id:m.id}}:{type:'document',document:{id:m.id,filename:i.kind==='finger_schedule'?'finger-schedule.pdf':`takamol-${expected}.pdf`}}]});
 }
 const values=(i.kind==='payment_request'||i.kind==='payment_reminder')?[name]:[name,passport];
 if(i.kind==='schedule'||i.kind==='finger_schedule'){
  const d=i.kind==='finger_schedule'?i.fingerDate:i.examDate;
  if(!d||!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d+'T00:00:00Z'))||new Date(d+'T00:00:00Z').toISOString().slice(0,10)!==d||i.attempt<1)throw Error('INVALID_EXAM_DATE');
  values.push(d.split('-').reverse().join('/'));
  if(i.kind==='finger_schedule'&&i.attempt!==1)throw Error('INVALID_FINGER_SCHEDULE');
 }
 components.push({type:'body',parameters:values.map(text=>({type:'text',text}))});
 if(i.kind==='payment_request'||i.kind==='payment_reminder'||i.kind==='it_account'){
  if(!i.linkToken||!/^[A-Za-z0-9_-]{32,128}$/.test(i.linkToken))throw Error('INVALID_TASK_TOKEN');
  if(i.kind==='it_account'&&!/^[a-f0-9]{64}$/.test(i.linkToken))throw Error('INVALID_TASK_TOKEN');
  // Payment template includes /takamol-pay/ in its base; IT template base is origin only.
  components.push({type:'button',sub_type:'url',index:'0',parameters:[{type:'text',text:i.kind==='it_account'?`takamol-account/${i.linkToken}`:i.linkToken}]});
 }
 return {key:[i.companyId,i.jobId,i.kind,(i.kind==='schedule'||i.kind==='payment_reminder')?i.attempt:1,to].join(':'),payload:{messaging_product:'whatsapp',recipient_type:'individual',to,type:'template',template:{name:template,language:{code:'bn'},components}}};
}
