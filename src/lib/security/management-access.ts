export type ManagementRole = 'Admin' | 'HR' | 'Staff' | 'Operations';

const leadCenter = ['/lead-center', '/my-leads', '/whatsapp-chat', '/whatsapp-calls', '/follow-ups'];
const passportCenter = ['/passports', '/passports/workflow'];
const managementModules = ['', ...leadCenter, ...passportCenter, '/visa-apply', '/money-receipt', '/bkash-payments', '/send-to-clearance', '/paid-services', '/finance-center', '/ksa-expenses', '/staff-list', '/rider-tasks', '/office-categories', '/work-center', '/reports', '/profile', '/ai-center', '/tools'];

export function normalizeManagementRole(role?: string): ManagementRole | null {
  if (role === 'Admin' || role === 'HR' || role === 'Staff' || role === 'Operations') return role;
  return null;
}

export function allowedManagementModules(role?: string) {
  const normalized = normalizeManagementRole(role);
  if (normalized === 'Admin') return null;
  if (normalized === 'Operations') return new Set(['', ...leadCenter, ...passportCenter, '/paid-services', '/work-center', '/tools']);
  if (normalized === 'HR') return new Set(['', ...leadCenter, ...passportCenter, '/money-receipt', '/bkash-payments', '/send-to-clearance', '/paid-services', '/tools']);
  if (normalized === 'Staff') return new Set(['', ...leadCenter, '/passports', '/paid-services', '/tools']);
  return new Set<string>();
}

export function canOpenManagementPath(role: string | undefined, pathname: string) {
  if (pathname === '/management/dashboard/profile') return Boolean(normalizeManagementRole(role));
  const allowed = allowedManagementModules(role);
  if (allowed === null) return true;
  const suffix = managementModules
    .filter(item => item !== '')
    .sort((a, b) => b.length - a.length)
    .find(item => pathname === `/management/dashboard${item}` || pathname.startsWith(`/management/dashboard${item}/`)) ??
    (pathname === '/management/dashboard' ? '' : undefined);
  return suffix !== undefined && allowed.has(suffix);
}

export function passportStaffIdentities(profile: { name?: string; username?: string }) {
  return [...new Set([profile.name, profile.username].map(value => value?.trim()).filter((value): value is string => Boolean(value)))];
}
