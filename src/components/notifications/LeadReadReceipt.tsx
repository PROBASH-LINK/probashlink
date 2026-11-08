'use client';
import {useEffect,useRef,useState} from 'react';
import {isCompanyId} from '@/lib/companies/catalog';
import {createClient} from '@/utils/supabase/client';
import {startReadMarkerSync} from '@/lib/live-chat/read-marker';
import {readNotifications,markNotificationRead,validNotificationId} from './client';
import {notificationsChanged} from './events';
import css from './notifications.module.css';

/** Mount only inside an authorized, rendered lead detail. Never mark the list read. */
export function LeadReadReceipt({company,id,identity,expectedUserId,disabled=false}:{company:string;id:string;identity:string;expectedUserId?:string;disabled?:boolean}){
 const [failure,setFailure]=useState<string|null>(null),retry=useRef<(()=>void)|null>(null),key=JSON.stringify([company,id,identity,expectedUserId]);
 useEffect(()=>{
  retry.current=null;
  if(disabled||!isCompanyId(company)||!validNotificationId(id)||!identity||!expectedUserId)return;
  let alive=true,authReady=false,revoked=false;const abort=new AbortController();let snapshot:Awaited<ReturnType<typeof readNotifications>>|null=null,subscription:{unsubscribe:()=>void}|undefined;
  const sync=startReadMarkerSync({canSend:()=>!revoked&&authReady&&document.visibilityState==='visible'&&navigator.onLine,
   send:async()=>{snapshot??=await readNotifications({company},abort.signal);if(!alive||revoked||snapshot.userId!==expectedUserId)throw Error('READ_CANCELLED');await markNotificationRead(company,'lead',id,snapshot.generatedAt,expectedUserId);},
   acknowledged:notificationsChanged,status:status=>setFailure(status==='failed'?key:null)});
  // Session changes may revoke the rendered detail's owner, never replace it.
  void createClient().then(client=>{
   if(!alive)return;
   subscription=client.auth.onAuthStateChange((_event,session)=>{
    if(!alive||revoked)return;
    if(session?.user.id!==expectedUserId){revoked=true;abort.abort();sync.dispose();setFailure(key);return;}
    authReady=true;sync.retry();
   }).data.subscription;
  }).catch(()=>{if(alive)setFailure(key);});
  retry.current=sync.retry;
  const recover=()=>{if(document.visibilityState==='visible')sync.retry();};
  window.addEventListener('online',recover);document.addEventListener('visibilitychange',recover);
  return()=>{alive=false;abort.abort();sync.dispose();subscription?.unsubscribe();retry.current=null;window.removeEventListener('online',recover);document.removeEventListener('visibilitychange',recover);};
 },[company,id,identity,expectedUserId,disabled,key]);
 return failure===key?<p className={css.error} role="status">লিড দেখার তথ্য সিঙ্ক হয়নি। <button type="button" onClick={()=>retry.current?.()}>আবার সিঙ্ক করুন</button></p>:null;
}
