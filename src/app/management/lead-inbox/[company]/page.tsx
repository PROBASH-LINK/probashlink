import BrandLogo from '@/components/branding/BrandLogo';
import { centralCommunicationEnabled, communicationWritesEnabled } from '@/lib/lead-routing/communication-mode';
import { staffSendEnabled } from "@/lib/lead-routing/staff-send-gate";
import { AccessError } from "@/lib/security/access";
import { myMarketplaceAgencies } from "@/lib/companies/marketplace-membership";
import { notFound,redirect } from "next/navigation";
import { companyLabels, isCompanyId } from "@/lib/companies/catalog";
import InquiryNotifications from '@/components/notifications/InquiryNotifications';
import AssignedInbox from "./AssignedInbox";
import AssignedInquiryFrame from '@/components/staff-dashboard/AssignedInquiryFrame';

export const dynamic = "force-dynamic";
export const metadata = {
  title: "অনুসন্ধান ইনবক্স",
  robots: { index: false, follow: false },
};
export default async function Page({
  params, searchParams,
}: {
  params: Promise<{ company: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (process.env.LEAD_ROUTING_STAFF_INBOX_ENABLED !== "true") notFound();
  const { company } = await params;
  const central = centralCommunicationEnabled();
  const incoming = await searchParams;
  const agencyView = central && incoming.scope === 'agency';
  const query = new URLSearchParams();
  if (agencyView) query.set('scope', 'agency');
  for (const key of ['id', 'before', ...(central ? ['view', 'status'] : []), ...(agencyView ? ['staff'] : [])]) {
    const value = incoming[key];
    if (value === undefined || value === '') continue;
    if (typeof value !== 'string' || value.length > 200) notFound();
    query.set(key, value);
  }
  let label:string;
  if (central && !isCompanyId(company)) {
    const agencies = await myMarketplaceAgencies().catch(error => {
      if (error instanceof AccessError && error.status===401) redirect('/login');
      throw error;
    });
    const active=agencies.find(item => item.id===company);
    if (!active) notFound();
    label=active.name;
  } else {
    if (!isCompanyId(company)) notFound();
    label=companyLabels[company];
  }
  return (
    <AssignedInquiryFrame company={company} agencyView={agencyView}><section lang="bn" aria-label="Assigned inquiry inbox" className="mx-auto max-w-3xl space-y-4 p-4">
      <BrandLogo role="staff" surface="header"/>
      <h1 className="text-xl font-semibold">
        {label} · {agencyView?'এজেন্সির অনুসন্ধান ড্যাশবোর্ড':central?'আমার অনুসন্ধান ইনবক্স':'আমার WhatsApp ইনবক্স'}
      </h1>
      {central && !query.has('id') && <InquiryNotifications company={company} scope={agencyView ? 'agency' : 'staff'}/>}
      <AssignedInbox
        key={company + ':' + query.toString()}
        pageQuery={query.toString()}
        company={company}
        central={central}
        agencyView={agencyView}
        canReply={!central || communicationWritesEnabled()}
        canDraft={centralCommunicationEnabled() && process.env.PROBASHLINK_CENTRAL_AI_MODE==='draft'}
        canOpenMedia={process.env.LEAD_ROUTING_STAFF_MEDIA_ENABLED==='true'}
        canSend={staffSendEnabled(process.env)}
      />
    </section></AssignedInquiryFrame>
  );
}
