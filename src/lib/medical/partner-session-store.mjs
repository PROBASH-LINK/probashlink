// Local synthetic sessions only. Both the operator CLI and server use this
// private store. An applicant cannot issue the OS operator's one-time code.
import {createHash, createHmac, randomBytes, randomUUID} from 'node:crypto';
import {closeSync, lstatSync, openSync} from 'node:fs';
import {join} from 'node:path';

const minute = 60_000;
export const partnerSessionSeconds = 3600;
const digest = value => createHash('sha256').update(value).digest('hex');

function openStore(directory) {
  const directoryInfo = lstatSync(directory);
  if (!directoryInfo.isDirectory() || directoryInfo.uid !== process.getuid?.() || (directoryInfo.mode & 0o077))
    throw new Error('Private local fixture directory required.');
  const file = join(directory,'partner-sessions.sqlite');
  try {closeSync(openSync(file,'ax',0o600));}
  catch (error) {if (error.code !== 'EEXIST') throw error;}
  const info = lstatSync(file);
  if (!info.isFile() || info.uid !== process.getuid?.() || info.nlink !== 1 || (info.mode & 0o077))
    throw new Error('Private local fixture database required.');
  const {DatabaseSync} = process.getBuiltinModule('node:sqlite');
  const db = new DatabaseSync(file);
  try {
    db.exec(`PRAGMA busy_timeout=3000; PRAGMA foreign_keys=ON;
      CREATE TABLE IF NOT EXISTS partner_sessions (
        token_hash TEXT PRIMARY KEY, host TEXT NOT NULL, subject TEXT NOT NULL UNIQUE,
        role TEXT NOT NULL CHECK(role IN ('partner','manager')), expires_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS assignment_sessions (
        ticket_hash TEXT PRIMARY KEY, parent_hash TEXT NOT NULL UNIQUE
        REFERENCES partner_sessions(token_hash) ON DELETE CASCADE);
      CREATE TABLE IF NOT EXISTS document_sessions (
        ticket_hash TEXT PRIMARY KEY, parent_hash TEXT NOT NULL UNIQUE
        REFERENCES partner_sessions(token_hash) ON DELETE CASCADE);
      CREATE TABLE IF NOT EXISTS document_review_invites (hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS manager_invites (hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS request_limits (bucket TEXT PRIMARY KEY, started INTEGER NOT NULL, uses INTEGER NOT NULL);`);
    return db;
  } catch (e) {db.close(); throw e;}
}

export class PartnerFixtureError extends Error {
  constructor(status,code){super(code);this.status=status;this.code=code;}
}

function limit(db,bucket,max,now) {
  const threshold = now-minute;
  const row=db.prepare(`INSERT INTO request_limits(bucket,started,uses) VALUES(?,?,1)
    ON CONFLICT(bucket) DO UPDATE SET
      uses=CASE WHEN started<=? THEN 1 ELSE uses+1 END,
      started=CASE WHEN started<=? THEN excluded.started ELSE started END
    WHERE started<=? OR uses<? RETURNING uses`).get(bucket,now,threshold,threshold,threshold,max);
  if (!row) throw new PartnerFixtureError(429,'rate_limited');
}

