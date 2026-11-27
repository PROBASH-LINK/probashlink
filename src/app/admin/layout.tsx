import type {ReactNode} from 'react';
import MedicalBrowserBridge from '@/components/master-dashboard/MedicalBrowserBridge';
import EnterpriseDisplay from '@/components/enterprise-ui/EnterpriseDisplay';

/** Existing pages retain their owner guards. Every browser API operation also
 * verifies the current Master session independently. */
export default function AdminLayout({children}:{children:ReactNode}) {
 return <EnterpriseDisplay><MedicalBrowserBridge><div data-natural-case style={{display:'contents'}}>{children}</div></MedicalBrowserBridge></EnterpriseDisplay>;
}
