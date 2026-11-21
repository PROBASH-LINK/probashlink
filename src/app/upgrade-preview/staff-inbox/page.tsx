import {headers} from 'next/headers';
import {notFound} from 'next/navigation';
import SampleInbox from './SampleInbox';

export const dynamic='force-dynamic';
export const metadata={title:'নমুনা স্টাফ ইনবক্স · PROBASH LINK',robots:{index:false,follow:false}};
export default async function Page({searchParams}:{searchParams:Promise<{lead?:string;agency?:string}>}) {
 const host=(await headers()).get('host')??'';
 if(process.env.NODE_ENV!=='development'||process.env.VERCEL||process.env.VERCEL_ENV||
   !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host))notFound();
 const {lead,agency}=await searchParams;
 return <SampleInbox openWebsite={lead==='website'} selectedAgency={agency}/>;
}
