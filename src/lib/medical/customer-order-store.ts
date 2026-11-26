import 'server-only';
import {createHash, randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {createCustomerNotice, type CustomerNoticeKind} from './customer-events';
import {customerPreviewDirectory} from './customer-order-directory';
import {localCustomerPriceConfiguration} from './customer-pricing';
import {
  assignmentSearchPlan, getCustomerOffer, OrderError, priceForTier, supportCategories, validRequestKey, validateCustomerDraft, validateOrderInput,
  type CustomerDraft, type CustomerOrderView, type CustomerOwner, type CustomerPriceConfiguration,
  type CustomerSupport, type PaymentChoice, type SupportCategory,
} from './customer-order';
export {OrderError} from './customer-order';

type Row = Record<string, string>;
type Param = string | number | null;
type Database = {
  exec(sql: string): void; close(): void;
  prepare(sql: string): {
    get(...params: Param[]): Row | undefined; all(...params: Param[]): Row[]; run(...params: Param[]): unknown;
  };
};
const ddl = `
 CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY, org TEXT NOT NULL, owner TEXT NOT NULL, data TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS owned_orders ON orders(org, owner);
 CREATE TABLE IF NOT EXISTS medical_price_versions(version TEXT PRIMARY KEY, package_minor INTEGER NOT NULL,
   medical_minor INTEGER NOT NULL, appointment_minor INTEGER NOT NULL, premium_minor INTEGER NOT NULL DEFAULT 0);
 CREATE TRIGGER IF NOT EXISTS medical_price_no_update BEFORE UPDATE ON medical_price_versions BEGIN
   SELECT RAISE(ABORT,'immutable price version'); END;
 CREATE TRIGGER IF NOT EXISTS medical_price_no_delete BEFORE DELETE ON medical_price_versions BEGIN
   SELECT RAISE(ABORT,'immutable price version'); END;
 CREATE TABLE IF NOT EXISTS drafts(org TEXT NOT NULL, owner TEXT NOT NULL, request_key TEXT NOT NULL, data TEXT NOT NULL,
   PRIMARY KEY(org,owner));
 CREATE TABLE IF NOT EXISTS requests(org TEXT NOT NULL, owner TEXT NOT NULL, action TEXT NOT NULL, request_key TEXT NOT NULL,
   fingerprint TEXT NOT NULL, result_id TEXT NOT NULL, PRIMARY KEY(org,owner,action,request_key));
 CREATE TABLE IF NOT EXISTS support(id TEXT PRIMARY KEY, org TEXT NOT NULL, owner TEXT NOT NULL, order_id TEXT REFERENCES orders(id), data TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS owned_support ON support(org, owner, order_id);
 CREATE TABLE IF NOT EXISTS audit(id TEXT PRIMARY KEY, org TEXT NOT NULL, owner TEXT NOT NULL, order_id TEXT REFERENCES orders(id),
   action TEXT NOT NULL, occurred_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS notices(event_key TEXT PRIMARY KEY, source_event TEXT UNIQUE NOT NULL REFERENCES audit(id), data TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS verified_receipts(receipt_ref TEXT PRIMARY KEY, order_id TEXT UNIQUE NOT NULL REFERENCES orders(id));
`;
const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

function assertOwner(owner: CustomerOwner) {
  if (!owner || ![owner.organization, owner.subject].every(x => typeof x === 'string' && /^[\w.:-]{1,128}$/.test(x))) throw new OrderError('not_found');
}
function ownedOrder(db: Database, owner: CustomerOwner, id: string): CustomerOrderView {
  const row = db.prepare('SELECT data FROM orders WHERE id=? AND org=? AND owner=?').get(id, owner.organization, owner.subject);
  if (!row) throw new OrderError('not_found');
  const order: CustomerOrderView = JSON.parse(row.data);
  order.support = db.prepare('SELECT data FROM support WHERE order_id=? AND org=? AND owner=? ORDER BY rowid DESC')
    .all(id, owner.organization, owner.subject).map(item => JSON.parse(item.data));
  return order;
}
function saveOrder(db: Database, order: CustomerOrderView) {
  db.prepare('UPDATE orders SET data=? WHERE id=?').run(JSON.stringify({...order, support: []}), order.id);
}
function audit(db: Database, owner: CustomerOwner, orderId: string | null, action: string, at: string, noticeKind?: CustomerNoticeKind) {
  const id = randomUUID();
  db.prepare('INSERT INTO audit VALUES(?,?,?,?,?,?)').run(id,owner.organization,owner.subject,orderId,action,at);
  if (orderId && noticeKind) {
    const event = createCustomerNotice(orderId, noticeKind, id);
    db.prepare('INSERT INTO notices VALUES(?,?,?)').run(event.key,id,JSON.stringify(event));
  }
}
function retry(db: Database, owner: CustomerOwner, action: string, key: string, payload: unknown, create: () => string): string {
  if (!validRequestKey(key)) throw new OrderError('invalid_input');
  const params = [owner.organization,owner.subject,action,key];
  const signature = digest(payload);
  const prior = db.prepare('SELECT fingerprint,result_id FROM requests WHERE org=? AND owner=? AND action=? AND request_key=?').get(...params);
  if (prior) {
    if (prior.fingerprint !== signature) throw new OrderError('retry_conflict');
    return prior.result_id;
  }
  const result = create();
  db.prepare('INSERT INTO requests VALUES(?,?,?,?,?,?)').run(...params,signature,result);
  return result;
}

// The route verifies the synthetic customer session on every call. Accept no
// client-selected owner or database location. Tests can supply a disposable file.
export function customerOrderStore(file: string, pricing?: CustomerPriceConfiguration) {
  function access<T>(owner: CustomerOwner, write: boolean, fn: (db: Database) => T): T {
    assertOwner(owner);
    const sqlite = process.getBuiltinModule('node:sqlite') as {DatabaseSync: new (path: string) => Database} | undefined;
    if (!sqlite) throw new Error('Local preview storage unavailable');
    const db = new sqlite.DatabaseSync(file);
    try {
      db.exec('PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;');
      db.exec(ddl);
      // Local stores created before the two-tier price keep their rows; the premium column is added once.
      try { db.exec('ALTER TABLE medical_price_versions ADD COLUMN premium_minor INTEGER NOT NULL DEFAULT 0'); } catch { /* already present */ }
      db.exec(write ? 'BEGIN IMMEDIATE' : 'BEGIN');
      try {
        const result = fn(db);
        db.exec('COMMIT');
        return result;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    } finally { db.close(); }
  }
  return {
    listCustomerOrders(owner: CustomerOwner): CustomerOrderView[] {
      return access(owner,false,db => db.prepare('SELECT id FROM orders WHERE org=? AND owner=? ORDER BY rowid DESC')
        .all(owner.organization,owner.subject).map(row => ownedOrder(db,owner,row.id)));
    },
    getCustomerOrder(owner: CustomerOwner, id: string) { return access(owner,false, db => ownedOrder(db,owner,id)); },
    createCustomerOrder(owner: CustomerOwner, input: unknown, key: string): CustomerOrderView {
      const data = validateOrderInput(input);
      return access(owner,true,db => {
        const id = retry(db,owner,'order.create',key,data,() => {
          const offer = getCustomerOffer(pricing);
          if (data.priceVersion !== offer.version) throw new OrderError('price_changed');
          // A version pins every figure a customer can be charged: both service tiers and both official costs.
          const terms = [offer.version, offer.tiers.normal.totalMinor, offer.estimatedMedicalMinor, offer.estimatedAppointmentMinor,
            offer.tiers.premium.totalMinor] as const;
          // Orders created before the versions table still pin their accepted terms.
          const historicalConflict = db.prepare(`SELECT 1 FROM orders
            WHERE json_extract(data,'$.price.version')=? AND (
              json_extract(data,'$.price.tiers.normal.totalMinor') IS NOT ? OR
              json_extract(data,'$.price.estimatedMedicalMinor') IS NOT ? OR
              json_extract(data,'$.price.estimatedAppointmentMinor') IS NOT ? OR
              json_extract(data,'$.price.tiers.premium.totalMinor') IS NOT ?) LIMIT 1`).get(...terms);
          if (historicalConflict) throw new OrderError('price_changed');
          db.prepare('INSERT OR IGNORE INTO medical_price_versions VALUES(?,?,?,?,?)').run(...terms);
          if (!db.prepare(`SELECT 1 FROM medical_price_versions WHERE version=? AND package_minor=?
            AND medical_minor=? AND appointment_minor=? AND premium_minor=?`).get(...terms)) throw new OrderError('price_changed');
          if (data.service !== 'center_visit') throw new OrderError('unavailable');
          const at = new Date().toISOString();
          const order: CustomerOrderView = {
            id: 'MED-' + randomUUID(), name: data.name, mobile: data.mobile, division: data.division, district: data.district,
            locality: data.locality, service: data.service, tier: data.tier, createdAt: at, updatedAt: at, price: priceForTier(offer, data.tier),
            terms:{version:offer.termsVersion,acceptedAt:at}, assignmentEligibility:'eligible_for_search',
            paymentChoice:data.paymentChoice, paymentStatus:'pending', assignmentStatus:'awaiting_partner', documentStatus:'not_started',
            appointmentStatus:'not_booked', clinicalStatus:'not_started', support:[],
          };
          if (!assignmentSearchPlan(order).eligible) throw new OrderError('unavailable');
          db.prepare('INSERT INTO orders VALUES(?,?,?,?)').run(order.id,owner.organization,owner.subject,JSON.stringify(order));
          audit(db,owner,order.id,'order.created',at,'order_confirmed');
          db.prepare('DELETE FROM drafts WHERE org=? AND owner=? AND request_key=?').run(owner.organization,owner.subject,key);
          return order.id;
        });
        return ownedOrder(db,owner,id);
      });
    },
    chooseOrderPayment(owner: CustomerOwner, id: string, choice: PaymentChoice, key: string) {
      if (choice !== 'pay_now' && choice !== 'pay_later') throw new OrderError('invalid_input');
      return access(owner,true,db => {
        const order = ownedOrder(db,owner,id);
        retry(db,owner,'payment.choice',key,[id,choice],() => {
          if (order.paymentChoice !== choice && order.paymentStatus === 'pending') {
            order.paymentChoice = choice;
            order.updatedAt = new Date().toISOString();
            saveOrder(db,order);
            audit(db,owner,id,'payment.choice.' + choice,order.updatedAt);
          }
          return id;
        });
        return ownedOrder(db,owner,id);
      });
    },
    openCustomerSupport(owner: CustomerOwner, orderId: string | null, category: SupportCategory, key: string): CustomerSupport {
      if (!supportCategories.includes(category)) throw new OrderError('invalid_input');
      return access(owner,true,db => {
        if (orderId !== null) ownedOrder(db,owner,orderId);
        const id = retry(db,owner,'support.open',key,[orderId,category],() => {
          const entry: CustomerSupport = {id:'HELP-' + randomUUID(),orderId,category,status:'open',createdAt:new Date().toISOString()};
          db.prepare('INSERT INTO support VALUES(?,?,?,?,?)').run(entry.id,owner.organization,owner.subject,orderId,JSON.stringify(entry));
          audit(db,owner,orderId,'support.opened',entry.createdAt,'customer_support');
          return entry.id;
        });
        return JSON.parse(db.prepare('SELECT data FROM support WHERE id=? AND org=? AND owner=?').get(id,owner.organization,owner.subject)!.data);
      });
    },
    readOrderDraft(owner: CustomerOwner): CustomerDraft | null {
      return access(owner,false,db => {
        const row = db.prepare('SELECT data FROM drafts WHERE org=? AND owner=?').get(owner.organization,owner.subject);
        return row ? JSON.parse(row.data) : null;
      });
    },
    saveOrderDraft(owner: CustomerOwner, value: unknown): CustomerDraft {
      const draft = validateCustomerDraft(value);
      return access(owner,true,db => {
        if (db.prepare("SELECT 1 FROM requests WHERE org=? AND owner=? AND action='order.create' AND request_key=?")
          .get(owner.organization,owner.subject,draft.idempotencyKey)) throw new OrderError('retry_conflict');
        db.prepare('INSERT INTO drafts VALUES(?,?,?,?) ON CONFLICT(org,owner) DO UPDATE SET request_key=excluded.request_key,data=excluded.data')
          .run(owner.organization,owner.subject,draft.idempotencyKey,JSON.stringify(draft));
        return draft;
      });
    },
    clearOrderDraft(owner: CustomerOwner) {
      access(owner,true,db => db.prepare('DELETE FROM drafts WHERE org=? AND owner=?').run(owner.organization,owner.subject));
    },
    // Local test adapter only. No HTTP endpoint accepts a receipt. A future
    // Central Finance adapter must authenticate its own evidence at the source.
    applySyntheticFinanceEvidence(owner: CustomerOwner, id: string, evidence: {
      source: 'verified_local_fixture'; receiptRef: string; orderId: string; organization: string;
      currency: 'BDT'; amountMinor: number;
    }) {
      return access(owner,true,db => {
        const order = ownedOrder(db,owner,id);
        if (evidence.source !== 'verified_local_fixture' || !/^FIXTURE-[A-Za-z0-9_-]{4,80}$/.test(evidence.receiptRef) ||
            evidence.orderId !== id || evidence.organization !== owner.organization || evidence.currency !== order.price.currency ||
            evidence.amountMinor !== order.price.totalMinor) throw new OrderError('invalid_input');
        const receipt = db.prepare('SELECT receipt_ref,order_id FROM verified_receipts WHERE receipt_ref=? OR order_id=?')
          .get(evidence.receiptRef,id);
        if (receipt) {
          if (receipt.order_id !== id || receipt.receipt_ref !== evidence.receiptRef) throw new OrderError('retry_conflict');
          return order;
        }
        db.prepare('INSERT INTO verified_receipts VALUES(?,?)').run(evidence.receiptRef,id);
        order.paymentStatus = 'verified';
        order.updatedAt = new Date().toISOString();
        saveOrder(db,order);
        audit(db,owner,id,'payment.fixture_verified',order.updatedAt,'payment_verified');
        return order;
      });
    },
  };
}

function localStore() {
  if (process.env.NODE_ENV !== 'development' || process.env.PL_MEDICAL_LOCAL_PREVIEW !== '1' ||
    !(process.env.APP_ENV === 'isolated' || (process.env.APP_ENV === 'localqa' && process.env.PROBASHLINK_LOCAL_READ_ONLY === 'true'))) {
    throw new OrderError('not_found');
  }
  return customerOrderStore(join(customerPreviewDirectory(), 'orders.sqlite'), localCustomerPriceConfiguration());
}
export function createCustomerOrder(owner: CustomerOwner, input: unknown, key: string) { return localStore().createCustomerOrder(owner,input,key); }
export function listCustomerOrders(owner: CustomerOwner) { return localStore().listCustomerOrders(owner); }
export function getCustomerOrder(owner: CustomerOwner, id: string) { return localStore().getCustomerOrder(owner,id); }
export function chooseOrderPayment(owner: CustomerOwner, id: string, choice: PaymentChoice, key: string) {
  return localStore().chooseOrderPayment(owner,id,choice,key);
}
export function openCustomerSupport(owner: CustomerOwner, id: string | null, category: SupportCategory, key: string) {
  return localStore().openCustomerSupport(owner,id,category,key);
}
export function saveOrderDraft(owner: CustomerOwner, value: unknown) { return localStore().saveOrderDraft(owner,value); }
export function readOrderDraft(owner: CustomerOwner) { return localStore().readOrderDraft(owner); }
export function clearOrderDraft(owner: CustomerOwner) { localStore().clearOrderDraft(owner); }
