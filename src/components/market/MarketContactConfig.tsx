import 'server-only';
import type { ReactNode } from 'react';
import { projectPublicContact } from './contact-settings';
import { MarketContactProvider } from './MarketContactContext';
import { centralCommunicationEnabled } from '@/lib/lead-routing/communication-mode';

export default function MarketContactConfig({ children, whatsappReady }: { children: ReactNode; whatsappReady?: boolean }) {
  const central = centralCommunicationEnabled();
  const configuredNumber = process.env.NEXT_PUBLIC_PROBASHLINK_WA_NUMBER?.trim();
  const number = central ? (configuredNumber || '8801321586501').replace(/[ ()-]/g,'') : configuredNumber;
  const publicConfig = projectPublicContact(
    number,
    central ? '+880 1321-586501' : process.env.PROBASHLINK_WA_DISPLAY_NUMBER,
    central ? 'AL ISLAH INTERNATIONAL · RL-1628' : process.env.PROBASHLINK_WA_ACCOUNT_LABEL,
    [process.env.PROBASHLINK_WA_ROUTING_PHONE_ID, process.env.WHATSAPP_PHONE_NUMBER_ID, process.env.WHATSAPP_BUSINESS_ACCOUNT_ID],
  );
  const routingId=process.env.PROBASHLINK_WA_ROUTING_PHONE_ID?.trim();
  const ready=!central || (publicConfig?.number==='8801321586501' && (!routingId || routingId==='1316430438228100') &&
    process.env.PROBASHLINK_MARKETPLACE_WHATSAPP_ENTRY==='enabled' && whatsappReady === true);
  return <MarketContactProvider value={ready ? publicConfig : null}>{children}</MarketContactProvider>;
}
