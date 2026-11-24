import Link from 'next/link';
import { redirect } from 'next/navigation';
import { recipientInvitations } from '@/lib/agency-dashboard/invitations';
import { AccessError } from '@/lib/security/access';
import InvitationList from './InvitationList';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'কর্মীর আমন্ত্রণ · Probash Link', robots: { index: false, follow: false } };

export default async function InvitationsPage() {
  let context;
  try { context = await recipientInvitations(); }
  catch (error) {
    if (!(error instanceof AccessError)) throw error;
    if (error.status === 401) redirect('/login?intent=agency-invitations');
    return <main lang="bn" className="mx-auto max-w-lg space-y-4 p-6"><h1>কর্মীর আমন্ত্রণ</h1>
      <p role="status">{error.status===403?'এই অ্যাকাউন্টে আমন্ত্রণ দেখার অনুমতি নেই।':'এখন আমন্ত্রণ যাচাই করা যায়নি।'}</p>
      <Link href="/agency-invitations" className="underline">আবার যাচাই করুন</Link></main>;
  }
  return <main lang="bn" className="mx-auto max-w-xl space-y-5 p-6 sm:py-12">
    <header><h1 className="text-2xl font-semibold">কর্মীর আমন্ত্রণ</h1>
      <p className="mt-2 text-sm">সম্মতি দেওয়ার পরে এজেন্সির অনুমোদিত প্রশাসক আপনার ভূমিকা ও অনুমতি চূড়ান্ত করবেন।</p></header>
    <InvitationList key={context.userId+context.binding} invitations={context.invitations} />
    <Link href="/login" className="inline-block text-sm underline">আমার কর্মক্ষেত্রে ফিরুন</Link>
  </main>;
}
