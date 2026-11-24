import 'server-only';
import {createHash,randomUUID} from 'node:crypto';
import {closeSync,lstatSync,openSync} from 'node:fs';
import {join} from 'node:path';
import {localCommunicationDb,type LocalDb,type Row} from './communication-sources';
import {validRequestKey} from './customer-order';
import {maximumCollectionFeeMinor} from './task';
import {operationWorkers,opsCheck as check,OperationsError,policyKinds,type AutomationView,type BackupScope,type ExceptionCategory,
  type ExceptionView,type GrantView,type OperationsActor,type OperationsView,type OpsAudit,type OpsLevel,type OpsSource,type PolicyKind,type WorkerName} from './operations-types';
export {OperationsError};
const minute=60_000;
const iso=(t:number)=>new Date(t).toISOString();
const id=(prefix:string)=>prefix+'-'+randomUUID();
const digest=(parts:unknown[])=>createHash('sha256').update(JSON.stringify(parts)).digest('hex');
const safe=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9_.:-]{1,180}$/.test(v);
const reason=(v:unknown):v is string=>typeof v==='string'&&/^[a-z][a-z0-9_]{2,63}$/.test(v);
const sourceCategories:readonly ExceptionCategory[]=['assignment','capacity','documents','payment','complaint','communication','routine','security'];
const paths:Record<ExceptionCategory,string>={assignment:'/medical/partners/manager/assignments',capacity:'/medical/partners/manager/assignments',
  documents:'/medical/partners/manager/documents',payment:'/medical/finance/manager',complaint:'/marketing-dashboard/medical/complaints',
  communication:'/marketing-dashboard/medical/automation',routine:'/medical/operations',security:'/admin/medical'};
