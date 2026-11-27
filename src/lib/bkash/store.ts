import 'server-only';
import {createHash, randomBytes, randomUUID} from 'node:crypto';
import {join} from 'node:path';
import type {SupabaseClient} from '@supabase/supabase-js';
import {customerPreviewDirectory} from '@/lib/medical/customer-order-directory';
import {AccessError} from '@/lib/security/access';
import {bkashLinkHours, isBkashStatus, type BkashIntent, type BkashStatus, type CreateIntentInput} from './model';

// The intent ledger behind the bKash flow. Two implementations share one interface:
//  - `hostedIntentStore`: the Supabase RPC `bkash_payment_action` over app_private.bkash_payments (migration
//    20261127150000_bkash_payments.sql); the client's own session authorizes staff actions, the service role runs
//    the callback.
//  - `localIntentStore`: a disposable SQLite file for the localhost preview, where every hosted write is blocked.
// The link token is random and only its SHA-256 is stored; the customer URL carries the clear token once.
export type IntentStore = {
  create(input: CreateIntentInput & {createdBy: string}): Promise<{intent: BkashIntent; token: string}>;
  byToken(token: string): Promise<BkashIntent | null>;
  byId(company: string, id: string): Promise<BkashIntent | null>;
  byPaymentId(paymentId: string): Promise<BkashIntent | null>;
  list(company: string, limit?: number): Promise<BkashIntent[]>;
  /** Attach the bKash paymentID when the checkout is created; refuses if another checkout is already open or the intent is closed. */
  checkoutCreated(id: string, paymentId: string): Promise<BkashIntent>;
  /** Final states. `paid` requires the trxID and the exact amount; a repeat with the same trxID is idempotent. */
  settle(id: string, result: {status: 'paid'; trxId: string; amountMinor: number; payerReference: string | null; paidAt: string} | {status: 'failed' | 'cancelled' | 'expired'; reason: string | null}): Promise<BkashIntent>;
  receiptLinked(id: string, receiptRef: string): Promise<void>;
  event(id: string | null, kind: string, detail: Record<string, unknown>): Promise<void>;
};
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
export const newToken = () => randomBytes(32).toString('hex');

type Row = Record<string, unknown>;
type Statement = {get(...params: unknown[]): Row | undefined; run(...params: unknown[]): unknown; all(...params: unknown[]): Row[]};
type Database = {exec(sql: string): void; prepare(sql: string): Statement; close(): void};
const ddl = `
CREATE TABLE IF NOT EXISTS intents(id TEXT PRIMARY KEY, company TEXT NOT NULL, purpose TEXT NOT NULL, customer_name TEXT NOT NULL, passport_no TEXT, mobile TEXT,
  amount_minor INTEGER NOT NULL, status TEXT NOT NULL, payment_id TEXT UNIQUE, trx_id TEXT UNIQUE, payer_reference TEXT, receipt_ref TEXT, note TEXT, token_hash TEXT NOT NULL UNIQUE,
  created_by TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, expires_at TEXT NOT NULL, paid_at TEXT);
CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY AUTOINCREMENT, intent_id TEXT, kind TEXT NOT NULL, detail TEXT NOT NULL, at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS receipts(id INTEGER PRIMARY KEY AUTOINCREMENT, intent_id TEXT NOT NULL UNIQUE, voucher_no TEXT NOT NULL, company TEXT NOT NULL, customer_name TEXT NOT NULL,
  passport_no TEXT, method TEXT NOT NULL, purpose TEXT NOT NULL, amount_minor INTEGER NOT NULL, trx_id TEXT NOT NULL, created_at TEXT NOT NULL);
`;
function rowToIntent(r: Row): BkashIntent {
  return {id: String(r.id), company: r.company as BkashIntent['company'], purpose: r.purpose as BkashIntent['purpose'], customerName: String(r.customer_name), passportNo: (r.passport_no as string | null) ?? null,
    mobile: (r.mobile as string | null) ?? null, amountMinor: Number(r.amount_minor), currency: 'BDT', status: r.status as BkashStatus, paymentId: (r.payment_id as string | null) ?? null,
    trxId: (r.trx_id as string | null) ?? null, payerReference: (r.payer_reference as string | null) ?? null, receiptRef: (r.receipt_ref as string | null) ?? null, note: (r.note as string | null) ?? null,
    createdBy: String(r.created_by), createdAt: String(r.created_at), updatedAt: String(r.updated_at), expiresAt: String(r.expires_at), paidAt: (r.paid_at as string | null) ?? null};
}
/** A failed or cancelled intent may be retried with a new bKash payment; paid and expired are final. */
const closed: readonly BkashStatus[] = ['paid', 'expired'];

