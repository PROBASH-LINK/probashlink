import type {Metadata} from 'next';
import PolicePaymentLink from '@/components/police-clearance/PolicePaymentLink';

export const metadata: Metadata = {
  title: 'Police Clearance Payment | AL ISLAH',
  robots: {index: false, follow: false},
  referrer: 'no-referrer',
};

export default function PoliceClearancePaymentPage() {
  return <PolicePaymentLink/>;
}
