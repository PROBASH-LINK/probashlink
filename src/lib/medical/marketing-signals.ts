import 'server-only';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { AssignmentDb } from './assignment-store';
import { partnerDistricts } from './partner-geography';
import { partnerAssignable, type PartnerProfile } from './partner-registry';
import type { MarketingGeo } from './marketing-types';

type Db = AssignmentDb;
export type MarketingSourceOrder = {
  id: string;
  contactRef: string;
  district: string;
  createdAt: string;
  paid: boolean;
  netReceivedMinor: number | null;
};
export type MarketingSignals = {
  orders: MarketingSourceOrder[];
  hasOrders: boolean;
  hasPayments: boolean;
  applications: number | null;
  contacts: string[];
  geography: MarketingGeo[];
  partnerContacts: Map<string, number>;
};
export function attachMarketingSources(db: Db, directory: string) {
  for (const [schema, file] of [
    ['orders', 'orders.sqlite'],
    ['partners', 'partners.sqlite'],
  ] as const) {
    const path = join(directory, file);
    if (existsSync(path)) db.prepare('ATTACH DATABASE ? AS ' + schema).run(pathToFileURL(path).href + '?mode=ro');
  }
}
function has(db: Db, schema: 'orders' | 'partners', name: string) {
  return (
    !!db
      .prepare('PRAGMA database_list')
      .all()
      .find((row) => row.name === schema) &&
    !!db.prepare('SELECT 1 FROM ' + schema + ".sqlite_schema WHERE type='table' AND name=?").get(name)
  );
}
function contactRef(org: string, owner: string) {
  return (
    'MC-' +
    createHash('sha256')
      .update(JSON.stringify(['medical-marketing-v1', org, owner]))
      .digest('hex')
      .slice(0, 32)
  );
}
function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