const sql=`
CREATE TABLE IF NOT EXISTS ops_nominations(ref TEXT PRIMARY KEY,org TEXT NOT NULL,subject TEXT NOT NULL,UNIQUE(org,subject));
CREATE TABLE IF NOT EXISTS ops_delegations(id TEXT PRIMARY KEY,org TEXT NOT NULL,nominee TEXT NOT NULL REFERENCES ops_nominations(ref),
 scope TEXT NOT NULL CHECK(scope IN('work','exceptions')),starts INTEGER NOT NULL,ends INTEGER NOT NULL,revoked INTEGER NOT NULL DEFAULT 0,reason TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS ops_window ON ops_delegations(org,ends,revoked);
CREATE TABLE IF NOT EXISTS ops_sources(org TEXT NOT NULL,ref TEXT NOT NULL,record TEXT NOT NULL,category TEXT NOT NULL,kind TEXT NOT NULL,
 level INTEGER NOT NULL,status TEXT NOT NULL,observed INTEGER NOT NULL,evidence TEXT NOT NULL,fixture INTEGER NOT NULL,PRIMARY KEY(org,ref));
CREATE TABLE IF NOT EXISTS ops_cases(id TEXT PRIMARY KEY,org TEXT NOT NULL,source TEXT NOT NULL,category TEXT NOT NULL,kind TEXT NOT NULL,
 level INTEGER NOT NULL,state TEXT NOT NULL,assignee TEXT,created INTEGER NOT NULL,due INTEGER,evidence TEXT NOT NULL,resolution TEXT,
 UNIQUE(org,source),FOREIGN KEY(org,source) REFERENCES ops_sources(org,ref));
CREATE TABLE IF NOT EXISTS ops_claim_delegations(case_id TEXT PRIMARY KEY REFERENCES ops_cases(id),grant_id TEXT NOT NULL REFERENCES ops_delegations(id));
CREATE TABLE IF NOT EXISTS ops_policy(org TEXT NOT NULL,kind TEXT NOT NULL,version INTEGER NOT NULL,value INTEGER NOT NULL,
 reason TEXT NOT NULL,proposer TEXT NOT NULL,at INTEGER NOT NULL,PRIMARY KEY(org,kind,version));
CREATE TABLE IF NOT EXISTS ops_workers(org TEXT NOT NULL,worker TEXT NOT NULL,enabled INTEGER NOT NULL DEFAULT 1,success INTEGER,failure INTEGER,
 audit TEXT,PRIMARY KEY(org,worker));
CREATE TABLE IF NOT EXISTS ops_jobs(org TEXT NOT NULL,worker TEXT NOT NULL,source TEXT NOT NULL,state TEXT NOT NULL,PRIMARY KEY(org,worker,source));
CREATE TABLE IF NOT EXISTS ops_preferences(org TEXT PRIMARY KEY,exceptions INTEGER NOT NULL,summary INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS ops_notices(id TEXT PRIMARY KEY,org TEXT NOT NULL,source TEXT NOT NULL,level INTEGER NOT NULL,kind TEXT NOT NULL,status TEXT NOT NULL,
 UNIQUE(org,source,kind));
CREATE TABLE IF NOT EXISTS ops_commands(org TEXT NOT NULL,actor TEXT NOT NULL,key TEXT NOT NULL,fingerprint TEXT NOT NULL,PRIMARY KEY(org,actor,key));
CREATE TABLE IF NOT EXISTS ops_audit(seq INTEGER PRIMARY KEY,id TEXT UNIQUE NOT NULL,org TEXT NOT NULL,target TEXT NOT NULL,actor TEXT NOT NULL,
 action TEXT NOT NULL,evidence TEXT NOT NULL,at INTEGER NOT NULL,previous TEXT NOT NULL,hash TEXT NOT NULL);
CREATE TRIGGER IF NOT EXISTS ops_audit_no_update BEFORE UPDATE ON ops_audit BEGIN SELECT RAISE(ABORT,'immutable audit'); END;
CREATE TRIGGER IF NOT EXISTS ops_audit_no_delete BEFORE DELETE ON ops_audit BEGIN SELECT RAISE(ABORT,'immutable audit'); END;`;
function fileFor(dir:string){
  const uid=process.getuid?.(),parent=lstatSync(dir);check(uid!==undefined&&parent.isDirectory()&&parent.uid===uid&&!(parent.mode&0o077),'preview_unavailable',503);
  const path=join(dir,'operations.sqlite');
  try{closeSync(openSync(path,'ax',0o600));}catch(e){if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;}
  const stat=lstatSync(path);check(stat.isFile()&&stat.nlink===1&&stat.uid===uid&&!(stat.mode&0o077),'preview_unavailable',503);return path;
}
function auth(a:OperationsActor){
  check(a&&a.sector==='medical'&&safe(a.subject)&&safe(a.organization)&&['manager','master','backup'].includes(a.role),'forbidden',403);
}
function grantScope(db:LocalDb,a:OperationsActor,now:number):BackupScope|null{
  const row=db.prepare(`SELECT d.scope FROM ops_delegations d JOIN ops_nominations n ON n.ref=d.nominee AND n.org=d.org
   WHERE n.subject=? AND d.org=? AND d.revoked=0 AND d.starts<=? AND d.ends>? ORDER BY d.ends DESC LIMIT 1`).get(a.subject,a.organization,now,now);
  return row?.scope as BackupScope??null;
}
function allowed(a:OperationsActor,scope:BackupScope|null,action:BackupScope|'master'|'manager'){
  if(action==='master')check(a.role==='master','forbidden',403);
  else if(action==='manager')check(a.role==='master'||a.role==='manager','forbidden',403);
  else check(a.role!=='backup'||scope===action,'forbidden',403);
}
function exact(b:Record<string,unknown>,...fields:string[]){
  check(!Array.isArray(b)&&Object.keys(b).length===fields.length&&fields.every(k=>Object.hasOwn(b,k)));
}
function audit(db:LocalDb,a:OperationsActor,target:string,action:string,evidence:string,now:number){
  const auditId=id('OA'),previous=String(db.prepare('SELECT hash FROM ops_audit WHERE org=? ORDER BY seq DESC LIMIT 1').get(a.organization)?.hash??'genesis');
  const hash=digest([auditId,a.organization,target,a.subject,action,evidence,now,previous]);
  db.prepare('INSERT INTO ops_audit(id,org,target,actor,action,evidence,at,previous,hash) VALUES(?,?,?,?,?,?,?,?,?)')
    .run(auditId,a.organization,target,a.subject,action,evidence,now,previous,hash);
  return auditId;
}
const auditView=(r:Row):OpsAudit=>({id:String(r.id),action:String(r.action),at:iso(Number(r.at)),previousHash:String(r.previous),hash:String(r.hash)});
function notify(db:LocalDb,org:string,source:string,level:OpsLevel,kind:string){
  const pref=db.prepare('SELECT * FROM ops_preferences WHERE org=?').get(org);
  const enabled=level===3||(kind==='periodic_summary'?pref?.summary===1:pref?.exceptions!==0);
  db.prepare('INSERT OR IGNORE INTO ops_notices VALUES(?,?,?,?,?,?)').run(id('OPN'),org,source,level,kind,enabled?'queued_local':'suppressed');
}
function workerRows(db:LocalDb,org:string){
  for(const name of operationWorkers)db.prepare('INSERT OR IGNORE INTO ops_workers(org,worker) VALUES(?,?)').run(org,name);
}
function saveSignal(db:LocalDb,a:OperationsActor,s:OpsSource,fixture:boolean,now:number){
  check(s&&typeof s.sourceRef==='string'&&s.sourceRef.length>0&&s.sourceRef.length<=512&&typeof s.recordRef==='string'&&s.recordRef.length>0&&
    s.recordRef.length<=256&&sourceCategories.includes(s.category)&&safe(s.kind)&&[1,2,3].includes(s.level)&&['open','resolved'].includes(s.status));
  if(s.level===1)check(s.category==='routine','unapproved_routine',409);
  const observed=Date.parse(s.observedAt);check(Number.isFinite(observed)&&observed<=now+60_000);
  const org=a.organization,source=digest([org,fixture,s.sourceRef]),record='REC-'+digest([org,s.recordRef]).slice(0,24);
  const evidence='EV-'+digest([source,record,s.kind,s.status,observed]).slice(0,32);
  const prior=db.prepare('SELECT * FROM ops_sources WHERE org=? AND ref=?').get(org,source);
  check(!prior||(prior.record===record&&prior.category===s.category&&prior.kind===s.kind),'evidence_conflict',409);
  if(prior&&(Number(prior.observed)>observed||(Number(prior.observed)===observed&&prior.status==='resolved'&&s.status==='open')))return;
  db.prepare(`INSERT INTO ops_sources VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(org,ref) DO UPDATE SET
    level=excluded.level,status=excluded.status,observed=excluded.observed,evidence=excluded.evidence`)
    .run(org,source,record,s.category,s.kind,s.level,s.status,observed,evidence,+fixture);
  const existing=db.prepare('SELECT * FROM ops_cases WHERE org=? AND source=?').get(org,source);
  if(!existing){
    if(s.status==='resolved'&&s.level!==1)return;
    const auto=s.level===1&&s.status==='resolved',cid=id('EXC');
    db.prepare('INSERT INTO ops_cases VALUES(?,?,?,?,?,?,?,NULL,?,NULL,?,?)')
      .run(cid,org,source,s.category,s.kind,s.level,auto?'auto_resolved':'open',now,evidence,auto?evidence:null);
    const auditId=audit(db,a,cid,auto?'routine.auto_resolved':'exception.opened',evidence,now);
    if(!fixture){
      const worker:WorkerName|null=s.category==='documents'||s.kind==='document_collection_completed'?'documents':
        s.category==='communication'||s.kind==='verified_fixture_ack'?'communication':
        s.category==='assignment'||s.category==='capacity'||s.kind==='partner_reassigned'?'assignment':null;
      if(worker){workerRows(db,org);const field=auto?'success':'failure';
        db.prepare(`UPDATE ops_workers SET ${field}=?,audit=? WHERE org=? AND worker=? AND (${field} IS NULL OR ${field}<=?)`)
          .run(observed,auditId,org,worker,observed);}
    }
    if(s.level>=2)notify(db,org,cid,s.level,s.level===3?'critical_owner_alert':'manager_exception');
    return;
  }
  if(existing.state==='resolved'||existing.state==='auto_resolved'){
    // A later affirmative recurrence reopens the same scoped case and retains its previous resolution in the audit.
    if(s.status==='open'&&prior?.status==='resolved'&&observed>Number(prior.observed)){
      db.prepare("UPDATE ops_cases SET state='open',assignee=NULL,resolution=NULL,evidence=?,level=? WHERE id=?").run(evidence,s.level,existing.id);
      audit(db,a,String(existing.id),'exception.reopened',evidence,now);
      if(s.level>=2)notify(db,org,String(existing.id)+'-'+evidence,s.level,s.level===3?'critical_owner_alert':'manager_exception');
    }
  }else if(s.level===1&&s.status==='resolved'&&existing.level===1){
    db.prepare("UPDATE ops_cases SET state='auto_resolved',resolution=? WHERE id=?").run(evidence,existing.id);
    audit(db,a,String(existing.id),'routine.auto_resolved',evidence,now);
  }else if(s.level>Number(existing.level)){
    db.prepare("UPDATE ops_cases SET state='escalated',level=?,evidence=?,assignee=NULL WHERE id=?").run(s.level,evidence,existing.id);
    audit(db,a,String(existing.id),'exception.source_escalated',evidence,now);notify(db,org,String(existing.id),s.level,'critical_owner_alert');
  }
}
function simulation(a:OperationsActor,scenario:string,now:number):OpsSource{
  const map={routine_retry:['routine','approved_retry',1,'resolved'],assignment_failure:['assignment','no_eligible_partner',2,'open'],
    source_recovered:['assignment','no_eligible_partner',2,'resolved'],security_incident:['security','sensitive_access_alert',3,'open'],
    financial_discrepancy:['payment','material_discrepancy_fixture',3,'open'],worker_failure:['communication','recoverable_failure',2,'open']} as const;
  check(Object.hasOwn(map,scenario));const [category,kind,level,status]=map[scenario as keyof typeof map];
  const source='fixture:'+a.subject+':'+kind;
  return {sourceRef:source,recordRef:source,category,kind,level,status,observedAt:iso(now),drilldown:paths[category]};
}
function expiredTemporaryClaim(db:LocalDb,org:string,id:string,now:number){
  const grant=db.prepare(`SELECT g.revoked,g.starts,g.ends FROM ops_claim_delegations l JOIN ops_delegations g ON g.id=l.grant_id
    WHERE l.case_id=? AND g.org=?`).get(id,org);
  return Boolean(grant && (grant.revoked!==0 || Number(grant.starts)>now || Number(grant.ends)<=now));
}
function mayClaim(a:OperationsActor,row:Row,expired:boolean){
  return row.level!==1 && (row.level!==3||a.role==='master') && row.state!=='resolved' && row.state!=='auto_resolved' &&
    (row.assignee===null||(expired&&a.role!=='backup'));
}
function caseView(db:LocalDb,a:OperationsActor,r:Row,now:number):ExceptionView{
  const category=r.category as ExceptionCategory,level=r.level as OpsLevel;
  return {id:String(r.id),category,kind:String(r.kind),level,state:r.state as ExceptionView['state'],
    recordRef:String(r.record),canClaim:mayClaim(a,r,r.assignee!==null&&expiredTemporaryClaim(db,a.organization,String(r.id),now)),assignee:r.assignee===null?null:r.assignee===a.subject?'self':'assigned',
    createdAt:iso(Number(r.created)),dueAt:r.due===null?null:iso(Number(r.due)),evidenceRef:String(r.evidence),
    resolutionRef:r.resolution===null?null:String(r.resolution),drilldown:category==='security'&&a.role!=='master'?'/medical/operations':paths[category],
    recommended:level===1?'routine':level===2?'review':'owner_review',synthetic:r.fixture===1,
    history:db.prepare('SELECT * FROM ops_audit WHERE org=? AND target=? ORDER BY seq').all(a.organization,r.id).map(auditView)};
}
function project(db:LocalDb,a:OperationsActor,now:number):OperationsView{
  const org=a.organization,backup=a.role==='backup',scope=backup?grantScope(db,a,now):null;
  if(backup)check(scope,'delegation_required',403);
  const full=!backup,master=a.role==='master',work=full||scope==='work';
  const where=backup?" AND c.level=2 AND (c.state='open' OR (c.state='claimed' AND c.assignee=? AND EXISTS(SELECT 1 FROM ops_claim_delegations l JOIN ops_delegations g ON g.id=l.grant_id WHERE l.case_id=c.id AND g.revoked=0 AND g.starts<=? AND g.ends>?)))":master?'':' AND c.level<3';
  const rows=full||scope==='exceptions'?db.prepare(`SELECT c.*,s.record,s.fixture FROM ops_cases c JOIN ops_sources s ON s.org=c.org AND s.ref=c.source
    WHERE c.org=?`+where+' ORDER BY c.level DESC,c.created DESC,c.rowid DESC LIMIT 120').all(org,...(backup?[a.subject,now,now]:[])):[];
  workerRows(db,org);
  const automation:AutomationView[]=work?db.prepare('SELECT * FROM ops_workers WHERE org=? ORDER BY worker').all(org).map(w=>{
    const n=db.prepare("SELECT COUNT(*) AS pending,SUM(CASE WHEN state='failed' THEN 1 ELSE 0 END) AS failed FROM ops_jobs WHERE org=? AND worker=? AND state<>'complete'").get(org,w.worker)!;
    return {name:w.worker as WorkerName,enabled:w.enabled===1,pending:Number(n.pending),failures:Number(n.failed??0),retryStatus:w.enabled===0?'paused':n.pending?'pending':'clear',
      lastSuccess:w.success===null?null:iso(Number(w.success)),lastFailure:w.failure===null?null:iso(Number(w.failure)),auditRef:w.audit===null?null:String(w.audit)};
  }):[];
  const pref=db.prepare('SELECT * FROM ops_preferences WHERE org=?').get(org);
  const grants:GrantView[]=master?db.prepare('SELECT * FROM ops_delegations WHERE org=? ORDER BY starts DESC,rowid DESC').all(org).map(d=>({
    id:String(d.id),nomination:String(d.nominee),scope:d.scope as BackupScope,startsAt:iso(Number(d.starts)),endsAt:iso(Number(d.ends)),
    state:d.revoked?'revoked':Number(d.ends)<=now?'expired':'active',reason:String(d.reason)})):[];
  return {role:a.role,simulation:true,scope,criticalCount:full?Number(db.prepare("SELECT COUNT(*) AS n FROM ops_cases WHERE org=? AND level=3 AND state NOT IN ('resolved','auto_resolved')").get(org)!.n):null,exceptions:rows.map(r=>caseView(db,a,r,now)),automation,grants,
    nominations:master?db.prepare('SELECT ref FROM ops_nominations WHERE org=? ORDER BY rowid DESC').all(org).map(r=>({id:String(r.ref)})):[],
    policies:full?db.prepare('SELECT * FROM ops_policy WHERE org=? ORDER BY rowid DESC').all(org).map(p=>({kind:p.kind as PolicyKind,
      version:Number(p.version),value:Number(p.value),reason:String(p.reason),proposedAt:iso(Number(p.at)),effectiveAt:null,state:'proposed'})):[],
    preferences:full?{exceptions:pref?.exceptions!==0,summary:pref?.summary===1}:null,
    notifications:full?db.prepare('SELECT * FROM ops_notices WHERE org=?'+(master?'':' AND level<3')+' ORDER BY rowid DESC LIMIT 80').all(org).map(n=>({id:String(n.id),level:n.level as OpsLevel,
      kind:String(n.kind),channel:'official_meta_whatsapp' as const,status:n.status as 'queued_local'|'suppressed',path:n.level===3?'/admin/medical':'/medical/operations'})):[],
    audit:full?db.prepare('SELECT * FROM ops_audit AS a WHERE org=?'+(master?'':' AND NOT EXISTS(SELECT 1 FROM ops_cases c WHERE c.org=a.org AND c.id=a.target AND c.level=3)')+' ORDER BY seq DESC LIMIT 100').all(org).map(auditView):[]};
}
function applyCase(db:LocalDb,a:OperationsActor,b:Record<string,unknown>,signals:readonly OpsSource[],now:number){
  exact(b,'action','id','key');check(safe(b.id));
  const row=db.prepare(`SELECT c.*,s.fixture,s.record,s.ref FROM ops_cases c JOIN ops_sources s ON c.org=s.org AND c.source=s.ref WHERE c.org=? AND c.id=?`).get(a.organization,b.id);
  check(row,'not_found',404);check(row.level!==1,'routine_contract',409);
  if(row.level===3)check(a.role==='master','owner_required',403);
  check(row.state!=='resolved'&&row.state!=='auto_resolved','already_resolved',409);
  const expiredClaim=row.assignee!==null && expiredTemporaryClaim(db,a.organization,String(row.id),now);
  if(b.action==='claim'){
    const recover=expiredClaim && a.role!=='backup';
    check(mayClaim(a,row,expiredClaim),'already_claimed',409);
    db.prepare("UPDATE ops_cases SET state='claimed',assignee=? WHERE id=?").run(a.subject,row.id);
    db.prepare('DELETE FROM ops_claim_delegations WHERE case_id=?').run(row.id);
    if(a.role==='backup'){
      const current=db.prepare(`SELECT d.id FROM ops_delegations d JOIN ops_nominations n ON n.ref=d.nominee AND n.org=d.org
        WHERE n.subject=? AND d.org=? AND d.scope='exceptions' AND d.revoked=0 AND d.starts<=? AND d.ends>?`).get(a.subject,a.organization,now,now);
      check(current,'delegation_required',403);
      db.prepare('INSERT INTO ops_claim_delegations VALUES(?,?)').run(row.id,current.id);
    }
    audit(db,a,b.id,recover?'exception.temporary_claim_recovered':'exception.claimed',String(row.evidence),now);return;
  }
  check(row.assignee===a.subject && !expiredClaim,'not_assigned',403);
  if(b.action==='escalate'){
    check(a.role!=='backup','forbidden',403);check(row.level===2,'already_escalated',409);
    db.prepare("UPDATE ops_cases SET state='escalated',level=3,assignee=NULL WHERE id=?").run(row.id);
    audit(db,a,b.id,'exception.owner_review_requested',String(row.evidence),now);
    notify(db,a.organization,b.id,3,'critical_owner_alert');return;
  }
  if(!row.fixture){
    // No source row or a still-open complaint is never resolution evidence. The HTTP boundary supplies current server-derived signals only.
    const signal=signals.find(s=>digest([a.organization,false,s.sourceRef])===row.source);
    check(signal&&signal.status==='resolved','source_evidence_required',409);
    if(signal.level===3)check(a.role==='master','owner_required',403);
    saveSignal(db,a,signal,false,now);
  }
  const source=db.prepare('SELECT evidence,status FROM ops_sources WHERE org=? AND ref=?').get(a.organization,row.source);
  check(source?.status==='resolved','source_evidence_required',409);
  db.prepare("UPDATE ops_cases SET state='resolved',resolution=? WHERE id=?").run(source.evidence,row.id);
  audit(db,a,b.id,'exception.resolved',String(source.evidence),now);
}
function safeProposal(kind:PolicyKind,value:unknown){
  check(typeof value==='number'&&Number.isSafeInteger(value)&&value>=0);
  if(kind==='marketing_customer_percent')check(value<=100);
  else if(kind==='compensation_limit_minor')check(value<=maximumCollectionFeeMinor); // approved ceiling; proposals cannot relax it
  else if(kind==='delegation_minutes')check(value>0&&value<=1440);
  else check(value>0&&value<=1_000_000_000);
  return value;
}
function workerCommand(db:LocalDb,a:OperationsActor,b:Record<string,unknown>,now:number){
  exact(b,'action','worker','operation','key');check(operationWorkers.includes(b.worker as WorkerName));
  const worker=b.worker as WorkerName;check(b.operation==='retry'||b.operation==='pause'||b.operation==='resume');
  workerRows(db,a.organization);
  if(b.operation==='pause'||b.operation==='resume'){
    check(a.role!=='backup','forbidden',403);
    const enabled=b.operation==='resume'?1:0;
    const log=audit(db,a,worker,'worker.'+b.operation,'fixture_scheduler',now);
    db.prepare('UPDATE ops_workers SET enabled=?,audit=? WHERE org=? AND worker=?').run(enabled,log,a.organization,worker);return;
  }
  const w=db.prepare('SELECT enabled FROM ops_workers WHERE org=? AND worker=?').get(a.organization,worker);
  check(w?.enabled===1,'worker_paused',409);
  const job=db.prepare("SELECT source,state FROM ops_jobs WHERE org=? AND worker=? AND state!='complete' ORDER BY rowid LIMIT 1").get(a.organization,worker);
  check(job,'no_retryable_work',409);
  const s=db.prepare('SELECT * FROM ops_sources WHERE org=? AND ref=? AND fixture=1').get(a.organization,job.source);
  check(s,'source_evidence_required',409);
  // Only synthetic jobs created by our fixture scheduler can be retried. No domain record or finance/clinical workflow is mutated.
  const evidence='EV-'+digest([a.organization,job.source,worker,'local_retry',now]).slice(0,32);
  db.prepare("UPDATE ops_jobs SET state='complete' WHERE org=? AND worker=? AND source=?").run(a.organization,worker,job.source);
  db.prepare("UPDATE ops_sources SET status='resolved',observed=?,evidence=? WHERE org=? AND ref=?").run(now,evidence,a.organization,job.source);
  const log=audit(db,a,worker,'worker.retry_succeeded',evidence,now);
  db.prepare('UPDATE ops_workers SET success=?,audit=? WHERE org=? AND worker=?').run(now,log,a.organization,worker);
  if(s.level===1){
    const c=db.prepare('SELECT id FROM ops_cases WHERE org=? AND source=?').get(a.organization,job.source);
    if(c){db.prepare("UPDATE ops_cases SET state='auto_resolved',resolution=? WHERE id=?").run(evidence,c.id);audit(db,a,String(c.id),'routine.auto_resolved',evidence,now);}
  }
}
export function createOperationsStore(directory:string,clock:()=>number=Date.now){
  const path=fileFor(directory);
  function tx<T>(fn:(db:LocalDb,now:number)=>T){
    const db=localCommunicationDb(path,false);
    try{db.exec(sql);db.exec('BEGIN IMMEDIATE');const result=fn(db,clock());db.exec('COMMIT');return result;}finally{db.close();}
  }
  function apply(db:LocalDb,a:OperationsActor,b:Record<string,unknown>,signals:readonly OpsSource[],now:number){
    const org=a.organization;
    switch(b.action){
      case 'sync':
        exact(b,'action','key');
        for(const s of signals)saveSignal(db,a,s,false,now);
        return;
      case 'simulate':{
        exact(b,'action','scenario','key');check(typeof b.scenario==='string');
        const s=simulation(a,b.scenario,now);
        workerRows(db,org);
        if(b.scenario==='source_recovered'){
          check(db.prepare('SELECT 1 FROM ops_sources WHERE org=? AND ref=? AND fixture=1').get(org,digest([org,true,s.sourceRef])),'no_fixture_case',409);
        }
        const worker:WorkerName=b.scenario==='worker_failure'?'communication':'assignment';
        const enabled=db.prepare('SELECT enabled FROM ops_workers WHERE org=? AND worker=?').get(org,worker)?.enabled===1;
        const pending=b.scenario==='routine_retry'&&!enabled;
        saveSignal(db,a,pending?{...s,status:'open'}:s,true,now);
        if(b.scenario==='worker_failure'||pending){
          const source=digest([org,true,s.sourceRef]);
          const job=db.prepare('INSERT OR IGNORE INTO ops_jobs VALUES(?,?,?,?) RETURNING source').get(org,worker,source,pending?'pending':'failed');
          if(job){
            const log=audit(db,a,worker,pending?'worker.queued':'worker.failed','EV-'+source.slice(0,32),now);
            db.prepare('UPDATE ops_workers SET failure=CASE WHEN ? THEN ? ELSE failure END,audit=? WHERE org=? AND worker=?')
              .run(pending?0:1,now,log,org,worker);
          }
        }else if(b.scenario==='routine_retry'){
          const source=digest([org,true,s.sourceRef]);
          const first=db.prepare("INSERT OR IGNORE INTO ops_jobs VALUES(?,?,?,'complete') RETURNING source").get(org,worker,source);
          if(first){
            const log=audit(db,a,worker,'worker.routine_verified','EV-'+source.slice(0,32),now);
            db.prepare('UPDATE ops_workers SET success=?,audit=? WHERE org=? AND worker=?').run(now,log,org,worker);
          }
        }
        return;
      }
      case 'claim':case 'resolve':case 'escalate':return applyCase(db,a,b,signals,now);
      case 'automation':return workerCommand(db,a,b,now);
      case 'policy':{
        exact(b,'action','kind','value','expectedVersion','reason','key');
        check(policyKinds.includes(b.kind as PolicyKind)&&reason(b.reason)&&Number.isSafeInteger(b.expectedVersion));
        const kind=b.kind as PolicyKind,value=safeProposal(kind,b.value);
        const latest=Number(db.prepare('SELECT MAX(version) AS v FROM ops_policy WHERE org=? AND kind=?').get(org,kind)!.v??0);
        check(b.expectedVersion===latest,'policy_version_conflict',409);
        db.prepare('INSERT INTO ops_policy VALUES(?,?,?,?,?,?,?)').run(org,kind,latest+1,value,b.reason,a.subject,now);
        audit(db,a,kind,'policy.proposed',digest([kind,latest+1,value,b.reason]),now);return;
      }
      case 'delegate':{
        exact(b,'action','nomination','scope','durationMinutes','reason','key');
        check(safe(b.nomination)&&(b.scope==='work'||b.scope==='exceptions')&&typeof b.durationMinutes==='number'&&Number.isSafeInteger(b.durationMinutes)&&
          b.durationMinutes>=1&&b.durationMinutes<=1440&&reason(b.reason));
        const nominee=db.prepare('SELECT subject FROM ops_nominations WHERE org=? AND ref=?').get(org,b.nomination);
        check(nominee,'nomination_not_found',404);check(nominee.subject!==a.subject,'separate_principal_required',403);
        check(!db.prepare('SELECT 1 FROM ops_delegations WHERE org=? AND revoked=0 AND starts<=? AND ends>?').get(org,now,now),'coverage_active',409);
        const gid=id('COV'),end=now+b.durationMinutes*minute;
        db.prepare('INSERT INTO ops_delegations VALUES(?,?,?,?,?,?,0,?)').run(gid,org,b.nomination,b.scope,now,end,b.reason);
        audit(db,a,gid,'delegation.activated',digest([org,b.nomination,b.scope,now,end,b.reason]),now);return;
      }
      case 'revoke':{
        exact(b,'action','id','reason','key');check(safe(b.id)&&reason(b.reason));
        const row=db.prepare('UPDATE ops_delegations SET revoked=1 WHERE org=? AND id=? AND revoked=0 AND ends>? RETURNING id').get(org,b.id,now);
        check(row,'no_active_grant',409);audit(db,a,b.id,'delegation.revoked',digest([b.reason]),now);return;
      }
      case 'preferences':{
        exact(b,'action','exceptions','summary','key');check(typeof b.exceptions==='boolean'&&typeof b.summary==='boolean');
        db.prepare('INSERT INTO ops_preferences VALUES(?,?,?) ON CONFLICT(org) DO UPDATE SET exceptions=excluded.exceptions,summary=excluded.summary')
          .run(org,+b.exceptions,+b.summary);audit(db,a,'notifications','preferences.updated',digest([b.exceptions,b.summary]),now);return;
      }
      case 'summary':{
        exact(b,'action','key');
        const day=iso(now).slice(0,10);
        notify(db,org,day,1,'periodic_summary');return;
      }
      default:throw new OperationsError('invalid_input',400);
    }
  }
  return {
    backupNomination(a:OperationsActor){
      auth(a);check(a.role==='backup','forbidden',403);
      return tx(db=>{const row=db.prepare('SELECT ref FROM ops_nominations WHERE org=? AND subject=?').get(a.organization,a.subject);
        return row?{nomination:String(row.ref)}:null;});
    },
    registerBackup(a:OperationsActor){
      auth(a);check(a.role==='backup','forbidden',403);
      return tx((db,now)=>{
        const prior=db.prepare('SELECT ref FROM ops_nominations WHERE org=? AND subject=?').get(a.organization,a.subject);
        if(prior)return {nomination:String(prior.ref)};
        const ref=id('NOM');db.prepare('INSERT INTO ops_nominations VALUES(?,?,?)').run(ref,a.organization,a.subject);
        audit(db,a,ref,'backup.registered','verified_os_fixture',now);return {nomination:ref};
      });
    },
    allows(a:OperationsActor,scope:BackupScope){
      auth(a);check(scope==='work'||scope==='exceptions');return a.role!=='backup'||tx((db,now)=>grantScope(db,a,now)===scope);
    },
    view(a:OperationsActor):OperationsView{auth(a);return tx((db,now)=>project(db,a,now));},
    command(a:OperationsActor,input:unknown,evidence:{signals:readonly OpsSource[]}={signals:[]}):OperationsView{
      auth(a);check(input&&typeof input==='object'&&!Array.isArray(input));const b=input as Record<string,unknown>;
      check(validRequestKey(b.key)&&typeof b.action==='string');const key=b.key;
      return tx((db,now)=>{
        const scope=a.role==='backup'?grantScope(db,a,now):null;
        if(a.role==='backup')check(scope,'delegation_required',403);
        if(['delegate','revoke','policy'].includes(String(b.action)))allowed(a,scope,'master');
        else if(b.action==='claim'||b.action==='resolve')allowed(a,scope,'exceptions');
        else if(b.action==='automation'&&b.operation==='retry')allowed(a,scope,'work');
        else allowed(a,scope,'manager');
        const fingerprint=digest(Object.keys(b).sort().map(k=>[k,b[k]]));
        const prior=db.prepare('SELECT fingerprint FROM ops_commands WHERE org=? AND actor=? AND key=?').get(a.organization,a.subject,key);
        if(prior)check(prior.fingerprint===fingerprint,'retry_conflict',409);
        else{
          apply(db,a,b,evidence.signals,now);
          db.prepare('INSERT INTO ops_commands VALUES(?,?,?,?)').run(a.organization,a.subject,key,fingerprint);
        }
        return project(db,a,now);
      });
    },
  };
}
