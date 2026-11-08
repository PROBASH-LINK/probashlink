import type { Metadata } from 'next';
import CompanyAdminHome from '@/components/company-admin/CompanyAdminHome';
export const metadata: Metadata = { title: 'Business Command Center | AL ISLAH', robots: { index: false, follow: false } };
export default function ManagementDashboard() { return <CompanyAdminHome />; }
