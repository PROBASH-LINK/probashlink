'use client';
import {useCallback} from 'react';
import HumanCallingPage from './HumanCallingPage';
import {WhatsAppCallingCenter} from './WhatsAppCallingCenter';
const conversation='00000000-0000-4000-8000-000000000001',call='00000000-0000-4000-8000-000000000002';
/** Local fixture only. Never requests microphone, provider, database or a real customer. */
export default function MahmudaCallingPreview(){
 const request=useCallback(async(_url:string,body?:Record<string,unknown>)=>{
  if(body)throw Error('PREVIEW_READ_ONLY');
  return {enabled:true,admin:false,routing_mode:'staff',calls:[{id:call,conversation,peer:'নমুনা গ্রাহক',direction:'USER_INITIATED',state:'ringing',claimed:false,mine:false,remote_sdp:null,available:true,created_at:new Date().toISOString(),duration:null,error_code:null}]};
 },[]);
 return <><p role="status" style={{padding:16}}>Mahmuda calling · নমুনা preview · বাস্তব কল বা microphone চালু হবে না</p><HumanCallingPage company="mahmuda" conversation={conversation}/><WhatsAppCallingCenter company="mahmuda" conversation={conversation} name="নমুনা গ্রাহক" requestCall={request}/></>;
}
