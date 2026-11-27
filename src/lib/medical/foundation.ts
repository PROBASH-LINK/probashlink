import 'server-only';
import { requiredDocumentKinds, type CollectionTask, type DocumentKind } from './task';

// These are four local views of existing platform actors, not new global roles.
export type MedicalRole = 'master' | 'manager' | 'partner' | 'customer';
type Operation = 'order.read' | 'order.update' | 'partner.manage' | 'complaint.manage' | 'contact.read' | 'task.confirm';
type Permission = Operation | 'document.read' | 'document.upload' | 'document.verify' |
  'clinical.read' | 'clinical.verify' | 'clinical.publish' | 'customer.result.read';

type Scope =
  | { kind: 'platform' | 'sector' }
  | { kind: 'agency'; organization: string }
  | { kind: 'customer'; organization: string; customer: string }
  | { kind: 'partner'; organization: string; partner: string; approved: boolean }
  | { kind: 'clinical'; organization: string; orderId: string; institution: string;
      providerAuthorized: boolean; purpose: 'treatment' | 'verification' | 'publication'; auditRef: string };

// Construct only after authenticating the subject and retrieving their current grant
// from trusted server-side storage. Client-supplied role, purpose or scope is never evidence.
export interface MedicalActor {
  subject: string;
  verified: boolean;
  grant: {
    subject: string; active: boolean; sector: string; scope: Scope;
    permissions: readonly Permission[]; expiresAt?: string;
  };
}

export interface MedicalOrder {
  id: string; sector: string; organization: string; customer: string; status: string;
  assignment: { taskId: string; partner: string; active: boolean; collecting: boolean; contactRequired: boolean } | null;
  clinicalInstitution?: string;
}

function scoped(actor: MedicalActor | null, order: MedicalOrder, permission: Permission): Scope | null {
  const grant = actor?.grant;
  if (actor?.verified !== true || !actor.subject?.trim() || grant?.active !== true || grant.subject !== actor.subject ||
      grant.sector !== 'medical' || order.sector !== 'medical' || !order.id || !order.organization || !order.customer ||
      !grant.permissions?.includes(permission)) return null;
  if (grant.expiresAt !== undefined && !(Date.parse(grant.expiresAt) > Date.now())) return null;
  const scope = grant.scope;
  switch (scope?.kind) {
    case 'platform':
    case 'sector':
      return scope;
    case 'agency':
      return scope.organization === order.organization ? scope : null;
    case 'customer':
      return scope.organization === order.organization && scope.customer === order.customer ? scope : null;
    case 'partner':
      return scope.approved === true && scope.organization === order.organization && Boolean(scope.partner) &&
        order.assignment?.active === true && Boolean(order.assignment.taskId) && scope.partner === order.assignment.partner ? scope : null;
    case 'clinical':
      return scope.providerAuthorized === true && Boolean(scope.institution) && scope.institution === order.clinicalInstitution &&
        scope.organization === order.organization && scope.orderId === order.id && Boolean(scope.auditRef?.trim()) ? scope : null;
    default:
      return null;
  }
}

export function canPerformMedicalOperation(actor: MedicalActor | null, order: MedicalOrder, operation: Operation): boolean {
  const scope = scoped(actor, order, operation);
  if (!scope) return false;
  switch (operation) {
    case 'order.read':
      return scope.kind !== 'clinical';
    case 'order.update':
    case 'partner.manage':
    case 'complaint.manage':
      return scope.kind === 'sector' || scope.kind === 'agency' || scope.kind === 'platform';
    case 'contact.read':
      return scope.kind === 'partner' && order.assignment?.collecting === true && order.assignment.contactRequired;
    case 'task.confirm':
      return scope.kind === 'partner' && order.assignment?.collecting === true;
    default:
      return false;
  }
}

export function canReadMedicalOrder(actor: MedicalActor | null, order: MedicalOrder): boolean {
  return canPerformMedicalOperation(actor, order, 'order.read');
}

export interface MedicalDocument {
  id: string; orderId: string; organization: string; taskId: string; kind: DocumentKind;
  current: boolean; releasedToCustomer: string | null;
  // Current document/revision access grants, resolved server-side for a private read or review.
  authorizedSubjects: readonly string[];
}

