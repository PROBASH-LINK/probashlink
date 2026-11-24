import {test} from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {root,owner,manager,fakeNow,key,deny,fixture,rankPartners,routingEligible,geographicStage,validateRoutingPolicy,
  partnerDistricts,partnerUpazilas,uploadSlot,approveSlot} from './medical-document-store-fixtures.mjs';
function fact(overrides={}){
  return {id:'demo-order',owner:'customer',organization:'agency',district:'Dhaka',division:'Dhaka',upazila:'সাভার',service:'center_visit',
    capability:'center_visit',paid:false,consented:true,cancelled:false,contact:{name:'synthetic',mobile:'01000000000'},...overrides};
}
test('six disjoint administrative tiers select the earliest feasible partner, including the only nationwide provider',()=>{
  const f=fixture('six');const make=(id,district,upazila)=>f.enroll(id,district,upazila).profile;
  const o=fact();
  const catalog=partnerDistricts.map(d=>({d,stage:geographicStage(o,{...d,upazila:''})}));
  const list=[make('p01','Dhaka','সাভার'),make('p02','Dhaka',partnerUpazilas.Dhaka.find(n=>n!=='সাভার'))];
  for(const stage of [3,4,5,6]){const {d}=catalog.find(x=>x.stage===stage);list.push(make('p0'+stage,d.district));}
  for(let stage=1;stage<=6;stage++){
    const remaining=list.slice(stage-1);
    const results=rankPartners(o,remaining,new Map(),new Set(),f.policy,fakeNow,new Map(),true);
    assert.equal(results[0].stage,stage);assert.equal(results.length,1);assert.deepEqual(results[0].missingMetrics,['performance','reliability','quality']);
  }
  const all=rankPartners(o,[...list].reverse(),new Map(),new Set(),f.policy,fakeNow);
  assert.deepEqual(all.map(x=>x.stage),[1,2,3,4,5,6]);
  assert.equal(rankPartners(o,[list[0],list[0]],new Map(),new Set(),f.policy,fakeNow).length,1);
});
test('eligibility requires owned valid order, explicit consent, service scope and current real coverage before ranking; pay-later allowed',()=>{
  const f=fixture('eligibility'),{profile:p}=f.enroll('supplier');
  const o=fact();
  assert.equal(routingEligible(o,f.policy),true);
  for(const patch of [{owner:''},{organization:''},{cancelled:true},{contact:null},{upazila:'other'},{consented:false},{capability:null}]){
    assert.equal(routingEligible({...o,...patch},f.policy),false);
  }
  assert.equal(routingEligible(o,{...f.policy,prepaidServices:['center_visit']}),false);
  for(const patch of [{state:'suspended'},{partnerId:null},{availability:{...p.availability,available:false}},
    {capabilities:['document_collection']},{coverageDistricts:['Bagerhat']},{verification:{...p.verification,identity:false}},
    {verification:{...p.verification,expiresOn:'2025-01-01'}}]){
    assert.equal(rankPartners(o,[{...p,...patch}],new Map(),new Set(),f.policy,fakeNow).length,0);
  }
  assert.equal(rankPartners({...o,service:'home_request',capability:'home_service'},[p],new Map(),new Set(),f.policy,fakeNow).length,0);
  const twins=[{...p,partnerId:'z'},{...p,partnerId:'a'}];
  assert.deepEqual(rankPartners(o,twins,new Map(),new Set(),f.policy,fakeNow).map(c=>c.partnerId),['a','z']);
  assert.throws(()=>validateRoutingPolicy({...f.policy,weights:{...f.policy.weights,capacity:0}}),deny('invalid_input'));
});
test('offer/decline/reassignment preserves original order and revokes old partner access; three documents close exactly one payable',()=>{
  const f=fixture('cycle',{feeMinor:31000});const local=f.enroll('local'),far=f.enroll('far','Gazipur');const o=f.create();
  assert.equal(f.store.syncOrder(owner,o.id),'awaiting_confirmation');assert.equal(f.store.syncOrder(owner,o.id),'awaiting_confirmation');
  const offer=f.store.partnerView(local.actor)[0];assert.equal(offer.contact,null);assert.equal(f.store.partnerView(far.actor).length,0);
  assert.throws(()=>f.store.respond(far.actor,offer.offerId,'confirm','partner_confirmed',key()),deny('not_found'));
  assert.throws(()=>f.store.customerStatus({...owner,organization:'other'},o.id),deny('not_found'));
  assert.throws(()=>f.store.customerStatus({...owner,subject:'other'},o.id),deny('not_found'));
  assert.throws(()=>f.store.managerView({...manager,sector:'other'}),deny('forbidden'));
  const retry=key();f.store.respond(local.actor,offer.offerId,'decline','cannot_deliver',retry);
  f.store.respond(local.actor,offer.offerId,'decline','cannot_deliver',retry);
  const next=f.store.partnerView(far.actor)[0];assert.notEqual(next.offerId,offer.offerId);
  assert.equal(f.store.partnerView(local.actor)[0].contact,null);
  assert.throws(()=>f.store.respond(local.actor,offer.offerId,'confirm','partner_confirmed',key()),deny('invalid_transition'));
  const confirmed=f.store.respond(far.actor,next.offerId,'confirm','partner_confirmed',key())[0];assert.equal(confirmed.contact.mobile,o.mobile);
  assert.equal(Date.parse(confirmed.taskDueAt)-Date.parse(confirmed.confirmedAt),1440*60000);
  assert.equal(f.store.customerStatus(owner,o.id),'partner_confirmed');
  for(const kind of ['passport_scan','passport_size_photo','guided_camera_photo']){
    uploadSlot(f,far.actor,next.offerId,kind);approveSlot(f,next.offerId,kind);
  }
  assert.throws(()=>f.store.collect(far.actor,next.offerId,'guided_camera_photo',key()),deny('invalid_transition'));
  assert.equal(f.store.customerStatus(owner,o.id),'assignment_closed');assert.equal(f.store.partnerView(far.actor)[0].contact,null);
  assert.equal(f.sql('SELECT count(*) n FROM ma_payables')[0].n,1);
  assert.equal(f.sql('SELECT count(*) n FROM ma_offers WHERE active=1')[0].n,0);
  assert.ok(f.sql('SELECT data FROM ma_payables').map(r=>JSON.parse(r.data)).every(p=>p.amountMinor===31000));
  assert.ok(f.sql('SELECT data FROM ma_outbox').every(r=>!r.data.includes(o.mobile)));
});
test('autonomous tick deduplicates reminders, recovers an expired reservation then offers next available candidate on the same order',()=>{
  const f=fixture('timeout',{offerMinutes:4,reminderMinutes:2});const a=f.enroll('first'),b=f.enroll('second','Gazipur');const o=f.create();
  f.store.tickLocalWorker();const offered=f.store.partnerView(a.actor)[0];
  f.advance(2);f.store.tickLocalWorker();f.store.tickLocalWorker();assert.equal(f.sql("SELECT count(*) n FROM ma_outbox WHERE kind='confirmation_reminder'")[0].n,1);
  f.advance(2);assert.throws(()=>f.store.respond(a.actor,offered.offerId,'confirm','partner_confirmed',key()),deny('invalid_transition'));
  const j=f.store.managerView(manager)[0];assert.equal(j.state,'awaiting_confirmation');assert.equal(j.partnerId,b.profile.partnerId);
  assert.ok(j.history.some(h=>h.state==='confirmation_expired'));
  assert.equal(f.store.customerStatus(owner,o.id),'awaiting_confirmation');
});
test('ineligibility after a verified document freezes the old task for safe handoff, hides contact, and prevents a second payable or manual offer',()=>{
  const f=fixture('handoff');const a=f.enroll('first'),b=f.enroll('alternative','Gazipur');const o=f.create();f.store.syncOrder(owner,o.id);
  const offer=f.store.partnerView(a.actor)[0];f.store.respond(a.actor,offer.offerId,'confirm','partner_confirmed',key());
  uploadSlot(f,a.actor,offer.offerId,'passport_scan');approveSlot(f,offer.offerId,'passport_scan');a.review('suspend');
  assert.equal(f.store.partnerView(a.actor)[0].contact,null);
  f.store.tickLocalWorker();const job=f.store.managerView(manager)[0];assert.equal(job.gap,'handoff_review');
  assert.throws(()=>f.store.manualOffer(manager,o.id,b.profile.partnerId,'reviewed_eligible_partner',key()),deny('invalid_transition'));
  assert.equal(f.store.partnerView(b.actor).length,0);assert.equal(f.sql('SELECT count(*) n FROM ma_payables')[0].n,0);
  assert.deepEqual(f.store.partnerView(a.actor)[0].documents,['passport_scan']);
});
test('no capacity or coverage creates an actionable manager exception; late partner registration and audited manual override obey eligibility',()=>{
  const f=fixture('exception');const o=f.create();f.store.syncOrder(owner,o.id);
  let [job]=f.store.managerView(manager);assert.equal(job.state,'manager_review_required');assert.equal(job.gap,'coverage_gap');assert.equal(job.attemptedStages.length,6);
  const a=f.enroll('late','Gazipur');
  assert.throws(()=>f.store.manualOffer({...manager,permissions:['registry_read']},o.id,a.profile.partnerId,'reviewed_eligible_partner',key()),deny('forbidden'));
  assert.throws(()=>f.store.manualOffer(manager,o.id,'missing','reviewed_eligible_partner',key()),deny('ineligible'));
  f.store.manualOffer(manager,o.id,a.profile.partnerId,'reviewed_eligible_partner',key());
  const additional=f.create();assert.equal(f.store.syncOrder(owner,additional.id),'assistance_required');
  job=f.store.managerView(manager).find(j=>j.orderId===additional.id);assert.equal(job.gap,'capacity_gap');
  const third=f.enroll('new-enrollee');f.store.tickLocalWorker();assert.ok(f.store.partnerView(third.actor).some(r=>r.orderId===additional.id));
});
test('configurable bounded attempts and cooldown prevent endless offers; overdue handling preserves verified work',()=>{
  const f=fixture('limits',{offerMinutes:3,reminderMinutes:1,taskMinutes:2,escalationMinutes:1,cooldownMinutes:2,maxAttempts:2});
  const a=f.enroll('p'),b=f.enroll('q','Gazipur');const o=f.create();f.store.syncOrder(owner,o.id);let offer=f.store.partnerView(a.actor)[0];
  f.store.respond(a.actor,offer.offerId,'decline','capacity_changed',key());assert.equal(f.store.partnerView(b.actor).length,0);
  f.advance(2);f.store.tickLocalWorker();offer=f.store.partnerView(b.actor)[0];
  f.store.respond(b.actor,offer.offerId,'confirm','partner_confirmed',key());f.advance(2);f.store.tickLocalWorker();f.store.tickLocalWorker();
  assert.equal(f.sql("SELECT count(*) n FROM ma_outbox WHERE kind='task_overdue'")[0].n,1);
  f.advance(1);f.store.tickLocalWorker();assert.equal(f.store.managerView(manager)[0].gap,'handoff_review');
  const g=fixture('max',{maxAttempts:1});const p=g.enroll('only');g.enroll('another','Gazipur');const q=g.create();g.store.syncOrder(owner,q.id);
  g.store.respond(p.actor,g.store.partnerView(p.actor)[0].offerId,'decline','unavailable',key());assert.equal(g.store.managerView(manager)[0].reason,'attempt_limit');
});
test('independent OS workers racing two valid orders reserve one slot and create one live offer; legacy seed cannot overbook',async()=>{
  const f=fixture('race');const p=f.enroll('p');f.create();f.create();
  const script="const s=require(process.argv[1]).createAssignmentStore(process.argv[2],undefined,()=>Number(process.argv[3]));s.tickLocalWorker()";
  await Promise.all(Array.from({length:4},()=>promisify(execFile)(process.execPath,['--no-warnings','-e',script,join(root,'medical/assignment-store.js'),f.path,String(fakeNow)])));
  assert.equal(f.sql('SELECT count(*) n FROM ma_offers WHERE active=1')[0].n,1);
  assert.equal(f.sql("SELECT count(*) n FROM ma_outbox WHERE kind='new_assignment_offer'")[0].n,1);
  assert.throws(()=>p.review('seed_demo_task',{feeMinor:100}),e=>e.code==='ineligible');
  assert.equal(f.store.managerView(manager).filter(j=>j.gap==='capacity_gap').length,1);
});
