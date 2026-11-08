'use client';
import {useEffect} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {readJsonWithRetry} from '@/lib/dashboard/read-json';
import type {IsolatedCompanyId} from '@/lib/companies/catalog';
export function useThawabetLeadCenterCount(company:IsolatedCompanyId,profile:{id:string|number;username?:string;role?:string},visible=true){
 const eligible=profile.role!=='Operations'&&(company==='thawabet'||company==='mahmuda'||company==='ayman'),enabled=visible&&eligible,cache=useQueryClient();
 useEffect(()=>{
  // Keep hidden caches invalidated without enabling their network requests.
  if(!eligible)return;
  const refresh=()=>void cache.invalidateQueries({queryKey:['company-lead-center-navigation-count',company,profile.id]});
  const events=['alislah-navigation-counts-refresh',`${company}-records-updated`];
  events.forEach(event=>window.addEventListener(event,refresh));
  return()=>events.forEach(event=>window.removeEventListener(event,refresh));
 },[eligible,company,profile.id,cache]);
 const query=useQuery({queryKey:['company-lead-center-navigation-count',company,profile.id,profile.username,profile.role],enabled,
  queryFn:async({signal})=>{const data=await readJsonWithRetry(`/api/companies/${company}/navigation-counts`,signal,{timeoutMs:25000});if(data.company!==company||!Number.isSafeInteger(data.total)||data.total<0)throw Error('Count unavailable');return data.total as number;},
  staleTime:5000,refetchInterval:15000,refetchIntervalInBackground:false,retry:false});
 return enabled&&!query.isError&&query.data!==undefined?query.data:null;
}
