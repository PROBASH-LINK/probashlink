import 'server-only';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { closeSync, lstatSync, openSync } from 'node:fs';
import { join } from 'node:path';
import type { CustomerOwner } from './customer-order';
import { customerPreviewDirectory } from './customer-order-directory';
import { medicalPreviewEnabled } from './foundation';

const cookieName = 'pl_medical_demo';
const cookiePath = '/api/medical/customer';
const lifetimeSeconds = 3600;
const minute = 60_000;

export class CustomerSessionError extends Error {
  constructor(readonly status: number, readonly code: string) { super(code); }
}

type Statement = {
  get(...values: (string | number)[]): Record<string, unknown> | undefined;
  run(...values: (string | number)[]): unknown;
};
type Database = { exec(sql: string): void; prepare(sql: string): Statement; close(): void };

function database(): Database {
  const file = join(customerPreviewDirectory(), 'customer-sessions.sqlite');
  try { closeSync(openSync(file, 'ax', 0o600)); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error; }
  const stat = lstatSync(file);
  if (!stat.isFile() || stat.nlink !== 1 || stat.uid !== process.getuid?.() || (stat.mode & 0o077) !== 0)
    throw new Error('Local preview unavailable');
  const sqlite = process.getBuiltinModule('node:sqlite') as { DatabaseSync: new (path: string) => Database } | undefined;
  if (!sqlite) throw new Error('Local preview unavailable');
  const db = new sqlite.DatabaseSync(file);
  try {
    db.exec(`PRAGMA busy_timeout = 3000;
      CREATE TABLE IF NOT EXISTS sessions (
        digest TEXT PRIMARY KEY, host TEXT NOT NULL, subject TEXT NOT NULL UNIQUE,
        organization TEXT NOT NULL, expires_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS rate_windows (
        bucket TEXT PRIMARY KEY, started INTEGER NOT NULL, uses INTEGER NOT NULL
      );`);
    return db;
  } catch (error) { db.close(); throw error; }
}

export function customerRequestHost(request: Request): string {
  const url = new URL(request.url);
  const host = request.headers.get('host') ?? '';
  if (!medicalPreviewEnabled(host) || url.pathname !== cookiePath) throw new CustomerSessionError(404, 'not_found');
  // Next development may normalize a numeric wire Host to localhost internally.
  const normalized = host === '127.0.0.1:' + url.port && url.hostname === 'localhost';
  if (url.protocol !== 'http:' || url.username || url.password || url.hash || (host !== url.host && !normalized))
    throw new CustomerSessionError(403, 'invalid_origin');
  const origin = request.headers.get('origin');
  const site = request.headers.get('sec-fetch-site');
  const write = request.method !== 'GET' && request.method !== 'HEAD';
  if (write && (request.method !== 'POST' || process.env.APP_ENV !== 'localqa' || process.env.PROBASHLINK_LOCAL_READ_ONLY !== 'true'))
    throw new CustomerSessionError(403, 'preview_read_only');
  if ((origin !== null || write) && origin !== 'http://' + host)
    throw new CustomerSessionError(403, 'invalid_origin');
  if (site !== null && site !== 'same-origin' && (write || site !== 'none'))
    throw new CustomerSessionError(403, 'invalid_origin');
  return host;
}

function digestFor(request: Request): string | null {
  const prefix = cookieName + '=';
  const matching = (request.headers.get('cookie') ?? '').split(';').map(value => value.trim()).filter(value => value.startsWith(prefix));
  if (matching.length !== 1) return null;
  const opaque = matching[0].slice(prefix.length);
  return /^[a-zA-Z0-9_-]{43}$/.test(opaque) ? createHash('sha256').update(opaque).digest('hex') : null;
}

const cookie = (token: string, seconds: number) =>
  `${cookieName}=${token}; Path=${cookiePath}; HttpOnly; SameSite=Strict; Max-Age=${seconds}`;

interface Session {
  owner: CustomerOwner;
  expiresAt: string;
}

