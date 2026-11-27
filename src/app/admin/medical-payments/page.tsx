import MasterDashboard from '@/components/master-dashboard/MasterDashboard';
import {isConfiguredGrandMaster} from '@/lib/security/grand-master';
import {redirect} from 'next/navigation';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {AccessError} from '@/lib/security/access';
import AccessUnavailable from '@/components/auth/AccessUnavailable';
import MedicalPaymentsDashboard from '@/components/medical-payments/MedicalPaymentsDashboard';

export const dynamic = 'force-dynamic';
export const metadata = {title: {absolute: 'Medical Payment Verification · মেডিক্যাল পেমেন্ট যাচাই'}, robots: {index: false, follow: false}};

export default async function Page() {
  let actor;
 try{actor=await requireMasterOwner(); }
  catch (error) {
    if (error instanceof AccessError && error.status === 401) redirect('/login');
    if (error instanceof AccessError && error.status === 403) redirect('/management/dashboard');
    return <AccessUnavailable/>;
  }
  return <MasterDashboard initialView="finance" initialScope="alislah" verifiedAccount={actor.user.email} grandMasterEligible={isConfiguredGrandMaster(actor.user.id)} embeddedPage={{bn:'মেডিকেল পেমেন্ট',en:'Medical payments'}}><MedicalPaymentsDashboard/></MasterDashboard>;
}
