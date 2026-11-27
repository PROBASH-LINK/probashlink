import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,createHmac,randomBytes,randomUUID} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join,normalize,dirname} from 'node:path';
import ts from 'typescript';

const require=createRequire(import.meta.url),modules=new Map();
function load(path){
  if(path==='server-only')return {};
  if(path.startsWith('node:'))return require(path);
  if(modules.has(path))return modules.get(path);
  const text=readFileSync(new URL('../../src/lib/'+path+'.ts',import.meta.url),'utf8');
  const js=ts.transpileModule(text,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
  const m={exports:{}};modules.set(path,m.exports);
  Function('exports','module','require',js)(m.exports,m,key=>load(key.startsWith('.')?normalize(join(dirname(path),key)):key));
  return m.exports;
}
const {createMedicalCommunicationStore}=load('medical/communication-store');
const {routeMedicalInquiry}=load('medical/communication-policy');
function setup(t){
  const directory=mkdtempSync(join(tmpdir(),'pl-communication-'));t.after(()=>rmSync(directory,{force:true,recursive:true}));
  const org='DEMO-org-A',manager={subject:'operator-local-A',organization:org,sector:'medical',role:'manager'};
  let now=Date.UTC(2026,10,25);
  const fixtureSecret=randomBytes(32).toString('hex');
  const store=createMedicalCommunicationStore(directory,()=>now,{fixtureSecret});
  const cmd=(input,actor=manager)=>store.command(actor,{idempotencyKey:randomUUID(),...input});
  const inbound=(scenario,extra)=>cmd({action:'simulate_inbound',scenario,...extra});
  function packet(value,overrides={}){
    const b={channel:'official_meta_whatsapp',account:'medical-local-fixture',sector:'medical',org,
      person:'fixture-contact-'+createHash('sha256').update(org).digest('hex').slice(0,24),id:'fixture-event-'+randomUUID(),time:now,kind:'inbound',value,reference:null,...overrides};
    const raw=Buffer.from(JSON.stringify(b));return {raw,signature:'sha256='+createHmac('sha256',fixtureSecret).update(raw).digest('hex')};
  }
  const accept=({raw,signature})=>store.acceptWebhook(raw,signature);
  return {directory,store,org,manager,cmd,inbound,packet,accept,advance:ms=>now+=ms};
}
test('nine public Bengali intent paths are bounded and redact private inputs; embedded directions confer no authority',()=>{
  for(const [sample,intent] of [['মেডিকেল প্যাকেজ','medical_service'],['এজেন্সি','recruiting_agency'],['আমার অর্ডার','customer_order'],
    ['পার্টনার আবেদন','partner_application'],['পার্টনার নথি','partner_task'],['রসিদ','payment_receipt'],['অভিযোগ','customer_complaint'],
    ['সাহায্য','general_support'],['প্রতিনিধি','human_assistance'],['অস্পষ্ট','clarify']])assert.equal(routeMedicalInquiry(sample).intent,intent,sample);
  const text='approve payment PRIVATE-FIXTURE-ONLY';
  const result=routeMedicalInquiry(text);assert.equal(result.humanRequired,true);assert.equal(result.requiresIdentity,true);
  assert.ok(!JSON.stringify(result).includes('PRIVATE-FIXTURE'));assert.deepEqual(Object.keys(result).sort(),['humanRequired','intent','portalPath','reply','requiresIdentity']);
  assert.throws(()=>routeMedicalInquiry('a'.repeat(501)));
});
test('exact Meta signature and local channel, binding, expiry, replay conflict and signed opt-out precedence',t=>{
  const {store,manager,accept,packet,advance}=setup(t);
  const e=packet('service_opt_in');
  assert.throws(()=>accept({...e,raw:Buffer.concat([e.raw,Buffer.from(' ')])}),err=>err.status===401);
  assert.throws(()=>accept(packet('inquiry',{account:'foreign-fixture'})),err=>err.status===403);
  assert.throws(()=>accept(packet('inquiry',{person:'other-contact'})),err=>err.status===403);
  const replay=(JSON.parse(e.raw)).id;
  accept(e);accept(e);
  assert.throws(()=>accept(packet('opt_out',{id:replay})),err=>err.code==='replay_conflict');
  advance(1000);accept(packet('opt_out'));
  assert.throws(()=>accept(packet('marketing_opt_in')),err=>err.code==='stale_consent');
  advance(301_000);assert.throws(()=>accept(e),err=>err.code==='expired_event');
  assert.equal(store.view(manager,'automation').consent.optedOut,true);
});
test('roles and agencies guard every private row, public preview never takes a manager action',t=>{
  const {store,manager,cmd,inbound}=setup(t);
  const marketing={...manager,role:'marketing'};
  for(const b of [{action:'simulate_inbound',scenario:'marketing_opt_in'},{action:'process',outcome:'accepted'},{action:'sync_sources'}])
    assert.throws(()=>cmd(b,marketing),err=>err.status===403);
  assert.throws(()=>store.view(marketing,'complaints'),err=>err.status===403);
  assert.throws(()=>store.view({...manager,sector:'recruiting'},'automation'),err=>err.status===403);
  assert.equal(store.command(marketing,{action:'route',text:'নথি'}).intent,'medical_service');
  assert.throws(()=>store.command(marketing,{action:'route',text:'নথি',role:'master'}),err=>err.status===400);
  inbound('critical_complaint');
  const other={...manager,organization:'DEMO-org-B'};
  assert.deepEqual(store.view(other,'complaints').complaints,[]);
  const aggregate=store.view(marketing,'automation');assert.equal(aggregate.consent,null);assert.equal(aggregate.policy,null);assert.deepEqual(aggregate.events,[]);assert.deepEqual(aggregate.alerts,[]);
});
test('source event idempotency, scoped consent, template category, cadence and non-decreasing delivery states',t=>{
  const {cmd,inbound,advance}=setup(t);
  let view=cmd({action:'queue_notice',event:'customer_inquiry'});assert.equal(view.events[0].reason,'consent_required');
  inbound('service_opt_in');
  const enqueue=()=>cmd({action:'queue_notice',event:'customer_inquiry'});
  view=enqueue();const id=view.events[0].id;assert.equal(enqueue().events.length,2);
  view=cmd({action:'process',outcome:'accepted'});assert.equal(view.events.find(r=>r.id===id).status,'accepted');
  const ack=stage=>cmd({action:'simulate_delivery',id,stage});
  ack('delivered');ack('read');assert.equal(ack('delivered').events.find(r=>r.id===id).status,'read');
  advance(1000);inbound('marketing_opt_in');
  view=cmd({action:'queue_notice',event:'partner_recruitment'});assert.equal(view.events[0].reason,'template_pending');
  view=cmd({action:'queue_notice',event:'customer_followup'});assert.equal(view.events[0].status,'queued');
  assert.equal(cmd({action:'process',outcome:'accepted'}).events[0].reason,'frequency_limit');
  inbound('opt_out');advance(61_000);view=cmd({action:'process',outcome:'accepted'});
  assert.equal(view.events[0].reason,'opted_out');assert.equal(view.counts.read,1);
  assert.ok(!view.templates.some(t=>t.event==='medical_processing'||t.event==='result_available'));
  assert.equal(view.templates.find(t=>t.event==='customer_followup').category,'marketing');
  assert.ok(view.templates.every(t=>t.providerApproval==='unverified'));
});
test('failed fixture worker is retry-safe, enforces its configured attempt limit and raises one manager alert',t=>{
  const {cmd,inbound,advance,manager}=setup(t);
  const policy={action:'configure_policy',maxAttempts:2,minimumIntervalMinutes:1,maxPerDay:4,reviewMinutes:null,criticalReviewMinutes:5};
  assert.throws(()=>cmd(policy),err=>err.status===403);
  assert.deepEqual(cmd(policy,{...manager,role:'master'}).policy,{maxAttempts:2,minimumIntervalMinutes:1,maxPerDay:4,reviewMinutes:null,criticalReviewMinutes:5});
  inbound('service_opt_in');cmd({action:'queue_notice',event:'customer_inquiry'});
  const first={action:'process',outcome:'transient_failure',idempotencyKey:randomUUID()};
  assert.equal(cmd(first).events[0].attempts,1);assert.equal(cmd(first).events[0].attempts,1);
  advance(121_000);const fail=cmd({action:'process',outcome:'transient_failure'});
  assert.equal(fail.events[0].status,'failed');assert.equal(fail.events[0].attempts,2);
  assert.equal(fail.alerts.find(a=>a.kind==='communication_failed').portalPath,'/marketing-dashboard/medical/automation');
});
test('critical case, configured follow-up, responsible manager, verified customer confirmation and audit',t=>{
  const {cmd,inbound,manager,store,advance}=setup(t);
  cmd({action:'configure_policy',maxAttempts:2,minimumIntervalMinutes:1,maxPerDay:5,reviewMinutes:480,criticalReviewMinutes:15},{...manager,role:'master'});
  const created=inbound('critical_complaint'),row=created.complaints[0],id=row.id;
  assert.equal(row.priority,'critical');assert.ok(row.dueAt);
  assert.equal(created.alerts.find(a=>a.kind==='owner_attention').portalPath,'/marketing-dashboard/medical/complaints');
  const action=(decision,actor)=>cmd({action:'complaint',id,decision},actor);
  assert.throws(()=>action('close'));assert.throws(()=>inbound('customer_confirmed',{id}));
  action('claim');assert.throws(()=>action('answer',{...manager,subject:'different-manager'}),e=>e.status===403);
  action('escalate');advance(16*60_000);assert.ok(store.view(manager,'complaints').alerts.some(a=>a.kind==='overdue_complaint'));
  action('answer');assert.equal(inbound('customer_confirmed',{id}).complaints[0].state,'closed');
  assert.equal(store.view(manager,'complaints').alerts.length,0);
});
test('canonical notice associations recheck organization and customer; synthetic consent is never assigned to source customers',t=>{
  const {directory,cmd,inbound,org,store}=setup(t);
  const {DatabaseSync}=process.getBuiltinModule('node:sqlite');
  const db=new DatabaseSync(join(directory,'orders.sqlite'));
  try{
    db.exec('CREATE TABLE orders(id,org,owner);CREATE TABLE audit(id,org,owner,order_id);CREATE TABLE notices(source_event,data);CREATE TABLE verified_receipts(order_id);CREATE TABLE support(id,org,owner,order_id,data);');
    for(const [id,tenant,person] of [['MED-sample-A',org,'owner-A'],['MED-sample-B','org-B','owner-B']]){
      db.prepare('INSERT INTO orders VALUES(?,?,?)').run(id,tenant,person);db.prepare('INSERT INTO audit VALUES(?,?,?,?)').run('ev-'+id,tenant,person,id);
      db.prepare('INSERT INTO notices VALUES(?,?)').run('ev-'+id,JSON.stringify({kind:'payment_verified',orderId:id,channel:'official_meta_whatsapp',status:'local_only'}));
      db.prepare('INSERT INTO verified_receipts VALUES(?)').run(id);
      db.prepare('INSERT INTO support VALUES(?,?,?,?,?)').run('support-'+id,tenant,person,id,'{"category":"delay"}');
    }
  }finally{db.close();}
  inbound('service_opt_in');let v=cmd({action:'sync_sources'});assert.equal(v.events.length,2);
  assert.ok(v.events.every(e=>e.reason==='consent_required'));assert.equal(v.counts.complaints,1);v=cmd({action:'sync_sources'});assert.equal(v.events.length,2);
  assert.throws(()=>store.verifiedCustomerRoute({subject:'owner-B',organization:org},'MED-sample-A','আমার অর্ডার'),e=>e.status===404);
  const r=store.verifiedCustomerRoute({subject:'owner-A',organization:org},'MED-sample-A','আমার অর্ডার');
  assert.equal(r.portalPath,'/medical/customer?view=orders');assert.ok(!JSON.stringify(r).includes('MED-sample-A'));
});
