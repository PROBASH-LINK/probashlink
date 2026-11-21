import {headers} from 'next/headers';
import {notFound} from 'next/navigation';
import SampleWebsiteInquiry from './SampleWebsiteInquiry';

export const dynamic='force-dynamic';
export const metadata={title:'নমুনা ওয়েবসাইট অনুসন্ধান · PROBASH LINK',robots:{index:false,follow:false}};
export default async function Page(){
 const host=(await headers()).get('host')??'';
 if(process.env.NODE_ENV!=='development'||process.env.VERCEL||process.env.VERCEL_ENV||
   !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host))notFound();
 return <SampleWebsiteInquiry/>;
}
