import 'server-only';
import {randomBytes} from 'node:crypto';
import {join} from 'node:path';
import {customerPreviewDirectory} from '@/lib/medical/customer-order-directory';
import {BkashProviderError, type CreatePaymentInput, type CreatedPayment, type ExecutedPayment} from './provider';
import {minorToTaka} from './model';

// Local stand-in for the bKash Tokenized Checkout API (BKASH_MODE=simulator, development only). It keeps the same
// request/response contract as `provider.ts` so `server.ts` runs the identical code path: create → customer page →
// callback → execute. The "hosted page" is /pay/bkash-simulator/[paymentID], where the tester chooses success, cancel
// or failure. Nothing here contacts bKash. Rows live in a disposable SQLite file next to the Medical preview data.
type Row = Record<string, unknown>;
type Statement = {get(...params: unknown[]): Row | undefined; run(...params: unknown[]): unknown; all(...params: unknown[]): Row[]};
type Database = {exec(sql: string): void; prepare(sql: string): Statement; close(): void};
const ddl = `
CREATE TABLE IF NOT EXISTS sim_payments(payment_id TEXT PRIMARY KEY, invoice TEXT NOT NULL, payer_reference TEXT NOT NULL, amount_minor INTEGER NOT NULL,
  callback_url TEXT NOT NULL, status TEXT NOT NULL, trx_id TEXT, customer_msisdn TEXT, created_at TEXT NOT NULL, executed_at TEXT);
`;
export function bkashSimulator(file = join(customerPreviewDirectory(), 'bkash-simulator.sqlite')) {
  function access<T>(work: (db: Database) => T): T {
    const sqlite = process.getBuiltinModule('node:sqlite') as {DatabaseSync: new (path: string) => Database} | undefined;
    if (!sqlite) throw new BkashProviderError('BKASH_SIMULATOR_UNAVAILABLE');
    const db = new sqlite.DatabaseSync(file);
    try {db.exec('PRAGMA busy_timeout=5000'); db.exec(ddl); db.exec('BEGIN IMMEDIATE'); const r = work(db); db.exec('COMMIT'); return r;}
    catch (error) {try {db.exec('ROLLBACK');} catch {/* nothing open */} throw error;}
    finally {db.close();}
  }
  const now = () => new Date().toISOString();
  const id = (bytes: number) => randomBytes(bytes).toString('hex').toUpperCase().slice(0, bytes);
  return {
    async createPayment(input: CreatePaymentInput): Promise<CreatedPayment> {
      const paymentId = 'TR' + id(12) + Date.now().toString(36).toUpperCase();
      access(db => db.prepare('INSERT INTO sim_payments(payment_id,invoice,payer_reference,amount_minor,callback_url,status,created_at) VALUES(?,?,?,?,?,?,?)')
        .run(paymentId, input.invoice, input.payerReference, input.amountMinor, input.callbackUrl, 'Initiated', now()));
      return {paymentId, bkashUrl: '/pay/bkash-simulator/' + paymentId};
    },
    /** What the simulated bKash page shows the tester. */
    page(paymentId: string) {
      const row = access(db => db.prepare('SELECT * FROM sim_payments WHERE payment_id=?').get(paymentId));
      if (!row) return null;
      return {paymentId, amount: minorToTaka(Number(row.amount_minor)), invoice: String(row.invoice), payerReference: String(row.payer_reference), status: String(row.status), callbackUrl: String(row.callback_url)};
    },
    /** The tester's choice on the simulated page. Returns where the "bKash page" redirects the customer. */
    decide(paymentId: string, outcome: 'success' | 'cancel' | 'failure', msisdn: string | null) {
      return access(db => {
        const row = db.prepare('SELECT status,callback_url FROM sim_payments WHERE payment_id=?').get(paymentId);
        if (!row) throw new BkashProviderError('BKASH_SIMULATOR_PAYMENT_UNKNOWN');
        if (row.status !== 'Initiated') throw new BkashProviderError('BKASH_SIMULATOR_PAYMENT_CLOSED');
        // bKash marks the customer's decision but only `execute` finalises it; `authorized` mirrors that gap.
        db.prepare('UPDATE sim_payments SET status=?,customer_msisdn=? WHERE payment_id=?').run(outcome === 'success' ? 'authorized' : outcome === 'cancel' ? 'Cancelled' : 'Failed', msisdn, paymentId);
        const url = new URL(String(row.callback_url));
        url.searchParams.set('paymentID', paymentId); url.searchParams.set('status', outcome);
        return url.href;
      });
    },
    async executePayment(paymentId: string): Promise<ExecutedPayment> {
      return access(db => {
        const row = db.prepare('SELECT * FROM sim_payments WHERE payment_id=?').get(paymentId);
        if (!row) throw new BkashProviderError('BKASH_UNAVAILABLE', 404, '2008');
        if (row.status === 'Completed') return {completed: false, paymentId, status: 'Failed', providerCode: '2062'};
        if (row.status === 'authorized') {
          const trxId = id(10);
          db.prepare("UPDATE sim_payments SET status='Completed',trx_id=?,executed_at=? WHERE payment_id=?").run(trxId, now(), paymentId);
          return {completed: true, paymentId, trxId, amountMinor: Number(row.amount_minor), invoice: String(row.invoice), payerReference: String(row.payer_reference), paymentExecuteTime: now()};
        }
        return {completed: false, paymentId, status: row.status === 'Cancelled' ? 'Cancelled' : row.status === 'Failed' ? 'Failed' : 'Initiated', providerCode: row.status === 'Cancelled' ? '2056' : null};
      });
    },
    async queryPayment(paymentId: string): Promise<ExecutedPayment> {
      const row = access(db => db.prepare('SELECT * FROM sim_payments WHERE payment_id=?').get(paymentId));
      if (!row) throw new BkashProviderError('BKASH_UNAVAILABLE', 404, '2008');
      if (row.status === 'Completed') return {completed: true, paymentId, trxId: String(row.trx_id), amountMinor: Number(row.amount_minor), invoice: String(row.invoice), payerReference: String(row.payer_reference), paymentExecuteTime: String(row.executed_at)};
      return {completed: false, paymentId, status: row.status === 'Cancelled' ? 'Cancelled' : row.status === 'Failed' ? 'Failed' : 'Initiated', providerCode: null};
    },
  };
}
