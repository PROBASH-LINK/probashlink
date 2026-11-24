// Local synthetic Finance authority only. The OS operator and server share this
// private checkout-specific SQLite file. Browser cookies and grant codes are hashed.
import {createHash,createHmac,randomBytes,randomUUID,timingSafeEqual} from 'node:crypto';
import {closeSync,lstatSync,openSync} from 'node:fs';
import {join} from 'node:path';

export const financeOrganization='synthetic-medical-portal';
export const operatorRoles=['maker','checker','poster','manager','master'];
export const marketingOperatorRoles=['marketing_writer','marketing_manager','marketing_master'];
const operationsOperatorRoles=['operations_manager','operations_master','operations_backup'];
const operatorPurposes={finance:operatorRoles,marketing:marketingOperatorRoles,operations:operationsOperatorRoles};
const operatorsFor=purpose=>Object.hasOwn(operatorPurposes,purpose)?operatorPurposes[purpose]:[];
const minute=60_000;
const oneHour=60*minute;
const hash=value=>createHash('sha256').update(value).digest('hex');
const opaque=()=>randomBytes(32).toString('base64url');
const validToken=value=>typeof value==='string' && /^[A-Za-z0-9_-]{43}$/.test(value);
export class FinanceSessionError extends Error {
  constructor(status,code){super(code);this.code=code;this.status=status;}
}
function check(value,status,code){if(!value)throw new FinanceSessionError(status,code);}
function privateFile(directory,name,create){
  const uid=process.getuid?.(),parent=lstatSync(directory);
  check(uid!==undefined && parent.isDirectory() && parent.uid===uid && !(parent.mode&0o077),503,'preview_unavailable');
  const path=join(directory,name);
  if(create){
    try{closeSync(openSync(path,'ax',0o600));}catch(error){if(error.code!=='EEXIST')throw error;}
  }
  const stat=lstatSync(path);
  check(stat.isFile() && stat.uid===uid && stat.nlink===1 && !(stat.mode&0o077),503,'preview_unavailable');
  return path;
}
function open(directory){
  const {DatabaseSync}=process.getBuiltinModule('node:sqlite');
  const db=new DatabaseSync(privateFile(directory,'finance-sessions.sqlite',true));
  try{
    db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;
      CREATE TABLE IF NOT EXISTS finance_invites(hash TEXT PRIMARY KEY,role TEXT NOT NULL,expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS finance_grants(subject TEXT PRIMARY KEY,role TEXT NOT NULL,org TEXT NOT NULL,expires INTEGER NOT NULL,revoked INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS finance_sessions(hash TEXT PRIMARY KEY,subject TEXT NOT NULL,role TEXT NOT NULL,org TEXT NOT NULL,host TEXT NOT NULL,expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS finance_limits(bucket TEXT PRIMARY KEY,since INTEGER NOT NULL,uses INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS finance_keys(purpose TEXT PRIMARY KEY,secret BLOB NOT NULL);`);
    return db;
  }catch(error){db.close();throw error;}
}
function rate(db,bucket,max,now){
  const old=now-minute;
  const row=db.prepare(`INSERT INTO finance_limits VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET
    uses=CASE WHEN since<=? THEN 1 ELSE uses+1 END,since=CASE WHEN since<=? THEN excluded.since ELSE since END
    WHERE since<=? OR uses<? RETURNING uses`).get(bucket,now,old,old,old,max);
  check(row,429,'rate_limited');
}
function secret(db,purpose){
  db.prepare('INSERT OR IGNORE INTO finance_keys VALUES(?,?)').run(purpose,randomBytes(32));
  return db.prepare('SELECT secret FROM finance_keys WHERE purpose=?').get(purpose).secret;
}
export function issueFinanceCode(directory,role,now=Date.now(),purpose='finance'){
  check(operatorsFor(purpose).includes(role),400,'invalid_role');
  const db=open(directory);
  try{
    const code=opaque();
    db.prepare('DELETE FROM finance_invites WHERE expires<=?').run(now);
    db.prepare('INSERT INTO finance_invites VALUES(?,?,?)').run(hash(code),role,now+5*minute);
    return code;
  }finally{db.close();}
}
function activeGrant(db,subject,role,org,now){
  return Boolean(db.prepare('SELECT 1 FROM finance_grants WHERE subject=? AND role=? AND org=? AND revoked=0 AND expires>?')
    .get(subject,role,org,now));
}
export function signerAuthorized(directory,subject,role,org,now=Date.now()){
  if(!['maker','checker','poster'].includes(role)||org!==financeOrganization||typeof subject!=='string')return false;
  const db=open(directory);
  try{return activeGrant(db,subject,role,org,now);}finally{db.close();}
}
// Explicit local revocation is distinct from browser sign-out and preserves existing audit records.
export function revokeFinanceGrant(directory,subject){
  check(typeof subject==='string' && /^fixture-medical-finance-[a-z]+-[0-9a-f-]{36}$/.test(subject),400,'invalid_subject');
  const db=open(directory);
  try{return db.prepare('UPDATE finance_grants SET revoked=1 WHERE subject=? AND revoked=0').run(subject).changes===1;}
  finally{db.close();}
}
export function redeemFinanceCode(directory,host,existingToken,code,now=Date.now(),purpose='finance'){
  const db=open(directory);
  try{
    db.exec('BEGIN IMMEDIATE');
    if(validToken(existingToken)){
      const existing=db.prepare('SELECT 1 FROM finance_sessions WHERE hash=? AND host=? AND expires>?').get(hash(existingToken),host,now);
      check(!existing,409,'separate_session_required');
    }
    rate(db,purpose==='finance'?'operator-login':purpose+'/operator-login',16,now);
    const grant=validToken(code)?db.prepare(`DELETE FROM finance_invites WHERE hash=? AND expires>?
      AND role IN (SELECT value FROM json_each(?)) RETURNING role`).get(hash(code),now,JSON.stringify(operatorsFor(purpose))):null;
    if(!grant){db.exec('COMMIT');throw new FinanceSessionError(403,'operator_code_invalid');}
    const role=grant.role, primaryManager=role==='operations_manager';
    if(primaryManager){
      const active=db.prepare("SELECT 1 FROM finance_sessions WHERE org=? AND role='operations_manager' AND expires>?").get(financeOrganization,now);
      check(!active,409,'primary_manager_active');
    }
    const subject=primaryManager?'fixture-medical-operations-primary':'fixture-medical-finance-'+role+'-'+randomUUID();
    const expires=now+oneHour,token=opaque();
    db.prepare(`INSERT INTO finance_grants(subject,role,org,expires) VALUES(?,?,?,?)
      ON CONFLICT(subject) DO UPDATE SET expires=excluded.expires WHERE role='operations_manager' AND revoked=0`)
      .run(subject,role,financeOrganization,expires);
    db.prepare('INSERT INTO finance_sessions VALUES(?,?,?,?,?,?)').run(hash(token),subject,role,financeOrganization,host,expires);
    db.exec('COMMIT');return {role,subject,token,expires};
  }finally{db.close();}
}
export function endFinanceOperator(directory,host,token){
  if(!validToken(token))return;
  const db=open(directory);
  try{db.prepare('DELETE FROM finance_sessions WHERE hash=? AND host=?').run(hash(token),host);}finally{db.close();}
}
function liveParent(directory,host,subject,role,now){
  const customer=role==='customer';
  const {DatabaseSync}=process.getBuiltinModule('node:sqlite');
  let db;
  try{
    db=new DatabaseSync(privateFile(directory,customer?'customer-sessions.sqlite':'partner-sessions.sqlite',false),{readOnly:true});
    db.exec('PRAGMA busy_timeout=3000');
    return customer?db.prepare('SELECT organization AS org,expires_at AS expires FROM sessions WHERE subject=? AND host=? AND expires_at>?').get(subject,host,now):
      db.prepare("SELECT ? AS org,expires_at AS expires FROM partner_sessions WHERE subject=? AND role='partner' AND host=? AND expires_at>?")
        .get(financeOrganization,subject,host,now);
  }catch(error){if(error.code==='ENOENT')return null;throw error;}finally{db?.close();}
}
export function issueFinanceBridge(directory,host,subject,role,now=Date.now()){
  check(role==='customer'||role==='partner',403,'forbidden');
  const parent=liveParent(directory,host,subject,role,now);
  check(parent && parent.org===financeOrganization,401,'session_required');
  const db=open(directory);
  try{
    db.exec('BEGIN IMMEDIATE');
    rate(db,subject+'/changes',60,now);
    const token=createHmac('sha256',secret(db,'child-session')).update(JSON.stringify([subject,role,host])).digest('base64url');
    db.prepare('INSERT OR IGNORE INTO finance_sessions VALUES(?,?,?,?,?,?)').run(hash(token),subject,role,parent.org,host,parent.expires);
    db.exec('COMMIT');
    return {token,expires:parent.expires};
  }finally{db.close();}
}
export function resolveFinanceSession(directory,host,token,expected,mutation,now=Date.now()){
  check(validToken(token),401,'session_required');
  const db=open(directory);
  try{
    const row=db.prepare('SELECT subject,role,org FROM finance_sessions WHERE hash=? AND host=? AND expires>?').get(hash(token),host,now);
    check(row,401,'session_required');
    const isOperator=operatorRoles.includes(row.role), isMarketing=marketingOperatorRoles.includes(row.role);
    const isOperations=operationsOperatorRoles.includes(row.role);
    const matches=expected==='operator'?isOperator:expected==='marketing_operator'?isMarketing:
      expected==='operations_operator'?isOperations:row.role===expected;
    check(matches,403,'forbidden');
    const active=isOperator||isMarketing||isOperations?activeGrant(db,row.subject,row.role,row.org,now):liveParent(directory,host,row.subject,row.role,now)?.org===row.org;
    check(active,401,'session_required');
    if(mutation)rate(db,row.subject+'/changes',60,now);
    return {subject:row.subject,role:row.role,organization:row.org,sector:'medical'};
  }finally{db.close();}
}
const envelopeFields=['eventId','transactionId','intentId','orderId','organization','amountMinor','currency'];
const uuid='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const intentPattern=new RegExp('^INTENT-'+uuid+'$','i'),orderPattern=new RegExp('^MED-'+uuid+'$','i');
function validateFields(value){
  check(value && typeof value==='object' && !Array.isArray(value) && Object.keys(value).length===envelopeFields.length &&
    envelopeFields.every(key=>Object.hasOwn(value,key)),400,'invalid_evidence');
  check(typeof value.intentId==='string' && intentPattern.test(value.intentId) && typeof value.orderId==='string' && orderPattern.test(value.orderId) &&
    value.organization===financeOrganization && value.currency==='BDT' && Number.isSafeInteger(value.amountMinor) && value.amountMinor>0 &&
    value.eventId==='SBE-'+value.intentId.slice(7) && value.transactionId==='SBT-'+value.intentId.slice(7),400,'invalid_evidence');
}
function signature(key,raw,timestamp){
  return createHmac('sha256',key).update('probashlink.finance.sandbox.v1\n').update(timestamp).update('\n').update(raw).digest();
}
// Called only with a freshly resolved, customer-owned intent. No HTTP route returns this envelope.
export function signFixtureIntent(directory,intent,now=Date.now()){
  const suffix=String(intent.id).slice(7);
  const body={eventId:'SBE-'+suffix,transactionId:'SBT-'+suffix,intentId:intent.id,orderId:intent.orderId,
    organization:intent.organization,amountMinor:intent.amountMinor,currency:intent.currency};
  validateFields(body);
  const raw=Buffer.from(JSON.stringify(body)),timestamp=String(Math.floor(now/1000));
  const db=open(directory);
  try{return {raw,timestamp,signature:'v1='+signature(secret(db,'sandbox-provider'),raw,timestamp).toString('hex')};}
  finally{db.close();}
}
export function verifyFixtureEnvelope(directory,raw,timestamp,provided,now=Date.now()){
  const denied=()=>new FinanceSessionError(401,'untrusted_sandbox_evidence');
  if(!(raw instanceof Uint8Array)||raw.length===0||raw.length>4096||typeof timestamp!=='string'||!/^\d{10}$/.test(timestamp)||
     Math.abs(Math.floor(now/1000)-Number(timestamp))>300||typeof provided!=='string'||!/^v1=[0-9a-f]{64}$/.test(provided))throw denied();
  const db=open(directory);
  try{
    const key=db.prepare("SELECT secret FROM finance_keys WHERE purpose='sandbox-provider'").get()?.secret;
    if(!key||!timingSafeEqual(signature(key,raw,timestamp),Buffer.from(provided.slice(3),'hex')))throw denied();
  }finally{db.close();}
  let body;
  try{body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));}catch{throw new FinanceSessionError(400,'invalid_evidence');}
  validateFields(body);
  // This local provider serializes one exact field sequence. Duplicates, ambiguous numeric forms and extra bytes are invalid.
  const projection=Object.fromEntries(envelopeFields.map(key=>[key,body[key]]));
  check(Buffer.from(raw).equals(Buffer.from(JSON.stringify(projection))),400,'invalid_evidence');
  return Object.freeze(body);
}
