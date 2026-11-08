import {notFound, redirect} from 'next/navigation';
import {isCompanyId} from '@/lib/companies/catalog';
import {AccessError} from '@/lib/security/access';
import {getMedicalPayment, requireMedicalPaymentActor} from '@/lib/medical-payments/server';
import AccessUnavailable from '@/components/auth/AccessUnavailable';
import MedicalPaymentPage from '@/components/medical-payments/MedicalPaymentPage';

export const dynamic = 'force-dynamic';
export const metadata = {title: {absolute: 'Medical Payment · Passport List'}, robots: {index: false, follow: false}};

export default async function Page({params}: {params: Promise<{company: string; passportId: string}>}) {
  const {company, passportId} = await params;
  if (!isCompanyId(company) || !/^[1-9][0-9]*$/.test(passportId) || !Number.isSafeInteger(Number(passportId))) notFound();
  let payment, appearanceRole: string | undefined;
  try {
    const actor = await requireMedicalPaymentActor(company, new Request('https://probashlink.com/api/medical-payments'));
    appearanceRole = actor.appearanceRole;
    payment = await getMedicalPayment(actor, {passportId: Number(passportId)});
  } catch (error) {
    if (error instanceof AccessError && error.status === 401) redirect('/login');
    if (error instanceof AccessError && error.code === 'ACCOUNT_SETUP_REQUIRED') redirect('/reset-password');
    return <AccessUnavailable/>;
  }
  // This route only resumes an existing, authorized enrollment; viewing an old record cannot bill it.
  if (!payment) notFound();
  return <MedicalPaymentPage key={`${company}:${passportId}`} company={company} passportId={Number(passportId)} appearanceRole={appearanceRole}/>;
}
