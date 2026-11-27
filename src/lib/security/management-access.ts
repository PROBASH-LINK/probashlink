export type ManagementRole = 'Admin' | 'HR' | 'Staff' | 'Operations';
export const managementPathHeader = 'x-probashlink-management-path';
export function isManagementDashboardPath(pathname:string) {
  return pathname==='/management/dashboard'||pathname.startsWith('/management/dashboard/');
}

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
  const desk=specialistDeskFromPath(pathname);
  if(desk)return specialistDesks[desk].role===role;
  const allowed = allowedManagementModules(role);
  if (allowed === null) return true;
  const suffix = managementModules
    .filter(item => item !== '')
    .sort((a, b) => b.length - a.length)
    .find(item => pathname === `/management/dashboard${item}` || pathname.startsWith(`/management/dashboard${item}/`)) ??
    (pathname === '/management/dashboard' ? '' : undefined);
  return suffix !== undefined && allowed.has(suffix);
}

export const specialistDesks={
  marketing:{role:'Staff',permission:'workspace.marketing',en:'Marketing Manager',bn:'মার্কেটিং ম্যানেজার'},
  finance:{role:'HR',permission:'workspace.finance',en:'Finance',bn:'অর্থ ও হিসাব'},
  it:{role:'Operations',permission:'workspace.it',en:'IT & Document Processing',bn:'আইটি ও ডকুমেন্ট প্রসেসিং'},
} as const;
export type SpecialistDesk=keyof typeof specialistDesks;

export function isSpecialistDesk(value:unknown):value is SpecialistDesk {
  return typeof value==='string'&&Object.hasOwn(specialistDesks,value);
}

export function specialistDeskFromPath(pathname:string):SpecialistDesk|null {
  const desk=pathname.match(/^\/management\/dashboard\/specialists\/([^/]+)$/)?.[1];
  return isSpecialistDesk(desk)?desk:null;
}

export function availableSpecialistDesks(role:ManagementRole,permissions:readonly string[]) {
  return (Object.keys(specialistDesks) as SpecialistDesk[]).filter(desk=>canUseSpecialistDesk(desk,role,permissions));
}

// A desk is an explicit organization delegation layered on existing record capabilities.
export function canUseSpecialistDesk(desk:SpecialistDesk,role:ManagementRole,permissions:readonly string[]) {
  const definition=specialistDesks[desk];
  return role===definition.role&&permissions.includes(definition.permission);
}

export function passportStaffIdentities(profile: { name?: string; username?: string }) {
  return [...new Set([profile.name, profile.username].map(value => value?.trim()).filter((value): value is string => Boolean(value)))];
}
