import type {Metadata} from 'next';
import PoliceDocumentsLink from '@/components/police-clearance/PoliceDocumentsLink';

export const metadata: Metadata = {
  title: 'Police Clearance Documents | AL ISLAH',
  robots: {index: false, follow: false},
  referrer: 'no-referrer',
};

export default function PoliceClearanceDocumentsPage() {
  return <PoliceDocumentsLink/>;
}
