import type {VoiceCall} from './calling';

export const callUuid=(value:unknown):value is string=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
export const callingWorkspace=(pathname:string)=>/^\/(?:admin|management\/(?:dashboard|companies\/(?:mahmuda|ayman|thawabet))|mobile)(?:\/|$)/.test(pathname);
export type NativeCallAction={action:'answer'|'decline'|'terminate';callId:string;conversationId:string;expiresAt:number};
/** A native tap is intent only. The current authenticated server snapshot still authorizes it. */
export function nativeCallAction(value:unknown,now=Date.now()):NativeCallAction|null{
 if(!value||typeof value!=='object')return null;
 const v=value as Partial<NativeCallAction>;
 if(!['answer','decline','terminate'].includes(v.action||'')||!callUuid(v.callId)||!callUuid(v.conversationId)||typeof v.expiresAt!=='number'||!Number.isFinite(v.expiresAt)||v.expiresAt<=now||v.expiresAt>now+60000)return null;
 return {action:v.action!,callId:v.callId,conversationId:v.conversationId,expiresAt:v.expiresAt};
}
export function nativeCallRow(intent:NativeCallAction,calls:VoiceCall[],now=Date.now()):VoiceCall|null{
 if(intent.expiresAt<=now)return null;
 const row=calls.find(c=>c.id===intent.callId&&c.conversation===intent.conversationId);
 if(!row||['ended','rejected','failed','review'].includes(row.state))return null;
 if(intent.action==='terminate')return row.mine?row:null;
 return row.available!==false&&row.direction==='USER_INITIATED'&&row.state==='ringing'&&!row.claimed&&Date.parse(row.created_at)>now-45000?row:null;
}
