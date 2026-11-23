import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { AccessError } from '@/lib/security/access';
import { currentAccess, dashboardContract, selectAuthority } from '@/lib/access-control/server';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'আমার অনুমতি', robots: { index: false, follow: false } };

const pagePath = '/management/agencies/access-control';
async function loadDashboard(role: string | undefined, agency: string | undefined) {
  try {
    const { choices } = await currentAccess();
    const choose = choices.length > 1 && role === undefined && agency === undefined;
    const selected = choose ? null : dashboardContract(selectAuthority(choices, role ?? null, agency ?? null));
    return { choices, selected };
  } catch (error) {
    if (error instanceof AccessError) {
      if (error.status === 401) redirect('/login');
      if (error.status === 403 || error.status === 409) notFound();
    }
    throw error;
  }
}

export default async function AccessControlPage({ searchParams }: {
  searchParams: Promise<{ role?: string | string[]; agency?: string | string[] }>;
}) {
  const { role, agency } = await searchParams;
  if (Array.isArray(role) || Array.isArray(agency)) notFound();
  const { selected, choices } = await loadDashboard(role, agency);
  if (!selected) {
    return <main className="mx-auto max-w-2xl p-6"><h1 className="text-2xl font-semibold">ভূমিকা ও এজেন্সি বেছে নিন</h1>
      <ul className="mt-4 space-y-2">{choices.map(choice => {
        const query = new URLSearchParams({ role: choice.role });
        if (choice.agencyId) query.set('agency', choice.agencyId);
        return <li key={query.toString()}><Link className="underline" href={`${pagePath}?${query}`}>{choice.role}{choice.agencyId && ` · ${choice.agencyId}`}</Link></li>;
      })}</ul></main>;
  }
  return <main className="mx-auto max-w-2xl p-6"><h1 className="text-2xl font-semibold">আমার অনুমতি</h1>
    {selected.role==='central_admin' && <Link href={selected.agencyId ? '/central?'+new URLSearchParams({agency:selected.agencyId}) : '/central'} className="underline">Central Admin ড্যাশবোর্ড খুলুন</Link>}
    {selected.role==='agency_admin' && selected.agencyId && <Link href={'/agency-admin?'+new URLSearchParams({agency:selected.agencyId})} className="underline">Agency Admin ড্যাশবোর্ড খুলুন</Link>}
    {selected.dashboard==='marketing' && selected.agencyId && selected.permissions.includes('marketing.dashboard.view') && <Link href={'/marketing-dashboard?'+new URLSearchParams({agency:selected.agencyId})} className="underline">মার্কেটিং ড্যাশবোর্ড খুলুন</Link>}
    {selected.dashboard==='staff' && selected.agencyId && <Link href={'/staff-dashboard?'+new URLSearchParams({role:selected.role,agency:selected.agencyId})} className="underline">স্টাফ ড্যাশবোর্ড খুলুন</Link>}
    <dl className="my-4 grid grid-cols-2 gap-2"><dt>ড্যাশবোর্ড</dt><dd>{selected.dashboard}</dd>
      <dt>ভূমিকা</dt><dd>{selected.role}</dd>{selected.agencyId && <><dt>এজেন্সি</dt><dd>{selected.agencyId}</dd></>}</dl>
    {selected.permissions.length ? <ul className="list-inside list-disc">{selected.permissions.map(key => <li key={key}>{key}</li>)}</ul>
      : <p>এই ভূমিকায় এখন কোনো কাজের অনুমতি দেওয়া নেই।</p>}
    {choices.length > 1 && <Link className="mt-4 inline-block underline" href={pagePath}>অন্য ভূমিকা বা এজেন্সি বেছে নিন</Link>}
  </main>;
}
