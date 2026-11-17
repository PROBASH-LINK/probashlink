import {AttachmentDeliveryError} from './attachment-delivery';

export type LocationSelection={latitude:number;longitude:number;name?:string;address?:string};
export type LocationAttempt={requestId:string;to:string;conversationId:string;location:LocationSelection;submittedBody?:string;outcome?:'unknown'|'retryable'|'confirmed'};

/** Messenger uses its existing authenticated text-send ledger for map links.
 * AL stores page + recipient; company adapters bind the shorter recipient to their own Page. */
export async function deliverMessengerLocation(attempt:LocationAttempt,fetcher:typeof fetch=fetch){
 const {latitude,longitude,name,address}=attempt.location;
 if(!/^fb:[0-9]{5,30}(?::[0-9]{5,30})?$/.test(attempt.to)||!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180||
  (name!==undefined&&(typeof name!=='string'||name.length>120))||(address!==undefined&&(typeof address!=='string'||address.length>500)))throw new AttachmentDeliveryError('INVALID_LOCATION');
 const capability=await fetcher(`/api/live-chat/capabilities?conversation=${encodeURIComponent(attempt.conversationId)}`,{cache:'no-store',signal:AbortSignal.timeout(15000)});
 if(!capability.ok)throw new AttachmentDeliveryError(capability.status===401?'SIGN_IN_REQUIRED':'NOT_AUTHORIZED');
 if((await capability.json()).permissions?.attachments!==true)throw new AttachmentDeliveryError('MEDIA_RELEASE_REQUIRED');
 const link=`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${latitude},${longitude}`)}`;
 attempt.submittedBody??=JSON.stringify({conversation_id:attempt.conversationId,request_id:attempt.requestId,message_text:[name?.trim(),address?.trim(),link].filter(Boolean).join('\n')});
 attempt.outcome='unknown';
 let response:Response,data;
 try{response=await fetcher('/api/whatsapp-official/send',{method:'POST',headers:{'Content-Type':'application/json'},body:attempt.submittedBody,signal:AbortSignal.timeout(55000)});data=await response.json();}
 catch{throw new AttachmentDeliveryError('SEND_OUTCOME_UNKNOWN');}
 if(!response.ok||data?.success!==true)throw new AttachmentDeliveryError(typeof data?.error==='string'?data.error:'SEND_OUTCOME_UNKNOWN');
 attempt.outcome='confirmed';
 // The text endpoint confirms provider acceptance, not delivery or read.
 return {status:'accepted'} as const;
}

/** Uses the same authenticated send tool and server ledger as text/media. */
export async function deliverLocation(attempt:LocationAttempt,fetcher:typeof fetch=fetch){
 const {latitude,longitude,name,address}=attempt.location;
 if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180||
  (name!==undefined&&(typeof name!=='string'||name.length>120))||(address!==undefined&&(typeof address!=='string'||address.length>500)))throw new AttachmentDeliveryError('INVALID_LOCATION');
 const capabilities=await fetcher(`/api/live-chat/capabilities?conversation=${encodeURIComponent(attempt.conversationId)}`,{cache:'no-store',signal:AbortSignal.timeout(15000)});
 if(!capabilities.ok)throw new AttachmentDeliveryError(capabilities.status===401?'SIGN_IN_REQUIRED':'NOT_AUTHORIZED');
 if((await capabilities.json()).composerMediaEnabled!==true)throw new AttachmentDeliveryError('MEDIA_RELEASE_REQUIRED');
 if(attempt.outcome==='retryable'){attempt.requestId=crypto.randomUUID();attempt.submittedBody=undefined;}
 attempt.submittedBody??=JSON.stringify({source:'manual',request_id:attempt.requestId,input:{to:attempt.to,conversation_id:attempt.conversationId,type:'location',location:attempt.location,reason:'Authorized operator selected a map location in Live Chat'}});
 attempt.outcome='unknown';
 let response:Response,data;
 try{response=await fetcher('/api/whatsapp-official/agent',{method:'POST',headers:{'Content-Type':'application/json'},body:attempt.submittedBody,signal:AbortSignal.timeout(55000)});data=await response.json();}
 catch{throw new AttachmentDeliveryError('SEND_OUTCOME_UNKNOWN');}
 if(!data||typeof data!=='object')throw new AttachmentDeliveryError('SEND_OUTCOME_UNKNOWN');
 if(!response.ok||data.ok!==true){
  if(data.ok===false&&data.code==='RATE_LIMITED'&&data.status==='failed')attempt.outcome='retryable';
  throw new AttachmentDeliveryError(typeof data.code==='string'?data.code:typeof data.error==='string'?data.error:'SEND_OUTCOME_UNKNOWN');
 }
 if(!['accepted','sent','delivered','read'].includes(data.status))throw new AttachmentDeliveryError('SEND_OUTCOME_UNKNOWN');
 attempt.outcome='confirmed';
 return {status:data.status==='read'?'read':data.status==='delivered'?'delivered':'accepted'} as const;
}
