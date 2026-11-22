import { randomUUID } from 'node:crypto';
import { closeSync, mkdirSync, openSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

export const localIntakeFile = () => join(homedir(), 'Library', 'Application Support', 'ProbashLink', 'public-marketplace-demo', 'partner-applications.sqlite');
export const validSubmissionKey = key => typeof key === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(key);
export class SubmissionConflict extends Error {}
export class DuplicateApplication extends Error {}
export class ApplicationReviewError extends Error {}

export const isLocalIntakeEnvironment = env =>
  env.NODE_ENV === 'development' && !env.VERCEL && !env.VERCEL_ENV && !env.NETLIFY;

export function isLocalIntakeRequest(request, env, { allowRead = false } = {}) {
  if (!isLocalIntakeEnvironment(env)) return false;
  const url = new URL(request.url);
  const host = request.headers.get('host') || '';
  const local = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/;
  if (url.protocol !== 'http:' || !local.test(url.host) || !local.test(host)) return false;
  const wire = new URL('http://' + host);
  const site = request.headers.get('sec-fetch-site');
  const forwardedHost = request.headers.get('x-forwarded-host');
  const forwardedProto = request.headers.get('x-forwarded-proto');
  const peers = [request.headers.get('x-forwarded-for'), request.headers.get('x-real-ip')].filter(Boolean).join(',');
  const loopbackPeer = /^(?:127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/i;
  if (request.headers.has('forwarded') || (peers && !peers.split(',').every(peer => loopbackPeer.test(peer.trim())))) return false;
  const origin = request.headers.get('origin');
  const read = allowRead && request.method === 'GET';
  return wire.port === url.port && (origin === wire.origin || (read && origin === null)) &&
    (!site || site === 'same-origin') && (!forwardedHost || forwardedHost === host) &&
    (!forwardedProto || forwardedProto === 'http');
}

function withDatabase(file, action) {
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  closeSync(openSync(file, 'a', 0o600));
  const db = new DatabaseSync(file);
  try {
    db.exec(`PRAGMA busy_timeout=2500;
      PRAGMA foreign_keys=ON;
      CREATE TABLE IF NOT EXISTS agency_applications (
        submission_key TEXT PRIMARY KEY,
        reference TEXT NOT NULL UNIQUE,
        schema_version INTEGER NOT NULL CHECK (schema_version = 1),
        status TEXT NOT NULL CHECK (status = 'review-pending'),
        received_at TEXT NOT NULL,
        application_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS agency_application_received
        ON agency_applications (received_at DESC, reference DESC);
      CREATE TABLE IF NOT EXISTS agency_application_identities (
        reference TEXT PRIMARY KEY REFERENCES agency_applications(reference),
        licence_key TEXT,
        organisation_key TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS agency_application_licence
        ON agency_application_identities (licence_key);
      CREATE INDEX IF NOT EXISTS agency_application_organisation
        ON agency_application_identities (organisation_key);
      CREATE TABLE IF NOT EXISTS agency_application_reviews (
        reference TEXT PRIMARY KEY REFERENCES agency_applications(reference),
        status TEXT NOT NULL CHECK (status IN ('approved', 'rejected')),
        evidence TEXT NOT NULL CHECK (length(trim(evidence)) BETWEEN 1 AND 500),
        reviewed_at TEXT NOT NULL,
        reviewer_id TEXT NOT NULL,
        organization_id TEXT NOT NULL
      )`);
    return action(db);
  } finally {
    db.close();
  }
}

function transaction(db, action) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = action();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

const applicationSelect = `
  SELECT a.reference, a.received_at, a.application_json,
    COALESCE(r.status, a.status) AS status, r.reviewed_at, r.evidence, r.reviewer_id, r.organization_id
  FROM agency_applications a LEFT JOIN agency_application_reviews r USING (reference)`;

/** @returns {import('./agency-application').PartnerReceipt} */
function receiptFor(row) {
  return {
    reference: row.reference, receivedAt: row.received_at, status: row.status, mode: 'local-demo',
    ...(row.reviewed_at ? { reviewedAt: row.reviewed_at } : {}),
  };
}

const normalized = value => value.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase();
function identity({ details }) {
  const licence = normalized(details.licence)
    .replace(/[০-৯]/gu, digit => String('০১২৩৪৫৬৭৮৯'.indexOf(digit)))
    .replace(/[\s\p{Dash_Punctuation}]+/gu, '');
  return {
    licence: licence ? details.type + ':' + licence : null,
    organisation: JSON.stringify([details.type, normalized(details.name), normalized(details.email)]),
  };
}

// Existing submissions keep their original payloads, references and idempotency keys.
function indexEarlierApplications(db, insertIdentity) {
  const earlier = db.prepare(`SELECT a.reference, a.application_json
    FROM agency_applications a WHERE NOT EXISTS
      (SELECT 1 FROM agency_application_identities i WHERE i.reference = a.reference)`).all();
  for (const row of earlier) {
    const keys = identity(JSON.parse(row.application_json));
    insertIdentity.run(row.reference, keys.licence, keys.organisation);
  }
}

/**
 * Atomic key replay and duplicate checks extend the existing local submission store.
 * @param {string} key
 * @param {import('./agency-application').PartnerApplication} application
 * @param {string} file
 * @returns {{created:boolean, receipt:import('./agency-application').PartnerReceipt}}
 */
export function saveLocalApplication(key, application, file = localIntakeFile()) {
  if (!validSubmissionKey(key)) throw new TypeError('INVALID_SUBMISSION_KEY');
  return withDatabase(file, db => transaction(db, () => {
    const payload = JSON.stringify(application);
    const saved = db.prepare(applicationSelect + ' WHERE a.submission_key = ?').get(key);
    if (saved) {
      if (saved.application_json !== payload) throw new SubmissionConflict('SUBMISSION_KEY_CONFLICT');
      return { created: false, receipt: receiptFor(saved) };
    }
    const keys = identity(application);
    const insertIdentity = db.prepare('INSERT INTO agency_application_identities VALUES (?, ?, ?)');
    indexEarlierApplications(db, insertIdentity);
    const duplicate = db.prepare(`SELECT 1 FROM agency_application_identities i
      LEFT JOIN agency_application_reviews r USING (reference)
      WHERE (r.status IS NULL OR r.status = 'approved')
        AND (i.licence_key = ? OR (i.organisation_key = ? AND (i.licence_key IS NULL OR ? IS NULL)))
      LIMIT 1`).get(keys.licence, keys.organisation, keys.licence);
    if (duplicate) throw new DuplicateApplication('DUPLICATE_APPLICATION');

    const proposed = 'PL-AG-' + randomUUID().slice(0, 18).replaceAll('-', '').toUpperCase();
    const receivedAt = new Date().toISOString();
    db.prepare(`INSERT INTO agency_applications
      (submission_key, reference, schema_version, status, received_at, application_json)
      VALUES (?, ?, 1, 'review-pending', ?, ?)`).run(key, proposed, receivedAt, payload);
    insertIdentity.run(proposed, keys.licence, keys.organisation);
    return { created: true, receipt: { reference: proposed, receivedAt, status: 'review-pending', mode: 'local-demo' } };
  }));
}

export function readLocalApplicationStatus(reference, key, file = localIntakeFile()) {
  return withDatabase(file, db => {
    const row = db.prepare(applicationSelect + ' WHERE a.reference = ? AND a.submission_key = ?').get(reference, key);
    return row ? receiptFor(row) : null;
  });
}

/** @returns {{applications:import('./agency-application').ApplicationReviewRow[], hasMore:boolean}} */
export function listLocalApplications(status, page, file = localIntakeFile()) {
  const size = 20;
  return withDatabase(file, db => {
    const rows = db.prepare(applicationSelect + `
      WHERE (? = 'all' OR COALESCE(r.status, a.status) = ?)
      ORDER BY a.received_at DESC, a.reference DESC LIMIT ? OFFSET ?`).all(status, status, size + 1, page * size);
    return { applications: rows.slice(0, size).map(row => ({
      ...receiptFor(row), application: JSON.parse(row.application_json), evidence: row.evidence,
    })), hasMore: rows.length > size };
  });
}

/**
 * Final review appends an audited decision without granting access or publishing an agency.
 * @param {{reference:string, decision:import('./agency-application').ApplicationDecision, evidence:string, reviewerId:string, organizationId:string}} input
 */
export function reviewLocalApplication({ reference, decision, evidence, reviewerId, organizationId }, file = localIntakeFile()) {
  return withDatabase(file, db => transaction(db, () => {
    const select = db.prepare(applicationSelect + ' WHERE a.reference = ?');
    const row = select.get(reference);
    if (!row) throw new ApplicationReviewError('APPLICATION_NOT_FOUND');
    if (row.reviewed_at) {
      if (row.status === decision && row.evidence === evidence &&
          row.reviewer_id === reviewerId && row.organization_id === organizationId) return receiptFor(row);
      throw new ApplicationReviewError('APPLICATION_ALREADY_REVIEWED');
    }
    if (decision === 'approved' && !identity(JSON.parse(row.application_json)).licence)
      throw new ApplicationReviewError('LICENCE_REQUIRED');
    db.prepare('INSERT INTO agency_application_reviews VALUES (?, ?, ?, ?, ?, ?)')
      .run(reference, decision, evidence, new Date().toISOString(), reviewerId, organizationId);
    return receiptFor(select.get(reference));
  }));
}
