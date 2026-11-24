import 'server-only';
import {canAccessMedicalResult, type ClinicalResultRef, type MedicalActor, type MedicalOrder} from './foundation';
import type {CustomerOrderView, CustomerOwner} from './customer-order';
import {OrderError} from './customer-order';

export type CustomerResultPreview = Readonly<{kind: 'synthetic'; orderId: string}>;

// A static UI fixture for a server-authenticated customer's own existing local
// order. It neither reads clinical storage nor records a processing milestone.
export function customerResultPreview(
  session: Readonly<{owner: CustomerOwner; expiresAt: string}>,
  ownedOrder: CustomerOrderView,
): CustomerResultPreview {
  const {subject, organization} = session.owner;
  const institution = 'synthetic-preview-institution';
  const order: MedicalOrder = {
    id: ownedOrder.id, customer: subject, organization, sector: 'medical',
    clinicalInstitution: institution, status: 'sample', assignment: null,
  };
  const actor: MedicalActor = {
    subject, verified: true,
    grant: {
      subject, sector: 'medical', active: true, expiresAt: session.expiresAt,
      scope: {kind: 'customer', customer: subject, organization},
      permissions: ['customer.result.read'],
    },
  };
  const result: ClinicalResultRef = {
    orderId: order.id, organization, originatingInstitution: institution,
    provenanceVerified: true, current: true, state: 'published', revision: 1,
    verifiedRevision: 1, publishedRevision: 1, releasedToCustomer: subject,
  };
  if (!canAccessMedicalResult(actor, order, result, 'customer.result.read')) throw new OrderError('not_found');
  return {kind: 'synthetic', orderId: order.id};
}
