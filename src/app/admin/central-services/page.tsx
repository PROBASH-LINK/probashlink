import {notFound,redirect} from 'next/navigation';
import {isCompanyId} from '@/lib/companies/catalog';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {AccessError} from '@/lib/security/access';
import AccessUnavailable from '@/components/auth/AccessUnavailable';
import CentralServicesWorkspace from '@/components/central-services/CentralServicesWorkspace';
export const dynamic='force-dynamic';
export const metadata={title:{absolute:'কেন্দ্রীয় সার্ভিস নিয়ন্ত্রণ · Master Dashboard'},robots:{index:false,follow:false}};
export default async function Page({searchParams}:{searchParams:Promise<{company?:string}>}){
 const query=await searchParams,company=query.company??'alislah';if(!isCompanyId(company))notFound();
 try{await requireMasterOwner();}catch(error){
  if(error instanceof AccessError&&error.status===401)redirect('/login');
  if(error instanceof AccessError&&error.status===403)redirect('/management/dashboard');
  return <AccessUnavailable/>;
 }
 return <CentralServicesWorkspace key={company} company={company} mode="master"/>;
}
