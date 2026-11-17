import {headers} from 'next/headers';
import {notFound} from 'next/navigation';
import {isCompanyId} from '@/lib/companies/catalog';
import OperationsPreview,{type OperationsScenario} from '@/components/it-operations/OperationsPreview';
export const dynamic='force-dynamic';
export const metadata={title:{absolute:'PROBASHLINK · IT & Operations Preview'},robots:{index:false,follow:false}};
const scenarios:OperationsScenario[]=['normal','empty','loading','error','denied'];
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const host=(await headers()).get('host')??'';
 if(process.env.NODE_ENV!=='development'||process.env.APP_ENV!=='isolated'||process.env.UPGRADE_PREVIEW!=='true'||!/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host))notFound();
 const params=await searchParams;
 const company=isCompanyId(params.company)?params.company:'alislah';
 const scenario=typeof params.scenario==='string'&&scenarios.includes(params.scenario as OperationsScenario)?params.scenario as OperationsScenario:'normal';
 return <OperationsPreview key={`${company}:${scenario}`} company={company} scenario={scenario}/>;
}
