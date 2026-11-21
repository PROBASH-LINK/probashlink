'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {createClient} from '@/utils/supabase/client';
import {readNotifications,type NotificationRequest,type NotificationSnapshot} from './client';
import {notificationRefreshEvent} from './events';

export function useNotifications(request:NotificationRequest,identity:string,enabled=true,inquiryScope?:'staff'|'agency'){
 const {company,view,notice,page}=request;
 const scope=JSON.stringify([identity,company,view,notice,page,inquiryScope]);
 const [indicator,setIndicator]=useState({scope:'',unread:false});
 const [state,setState]=useState<{scope:string;data:NotificationSnapshot|null;error:string;loading:boolean}>({scope,data:null,error:'',loading:enabled});
 const run=useRef<()=>void>(()=>{});
 const refresh=useCallback(()=>run.current(),[]);
 useEffect(()=>{
  if(!enabled)return;
  let alive=true,revision=0,inflight:AbortController|null=null,lastUser:string|undefined;
  let subscription:{unsubscribe:()=>void}|undefined;
  async function load(){
   if(!alive||document.visibilityState!=='visible')return;
   const current=++revision;inflight?.abort();const controller=new AbortController();inflight=controller;
   setState(previous=>({scope,data:previous.scope===scope?previous.data:null,error:'',loading:true}));
   if(company && inquiryScope){
    const indicatorUrl='/api/lead-routing/inbox/'+encodeURIComponent(company)+'/notifications?scope='+inquiryScope+'&indicator=1';
    void fetch(indicatorUrl,{cache:'no-store',signal:controller.signal})
     .then(async response=>response.ok && (await response.json()).unread===true)
     .then(unread=>{if(alive && current===revision)setIndicator({scope,unread});})
     .catch(()=>{if(alive && current===revision)setIndicator({scope,unread:false});});
   }
   try{
    const data=await readNotifications({company,view,notice,page},controller.signal);
    if(!alive||current!==revision)return;
    if(lastUser!==undefined&&lastUser!==data.userId)throw Error('SIGN_IN_REQUIRED');
    setState({scope,data,error:'',loading:false});
   }catch(error){if(alive&&current===revision&&!controller.signal.aborted)setState({scope,data:null,error:error instanceof Error?error.message:'NOTIFICATIONS_UNAVAILABLE',loading:false});}
  }
  run.current=()=>void load();
  void createClient().then(client=>{
   if(!alive)return;
   subscription=client.auth.onAuthStateChange((event,session)=>{
    const next=session?.user.id??'';
    if(lastUser!==undefined&&lastUser!==next||event==='SIGNED_OUT'){
     ++revision;inflight?.abort();setIndicator({scope,unread:false});setState({scope,data:null,error:next?'':'SIGN_IN_REQUIRED',loading:!!next});
     if(next)queueMicrotask(()=>void load());
    }
    lastUser=next;
   }).data.subscription;
   void load();
  }).catch(()=>{if(alive)setState({scope,data:null,error:'NOTIFICATIONS_UNAVAILABLE',loading:false});});
  const visible=()=>{if(document.visibilityState==='visible')void load();};
  const interval=setInterval(visible,20000);
  window.addEventListener(notificationRefreshEvent,visible);window.addEventListener('focus',visible);window.addEventListener('online',visible);document.addEventListener('visibilitychange',visible);
  return()=>{alive=false;++revision;inflight?.abort();subscription?.unsubscribe();clearInterval(interval);window.removeEventListener(notificationRefreshEvent,visible);window.removeEventListener('focus',visible);window.removeEventListener('online',visible);document.removeEventListener('visibilitychange',visible);run.current=()=>{};};
 },[scope,enabled,company,view,notice,page,inquiryScope]);
 return {inquiryUnread:enabled&&indicator.scope===scope&&indicator.unread,data:enabled&&state.scope===scope?state.data:null,error:enabled&&state.scope===scope?state.error:'',loading:enabled&&(state.scope!==scope||state.loading),refresh};
}
