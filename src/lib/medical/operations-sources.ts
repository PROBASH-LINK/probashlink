import 'server-only';
import { createHash } from 'node:crypto';
import { lstatSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { AssignmentDb } from './assignment-store';
import { readMarketingSignals } from './marketing-signals';
import {
  operationsPaths as paths,
  OperationsReportError,
  type OperationalSource,
  type OperationsActor,
} from './operations-report-types';

type Db = AssignmentDb;
export type OpsRow = ReturnType<ReturnType<Db['prepare']>['all']>[number];
const files = {
  orders: 'orders.sqlite',
  partners: 'partners.sqlite',
  marketing: 'medical-marketing.sqlite',
  comms: 'communication.sqlite',
  ops: 'operations.sqlite',
} as const;
export const ref = (org: string, value: string) =>
  'OPS-' +
  createHash('sha256')
    .update(JSON.stringify([org, value]))
    .digest('hex')
    .slice(0, 24);
export function checkReportActor(a: OperationsActor) {
  if (
    !a ||
    !['manager', 'master'].includes(a.role) ||
    a.sector !== 'medical' ||
    ![a.organization, a.subject].every((v) => typeof v === 'string' && /^[\w.:-]{1,128}$/.test(v))
  )
    throw new OperationsReportError();
}
function attach(db: Db, directory: string) {
  const dir = lstatSync(directory),
    uid = process.getuid?.();
  if (!dir.isDirectory() || dir.isSymbolicLink() || dir.uid !== uid || (dir.mode & 0o022) !== 0)
    throw new OperationsReportError();
  const known = new Map<string, Set<string>>();
  for (const [alias, file] of Object.entries(files)) {
    const path = join(directory, file);
    const st = lstatSync(path, { throwIfNoEntry: false });
    if (!st) continue;
    if (!st.isFile() || st.nlink !== 1 || st.uid !== uid || (st.mode & 0o022) !== 0)
      throw new OperationsReportError();
    db.prepare('ATTACH DATABASE ? AS ' + alias).run(pathToFileURL(path).href + '?mode=ro');
    known.set(
      alias,
      new Set(
        db
          .prepare('SELECT name FROM ' + alias + ".sqlite_schema WHERE type='table'")
          .all()
          .map((r) => String(r.name)),
      ),
    );
  }
  return (alias: keyof typeof files, table: string) => known.get(alias)?.has(table) === true;
}
const scoped = `SELECT o.id,o.org FROM orders.orders o WHERE o.org=? AND o.id GLOB 'MED-????????-????-????-????-????????????'
  AND json_extract(o.data,'$.id')=o.id AND coalesce(json_extract(o.data,'$.sector'),'medical')='medical'
  AND EXISTS(SELECT 1 FROM orders.audit a WHERE a.order_id=o.id AND a.org=o.org AND a.owner=o.owner AND a.action='order.created')`;
export function inOperationalSnapshot<T>(
  directory: string,
  actor: OperationsActor,
  now: number,
  read: (db: Db, data: OperationalSnapshot) => T,
  withGeo = true,
): T {
  checkReportActor(actor);
  const sqlite = process.getBuiltinModule('node:sqlite') as { DatabaseSync: new (file: string) => Db } | undefined;
  if (!sqlite) throw new Error('Local operations source unavailable');
  const db = new sqlite.DatabaseSync(':memory:');
  try {
    const has = attach(db, directory);
    db.exec('PRAGMA busy_timeout=3000; BEGIN');
    const org = actor.organization;
    const flags = {
      orders: has('orders', 'orders') && has('orders', 'audit'),
      receipts: has('orders', 'verified_receipts'),
      jobs: has('partners', 'ma_jobs'),
      offers: has('partners', 'ma_offers'),
      apps: has('partners', 'applications'),
      history: has('partners', 'ma_audit'),
      docs: has('partners', 'md_revisions'),
      reviews: has('partners', 'md_events'),
      payables: has('partners', 'ma_payables'),
      holds: has('partners', 'md_adjustment'),
      operations: has('partners', 'mf_operations'),
      comm: has('comms', 'comm_events'),
      cases: has('comms', 'comm_cases'),
      marketing: ['mm_drafts', 'mm_leads', 'mm_reports', 'mm_inquiries', 'mm_audit', 'mm_contact_consent'].every(
        (t) => has('marketing', t),
      ),
      exceptions: has('ops', 'ops_cases') && has('ops', 'ops_sources'),
      opsAudit: has('ops', 'ops_audit'),
    };
    const source = readMarketingSignals(db, org, now, withGeo);
    // All following joins use order/organization pairs proven by the source owner's creation audit.
    db.exec('CREATE TEMP TABLE op_orders(id TEXT PRIMARY KEY, org TEXT NOT NULL)');
    if (flags.orders) db.prepare('INSERT INTO op_orders ' + scoped).run(org);
    const rows = (sql: string) => db.prepare(sql).all();
    const orders = flags.orders
      ? rows(`SELECT o.id,json_extract(o.data,'$.price.totalMinor') AS original,
      json_extract(o.data,'$.price.currency') AS currency,json_extract(o.data,'$.price.estimatedMedicalMinor') AS estmedical,
      json_extract(o.data,'$.price.estimatedAppointmentMinor') AS estappointment,json_extract(o.data,'$.paymentStatus') AS paystate,
      coalesce(json_extract(o.data,'$.cancelled'),0) AS cancelled,json_extract(o.data,'$.status') AS status,
      json_extract(o.data,'$.createdAt') AS at,(SELECT max(a.occurred_at) FROM orders.audit a WHERE a.org=o.org AND a.owner=o.owner AND a.order_id=o.id
      AND a.action IN('finance.payment_verified','payment.fixture_verified')) verified_at FROM orders.orders o JOIN op_orders s ON s.id=o.id AND s.org=o.org`)
      : [];
    const jobs = flags.jobs
      ? rows(`SELECT j.order_id,json_extract(j.data,'$.state') state,json_extract(j.data,'$.gap') gap,
      json_extract(j.data,'$.reason') reason,json_extract(j.data,'$.offerId') offer,json_extract(j.data,'$.taskDueAt') due,
      json_extract(j.data,'$.history[#-1].at') at FROM partners.ma_jobs j JOIN op_orders s ON s.id=j.order_id
      AND s.org=json_extract(j.data,'$.organization') AND s.id=json_extract(j.data,'$.orderId')`)
      : [];
    db.exec('CREATE TEMP TABLE op_jobs(id TEXT PRIMARY KEY)');
    const add = db.prepare('INSERT INTO op_jobs VALUES(?)');
    for (const j of jobs) add.run(j.order_id);
    const offers = flags.offers
      ? rows(`SELECT f.id,f.order_id,f.partner,f.active,
      json_extract(f.data,'$.response') response,json_extract(f.data,'$.offeredAt') offered,
      json_extract(f.data,'$.confirmedAt') confirmed,json_extract(f.data,'$.taskDueAt') due,
      json_extract(f.data,'$.confirmBy') confirmBy FROM partners.ma_offers f JOIN op_jobs j ON j.id=f.order_id
      WHERE json_extract(f.data,'$.orderId')=f.order_id AND json_extract(f.data,'$.offerId')=f.id
      AND json_extract(f.data,'$.partnerId')=f.partner`)
      : [];
    db.exec('CREATE TEMP TABLE op_offers(id TEXT PRIMARY KEY,ord TEXT NOT NULL,partner TEXT NOT NULL)');
    const addOffer = db.prepare('INSERT INTO op_offers VALUES(?,?,?)');
    for (const o of offers) addOffer.run(o.id, o.order_id, o.partner);
    const profiles = flags.apps
      ? rows(`SELECT a.partner_id id,json_extract(a.data,'$.district') district,json_extract(a.data,'$.state') state,
      json_extract(a.data,'$.appliedAt') applied,json_extract(a.data,'$.availability.available') available,
      json_extract(a.data,'$.availability.capacity') capacity,json_extract(a.data,'$.verification.identity') identity,
      json_extract(a.data,'$.verification.license') license,json_extract(a.data,'$.verification.expiresOn') expires,EXISTS(SELECT 1 FROM json_each(a.data,'$.reviews') v WHERE json_extract(v.value,'$.action')='approve') approved
      FROM partners.applications a WHERE a.partner_id=json_extract(a.data,'$.partnerId')
      AND EXISTS(SELECT 1 FROM op_offers f WHERE f.partner=a.partner_id)`)
      : [];
    const history = flags.history
      ? rows(`SELECT a.id,a.order_id,a.offer_id,a.state,a.reason,a.occurred_at at
      FROM partners.ma_audit a JOIN op_jobs s ON s.id=a.order_id`)
      : [];
    const docs = flags.docs
      ? rows(`SELECT d.id,d.ord,d.offer,d.kind,d.revision,d.current,d.state,d.at
      FROM partners.md_revisions d JOIN op_offers f ON f.id=d.offer AND f.ord=d.ord`)
      : [];
    const reviews = flags.reviews
      ? rows(`SELECT e.id,e.offer,e.revision_id,e.action,e.at FROM partners.md_events e JOIN op_offers f ON f.id=e.offer
      WHERE e.action IN('review.verify','review.reject','review.replace','review.escalate','validation_failed','financial_adjustment_review','quarantined')`)
      : [];
    const failures = has('partners', 'md_failures')
      ? rows(`SELECT v.offer,v.kind,v.revision,v.count,f.ord FROM partners.md_failures v
      JOIN op_offers f ON f.id=v.offer WHERE v.count>=3`)
      : [];
    const payables = flags.payables
      ? rows(`SELECT p.order_id,p.task_id,p.ref,json_extract(p.data,'$.partnerId') partner,
      json_extract(p.data,'$.amountMinor') amount,json_extract(p.data,'$.createdAt') at
      FROM partners.ma_payables p JOIN op_orders s ON s.id=p.order_id AND s.org=json_extract(p.data,'$.organizationId')
      WHERE json_extract(p.data,'$.currency')='BDT' AND json_extract(p.data,'$.purpose')='medical_document_collection'
      AND p.task_id='DOC-'||s.id AND json_extract(p.data,'$.taskId')=p.task_id AND json_extract(p.data,'$.orderId')=p.order_id
      AND json_extract(p.data,'$.amountMinor') BETWEEN 0 AND 50000
      AND EXISTS(SELECT 1 FROM op_offers f WHERE f.ord=s.id AND f.partner=json_extract(p.data,'$.partnerId'))`)
      : [];
    const holds = flags.holds
      ? rows(
          `SELECT h.ord,h.payable_ref,h.opened_at at FROM partners.md_adjustment h JOIN op_jobs j ON j.id=h.ord`,
        )
      : [];
    const operations = flags.operations
      ? rows(`SELECT x.id,x.order_id,x.kind,x.amount,x.reference,x.state,x.posting_ref,x.posted_at
      FROM partners.mf_operations x JOIN op_orders s ON s.id=x.order_id AND s.org=x.organization
      WHERE x.state='posted' AND x.posting_ref IS NOT NULL AND x.posted_at IS NOT NULL`)
      : [];
    const commAudit = has('comms', 'comm_audit');
    const cases = flags.cases
      ? db
          .prepare(
            `SELECT c.id,c.state,c.priority,c.order_ref,c.created,c.due,
      ${commAudit ? "(SELECT max(a.at) FROM comms.comm_audit a WHERE a.org=c.org AND a.target=c.id AND a.action='customer_confirmed')" : 'NULL'} closed
      FROM comms.comm_cases c WHERE c.org=? AND (c.order_ref IS NULL OR EXISTS(SELECT 1 FROM op_orders s WHERE s.id=c.order_ref))`,
          )
          .all(org)
      : [];
    const notices = flags.comm
      ? db
          .prepare(
            `SELECT e.id,e.kind,e.status,e.created,e.sent,e.attempts,
      ${commAudit ? '(SELECT max(a.at) FROM comms.comm_audit a WHERE a.org=e.org AND a.target=e.id)' : 'NULL'} last,
      ${commAudit ? "(SELECT max(a.at) FROM comms.comm_audit a WHERE a.org=e.org AND a.target=e.id AND a.action IN('worker.failed','delivery.failed'))" : 'NULL'} failure
      FROM comms.comm_events e WHERE e.org=? AND (e.order_ref IS NULL OR EXISTS(SELECT 1 FROM op_orders s WHERE s.id=e.order_ref))`,
          )
          .all(org)
      : [];
    const exceptions = flags.exceptions
      ? db
          .prepare(
            `SELECT c.id,c.level,c.state,${flags.opsAudit ? "EXISTS(SELECT 1 FROM ops.ops_audit a WHERE a.org=c.org AND a.target=c.id AND a.action IN('exception.claimed','exception.temporary_claim_recovered','exception.resolved'))" : 'NULL'} AS intervention FROM ops.ops_cases c JOIN ops.ops_sources s
      ON c.org=s.org AND c.source=s.ref WHERE c.org=? AND s.fixture=0`,
          )
          .all(org)
      : [];
    const data = {
      org,
      now,
      flags,
      exceptions,
      failures,
      source,
      orders,
      jobs,
      offers,
      profiles,
      history,
      docs,
      reviews,
      payables,
      holds,
      operations,
      cases,
      notices,
    };
    const result = read(db, data);
    db.exec('COMMIT');
    return result;
  } finally {
    db.close();
  }
}
export type OperationalSnapshot = {
  org: string;
  now: number;
  flags: {
    orders: boolean;
    receipts: boolean;
    jobs: boolean;
    offers: boolean;
    apps: boolean;
    history: boolean;
    docs: boolean;
    reviews: boolean;
    payables: boolean;
    holds: boolean;
    operations: boolean;
    comm: boolean;
    cases: boolean;
    marketing: boolean;
    exceptions: boolean;
    opsAudit: boolean;
  };
  source: ReturnType<typeof readMarketingSignals>;
  orders: OpsRow[];
  jobs: OpsRow[];
  offers: OpsRow[];
  profiles: OpsRow[];
  history: OpsRow[];
  docs: OpsRow[];
  reviews: OpsRow[];
  payables: OpsRow[];
  holds: OpsRow[];
  operations: OpsRow[];
  cases: OpsRow[];
  notices: OpsRow[];
  exceptions: OpsRow[];
  failures: OpsRow[];
};
export function sourceEvents(data: OperationalSnapshot): OperationalSource[] {
  const result: OperationalSource[] = [];
  function event(
    raw: string,
    record: string,
    category: OperationalSource['category'],
    kind: string,
    level: 1 | 2 | 3,
    status: OperationalSource['status'],
    time: unknown,
    drilldown: string,
  ) {
    const epoch = typeof time === 'number' ? time : Date.parse(String(time));
    if (!Number.isFinite(epoch) || epoch > data.now + 60000) return;
    result.push({
      sourceRef: ref(data.org, raw),
      recordRef: ref(data.org, record),
      category,
      kind,
      level,
      status,
      observedAt: new Date(epoch).toISOString(),
      drilldown,
    });
  }
  const ordered = [...data.history].sort((a, b) => Date.parse(String(a.at)) - Date.parse(String(b.at)));
  for (const [i, h] of ordered.entries()) {
    if (h.state === 'manager_review_required') {
      const fixed = ordered
        .slice(i + 1)
        .find((l) => l.order_id === h.order_id && ['confirmed', 'assignment_closed'].includes(String(l.state)));
      event(
        'assignment:' + h.id,
        String(h.order_id),
        'assignment',
        String(h.reason),
        2,
        fixed ? 'resolved' : 'open',
        fixed?.at ?? h.at,
        paths.assignments,
      );
    }
    if (h.state === 'assignment_closed' && h.reason === 'documents_verified')
      event(
        'completed:' + h.id,
        String(h.order_id),
        'routine',
        'document_collection_completed',
        1,
        'resolved',
        h.at,
        paths.documents,
      );
    if (
      h.state === 'awaiting_confirmation' &&
      ordered.slice(0, i).some((p) => p.order_id === h.order_id && p.state === 'reassignment_pending')
    )
      event(
        'reassigned:' + h.id,
        String(h.order_id),
        'routine',
        'partner_reassigned',
        1,
        'resolved',
        h.at,
        paths.assignments,
      );
  }
  for (const j of data.jobs) {
    if (j.gap === 'capacity_gap' && j.state === 'manager_review_required')
      event(
        'capacity:' + j.order_id,
        String(j.order_id),
        'capacity',
        'capacity_gap',
        2,
        'open',
        j.at,
        paths.assignments,
      );
    if (['confirmed', 'in_progress', 'assignment_closed'].includes(String(j.state)))
      event(
        'capacity:' + j.order_id,
        String(j.order_id),
        'capacity',
        'capacity_gap',
        2,
        'resolved',
        j.at,
        paths.assignments,
      );
  }
  for (const d of data.docs) {
    const reviews = data.reviews.filter((r) => r.revision_id === d.id);
    const failed = reviews.find((r) =>
      ['review.reject', 'review.replace', 'review.escalate', 'quarantined'].includes(String(r.action)),
    );
    if (!failed && d.state !== 'quarantined') continue;
    const fixed = data.docs.find(
      (r) =>
        r.ord === d.ord &&
        r.kind === d.kind &&
        Number(r.revision) > Number(d.revision) &&
        r.current === 1 &&
        r.state === 'verified',
    );
    const done = fixed && data.reviews.find((r) => r.revision_id === fixed.id && r.action === 'review.verify');
    event(
      'document:' + d.id,
      String(d.ord),
      'documents',
      'document_review_exception',
      2,
      done ? 'resolved' : 'open',
      done?.at ?? failed?.at ?? d.at,
      paths.documents,
    );
  }
  for (const f of data.failures) {
    const last = data.reviews
      .filter((r) => r.offer === f.offer && r.action === 'validation_failed')
      .map((r) => String(r.at))
      .sort()
      .at(-1);
    const approved = data.docs.find(
      (d) =>
        d.offer === f.offer &&
        d.kind === f.kind &&
        Number(d.revision) > Number(f.revision) &&
        d.state === 'verified' &&
        d.current === 1,
    );
    const done =
      approved && data.reviews.find((e) => e.revision_id === approved.id && e.action === 'review.verify');
    event(
      'attempts:' + f.offer + ':' + f.kind + ':' + f.revision,
      String(f.ord),
      'documents',
      'repeated_validation_failure',
      2,
      done ? 'resolved' : 'open',
      done?.at ?? last,
      paths.documents,
    );
  }
  for (const o of data.offers) {
    if (!o.confirmed || !o.due || Date.parse(String(o.due)) >= data.now) continue;
    const closed = data.history.find((h) => h.offer_id === o.id && h.reason === 'documents_verified');
    if (!closed && !o.active) continue;
    if (closed && Date.parse(String(closed.at)) <= Date.parse(String(o.due))) continue;
    event(
      'deadline:' + o.id,
      String(o.order_id),
      'documents',
      'document_deadline',
      2,
      closed ? 'resolved' : 'open',
      closed?.at ?? o.due,
      paths.documents,
    );
  }
  for (const h of data.holds)
    if (data.payables.some((p) => p.ref === h.payable_ref && p.order_id === h.ord))
      event(
        'hold:' + h.payable_ref,
        String(h.ord),
        'payment',
        'payable_correction_hold',
        2,
        'open',
        h.at,
        paths.finance,
      );
  for (const o of data.orders) {
    if (o.paystate === 'verified' && data.flags.receipts && !data.source.orders.find((s) => s.id === o.id)?.paid)
      event(
        'payment:' + o.id,
        String(o.id),
        'payment',
        'unmatched_payment_status',
        2,
        'open',
        o.at,
        paths.finance,
      );
    else if (o.paystate === 'verified' && o.verified_at && data.source.orders.some((s) => s.id === o.id && s.paid))
      event(
        'payment:' + o.id,
        String(o.id),
        'payment',
        'unmatched_payment_status',
        2,
        'resolved',
        o.verified_at,
        paths.finance,
      );
  }
  for (const c of data.cases)
    event(
      'case:' + c.id,
      String(c.id),
      'complaint',
      c.priority === 'critical' ? 'critical_complaint' : 'customer_complaint',
      c.priority === 'critical' ? 3 : 2,
      c.state === 'closed' && c.closed ? 'resolved' : 'open',
      c.closed ?? c.created,
      paths.complaints,
    );
  for (const n of data.notices) {
    const acknowledged = ['delivered', 'read'].includes(String(n.status));
    if (n.status === 'failed' || (n.failure && acknowledged))
      event(
        'notice-failure:' + n.id,
        String(n.id),
        'communication',
        'communication_failure',
        2,
        acknowledged ? 'resolved' : 'open',
        n.last ?? n.created,
        paths.communication,
      );
    if (acknowledged)
      event(
        'ack:' + n.id,
        String(n.id),
        'routine',
        'verified_fixture_ack',
        1,
        'resolved',
        n.last ?? n.sent ?? n.created,
        paths.communication,
      );
  }
  return result;
}
export function operationsSourceEvents(directory: string, actor: OperationsActor, now = Date.now()) {
  return inOperationalSnapshot(directory, actor, now, (_db, data) => sourceEvents(data), false);
}
