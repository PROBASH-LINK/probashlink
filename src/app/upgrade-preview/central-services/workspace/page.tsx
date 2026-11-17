import {notFound} from 'next/navigation';
import {isCompanyId} from '@/lib/companies/catalog';
import CentralServicesWorkspacePreview from '@/components/central-services/CentralServicesWorkspacePreview';
export const dynamic='force-dynamic';
export const metadata={title:{absolute:'Central Services · Synthetic real-form preview'},robots:{index:false,follow:false}};
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 if(process.env.NODE_ENV!=='development'||process.env.APP_ENV!=='isolated'||process.env.UPGRADE_PREVIEW!=='true')notFound();
 const params=await searchParams,company=isCompanyId(params.company)?params.company:'alislah',mode=params.mode==='office'?'office':'master';
 return <CentralServicesWorkspacePreview company={company} mode={mode}/>;
}
