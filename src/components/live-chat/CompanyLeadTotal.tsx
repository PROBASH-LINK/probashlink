'use client';
import {useEffect} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import type {LeadInboxWorkspace} from './LeadInbox';

type Source=Pick<LeadInboxWorkspace,'key'|'read'>;
export async function readAccessibleLeadTotal(source:Source,signal?:AbortSignal):Promise<number>{
 const data=await source.read<{total:number}>('/api/lead-center?view=inbox&status=all&country=All&page=0',signal);
 if(!Number.isSafeInteger(data.total)||data.total<0)throw Error('LEAD_COUNT_UNAVAILABLE');
 return data.total;
}
export function LeadTotalDisplay({state,count,onRetry}:{state:'loading'|'error'|'ready';count?:number;onRetry:()=>void}){
 return <div className="mx-4 mb-3 flex min-h-11 items-center justify-between gap-3 rounded-xl border border-current/10 px-3 py-2 text-sm" title="All lead records visible to your account" aria-label="All accessible leads">
  <span>All leads</span>{state==='error'?<span role="status">Unavailable <button type="button" className="ml-2 underline" onClick={onRetry} aria-label="Retry all leads count">Retry</button></span>:<strong role="status">{state==='ready'?count!.toLocaleString():'…'}</strong>}
 </div>;
}
export function CompanyLeadTotal({source,actorKey}:{source:Source;actorKey:string|null}){
 const cache=useQueryClient();
 const query=useQuery({queryKey:['accessible-lead-total',source.key,actorKey],enabled:Boolean(actorKey),
  queryFn:({signal})=>readAccessibleLeadTotal(source,signal),staleTime:5000,refetchInterval:15000,refetchIntervalInBackground:false,retry:false});
 useEffect(()=>{
  if(!actorKey)return;
  const refresh=()=>void cache.invalidateQueries({queryKey:['accessible-lead-total',source.key,actorKey]});
  const events=['alislah-navigation-counts-refresh',`${source.key}-records-updated`];
  events.forEach(event=>window.addEventListener(event,refresh));
  return()=>events.forEach(event=>window.removeEventListener(event,refresh));
 },[actorKey,source.key,cache]);
 return <LeadTotalDisplay state={!actorKey?'loading':query.isError?'error':query.data===undefined?'loading':'ready'} count={query.data} onRetry={()=>void query.refetch()}/>;
}
