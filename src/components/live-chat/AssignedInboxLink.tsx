import {centralCommunicationEnabled} from '@/lib/lead-routing/communication-mode';
import { createServerSupabase } from '@/utils/supabase/server';
import Link from "next/link";
import type { CompanyId } from "@/lib/companies/catalog";

export default async function AssignedInboxLink({ company, supervisor=false }: { company: CompanyId; supervisor?:boolean }) {
  if (process.env.LEAD_ROUTING_STAFF_INBOX_ENABLED !== "true") return null;
  if(supervisor && !centralCommunicationEnabled())return null;
  if(company==='alislah' && centralCommunicationEnabled()){
    const db=await createServerSupabase();
    const {data}=await db.rpc('app_marketplace_can_supervise',{p_agency:company});
    supervisor=data===true;
  }
  return (
    <Link
      className="inline-flex items-center px-3 py-2 text-sm font-medium underline"
      href={"/management/lead-inbox/" + company + (supervisor?"?scope=agency":"")}
    >
      {supervisor?'এজেন্সির অনুসন্ধান':centralCommunicationEnabled()?'আমার বরাদ্দ করা অনুসন্ধান':'আমার বরাদ্দ WhatsApp লিড'}
    </Link>
  );
}
