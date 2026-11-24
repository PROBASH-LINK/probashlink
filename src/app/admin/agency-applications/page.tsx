import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { requireAgencyApplicationReviewer } from '@/lib/marketplace/agency-application-reviewer';
import { isLocalIntakeEnvironment } from '@/lib/marketplace/local-partner-intake.mjs';
import { AccessError } from '@/lib/security/access';
import AgencyApplicationReview from './AgencyApplicationReview';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'এজেন্সির আবেদন', robots: { index: false, follow: false } };

export default async function Page() {
  if (!isLocalIntakeEnvironment(process.env)) notFound();
  try {
    await requireAgencyApplicationReviewer();
  } catch (error) {
    if (error instanceof AccessError && error.status === 401) redirect('/login');
    if (error instanceof AccessError && error.status === 403) notFound();
    throw error;
  }

  return <main className="mx-auto max-w-5xl space-y-5 px-4 py-8">
    <Link className="underline" href="/admin?view=companies&scope=all">এজেন্সি ড্যাশবোর্ড</Link>
    <h1 className="text-2xl font-semibold">এজেন্সির স্থানীয় আবেদন</h1>
    <p>অনুমোদিত আবেদন এজেন্সি নিবন্ধনের জন্য প্রস্তুত। নিবন্ধন, প্রকাশ ও নতুন লিড গ্রহণ আলাদা ধাপ।</p>
    <AgencyApplicationReview />
  </main>;
}
