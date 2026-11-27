import {headers} from 'next/headers';
import {notFound} from 'next/navigation';
import MasterControlPreview from '@/components/master-dashboard/MasterControlPreview';
import EnterpriseDisplay from '@/components/enterprise-ui/EnterpriseDisplay';
import {isCompanyScope,isControlView,isFounderView} from '@/lib/master-dashboard/control-center';
export const dynamic='force-dynamic';
export const metadata={title:{absolute:'PROBASHLINK · Master Dashboard Preview'},robots:{index:false,follow:false}};
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
 const host=(await headers()).get('host')??'';
 if(process.env.NODE_ENV!=='development'||process.env.APP_ENV!=='isolated'||process.env.UPGRADE_PREVIEW!=='true'||! /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host))notFound();
 const params=await searchParams;
 const founder=params.workspace==='grand-master';
 const view=founder?(isFounderView(params.view)?params.view:'overview'):(isControlView(params.view)?params.view:'overview');
 return <EnterpriseDisplay><div data-natural-case style={{display:"contents"}}><MasterControlPreview grandMaster={founder} view={view} scope={isCompanyScope(params.scope)?params.scope:'all'} scenario={typeof params.scenario==='string'?params.scenario:'normal'}/></div></EnterpriseDisplay>;
}
