import {headers} from 'next/headers';
import {notFound} from 'next/navigation';
import {isCompanyId} from '@/lib/companies/catalog';
import {isCompanyScope,isControlView} from '@/lib/master-dashboard/control-center';
import SampleAllAgencies from './SampleAllAgencies';

export const dynamic = 'force-dynamic';
export const metadata = {title:'All agencies · স্থানীয় নমুনা',robots:{index:false,follow:false}};

type Query = {dashboard?:string;view?:string;scope?:string;scenario?:string;agency?:string|string[]; period?:string|string[]; channel?:string|string[]};

export default async function Page({searchParams}:{searchParams:Promise<Query>}) {
  const host = (await headers()).get('host') ?? '';
  if (process.env.NODE_ENV !== 'development' || process.env.VERCEL || process.env.VERCEL_ENV ||
      !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)) notFound();

  const {agency,period,channel,dashboard,view,scope,scenario} = await searchParams;
  const asOf = new Date().toISOString();
  return <SampleAllAgencies key={asOf} asOf={asOf} agency={isCompanyId(agency) ? agency : 'all'}
    dashboard={dashboard==='1'?{
      view:isControlView(view)?view:'companies',scope:isCompanyScope(scope)?scope:'all',scenario:scenario??'normal',
    }:undefined}
    period={period === 'week' || period === 'all' ? period : 'today'}
    channel={channel === 'whatsapp' || channel === 'messenger' || channel === 'website' ? channel : ''}/>;
}
