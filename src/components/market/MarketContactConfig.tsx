import 'server-only';
import type { ReactNode } from 'react';
import { projectPublicContact } from './contact-settings';
import { MarketContactProvider } from './MarketContactContext';
import { centralCommunicationEnabled } from '@/lib/lead-routing/communication-mode';

export default function MarketContactConfig({ children, whatsappReady }: { children: ReactNode; whatsappReady?: boolean }) {
  const publicConfig = projectPublicContact(
    process.env.NEXT_PUBLIC_PROBASHLINK_WA_NUMBER,
    process.env.PROBASHLINK_WA_DISPLAY_NUMBER,
    process.env.PROBASHLINK_WA_ACCOUNT_LABEL,
    [process.env.PROBASHLINK_WA_ROUTING_PHONE_ID, process.env.WHATSAPP_PHONE_NUMBER_ID, process.env.WHATSAPP_BUSINESS_ACCOUNT_ID],
  );
  const ready=!centralCommunicationEnabled() ||
    (process.env.PROBASHLINK_MARKETPLACE_WHATSAPP_ENTRY==='enabled' && whatsappReady === true);
  return <MarketContactProvider value={ready ? publicConfig : null}>{children}</MarketContactProvider>;
}
