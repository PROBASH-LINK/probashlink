export type WorkflowTab = 'workflow' | 'work' | 'visa';

const workflowPath = '/admin/companies/alislah/workflow';

export function workflowHref(tab: WorkflowTab, representative?: string | null, supplier?: string | null) {
  const query = new URLSearchParams();
  if (tab !== 'workflow') query.set('tab', tab);
  if (representative) query.set('rep', representative);
  if (supplier) query.set('supplier', supplier);
  const suffix = query.toString();
  return suffix ? `${workflowPath}?${suffix}` : workflowPath;
}
