import type { PermissionKey } from '../access-control/registry';

export const centralViews = ['overview','staff','tasks','recruitment','finance','audit'] as const;
export type CentralView = typeof centralViews[number];
export type CentralState = 'available' | 'empty' | 'denied' | 'unavailable';
export type CentralAssignment = {
  agencyId: string; name: string; state: 'active' | 'inherited'; permissions: PermissionKey[];
};
export function centralAssignmentBinding(assignments: readonly Pick<CentralAssignment,'agencyId'|'permissions'>[]) {
  return JSON.stringify([...assignments].sort((a,b) => a.agencyId < b.agencyId ? -1 : a.agencyId > b.agencyId ? 1 : 0)
    .map(row => [row.agencyId, [...row.permissions].sort()]));
}
export const sectionPermissions = {
  staff: 'staff.view', tasks: 'staff.task.view', leads: 'lead.view', inquiries: 'inquiry.view',
  passport: 'passport.view', visa: 'visa.view', medical: 'medical.view', bmet: 'bmet.view', flight: 'flight.view',
  iqama: 'iqama.view', documents: 'document.view', finance: 'finance.receipt.view',
  financeReport: 'finance.report.view', audit: 'audit.view',
} as const satisfies Record<string, PermissionKey>;
export const recruitmentResources = ['passport','visa','medical','bmet','flight','iqama','leads','inquiries','documents','interviews'] as const;
export const financeResources = ['finance','financeReport'] as const;
export type CentralSection = keyof typeof sectionPermissions | 'overview' | 'interviews';
export type CentralMetric = { key: string; label: string; value: number | string | null; state: CentralState; unit?: 'BDT'; source?: 'agency-report'; asOf?: string };
export const taskStatuses = ['new','in_progress','waiting_customer','completed'] as const;
export type CentralTaskAction = { kind: 'status'; current: string; options: string[]; version: string; revision: string };
export type CentralRow = {
  id: string; label: string; status: string; detail?: string; assignee?: string; updatedAt?: string;
  action?: CentralTaskAction;
};
export type CentralWorkspace = {
  agencyId: string; view: CentralView; resource: CentralSection; asOf: string; metrics: CentralMetric[]; rows: CentralRow[];
  state: CentralState; page: number; total: number | null; hasMore: boolean;
};
