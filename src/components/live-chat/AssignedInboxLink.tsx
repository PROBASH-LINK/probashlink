import Link from "next/link";
import type { CompanyId } from "@/lib/companies/catalog";

export default function AssignedInboxLink({ company }: { company: CompanyId }) {
  if (process.env.LEAD_ROUTING_STAFF_INBOX_ENABLED !== "true") return null;
  return (
    <Link
      className="inline-flex items-center px-3 py-2 text-sm font-medium underline"
      href={"/management/lead-inbox/" + company}
    >
      আমার বরাদ্দ WhatsApp লিড
    </Link>
  );
}
