export type MediaPermission = {
 status:'loading'|'ready'|'temporary'|'denied'|'signed_out'|'unavailable'|'window_closed';
 attachments:boolean; aiMedia:boolean;
};
export const pendingMediaPermission:MediaPermission={status:'loading',attachments:false,aiMedia:false};
export const mediaPermissionText:Record<MediaPermission['status'],string>={
 loading:'Checking attachments…',ready:'',
 temporary:'Could not check attachments. Retry; your draft and recording are kept.',
 denied:'You cannot send attachments in this chat.',
 signed_out:'Could not verify your session. Retry or sign in again.',
 unavailable:'Attachments are unavailable on this channel.',
 window_closed:'Wait for a customer message to send attachments.',
};
/** GET only. At most two retries; cancellation prevents stale chat results and timers. */
export function checkMediaPermission(conversation:string,onState:(state:MediaPermission)=>void,ports:{
 fetcher?:typeof fetch; schedule?:typeof setTimeout; clear?:typeof clearTimeout; timeoutMs?:number;
}={}){
 const fetcher=ports.fetcher||fetch,schedule=ports.schedule||setTimeout,clear=ports.clear||clearTimeout;
 let live=true,timer:ReturnType<typeof setTimeout>|undefined,timeout:ReturnType<typeof setTimeout>|undefined,controller:AbortController;
 const emit=(status:MediaPermission['status'],attachments=false,aiMedia=false)=>{if(live)onState({status,attachments,aiMedia});};
 async function load(attempt:number){
  controller=new AbortController();timeout=schedule(()=>controller.abort(),ports.timeoutMs??8000);
  try{
   const response=await fetcher(`/api/live-chat/capabilities?conversation=${encodeURIComponent(conversation)}`,{cache:'no-store',signal:controller.signal});
   if(!live)return;
   if(response.status===401){emit('signed_out');return;}
   if(response.status===403){emit('denied');return;}
   if(!response.ok)throw Error('UNAVAILABLE');
   const data=await response.json();if(!live)return;
   if(typeof data.permissions?.attachments!=='boolean')throw Error('INVALID_RESPONSE');
   if(data.permissions.attachments)emit('ready',true,data.aiMedia===true);
   else emit(data.attachmentReason==='NOT_AUTHORIZED'?'denied':data.attachmentReason==='RESPONSE_WINDOW_CLOSED'?'window_closed':'unavailable',false,data.aiMedia===true);
  }catch{
   if(!live)return;
   if(attempt<2)timer=schedule(()=>void load(attempt+1),1000*(attempt+1));
   else emit('temporary');
  }finally{if(timeout!==undefined)clear(timeout);}
 }
 emit('loading');void load(0);
 return()=>{live=false;controller?.abort();if(timer!==undefined)clear(timer);if(timeout!==undefined)clear(timeout);};
}
