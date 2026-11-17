import {redirect} from 'next/navigation';
export default async function LegacyCenter({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const query=new URLSearchParams();
 for(const [key,value] of Object.entries(await searchParams)){if(Array.isArray(value))value.forEach(v=>query.append(key,v));else if(value!==undefined)query.set(key,value);}
 query.set('tab','medical');
 redirect(`/management/dashboard/work-center?${query.toString()}`);
}
