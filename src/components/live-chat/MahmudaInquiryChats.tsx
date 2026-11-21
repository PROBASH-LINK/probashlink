'use client';

import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {ChevronLeft,MessageCircle,Search} from 'lucide-react';
import {createClient} from '@/utils/supabase/client';
import {createRefreshQueue} from '@/lib/live-chat/refresh-queue';
import {bindRefreshVisibility,createRefreshScheduler} from '@/lib/live-chat/refresh-scheduler';
import {isReadOnlyPreview} from '@/lib/supabase';
import {inboxTime} from '@/lib/live-chat/messages';
import type {InboxMessage} from '@/app/management/lead-inbox/[company]/ConversationHistory';
import CentralInquiryReply from './CentralInquiryReply';
import WhatsAppTemplateReply from '@/app/management/lead-inbox/[company]/WhatsAppTemplateReply';
import styles from '@/app/management/dashboard/whatsapp-chat/chat-theme.module.css';

const endpoint='/api/lead-routing/inbox/mahmuda';
const feedPath=endpoint+'/chats';
export type InquiryChatAccess={scope:'staff'|'agency';actor:string};
export type InquiryChatRow={id:string;version:string;staff:string;staffName:string|null;lastAt:string;preview:string|null;unread:number};
type FeedPage={rows:InquiryChatRow[];actor:string;canMarkSeen:boolean;canSendReply:boolean;unreadTotal:number;unreadChats:number;total:number;next:{beforeTime:string;beforeId:string}|null};
type Detail={mode?:'recorded';replyRoutes?:string[];canOpenAssignedReply?:boolean;lead:{id:string;agency:string;staff:string;staff_name?:string|null;version:string;channel:string;open:boolean};messages:InboxMessage[];next:{beforeTime:string;beforeEvent:string}|null};
const noRows:InquiryChatRow[]=[];

async function query<T>(url:string,signal:AbortSignal):Promise<T>{
 const res=await fetch(url,{signal,cache:'no-store'});
 if(!res.ok)throw Error('INQUIRY_UNAVAILABLE');
 return res.json();
}

// Stop displaying the old response as soon as scope, query or session changes.
function useScopedRead<T>(key:string|null,read:(signal:AbortSignal)=>Promise<T>,revision:number){
 const [state,setState]=useState<{key:string;value?:T;error?:boolean}|null>(null);
 const [previousKey,setPreviousKey]=useState(key);
 if(key!==previousKey){setPreviousKey(key);setState(null);}
 const request=useRef<(()=>Promise<void>)|null>(null);
 useEffect(()=>{
  if(!key)return;
  const controller=new AbortController();
  request.current=createRefreshQueue(async()=>{
   if(controller.signal.aborted)return;
   try{
    const value=await read(controller.signal);
    if(!controller.signal.aborted)setState({key,value});
   }catch{if(!controller.signal.aborted)setState({key,error:true});}
  });
  return ()=>{request.current=null;controller.abort();};
 },[key,read]);
 useEffect(()=>{void request.current?.();},[key,read,revision]);
 return key!==null&&state?.key===key?state:null;
}

export function useMahmudaChatFeed(access:InquiryChatAccess|undefined,filter:string){
 const [revision,setRevision]=useState(0);
 const [sessionMismatch,setMismatch]=useState(false);
 const refresh=useCallback(()=>setRevision(n=>n+1),[]);
 const actor=access?.actor, scope=access?.scope;
 useEffect(()=>{
  if(!actor)return;
  let disposed=false,unsubscribe:(()=>void)|undefined;
  const scheduler=createRefreshScheduler(async()=>{refresh();},{visible:()=>document.visibilityState==='visible',fallbackMs:15000,realtimeMs:30000});
  const cleanup=bindRefreshVisibility(scheduler);
  // The first fetch is owned by useScopedRead; the scheduler handles reconnection and polling.
  scheduler.setRealtime(false);
  void createClient().then(client=>{
   if(disposed)return;
   const {data}=client.auth.onAuthStateChange((event,session)=>{
    if(event==='INITIAL_SESSION'&&!session)return;
    setMismatch(!session||session.user.id.toLowerCase()!==actor.toLowerCase());
    if(event!=='INITIAL_SESSION')scheduler.request();
   });
   const channel=client.channel('mahmuda-chats-'+crypto.randomUUID()).on('postgres_changes',
    {event:'*',schema:'public',table:'communication_inbox_revision',filter:'agency=eq.mahmuda'},()=>scheduler.request())
    .subscribe(status=>scheduler.setRealtime(status==='SUBSCRIBED'));
   unsubscribe=()=>{data.subscription.unsubscribe();void client.removeChannel(channel);};
  }).catch(()=>{/* Visible-tab polling remains active. */});
  return ()=>{disposed=true;unsubscribe?.();cleanup();};
 },[actor,refresh]);
 const queryKey=actor&&!sessionMismatch?JSON.stringify([actor,scope,filter]):null;
 const [pagination,setPagination]=useState({key:'',pages:1});
 const pages=queryKey&&pagination.key===queryKey?pagination.pages:1;
 const read=useCallback(async(signal:AbortSignal)=>{
  const params=new URLSearchParams(filter);
  if(scope==='agency')params.set('scope','agency');
  const rows=new Map<string,InquiryChatRow>();
  let page:FeedPage;
  for(let i=0;;i++){
   page=await query<FeedPage>(feedPath+'?'+params,signal);
   if(page.actor!==actor||!Array.isArray(page.rows))throw Error('INQUIRY_SCOPE_CHANGED');
   for(const row of page.rows)rows.set(row.id,row);
   if(!page.next||i+1>=pages)break;
   params.set('beforeTime',page.next.beforeTime);params.set('beforeId',page.next.beforeId);
  }
  return {...page,rows:[...rows.values()]};
 },[scope,filter,actor,pages]);
 const result=useScopedRead(queryKey,read,revision);
 const more=()=>{if(queryKey&&result?.value?.next)setPagination({key:queryKey,pages:pages+1});};
 return {rows:result?.value?.rows??noRows,page:result?.value,failed:sessionMismatch||result?.error===true,more,refresh,revision};
}

