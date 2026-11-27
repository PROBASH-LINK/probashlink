// Pure rules for an in-memory preview or a trusted server projection. In a live
// adapter storage, assignment, reviewer and capture provenance must be verified
// server-side before constructing these records.
export const requiredDocumentKinds = ['passport_scan', 'passport_size_photo', 'guided_camera_photo'] as const;
export type DocumentKind = typeof requiredDocumentKinds[number];
export const maximumCollectionFeeMinor = 50_000; // BDT 500, expressed in poisha.

export interface CollectionTask {
  readonly kind: 'document_collection';
  readonly id: string;
  readonly orderId: string;
  readonly organizationId: string;
  readonly partnerId: string;
  readonly confirmedAt: string | null;
  readonly agreedFeeMinor: number;
}

export type DocumentSource = 'upload' | 'guided_camera' | 'gallery';

export interface CollectionDocument {
  readonly kind: DocumentKind;
  readonly taskId: string;
  readonly orderId: string;
  readonly organizationId: string;
  readonly partnerId: string;
  readonly objectRef: string;
  readonly revision: number;
  readonly reviewedRevision: number | null;
  readonly review: 'pending' | 'rejected' | 'verified';
  readonly source: DocumentSource;
}

type CollectionStatus = 'awaiting_confirmation' | 'pending_documents' | 'complete';

function hasId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value === value.trim();
}

function utcInstant(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString() === value;
}

// Input is the authoritative current version of each document for this task.
// Ambiguous types, versions and shared objects do not contribute to completion.
export function documentCollectionStatus(task: CollectionTask, docs: readonly CollectionDocument[]): CollectionStatus {
  if (!utcInstant(task.confirmedAt)) return 'awaiting_confirmation';
  if (task.kind !== 'document_collection' || ![task.id, task.orderId, task.organizationId, task.partnerId].every(hasId) ||
      !Array.isArray(docs) || docs.length !== requiredDocumentKinds.length) return 'pending_documents';
  const usedObjects = new Set<string>();
  for (const kind of requiredDocumentKinds) {
    const doc = docs.find(item => item?.kind === kind);
    if (!doc || doc.orderId !== task.orderId || doc.taskId !== task.id ||
        doc.organizationId !== task.organizationId || doc.partnerId !== task.partnerId ||
        doc.review !== 'verified' || !Number.isSafeInteger(doc.revision) || doc.revision < 1 ||
        doc.reviewedRevision !== doc.revision || !hasId(doc.objectRef) || usedObjects.has(doc.objectRef) ||
        (kind === 'guided_camera_photo'
          ? doc.source !== 'guided_camera' && doc.source !== 'gallery'
          : doc.source !== 'upload')) return 'pending_documents';
    usedObjects.add(doc.objectRef);
  }
  return 'complete';
}

export function collectionDeadline(task: CollectionTask, configuredMinutes: number): string | null {
  if (task.confirmedAt === null) return null;
  if (!utcInstant(task.confirmedAt) || !Number.isSafeInteger(configuredMinutes) || configuredMinutes <= 0) {
    throw new Error('Invalid collection deadline');
  }
  const due = new Date(Date.parse(task.confirmedAt) + configuredMinutes * 60_000);
  if (!Number.isFinite(due.getTime())) throw new Error('Invalid collection deadline');
  return due.toISOString();
}

export type DocumentCollectionPayable = Readonly<{
  key: string; orderId: string; organizationId: string; taskId: string; partnerId: string;
  purpose: 'medical_document_collection'; currency: 'BDT'; amountMinor: number; createdAt: string;
}>;

type CollectionPayableDecision =
  | { effect: 'pending'; payable: null }
  | { effect: 'existing' | 'review_required'; payable: DocumentCollectionPayable }
  | { effect: 'create'; payable: DocumentCollectionPayable; audit: Readonly<{
      type: 'medical.document_collection.payable_created'; eventKey: string; occurredAt: string;
      documentRevisions: readonly { kind: DocumentKind; revision: number }[];
    }> };

// The future Central Finance adapter must apply a create decision and its audit
// event in a single transaction, unique on (organization, order, task, purpose).
// These projections alone never transfer money or send a notification.
export function planCollectionPayable(task: CollectionTask, docs: readonly CollectionDocument[],
  existing: DocumentCollectionPayable | null, observedAt: string): CollectionPayableDecision {
  if (task.kind !== 'document_collection' || ![task.id, task.orderId, task.organizationId, task.partnerId].every(hasId) ||
      !Number.isSafeInteger(task.agreedFeeMinor) || task.agreedFeeMinor < 0 ||
      task.agreedFeeMinor > maximumCollectionFeeMinor) throw new Error('Invalid collection fee or task');
  const key = JSON.stringify(['medical_document_collection', task.organizationId, task.orderId, task.id]);
  const complete = documentCollectionStatus(task, docs) === 'complete';
  if (existing) {
    if (existing.key !== key || existing.orderId !== task.orderId || existing.organizationId !== task.organizationId ||
        existing.taskId !== task.id || existing.partnerId !== task.partnerId || existing.amountMinor !== task.agreedFeeMinor ||
        existing.purpose !== 'medical_document_collection' || existing.currency !== 'BDT' || !utcInstant(existing.createdAt)) {
      throw new Error('Conflicting collection payable');
    }
    return {effect: complete ? 'existing' : 'review_required', payable: existing};
  }
  if (!complete) return {effect: 'pending', payable: null};
  if (!utcInstant(observedAt) || !task.confirmedAt || Date.parse(observedAt) < Date.parse(task.confirmedAt)) throw new Error('Invalid payable time');
  const payable: DocumentCollectionPayable = {
    key, orderId: task.orderId, organizationId: task.organizationId, taskId: task.id, partnerId: task.partnerId,
    purpose: 'medical_document_collection', currency: 'BDT', amountMinor: task.agreedFeeMinor, createdAt: observedAt,
  };
  return {effect: 'create', payable, audit: {type: 'medical.document_collection.payable_created',
    eventKey: key, occurredAt: observedAt, documentRevisions: docs.map(({kind, revision}) => ({kind, revision})).sort((a, b) => a.kind.localeCompare(b.kind))}};
}
