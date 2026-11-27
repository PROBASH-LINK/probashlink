import 'server-only';
import {randomUUID} from 'node:crypto';
import {assignmentDocumentContext, assignmentTransaction, type AssignmentDb} from './assignment-store';
import {customerPreviewDirectory} from './customer-order-directory';
import {validRequestKey, type CustomerOrderView} from './customer-order';
import {maximumCollectionFeeMinor, type DocumentCollectionPayable} from './task';
import {
  financeKinds, FinanceError, type FinanceActor, type FinanceAudit, type FinanceDecision, type FinanceOperation,
  type FinanceOrder, type FinancePayable, type FinanceProposal, type FinanceReceipt, type FinanceView, type PaymentIntent,
} from './finance-types';
import {appendLocalCentralNotice, localCentralPostingReference, recordLocalCentralReceipt, type FinanceOrderIdentity} from './finance-central';
import type {VerifiedSandboxEvidence} from './finance-session';

export {FinanceError} from './finance-types';

type Db = AssignmentDb;
type Row = NonNullable<ReturnType<ReturnType<Db['prepare']>['get']>>;
type Order = FinanceOrderIdentity & {data: CustomerOrderView};
type StoredIntent = PaymentIntent & {voided: boolean};
type Operation = FinanceOperation & {organization: string; maker: string; checker: string | null; poster: string | null};
type CanSign = (subject: string, role: 'maker' | 'checker' | 'poster', organization: string) => boolean;

const ddl = `
CREATE TABLE IF NOT EXISTS mf_intents(
 id TEXT PRIMARY KEY, order_id TEXT NOT NULL, organization TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount > 0),
 voided INTEGER NOT NULL DEFAULT 0 CHECK(voided IN (0,1))
);
CREATE UNIQUE INDEX IF NOT EXISTS mf_current_intent ON mf_intents(order_id) WHERE voided=0;
CREATE TABLE IF NOT EXISTS mf_captures(
 event_id TEXT PRIMARY KEY, transaction_id TEXT NOT NULL UNIQUE, intent_id TEXT NOT NULL UNIQUE REFERENCES mf_intents(id),
 receipt_ref TEXT NOT NULL UNIQUE, at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS mf_event_aliases(
 event_id TEXT PRIMARY KEY, transaction_id TEXT NOT NULL REFERENCES mf_captures(transaction_id)
);
CREATE TABLE IF NOT EXISTS mf_operations(
 id TEXT PRIMARY KEY, order_id TEXT NOT NULL, organization TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('medical_expense','appointment_expense','settlement','refund','adjustment')),
 amount INTEGER NOT NULL CHECK(amount>0), reference TEXT NOT NULL, reason TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('proposed','approved','rejected','posted')),
 maker TEXT NOT NULL, checker TEXT, poster TEXT, at TEXT NOT NULL, reviewed_at TEXT, posted_at TEXT, posting_ref TEXT UNIQUE,
 CHECK(checker IS NULL OR checker<>maker), CHECK(poster IS NULL OR (poster<>maker AND poster<>checker)),
 CHECK((state='proposed' AND checker IS NULL AND poster IS NULL AND reviewed_at IS NULL AND posted_at IS NULL AND posting_ref IS NULL)
    OR (state IN ('approved','rejected') AND checker IS NOT NULL AND reviewed_at IS NOT NULL AND poster IS NULL AND posted_at IS NULL AND posting_ref IS NULL)
    OR (state='posted' AND checker IS NOT NULL AND poster IS NOT NULL AND reviewed_at IS NOT NULL AND posted_at IS NOT NULL AND posting_ref IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS mf_live_operation ON mf_operations(organization,kind,reference) WHERE state<>'rejected';
CREATE INDEX IF NOT EXISTS mf_order_operations ON mf_operations(order_id,state);
CREATE TABLE IF NOT EXISTS mf_commands(
 actor TEXT NOT NULL, request_key TEXT NOT NULL, fingerprint TEXT NOT NULL, result TEXT NOT NULL,
 PRIMARY KEY(actor,request_key)
);
CREATE TABLE IF NOT EXISTS mf_audit(
 id TEXT PRIMARY KEY, order_id TEXT NOT NULL, action TEXT NOT NULL, reference TEXT NOT NULL, actor TEXT NOT NULL, at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS mf_order_audit ON mf_audit(order_id);
CREATE TRIGGER IF NOT EXISTS mf_audit_no_update BEFORE UPDATE ON mf_audit BEGIN SELECT RAISE(ABORT,'immutable audit'); END;
CREATE TRIGGER IF NOT EXISTS mf_audit_no_delete BEFORE DELETE ON mf_audit BEGIN SELECT RAISE(ABORT,'immutable audit'); END;
CREATE TRIGGER IF NOT EXISTS mf_capture_no_update BEFORE UPDATE ON mf_captures BEGIN SELECT RAISE(ABORT,'immutable capture'); END;
CREATE TRIGGER IF NOT EXISTS mf_capture_no_delete BEFORE DELETE ON mf_captures BEGIN SELECT RAISE(ABORT,'immutable capture'); END;
CREATE TRIGGER IF NOT EXISTS mf_alias_no_update BEFORE UPDATE ON mf_event_aliases BEGIN SELECT RAISE(ABORT,'immutable provider event'); END;
CREATE TRIGGER IF NOT EXISTS mf_alias_no_delete BEFORE DELETE ON mf_event_aliases BEGIN SELECT RAISE(ABORT,'immutable provider event'); END;
`;
const identifier = /^[A-Za-z0-9_.:-]{1,128}$/;
const opaqueEvidence = /^DEMO-[A-Za-z0-9_-]{6,90}$/;
const reasonCode = /^[a-z][a-z0-9_]{2,63}$/;
const maximumMinor = 100_000_000_000;
const memberRoles = ['manager', 'master', 'maker', 'checker', 'poster'];
const iso = (now: number) => new Date(now).toISOString();

