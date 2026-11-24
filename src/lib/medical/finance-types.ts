import type {PaymentChoice} from './customer-order';

export const financeKinds = ['medical_expense', 'appointment_expense', 'settlement', 'refund', 'adjustment'] as const;
export const financeDecisions = ['approve', 'reject', 'post'] as const;

export type FinanceRole = 'customer' | 'partner' | 'manager' | 'master' | 'maker' | 'checker' | 'poster';
export type FinanceActor = Readonly<{subject: string; role: FinanceRole; sector: 'medical'; organization?: string}>;
export type FinanceKind = typeof financeKinds[number];
export type FinanceDecision = typeof financeDecisions[number];
export type FinanceState = 'proposed' | 'approved' | 'rejected' | 'posted';

export class FinanceError extends Error {
  constructor(readonly code: string, readonly status: number) {
    super(code);
  }
}

export type PaymentIntent = Readonly<{
  id: string; orderId: string; organization: string; amountMinor: number; currency: 'BDT';
}>;

export type FinanceReceipt = Readonly<{
  receiptRef: string; orderId: string; amountMinor: number; currency: 'BDT'; issuedAt: string;
}>;

export type FinanceOrder = Readonly<{
  orderId: string;
  organization?: string;
  priceVersion: string;
  currency: 'BDT';
  packageMinor: number;
  estimatedMedicalMinor: number;
  estimatedAppointmentMinor: number;
  estimatedServiceRevenueMinor: number;
  billedMinor: number;
  receivedMinor: number;
  refundedMinor: number;
  creditedMinor: number;
  outstandingMinor: number;
  medicalExpenseMinor: number;
  appointmentExpenseMinor: number;
  paymentChoice: PaymentChoice;
  paymentStatus: 'pending' | 'verified';
  receipt: FinanceReceipt | null;
}>;

export type FinanceProposal = Readonly<{
  orderId: string; kind: FinanceKind; amountMinor: number; reference?: string; reason: string;
}>;

export type FinanceOperation = Readonly<{
  id: string; orderId: string; kind: FinanceKind; amountMinor: number; reference: string;
  reason: string; state: FinanceState; createdAt: string; reviewedAt: string | null;
  postedAt: string | null; postingRef: string | null;
}>;

export type FinancePayable = Readonly<{
  orderId: string; taskId: string; reference: string; amountMinor: number;
  currency: 'BDT'; state: 'payable' | 'on_hold' | 'settled' | 'no_fee';
}>;

export type FinanceAudit = Readonly<{
  id: string; orderId: string; action: string; reference: string; actor: string; at: string;
}>;

export type FinanceView = Readonly<{
  role: FinanceRole; orders: FinanceOrder[]; payables: FinancePayable[];
  requests: FinanceOperation[]; audit: FinanceAudit[];
}>;
