import {redirect} from 'next/navigation';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {AccessError} from '@/lib/security/access';
import AccessUnavailable from '@/components/auth/AccessUnavailable';
import MedicalPaymentsDashboard from '@/components/medical-payments/MedicalPaymentsDashboard';

export const dynamic = 'force-dynamic';
export const metadata = {title: {absolute: 'Medical Payment Verification · মেডিক্যাল পেমেন্ট যাচাই'}, robots: {index: false, follow: false}};

export default async function Page() {
  try { await requireMasterOwner(); }
  catch (error) {
    if (error instanceof AccessError && error.status === 401) redirect('/login');
    if (error instanceof AccessError && error.status === 403) redirect('/management/dashboard');
    return <AccessUnavailable/>;
  }
  return <MedicalPaymentsDashboard/>;
}
