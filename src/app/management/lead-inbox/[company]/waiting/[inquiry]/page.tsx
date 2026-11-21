import { notFound } from 'next/navigation';
import InquiryNotifications from '@/components/notifications/InquiryNotifications';
import { centralCommunicationEnabled } from '@/lib/lead-routing/communication-mode';

export const dynamic = 'force-dynamic';
export const metadata = { title:'অপেক্ষমাণ অনুসন্ধান',robots:{index:false,follow:false} };

export default async function Page({params}:{params:Promise<{company:string;inquiry:string}>}) {
  const {company,inquiry}=await params;
  if (!centralCommunicationEnabled() || process.env.LEAD_ROUTING_STAFF_INBOX_ENABLED !== 'true' ||
      !/^[a-z0-9][a-z0-9_-]{0,79}$/.test(company) || !/^[1-9]\d{0,17}$/.test(inquiry)) notFound();
  return <main lang="bn" className="mx-auto max-w-3xl p-4">
    <InquiryNotifications company={company} scope="agency" waitingId={inquiry}/>
  </main>;
}
