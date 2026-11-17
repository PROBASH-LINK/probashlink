import templates from './templates.json';
import arrivalPhoto from './arrival-photo-template.json';

export const FLIGHT_WABA='1388377416316756';
export const FLIGHT_PHONE='1316430438228100';
export const GRAPH='https://graph.facebook.com/v25.0';
export const TRIP_URL='https://probashlink.com/trip/alislah/{{1}}';
export const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const WAID=/^wamid\.[A-Za-z0-9+/=_-]{1,250}$/;
export const PHONE=/^\+[1-9]\d{7,14}$/;
export type Role='passenger'|'staff'|'saudi_rep';
export type TemplateKey=Role|'arrival';
export type NoticeJob={
  jobId:string; leaseId:string; role:Role; kind:'ticket'|'arrival'; key:string; assignmentVersion:number;
  passengerName:string; staffName:string|null; representative:string; flightAt:string; arrivalAt:string;
  departureAirport:string; arrivalAirport:string; ticketPath:string; ticketName:string; phone:string|null;
  bindingRef?:string|null; representativePhone?:string|null; linkToken:string; replyToken:string|null;
  reviewedTicketSha256?:string|null; reviewedTicketAssignmentVersion?:number|null;
};

const safeLabel=(v:unknown):v is string=>typeof v==='string' && v.length>0 && v.length<=120 &&
  /^[\p{L}\p{M} ().,&'’/·–—\-]+$/u.test(v) && !/[\r\n\t]/.test(v);
const safeAirport = (v:unknown) => typeof v==='string' && v.length<=120 && safeLabel(v
  .replace(/\bterminal\s+\d{1,2}\b/gi,'Terminal').replace(/টার্মিনাল[ ]+[০-৯0-9]{1,2}(?= |$|[().,])/gu,'টার্মিনাল'));
export function validJob(v:unknown):v is NoticeJob {
  if (!v||typeof v!=='object')return false;
  const j=v as NoticeJob;
  return ID.test(j.jobId)&&ID.test(j.leaseId)&&ID.test(j.linkToken)&&
    (j.kind==='ticket'||(j.kind==='arrival'&&j.role==='saudi_rep'&&ID.test(j.replyToken??'')&&j.replyToken!==j.linkToken))&&
    ['passenger','staff','saudi_rep'].includes(j.role)&&typeof j.key==='string'&&/^(?:passport:[1-9][0-9]{0,17}|processing:[a-f0-9-]{36})$/.test(j.key)&&
    Number.isSafeInteger(j.assignmentVersion)&&j.assignmentVersion>0&&safeLabel(j.passengerName)&&
    safeAirport(j.departureAirport)&&safeAirport(j.arrivalAirport)&&typeof j.flightAt==='string'&&typeof j.arrivalAt==='string'&&
    Number.isFinite(Date.parse(j.flightAt))&&Number.isFinite(Date.parse(j.arrivalAt))&&Date.parse(j.arrivalAt)>Date.parse(j.flightAt)&&
    typeof j.ticketPath==='string'&&/^alislah\/(passport\/[1-9]\d{0,17}|processing\/[a-f0-9-]{36})\/[a-f0-9-]{36}\.pdf$/.test(j.ticketPath)&&
    (j.phone===null||typeof j.phone==='string'&&PHONE.test(j.phone));
}
export function sameNotice(a:NoticeJob,b:NoticeJob) {
  const fields:(keyof NoticeJob)[]=['jobId','leaseId','role','kind','key','assignmentVersion','passengerName','representative','representativePhone','flightAt','arrivalAt','departureAirport','arrivalAirport','ticketPath','phone','bindingRef','linkToken','replyToken','reviewedTicketSha256','reviewedTicketAssignmentVersion'];
  return fields.every(k=>a[k]===b[k]);
}
export const templateKey=(job:NoticeJob):TemplateKey=>job.kind==='arrival'?'arrival':job.role;
export function displayTime(iso:string,zone:'Asia/Dhaka'|'Asia/Riyadh',language='bn-BD') {
  return new Intl.DateTimeFormat(language,{timeZone:zone,year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:true}).format(new Date(iso));
}
export function parameters(job:NoticeJob){
  const departure=displayTime(job.flightAt,'Asia/Dhaka'),arrival=displayTime(job.arrivalAt,'Asia/Riyadh');
  if(job.kind==='ticket'&&job.role!=='saudi_rep'&&(!safeLabel(job.representative)||!PHONE.test(job.representativePhone??'')))throw Error('REP_CONTACT_REQUIRED');
  switch(templateKey(job)){
    case 'passenger':return [job.passengerName,job.departureAirport,job.arrivalAirport,departure,arrival,job.representative,job.representativePhone!];
    case 'staff':
      if(!safeLabel(job.representative)||!PHONE.test(job.representativePhone??''))throw Error('REP_CONTACT_REQUIRED');
      return [job.passengerName,job.departureAirport,job.arrivalAirport,departure,job.representative,job.representativePhone!];
    default:return [job.passengerName,job.arrivalAirport,arrival];
  }
}
export function exactTemplate(remote:unknown,key:TemplateKey){
  if(!remote||typeof remote!=='object')return false;
  const r=remote as {name?:string;status?:string;category?:string;language?:string;components?:{type:string;format?:string;text?:string;buttons?:{type:string;text:string;url?:string}[]}[]};
  const spec=templates[key];
  if(r.name!==spec.name||r.status!=='APPROVED'||r.category!=='UTILITY'||r.language!=='bn'||!Array.isArray(r.components))return false;
  const components=r.components;
  if(components.length!==(spec.document?3:2))return false;
  const header=components.filter(c=>c.type==='HEADER'),body=components.filter(c=>c.type==='BODY'),buttons=components.filter(c=>c.type==='BUTTONS');
  if(header.length!==(spec.document?1:0)||(spec.document&&header[0].format!=='DOCUMENT')||body.length!==1||body[0].text!==spec.body||buttons.length!==1||buttons[0].buttons?.length!==1)return false;
  const button=buttons[0].buttons[0];
  return button.text===spec.button && (spec.document?button.type==='URL'&&button.url===TRIP_URL:button.type==='QUICK_REPLY');
}
type PhotoReview = {id?:string;name?:string;language?:string;category?:string;status?:string;
  components?:{type:string;text?:string;buttons?:{type:string;text:string;url?:string}[]}[]};

export function photoTemplateApproved(inventory:unknown[]) {
  const matches=inventory.filter((row):row is PhotoReview=>
    typeof row==='object' && row!==null && (row as PhotoReview).name===arrivalPhoto.name &&
    (row as PhotoReview).language===arrivalPhoto.language);
  if(matches.length!==1)return false;
  const [row]=matches;
  if(row.category!==arrivalPhoto.category || row.status!=='APPROVED' || !/^\d{5,32}$/.test(row.id??'') ||
    !Array.isArray(row.components) || row.components.length!==2)return false;
  const body=row.components.find(c=>c.type==='BODY'), buttons=row.components.find(c=>c.type==='BUTTONS')?.buttons;
  if(body?.text!==arrivalPhoto.body || !Array.isArray(buttons) || buttons.length!==2)return false;
  const [reply,photo]=buttons;
  return reply.type==='QUICK_REPLY' && reply.text===templates.arrival.button && photo.type==='URL' &&
    photo.text===arrivalPhoto.photoButton && photo.url===arrivalPhoto.photoUrl;
}

export function messagePayload(job:NoticeJob,media?:{id:string;name:string},photoApproved=false){
  if(!validJob(job)||!PHONE.test(job.phone??''))throw Error('INVALID_FLIGHT_NOTICE');
  const key=templateKey(job),spec=templates[key];
  const includePhoto=key==='arrival' && photoApproved;
  if(spec.document&&(!media||!/^\d{5,40}$/.test(media.id)))throw Error('INVALID_FLIGHT_MEDIA');
  return {messaging_product:'whatsapp',recipient_type:'individual',to:job.phone!.slice(1),type:'template',
    biz_opaque_callback_data:'ksa-flight:'+job.jobId,template:{name:includePhoto?arrivalPhoto.name:spec.name,language:{code:'bn'},components:[
      ...(spec.document&&media?[{type:'header',parameters:[{type:'document',document:{id:media.id,filename:media.name}}]}]:[]),
      {type:'body',parameters:parameters(job).map(text=>({type:'text',text}))},
      spec.document?{type:'button',sub_type:'url',index:'0',parameters:[{type:'text',text:job.linkToken}]}:
        {type:'button',sub_type:'quick_reply',index:'0',parameters:[{type:'payload',payload:'ksa-received:'+job.replyToken}]},
      ...(includePhoto?[{type:'button',sub_type:'url',index:'1',parameters:[{type:'text',text:job.linkToken}]}]:[]),
    ]}};
}
export {templates};