export function canAccessMedicalDocument(actor: MedicalActor | null, order: MedicalOrder,
  document: MedicalDocument, action: 'document.read' | 'document.upload' | 'document.verify'): boolean {
  const scope = scoped(actor, order, action);
  if (!actor || !scope || !document.id || document.orderId !== order.id || document.organization !== order.organization ||
      document.current !== true || !document.taskId ||
      !requiredDocumentKinds.includes(document.kind)) return false;
  if ((scope.kind === 'partner' || action === 'document.verify') && document.taskId !== order.assignment?.taskId) return false;
  if (action === 'document.upload') return scope.kind === 'partner' && order.assignment?.collecting === true;
  if (!document.authorizedSubjects?.includes(actor.subject)) return false;
  if (action === 'document.verify') return scope.kind === 'platform' || scope.kind === 'sector' || scope.kind === 'agency';
  if (action !== 'document.read' || scope.kind === 'clinical') return false;
  if (scope.kind === 'customer') return document.releasedToCustomer === scope.customer;
  return scope.kind !== 'partner' || order.assignment?.collecting === true;
}

export interface ClinicalResultRef {
  orderId: string; organization: string; originatingInstitution: string; provenanceVerified: boolean;
  revision: number; current: boolean; state: 'draft' | 'verified' | 'published';
  verifiedRevision: number | null; publishedRevision: number | null; releasedToCustomer: string | null;
}

export function canAccessMedicalResult(actor: MedicalActor | null, order: MedicalOrder, result: ClinicalResultRef,
  action: 'clinical.read' | 'clinical.verify' | 'clinical.publish' | 'customer.result.read'): boolean {
  const scope = scoped(actor, order, action);
  if (!scope || result.orderId !== order.id || result.organization !== order.organization || result.current !== true ||
      result.provenanceVerified !== true || !order.clinicalInstitution || result.originatingInstitution !== order.clinicalInstitution ||
      !Number.isSafeInteger(result.revision) || result.revision < 1) return false;
  if (action === 'customer.result.read') return scope.kind === 'customer' && result.releasedToCustomer === scope.customer &&
    result.state === 'published' && result.verifiedRevision === result.revision && result.publishedRevision === result.revision;
  if (scope.kind !== 'clinical') return false;
  switch (action) {
    case 'clinical.read': return ['treatment', 'verification', 'publication'].includes(scope.purpose);
    case 'clinical.verify': return scope.purpose === 'verification' && result.state === 'draft';
    case 'clinical.publish': return scope.purpose === 'publication' && result.state === 'verified' && result.verifiedRevision === result.revision;
    default: return false;
  }
}

export function medicalPreviewEnabled(host: string): boolean {
  if (process.env.NODE_ENV !== 'development' || process.env.PL_MEDICAL_LOCAL_PREVIEW !== '1') return false;
  if (process.env.APP_ENV === 'isolated') return ['localhost:3021', '127.0.0.1:3021'].includes(host);
  return process.env.APP_ENV === 'localqa' && process.env.PROBASHLINK_LOCAL_READ_ONLY === 'true' &&
    ['localhost:3000', '127.0.0.1:3000'].includes(host);
}

function previewActor(subject: string, scope: Scope): MedicalActor {
  return { subject, verified: true, grant: { subject, active: true, sector: 'medical', scope, permissions: ['order.read'] } };
}
const personas: Record<MedicalRole, MedicalActor> = {
  master: previewActor('demo-master', { kind: 'platform' }),
  manager: previewActor('demo-manager', { kind: 'sector' }),
  customer: previewActor('demo-customer-login', { kind: 'customer', organization: 'demo-agency-a', customer: 'demo-customer-a' }),
  partner: previewActor('demo-partner-login', { kind: 'partner', organization: 'demo-agency-a', partner: 'demo-partner-a', approved: true }),
};
const orders: MedicalOrder[] = [
  { id: 'DEMO-001', sector: 'medical', organization: 'demo-agency-a', customer: 'demo-customer-a', assignment: null, status: 'Pending' },
  { id: 'DEMO-002', sector: 'medical', organization: 'demo-agency-a', customer: 'demo-customer-b', status: 'Assigned',
    assignment: { taskId: 'demo-task-002', partner: 'demo-partner-a', active: true, collecting: true, contactRequired: true } },
  { id: 'DEMO-003', sector: 'medical', organization: 'demo-agency-b', customer: 'demo-customer-c', assignment: null, status: 'Pending' },
];

export function medicalPreviewOrders(role: MedicalRole) {
  return orders.filter(order => canReadMedicalOrder(personas[role], order)).map(({ id, status }) => ({ id, status }));
}

export function medicalPreviewPartnerTasks(): CollectionTask[] {
  return orders.flatMap(order => {
    const task = order.assignment;
    if (!task?.collecting || !canReadMedicalOrder(personas.partner, order)) return [];
    return [{ kind: 'document_collection', id: task.taskId, orderId: order.id, organizationId: order.organization, partnerId: task.partner,
      confirmedAt: null, agreedFeeMinor: 0 }];
  });
}
