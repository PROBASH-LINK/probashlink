import {headers} from 'next/headers';
import {notFound} from 'next/navigation';
import AlAccountsFlowPreview from '@/components/finance-center/AlAccountsFlowPreview';
export const dynamic='force-dynamic';
export const metadata={title:{absolute:'AL ISLAH · Accounts & Day Close Preview'},robots:{index:false,follow:false}};
export default async function Page(){const host=(await headers()).get('host')??'';if(process.env.NODE_ENV!=='development'||process.env.APP_ENV!=='isolated'||process.env.UPGRADE_PREVIEW!=='true'||!/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host))notFound();return <AlAccountsFlowPreview/>;}
