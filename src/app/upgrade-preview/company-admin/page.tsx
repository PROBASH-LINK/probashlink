import {headers} from 'next/headers';
import {notFound} from 'next/navigation';
import {isCompanyId} from '@/lib/companies/catalog';
import CompanyAdminPreview,{type PreviewLayout,type PreviewScenario} from '@/components/company-admin/CompanyAdminPreview';

export const dynamic='force-dynamic';
export const metadata={title:{absolute:'PROBASHLINK · Company Admin Preview'},robots:{index:false,follow:false}};
const scenarios:PreviewScenario[]=['normal','empty','loading','error','denied'];

export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const host=(await headers()).get('host')??'';
  if(process.env.NODE_ENV!=='development'||process.env.APP_ENV!=='isolated'||process.env.UPGRADE_PREVIEW!=='true'||!/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host))notFound();
  const params=await searchParams;
  const company=isCompanyId(params.company)?params.company:'alislah';
  const scenario=typeof params.scenario==='string'&&scenarios.includes(params.scenario as PreviewScenario)?params.scenario as PreviewScenario:'normal';
  const layout:PreviewLayout=params.layout==='cases'?'cases':'queues';
  return <CompanyAdminPreview key={`${company}:${scenario}:${layout}`} company={company} scenario={scenario} layout={layout}/>;
}
