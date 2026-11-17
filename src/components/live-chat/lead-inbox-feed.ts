"use client";
import {useEffect,useRef} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {supabase,isReadOnlyPreview} from '@/lib/supabase';
import {subscribeToLeadChanges} from '@/lib/leads/realtime';
import {playChatAlert,unlockChatAudio} from '@/lib/live-chat/notification-sound';
type Actor={username:string;name:string;admin:boolean};
type Data={rows:{id:number}[];total:number};
async function read<T>(url:string,signal?:AbortSignal):Promise<T>{
 const response=await fetch(url,{cache:'no-store',signal});
 if(!response.ok)throw Error(response.status===401?'Please sign in again.':response.status===403?'This lead is unavailable. Refresh your assigned leads.':'Could not load leads. Please retry.');
 return response.json();
}
function inboxUrl(values:Record<string,string|number>){return `/api/lead-center?${new URLSearchParams({view:'inbox',...Object.fromEntries(Object.entries(values).map(([key,value])=>[key,String(value)]))})}`;}

/** Refresh through the scoped server reader; never display raw realtime payloads. */
export function useLeadInboxFeed(actor:Actor|null,verifiedUserId?:string){
 const cache=useQueryClient(),username=actor?.username,ownerKey=actor?`${actor.username}:${verifiedUserId??'pending'}`:undefined;
 useEffect(()=>{window.addEventListener('pointerdown',unlockChatAudio);window.addEventListener('keydown',unlockChatAudio);return()=>{window.removeEventListener('pointerdown',unlockChatAudio);window.removeEventListener('keydown',unlockChatAudio);};},[]);
 const seen=useRef<{owner:string;ids:Set<number>}|null>(null);
 const fresh=useQuery({queryKey:['lead-inbox',ownerKey,'new',0,'','All',''],queryFn:({signal})=>read<Data>(inboxUrl({status:'new'}),signal),enabled:!!actor&&!!verifiedUserId,staleTime:15000,refetchInterval:25000,refetchIntervalInBackground:false,retry:false});
 useEffect(()=>{
  if(!username)return;
  let pending:ReturnType<typeof setTimeout>|undefined;
  const refresh=()=>{if(pending===undefined)pending=setTimeout(()=>{pending=undefined;void cache.invalidateQueries({queryKey:['lead-inbox',ownerKey]});window.dispatchEvent(new Event('alislah-navigation-counts-refresh'));},150);};
  const unsubscribe=subscribeToLeadChanges(supabase,{insert:refresh,update:refresh},!isReadOnlyPreview);
  return()=>{if(pending!==undefined)clearTimeout(pending);unsubscribe();};
 },[username,ownerKey,cache]);
 useEffect(()=>{
  if(!username||!fresh.data||fresh.isError)return;
  const ids=fresh.data.rows.map(row=>row.id);
  if(!seen.current||seen.current.owner!==ownerKey){seen.current={owner:ownerKey!,ids:new Set(ids)};return;}
  const newRows=fresh.data.rows.filter(row=>!seen.current!.ids.has(row.id));
  ids.forEach(id=>seen.current!.ids.add(id));
  if(seen.current.ids.size>2000)seen.current.ids=new Set(ids);
  if(!newRows.length)return;
  toast.success(`${newRows.length} new leads in Lead Inbox.`,{id:'new-lead-inbox'});
  playChatAlert();
 },[fresh.dataUpdatedAt,fresh.data,fresh.isError,username,ownerKey]);
 return {count:fresh.isError?undefined:fresh.data?.total};
}

