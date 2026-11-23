import { randomUUID } from 'node:crypto';
import { closeSync, mkdirSync, openSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

export const localIntakeFile = () => join(homedir(), 'Library', 'Application Support', 'ProbashLink', 'public-marketplace-demo', 'partner-applications.sqlite');
export const validSubmissionKey = key => typeof key === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(key);
export class SubmissionConflict extends Error {}

export function isLocalIntakeRequest(request, env, { allowRead = false } = {}) {
  if (env.NODE_ENV !== 'development' || env.VERCEL || env.VERCEL_ENV || env.NETLIFY) return false;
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
  const localRead = allowRead && request.method === 'GET' && origin === null;
  return wire.port === url.port && (origin === wire.origin || localRead) &&
    (!site || site === 'same-origin') && (!forwardedHost || forwardedHost === host) &&
    (!forwardedProto || forwardedProto === 'http');
}

/**
 * Local central-review inbox only. An immutable row atomically binds the submission
 * key to its normalised application and receipt, including across processes.
 * @param {string} key
 * @param {import('./agency-application').PartnerApplication} application
 * @param {string} file
 * @returns {{created:boolean, receipt:import('./agency-application').PartnerReceipt}}
 */
export function saveLocalApplication(key, application, file = localIntakeFile()) {
  if (!validSubmissionKey(key)) throw new TypeError('INVALID_SUBMISSION_KEY');
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  closeSync(openSync(file, 'a', 0o600));
  const db = new DatabaseSync(file);
  try {
    db.exec(`PRAGMA busy_timeout=2500;
      CREATE TABLE IF NOT EXISTS agency_applications (
        submission_key TEXT PRIMARY KEY,
        reference TEXT NOT NULL UNIQUE,
        schema_version INTEGER NOT NULL CHECK (schema_version = 1),
        status TEXT NOT NULL CHECK (status = 'review-pending'),
        received_at TEXT NOT NULL,
        application_json TEXT NOT NULL
      )`);
    const payload = JSON.stringify(application);
    const proposed = 'PL-AG-' + randomUUID().slice(0, 18).replaceAll('-', '').toUpperCase();
    const result = db.prepare(`INSERT INTO agency_applications
      (submission_key, reference, schema_version, status, received_at, application_json)
      VALUES (?, ?, 1, 'review-pending', ?, ?) ON CONFLICT(submission_key) DO NOTHING`)
      .run(key, proposed, new Date().toISOString(), payload);
    const saved = db.prepare('SELECT reference, received_at, application_json FROM agency_applications WHERE submission_key = ?').get(key);
    if (saved.application_json !== payload) throw new SubmissionConflict('SUBMISSION_KEY_CONFLICT');
    return {
      created: Number(result.changes) === 1,
      receipt: { reference: saved.reference, receivedAt: saved.received_at, status: 'review-pending', mode: 'local-demo' },
    };
  } finally {
    db.close();
  }
}