function resolve(db: Database, host: string, digest: string | null, now: number): Session | null {
  if (!digest) return null;
  const row = db.prepare('SELECT subject, organization, expires_at FROM sessions WHERE digest=? AND host=? AND expires_at>?').get(digest, host, now);
  if (!row) return null;
  return { owner: {subject: String(row.subject), organization: String(row.organization)}, expiresAt: new Date(Number(row.expires_at)).toISOString() };
}

function consume(db: Database, bucket: string, limit: number, now: number) {
  // Single write with a conditional increment, including concurrent processes.
  const row = db.prepare(`INSERT INTO rate_windows(bucket,started,uses) VALUES(?,?,1)
    ON CONFLICT(bucket) DO UPDATE SET
      uses=CASE WHEN rate_windows.started<=? THEN 1 ELSE rate_windows.uses+1 END,
      started=CASE WHEN rate_windows.started<=? THEN excluded.started ELSE rate_windows.started END
    WHERE rate_windows.started<=? OR rate_windows.uses<?
    RETURNING uses`).get(bucket, now, now-minute, now-minute, now-minute, limit);
  if (!row) throw new CustomerSessionError(429, 'rate_limited');
}

export function publicSession(session: Session | null) {
  return { active: session !== null, expiresAt: session?.expiresAt ?? null };
}

export function readCustomerSession(request: Request): Session | null {
  const host = customerRequestHost(request);
  const digest = digestFor(request);
  if (!digest || process.env.APP_ENV !== 'localqa') return null;
  const db = database();
  try { return resolve(db, host, digest, Date.now()); }
  finally { db.close(); }
}

function writeHost(request: Request) {
  const host = customerRequestHost(request);
  if (request.method !== 'POST') throw new CustomerSessionError(405, 'method_not_allowed');
  return host;
}

export function startCustomerSession(request: Request) {
  const host = writeHost(request);
  const db = database();
  try {
    db.exec('BEGIN IMMEDIATE');
    const now = Date.now();
    const existing = resolve(db, host, digestFor(request), now);
    if (existing) {
      db.exec('COMMIT');
      return {session: existing, setCookie: null};
    }
    consume(db, 'new-synthetic-sessions', 60, now);
    db.prepare('DELETE FROM sessions WHERE expires_at<=?').run(now);
    db.prepare('DELETE FROM rate_windows WHERE started<=?').run(now-minute);
    const token = randomBytes(32).toString('base64url');
    const digest = createHash('sha256').update(token).digest('hex');
    const expires = now + lifetimeSeconds*1000;
    const owner = {subject: 'demo-medical-'+randomUUID(), organization:'synthetic-medical-portal'};
    db.prepare('INSERT INTO sessions(digest,host,subject,organization,expires_at) VALUES(?,?,?,?,?)').run(digest, host, owner.subject, owner.organization, expires);
    db.exec('COMMIT');
    return {session:{owner, expiresAt:new Date(expires).toISOString()}, setCookie:cookie(token,lifetimeSeconds)};
  } finally { db.close(); } // SQLite rolls back an uncommitted transaction on close.
}

export function endCustomerSession(request: Request): string {
  const host = writeHost(request);
  const digest = digestFor(request);
  if (digest) {
    const db = database();
    try { db.prepare('DELETE FROM sessions WHERE digest=? AND host=?').run(digest,host); }
    finally { db.close(); }
  }
  return cookie('',0);
}

export function activeCustomerOwner(request: Request, action?: 'draft'|'create'|'support'|'payment'): CustomerOwner {
  const host = action ? writeHost(request) : customerRequestHost(request);
  const digest = digestFor(request);
  if (!digest || process.env.APP_ENV !== 'localqa') throw new CustomerSessionError(401,'session_required');
  const db = database();
  try {
    const now = Date.now();
    const session = resolve(db,host,digest,now);
    if (!session) throw new CustomerSessionError(401,'session_required');
    if (action) consume(db, session.owner.subject + (action === 'draft' ? '/draft':'/changes'), action === 'draft' ? 120 : 24, now);
    return session.owner;
  } finally { db.close(); }
}
