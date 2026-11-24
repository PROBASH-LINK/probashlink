// Integration contracts only. Adapters must reauthorize the signed-in actor,
// resolve this order from storage and match its organization before use.
export interface MedicalOrderRef {
  readonly orderId: string;
  readonly organizationId: string;
  readonly sector: 'medical';
}

export interface MedicalIntegrations {
  finance: { listReceiptReferences(order: MedicalOrderRef): Promise<readonly string[]> };
  documents: { listVerifiedDocumentReferences(order: MedicalOrderRef): Promise<readonly string[]> };
  workflow: { listApprovalReferences(order: MedicalOrderRef): Promise<readonly string[]> };
  audit: { listAuditReferences(order: MedicalOrderRef): Promise<readonly string[]> };
  notifications: { listDeliveryReferences(order: MedicalOrderRef): Promise<readonly string[]> };
}
