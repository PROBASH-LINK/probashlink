import { centralCommunicationEnabled } from '@/lib/lead-routing/communication-mode';
import Link from 'next/link';
import InquiryNotifications from '@/components/notifications/InquiryNotifications';
import AgencyInquiryQueues from '@/components/company-admin/AgencyInquiryQueues';
import todayStyles from '@/components/company-admin/today.module.css';
import { notFound, redirect } from 'next/navigation';
import { myMarketplaceAgencies } from '@/lib/companies/marketplace-membership';
import { createServerSupabase } from '@/utils/supabase/server';
import { AccessError } from '@/lib/security/access';

export const dynamic = 'force-dynamic';
export const metadata = {title:'আমার এজেন্সি',robots:{index:false,follow:false}};

export default async function MarketplaceWorkspace() {
  if (!centralCommunicationEnabled()) notFound();
  const memberships = await myMarketplaceAgencies().catch(error => {
    if (error instanceof AccessError && error.status === 401) redirect('/login');
    throw error;
  });
  const db=await createServerSupabase();
  const teams=await Promise.all(memberships.map(async membership => {
    if (membership.role==='staff') return null;
    const {data,error}=await db.rpc('app_marketplace_agency_team',{p_agency:membership.id});
    if (error || !Array.isArray(data)) return null;
    return data as {staff:string;member_role:string;assigned_open:number}[];
  }));
  return <main className="mx-auto max-w-3xl space-y-4 p-4">
    <h1 className="text-xl font-semibold">আমার এজেন্সি</h1>
    {memberships.length===0 && <p>এই অ্যাকাউন্টের জন্য সক্রিয় এজেন্সি সদস্যপদ নেই।</p>}
    {memberships.map((m,index) => <section key={m.id} className="rounded-xl border p-4">
      <h2>{m.name}</h2>
      {m.role!=='staff' && (teams[index] ? <table>
        <caption>এজেন্সির সক্রিয় টিম</caption>
        <thead><tr><th>স্টাফ আইডি</th><th>ভূমিকা</th><th>চলমান অনুসন্ধান</th></tr></thead>
        <tbody>{teams[index].map(row => <tr key={row.staff}><td>{row.staff}</td><td>{row.member_role}</td><td>{row.assigned_open}</td></tr>)}</tbody>
      </table> : <p>টিমের তথ্য যাচাই করা যায়নি।</p>)}
      {process.env.LEAD_ROUTING_STAFF_INBOX_ENABLED==='true' && m.role==='admin' &&
        <div className={todayStyles.today}><AgencyInquiryQueues agency={m.id} language="bn"/></div>}
      {process.env.LEAD_ROUTING_STAFF_INBOX_ENABLED==='true' && m.role==='staff' &&
        <><InquiryNotifications company={m.id} scope="staff" compact/><Link href={'/management/lead-inbox/'+m.id}>আমার বরাদ্দ করা অনুসন্ধান</Link></>}
    </section>)}
  </main>;
}
