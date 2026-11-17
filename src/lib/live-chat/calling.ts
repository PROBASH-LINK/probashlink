export type VoiceCall={id:string;conversation:string|null;peer:string;direction:'USER_INITIATED'|'BUSINESS_INITIATED';state:string;claimed:boolean;mine:boolean;remote_sdp:string|null;created_at:string;duration:number|null;error_code:string|null;handled_by?:'ai'|'staff'|null;available?:boolean;contact_name?:string|null;started_at?:string|null;ended_at?:string|null};
export const callEnded=(state:string)=>['ended','rejected','failed','missed'].includes(state);
export const callError=(code:string)=>({CUSTOMER_PERMISSION_REQUIRED:'The customer must allow WhatsApp calls first.',PERMISSION_REQUEST_UNAVAILABLE:'Meta does not allow another permission request right now.',RESPONSE_WINDOW_CLOSED:'Ask the customer to message you first, then request calling permission.',CALL_ALREADY_CLAIMED:'Another staff member or device is handling this call.',CALL_BUSY:'A call is already in progress. Finish it before starting another.',CALL_ENDED:'This call has already ended.',CALL_UNAVAILABLE:'This incoming call is no longer available.',CALL_ACTION_REVIEW_REQUIRED:'The provider outcome is uncertain. Check the call status before trying again.',PREVIEW_READ_ONLY:'Calling is available only in the live workspace.',NOT_AUTHORIZED:'You can call only customers in your authorized company chats.',SIGN_IN_REQUIRED:'Your session has ended. Please sign in again.',CALLING_NOT_READY:'Calling is not activated for this workspace.',MICROPHONE_DENIED:'Allow microphone access to speak on a call.',AUDIO_CONNECTION_FAILED:'The audio connection could not be established. Check your network.'} as Record<string,string>)[code]||(/^META_ERROR_/.test(code)?`WhatsApp could not complete this action (${code.replace('META_ERROR_','code ')}).`:'Calling is temporarily unavailable. Please check the connection.');
export async function gatherIce(pc:RTCPeerConnection){
 if(pc.iceGatheringState==='complete')return;
 await new Promise<void>((resolve,reject)=>{
  const clean=()=>{clearTimeout(timer);pc.removeEventListener('icegatheringstatechange',changed);};
  const changed=()=>{if(pc.iceGatheringState==='complete'){clean();resolve();}};
  const timer=setTimeout(()=>{clean();reject(Error('AUDIO_CONNECTION_FAILED'));},8000);pc.addEventListener('icegatheringstatechange',changed);changed();
 });
}
export async function waitAudioConnection(pc:RTCPeerConnection){
 if(pc.connectionState==='connected')return;
 await new Promise<void>((resolve,reject)=>{
  const clean=()=>{clearTimeout(timer);pc.removeEventListener('connectionstatechange',changed);};
  const changed=()=>{if(pc.connectionState==='connected'){clean();resolve();}else if(['failed','closed'].includes(pc.connectionState)){clean();reject(Error('AUDIO_CONNECTION_FAILED'));}};
  const timer=setTimeout(()=>{clean();reject(Error('AUDIO_CONNECTION_FAILED'));},12000);pc.addEventListener('connectionstatechange',changed);changed();
 });
}