function requireCondition(condition: unknown, code = 'invalid_input', status = 400): asserts condition {
  if (!condition) throw new FinanceError(code, status);
}

function assertActor(actor: FinanceActor) {
  requireCondition(actor?.sector === 'medical' && typeof actor.subject === 'string' && identifier.test(actor.subject) &&
    (actor.organization === undefined || identifier.test(actor.organization)) &&
    (actor.role === 'customer' ? !!actor.organization : actor.role === 'partner' || memberRoles.includes(actor.role)), 'forbidden', 403);
}
function exists(db: Db, schema: 'source' | 'main', table: string) {
  return !!db.prepare('SELECT 1 FROM ' + schema + '.sqlite_master WHERE type=\'table\' AND name=?').get(table);
}
function orderFromRow(row: Row): Order {
  const id = String(row.id), data: CustomerOrderView = JSON.parse(String(row.data));
  requireCondition(data.id === id && data.price.currency === 'BDT' && Number.isSafeInteger(data.price.totalMinor) &&
    data.price.totalMinor >= 0, 'not_found', 404);
  return {id, organization: String(row.org), owner: String(row.owner), data};
}
function orderById(db: Db, id: string) {
  const row = exists(db, 'source', 'orders') && db.prepare('SELECT id,org,owner,data FROM source.orders WHERE id=?').get(id);
  requireCondition(row, 'not_found', 404);
  return orderFromRow(row);
}
function scope(actor: FinanceActor, order: Order) {
  requireCondition((!actor.organization || actor.organization === order.organization) &&
    (actor.role !== 'customer' || actor.subject === order.owner), 'not_found', 404);
}
function paymentIntent(row: Row): StoredIntent {
  return {id: String(row.id), orderId: String(row.order_id), organization: String(row.organization),
    amountMinor: Number(row.amount), currency: 'BDT', voided: Number(row.voided) === 1};
}
function intentProjection(intent: StoredIntent): PaymentIntent {
  const {id, orderId, organization, amountMinor, currency} = intent;
  return {id, orderId, organization, amountMinor, currency};
}
function intentById(db: Db, id: string) {
  const row = db.prepare('SELECT * FROM mf_intents WHERE id=?').get(id);
  requireCondition(row, 'not_found', 404);
  return paymentIntent(row);
}
function operation(row: Row): Operation {
  return { id: String(row.id), orderId: String(row.order_id), organization: String(row.organization),
    kind: row.kind as Operation['kind'], amountMinor: Number(row.amount), reference: String(row.reference), reason: String(row.reason),
    state: row.state as Operation['state'], maker: String(row.maker), checker: row.checker as string | null, poster: row.poster as string | null,
    createdAt: String(row.at), reviewedAt: row.reviewed_at as string | null, postedAt: row.posted_at as string | null,
    postingRef: row.posting_ref as string | null};
}
function operationView(row: Operation): FinanceOperation {
  const {id, orderId, kind, amountMinor, reference, reason, state, createdAt, reviewedAt, postedAt, postingRef} = row;
  return {id, orderId, kind, amountMinor, reference, reason, state, createdAt, reviewedAt, postedAt, postingRef};
}
function operationById(db: Db, id: string) {
  const row = db.prepare('SELECT * FROM mf_operations WHERE id=?').get(id);
  requireCondition(row, 'not_found', 404);
  return operation(row);
}
function captureReceipt(db: Db, order: Order): FinanceReceipt | null {
  const captured = db.prepare(`SELECT c.receipt_ref,c.at,i.amount FROM mf_captures c
    JOIN mf_intents i ON i.id=c.intent_id
    JOIN source.verified_receipts r ON r.receipt_ref=c.receipt_ref AND r.order_id=i.order_id
    WHERE i.order_id=? AND i.organization=?`).get(order.id, order.organization);
  return captured ? {receiptRef: String(captured.receipt_ref), orderId: order.id,
    amountMinor: Number(captured.amount), currency: 'BDT', issuedAt: String(captured.at)} : null;
}
function totals(db: Db, order: Order) {
  const receipt = captureReceipt(db, order);
  const recorded = db.prepare('SELECT receipt_ref FROM source.verified_receipts WHERE order_id=?').get(order.id);
  const grossReceived = receipt?.amountMinor ?? (recorded && order.data.paymentStatus === 'verified' ? order.data.price.totalMinor : 0);
  const posted = db.prepare(`SELECT kind,SUM(amount) AS amount FROM mf_operations
    WHERE order_id=? AND state='posted' GROUP BY kind`).all(order.id);
  const amounts = new Map(posted.map(row => [String(row.kind),Number(row.amount)]));
  const refundedMinor = amounts.get('refund') ?? 0;
  const creditedMinor = amounts.get('adjustment') ?? 0;
  const billedMinor = order.data.price.totalMinor - creditedMinor - refundedMinor;
  const receivedMinor = grossReceived - refundedMinor;
  requireCondition(Number.isSafeInteger(billedMinor) && Number.isSafeInteger(receivedMinor) && billedMinor >= receivedMinor &&
    receivedMinor >= 0, 'finance_state_conflict', 409);
  return {receipt, billedMinor, receivedMinor, refundedMinor, creditedMinor, outstandingMinor: billedMinor-receivedMinor,
    medicalExpenseMinor: amounts.get('medical_expense') ?? 0, appointmentExpenseMinor: amounts.get('appointment_expense') ?? 0};
}
function projectOrder(db: Db, order: Order, customer: boolean): FinanceOrder {
  const {price, paymentChoice} = order.data;
  const aggregate = totals(db, order);
  const {medicalExpenseMinor, appointmentExpenseMinor} = aggregate;
  return {orderId: order.id, ...(customer ? {} : {organization: order.organization}), priceVersion: price.version, currency: 'BDT',
    packageMinor: price.totalMinor, estimatedMedicalMinor: price.estimatedMedicalMinor, estimatedAppointmentMinor: price.estimatedAppointmentMinor,
    estimatedServiceRevenueMinor: price.grossServiceRevenueMinor, ...aggregate, paymentChoice,
    medicalExpenseMinor: customer ? 0 : medicalExpenseMinor, appointmentExpenseMinor: customer ? 0 : appointmentExpenseMinor,
    paymentStatus: order.data.paymentStatus};
}