function active(db,host,token,now) {
  if (typeof token!=='string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const row = db.prepare('SELECT subject,role,expires_at FROM partner_sessions WHERE token_hash=? AND host=? AND expires_at>?')
    .get(digest(token),host,now);
  return row ? {subject:row.subject,role:row.role,expiresAt:new Date(row.expires_at).toISOString()} : null;
}

export function issueLocalManagerInvite(directory) {
  return issueOperatorCode(directory, 'manager_invites');
}

export function issueLocalDocumentReviewerInvite(directory) {
  return issueOperatorCode(directory, 'document_review_invites');
}

function issueOperatorCode(directory, table) {
  const db = openStore(directory);
  try {
    const now=Date.now(), code=randomBytes(24).toString('base64url');
    db.prepare(`DELETE FROM ${table} WHERE expires_at<=?`).run(now);
    db.prepare(`INSERT INTO ${table}(hash,expires_at) VALUES(?,?)`).run(digest(code),now+5*minute);
    return code;
  } finally {db.close();}
}

export function createPartnerFixture(directory,host,token,role,code,now=Date.now()) {
  if (!['partner','manager'].includes(role)) throw new PartnerFixtureError(403,'forbidden');
  const db=openStore(directory);
  try {
    db.exec('BEGIN IMMEDIATE');
    const existing=active(db,host,token,now);
    if (existing) {
      if (existing.role!==role) throw new PartnerFixtureError(403,'separate_session_required');
      db.exec('COMMIT');
      return {session:existing,token:null};
    }
    limit(db,'create:'+role,role==='manager'?12:60,now);
    if (role==='manager') {
      const hash=typeof code==='string' && /^[A-Za-z0-9_-]{32}$/.test(code) ? digest(code) : '';
      const redeemed=db.prepare('DELETE FROM manager_invites WHERE hash=? AND expires_at>? RETURNING hash').get(hash,now);
      if (!redeemed) {
        db.exec('COMMIT'); // Persist the failed redemption attempt, without creating any session.
        throw new PartnerFixtureError(403,'reviewer_code_invalid');
      }
    }
    const secret=randomBytes(32).toString('base64url'),subject='fixture-medical-'+role+'-'+randomUUID();
    const expires=now+partnerSessionSeconds*1000;
    db.prepare('DELETE FROM partner_sessions WHERE expires_at<=?').run(now);
    db.prepare('DELETE FROM request_limits WHERE started<=?').run(now-minute);
    db.prepare('INSERT INTO partner_sessions(token_hash,host,subject,role,expires_at) VALUES(?,?,?,?,?)')
      .run(digest(secret),host,subject,role,expires);
    db.exec('COMMIT');
    return {session:{subject,role,expiresAt:new Date(expires).toISOString()},token:secret};
  } finally {db.close();}
}

/**
 * @param {string} directory
 * @param {string} host
 * @param {string|null} token
 * @param {'partner'|'manager'|null} [requiredRole]
 * @param {boolean} [mutation]
 * @param {number} [now]
 */
export function readPartnerFixture(directory,host,token,requiredRole=null,mutation=false,now=Date.now()) {
  if (!token) return null;
  const db=openStore(directory);
  try {
    const session=active(db,host,token,now);
    if (session && requiredRole && session.role!==requiredRole) throw new PartnerFixtureError(403,'forbidden');
    if (session && mutation) limit(db,session.subject+'/changes',60,now);
    return session;
  } finally {db.close();}
}

export function revokePartnerFixture(directory,host,token) {
  if (!token) return;
  const db=openStore(directory);
  try {db.prepare('DELETE FROM partner_sessions WHERE token_hash=? AND host=?').run(digest(token),host);}
  finally {db.close();}
}

// Issue a purpose-specific opaque ticket on an already authenticated local session.
// Derivation makes parallel exchanges idempotent without storing either secret.
export function issueAssignmentFixture(directory,host,parentToken,now=Date.now()) {
  const db=openStore(directory);
  try {
    db.exec('BEGIN IMMEDIATE');
    const parent=active(db,host,parentToken,now);
    if(!parent) throw new PartnerFixtureError(401,'session_required');
    limit(db,parent.subject+'/changes',60,now);
    const ticket=createHmac('sha256',parentToken).update('probashlink.medical.assignment.v1').digest('base64url');
    db.prepare('INSERT OR IGNORE INTO assignment_sessions(ticket_hash,parent_hash) VALUES(?,?)')
      .run(digest(ticket),digest(parentToken));
    db.exec('COMMIT');
    return {ticket,expiresAt:parent.expiresAt};
  } finally {db.close();}
}

export function assignmentFixtureActor(directory,host,ticket,requiredRole,mutation,now=Date.now()) {
  return scopedActor('assignment_sessions',directory,host,ticket,requiredRole,mutation,now);
}

export function documentFixtureActor(directory,host,ticket,requiredRole,mutation,now=Date.now()) {
  return scopedActor('document_sessions',directory,host,ticket,requiredRole,mutation,now);
}

// Table names are private module constants. Only role, host and ticket are inputs.
function scopedActor(table,directory,host,ticket,requiredRole,mutation,now) {
  if(typeof ticket!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(ticket)) throw new PartnerFixtureError(401,'session_required');
  const db=openStore(directory);
  try {
    const row=db.prepare(`SELECT p.subject,p.role FROM ${table} a JOIN partner_sessions p ON p.token_hash=a.parent_hash
      WHERE a.ticket_hash=? AND p.host=? AND p.expires_at>?`).get(digest(ticket),host,now);
    if(!row) throw new PartnerFixtureError(401,'session_required');
    if(row.role!==requiredRole) throw new PartnerFixtureError(403,'forbidden');
    if(mutation) limit(db,row.subject+'/changes',60,now);
    return row.subject;
  } finally {db.close();}
}

export function issueDocumentFixture(directory,host,parentToken,reviewCode,now=Date.now()) {
  const db=openStore(directory);
  try {
    db.exec('BEGIN IMMEDIATE');
    const parent=active(db,host,parentToken,now);
    if (!parent) throw new PartnerFixtureError(401,'session_required');
    limit(db,parent.subject+'/changes',60,now);
    const parentHash=digest(parentToken);
    if (parent.role==='partner' && reviewCode!==undefined) throw new PartnerFixtureError(403,'forbidden');
    const granted=db.prepare('SELECT 1 FROM document_sessions WHERE parent_hash=?').get(parentHash);
    if (parent.role==='manager' && !granted) {
      if (reviewCode===undefined) throw new PartnerFixtureError(403,'document_review_required');
      limit(db,parent.subject+'/document-review-grants',12,now);
      const hash=typeof reviewCode==='string' && /^[A-Za-z0-9_-]{32}$/.test(reviewCode) ? digest(reviewCode) : '';
      const redeemed=db.prepare('DELETE FROM document_review_invites WHERE hash=? AND expires_at>? RETURNING hash').get(hash,now);
      if (!redeemed) {
        db.exec('COMMIT');
        throw new PartnerFixtureError(403,'document_reviewer_code_invalid');
      }
    }
    const ticket=createHmac('sha256',parentToken).update('probashlink.medical.documents.v1').digest('base64url');
    db.prepare('INSERT OR IGNORE INTO document_sessions(ticket_hash,parent_hash) VALUES(?,?)').run(digest(ticket),parentHash);
    db.exec('COMMIT');
    return {ticket,expiresAt:parent.expiresAt};
  } finally {db.close();}
}
