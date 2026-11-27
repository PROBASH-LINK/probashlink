import MasterDashboard from '@/components/master-dashboard/MasterDashboard';
import {isConfiguredGrandMaster} from '@/lib/security/grand-master';
import {notFound,redirect} from 'next/navigation';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {AccessError} from '@/lib/security/access';
import AccessUnavailable from '@/components/auth/AccessUnavailable';
import TakamolPaymentsDashboard from '@/components/takamol/TakamolPaymentsDashboard';

export const dynamic='force-dynamic';
export const metadata={title:{absolute:'Takamol Payment Verification · তাকামুল পেমেন্ট যাচাই'},robots:{index:false,follow:false}};

export default async function Page(){
 let actor;
 try{actor=await requireMasterOwner();}
 catch(error){
  if(error instanceof AccessError&&error.status===401)redirect('/login');
  if(error instanceof AccessError&&error.status===403)redirect('/management/dashboard');
  return <AccessUnavailable/>;
 }
 if(process.env.NEXT_PUBLIC_TAKAMOL_WORKFLOW_ENABLED!=='true')notFound();
 return <MasterDashboard initialView="finance" initialScope="alislah" verifiedAccount={actor.user.email} grandMasterEligible={isConfiguredGrandMaster(actor.user.id)} embeddedPage={{bn:'তাকামুল পেমেন্ট',en:'Takamol payments'}}><TakamolPaymentsDashboard/></MasterDashboard>;
}
