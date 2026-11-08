'use client';
import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react';
import type {ChatMessage} from '@/lib/live-chat/messages';
export type ReadingStatus={id:string|null;phase:'idle'|'loading'|'playing'|'ready'|'error'};
type Props={conversationId:string;messages:ChatMessage[];disabled?:boolean;isCurrent?:()=>boolean;readRequest:{id:string;nonce:string}|null;onEligibility:(enabled:boolean)=>void;onStatus:(status:ReadingStatus)=>void;fetcher?:typeof fetch};
/** Playback only. The message's microphone icon is the only visible control. */
export default function ChatReadingAssistant(p:Props){
 const fetcher=p.fetcher??fetch;
 const [eligible,setEligible]=useState(false),[source,setSource]=useState('');
 const player=useRef<HTMLAudioElement>(null),request=useRef<AbortController|null>(null),live=useRef(false),operation=useRef(0),objectUrl=useRef(''),cache=useRef(new Map<string,Blob>()),latest=useRef(p),active=useRef<ReadingStatus>({id:null,phase:'idle'});
 useLayoutEffect(()=>{latest.current=p;});
 const current=useCallback(()=>live.current&&latest.current.isCurrent?.()!==false,[]);
 const status=useCallback((id:string|null,phase:ReadingStatus['phase'])=>{active.current={id,phase};latest.current.onStatus(active.current);},[]);
 const stop=useCallback(()=>{request.current?.abort();operation.current++;player.current?.pause();if(objectUrl.current){URL.revokeObjectURL(objectUrl.current);objectUrl.current='';}setSource('');status(null,'idle');},[status]);
 const cleanup=useCallback(()=>{live.current=false;request.current?.abort();operation.current++;player.current?.pause();if(objectUrl.current)URL.revokeObjectURL(objectUrl.current);cache.current.clear();},[]);
 useEffect(()=>{
  live.current=true;const controller=new AbortController();
  void fetcher('/api/live-chat/assistance',{cache:'no-store',signal:controller.signal}).then(async r=>r.ok&&(await r.json()).enabled===true).then(enabled=>{if(live.current&&!controller.signal.aborted){setEligible(enabled);latest.current.onEligibility(enabled);}}).catch(()=>{});
  return()=>{controller.abort();cleanup();};
 },[fetcher,cleanup]);
 useEffect(()=>{if(p.disabled)queueMicrotask(()=>{if(live.current&&latest.current.disabled)stop();});},[p.disabled,stop]);
 const read=useCallback(async(id:string)=>{
  if(!current()||latest.current.disabled)return;
  if(active.current.id===id&&active.current.phase==='ready'&&player.current){const op=operation.current;void player.current.play().then(()=>{if(current()&&op===operation.current)status(id,'playing');}).catch(()=>{if(current()&&op===operation.current)status(id,'error');});return;}
  if(active.current.id===id&&['loading','playing'].includes(active.current.phase)){stop();return;}
  stop();const controller=new AbortController();request.current=controller;const op=++operation.current;
  status(id,'loading');
  const key=id+':'+latest.current.messages.find(m=>m.id===id)?.content;
  try{
   let blob=cache.current.get(key);
   if(!blob){
    const r=await fetcher('/api/live-chat/assistance',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},signal:controller.signal,body:JSON.stringify({conversationId:latest.current.conversationId,requestId:crypto.randomUUID(),action:'message',messageId:id})});
    if(!r.ok||!r.headers.get('content-type')?.startsWith('audio/'))throw Error('PLAYBACK_UNAVAILABLE');
    blob=await r.blob();if(!current()||op!==operation.current)return;
    if(cache.current.size>=5)cache.current.delete(cache.current.keys().next().value!);cache.current.set(key,blob);
   }
   if(!current()||op!==operation.current)return;
   objectUrl.current=URL.createObjectURL(blob);setSource(objectUrl.current);
  }catch{if(current()&&op===operation.current&&!controller.signal.aborted)status(id,'error');}
 },[current,fetcher,status,stop]);
 useEffect(()=>{let active=true;if(eligible&&p.readRequest){const id=p.readRequest.id;queueMicrotask(()=>{if(active)void read(id);});}return()=>{active=false;};},[eligible,p.readRequest,read]);
 useEffect(()=>{
  if(!source||!player.current)return;const audio=player.current,id=active.current.id,op=operation.current;
  // Slightly brisker playback without changing pitch or the soft voice profile.
  audio.playbackRate=1.08;audio.preservesPitch=true;
  void audio.play().then(()=>{if(current()&&op===operation.current)status(id,'playing');}).catch(()=>{if(current()&&op===operation.current)status(id,'ready');});
 },[source,current,status]);
 if(!source)return null;
 return <audio hidden ref={player} src={source} onEnded={()=>{status(null,'idle');}} onError={()=>status(active.current.id,'error')}/>;
}
