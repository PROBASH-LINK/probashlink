import MasterDashboard from '@/components/master-dashboard/MasterDashboard';
import {isConfiguredGrandMaster} from '@/lib/security/grand-master';
import {notFound,redirect} from 'next/navigation';
import Link from 'next/link';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {AccessError} from '@/lib/security/access';
import {isCompanyId} from '@/lib/companies/catalog';
import CentralServicesWorkspace from '@/components/central-services/CentralServicesWorkspace';
export const dynamic='force-dynamic';
export const metadata={title:{absolute:'Services · Master Dashboard'},robots:{index:false,follow:false}};
export default async function Page({params,searchParams}:{params:Promise<{service:string}>;searchParams:Promise<{company?:string}>}){
 let actor;
 try{actor=await requireMasterOwner();}catch(error){
  if(error instanceof AccessError&&error.status===401)redirect('/login');
  if(error instanceof AccessError&&error.status===403)redirect('/management/dashboard');
  throw error;
 }
 const {service}=await params,{company='alislah'}=await searchParams;
 if(!isCompanyId(company))notFound();
 if(service==='mofa-finger')return <MasterDashboard initialView="paid-services" initialScope={company} verifiedAccount={actor.user.email} grandMasterEligible={isConfiguredGrandMaster(actor.user.id)} embeddedPage={{bn:'সেবা পরিচালনা',en:'Service management'}}><section style={{maxWidth:720,margin:'40px auto',padding:24}}><Link href="/admin">← Master Dashboard</Link><h1>MOFA &amp; Finger</h1><p>এই সার্ভিসের আলাদা কাজের তালিকা ও দায়িত্ব বণ্টনের ব্যবস্থা পরবর্তী ধাপে যোগ হবে।</p><p>The dedicated work queue and department assignment are planned for a later step.</p></section></MasterDashboard>;
 if(service!=='medical'&&service!=='takamul'&&service!=='manpower')notFound();
 return <MasterDashboard initialView="paid-services" initialScope={company} verifiedAccount={actor.user.email} grandMasterEligible={isConfiguredGrandMaster(actor.user.id)} embeddedPage={{bn:'সেবা পরিচালনা',en:'Service management'}}><CentralServicesWorkspace key={`${company}:${service}`} company={company} mode="master" companyOnly initialService={service}/></MasterDashboard>;
}