export function InquiryChatRowButton({row,active,onSelect}:{row:InquiryChatRow;active:boolean;onSelect:()=>void}){
 return <button type="button" data-inbox-row={'inquiry:'+row.id} aria-pressed={active} aria-label={'Open Inquiry #'+row.id}
  className={styles.conversation+(active?' '+styles.selected:'')} onClick={onSelect}>
  <span className={styles.avatar}><span className={styles.leadAvatar}><MessageCircle size={15}/><span>#{row.id}</span></span></span>
  <span className={styles.conversationBody}>
   <span className={styles.conversationTop}><strong>Inquiry #{row.id}</strong><time>{inboxTime(row.lastAt,new Date())}</time></span>
   <span className={styles.previewLine}><span>{row.preview}</span>{row.unread>0&&<b className={styles.unread}>{row.unread}</b>}</span>
   <span className={styles.contextLine}>Central WhatsApp · {row.staffName||row.staff}</span>
  </span>
 </button>;
}

export function MahmudaInquiryThread({id,access,row,mobile,back,revision,onRead,canMarkSeen,canSendReply}:{canMarkSeen:boolean;canSendReply:boolean;row?:InquiryChatRow;id:string;access:InquiryChatAccess;mobile:boolean;back:()=>void;revision:number;onRead:()=>void}){
 const [cursor,setCursor]=useState(''),[search,setSearch]=useState<string|null>(null);
 const [readError,setReadError]=useState(false),[retry,retryRead]=useState(0);
 const through=useRef<HTMLDivElement>(null),saved=useRef('');
 const url=new URLSearchParams(cursor);
 url.set('id',id);if(access.scope==='agency')url.set('scope','agency');
 const urlText=endpoint+'?'+url;
 const versionInList=row?.version,staffInList=row?.staff,unreadInList=row?.unread;
 const read=useCallback(async(signal:AbortSignal)=>{
  let expectedVersion=versionInList,expectedStaff=staffInList,unread=unreadInList;
  if(!expectedVersion||!expectedStaff){
   const exact=new URLSearchParams({id});if(access.scope==='agency')exact.set('scope','agency');
   const permission=await query<FeedPage>(feedPath+'?'+exact,signal);
   const grant=permission.rows?.find(r=>r.id===id);
   if(permission.actor!==access.actor||!grant)throw Error('INQUIRY_UNAVAILABLE');
   expectedVersion=grant.version;expectedStaff=grant.staff;unread=grant.unread;
  }
  const data=await query<Detail>(urlText,signal);
  if(data.lead?.id!==id||data.lead.version!==expectedVersion||data.lead.staff!==expectedStaff||data.lead.agency!=='mahmuda'||data.lead.channel!=='whatsapp'||!Array.isArray(data.messages))throw Error('INQUIRY_UNAVAILABLE');
  return {...data,unread};
 },[urlText,id,access.actor,access.scope,versionInList,staffInList,unreadInList]);
 const state=useScopedRead(JSON.stringify([urlText,access.actor,versionInList,staffInList]),read,revision),data=state?.value;
 const messages=data?.messages??[];
 const newest=messages[0];
 const newestEvent=newest?.provider_event, newestTime=newest?.occurred_at, version=data?.lead.version;
 const scroller=useRef<HTMLDivElement>(null),following=useRef(true);
 useLayoutEffect(()=>{
  if(!cursor&&!search&&following.current&&scroller.current)scroller.current.scrollTop=scroller.current.scrollHeight;
 },[cursor,search,newestEvent]);
 const displayed=messages.filter(m=>!search||(m.body??'').toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())).slice().reverse();
 useEffect(()=>{
  if(data?.unread===0){saved.current='';return;}
  if(!data?.unread||!canMarkSeen||cursor||search||!newestEvent||!newestTime||!version||!through.current||isReadOnlyPreview)return;
  const throughEvent=newestEvent,throughTime=newestTime;
  const token=JSON.stringify([id,access.actor,version,throughEvent]);
  if(saved.current===token)return;
  const controller=new AbortController();
  let sending=false;
  const node=through.current;
  async function mark(){
   if(sending||saved.current===token||controller.signal.aborted||document.visibilityState!=='visible'||node.getClientRects().length===0)return;
   const box=node.getBoundingClientRect(),pane=node.closest('[aria-label="Message history"]')?.getBoundingClientRect();
   if(!pane||box.bottom<=pane.top||box.top>=pane.bottom)return;
   sending=true;
   try{
    const res=await fetch(feedPath,{method:'POST',signal:controller.signal,headers:{'Content-Type':'application/json'},
     body:JSON.stringify({id,version,throughTime,throughEvent,scope:access.scope})});
    if(!res.ok)throw Error();
    if(!controller.signal.aborted){saved.current=token;setReadError(false);onRead();}
   }catch{if(!controller.signal.aborted)setReadError(true);}
   finally{sending=false;}
  }
  const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting))void mark();});
  observer.observe(node);document.addEventListener('visibilitychange',mark);void mark();
  return ()=>{controller.abort();observer.disconnect();document.removeEventListener('visibilitychange',mark);};
 },[id,access.actor,access.scope,canMarkSeen,data?.unread,cursor,search,newestEvent,newestTime,version,retry,onRead]);
 const next=data?.next;
 const ownerCanReply=canSendReply&&!isReadOnlyPreview&&data?.mode!=='recorded'&&data?.lead.open===true&&Array.isArray(data.replyRoutes)&&
   (access.scope==='staff'||data.canOpenAssignedReply===true);
 return <section className={styles.thread+(!mobile?' '+styles.mobileHidden:'')} aria-label="Active inquiry">
  <header className={styles.threadHeader}><button className={styles.icon+' '+styles.mobileOnly} aria-label="Back to conversations" onClick={back}><ChevronLeft/></button>
   <div className={styles.contactHeader}><span className={styles.smallAvatar}><MessageCircle/></span><span><strong>Inquiry #{id}</strong><small>Central WhatsApp{data?' · '+(data.lead.staff_name||data.lead.staff):''}</small></span></div>
   <button className={styles.icon} aria-label="Search in conversation" aria-expanded={search!==null} onClick={()=>setSearch(search===null?'':null)}><Search size={21}/></button>
  </header>
  {search!==null&&<div className={styles.threadSearch}><input aria-label="Search loaded messages" autoFocus value={search} onChange={e=>setSearch(e.target.value)}/><span role="status">{displayed.length}</span></div>}
  <div ref={scroller} className={styles.messages} aria-label="Message history" onScroll={e=>{
   const pane=e.currentTarget;following.current=pane.scrollHeight-pane.scrollTop-pane.clientHeight<24;
  }}>
   {state?.error?<p role="alert">Inquiry access unavailable. <button onClick={onRead}>Retry</button></p>:!data?<p role="status">Loading messages…</p>:<>
   {next&&<button className={styles.historyControl} onClick={()=>setCursor(new URLSearchParams(next).toString())}>Older messages</button>}
   {cursor&&<button className={styles.historyControl} onClick={()=>setCursor('')}>Latest messages</button>}
   {displayed.map(m=><div key={m.provider_event} ref={m===newest?through:undefined} className={styles.messageRow+' '+(m.direction==='outbound'||m.source==='staff'||m.source==='ai'||/^(staff_|assistant|linked_whatsapp_)/.test(m.kind)?styles.outgoing:styles.received)}>
    <div className={styles.bubble}><p>{m.body||m.kind}</p><div className={styles.messageMeta}><time dateTime={m.occurred_at}>{inboxTime(m.occurred_at,new Date())}</time>{m.delivery_status&&<span>{m.delivery_status}</span>}</div></div>
   </div>)}
   </>}
  </div>
  {readError&&Boolean(data?.unread)&&<p role="status">Read status could not sync. <button onClick={()=>retryRead(n=>n+1)}>Retry</button></p>}
  {data&&<div className={styles.composerArea}>
   {ownerCanReply&&data.replyRoutes?.includes('whatsapp')&&<CentralInquiryReply key={access.actor+':'+id+':'+data.lead.version}
     actor={access.actor} id={id} version={data.lead.version} onSent={onRead}/>}
   {ownerCanReply&&<WhatsAppTemplateReply key={id+':'+data.lead.version} id={id} endpoint={endpoint}/>}
   <Link prefetch={false} className="p-3 underline" href={'/management/lead-inbox/mahmuda?'+new URLSearchParams({id,...(access.scope==='agency'?{scope:'agency'}:{})})}>Open assigned inquiry</Link>
  </div>}
 </section>;
}
