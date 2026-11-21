import {headers} from 'next/headers';
import {notFound} from 'next/navigation';
import {isCompanyId} from '@/lib/companies/catalog';
import CompanyAdminPreview,{type PreviewScenario} from '@/components/company-admin/CompanyAdminPreview';
import StaffPreview from '@/components/staff-dashboard/StaffPreview';

export const dynamic = 'force-dynamic';
export const metadata = {title:'PROBASH LINK · Branding Preview',robots:{index:false,follow:false}};
const scenarios:readonly PreviewScenario[] = ['normal','empty','loading','error','denied'];

export default async function Page({params,searchParams}:{
  params:Promise<{role:string}>;
  searchParams:Promise<{company?:string;scenario?:string;layout?:string}>;
}) {
  const host = (await headers()).get('host') ?? '';
  if (process.env.NODE_ENV !== 'development' || process.env.VERCEL || process.env.VERCEL_ENV ||
      !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)) notFound();

  const {role} = await params;
  if (role!=='agency' && role!=='staff') notFound();
  const query = await searchParams;
  const company = isCompanyId(query.company) ? query.company : 'alislah';
  const scenario = scenarios.find(item=>item===query.scenario) ?? 'normal';
  const previewPath = '/upgrade-preview/branding/' + role;
  if (role==='staff') return <StaffPreview key={company+':'+scenario} {...{company,scenario,previewPath}}/>;
  return <CompanyAdminPreview key={company+':'+scenario} {...{company,scenario,previewPath}}
    layout={query.layout==='cases'?'cases':'queues'}/>;
}
