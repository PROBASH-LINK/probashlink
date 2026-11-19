'use client';
import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react';
import {supabase,isReadOnlyPreview} from '@/lib/supabase';
import {MESSAGE_PAGE_SIZE,messageColumns,messageCursor,mergeMessages,unseenIncoming,readCompanyMessageRefresh,type ChatMessage} from './messages';
import {InboxAccessError} from './inbox-pagination';

import {createRefreshScheduler,bindRefreshVisibility} from './refresh-scheduler';

type History={id:string|null;rows:ChatMessage[];hasMore:boolean;loading:boolean;older:boolean;error:boolean};
type Anchor={id:string;offset:number}|null;
const emptyMessages:ChatMessage[]=[];
export type CompanyMessageReader=((id:string,before?:{created_at:string;id:string},signal?:AbortSignal)=>Promise<ChatMessage[]>) & {readReceipts?:(id:string,ids:string[],signal:AbortSignal)=>Promise<ChatMessage[]>};
export function useConversationMessages(conversationId:string|null,enabled=true,companyRead?:CompanyMessageReader){
  const enabledRef=useRef(enabled);
  const schedulerRef=useRef<ReturnType<typeof createRefreshScheduler>|null>(null);
  const syncSubscriptionRef=useRef<(()=>void)|null>(null);
  useLayoutEffect(()=>{enabledRef.current=enabled;syncSubscriptionRef.current?.();if(enabled)schedulerRef.current?.wake();},[enabled]);
  const [history,setHistory]=useState<History>({id:conversationId,rows:[],hasMore:false,loading:Boolean(conversationId),older:false,error:false});
  const [away,setAway]=useState(false),[connected,setConnected]=useState(true);
  const [newCount,setNewCount]=useState(0);
  const [source,setSource]=useState({conversationId,companyRead});
  if(source.conversationId!==conversationId||source.companyRead!==companyRead){
    setSource({conversationId,companyRead});setHistory({id:conversationId,rows:[],loading:Boolean(conversationId),hasMore:false,older:false,error:false});
    setAway(false);setConnected(true);setNewCount(0);
  }
  const unseen=useRef(new Set<string>());
  const scrollerRef=useRef<HTMLDivElement>(null),contentRef=useRef<HTMLDivElement>(null);
  const following=useRef(true),anchor=useRef<Anchor>(null),firstLayout=useRef(true);
  const refreshRef=useRef<()=>Promise<void>>(async()=>{}),olderRef=useRef<()=>Promise<void>>(async()=>{});
  const rows=history.id===conversationId?history.rows:emptyMessages;
  const jump=useCallback(()=>{const el=scrollerRef.current;if(el){following.current=true;anchor.current=null;el.scrollTop=el.scrollHeight;setAway(false);unseen.current.clear();setNewCount(0);}},[]);
  const remember=useCallback(()=>{
    const el=scrollerRef.current;if(!el||following.current){anchor.current=null;return;}
    const top=el.getBoundingClientRect().top;
    const node=Array.from(el.querySelectorAll<HTMLElement>('[data-message-id]')).find(n=>n.getBoundingClientRect().bottom>top+1);
    anchor.current=node?{id:node.dataset.messageId!,offset:node.getBoundingClientRect().top-top}:null;
  },[]);
  const restore=useCallback(()=>{
    const el=scrollerRef.current;if(!el||!el.clientHeight)return;
    if(following.current){el.scrollTop=el.scrollHeight;return;}
    if(anchor.current){const a=anchor.current;const node=Array.from(el.querySelectorAll<HTMLElement>('[data-message-id]')).find(n=>n.dataset.messageId===a.id);if(node)el.scrollTop+=node.getBoundingClientRect().top-el.getBoundingClientRect().top-a.offset;}
  },[]);
  const onScroll=useCallback(()=>{const el=scrollerRef.current;if(!el)return;following.current=el.scrollHeight-el.scrollTop-el.clientHeight<=64;setAway(!following.current);if(following.current){unseen.current.clear();setNewCount(0);}remember();},[remember]);

  useEffect(()=>{
    let live=true,busy=false,olderBusy=false,initialized=false,current:ChatMessage[]=[],scanned:ChatMessage|undefined;
    const controller=new AbortController();
    following.current=true;anchor.current=null;firstLayout.current=true;unseen.current.clear();
    if(!conversationId){refreshRef.current=async()=>{};olderRef.current=async()=>{};return;}
    if(companyRead){
      const read=async(older=false)=>{
       if(busy||!live)return;busy=true;if(older)setHistory(old=>({...old,older:true}));
       try{
        const readPage=(before?:ChatMessage)=>companyRead(conversationId,before,controller.signal);
        const result=older?{page:await readPage(current[0]),rows:[] as ChatMessage[]}:await readCompanyMessageRefresh(current,readPage,companyRead.readReceipts?ids=>companyRead.readReceipts!(conversationId,ids,controller.signal):undefined);
        const page=result.page,data=older?page:result.rows;
        if(!live)return false;
        remember();
        if(initialized&&!older&&!following.current){
         for(const id of unseenIncoming(current,data))unseen.current.add(id);
         setNewCount(unseen.current.size);
        }
        current=mergeMessages(current,data);
        setHistory(old=>({...old,rows:current,loading:false,older:false,error:false,hasMore:older||!initialized?page.length===100:old.hasMore}));
        initialized=true;setConnected(true);return true;
       }
       catch(error){
        if(live){
         if(error instanceof InboxAccessError){
          current=[];initialized=false;unseen.current.clear();setNewCount(0);
          setHistory({id:conversationId,rows:[],loading:false,older:false,hasMore:false,error:true});
         }else setHistory(old=>({...old,loading:false,older:false,error:true}));
         setConnected(false);
        }
        return false;
       }finally{busy=false;}
      };
      refreshRef.current=async()=>{await read();};olderRef.current=async()=>{await read(true);};
      const scheduler=createRefreshScheduler(()=>read(),{visible:()=>enabledRef.current&&document.visibilityState==='visible'});schedulerRef.current=scheduler;const unbind=bindRefreshVisibility(scheduler);scheduler.start();
      return()=>{live=false;controller.abort();unbind();schedulerRef.current=null;};
    }
    const query=()=>supabase.from('whatsapp_messages').select(messageColumns).eq('conversation_id',conversationId).abortSignal(controller.signal);
    const merge=(incoming:ChatMessage[])=>{if(!live)return;const next=mergeMessages(current,incoming);if(next!==current){remember();if(!following.current){for(const id of unseenIncoming(current,incoming))unseen.current.add(id);setNewCount(unseen.current.size);}current=next;}setHistory(old=>old.rows===current&&!old.loading&&!old.error?old:{...old,rows:current,loading:false,error:false});};
    const refresh=async()=>{
      if(!live||busy)return;busy=true;
      try{
        if(!initialized){
          const {data,error}=await query().order('created_at',{ascending:false}).order('id',{ascending:false}).limit(MESSAGE_PAGE_SIZE);
          if(error)throw error;if(!live)return;
          initialized=true;scanned=(data as ChatMessage[]||[])[0];merge(data as ChatMessage[]||[]);setHistory(old=>({...old,hasMore:data?.length===MESSAGE_PAGE_SIZE}));
        }else{
          // Fetch the newest page alongside gap recovery, but apply gap pages
          // first so every unseen incoming message keeps its chronological count.
          const cursorAtStart=scanned;
          const catchUp=async()=>{
            let cursor=cursorAtStart;
            for(let page=0;cursor&&page<20&&live;page++){
              const {data,error}=await query().or(messageCursor(cursor,'newer')).order('created_at',{ascending:true}).order('id',{ascending:true}).limit(MESSAGE_PAGE_SIZE);
              if(error)throw error;const batch=data as ChatMessage[]||[];merge(batch);if(batch.length)scanned=batch.at(-1);if(batch.length<MESSAGE_PAGE_SIZE)break;cursor=scanned;
            }
          };
          const newest=query().order('created_at',{ascending:false}).order('id',{ascending:false}).limit(MESSAGE_PAGE_SIZE);
          // Wait for both reads before allowing another refresh, including when
          // one fails. The latest page must never jump over the gap cursor.
          const [gapResult,latestResult]=await Promise.allSettled([catchUp(),newest]);
          if(gapResult.status==='rejected')throw gapResult.reason;
          if(latestResult.status==='rejected')throw latestResult.reason;
          if(!live)return;
          const {data,error}=latestResult.value;
          if(error)throw error;const latest=data as ChatMessage[]||[];merge(latest);if(!cursorAtStart){scanned=latest[0];if(latest.length===MESSAGE_PAGE_SIZE)setHistory(old=>({...old,hasMore:true}));}
          // The latest page already contains its delivery receipts. Only read
          // pending messages from older loaded pages a second time.
          const recovered=new Set(latest.map(m=>m.id));
          const pending=current.filter(m=>!recovered.has(m.id)&&m.sender_type!=='customer'&&!['read','failed'].includes(m.status||'')).map(m=>m.id);
          for(let i=0;i<pending.length&&live;i+=100){const result=await query().in('id',pending.slice(i,i+100));if(result.error)throw result.error;merge(result.data as ChatMessage[]||[]);}
        }
        if(live)setConnected(true);return true;
      }catch{if(live){setConnected(false);setHistory(old=>({...old,loading:false,error:true}));}return false;}
      finally{busy=false;}
    };
    const older=async()=>{
      if(!live||olderBusy||!initialized||!current.length)return;olderBusy=true;setHistory(old=>({...old,older:true}));
      try{
        const {data,error}=await query().or(messageCursor(current[0],'older')).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(MESSAGE_PAGE_SIZE);
        if(error)throw error;if(!live)return;merge(data as ChatMessage[]||[]);setHistory(old=>({...old,hasMore:data?.length===MESSAGE_PAGE_SIZE}));
      }catch{if(live)setHistory(old=>({...old,error:true}));}
      finally{olderBusy=false;if(live)setHistory(old=>({...old,older:false}));}
    };
    refreshRef.current=async()=>{await refresh();};olderRef.current=older;
    const scheduler=createRefreshScheduler(refresh,{visible:()=>enabledRef.current&&document.visibilityState==='visible'});schedulerRef.current=scheduler;
    const unbind=bindRefreshVisibility(scheduler);scheduler.start();
    let channel:ReturnType<typeof supabase.channel>|null=null;
    // Pause only the selected thread's listener. Keep history, cursors and scroll
    // state so returning to the thread uses the existing gap/receipt recovery.
    const syncSubscription=()=>{
      if(!live)return;
      if(!enabledRef.current){
        scheduler.setRealtime(false);
        const previous=channel;channel=null;
        if(previous)void supabase.removeChannel(previous);
        return;
      }
      if(isReadOnlyPreview||channel)return;
      const next=supabase.channel(`chat:${conversationId}:${crypto.randomUUID()}`);channel=next;
      const currentSubscription=()=>live&&enabledRef.current&&channel===next;
      next.on('postgres_changes',{event:'INSERT',schema:'public',table:'whatsapp_messages',filter:`conversation_id=eq.${conversationId}`},payload=>{if(currentSubscription())merge([payload.new as ChatMessage]);})
        .on('postgres_changes',{event:'UPDATE',schema:'public',table:'whatsapp_messages',filter:`conversation_id=eq.${conversationId}`},payload=>{if(currentSubscription()&&current.some(m=>m.id===payload.new.id))merge([payload.new as ChatMessage]);})
        .subscribe(status=>{if(!currentSubscription())return;scheduler.setRealtime(status==='SUBSCRIBED');if(status==='SUBSCRIBED'){setConnected(true);scheduler.request();}else if(['CHANNEL_ERROR','TIMED_OUT','CLOSED'].includes(status))setConnected(false);});
    };
    syncSubscriptionRef.current=syncSubscription;syncSubscription();
    return()=>{live=false;controller.abort();unbind();schedulerRef.current=null;syncSubscriptionRef.current=null;const previous=channel;channel=null;if(previous)void supabase.removeChannel(previous);};
  },[conversationId,remember,companyRead]);

  useLayoutEffect(()=>{if(history.id!==conversationId)return;if(firstLayout.current&&rows.length){following.current=true;firstLayout.current=false;}restore();},[rows,history.older,history.hasMore,history.id,conversationId,restore]);
  useEffect(()=>{
    const observer=new ResizeObserver(restore);if(scrollerRef.current)observer.observe(scrollerRef.current);if(contentRef.current)observer.observe(contentRef.current);return()=>observer.disconnect();
  },[conversationId,restore]);
  return {messages:rows,loading:history.loading,error:history.error,hasMore:history.hasMore,loadingOlder:history.older,connected,away,newCount,scrollerRef,contentRef,stopFollowing:useCallback(()=>{following.current=false;},[]),onScroll,jump,refresh:useCallback(()=>refreshRef.current(),[]),loadOlder:useCallback(()=>olderRef.current(),[])};
}
