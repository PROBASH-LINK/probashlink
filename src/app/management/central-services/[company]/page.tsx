import {notFound,redirect} from 'next/navigation';
import {isCompanyId} from '@/lib/companies/catalog';
import {AccessError} from '@/lib/security/access';
import {centralServiceSession} from '@/lib/central-services/server';
import AccessUnavailable from '@/components/auth/AccessUnavailable';
import CentralServicesWorkspace from '@/components/central-services/CentralServicesWorkspace';
export const dynamic='force-dynamic';
export const metadata={title:{absolute:'সার্ভিস ও ফি · কোম্পানি workspace'},robots:{index:false,follow:false}};
export default async function Page({params}:{params:Promise<{company:string}>}){
 const {company}=await params;if(!isCompanyId(company))notFound();
 try{await centralServiceSession(company);}catch(error){
  if(error instanceof AccessError&&error.status===401)redirect('/login');
  if(error instanceof AccessError&&error.code==='ACCOUNT_SETUP_REQUIRED')redirect('/reset-password');
  return <AccessUnavailable/>;
 }
 return <CentralServicesWorkspace key={company} company={company} mode="office"/>;
}
