import type { CollectionDocument, CollectionTask, DocumentCollectionPayable } from './task';

// Future server adapters must reauthorize every request using the genuine
// session and the stored order and assignment. None of these ports is connected.
export interface MedicalOrderRef {
  readonly orderId: string;
  readonly organizationId: string;
  readonly sector: 'medical';
}

export const geographicAssignmentSequence = [
  'local_area_or_upazila', 'same_district', 'neighboring_districts', 'other_districts_same_division',
  'neighboring_divisions', 'nationwide',
] as const;
export type GeographicTier = typeof geographicAssignmentSequence[number];

interface AssignablePartner {
  readonly partnerId: string;
  readonly approved: true;
  readonly available: true;
  readonly serviceDeliveryFeasible: true;
}

interface ActivePartnerTask {
  order: MedicalOrderRef;
  taskId: string;
  assignmentId: string;
  partnerId: string;
}

export type MedicalPaymentStatusNotice = {
  channel: 'official_meta_whatsapp'; event: 'medical.collection.payment_status';
  order: MedicalOrderRef; payableKey: string; statusEventId: string;
  recipient: 'assigned_partner'; paymentStatus: 'payable_created' | 'paid' | 'on_hold';
};

export interface MedicalIntegrations {
  finance: {
    listReceiptReferences(order: MedicalOrderRef): Promise<readonly string[]>;
    // Both options retain the original orderId and the medical sector subledger.
    recordCustomerPaymentChoice(order: MedicalOrderRef, choice: 'pay_now' | 'pay_later'): Promise<void>;
    // Central Finance must resolve current evidence, atomically deduplicate by
    // purpose + organization/order/task, and append its protected audit event.
    ensureCollectionPayable(order: MedicalOrderRef, taskId: string): Promise<DocumentCollectionPayable | null>;
  };
  documents: {
    listVerifiedDocumentReferences(order: MedicalOrderRef): Promise<readonly string[]>;
    loadCurrentCollectionEvidence(task: ActivePartnerTask): Promise<readonly CollectionDocument[]>;
  };
  assignment: {
    // Sprint 24 will evaluate tiers in order. Include a sole feasible eligible
    // nationwide partner. An empty final search leaves the order unassigned.
    findEligiblePartners(order: MedicalOrderRef, tier: GeographicTier): Promise<readonly AssignablePartner[]>;
    // A retry preserves the original confirmation time and configured deadline.
    confirmAssignedTask(task: ActivePartnerTask): Promise<Readonly<{task: CollectionTask; deadlineAt: string}>>;
  };
  partnerContact: {
    // Return just the necessary, consented contact during an active assignment.
    // Recheck expiry/reassignment on each call and never include clinical data.
    readNecessaryContact(task: ActivePartnerTask): Promise<Readonly<{phone: string; expiresAt: string}> | null>;
  };
  workflow: {
    listApprovalReferences(order: MedicalOrderRef): Promise<readonly string[]>;
    scheduleTaskFollowUp(task: ActivePartnerTask, event: Readonly<{
      kind: 'reminder' | 'reassignment_review' | 'medical_manager_escalation';
      dueAt: string; expectedAssignmentRevision: number; deduplicationKey: string;
    }>): Promise<void>;
  };
  audit: { listAuditReferences(order: MedicalOrderRef): Promise<readonly string[]> };
  notifications: {
    listDeliveryReferences(order: MedicalOrderRef): Promise<readonly string[]>;
    // Queue only after a committed financial event. The official notifier
    // verifies recipient and consent and deduplicates by committed event ID.
    enqueuePaymentStatus(notice: MedicalPaymentStatusNotice): Promise<void>;
    enqueueRoutineStatus(notice: Readonly<{
      channel: 'official_meta_whatsapp'; order: MedicalOrderRef; sourceEventId: string;
      recipient: 'customer' | 'assigned_partner' | 'sector_manager';
      event: 'order_status' | 'task_reminder' | 'complaint_update' | 'manager_escalation';
    }>): Promise<void>;
  };
}
