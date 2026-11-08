import type {CompanyId} from '@/lib/companies/catalog';

export type WebsiteVoiceAttempt={company:CompanyId;conversationId:string;requestId:string;file:File};
export class WebsiteVoiceDeliveryError extends Error{constructor(public code:string){super(code);}}
export function websiteVoiceEndpoint(company:CompanyId,conversationId:string,messageId?:string){
 const q=new URLSearchParams({company,conversation:conversationId});if(messageId)q.set('message',messageId);
 return `/api/live-chat/website-voice?${q}`;
}
/** Retain this exact attempt after every unknown result. Repeating it resolves the
 * same private ledger entry and cannot insert a second website message. */
export async function deliverWebsiteVoice(attempt:WebsiteVoiceAttempt,{fetcher=fetch}:{fetcher?:typeof fetch}={}){
 const q=new URLSearchParams({company:attempt.company,conversation:attempt.conversationId,request_id:attempt.requestId});
 let response:Response,data;
 try{response=await fetcher(`/api/live-chat/website-voice?${q}`,{method:'POST',headers:{'Content-Type':attempt.file.type},body:attempt.file,cache:'no-store',signal:AbortSignal.timeout(55000)});data=await response.json();}
 catch{throw new WebsiteVoiceDeliveryError('SEND_OUTCOME_UNKNOWN');}
 if(!response.ok||data?.ok!==true||data?.status!=='sent'||typeof data.messageId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.messageId))throw new WebsiteVoiceDeliveryError(typeof data?.error==='string'?data.error:'SEND_OUTCOME_UNKNOWN');
 return {status:'sent' as const,messageId:data.messageId};
}
