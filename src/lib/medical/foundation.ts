import 'server-only';

export type MedicalRole = 'master' | 'manager' | 'partner' | 'customer';

type Actor =
  | { role: 'master'; subject: string }
  | { role: 'manager' | 'customer'; subject: string; organization: string }
  | { role: 'partner'; subject: string; organization: string; partner: string };

type Order = {
  id: string;
  sector: string;
  organization: string;
  customer: string;
  assignedPartner: string | null;
  status: string;
};

// Actor attributes must come from verified server-side grants. Only synthetic
// actors below feed this predicate in Sprint 21. It is not a production grant.
export function canReadMedicalOrder(actor: Actor | null, order: Order): boolean {
  if (!actor?.subject || order.sector !== 'medical' || !order.organization) return false;
  if (actor.role === 'master') return true;
  if (actor.organization !== order.organization) return false;
  switch (actor.role) {
    case 'manager': return true;
    case 'customer': return order.customer === actor.subject;
    case 'partner': return Boolean(actor.partner) && order.assignedPartner === actor.partner;
    default: return false;
  }
}

export function medicalPreviewEnabled(host: string): boolean {
  return process.env.NODE_ENV === 'development' &&
    process.env.APP_ENV === 'isolated' &&
    process.env.PL_MEDICAL_LOCAL_PREVIEW === '1' &&
    ['localhost:3021', '127.0.0.1:3021'].includes(host);
}

const personas: Record<MedicalRole, Actor> = {
  master: { role: 'master', subject: 'demo-master' },
  manager: { role: 'manager', subject: 'demo-manager', organization: 'demo-agency-a' },
  customer: { role: 'customer', subject: 'demo-customer-a', organization: 'demo-agency-a' },
  partner: { role: 'partner', subject: 'demo-staff', organization: 'demo-agency-a', partner: 'demo-partner-a' },
};
const orders: Order[] = [
  { id: 'DEMO-001', sector: 'medical', organization: 'demo-agency-a', customer: 'demo-customer-a', assignedPartner: null, status: 'Pending' },
  { id: 'DEMO-002', sector: 'medical', organization: 'demo-agency-a', customer: 'demo-customer-b', assignedPartner: 'demo-partner-a', status: 'Assigned' },
  { id: 'DEMO-003', sector: 'medical', organization: 'demo-agency-b', customer: 'demo-customer-c', assignedPartner: null, status: 'Pending' },
];

export function medicalPreviewOrders(role: MedicalRole) {
  return orders.filter(order => canReadMedicalOrder(personas[role], order)).map(({ id, status }) => ({ id, status }));
}
