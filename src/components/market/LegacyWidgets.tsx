'use client';

import { usePathname } from 'next/navigation';
import { useBrowserLocation } from '@/components/useBrowserLocation';
import { isCompanyHome, isMarketPath } from './routes';

export default function LegacyWidgets({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { hostname } = useBrowserLocation();
  if (/^\/(?:grand-master|central|agency-admin|staff-dashboard|marketing-dashboard|agency-invitations)(?:\/|$)/.test(path)) return null;
  // The fixture-only portal has its own order-aware support entry.
  if (path === '/medical/customer' || path.startsWith('/medical/customer/')) return null;
  if (path === '/demo' || path.startsWith('/demo/')) return null;
  return isMarketPath(path) && !isCompanyHome(hostname, path) ? null : children;
}