function payableFor(db: Db, order: Order): (FinancePayable & {partnerId: string}) | null {
  const row = db.prepare('SELECT order_id,task_id,ref,data FROM ma_payables WHERE order_id=?').get(order.id);
  if (!row) return null;
  const evidence: DocumentCollectionPayable = JSON.parse(String(row.data));
  requireCondition(evidence.organizationId === order.organization && evidence.orderId === order.id && evidence.taskId === row.task_id &&
    evidence.taskId === 'DOC-'+order.id && evidence.currency === 'BDT' && evidence.purpose === 'medical_document_collection' &&
    Number.isSafeInteger(evidence.amountMinor) && evidence.amountMinor >= 0 && evidence.amountMinor <= maximumCollectionFeeMinor,
    'finance_state_conflict', 409);
  const settled = db.prepare(`SELECT 1 FROM mf_operations WHERE order_id=? AND kind='settlement' AND reference=? AND state='posted'`)
    .get(order.id, String(row.ref));
  const hold = exists(db, 'main', 'md_adjustment') && db.prepare('SELECT 1 FROM md_adjustment WHERE ord=? AND payable_ref=?')
    .get(order.id, String(row.ref));
  return {orderId: order.id, taskId: evidence.taskId, partnerId: evidence.partnerId, reference: String(row.ref), amountMinor: evidence.amountMinor,
    currency:'BDT', state: settled ? 'settled' : hold ? 'on_hold' : evidence.amountMinor === 0 ? 'no_fee' : 'payable'};
}
function projectPayable(payable: FinancePayable): FinancePayable {
  const {orderId,taskId,reference,amountMinor,currency,state} = payable;
  return {orderId,taskId,reference,amountMinor,currency,state};
}
function payableAssignment(db: Db, now: number, order: Order, partnerId: string) {
  const job = db.prepare('SELECT data FROM ma_jobs WHERE order_id=?').get(order.id);
  const offerId = job && JSON.parse(String(job.data)).offerId;
  if (typeof offerId !== 'string') return null;
  const context = assignmentDocumentContext(db, offerId, now);
  return context.organization === order.organization && context.partner === partnerId &&
    context.latest && context.eligible && (context.active || context.closed) ? context : null;
}

