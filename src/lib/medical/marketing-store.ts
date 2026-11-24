import 'server-only';
import { createHash, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import type { AssignmentDb } from './assignment-store';
import { partnerDistricts } from './partner-geography';
import { attachMarketingSources, readMarketingSignals, type MarketingSignals } from './marketing-signals';
import {
  marketingAssetCopy,
  marketingAssets,
  marketingCategories,
  marketingChannels,
  marketingConsents,
  marketingSections,
  marketingSources,
  marketingStreams,
  MarketingError,
  type BudgetPlan,
  type MarketingActor,
  type MarketingAnalytics,
  type MarketingBudget,
  type MarketingCampaign,
  type MarketingContent,
  type MarketingDraft,
  type MarketingLead,
  type MarketingSection,
  type MarketingView,
} from './marketing-types';

type Db = AssignmentDb;
type Row = ReturnType<ReturnType<Db['prepare']>['all']>[number];
type Input = Record<string, unknown>;
const ddl = `
CREATE TABLE IF NOT EXISTS mm_drafts(id TEXT PRIMARY KEY, org TEXT NOT NULL, kind TEXT NOT NULL,
 maker TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('draft','approved','rejected')), checker TEXT, created TEXT NOT NULL,
 payload TEXT NOT NULL, CHECK((status='draft')=(checker IS NULL)), CHECK(checker IS NULL OR maker<>checker));
CREATE INDEX IF NOT EXISTS mm_drafts_scope ON mm_drafts(org,kind);
CREATE TABLE IF NOT EXISTS mm_leads(id TEXT PRIMARY KEY, org TEXT NOT NULL, source TEXT NOT NULL,category TEXT NOT NULL,
 contact TEXT,campaign TEXT REFERENCES mm_drafts(id), consent TEXT NOT NULL,order_id TEXT,created TEXT NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS mm_lead_identity ON mm_leads(org,contact,category) WHERE contact IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS mm_lead_order ON mm_leads(org,order_id) WHERE order_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS mm_inquiries(id TEXT PRIMARY KEY,org TEXT NOT NULL,lead TEXT NOT NULL REFERENCES mm_leads(id),at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS mm_contact_consent(org TEXT NOT NULL,contact TEXT NOT NULL,state TEXT NOT NULL,
 observed TEXT NOT NULL, PRIMARY KEY(org,contact));
CREATE TABLE IF NOT EXISTS mm_commands(org TEXT NOT NULL,actor TEXT NOT NULL,key TEXT NOT NULL,fingerprint TEXT NOT NULL,
 result TEXT NOT NULL,PRIMARY KEY(org,actor,key));
CREATE TABLE IF NOT EXISTS mm_audit(id TEXT PRIMARY KEY,org TEXT NOT NULL,actor TEXT NOT NULL,action TEXT NOT NULL,record TEXT NOT NULL,at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS mm_audit_scope ON mm_audit(org,record);
CREATE TRIGGER IF NOT EXISTS mm_audit_no_change BEFORE UPDATE ON mm_audit BEGIN SELECT RAISE(ABORT,'immutable audit');END;
CREATE TRIGGER IF NOT EXISTS mm_audit_no_delete BEFORE DELETE ON mm_audit BEGIN SELECT RAISE(ABORT,'immutable audit');END;
CREATE TABLE IF NOT EXISTS mm_reports(id TEXT NOT NULL,org TEXT NOT NULL,campaign TEXT NOT NULL REFERENCES mm_drafts(id),
 impressions INTEGER NOT NULL,visits INTEGER NOT NULL,spend INTEGER NOT NULL, PRIMARY KEY(org,id));
`;
const maxMinor = 100_000_000_000;
const validSubject = /^[\w.:-]{1,128}$/;
function check(condition: unknown, code: MarketingError['code'] = 'invalid_input'): asserts condition {
  if (!condition) throw new MarketingError(code);
}
function actorValid(a: MarketingActor) {
  check(
    a &&
      a.sector === 'medical' &&
      ['marketing', 'manager', 'master'].includes(a.role) &&
      typeof a.organization === 'string' &&
      validSubject.test(a.organization) &&
      typeof a.subject === 'string' &&
      validSubject.test(a.subject),
    'forbidden',
  );
}
function verifier(a: MarketingActor) {
  return a.role === 'manager' || a.role === 'master';
}
function asInput(raw: unknown): Input {
  check(!!raw && typeof raw === 'object' && !Array.isArray(raw));
  return raw as Input;
}
function fields(input: Input, allowed: string[]) {
  check(Object.keys(input).every((k) => allowed.includes(k) || k === 'action' || k === 'key'));
}
function member<const T extends readonly string[]>(values: T, value: unknown): T[number] {
  check(typeof value === 'string' && (values as readonly string[]).includes(value));
  return value;
}
function amount(value: unknown, max = maxMinor) {
  check(typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= max);
  return value;
}
function string(value: unknown) {
  check(typeof value === 'string' && value.length > 0 && value.length <= 128);
  return value;
}
function digest(input: Input) {
  return createHash('sha256')
    .update(
      JSON.stringify(
        Object.keys(input)
          .sort()
          .map((k) => [k, input[k]]),
      ),
    )
    .digest('hex');
}
function rec(db: Db, a: MarketingActor, action: string, id: string, at: string) {
  db.prepare('INSERT INTO mm_audit VALUES(?,?,?,?,?,?)').run(
    randomUUID(),
    a.organization,
    a.subject,
    action,
    id,
    at,
  );
}
function draft(db: Db, a: MarketingActor, kind: string, id: unknown) {
  const row = db
    .prepare('SELECT * FROM mm_drafts WHERE id=? AND org=? AND kind=?')
    .get(string(id), a.organization, kind);
  check(row, 'not_found');
  return row;
}
function lead(db: Db, a: MarketingActor, id: unknown) {
  const row = db.prepare('SELECT * FROM mm_leads WHERE id=? AND org=?').get(string(id), a.organization);
  check(row, 'not_found');
  return row;
}
function streamFor(category: string) {
  return category === 'partner_application' ? 'partner' : 'customer';
}
function baseDraft(row: Row, a: MarketingActor): MarketingDraft {
  return {
    id: String(row.id),
    status: row.status as MarketingDraft['status'],
    canReview: row.status === 'draft' && row.maker !== a.subject && verifier(a),
    createdAt: String(row.created),
  };
}
function allocate(total: number, percent: number) {
  const customerMinor = Math.floor((total * percent) / 100);
  return { customerMinor, partnerMinor: total - customerMinor };
}
function budgetView(rows: Row[], a: MarketingActor): MarketingBudget {
  const proposals: BudgetPlan[] = rows
    .filter((row) => row.kind === 'budget')
    .map((row) => {
      const { totalMinor, customerPercent } = JSON.parse(String(row.payload));
      return { ...baseDraft(row, a), totalMinor, customerPercent, ...allocate(totalMinor, customerPercent) };
    });
  const effective = rows
    .filter((r) => r.kind === 'budget' && r.status === 'approved')
    .sort((x, y) => Number(y.decision_sequence) - Number(x.decision_sequence))[0];
  const approved = effective ? proposals.find((p) => p.id === effective.id) : undefined;
  const customerPercent = approved?.customerPercent ?? 90;
  return {
    currency: 'BDT',
    customerPercent,
    partnerPercent: 100 - customerPercent,
    totalMinor: approved?.totalMinor ?? null,
    customerMinor: approved?.customerMinor ?? null,
    partnerMinor: approved?.partnerMinor ?? null,
    proposals,
  };
}
function projectLead(db: Db, row: Row, signals: MarketingSignals): MarketingLead {
  const order = signals.orders.find((o) => o.id === row.order_id && o.contactRef === row.contact);
  const contactConsent = row.contact
    ? db.prepare('SELECT state FROM mm_contact_consent WHERE org=? AND contact=?').get(row.org, row.contact)
    : null;
  const consent = String(contactConsent?.state ?? row.consent) as MarketingLead['consent'];
  return {
    id: String(row.id),
    source: row.source as MarketingLead['source'],
    category: row.category as MarketingLead['category'],
    contactRef: row.contact ? String(row.contact) : null,
    campaignId: row.campaign ? String(row.campaign) : null,
    consent,
    followUpEligible: !!row.contact && consent === 'granted',
    orderId: order?.id ?? null,
    conversion: order?.paid ? 'verified_payment' : order ? 'confirmed_order' : 'inquiry',
    createdAt: String(row.created),
  };
}
function analytics(
  db: Db,
  org: string,
  signals: MarketingSignals,
  campaigns: MarketingCampaign[],
  leads: MarketingLead[],
): MarketingAnalytics {
  const reports = db
    .prepare(
      `SELECT r.* FROM mm_reports r WHERE r.org=? AND r.rowid=(
    SELECT max(last.rowid) FROM mm_reports last WHERE last.org=r.org AND last.campaign=r.campaign)`,
    )
    .all(org);
  const measured = new Set(reports.map((r) => r.campaign));
  const campaignMap = new Map(campaigns.map((c) => [c.id, c]));
  const acquisition = leads.filter(
    (l) =>
      l.campaignId && campaignMap.get(l.campaignId)?.stream === 'customer' && l.category === 'medical_service',
  );
  const attributed = acquisition.flatMap((l) => {
    const o = signals.orders.find((order) => order.id === l.orderId && order.contactRef === l.contactRef);
    return o && Date.parse(o.createdAt) >= Date.parse(l.createdAt) ? [{ order: o, campaign: l.campaignId! }] : [];
  });
  const measuredCustomer = reports.filter((r) => campaignMap.get(String(r.campaign))?.stream === 'customer');
  const summed = (rows: Row[], field: string) =>
    rows.length ? rows.reduce((s, r) => s + Number(r[field]), 0) : null;
  const paid = attributed.filter((p) => p.order.paid);
  const measuredPaid = paid.filter((p) => measured.has(p.campaign));
  const measuredLeads = acquisition.filter((l) => measured.has(l.campaignId!)).length;
  const firstCustomers = new Set(
    measuredPaid
      .filter(
        (p) =>
          !signals.orders.some(
            (o) =>
              o.contactRef === p.order.contactRef &&
              o.paid &&
              Date.parse(o.createdAt) < Date.parse(p.order.createdAt),
          ),
      )
      .map((p) => p.order.contactRef),
  );
  const customerSpend = summed(measuredCustomer, 'spend');
  const ratio = (n: number, d: number) => Math.round((n / d) * 10000) / 10000;
  const partner = leads.filter((l) => l.category === 'partner_application');
  const scopedPartner = partner.filter(
    (l) => l.campaignId && campaignMap.get(l.campaignId)?.stream === 'partner' && l.contactRef,
  );
  const attributablePartners = scopedPartner.filter((l) => {
    const applied = signals.partnerContacts.get(l.contactRef!);
    return applied !== undefined && applied >= Date.parse(l.createdAt);
  });
  return {
    synthetic: true,
    impressions: summed(reports, 'impressions'),
    visits: summed(reports, 'visits'),
    spendMinor: summed(reports, 'spend'),
    inquiries: Number(db.prepare('SELECT count(*) n FROM mm_inquiries WHERE org=?').get(org)?.n ?? 0),
    leads: leads.length,
    applications: signals.applications,
    confirmedOrders: signals.hasOrders ? signals.orders.length : null,
    verifiedPayments: signals.hasPayments ? signals.orders.filter((o) => o.paid).length : null,
    attributedOrders: attributed.length,
    attributedPaid: paid.length,
    costPerLeadMinor: customerSpend !== null && measuredLeads ? Math.round(customerSpend / measuredLeads) : null,
    customerAcquisitionCostMinor:
      customerSpend !== null && firstCustomers.size ? Math.round(customerSpend / firstCustomers.size) : null,
    conversionRate: acquisition.length ? ratio(attributed.length, acquisition.length) : null,
    returnOnAdSpend:
      customerSpend !== null &&
      customerSpend > 0 &&
      measuredPaid.length > 0 &&
      measuredPaid.every((p) => p.order.netReceivedMinor !== null)
        ? ratio(
            measuredPaid.reduce((s, p) => s + p.order.netReceivedMinor!, 0),
            customerSpend,
          )
        : null,
    partnerCampaigns: campaigns.filter((c) => c.stream === 'partner').length,
    partnerLeads: partner.length,
    partnerApplications:
      scopedPartner.length && scopedPartner.every((l) => signals.partnerContacts.has(l.contactRef!))
        ? attributablePartners.length
        : null,
  };
}
function setConsent(db: Db, a: MarketingActor, contact: string, consent: string, at: string) {
  db.prepare(
    `INSERT INTO mm_contact_consent VALUES(?,?,?,?) ON CONFLICT(org,contact)
    DO UPDATE SET state=excluded.state,observed=excluded.observed`,
  ).run(a.organization, contact, consent, at);
}
function execute(db: Db, a: MarketingActor, x: Input, at: string, signals: () => MarketingSignals): string {
  const action = String(x.action);
  if (['campaign.review', 'content.review', 'budget.review'].includes(action)) {
    fields(x, ['id', 'decision']);
    check(verifier(a), 'forbidden');
    const kind = action.split('.')[0],
      row = draft(db, a, kind, x.id);
    check(row.maker !== a.subject, 'forbidden');
    check(row.status === 'draft', 'conflict');
    const decision = member(['approve', 'reject'] as const, x.decision);
    db.prepare('UPDATE mm_drafts SET status=?,checker=? WHERE id=?').run(
      decision === 'approve' ? 'approved' : 'rejected',
      a.subject,
      row.id,
    );
    return String(row.id);
  }
  if (action === 'campaign.create' || action === 'content.create' || action === 'budget.propose') {
    const kind = action.split('.')[0],
      id = 'MM-' + randomUUID();
    let payload: Record<string, unknown>;
    if (kind === 'campaign') {
      fields(x, ['stream', 'channel', 'asset', 'district', 'plannedMinor', 'contentId']);
      const stream = member(marketingStreams, x.stream),
        channel = member(marketingChannels, x.channel),
        asset = member(marketingAssets, x.asset);
      check(
        stream === 'partner'
          ? ['partner_recruitment', 'education', 'social_post', 'website_banner'].some((v) => v === asset)
          : asset !== 'partner_recruitment',
      );
      const district = x.district == null ? null : string(x.district);
      check(!district || partnerDistricts.some((d) => d.district === district));
      let contentId: string | null = null;
      if (x.contentId != null) {
        const c = draft(db, a, 'content', x.contentId);
        check(c.status === 'approved' && JSON.parse(String(c.payload)).asset === asset, 'conflict');
        contentId = String(c.id);
      }
      payload = {
        stream,
        channel,
        asset,
        district,
        plannedMinor: amount(x.plannedMinor ?? 0),
        contentId,
        copy: marketingAssetCopy[asset],
        provider: ['landing_page', 'organic'].includes(channel) ? 'web' : 'meta_ads',
        destination: channel === 'click_to_whatsapp' ? 'official_meta_whatsapp' : 'medical_website',
        audience: channel === 'authorized_retargeting' ? 'consent_required' : 'service_area',
        landingPath: stream === 'customer' ? '/medical/customer' : '/medical/partners/apply',
        publication: 'draft_only',
      };
    } else if (kind === 'content') {
      fields(x, ['asset']);
      const asset = member(marketingAssets, x.asset);
      payload = { asset, copy: marketingAssetCopy[asset], publication: 'unpublished' };
    } else {
      fields(x, ['totalMinor', 'customerPercent']);
      payload = { totalMinor: amount(x.totalMinor), customerPercent: amount(x.customerPercent, 100) };
    }
    db.prepare('INSERT INTO mm_drafts VALUES(?,?,?,?,?,?,?,?)').run(
      id,
      a.organization,
      kind,
      a.subject,
      'draft',
      null,
      at,
      JSON.stringify(payload),
    );
    return id;
  }
  if (action === 'lead.create') {
    fields(x, ['source', 'category', 'contactRef', 'campaignId', 'consent']);
    const source = member(marketingSources, x.source),
      category = member(marketingCategories, x.category),
      consent = member(marketingConsents, x.consent);
    const contact = x.contactRef == null ? null : string(x.contactRef);
    if (contact)
      check(
        ['DEMO-CONTACT-A', 'DEMO-CONTACT-B'].includes(contact) ||
          signals().contacts.includes(contact) ||
          signals().partnerContacts.has(contact),
        'not_found',
      );
    check(contact !== null || consent !== 'granted');
    const campaignId = x.campaignId == null ? null : string(x.campaignId);
    if (campaignId) {
      const c = draft(db, a, 'campaign', campaignId);
      check(c.status === 'approved' && JSON.parse(String(c.payload)).stream === streamFor(category), 'conflict');
    }
    const prior = contact
      ? db
          .prepare('SELECT id FROM mm_leads WHERE org=? AND contact=? AND category=?')
          .get(a.organization, contact, category)
      : null;
    const id = prior ? String(prior.id) : 'ML-' + randomUUID();
    if (!prior)
      db.prepare('INSERT INTO mm_leads VALUES(?,?,?,?,?,?,?,?,?)').run(
        id,
        a.organization,
        source,
        category,
        contact,
        campaignId,
        consent,
        null,
        at,
      );
    if (contact) {
      const current = db
        .prepare('SELECT state FROM mm_contact_consent WHERE org=? AND contact=?')
        .get(a.organization, contact);
      if (!current || consent === 'denied' || (current.state === 'unknown' && consent === 'granted'))
        setConsent(db, a, contact, consent, at);
    }
    db.prepare('INSERT INTO mm_inquiries VALUES(?,?,?,?)').run(randomUUID(), a.organization, id, at);
    return id;
  }
  if (action === 'lead.consent') {
    fields(x, ['id', 'consent']);
    const row = lead(db, a, x.id);
    const consent = member(marketingConsents, x.consent);
    check(row.contact && consent !== 'unknown');
    setConsent(db, a, String(row.contact), consent, at);
    return String(row.id);
  }
  if (action === 'lead.link') {
    fields(x, ['id', 'orderId']);
    const row = lead(db, a, x.id);
    const id = string(x.orderId);
    check(row.category !== 'partner_application' && row.contact, 'forbidden');
    const owned = signals().orders.some((o) => o.id === id && o.contactRef === row.contact);
    check(owned, 'not_found');
    check(!row.order_id || row.order_id === id, 'conflict');
    const other = db
      .prepare('SELECT id FROM mm_leads WHERE org=? AND order_id=? AND id<>?')
      .get(a.organization, id, row.id);
    check(!other, 'conflict');
    db.prepare('UPDATE mm_leads SET order_id=? WHERE id=?').run(id, row.id);
    return String(row.id);
  }
  throw new MarketingError('invalid_input');
}
export function createMedicalMarketingStore(directory: string, clock: () => number = Date.now) {
  function access<T>(actor: MarketingActor, write: boolean, work: (db: Db, now: number) => T): T {
    actorValid(actor);
    const sqlite = process.getBuiltinModule('node:sqlite') as
      | { DatabaseSync: new (path: string) => Db }
      | undefined;
    if (!sqlite) throw new Error('Local marketing storage unavailable');
    const db = new sqlite.DatabaseSync(join(directory, 'medical-marketing.sqlite'));
    try {
      db.exec('PRAGMA foreign_keys=ON;PRAGMA busy_timeout=5000;');
      db.exec(ddl);
      attachMarketingSources(db, directory);
      db.exec(write ? 'BEGIN IMMEDIATE' : 'BEGIN');
      try {
        const result = work(db, clock());
        db.exec('COMMIT');
        return result;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    } finally {
      db.close();
    }
  }
  return {
    view(actor: MarketingActor, section: MarketingSection): MarketingView {
      member(marketingSections, section);
      return access(actor, false, (db, now) => {
        const signals = readMarketingSignals(
          db,
          actor.organization,
          now,
          section === 'geography' || section === 'overview',
        );
        const rows = db
          .prepare(
            `SELECT d.*,(SELECT max(a.rowid) FROM mm_audit a WHERE a.org=d.org AND a.record=d.id AND (a.action='budget.review' OR a.action LIKE 'budget.review.%')) decision_sequence
          FROM mm_drafts d WHERE d.org=? ORDER BY d.rowid DESC`,
          )
          .all(actor.organization);
        const campaigns: MarketingCampaign[] = rows
          .filter((row) => row.kind === 'campaign')
          .map((row) => ({ ...baseDraft(row, actor), ...JSON.parse(String(row.payload)) }));
        const content: MarketingContent[] = rows
          .filter((row) => row.kind === 'content')
          .map((row) => ({ ...baseDraft(row, actor), ...JSON.parse(String(row.payload)) }));
        const leads = db
          .prepare('SELECT * FROM mm_leads WHERE org=? ORDER BY rowid DESC')
          .all(actor.organization)
          .map((row) => projectLead(db, row, signals));
        const historyPrefix =
          section === 'leads'
            ? 'lead'
            : section === 'content'
              ? 'content'
              : section === 'budget'
                ? 'budget'
                : ['campaigns', 'customer_campaigns', 'partner_campaigns'].includes(section)
                  ? 'campaign'
                  : null;
        const history = historyPrefix
          ? db
              .prepare(
                `SELECT action,record,at FROM mm_audit WHERE org=? AND substr(action,1,instr(action,'.')-1)=?
          ORDER BY rowid DESC LIMIT 50`,
              )
              .all(actor.organization, historyPrefix)
              .filter(
                (r) =>
                  !['customer_campaigns', 'partner_campaigns'].includes(section) ||
                  campaigns.some((c) => c.id === r.record && section === c.stream + '_campaigns'),
              )
              .map((r) => ({ action: String(r.action), record: String(r.record), at: String(r.at) }))
          : [];
        return {
          section,
          synthetic: true,
          history,
          campaigns: campaigns.filter((c) =>
            section === 'customer_campaigns'
              ? c.stream === 'customer'
              : section === 'partner_campaigns'
                ? c.stream === 'partner'
                : true,
          ),
          content,
          leads: section === 'leads' ? leads : [],
          budget: budgetView(rows, actor),
          geography: signals.geography,
          analytics: analytics(db, actor.organization, signals, campaigns, leads),
          contactChoices:
            section === 'leads' ? [...new Set([...signals.contacts, ...signals.partnerContacts.keys()])] : [],
          linkChoices:
            section === 'leads' ? signals.orders.map((o) => ({ orderId: o.id, contactRef: o.contactRef })) : [],
        };
      });
    },
    command(actor: MarketingActor, raw: unknown): { id: string } {
      actorValid(actor);
      const x = asInput(raw);
      check(typeof x.key === 'string' && /^[\w.:-]{8,128}$/.test(x.key) && typeof x.action === 'string');
      const key = x.key;
      if (['campaign.review', 'content.review', 'budget.review'].includes(x.action))
        check(verifier(actor), 'forbidden');
      return access(actor, true, (db, now) => {
        const fingerprint = digest(x),
          prior = db
            .prepare('SELECT * FROM mm_commands WHERE org=? AND actor=? AND key=?')
            .get(actor.organization, actor.subject, key);
        if (prior) {
          check(prior.fingerprint === fingerprint, 'conflict');
          return { id: String(prior.result) };
        }
        let snapshot: MarketingSignals | undefined;
        const id = execute(
          db,
          actor,
          x,
          new Date(now).toISOString(),
          () => (snapshot ??= readMarketingSignals(db, actor.organization, now, false)),
        );
        const auditAction =
          String(x.action) +
          (String(x.action).endsWith('.review')
            ? '.' + String(x.decision)
            : ['lead.create', 'lead.consent'].includes(String(x.action))
              ? '.' + String(x.consent)
              : '');
        rec(db, actor, auditAction, id, new Date(now).toISOString());
        db.prepare('INSERT INTO mm_commands VALUES(?,?,?,?,?)').run(
          actor.organization,
          actor.subject,
          key,
          fingerprint,
          id,
        );
        return { id };
      });
    },
    // Test-only cumulative, synthetic reporting import. The dashboard has no
    // ad spend writer. Missing source evidence yields null for derived metrics.
    recordSyntheticReport(
      actor: MarketingActor,
      input: { campaignId: string; reportId: string; impressions: number; visits: number; spendMinor: number },
    ) {
      actorValid(actor);
      check(verifier(actor), 'forbidden');
      check(/^DEMO-REPORT-[a-zA-Z0-9_-]{4,80}$/.test(input.reportId));
      const { campaignId, reportId } = input,
        impressions = amount(input.impressions),
        visits = amount(input.visits),
        spend = amount(input.spendMinor);
      return access(actor, true, (db, now) => {
        const campaign = draft(db, actor, 'campaign', campaignId);
        check(campaign.status === 'approved', 'conflict');
        const prior = db
          .prepare('SELECT * FROM mm_reports WHERE org=? AND id=?')
          .get(actor.organization, reportId);
        if (prior) {
          check(
            prior.campaign === campaignId &&
              prior.impressions === impressions &&
              prior.visits === visits &&
              prior.spend === spend,
            'conflict',
          );
          return;
        }
        const latest = db
          .prepare('SELECT * FROM mm_reports WHERE org=? AND campaign=? ORDER BY rowid DESC LIMIT 1')
          .get(actor.organization, campaignId);
        check(
          !latest ||
            (impressions >= Number(latest.impressions) &&
              visits >= Number(latest.visits) &&
              spend >= Number(latest.spend)),
          'conflict',
        );
        db.prepare('INSERT INTO mm_reports VALUES(?,?,?,?,?,?)').run(
          reportId,
          actor.organization,
          campaignId,
          impressions,
          visits,
          spend,
        );
        rec(db, actor, 'report.synthetic', reportId, new Date(now).toISOString());
      });
    },
  };
}
