'use client';
import {useEffect} from 'react';
import {useQueryClient,useQuery} from '@tanstack/react-query';
import {useCountry} from '@/context/CountryContext';
import {readJsonWithRetry} from '@/lib/dashboard/read-json';
export function useBusinessNavigationCounts(company:import('@/lib/companies/catalog').CompanyId,profile:{id:string|number;role?:string},visible=true){
 const enabled=visible&&profile.role!=='Operations';
 const cache=useQueryClient();
 // Hidden badges keep invalidation only: disabled queries refetch when shown again.
 useEffect(()=>{if(company!=='srp'&&company!=='mahmuda'&&company!=='ayman')return;const event=`${company}-records-updated`;const refresh=()=>void cache.invalidateQueries({queryKey:['business-navigation-counts',company,profile.id]});window.addEventListener(event,refresh);return()=>window.removeEventListener(event,refresh);},[company,profile.id,cache]);
 const {selectedCountry}=useCountry();
 const month=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit'}).format(new Date());
 const query=useQuery({enabled,queryKey:['business-navigation-counts',company,profile.id,profile.role,selectedCountry,month],
  queryFn:async({signal})=>{const data=await readJsonWithRetry(`/api/navigation/counts?${new URLSearchParams({company,country:selectedCountry||'Saudi Arabia'})}`,signal,{timeoutMs:25000});if(data.company!==company||['passportsThisMonth','receiptsPending'].some(key=>data[key]!==null&&(!Number.isSafeInteger(data[key])||data[key]<0)))throw Error('Counts unavailable');return data as {passportsThisMonth:number|null;receiptsPending:number|null};},
  staleTime:60000,refetchInterval:company!=='alislah'?300000:120000,refetchIntervalInBackground:false,refetchOnWindowFocus:false,retry:false});
 return !enabled||query.isError||!query.data?{passportsThisMonth:null,receiptsPending:null}:query.data;
}
