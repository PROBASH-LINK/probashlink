import 'server-only';
import {randomUUID} from 'node:crypto';
import type {AssignmentDb} from './assignment-store';
import {createCustomerNotice} from './customer-events';
import type {FinanceKind, FinanceReceipt, PaymentIntent} from './finance-types';

export type FinanceOrderIdentity = Readonly<{id: string; organization: string; owner: string}>;

// The existing Central cash receipt RPC requires a native recruiting passport,
// cash account and partial-cash balance revision. This local adapter exercises
// the same atomic receipt-reference boundary in the existing fixture registry.
// No production RPC or separate accounting balance is written.
export function recordLocalCentralReceipt(db: AssignmentDb, intent: PaymentIntent, at: string): FinanceReceipt {
  const receiptRef = 'DEMO-MR-' + randomUUID();
  db.prepare('INSERT INTO source.verified_receipts(receipt_ref,order_id) VALUES(?,?)').run(receiptRef, intent.orderId);
  return {receiptRef, orderId: intent.orderId, amountMinor: intent.amountMinor, currency: intent.currency, issuedAt: at};
}

export function appendLocalCentralNotice(db: AssignmentDb, order: FinanceOrderIdentity, eventId: string,
  kind: 'payment_verified' | 'payment_refunded' | 'balance_adjusted', at: string) {
  db.prepare('INSERT INTO source.audit VALUES(?,?,?,?,?,?)')
    .run(eventId, order.organization, order.owner, order.id, 'finance.' + kind, at);
  const notice = createCustomerNotice(order.id, kind, eventId);
  db.prepare('INSERT INTO source.notices VALUES(?,?,?)').run(notice.key, eventId, JSON.stringify(notice));
}

// A posted local workflow row carries an immutable posting reference. Cash and
// ledger entries are a future Central adapter responsibility using that key.
export function localCentralPostingReference(kind: FinanceKind) {
  return 'DEMO-' + kind.toUpperCase() + '-' + randomUUID();
}
