import MasterDashboard from '@/components/master-dashboard/MasterDashboard';
import {isConfiguredGrandMaster} from '@/lib/security/grand-master';
import {notFound,redirect} from 'next/navigation';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {AccessError} from '@/lib/security/access';
import AccessUnavailable from '@/components/auth/AccessUnavailable';
import PassportAccountsDashboard from '@/components/passport-accounts/PassportAccountsDashboard';
export const dynamic='force-dynamic';
export const metadata={title:{absolute:'Passport Payment Verification · পাসপোর্ট পেমেন্ট যাচাই'},robots:{index:false,follow:false}};
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const company=(await searchParams).company;if(company&&company!=='alislah')notFound();
 let actor;
 try{actor=await requireMasterOwner();}catch(error){if(error instanceof AccessError&&error.status===401)redirect('/login');if(error instanceof AccessError&&error.status===403)redirect('/management/dashboard');return <AccessUnavailable/>;}
 return <MasterDashboard initialView="finance" initialScope="alislah" verifiedAccount={actor.user.email} grandMasterEligible={isConfiguredGrandMaster(actor.user.id)} embeddedPage={{bn:'পাসপোর্ট পেমেন্ট',en:'Passport payments'}}><PassportAccountsDashboard/></MasterDashboard>;
}