export function readMarketingSignals(
  db: Db,
  org: string,
  now: number,
  includeGeography: boolean,
): MarketingSignals {
  const hasOrders = has(db, 'orders', 'orders') && has(db, 'orders', 'audit');
  const hasPayments = hasOrders && has(db, 'orders', 'verified_receipts');
  const captures = hasPayments && has(db, 'partners', 'mf_captures') && has(db, 'partners', 'mf_intents');
  const refunds = captures && has(db, 'partners', 'mf_operations');
  const scopedOrder = `o.org=? AND o.id GLOB 'MED-????????-????-????-????-????????????' AND json_extract(o.data,'$.id')=o.id
    AND coalesce(json_extract(o.data,'$.sector'),'medical')='medical' AND EXISTS
    (SELECT 1 FROM orders.audit a WHERE a.org=o.org AND a.owner=o.owner AND a.order_id=o.id AND a.action='order.created')`;
  const raw = hasOrders
    ? db
        .prepare(
          `SELECT o.id,o.owner,json_extract(o.data,'$.district') AS district,
    json_extract(o.data,'$.createdAt') AS created_at,
    ${
      hasPayments
        ? `EXISTS(SELECT 1 FROM orders.verified_receipts r WHERE r.order_id=o.id AND
       EXISTS(SELECT 1 FROM orders.audit v WHERE v.org=o.org AND v.owner=o.owner AND v.order_id=o.id AND
       v.action IN ('finance.payment_verified','payment.fixture_verified')))`
        : '0'
    } AS receipt_verified,
    ${
      captures
        ? `(SELECT i.amount FROM partners.mf_captures c JOIN partners.mf_intents i ON i.id=c.intent_id
      JOIN orders.verified_receipts r ON r.receipt_ref=c.receipt_ref AND r.order_id=i.order_id
      WHERE i.order_id=o.id AND i.organization=o.org)`
        : 'NULL'
    } AS received,
    ${
      refunds
        ? `(SELECT coalesce(sum(amount),0) FROM partners.mf_operations x WHERE x.organization=o.org
       AND x.order_id=o.id AND x.kind='refund' AND x.state='posted')`
        : '0'
    } AS refunded
    FROM orders.orders o WHERE ${scopedOrder}`,
        )
        .all(org)
    : [];
  const orders: MarketingSourceOrder[] = raw.map((row) => {
    const received = numberOrNull(row.received),
      refunded = numberOrNull(row.refunded);
    return {
      id: String(row.id),
      contactRef: contactRef(org, String(row.owner)),
      district:
        partnerDistricts.find((x) => x.district === row.district || x.districtBn === row.district)?.district ?? '',
      createdAt: String(row.created_at),
      paid: row.receipt_verified === 1,
      netReceivedMinor:
        row.receipt_verified === 1 && received !== null && refunded !== null && received >= refunded
          ? received - refunded
          : null,
    };
  });
  const drafts =
    hasOrders && has(db, 'orders', 'drafts') && has(db, 'orders', 'requests')
      ? db
          .prepare(
            "SELECT d.owner FROM orders.drafts d WHERE d.org=? AND NOT EXISTS (SELECT 1 FROM orders.requests r WHERE r.org=d.org AND r.owner=d.owner AND r.action='order.create' AND r.request_key=d.request_key)",
          )
          .all(org)
      : null;
  const applications = drafts ? orders.length + drafts.length : null;
  const contacts = Array.from(
    new Set([...orders.map((o) => o.contactRef), ...(drafts ?? []).map((d) => contactRef(org, String(d.owner)))]),
  );
  const geography: MarketingGeo[] = [];
  const partnerContacts = new Map<string, number>();
  const hasJobs = hasOrders && has(db, 'partners', 'ma_jobs');
  const scopedJobs = hasJobs
    ? db
        .prepare(
          `SELECT j.order_id,json_extract(j.data,'$.gap') gap,json_extract(j.data,'$.state') state
    FROM partners.ma_jobs j JOIN orders.orders o ON j.order_id=o.id
    WHERE ${scopedOrder} AND json_extract(j.data,'$.organization')=o.org AND json_extract(j.data,'$.orderId')=o.id`,
        )
        .all(org)
    : [];
  const jobsByOrder = new Map(scopedJobs.map((row) => [String(row.order_id), row]));
  // The partner registry predates organization columns. Only partners with an
  // actual offer for this organization's order have scoped registry evidence.
  // Other institutions' identities, licenses and applicant data never leave the source.
  const known =
    hasJobs && has(db, 'partners', 'ma_offers') && has(db, 'partners', 'applications')
      ? db
          .prepare(
            `
    SELECT DISTINCT a.owner,json_object(
      'partnerId',a.partner_id,'state',json_extract(a.data,'$.state'),'appliedAt',json_extract(a.data,'$.appliedAt'),
      'availability',json_extract(a.data,'$.availability'),'verification',json_extract(a.data,'$.verification'),
      'capabilities',json_extract(a.data,'$.capabilities'),'coverageDistricts',json_extract(a.data,'$.coverageDistricts'),
      'tasks',json((SELECT json_group_array(json_object('status',json_extract(t.value,'$.status'))) FROM json_each(a.data,'$.tasks') t))
    ) AS data, (SELECT count(*) FROM partners.ma_offers active
      WHERE active.partner=a.partner_id AND active.active=1) AS reserved
    FROM partners.applications a JOIN partners.ma_offers f ON f.partner=a.partner_id
    JOIN partners.ma_jobs j ON j.order_id=f.order_id JOIN orders.orders o ON o.id=j.order_id
    WHERE ${scopedOrder} AND json_extract(j.data,'$.organization')=o.org AND json_extract(j.data,'$.orderId')=o.id`,
          )
          .all(org)
      : [];
  const profiles = known.map((row) => ({
    profile: JSON.parse(String(row.data)) as PartnerProfile,
    reserved: Number(row.reserved),
    owner: String(row.owner),
  }));
  for (const { profile, owner } of profiles) {
    const applied = Date.parse(profile.appliedAt ?? '');
    if (Number.isFinite(applied)) partnerContacts.set(contactRef(org, owner), applied);
  }
  if (includeGeography)
    for (const { district, districtBn } of partnerDistricts) {
      const local = orders.filter((o) => o.district === district);
      const week = 7 * 86400000;
      const recent = local.filter((o) => {
        const age = now - Date.parse(o.createdAt);
        return age >= 0 && age < week;
      }).length;
      const previous = local.filter((o) => {
        const age = now - Date.parse(o.createdAt);
        return age >= week && age < 2 * week;
      }).length;
      const jobs = local.map((o) => jobsByOrder.get(o.id)).filter((row) => !!row);
      const gap = (name: string) =>
        jobs.filter((j) => j.state === 'manager_review_required' && j.gap === name).length;
      const coverageGaps = gap('coverage_gap'),
        capacityGaps = gap('capacity_gap'),
        repeatedFailures = gap('repeated_failure');
      const reasons: MarketingGeo['reasons'] = [];
      if (coverageGaps) reasons.push('coverage_gap');
      if (capacityGaps) reasons.push('capacity_gap');
      if (repeatedFailures) reasons.push('repeated_failures');
      if (previous > 0 && recent > previous) reasons.push('demand_growth');
      const eligible = profiles.filter(
        ({ profile, reserved }) =>
          profile.capabilities.includes('document_collection') &&
          partnerAssignable(profile, 'center_visit', district, reserved + 1, now),
      );
      const availableSlots = eligible.length
        ? eligible.reduce(
            (n, { profile, reserved }) =>
              n +
              profile.availability.capacity -
              reserved -
              profile.tasks.filter((t) => t.status !== 'complete').length,
            0,
          )
        : null;
      const demand = local.filter(
        (o) => !['assignment_closed', 'cancelled'].includes(String(jobsByOrder.get(o.id)?.state)),
      ).length;
      const enough =
        availableSlots !== null &&
        availableSlots >= Math.max(1, demand) &&
        !coverageGaps &&
        !capacityGaps &&
        !repeatedFailures;
      if (enough) reasons.push('sufficient_capacity');
      geography.push({
        district,
        districtBn,
        orders: local.length,
        recentOrders: recent,
        previousOrders: previous,
        coverageGaps,
        capacityGaps,
        repeatedFailures,
        availableSlots,
        reasons,
        recommendation: enough
          ? 'pause'
          : reasons.length
            ? 'recruit'
            : local.length
              ? 'monitor'
              : 'insufficient_evidence',
      });
    }
  return { orders, hasOrders, hasPayments, applications, contacts, geography, partnerContacts };
}
