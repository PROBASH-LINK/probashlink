import {effectivePermissions, type Authority} from '@/lib/access-control/policy';

export function canReadAudit(authority: Authority) {
  const keys = effectivePermissions(authority);
  return keys.includes('audit.view') &&
    (authority.role !== 'marketing_staff' || keys.includes('marketing.dashboard.view'));
}

export function canExportAudit(authority: Authority) {
  return canReadAudit(authority) && effectivePermissions(authority).includes('audit.export');
}
