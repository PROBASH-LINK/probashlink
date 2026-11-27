import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash,randomUUID} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,normalize,dirname} from 'node:path';
import {createRequire} from 'node:module';
import ts from 'typescript';

const require=createRequire(import.meta.url),modules=new Map();
function load(path){
  if(path==='server-only')return {};
  if(path.startsWith('node:'))return require(path);
  if(modules.has(path))return modules.get(path);
  const code=readFileSync(new URL('../../src/lib/'+path+'.ts',import.meta.url),'utf8');
  const js=ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,m={exports:{}};
  modules.set(path,m.exports);Function('module','exports','require',js)(m,m.exports,k=>load(k.startsWith('.')?normalize(join(dirname(path),k)):k));return m.exports;
}
const {createOperationsStore}=load('medical/operations-store');
function context(t){
  const directory=mkdtempSync(join(tmpdir(),'pl-ops-store-'));t.after(()=>rmSync(directory,{force:true,recursive:true}));
  let now=Date.UTC(2026,10,25,12);
  const store=createOperationsStore(directory,()=>now),org='local-org-A';
  const person=(role,subject,organization=org)=>({subject,organization,role,sector:'medical'});
  const m=person('manager','manager-A'),owner=person('master','master-A'),backup=person('backup','backup-A');
  function run(input,actor=m,signals=[]){return store.command(actor,{key:randomUUID(),...input},{signals});}
  const signal=(category='assignment',kind='no_eligible_partner',extra={})=>({category,kind,level:2,status:'open',
    sourceRef:'verified-source-'+kind,recordRef:'scoped-record-'+kind,observedAt:new Date(now).toISOString(),drilldown:'/medical/operations',...extra});
  const sync=signals=>run({action:'sync'},m,signals);
  return {directory,store,m,owner,backup,person,run,signal,sync,advance:n=>now+=n,now:()=>now};
}
test('routine evidence resolves once, manager action is deduplicated, and owner exceptions always notify without altering source records',t=>{
  const {run,sync,signal,m,owner,advance,store}=context(t);
  const good=signal('routine','partner_reassigned',{level:1,status:'resolved'}),open=signal();
  let view=sync([open,good]);assert.equal(view.exceptions.length,2);
  assert.equal(view.exceptions.find(x=>x.level===1).state,'auto_resolved');
  assert.ok(view.automation.find(x=>x.name==='assignment').lastSuccess);
  assert.equal(sync([open,good]).audit.length,view.audit.length);
  const item=view.exceptions.find(x=>x.level===2),eid=item.id;
  assert.equal(view.notifications.length,1);assert.equal(item.dueAt,null);assert.equal(item.canClaim,true);
  const claim={action:'claim',id:eid,key:randomUUID()};
  view=run(claim);const previous=view.audit.length;assert.equal(run(claim).audit.length,previous);
  assert.throws(()=>run({action:'resolve',id:eid}),e=>e.code==='source_evidence_required');
  assert.throws(()=>run({action:'resolve',id:eid},m,[open]),e=>e.code==='source_evidence_required');
  advance(5_000);const fixed=signal('assignment','no_eligible_partner',{status:'resolved'});
  sync([fixed]);assert.equal(sync([]).exceptions.find(x=>x.id===eid).state,'claimed');
  assert.throws(()=>run({action:'resolve',id:eid}),e=>e.code==='source_evidence_required');
  view=run({action:'resolve',id:eid},m,[fixed]);const done=view.exceptions.find(x=>x.id===eid);
  assert.equal(done.state,'resolved');assert.ok(done.resolutionRef);assert.ok(done.history.at(-1).hash);
  run({action:'preferences',exceptions:false,summary:false});
  view=run({action:'simulate',scenario:'security_incident'});assert.equal(view.criticalCount,1);assert.ok(!view.exceptions.some(x=>x.level===3));
  assert.ok(!view.notifications.some(n=>n.level===3));view=store.view(owner);const critical=view.exceptions.find(x=>x.level===3);
  assert.ok(view.notifications.some(n=>n.kind==='critical_owner_alert'&&n.status==='queued_local'&&n.path==='/admin/medical'));
  assert.throws(()=>run({action:'claim',id:critical.id}),e=>e.code==='owner_required');run({action:'claim',id:critical.id},owner);
  assert.throws(()=>run({action:'resolve',id:critical.id},owner),e=>e.code==='source_evidence_required');
});
test('open and critical complaints cannot close via actor assertion, disappearance or classification as ordinary automation',t=>{
  const {m,owner,run,signal,sync,advance,store}=context(t);
  const c=signal('complaint','critical_complaint',{level:3});sync([c]);const item=store.view(owner).exceptions[0];run({action:'claim',id:item.id},owner);
  for(const evidence of [[],[c],[{...c,sourceRef:'another-complaint',status:'resolved'}]])
    assert.throws(()=>run({action:'resolve',id:item.id},owner,evidence),e=>e.code==='source_evidence_required');
  assert.throws(()=>run({action:'sync',signals:[{...c,status:'resolved'}]},m),e=>e.status===400);
  assert.throws(()=>sync([{...c,level:1,status:'resolved'}]),e=>e.code==='unapproved_routine');
  advance(60_000);const released=signal('complaint','critical_complaint',{level:3,status:'resolved'});
  const v=run({action:'resolve',id:item.id},owner,[released]);
  assert.equal(v.exceptions[0].state,'resolved');assert.ok(v.exceptions[0].history.some(h=>h.action==='exception.resolved'));
});
test('versioned Master proposals remain proposed, reject stale updates and preserve established payment limits',t=>{
  const {m,owner,run,store}=context(t);
  const p={action:'policy',kind:'deadline_minutes',value:230,expectedVersion:0,reason:'local_planning'};
  assert.throws(()=>run(p),e=>e.status===403);
  const original=run(p,owner).policies[0];
  assert.equal(original.version,1);assert.equal(original.state,'proposed');assert.equal(original.effectiveAt,null);
  assert.throws(()=>run(p,owner),e=>e.code==='policy_version_conflict');
  assert.equal(run({...p,value:240,expectedVersion:1},owner).policies[0].version,2);
  assert.throws(()=>run({...p,kind:'compensation_limit_minor',value:100000},owner),e=>e.status===400);
  for(const action of ['post_payment','publish_result','approve_partner','apply_policy','set_security_policy'])
    assert.throws(()=>run({action},m),e=>e.status===400);
  const v=run({action:'simulate',scenario:'assignment_failure'});assert.equal(v.exceptions[0].dueAt,null);
  assert.equal(store.view(m).policies.length,2);
});
test('separate backup nominee is organization and time bound; duties are re-authorized on read, command and retry',t=>{
  const {store,backup,person,owner,m,run,advance}=context(t);
  assert.equal(store.backupNomination(backup),null);
  const nomination=store.registerBackup(backup).nomination;assert.equal(store.backupNomination(backup).nomination,nomination);
  assert.equal(store.registerBackup(backup).nomination,nomination);
  assert.equal(store.allows(backup,'exceptions'),false);
  assert.throws(()=>store.view(backup),e=>e.code==='delegation_required');
  assert.throws(()=>store.registerBackup(m),e=>e.status===403);
  assert.throws(()=>store.view({...m,sector:'recruiting'}),e=>e.status===403);
  const request={action:'delegate',nomination,scope:'exceptions',durationMinutes:1,reason:'temporary_absence'};
  assert.throws(()=>run(request,m),e=>e.status===403);
  assert.throws(()=>run(request,person('master','other-master','other-org')),e=>e.code==='nomination_not_found');
  run(request,owner);assert.throws(()=>run(request,owner),e=>e.code==='coverage_active');
  const v=run({action:'simulate',scenario:'assignment_failure'}),id=v.exceptions[0].id;
  run({action:'simulate',scenario:'financial_discrepancy'});
  const limited=store.view(backup);
  assert.equal(limited.scope,'exceptions');assert.equal(limited.exceptions.length,1);assert.equal(limited.exceptions[0].level,2);
  assert.deepEqual(limited.audit,[]);assert.deepEqual(limited.grants,[]);assert.deepEqual(limited.automation,[]);
  const claim={action:'claim',id,key:randomUUID()};run(claim,backup);
  assert.throws(()=>run({action:'simulate',scenario:'source_recovered'},backup),e=>e.status===403);
  run({action:'simulate',scenario:'source_recovered'});
  const completed=run({action:'resolve',id},backup);assert.equal(completed.exceptions.length,0);assert.equal(store.view(m).exceptions.find(x=>x.id===id).state,'resolved');
  advance(60_000);assert.equal(store.allows(backup,'exceptions'),false);
  assert.throws(()=>run(claim,backup),e=>e.code==='delegation_required');
  const granted=run({...request,scope:'work',durationMinutes:5},owner).grants[0];
  assert.equal(store.view(backup).exceptions.length,0);assert.ok(store.view(backup).automation.length>0);
  assert.throws(()=>run({action:'automation',worker:'communication',operation:'pause'},backup),e=>e.status===403);
  run({action:'revoke',id:granted.id,reason:'primary_returned'},owner);
  assert.equal(store.allows(backup,'work'),false);
});
test('per-tenant job, retry and pause controls simulate one approved operation; alerts and audit are stable across reopening the store',t=>{
  const {directory,now,m,person,run,store}=context(t);
  const retry={action:'automation',worker:'communication',operation:'retry',key:randomUUID()};
  assert.throws(()=>run(retry),e=>e.code==='no_retryable_work');
  let v=run({action:'simulate',scenario:'worker_failure'});assert.equal(v.automation.find(w=>w.name==='communication').failures,1);
  run({...retry,operation:'pause',key:randomUUID()});assert.throws(()=>run(retry),e=>e.code==='worker_paused');
  run({...retry,operation:'resume',key:randomUUID()});v=run(retry);
  assert.equal(v.automation.find(w=>w.name==='communication').failures,0);assert.ok(v.automation.find(w=>w.name==='communication').lastSuccess);
  assert.equal(run(retry).audit.length,v.audit.length);assert.throws(()=>run({...retry,operation:'pause'}),e=>e.code==='retry_conflict');
  assert.equal(v.exceptions[0].state,'open');
  const foreign=person('manager','manager-other','other-organization');
  assert.deepEqual(store.view(foreign).exceptions,[]);assert.throws(()=>run({action:'claim',id:v.exceptions[0].id},foreign),e=>e.status===404);
  run({action:'preferences',exceptions:true,summary:true});run({action:'summary'});v=run({action:'summary'});
  assert.equal(v.notifications.filter(n=>n.kind==='periodic_summary').length,1);
  const durable=createOperationsStore(directory,now).view(m);assert.deepEqual(durable.audit,v.audit);
  for(let i=0;i<v.audit.length-1;i++)assert.equal(v.audit[i].previousHash,v.audit[i+1].hash);
  const {DatabaseSync}=process.getBuiltinModule('node:sqlite');const db=new DatabaseSync(join(directory,'operations.sqlite'));
  try{
    const row=db.prepare('SELECT * FROM ops_audit WHERE org=? ORDER BY seq DESC LIMIT 1').get(m.organization);
    assert.equal(row.hash,createHash('sha256').update(JSON.stringify([row.id,row.org,row.target,row.actor,row.action,row.evidence,row.at,row.previous])).digest('hex'));
    assert.throws(()=>db.prepare('UPDATE ops_audit SET action=? WHERE id=?').run('fixture_invalid',row.id),/immutable audit/);
  }finally{db.close();}
});

