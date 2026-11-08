import {headers} from 'next/headers';
import {notFound} from 'next/navigation';
import {isCompanyId} from '@/lib/companies/catalog';
import StaffPreview,{type StaffScenario} from '@/components/staff-dashboard/StaffPreview';
export const dynamic='force-dynamic';
export const metadata={title:{absolute:'ProbashLink · Staff Dashboard Preview'},robots:{index:false,follow:false}};
const scenarios:StaffScenario[]=['normal','empty','loading','error','denied'];
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const host=(await headers()).get('host')??'';
 if(process.env.NODE_ENV!=='development'||process.env.APP_ENV!=='isolated'||process.env.UPGRADE_PREVIEW!=='true'||!/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host))notFound();
 const params=await searchParams,company=isCompanyId(params.company)?params.company:'alislah';
 const scenario=typeof params.scenario==='string'&&scenarios.includes(params.scenario as StaffScenario)?params.scenario as StaffScenario:'normal';
 return <StaffPreview key={`${company}:${scenario}`} company={company} scenario={scenario}/>;
}
