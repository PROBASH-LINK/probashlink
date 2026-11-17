import {headers} from 'next/headers';
import {notFound} from 'next/navigation';
import {isCompanyId} from '@/lib/companies/catalog';
import AccountsPreview,{type AccountsScenario} from '@/components/accounts/AccountsPreview';

export const dynamic='force-dynamic';
export const metadata={title:{absolute:'PROBASHLINK · Accounts Preview'},robots:{index:false,follow:false}};
const scenarios:AccountsScenario[]=['normal','empty','loading','error','denied'];
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const host=(await headers()).get('host')??'';
 if(process.env.NODE_ENV!=='development'||process.env.APP_ENV!=='isolated'||process.env.UPGRADE_PREVIEW!=='true'||!/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host))notFound();
 const params=await searchParams;
 const company=isCompanyId(params.company)?params.company:'mahmuda';
 const scenario=typeof params.scenario==='string'&&scenarios.includes(params.scenario as AccountsScenario)?params.scenario as AccountsScenario:'normal';
 return <AccountsPreview key={`${company}:${scenario}`} company={company} scenario={scenario}/>;
}