function audit(db: Db, order: Order, action: string, reference: string, actor: string, at: string) {
  const id = randomUUID();
  db.prepare('INSERT INTO mf_audit VALUES(?,?,?,?,?,?)').run(id, order.id, action, reference, actor, at);
  return id;
}
function command(db: Db, actor: FinanceActor, key: string, payload: unknown, work: () => string) {
  requireCondition(validRequestKey(key));
  const fingerprint = JSON.stringify(payload);
  const prior = db.prepare('SELECT fingerprint,result FROM mf_commands WHERE actor=? AND request_key=?').get(actor.subject, key);
  if (prior) {
    requireCondition(prior.fingerprint === fingerprint, 'retry_conflict', 409);
    return String(prior.result);
  }
  const result = work();
  db.prepare('INSERT INTO mf_commands VALUES(?,?,?,?)').run(actor.subject, key, fingerprint, result);
  return result;
}

function validateOperation(db: Db, now: number, order: Order, proposal: FinanceProposal) {
  const {kind, amountMinor, reference} = proposal;
  if (kind === 'settlement') {
    const payable = payableFor(db, order);
    requireCondition(payable && payable.reference === reference && payable.amountMinor === amountMinor && payable.state === 'payable' &&
      payableAssignment(db, now, order, payable.partnerId)?.closed,
      'payable_unavailable', 409);
    return;
  }
  const current = totals(db, order);
  if (kind === 'refund') {
    requireCondition(current.receipt && current.receipt.receiptRef === reference && amountMinor <= current.receivedMinor,
      'refund_unavailable', 409);
    return;
  }
  if (kind === 'adjustment') {
    requireCondition(amountMinor <= current.outstandingMinor, 'adjustment_unavailable', 409);
    return;
  }
  const posted = kind === 'medical_expense' ? current.medicalExpenseMinor : current.appointmentExpenseMinor;
  requireCondition(posted + amountMinor <= maximumMinor, 'expense_unavailable', 409);
}

