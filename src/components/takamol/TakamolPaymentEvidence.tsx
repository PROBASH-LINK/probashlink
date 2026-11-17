'use client';
import {useEffect,useState} from 'react';
import {FileText,Loader2,RefreshCw} from 'lucide-react';
import s from './TakamolPaymentEvidence.module.css';
const MAX_PREVIEW_BYTES=10*1024*1024;
const imageTypes=['image/jpeg','image/png','image/webp'];
type Evidence={kind:'pdf'}|{kind:'image';blob:Blob};
type State={kind:'loading'}|{kind:'pdf'}|{kind:'image';url:string;loaded:boolean}|{kind:'error'};
/** The existing authenticated proof endpoint remains the only source of bytes. */
export async function readPaymentEvidence(response:Response):Promise<Evidence>{
 if(!response.ok||response.redirected)throw Error('EVIDENCE_UNAVAILABLE');
 const mime=(response.headers.get('content-type')??'').split(';')[0].trim().toLowerCase();
 if(mime==='application/pdf'){await response.body?.cancel();return {kind:'pdf'};}
 if(!imageTypes.includes(mime)||Number(response.headers.get('content-length')??0)>MAX_PREVIEW_BYTES)throw Error('EVIDENCE_UNAVAILABLE');
 const reader=response.body?.getReader();if(!reader)throw Error('EVIDENCE_UNAVAILABLE');const chunks:Uint8Array[]=[];let size=0;
 try{while(true){const next=await reader.read();if(next.done)break;size+=next.value.byteLength;if(size>MAX_PREVIEW_BYTES)throw Error('EVIDENCE_UNAVAILABLE');chunks.push(next.value);}}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 if(!size)throw Error('EVIDENCE_UNAVAILABLE');
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 return {kind:'image',blob:new Blob([bytes],{type:mime})};
}
export default function TakamolPaymentEvidence({source,language,transport}:{source:string;language:'bn'|'en';transport:typeof fetch}){
 const [state,setState]=useState<State>({kind:'loading'}),[attempt,setAttempt]=useState(0),bn=language==='bn';
 useEffect(()=>{
  const controller=new AbortController();let objectUrl:string|null=null;
  void (async()=>{try{
   if(!/^\/api\/takamol\/payments\/[a-f0-9-]{36}\/proof$/i.test(source))throw Error('EVIDENCE_UNAVAILABLE');
   const response=await transport(source,{credentials:'same-origin',cache:'no-store',redirect:'error',signal:controller.signal});
   const evidence=await readPaymentEvidence(response);if(controller.signal.aborted)return;
   if(evidence.kind==='pdf'){setState({kind:'pdf'});return;}
   objectUrl=URL.createObjectURL(evidence.blob);setState({kind:'image',url:objectUrl,loaded:false});
  }catch{if(!controller.signal.aborted)setState({kind:'error'});}})();
  return()=>{controller.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};
 },[source,transport,attempt]);
 const loading=state.kind==='loading'||state.kind==='image'&&!state.loaded;
 return <div className={s.frame} aria-busy={loading}>
  {state.kind==='image'&&<>
   {/* Private same-origin proof is read with the current session; Next's image proxy cannot forward it. */}
   {/* eslint-disable-next-line @next/next/no-img-element */}
   <img src={state.url} alt={bn?'জমা দেওয়া পেমেন্টের প্রমাণ':'Submitted payment evidence'} className={s.image} onLoad={()=>setState(current=>current.kind==='image'?{...current,loaded:true}:current)} onError={()=>setState({kind:'error'})}/>
  </>}
  {loading&&<div className={s.status} role="status"><Loader2 size={22} className={s.spinner}/><span>{bn?'প্রমাণের ছবি আনা হচ্ছে…':'Loading payment evidence…'}</span></div>}
  {state.kind==='pdf'&&<div className={s.status}><FileText size={36}/><strong>{bn?'PDF পেমেন্টের প্রমাণ':'PDF payment evidence'}</strong><span>{bn?'উপরের “প্রমাণ বড় করে দেখুন” থেকে PDF দেখুন।':'Use “Open full evidence” above to view the PDF.'}</span></div>}
  {state.kind==='error'&&<div className={s.status} role="alert"><FileText size={30}/><span>{bn?'প্রমাণের ছবি দেখানো যাচ্ছে না।':'Payment evidence could not be displayed.'}</span><button type="button" className={s.retry} onClick={()=>{setState({kind:'loading'});setAttempt(value=>value+1);}}><RefreshCw size={14}/>{bn?'আবার চেষ্টা করুন':'Try again'}</button></div>}
 </div>;
}
