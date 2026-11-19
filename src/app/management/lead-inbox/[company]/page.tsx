import { staffSendEnabled } from "@/lib/lead-routing/staff-send-gate";
import { notFound } from "next/navigation";
import { companyLabels, isCompanyId } from "@/lib/companies/catalog";
import AssignedInbox from "./AssignedInbox";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "আমার WhatsApp ইনবক্স",
  robots: { index: false, follow: false },
};
export default async function Page({
  params,
}: {
  params: Promise<{ company: string }>;
}) {
  if (process.env.LEAD_ROUTING_STAFF_INBOX_ENABLED !== "true") notFound();
  const { company } = await params;
  if (!isCompanyId(company)) notFound();
  return (
    <main className="mx-auto max-w-3xl space-y-4 p-4">
      <h1 className="text-xl font-semibold">
        {companyLabels[company]} · আমার WhatsApp ইনবক্স
      </h1>
      <AssignedInbox
        key={company}
        company={company}
        canSend={staffSendEnabled(process.env)}
      />
    </main>
  );
}
