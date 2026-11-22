import AgencyJoin from '@/components/market/AgencyJoin';
import { isLocalIntakeEnvironment } from '@/lib/marketplace/local-partner-intake.mjs';

export const metadata = {
  title: 'এজেন্সি হিসেবে যুক্ত হোন',
  alternates: { canonical: '/agency-join' },
};

export default function Page() {
  return <AgencyJoin trackingEnabled={isLocalIntakeEnvironment(process.env)} />;
}
