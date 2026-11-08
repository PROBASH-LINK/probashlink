import {headers} from 'next/headers';
import {notFound} from 'next/navigation';
import MasterControlPreview from '@/components/master-dashboard/MasterControlPreview';
import {isCompanyScope,isControlView} from '@/lib/master-dashboard/control-center';
export const dynamic='force-dynamic';
export const metadata={title:{absolute:'ProbashLink · Master Dashboard Preview'},robots:{index:false,follow:false}};
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
 const host=(await headers()).get('host')??'';
 if(process.env.NODE_ENV!=='development'||process.env.APP_ENV!=='isolated'||process.env.UPGRADE_PREVIEW!=='true'||! /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host))notFound();
 const params=await searchParams;
 return <MasterControlPreview view={isControlView(params.view)?params.view:'overview'} scope={isCompanyScope(params.scope)?params.scope:'all'} scenario={typeof params.scenario==='string'?params.scenario:'normal'}/>;
}