export function createMedicalFinanceStore(directory: string, clock: () => number = Date.now) {
  const tx = <T>(write: boolean, work: (db: Db, now: number) => T) => assignmentTransaction(directory, clock, write, (db, now) => {
    // SQLite's super-journal makes the attached receipt and assignment files
    // crash-atomic only with rollback journaling in both persistent databases.
    if (write) requireCondition(db.prepare('PRAGMA main.journal_mode').get()?.journal_mode === 'delete' &&
      db.prepare('PRAGMA source.journal_mode').get()?.journal_mode === 'delete', 'finance_storage_unavailable', 503);
    return work(db, now);
  }, ddl);
  return {
    view(actor: FinanceActor): FinanceView {
      assertActor(actor);
      return tx(false, (db, now) => {
        const result: FinanceView = {role:actor.role, orders:[], payables:[], requests:[], audit:[]};
        if (!exists(db, 'source', 'orders')) return result;
        const sql = 'SELECT id,org,owner,data FROM source.orders';
        const rows = actor.role === 'customer'
          ? db.prepare(sql + ' WHERE org=? AND owner=? ORDER BY rowid DESC').all(actor.organization!, actor.subject)
          : actor.organization ? db.prepare(sql + ' WHERE org=? ORDER BY rowid DESC').all(actor.organization)
          : db.prepare(sql + ' ORDER BY rowid DESC').all();
        for (const row of rows) {
          const order = orderFromRow(row);
          if (actor.role === 'partner') {
            const payable = payableFor(db, order);
            if (payable && payableAssignment(db, now, order, payable.partnerId)?.partnerSubject === actor.subject) result.payables.push(projectPayable(payable));
            continue;
          }
          result.orders.push(projectOrder(db, order, actor.role === 'customer'));
          if (actor.role === 'customer') continue;
          const payable = payableFor(db, order);
          if (payable) result.payables.push(projectPayable(payable));
          result.requests.push(...db.prepare('SELECT * FROM mf_operations WHERE order_id=? ORDER BY rowid DESC').all(order.id)
            .map(row => operationView(operation(row))));
          result.audit.push(...db.prepare('SELECT id,order_id,action,reference,actor,at FROM mf_audit WHERE order_id=? ORDER BY rowid DESC').all(order.id)
            .map((row): FinanceAudit => ({ id:String(row.id), orderId:String(row.order_id), action:String(row.action),
              reference:String(row.reference), actor:String(row.actor), at:String(row.at) })));
        }
        return result;
      });
    },
    openPayment(actor: FinanceActor, orderId: string, key: string): PaymentIntent {
      assertActor(actor);
      requireCondition(actor.role === 'customer', 'forbidden', 403);
      return tx(true, (db,now) => {
        const order = orderById(db, orderId);
        scope(actor, order);
        const id = command(db, actor, key, ['payment.open', orderId], () => {
          const amount = totals(db, order).outstandingMinor;
          requireCondition(amount > 0 && amount <= maximumMinor, 'payment_unavailable', 409);
          const existing = db.prepare('SELECT id FROM mf_intents WHERE order_id=? AND voided=0').get(orderId);
          if (order.data.paymentChoice !== 'pay_now') {
            db.prepare('UPDATE source.orders SET data=? WHERE id=?').run(JSON.stringify({...order.data, paymentChoice:'pay_now', updatedAt:iso(now)}),orderId);
            audit(db, order, 'payment_choice_pay_now', orderId, actor.subject, iso(now));
          }
          if (existing) return String(existing.id);
          const ref = 'INTENT-' + randomUUID();
          db.prepare('INSERT INTO mf_intents(id,order_id,organization,amount) VALUES(?,?,?,?)').run(ref, orderId, order.organization, amount);
          audit(db, order, 'payment_intent_opened', ref, actor.subject, iso(now));
          return ref;
        });
        const stored = intentById(db, id);
        requireCondition(!stored.voided, 'payment_unavailable', 409);
        return intentProjection(stored);
      });
    },
    getPaymentIntent(actor: FinanceActor, intentId: string): PaymentIntent {
      assertActor(actor);
      requireCondition(actor.role === 'customer', 'forbidden', 403);
      return tx(false, db => {
        const intent = intentById(db, intentId);
        scope(actor, orderById(db, intent.orderId));
        requireCondition(!intent.voided, 'payment_unavailable', 409);
        return intentProjection(intent);
      });
    },
    capturePayment(evidence: VerifiedSandboxEvidence): FinanceReceipt {
      return tx(true, (db, now) => {
        const intent = intentById(db, evidence.intentId), order = orderById(db, intent.orderId);
        requireCondition(!intent.voided && order.organization === intent.organization && evidence.organization === intent.organization &&
          evidence.orderId === intent.orderId && evidence.amountMinor === intent.amountMinor && evidence.currency === intent.currency,
          'payment_evidence_mismatch', 409);
        const prior = db.prepare('SELECT * FROM mf_captures WHERE event_id=? OR transaction_id=? OR intent_id=?')
          .all(evidence.eventId, evidence.transactionId, intent.id);
        if (prior.length) {
          requireCondition(prior.length === 1 && prior[0].transaction_id === evidence.transactionId && prior[0].intent_id === intent.id,
            'retry_conflict', 409);
          const receipt = captureReceipt(db, order);
          requireCondition(receipt, 'finance_state_conflict', 409);
          // Preserve every accepted event ID, including alternate delivery IDs.
          // Without this binding a retried alias could later target another order.
          const alias = db.prepare('SELECT transaction_id FROM mf_event_aliases WHERE event_id=?').get(evidence.eventId);
          requireCondition(!alias || alias.transaction_id === evidence.transactionId, 'retry_conflict', 409);
          db.prepare('INSERT OR IGNORE INTO mf_event_aliases VALUES(?,?)').run(evidence.eventId, evidence.transactionId);
          return receipt;
        }
        const alias = db.prepare('SELECT 1 FROM mf_event_aliases WHERE event_id=?').get(evidence.eventId);
        requireCondition(!alias && totals(db, order).outstandingMinor === intent.amountMinor, 'payment_unavailable', 409);
        const at = iso(now), receipt = recordLocalCentralReceipt(db, intent, at);
        db.prepare('INSERT INTO mf_captures VALUES(?,?,?,?,?)')
          .run(evidence.eventId, evidence.transactionId, intent.id, receipt.receiptRef, at);
        db.prepare('INSERT INTO mf_event_aliases VALUES(?,?)').run(evidence.eventId, evidence.transactionId);
        db.prepare('UPDATE source.orders SET data=? WHERE id=?')
          .run(JSON.stringify({...order.data, paymentStatus:'verified', updatedAt:at}), order.id);
        const event = audit(db, order, 'payment_verified', receipt.receiptRef, 'sandbox_payment_provider', at);
        appendLocalCentralNotice(db, order, event, 'payment_verified', at);
        return receipt;
      });
    },
    propose(actor: FinanceActor, input: FinanceProposal, key: string): FinanceOperation {
      assertActor(actor);
      requireCondition(actor.role === 'maker', 'forbidden', 403);
      const {kind,orderId,amountMinor,reference,reason} = input;
      requireCondition(financeKinds.includes(kind) && Number.isSafeInteger(amountMinor) && amountMinor>0 && amountMinor<=maximumMinor &&
        typeof reason === 'string' && reasonCode.test(reason) && typeof reference === 'string' &&
        (kind === 'settlement' ? /^PAYABLE-[0-9a-f-]{36}$/.test(reference) : opaqueEvidence.test(reference)));
      return tx(true, (db,now) => {
        const order = orderById(db, orderId);
        scope(actor, order);
        const id = command(db, actor, key, ['operation.propose',orderId,kind,amountMinor,reference,reason], () => {
          validateOperation(db, now, order, input);
          requireCondition(!db.prepare(`SELECT 1 FROM mf_operations WHERE organization=? AND kind=? AND reference=? AND state<>'rejected'`)
            .get(order.organization,kind,reference), 'duplicate_operation', 409);
          const ref = 'FIN-' + randomUUID(), at = iso(now);
          db.prepare("INSERT INTO mf_operations(id,order_id,organization,kind,amount,reference,reason,state,maker,at) VALUES(?,?,?,?,?,?,?,'proposed',?,?)")
            .run(ref,orderId,order.organization,kind,amountMinor,reference,reason,actor.subject,at);
          audit(db,order,kind+'_proposed',ref,actor.subject,at);
          return ref;
        });
        return operationView(operationById(db,id));
      });
    },
    decide(actor: FinanceActor, id: string, decision: FinanceDecision, key: string, canSign: CanSign): FinanceOperation {
      assertActor(actor);
      requireCondition((decision === 'post' && actor.role === 'poster') ||
        ((decision === 'approve' || decision === 'reject') && actor.role === 'checker'), 'forbidden', 403);
      return tx(true,(db,now) => {
        const item = operationById(db,id), order = orderById(db,item.orderId);
        scope(actor,order);
        requireCondition(item.organization === order.organization && actor.subject !== item.maker, 'forbidden', 403);
        requireCondition(canSign(actor.subject,decision === 'post' ? 'poster' : 'checker',order.organization), 'forbidden', 403);
        command(db,actor,key,['operation.decide',id,decision],() => {
          const at = iso(now);
          if (decision !== 'post') {
            requireCondition(item.state === 'proposed', 'operation_state_conflict', 409);
            requireCondition(canSign(item.maker,'maker',order.organization), 'signer_unavailable', 409);
            const state = decision === 'approve' ? 'approved' : 'rejected';
            db.prepare('UPDATE mf_operations SET state=?,checker=?,reviewed_at=? WHERE id=?').run(state,actor.subject,at,id);
            audit(db,order,item.kind+'_'+state,id,actor.subject,at);
            return id;
          }
          requireCondition(item.state === 'approved' && item.checker, 'operation_state_conflict', 409);
          requireCondition(actor.subject !== item.checker, 'forbidden', 403);
          requireCondition(canSign(item.maker,'maker',order.organization) && canSign(item.checker,'checker',order.organization),
            'signer_unavailable', 409);
          validateOperation(db,now,order,item);
          const postingRef = localCentralPostingReference(item.kind);
          db.prepare("UPDATE mf_operations SET state='posted',poster=?,posted_at=?,posting_ref=? WHERE id=?").run(actor.subject,at,postingRef,id);
          const event = audit(db,order,item.kind+'_posted',postingRef,actor.subject,at);
          if (item.kind === 'refund') appendLocalCentralNotice(db,order,event,'payment_refunded',at);
          if (item.kind === 'adjustment') {
            db.prepare('UPDATE mf_intents SET voided=1 WHERE order_id=? AND voided=0').run(order.id);
            appendLocalCentralNotice(db,order,event,'balance_adjusted',at);
          }
          if (item.kind === 'settlement') {
            const job = db.prepare('SELECT data FROM ma_jobs WHERE order_id=?').get(order.id);
            const offerId = job && JSON.parse(String(job.data)).offerId;
            requireCondition(typeof offerId === 'string', 'payable_unavailable', 409);
            const notice = {orderId:order.id,assignmentId:offerId,kind:'partner_settlement_posted', sourceEventId:event,
              channel:'official_meta_whatsapp',status:'local_only',portalPath:'/medical/finance/partner'};
            db.prepare('INSERT INTO ma_outbox VALUES(?,?,?,?,?)').run(event,order.id,offerId,notice.kind,JSON.stringify(notice));
          }
          return id;
        });
        return operationView(operationById(db,id));
      });
    },
  };
}

export function medicalFinanceStore() {
  requireCondition(process.env.NODE_ENV === 'development' && process.env.APP_ENV === 'localqa' &&
    process.env.PROBASHLINK_LOCAL_READ_ONLY === 'true' && process.env.PL_MEDICAL_LOCAL_PREVIEW === '1', 'not_found', 404);
  return createMedicalFinanceStore(customerPreviewDirectory());
}
