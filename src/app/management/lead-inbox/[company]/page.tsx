import { centralCommunicationEnabled, communicationWritesEnabled } from '@/lib/lead-routing/communication-mode';
import { staffSendEnabled } from "@/lib/lead-routing/staff-send-gate";
import { AccessError } from "@/lib/security/access";
import { myMarketplaceAgencies } from "@/lib/companies/marketplace-membership";
import { notFound,redirect } from "next/navigation";
import { companyLabels, isCompanyId } from "@/lib/companies/catalog";
import AssignedInbox from "./AssignedInbox";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "আমার WhatsApp ইনবক্স",
  robots: { index: false, follow: false },
};
export default async function Page({
  params, searchParams,
}: {
  params: Promise<{ company: string }>;
  searchParams: Promise<{scope?:string}>;
}) {
  if (process.env.LEAD_ROUTING_STAFF_INBOX_ENABLED !== "true") notFound();
  const { company } = await params;
  const central = centralCommunicationEnabled();
  const agencyView=central && (await searchParams).scope==='agency';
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
    <main className="mx-auto max-w-3xl space-y-4 p-4">
      <h1 className="text-xl font-semibold">
        {label} · {agencyView?'এজেন্সির অনুসন্ধান':central?'আমার অনুসন্ধান':'আমার WhatsApp ইনবক্স'}
      </h1>
      <AssignedInbox
        key={company}
        company={company}
        central={central}
        agencyView={agencyView}
        canReply={!central || communicationWritesEnabled()}
        canDraft={centralCommunicationEnabled() && process.env.PROBASHLINK_CENTRAL_AI_MODE==='draft'}
        canOpenMedia={process.env.LEAD_ROUTING_STAFF_MEDIA_ENABLED==='true'}
        canSend={staffSendEnabled(process.env)}
      />
    </main>
  );
}
