import type {CompanyId} from '@/lib/companies/catalog';

export type WorkflowTab = 'workflow' | 'work' | 'visa';

export function workflowHref(tab: WorkflowTab, representative?: string | null, supplier?: string | null, company: CompanyId = 'alislah') {
  const workflowPath = `/admin/companies/${company}/workflow`;
  const query = new URLSearchParams();
  if (tab !== 'workflow') query.set('tab', tab);
  if (representative) query.set('rep', representative);
  if (supplier) query.set('supplier', supplier);
  const suffix = query.toString();
  return suffix ? `${workflowPath}?${suffix}` : workflowPath;
}
