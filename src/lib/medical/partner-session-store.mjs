// Local synthetic sessions only. Both the operator CLI and server use this
// private store. An applicant cannot issue the OS operator's one-time code.
import {createHash, randomBytes, randomUUID} from 'node:crypto';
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
    db.exec(`PRAGMA busy_timeout=3000;
      CREATE TABLE IF NOT EXISTS partner_sessions (
        token_hash TEXT PRIMARY KEY, host TEXT NOT NULL, subject TEXT NOT NULL UNIQUE,
        role TEXT NOT NULL CHECK(role IN ('partner','manager')), expires_at INTEGER NOT NULL);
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
  const db = openStore(directory);
  try {
    const now=Date.now(), code=randomBytes(24).toString('base64url');
    db.prepare('DELETE FROM manager_invites WHERE expires_at<=?').run(now);
    db.prepare('INSERT INTO manager_invites(hash,expires_at) VALUES(?,?)').run(digest(code),now+5*minute);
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
