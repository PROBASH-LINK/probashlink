import {centralCommunicationEnabled} from '@/lib/lead-routing/communication-mode';
import { createServerSupabase } from '@/utils/supabase/server';
import Link from "next/link";
import type { CompanyId } from "@/lib/companies/catalog";

export default async function AssignedInboxLink({ company, supervisor }: { company: CompanyId; supervisor?:boolean }) {
  if (process.env.LEAD_ROUTING_STAFF_INBOX_ENABLED !== "true") return null;
  const central = centralCommunicationEnabled();
  if (supervisor && !central) return null;
  let agencyView = false;
  if (central && supervisor !== false) {
    try {
      const db = await createServerSupabase();
      const {data, error} = await db.rpc('app_marketplace_can_supervise', {p_agency:company});
      if (error || typeof data !== 'boolean' || (supervisor && !data)) return null;
      agencyView = data;
    } catch {
      return null;
    }
  }
  return (
    <Link
      className="inline-flex items-center px-3 py-2 text-sm font-medium underline"
      prefetch={false}
      href={"/management/lead-inbox/" + company + (agencyView?"?scope=agency":"")}
    >
      {agencyView?'এজেন্সির অনুসন্ধান ইনবক্স খুলুন':central?'আমার বরাদ্দ অনুসন্ধানের ইনবক্স খুলুন':'আমার বরাদ্দ WhatsApp লিড'}
    </Link>
  );
}