export function localIntentStore(file = join(customerPreviewDirectory(), 'bkash-intents.sqlite')): IntentStore & {receipts(company: string): Row[]} {
  function access<T>(work: (db: Database) => T): T {
    const sqlite = process.getBuiltinModule('node:sqlite') as {DatabaseSync: new (path: string) => Database} | undefined;
    if (!sqlite) throw new AccessError(503, 'LOCAL_PREVIEW_UNAVAILABLE');
    const db = new sqlite.DatabaseSync(file);
    try {db.exec('PRAGMA busy_timeout=5000'); db.exec(ddl); db.exec('BEGIN IMMEDIATE'); const r = work(db); db.exec('COMMIT'); return r;}
    catch (error) {try {db.exec('ROLLBACK');} catch {/* nothing open */} throw error;}
    finally {db.close();}
  }
  const now = () => new Date().toISOString();
  const get = (db: Database, id: string) => {const r = db.prepare('SELECT * FROM intents WHERE id=?').get(id); if (!r) throw new AccessError(404, 'PAYMENT_NOT_FOUND'); return r;};
  const log = (db: Database, id: string | null, kind: string, detail: Record<string, unknown>) => db.prepare('INSERT INTO events(intent_id,kind,detail,at) VALUES(?,?,?,?)').run(id, kind, JSON.stringify(detail), now());
  return {
    async create(input) {
      const id = randomUUID(), token = newToken(), at = now(), expires = new Date(Date.now() + bkashLinkHours * 3600_000).toISOString();
      access(db => {
        db.prepare('INSERT INTO intents(id,company,purpose,customer_name,passport_no,mobile,amount_minor,status,note,token_hash,created_by,created_at,updated_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
          .run(id, input.company, input.purpose, input.customerName, input.passportNo, input.mobile, input.amountMinor, 'created', input.note, hashToken(token), input.createdBy, at, at, expires);
        log(db, id, 'intent.created', {amountMinor: input.amountMinor, purpose: input.purpose});
      });
      return {intent: rowToIntent(access(db => get(db, id))), token};
    },
    async byToken(token) {const r = access(db => db.prepare('SELECT * FROM intents WHERE token_hash=?').get(hashToken(token))); return r ? rowToIntent(r) : null;},
    async byId(company, id) {const r = access(db => db.prepare('SELECT * FROM intents WHERE id=? AND company=?').get(id, company)); return r ? rowToIntent(r) : null;},
    async byPaymentId(paymentId) {const r = access(db => db.prepare('SELECT * FROM intents WHERE payment_id=?').get(paymentId)); return r ? rowToIntent(r) : null;},
    async list(company, limit = 100) {return access(db => db.prepare('SELECT * FROM intents WHERE company=? ORDER BY created_at DESC LIMIT ?').all(company, limit)).map(rowToIntent);},
    async checkoutCreated(id, paymentId) {
      return rowToIntent(access(db => {
        const r = get(db, id);
        if (closed.includes(r.status as BkashStatus)) throw new AccessError(409, 'PAYMENT_CLOSED');
        if (String(r.expires_at) < now()) throw new AccessError(410, 'PAYMENT_LINK_EXPIRED');
        db.prepare("UPDATE intents SET status='checkout_created',payment_id=?,updated_at=? WHERE id=?").run(paymentId, now(), id);
        log(db, id, 'checkout.created', {paymentId, previousPaymentId: r.payment_id ?? null});
        return get(db, id);
      }));
    },
    async settle(id, result) {
      return rowToIntent(access(db => {
        const r = get(db, id);
        if (result.status === 'paid') {
          if (r.status === 'paid') {if (r.trx_id === result.trxId) return r; throw new AccessError(409, 'PAYMENT_ALREADY_SETTLED');}
          if (Number(r.amount_minor) !== result.amountMinor) throw new AccessError(409, 'PAYMENT_AMOUNT_MISMATCH');
          db.prepare("UPDATE intents SET status='paid',trx_id=?,payer_reference=?,paid_at=?,updated_at=? WHERE id=?").run(result.trxId, result.payerReference, result.paidAt, now(), id);
          log(db, id, 'payment.paid', {trxId: result.trxId, amountMinor: result.amountMinor});
        } else {
          if (r.status === 'paid') throw new AccessError(409, 'PAYMENT_ALREADY_SETTLED');
          db.prepare('UPDATE intents SET status=?,updated_at=? WHERE id=?').run(result.status, now(), id);
          log(db, id, 'payment.' + result.status, {reason: result.reason});
        }
        return get(db, id);
      }));
    },
    async receiptLinked(id, receiptRef) {access(db => {db.prepare('UPDATE intents SET receipt_ref=?,updated_at=? WHERE id=?').run(receiptRef, now(), id); log(db, id, 'receipt.linked', {receiptRef});});},
    async event(id, kind, detail) {access(db => log(db, id, kind, detail));},
    receipts(company) {return access(db => db.prepare('SELECT * FROM receipts WHERE company=? ORDER BY id DESC LIMIT 200').all(company));},
  };
}
/** Local preview receipt: the same fields the hosted `money_receipts` row carries. */
export function localReceipt(file: string | undefined, intent: BkashIntent): string {
  const store = localIntentStore(file) as unknown as {receipts(company: string): Row[]};
  const sqlite = process.getBuiltinModule('node:sqlite') as {DatabaseSync: new (path: string) => Database};
  const db = new sqlite.DatabaseSync(file ?? join(customerPreviewDirectory(), 'bkash-intents.sqlite'));
  try {
    db.exec(ddl); db.exec('BEGIN IMMEDIATE');
    const existing = db.prepare('SELECT voucher_no FROM receipts WHERE intent_id=?').get(intent.id);
    if (existing) {db.exec('COMMIT'); return String(existing.voucher_no);}
    const n = Number(db.prepare('SELECT count(*) n FROM receipts').get()?.n ?? 0) + 1;
    const voucher = 'BK-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + String(n).padStart(4, '0');
    db.prepare('INSERT INTO receipts(intent_id,voucher_no,company,customer_name,passport_no,method,purpose,amount_minor,trx_id,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)')
      .run(intent.id, voucher, intent.company, intent.customerName, intent.passportNo, 'bKash', intent.purpose, intent.amountMinor, intent.trxId, new Date().toISOString());
    db.exec('COMMIT');
    void store;
    return voucher;
  } catch (error) {try {db.exec('ROLLBACK');} catch {/* nothing open */} throw error;} finally {db.close();}
}

/** Hosted store: every call is one RPC; the database enforces the state machine and company isolation. */
export function hostedIntentStore(client: SupabaseClient, company: string, role: string | null = null): IntentStore {
  async function action<T>(name: string, payload: Record<string, unknown>): Promise<T> {
    const {data, error} = await client.rpc('bkash_payment_action', {p_action: name, p_role: role, p_company: company, p_payload: payload});
    if (error) {
      const code = error.message?.match(/^[A-Z_]{4,60}$/) ? error.message : null;
      throw new AccessError(error.code === '42501' ? 403 : error.code === 'P0002' ? 404 : error.code === 'P0001' && code ? (code.endsWith('_MISMATCH') || code.endsWith('_CLOSED') || code.endsWith('_SETTLED') ? 409 : code.endsWith('_EXPIRED') ? 410 : 400) : 503,
        code ?? (error.code === '42501' ? 'BKASH_ACCESS_DENIED' : 'BKASH_LEDGER_UNAVAILABLE'));
    }
    return data as T;
  }
  const intent = (v: unknown): BkashIntent => {
    const r = v as Row | null;
    if (!r || !isBkashStatus(r.status)) throw new AccessError(503, 'BKASH_LEDGER_INVALID');
    return rowToIntent(r);
  };
  return {
    async create(input) {const token = newToken(); const r = await action<Row>('create', {...input, tokenHash: hashToken(token)}); return {intent: intent(r), token};},
    async byToken(token) {const r = await action<Row | null>('by_token', {tokenHash: hashToken(token)}); return r ? intent(r) : null;},
    async byId(_company, id) {const r = await action<Row | null>('by_id', {id}); return r ? intent(r) : null;},
    async byPaymentId(paymentId) {const r = await action<Row | null>('by_payment_id', {paymentId}); return r ? intent(r) : null;},
    async list(_company, limit = 100) {const rows = await action<Row[]>('list', {limit}); return (rows ?? []).map(intent);},
    async checkoutCreated(id, paymentId) {return intent(await action<Row>('checkout_created', {id, paymentId}));},
    async settle(id, result) {return intent(await action<Row>('settle', {id, ...result}));},
    async receiptLinked(id, receiptRef) {await action('receipt_linked', {id, receiptRef});},
    async event(id, kind, detail) {await action('event', {id, kind, detail});},
  };
}
