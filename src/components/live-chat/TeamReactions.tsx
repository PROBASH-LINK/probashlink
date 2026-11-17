'use client';
import {useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {SmilePlus,X} from 'lucide-react';
import {reactionCounts,teamEmoji,teamRequest,type TeamReaction} from '@/lib/live-chat/team';
import {createRefreshScheduler,bindRefreshVisibility} from '@/lib/live-chat/refresh-scheduler';
import styles from '@/app/management/dashboard/whatsapp-chat/chat-theme.module.css';
export type ReactionAdapter={read:(ids:string[])=>Promise<{rows:TeamReaction[];enabled:boolean}>;react:(id:string,emoji:string|null)=>Promise<{ok:boolean}>};
export function useTeamReactions(kind:'group'|'conversation',ids:string[],preview:boolean,scope:string,whatsapp=false,isolated=false,adapter?:ReactionAdapter,panelActive=true){
 const [rows,setRows]=useState<TeamReaction[]>([]),[enabled,setEnabled]=useState(preview),[error,setError]=useState(''),[busy,setBusy]=useState<string|null>(null);
 const panelActiveRef=useRef(panelActive);
 const schedulerRef=useRef<ReturnType<typeof createRefreshScheduler>|null>(null);
 useLayoutEffect(()=>{panelActiveRef.current=panelActive;if(panelActive)schedulerRef.current?.wake();},[panelActive]);
 const generation=useRef(0),lock=useRef(false);
 const pending=useRef<{scope:string;id:string;emoji:string|null;request:string}|null>(null);
 const [local,setLocal]=useState<{scope:string;values:Record<string,string|null>}>({scope,values:{}});
 const key=ids.slice(-200).join(',');
 const resetKey=JSON.stringify([key,kind,preview,scope,whatsapp,isolated]);
 const [previous,setPrevious]=useState({resetKey,adapter});
 if(previous.resetKey!==resetKey||previous.adapter!==adapter){setPrevious({resetKey,adapter});setRows([]);setError('');setEnabled(preview);}
 useEffect(()=>{
  const version=++generation.current;let active=true;
  async function refresh(){
   if(isolated&&!adapter){setRows([]);return true;}
   if(!key){setRows([]);return;}
   try{const value=adapter?await adapter.read(key.split(',')):whatsapp?await fetch(`/api/live-chat/reactions?${new URLSearchParams({conversation:scope,ids:key})}`,{cache:'no-store'}).then(async r=>{if(!r.ok)throw Error();return r.json();}):await teamRequest('reactions',{kind,ids:key.split(',')});if(active&&version===generation.current&&!lock.current){setRows(old=>JSON.stringify(old)===JSON.stringify(value.rows||[])?old:value.rows||[]);setEnabled(preview||value.enabled===true);setError('');}return true;}catch{if(active)setError('Team reactions could not sync.');return false;}
  }
  const scheduler=createRefreshScheduler(refresh,{visible:()=>panelActiveRef.current&&document.visibilityState==='visible',fallbackMs:30000});
  schedulerRef.current=scheduler;
  const unbind=bindRefreshVisibility(scheduler);scheduler.start();
  return()=>{active=false;unbind();schedulerRef.current=null;};
 },[key,kind,preview,scope,whatsapp,isolated,adapter]);
 const react=useCallback(async(id:string,emoji:string|null)=>{
  if(preview){setLocal(old=>({scope,values:{...(old.scope===scope?old.values:{}),[id]:emoji}}));setError('');return true;}
  if(lock.current)return;lock.current=true;setBusy(id);setError('');const version=generation.current;
  try{
   if(adapter){const result=await adapter.react(id,emoji);if(!result.ok)throw Error('Reaction not saved.');}
   else if(whatsapp){
    const previous=pending.current;
    if(previous&&previous.scope===scope&&(previous.id!==id||previous.emoji!==emoji))throw Error('Previous reaction is unconfirmed. Retry that reaction first.');
    const action=previous?.scope===scope?previous:{scope,id,emoji,request:crypto.randomUUID()};pending.current=action;
    const response=await fetch('/api/live-chat/reactions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({conversation_id:scope,message_id:id,emoji:emoji||'',request_id:action.request})});
    const result=await response.json();
    if(!response.ok||!result.ok){
     const code=String(result.code||result.error||'');
     if(/^META_ERROR_\d+$/.test(code)||['TEMPLATE_REQUIRED','NOT_AUTHORIZED','INVALID_REACTION','REACTION_TARGET_UNAVAILABLE','RATE_LIMITED','CHANNEL_NOT_READY'].includes(code))pending.current=null;
     throw Error(code==='TEMPLATE_REQUIRED'?'Reply window closed. Wait for a customer message.':code==='REACTION_TARGET_UNAVAILABLE'?'This message cannot receive a WhatsApp reaction.':code==='NOT_AUTHORIZED'?'You cannot react in this chat.':'Reaction not confirmed. Retry to check its status.');
    }
    pending.current=null;
   }else {const result=await teamRequest('react',{kind,target_id:id,emoji});if(!result.ok)throw Error('Reactions are unavailable.');}
   if(version===generation.current)setRows(old=>{const next=[...old.filter(r=>r.target_id!==id||!r.mine),...(emoji?[{target_id:id,emoji,mine:true}]:[])];return next;});
   return true;
  }catch(e){if(version===generation.current)setError(e instanceof Error?e.message:'Reaction was not saved.');return false;}finally{lock.current=false;setBusy(null);}
 },[kind,preview,scope,whatsapp,adapter]);
 const displayed=useMemo(()=>{const overrides=preview&&local.scope===scope?local.values:{};const result=rows.filter(r=>!r.mine||!Object.prototype.hasOwnProperty.call(overrides,r.target_id));for(const [target_id,emoji] of Object.entries(overrides)){if(emoji)result.push({target_id,emoji,mine:true});}return result;},[rows,preview,local,scope]);
 return useMemo(()=>({rows:displayed,enabled:preview||enabled,error,busy,react,whatsapp}),[displayed,preview,enabled,error,busy,react,whatsapp]);
}
export function TeamReactions({id,state,open,onOpen,onClose,preview}:{id:string;state:ReturnType<typeof useTeamReactions>;open:boolean;onOpen:()=>void;onClose:()=>void;preview:boolean}){
 const host=useRef<HTMLDivElement>(null);
 const [position,setPosition]=useState<{top:number;left:number}>({top:0,left:0});
 useLayoutEffect(()=>{if(!open)return;const place=()=>{const r=host.current?.getBoundingClientRect();if(!r)return;const width=Math.min(285,innerWidth*.72);setPosition({left:Math.max(8,Math.min(r.right-width,innerWidth-width-8)),top:r.top>115?r.top-105:Math.min(r.bottom+5,innerHeight-110)});};place();window.addEventListener('resize',place);window.addEventListener('scroll',place,true);return()=>{window.removeEventListener('resize',place);window.removeEventListener('scroll',place,true);};},[open]);
 useEffect(()=>{if(!open)return;const outside=(e:PointerEvent)=>{if(!host.current?.contains(e.target as Node))onClose();};const key=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose();};document.addEventListener('pointerdown',outside);document.addEventListener('keydown',key);return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',key);};},[open,onClose]);
 const counts=reactionCounts(state.rows,id),mine=counts.find(r=>r.mine)?.emoji;
 return <div ref={host} className={styles.reactionArea} data-has-reactions={counts.length>0||undefined} onClick={e=>e.stopPropagation()}>
  <button type="button" className={styles.reactionTrigger} aria-label="React to message" title={state.whatsapp?"React on WhatsApp":"React — team only"} aria-expanded={open} onClick={open?onClose:onOpen}><SmilePlus size={17}/></button>
  {counts.length>0&&<div className={styles.reactionBadges}>{counts.map(r=><button type="button" className={styles.reactionChip} key={r.emoji} aria-pressed={r.mine} aria-label={`${r.emoji}: ${r.count} ${state.whatsapp?'reaction':'team reaction'}${r.count===1?'':'s'}${r.mine?', including you':''}`} disabled={state.busy===id} onClick={()=>void state.react(id,r.mine?null:r.emoji)}>{r.emoji}<small>{r.count}</small></button>)}</div>}
  {open&&<div role="dialog" aria-label="Message reaction picker" className={styles.reactionPicker} style={position}>
   <div><small>{preview?'Preview · not saved':state.whatsapp?'Visible to the customer':'Only visible to your team'}</small><button type="button" aria-label="Close reactions" onClick={onClose}><X size={15}/></button></div>
   {state.enabled?<div>{teamEmoji.map(emoji=><button type="button" key={emoji} aria-label={`React ${emoji}`} aria-pressed={mine===emoji} disabled={state.busy===id} onClick={()=>{void state.react(id,mine===emoji?null:emoji).then(ok=>{if(ok)onClose();});}}>{emoji}</button>)}</div>:<p>Reactions are unavailable. Try again later.</p>}
   {state.error&&<p role="alert">{state.error}</p>}
  </div>}
 </div>;
}
