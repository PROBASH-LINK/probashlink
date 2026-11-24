import {isPermissionKey, type PermissionKey} from '@/lib/access-control/registry';
import {financeResources, recruitmentResources, sectionPermissions, type CentralAssignment, type CentralView, type CentralWorkspace} from '@/lib/central-dashboard/data-contract';

export type Language = 'en' | 'bn';
export type Section = CentralView | 'compare';
export type Copy = readonly [en: string, bn: string];
export const sections: Record<Section, Copy> = {
  overview: ['Overview', 'সারসংক্ষেপ'], staff: ['Staff', 'কর্মী'], tasks: ['Tasks', 'কাজ'],
  recruitment: ['Recruitment', 'নিয়োগ ও প্রসেসিং'], finance: ['Finance', 'আর্থিক তথ্য'],
  audit: ['Activity', 'কার্যক্রম'], compare: ['Compare agencies', 'এজেন্সি তুলনা'],
};

export function text(language: Language, copy: Copy) { return copy[language === 'bn' ? 1 : 0]; }
export type Resource = (typeof recruitmentResources)[number] | (typeof financeResources)[number];
export const resourceNames: Record<Resource,Copy> = {
  passport:['Passports','পাসপোর্ট'],visa:['Visa','ভিসা'],medical:['Medical','মেডিকেল'],bmet:['BMET','বিএমইটি'],
  flight:['Flight','ফ্লাইট'],iqama:['Iqama','ইকামা'],leads:['Leads','লিড'],inquiries:['Inquiries','ইনকোয়ারি'],
  documents:['Documents','নথি'],interviews:['Interviews','ইন্টারভিউ'],finance:['Receipts','মানি রিসিট'],
  financeReport:['Financial reporting','আর্থিক রিপোর্ট'],
};
export function availableResources(view: CentralView, permissions: readonly PermissionKey[]): Resource[] {
  const options: readonly Resource[] = view === 'recruitment' ? recruitmentResources : view === 'finance' ? financeResources : [];
  return options.filter(k => k === 'interviews' ? permissions.includes('passport.view') || permissions.includes('report.view') :
    permissions.includes(sectionPermissions[k]));
}
export function availableSections(assignment: CentralAssignment, all: CentralAssignment[]): Section[] {
  const {permissions} = assignment;
  const has = (key: PermissionKey) => permissions.includes(key);
  const visible: Section[] = ['overview'];
  if (has('staff.view')) visible.push('staff');
  if (has('staff.task.view')) visible.push('tasks');
  if (availableResources('recruitment', permissions).length) visible.push('recruitment');
  if (availableResources('finance', permissions).length) visible.push('finance');
  if (has('audit.view')) visible.push('audit');
  if (all.length > 1 && all.some(a => a.permissions.includes('report.view'))) visible.push('compare');
  return visible;
}

export function assignmentsFrom(value: unknown): CentralAssignment[] | null {
  if (!value || typeof value !== 'object' || !('assignments' in value) || !Array.isArray(value.assignments) || value.assignments.length > 3) return null;
  const seen = new Set<string>();
  for (const a of value.assignments) {
    if (!a || typeof a.agencyId !== 'string' || !a.agencyId.trim() || seen.has(a.agencyId) ||
        typeof a.name !== 'string' || !a.name.trim() || (a.state !== 'active' && a.state !== 'inherited') ||
        !Array.isArray(a.permissions) || !a.permissions.every(isPermissionKey)) return null;
    seen.add(a.agencyId);
  }
  return value.assignments;
}

export function workspaceFrom(value: unknown, agency: string, view: CentralView, resource?:Resource, page = 0): CentralWorkspace | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as CentralWorkspace;
  if (v.agencyId !== agency || v.view !== view || v.page !== page || v.resource !== (resource ?? view) || !['available','empty','unavailable','denied'].includes(v.state)
      || !Array.isArray(v.metrics) || !Array.isArray(v.rows) || typeof v.hasMore !== 'boolean'
      || !Number.isFinite(Date.parse(v.asOf)) || !Number.isSafeInteger(v.page)) return null;
  return v;
}

export function workspaceUrl(agency: string, view: CentralView, page: number, search = '', status = '', resource?: Resource, compare = false) {
  const p = new URLSearchParams({agency, view, page: String(page)});
  if (search) p.set('q', search);
  if (status) p.set('status', status);
  if (resource) p.set('resource', resource);
  if (compare) p.set('compare','1');
  return '/api/central/workspace?' + p;
}
