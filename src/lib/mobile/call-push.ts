export type CallPushSource={id:number;user_id:string;company:string;conversation:string|null;lead_id?:string|null;notice_id?:string|null;event_id?:string;event_at?:string};
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const isCallPush=(job:Pick<CallPushSource,'event_id'>)=>job.event_id?.startsWith('call-incoming:')===true||job.event_id?.startsWith('call-ended:')===true;
/** Call alerts carry opaque IDs only. Authorization is rechecked before FCM and on answer. */
export function callPushData(job:CallPushSource,now=Date.now()):Record<string,string>{
 const match=/^call-(incoming|ended):([0-9a-f-]{36})$/i.exec(job.event_id||'');
 const issued=Date.parse(job.event_at||'');
 if(!match||!uuid.test(match[2])||!uuid.test(job.user_id)||!['alislah','mahmuda','ayman','thawabet'].includes(job.company)||!job.conversation||!uuid.test(job.conversation)||job.lead_id!=null||job.notice_id!=null||!Number.isSafeInteger(job.id)||job.id<1||!Number.isFinite(issued)||issued>now+5000||issued+45000<=now)throw Error('INVALID_CALL_PUSH');
 return {type:'whatsapp_call',event:match[1].toLowerCase(),company:job.company,user_id:job.user_id,call_id:match[2],conversation_id:job.conversation,event_id:`push:${job.id}`,issued_at:new Date(issued).toISOString(),expires_at:new Date(issued+45000).toISOString()};
}
export function callPushTtl(data:Record<string,string>,now=Date.now()):number{
 const expires=Date.parse(data.expires_at);if(!Number.isFinite(expires)||expires<=now)throw Error('CALL_PUSH_EXPIRED');
 return Math.max(1,Math.min(45,Math.ceil((expires-now)/1000)));
}