test('expired backup claims can be recovered by the primary manager and closed cases disappear from temporary queues',t=>{
  const {store,run,signal,sync,person,m,backup,owner,advance}=context(t);
  const {nomination}=store.registerBackup(backup);
  run({action:'delegate',nomination,scope:'exceptions',durationMinutes:1,reason:'temporary_absence'},owner);
  const a=signal(),b=signal('documents','document_deadline');sync([a,b]);
  const [first,second]=store.view(backup).exceptions;
  run({action:'claim',id:first.id},m);assert.ok(!store.view(backup).exceptions.some(e=>e.id===first.id));
  run({action:'claim',id:second.id},backup);assert.equal(store.view(backup).exceptions.length,1);
  assert.throws(()=>run({action:'claim',id:second.id},m),e=>e.code==='already_claimed');
  advance(60000);assert.equal(store.view(m).exceptions.find(e=>e.id===second.id).canClaim,true);run({action:'claim',id:second.id},m);
  const recovered=store.view(m).exceptions.find(e=>e.id===second.id);assert.equal(recovered.canClaim,false);
  assert.equal(recovered.assignee,'self');assert.ok(recovered.history.some(h=>h.action==='exception.temporary_claim_recovered'));
  assert.throws(()=>store.backupNomination(person('manager','primary')),e=>e.status===403);
});
