'use client';
import { usePublicWidgetsAllowed } from '@/components/usePublicWidgetsAllowed';
import { usePathname } from 'next/navigation';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme, type ThemePreference } from './ThemeProvider';

/** Public pages and secondary portals share the same preference as management. */
export default function ThemeControl() {
  const pathname = usePathname();
  const widgetsAllowed = usePublicWidgetsAllowed();
  const { theme, preference, setPreference } = useTheme();
  if (pathname.startsWith('/medical-reports') || !widgetsAllowed || pathname === '/app-download' || pathname === '/mobile/notifications' || pathname === '/srp' || pathname.startsWith('/srp/') || /^\/admin(?:\/|$)/.test(pathname) || pathname.startsWith('/management/companies') || pathname.startsWith('/management/dashboard') || (pathname.startsWith('/upgrade-preview') && !pathname.endsWith('/owner-setup'))) return null;
  const Icon = preference === 'system' ? Monitor : theme === 'dark' ? Moon : Sun;
  return <label className="site-theme-control"><Icon size={17} aria-hidden="true" /><span className="sr-only">Color theme</span><select aria-label="Color theme" value={preference} onChange={event => setPreference(event.target.value as ThemePreference)}><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></label>;
}
