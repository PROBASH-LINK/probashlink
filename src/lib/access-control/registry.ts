export const roles = [
  'master_admin', 'central_admin', 'agency_admin', 'finance_staff',
  'operations_staff', 'team_leader', 'marketing_staff',
] as const;

export type TargetRole = (typeof roles)[number];
export type Dashboard = 'master' | 'central' | 'agency' | 'staff' | 'marketing';

export const dashboardForRole = {
  master_admin: 'master',
  central_admin: 'central',
  agency_admin: 'agency',
  finance_staff: 'staff',
  operations_staff: 'staff',
  team_leader: 'staff',
  marketing_staff: 'marketing',
} as const satisfies Record<TargetRole, Dashboard>;

export const staffRoles = ['finance_staff','operations_staff','team_leader'] as const satisfies readonly TargetRole[];
export type StaffRole = typeof staffRoles[number];

export function isStaffRole(role: unknown): role is StaffRole {
  return staffRoles.some(value => value === role);
}

export function isTargetRole(value: unknown): value is TargetRole {
  return typeof value === 'string' && Object.hasOwn(dashboardForRole, value);
}

// Each value names the authority a handler must load before executing the action.
// Creation on an existing subject uses the parent: a receipt goes on a passport,
// an adjustment goes on a finance account, and a document goes on a passport.
export const permissionTargets = {
  'agency.view': 'agency',
  'agency.create': 'platform',
  'agency.edit': 'agency',
  'agency.assign': 'agency',
  'agency.revoke': 'agency',
  'user.view': 'user',
  'user.edit': 'user',
  'role.delegate': 'user',
  'role.revoke': 'user',
  'passport.view': 'passport',
  'passport.edit': 'passport',
  'visa.view': 'visa',
  'visa.edit': 'visa',
  'medical.view': 'medical',
  'medical.edit': 'medical',
  'bmet.view': 'bmet',
  'bmet.edit': 'bmet',
  'flight.view': 'flight',
  'flight.edit': 'flight',
  'iqama.view': 'iqama',
  'iqama.edit': 'iqama',
  'finance.view': 'finance-account',
  'finance.receipt.edit': 'receipt',
  'finance.payment.view': 'receipt',
  'finance.payment.verify': 'receipt',
  'finance.export': 'finance-report',
  'finance.receipt.view': 'receipt',
  'finance.receipt.create': 'passport',
  'finance.payment.approve': 'receipt',
  'finance.payment.reject': 'receipt',
  'finance.adjustment.create': 'finance-account',
  'staff.view': 'staff',
  'staff.access.assign': 'staff',
  'staff.access.revoke': 'staff',
  'staff.task.view': 'task',
  'workflow.approve': 'task',
  'staff.task.edit': 'task',
  'staff.task.assign': 'task',
  'lead.view': 'lead',
  'lead.edit': 'lead',
  'lead.assign': 'lead',
  'campaign.view': 'campaign',
  'campaign.edit': 'campaign',
  'inquiry.view': 'inquiry',
  'inquiry.assign': 'inquiry',
  'inquiry.edit': 'inquiry',
  'marketing.dashboard.view': 'agency',
  'campaign.report.view': 'campaign',
  'whatsapp.view': 'conversation',
  'messenger.view': 'conversation',
  'facebook.comment.view': 'conversation',
  'whatsapp.create': 'conversation',
  'ai.view': 'agency',
  'ai.configure': 'agency',
  'report.view': 'report',
  'report.export': 'report',
  'finance.report.view': 'finance-report',
  'marketing.report.view': 'marketing-report',
  'audit.view': 'audit-event',
  'activity.audit': 'audit-event',
  'audit.export': 'audit-event',
  'audit.team.view': 'audit-event',
  'platform.configure': 'platform',
  'document.view': 'document',
  'document.create': 'passport',
  'document.delete': 'document',
} as const;

export type PermissionKey = keyof typeof permissionTargets;
export type RecordKind = Exclude<(typeof permissionTargets)[PermissionKey], 'platform' | 'agency'>;
export const permissionKeys: readonly PermissionKey[] = Object.keys(permissionTargets) as PermissionKey[];

export function isPermissionKey(value: unknown): value is PermissionKey {
  return typeof value === 'string' && Object.hasOwn(permissionTargets, value);
}

// A role's ceiling filters explicit, agency-specific grants. None of these lists
// assigns a permission, even when the role is allowed only one kind of work.
const platformAdministration = new Set<PermissionKey>([
  'agency.create', 'agency.assign', 'agency.revoke', 'role.delegate', 'role.revoke', 'platform.configure',
]);

// Existing Storage removals clean up incomplete uploads. Published business
// documents have retention protection even for a verified Master.
const supportedPermissions = permissionKeys.filter(key => key !== 'document.delete');
const agencyPermissions = supportedPermissions.filter(key => !platformAdministration.has(key));
const personal = ['staff.task.view', 'staff.task.edit', 'audit.view'] as const;
const staffFinancePermissions: readonly PermissionKey[] = [
  'finance.view', 'finance.receipt.edit', 'finance.payment.view', 'finance.payment.verify', 'finance.export',
];
const marketingPermissions: readonly PermissionKey[] = [
  'marketing.dashboard.view', 'inquiry.edit', 'campaign.report.view', 'messenger.view', 'facebook.comment.view',
];
export const rolePermissionCeilings: Readonly<Record<TargetRole, readonly PermissionKey[]>> = {
  master_admin: supportedPermissions,
  central_admin: agencyPermissions.filter(key => key !== 'audit.team.view' && key !== 'staff.access.assign' && key !== 'staff.access.revoke' && !staffFinancePermissions.includes(key) && !marketingPermissions.includes(key)),
  agency_admin: agencyPermissions,
  finance_staff: [
    ...personal, ...staffFinancePermissions, 'workflow.approve', 'finance.receipt.view', 'finance.receipt.create', 'finance.payment.approve',
    'finance.payment.reject', 'finance.adjustment.create', 'finance.report.view',
  ],
  operations_staff: [
    ...personal, 'passport.view', 'passport.edit', 'visa.view', 'visa.edit', 'medical.view', 'medical.edit',
    'bmet.view', 'bmet.edit', 'flight.view', 'flight.edit', 'iqama.view', 'iqama.edit',
    'document.view', 'document.create', 'whatsapp.view', 'whatsapp.create', 'report.view',
  ],
  team_leader: [
    ...personal, 'audit.team.view', 'staff.view', 'staff.task.assign', 'passport.view', 'visa.view', 'medical.view',
    'bmet.view', 'flight.view', 'iqama.view', 'lead.view', 'inquiry.view', 'report.view',
  ],
  marketing_staff: [
    ...personal, ...marketingPermissions, 'lead.view', 'lead.edit', 'lead.assign', 'inquiry.view', 'inquiry.assign',
    'campaign.view', 'campaign.edit', 'marketing.report.view', 'whatsapp.view', 'whatsapp.create',
  ],
};

export const confirmationRequired: ReadonlySet<PermissionKey> = new Set([
  'agency.create', 'agency.edit', 'agency.assign', 'agency.revoke', 'role.delegate', 'role.revoke',
  'staff.access.assign', 'staff.access.revoke', 'user.edit', 'finance.receipt.create', 'finance.payment.approve', 'finance.payment.reject',
  'finance.receipt.edit', 'finance.payment.verify', 'finance.export', 'audit.export', 'finance.adjustment.create', 'report.export', 'workflow.approve', 'ai.configure',
  'platform.configure', 'whatsapp.create',
]);
