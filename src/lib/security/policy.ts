export type Membership = {
  user_id: string;
  organization_id: string;
  active: boolean;
  permissions: string[];
  portal: 'management' | 'ksa' | 'agent' | 'remote';
};

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export function permits(membership: Membership | null, userId: string, organizationId: string, permission: string, aal: unknown): boolean {
  if (!membership || !membership.active || membership.user_id !== userId || membership.organization_id !== organizationId) return false;
  if (!Array.isArray(membership.permissions) || !membership.permissions.includes(permission)) return false;
  // A verified primary-auth session is sufficient; membership checks remain mandatory.
  return aal === 'aal1' || aal === 'aal2';
}

export function isPrivatePath(pathname: string): boolean {
  if (/^\/management\/[^/]+\/[^/]+\/customer-chat\/?$/.test(pathname)) return true;
  return /^\/medical-reports(?:\/|$)/.test(pathname) || /^\/(?:admin|grand-master|central|agency-admin|staff-dashboard|marketing-dashboard|agency-invitations)(?:\/|$)/.test(pathname) || /^\/management\/(?:agencies|companies|customer-chat|staff-chat|staff-group|marketplace)(?:\/|$)/.test(pathname) || pathname === '/smart-tracking' || /^\/(management|ksa|agent|remote)\/dashboard(?:\/|$)/.test(pathname) || /^\/api(?:\/|$)/.test(pathname) || /(?:^|\/)login(?:\/|$)/.test(pathname);
}

export function sameOrigin(request: Request, applicationOrigin?: string): boolean {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return true;
  const origin=request.headers.get('origin');
  const expected = new URL(applicationOrigin || request.url).origin;
  return Boolean(origin && origin === expected && request.headers.get('sec-fetch-site') !== 'cross-site');
}

export function safeNextPath(value: string | null): string {
  return value && (value === '/smart-tracking' || /^\/(management|ksa|agent|remote)\/dashboard(?:\/|$)/.test(value)) && !value.includes('\\') ? value : '/management/dashboard';
}
