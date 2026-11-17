'use client';
import {useEffect,useRef} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {useCountry} from '@/context/CountryContext';
import {playChatAlert,unlockChatAudio} from '@/lib/live-chat/notification-sound';
import type {NavigationCounts} from './ManagementNavigation';
const empty:NavigationCounts={unread:null,overdue:null,newLeads:null,groupUnread:null,total:null};
export function useNavigationCounts(profile:{id?:string|number;username?:string}|null){
 const {selectedCountry}=useCountry(),cache=useQueryClient(),previous=useRef<{key:string;unread:number;newLeads:number;groupUnread:number}|null>(null);
 const key=profile?.username||String(profile?.id||'');
 const query=useQuery({queryKey:['lead-center-counts',key,selectedCountry],enabled:!!key,queryFn:async({signal})=>{
  const response=await fetch(`/api/lead-center/counts?${new URLSearchParams({country:selectedCountry||'All'})}`,{cache:'no-store',signal});
  if(!response.ok)throw Error('Counts unavailable');
  const data=await response.json();
  for(const field of ['unread','overdue','newLeads','groupUnread','total'])if(!Number.isSafeInteger(data[field])||data[field]<0)throw Error('Counts unavailable');
  return data as Required<{[K in keyof NavigationCounts]:number}>;
 },staleTime:5000,refetchInterval:15000,refetchIntervalInBackground:false,retry:false});
 useEffect(()=>{
  let pending:ReturnType<typeof setTimeout>|undefined;
  const refresh=()=>{if(pending===undefined)pending=setTimeout(()=>{pending=undefined;void cache.invalidateQueries({queryKey:['lead-center-counts']});},150);};
  window.addEventListener('alislah-navigation-counts-refresh',refresh);
  window.addEventListener('pointerdown',unlockChatAudio);window.addEventListener('keydown',unlockChatAudio);
  return()=>{if(pending!==undefined)clearTimeout(pending);window.removeEventListener('alislah-navigation-counts-refresh',refresh);window.removeEventListener('pointerdown',unlockChatAudio);window.removeEventListener('keydown',unlockChatAudio);};
 },[cache]);
 useEffect(()=>{
  if(!query.data||query.isError)return;const old=previous.current,next=query.data;
  if(old?.key===key&&(next.unread>old.unread||next.newLeads>old.newLeads||next.groupUnread>old.groupUnread))playChatAlert();
  previous.current={key,unread:next.unread,newLeads:next.newLeads,groupUnread:next.groupUnread};
 },[query.data,query.isError,key]);
 return query.isError||!query.data?empty:query.data;
}
