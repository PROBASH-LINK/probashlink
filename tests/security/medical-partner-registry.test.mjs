import {after,test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createRequire} from 'node:module';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import ts from 'typescript';

const dir=mkdtempSync(join(tmpdir(),'pl-partner-case-'));
after(()=>rmSync(dir,{recursive:true,force:true}));
mkdirSync(join(dir,'node_modules/server-only'),{recursive:true});
writeFileSync(join(dir,'node_modules/server-only/index.js'),'');
mkdirSync(join(dir,'medical'));
for(const name of ['bangladesh-districts',...['partner-upazilas','partner-geography','partner-registry','partner-registry-store',
  'customer-order','customer-order-directory','integrations','task'].map(s=>'medical/'+s)]){
  const source=readFileSync(new URL('../../src/lib/'+name+'.ts',import.meta.url),'utf8');
  writeFileSync(join(dir,name+'.js'),ts.transpileModule(source,{compilerOptions:{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,
  }}).outputText);
}
const require=createRequire(import.meta.url);
const domain=require(join(dir,'medical/partner-registry.js'));
const {partnerRegistryStore}=require(join(dir,'medical/partner-registry-store.js'));
const {partnerDistricts,partnerUpazilas}=require(join(dir,'medical/partner-geography.js'));
const {DatabaseSync}=process.getBuiltinModule('node:sqlite');
const applicant={subject:'local.partner-a',role:'partner',sector:'medical',permissions:['application','availability']};
const second={...applicant,subject:'local.partner-b'};
const manager={subject:'local.authorized-reviewer',role:'manager',sector:'medical',permissions:['review','approve','registry_read']};
const caps=['document_collection','center_visit','home_service'];
const referenceTime=Date.parse('2026-11-25T04:30:00Z');
let serial=0;
const next=()=> 'test-request-'+(++serial);
const bad=code=>e=>e instanceof domain.PartnerRegistryError && e.code===code;
function example(name) {
  const file=join(dir,name+'.sqlite');
  let now=referenceTime;
  const store=partnerRegistryStore(file,()=>now);
  const payload=(actor=applicant)=>({...store.fixture(actor),division:'Dhaka',district:'Dhaka',...domain.partnerFixtureArea('Dhaka'),
    coverageDistricts:['Dhaka','Gazipur'],documents:{license:true,photo:true},termsVersion:domain.partnerTermsVersion,consent:true,requestedCapabilities:caps,supportingCapabilities:['home_service']});
  const submit=(actor=applicant)=>store.submit(actor,payload(actor),next());
  const review=(id,action,extra={},actor=manager,key=next())=>store.review(actor,id,{action,reason:domain.partnerReviewReasons[action],...extra},key);
  function active(actor=applicant){
    const {id}=submit(actor);
    review(id,'begin_review');review(id,'verify_identity');review(id,'verify_license',{expiresOn:'2026-12-01'});
    review(id,'verify_capabilities',{capabilities:caps,evidenceKinds:caps});review(id,'verify');review(id,'approve');
    return store.setAvailability(actor,id,{available:true,capacity:2,opens:'00:00',closes:'24:00'},next());
  }
  return {file,store,payload,submit,review,active,advance:at=>now=Date.parse(at)};
}

test('complete fixture application captures terms and immutable application ID; invalid substitutions and duplicates fail',()=>{
  const {store,payload}=example('apply'), data=payload();
  const draft=store.saveDraft(applicant,{...data,consent:false,documents:{license:false,photo:false}},next());
  assert.equal(draft.state,'draft');assert.equal(draft.partnerId,null);
  for(const patch of [{consent:false},{termsVersion:'old'},{licenseNumber:'real'},{institutionName:'other'},
    {documents:{license:false,photo:true}},{documents:{license:true,photo:false}},{division:'other'},{upazila:'unrelated'},
    {requestedCapabilities:['clinical_result']},{coverageDistricts:['Dhaka','not-a-district']}]) {
    assert.throws(()=>store.submit(applicant,{...data,...patch},next()),bad('invalid_input'));
  }
  const key=next(), submission=store.submit(applicant,data,key);
  assert.equal(submission.state,'submitted');assert.equal(submission.id,draft.id);
  assert.equal(submission.appliedAt,submission.consentedAt);assert.equal(submission.verification.identity,false);
  assert.deepEqual(store.submit(applicant,{...data,coverageDistricts:[...data.coverageDistricts].reverse()},key),submission);
  assert.throws(()=>store.submit(applicant,data,next()),bad('conflict'));
  assert.throws(()=>store.submit(second,data,next()),bad('invalid_input'));
  assert.equal(store.profile(second),null);
});

test('additional-information and rejection decisions preserve legal identity, reasons, reviewer evidence and history',()=>{
  const {store,submit,payload,review}=example('review');
  const {id}=submit();review(id,'begin_review');review(id,'verify_identity');review(id,'request_info');
  const resubmitted=store.submit(applicant,payload(),next());assert.equal(resubmitted.id,id);assert.equal(resubmitted.verification.identity,false);
  review(id,'begin_review');const p=review(id,'reject');assert.equal(p.state,'rejected');
  assert.ok(p.reviews.every(r=>r.reviewer===manager.subject && r.at && r.reason===domain.partnerReviewReasons[r.action]));
  assert.ok(p.reviews.find(r=>r.action==='verify_identity').evidenceRef.startsWith('SYNTHETIC-EVIDENCE:'));
  assert.equal(store.list(manager).length,1);
});

test('institution and each capability require independent evidence, followed by separate operational approval',()=>{
  const {payload,review,store}=example('gates');
  const {id}=store.submit(applicant,{...payload(),supportingCapabilities:[]},next());review(id,'begin_review');
  assert.throws(()=>review(id,'approve'),bad('invalid_transition'));
  assert.throws(()=>review(id,'verify'),bad('ineligible'));
  review(id,'verify_identity');
  assert.throws(()=>review(id,'verify_license',{expiresOn:'2026-02-30'}),bad('invalid_input'));
  review(id,'verify_license',{expiresOn:'2026-12-01'});
  assert.throws(()=>review(id,'verify_capabilities',{capabilities:caps,evidenceKinds:['document_collection','center_visit']}),bad('invalid_input'));
  assert.throws(()=>review(id,'verify_capabilities',{capabilities:['home_service'],evidenceKinds:['home_service']}),bad('ineligible'));
  assert.throws(()=>review(id,'verify_capabilities',{capabilities:['sample_collection'],evidenceKinds:['sample_collection']}),bad('invalid_input'));
  review(id,'verify_capabilities',{capabilities:['document_collection'],evidenceKinds:['document_collection']});
  review(id,'verify');assert.throws(()=>review(id,'approve',{}, {...manager,permissions:['review']}),bad('forbidden'));
  const approved=review(id,'approve');assert.ok(approved.partnerId);assert.equal(approved.state,'active');
  assert.deepEqual(approved.capabilities,['document_collection']);assert.equal(approved.verification.license,true);
  assert.equal(domain.partnerAssignable(approved,'home_service','Dhaka',1,referenceTime),false);
  for(const actor of [applicant,{...manager,sector:'other'},{...applicant,permissions:['registry_read']}])
    assert.throws(()=>store.list(actor),bad('forbidden'));
});

test('64 real district parents validate selected upazilas; approval and an available shift control eligibility independently',()=>{
  const {store,active}=example('geo');assert.equal(partnerDistricts.length,64);
  for(const {division,district} of partnerDistricts){
    const input={...store.fixture(applicant),division,district,...domain.partnerFixtureArea(district),coverageDistricts:[district],
      documents:{license:true,photo:true},termsVersion:domain.partnerTermsVersion,consent:true,requestedCapabilities:['document_collection']};
    assert.ok(partnerUpazilas[district].includes(input.upazila));
    assert.equal(domain.validatePartnerInput(input,store.fixture(applicant),false).district,district);
  }
  const first=active(),other=active(second);assert.notEqual(first.id,other.id);assert.equal(store.list(manager).length,2);
  assert.equal(domain.partnerAssignable(first,'home_service','Gazipur',2,referenceTime),true);
  assert.equal(domain.partnerAssignable(first,'home_service','Rajshahi',1,referenceTime),false);
  assert.equal(domain.partnerAssignable(first,'document_collection','Dhaka',3,referenceTime),false);
  const night=store.setAvailability(applicant,first.id,{available:true,capacity:1,opens:'22:00',closes:'06:00'},next());
  assert.equal(domain.partnerAssignable(night,'document_collection','Dhaka',1,referenceTime),false);
  assert.equal(domain.partnerAssignable(night,'document_collection','Dhaka',1,Date.parse('2026-11-25T17:00:00Z')),true);
  assert.throws(()=>store.setAvailability(second,first.id,{available:true,capacity:1,opens:'08:00',closes:'20:00'},next()),bad('not_found'));
});

test('license expires at end of local day; suspended/unavailable profiles preserve existing task references; only scoped staff may act',()=>{
  const {active,review,advance,store}=example('expiry');
  const {id}=active();const t=review(id,'seed_demo_task',{feeMinor:30000}).tasks[0];
  assert.throws(()=>store.confirmTask(second,id,t.id,next()),bad('not_found'));
  const paused=store.setAvailability(applicant,id,{available:false,capacity:0,opens:'00:00',closes:'24:00'},next());
  assert.equal(paused.state,'unavailable');assert.equal(paused.tasks[0].id,t.id);
  const key=next();store.confirmTask(applicant,id,t.id,key);
  review(id,'suspend');assert.throws(()=>store.confirmTask(applicant,id,t.id,key),bad('ineligible'));
  assert.throws(()=>store.uploadDemoDocument(applicant,id,t.id,'passport_scan',next()),bad('ineligible'));
  assert.equal(review(id,'resume').state,'unavailable');
  advance('2026-12-01T17:59:59Z');assert.equal(store.profile(applicant).state,'unavailable');
  advance('2026-12-01T18:00:00Z');assert.equal(store.profile(applicant).state,'expired');
  assert.throws(()=>store.setAvailability(applicant,id,{available:true,capacity:1,opens:'00:00',closes:'24:00'},next()),bad('ineligible'));
  assert.equal(review(id,'begin_review').tasks.length,1);
});

test('three server-verified fixture documents automatically complete just the assigned task and create one BDT reference and notices',()=>{
  const {active,review,store,file}=example('task');const {id}=active();
  assert.throws(()=>review(id,'seed_demo_task',{feeMinor:50001}),bad('invalid_input'));
  const t=review(id,'seed_demo_task',{feeMinor:50000}).tasks[0];
  assert.throws(()=>store.uploadDemoDocument(applicant,id,t.id,'passport_scan',next()),bad('invalid_transition'));
  const confirmed=store.confirmTask(applicant,id,t.id,next());assert.ok(confirmed.tasks[0].deadlineAt);
  const kinds=['passport_scan','passport_size_photo','guided_camera_photo'];
  for(const kind of kinds.slice(0,2)) assert.equal(store.uploadDemoDocument(applicant,id,t.id,kind,next()).tasks[0].payableRef,null);
  const key=next(), p=store.uploadDemoDocument(applicant,id,t.id,kinds[2],key);assert.equal(p.tasks[0].status,'complete');
  assert.ok(p.tasks[0].payableRef);assert.equal(p.tasks[0].feeMinor,50000);
  assert.deepEqual(store.uploadDemoDocument(applicant,id,t.id,kinds[2],key),p);
  assert.deepEqual(store.uploadDemoDocument(applicant,id,t.id,kinds[2],next()),p);
  const complaint=store.openSupport(applicant,id,'complaint',next());assert.equal(complaint.state,'active');assert.equal(complaint.support[0].status,'open');
  assert.equal(domain.partnerQualityEvidence(complaint).verifiedServiceRating,null);
  const db=new DatabaseSync(file,{readOnly:true});
  try {
    const events=db.prepare('SELECT data FROM notices').all().map(r=>JSON.parse(r.data));
    for(const name of ['application_received','application_approved','new_task','task_complete','payable_status','manager_escalation']){
      assert.equal(events.filter(e=>e.kind===name).length,1);
    }
    assert.ok(events.every(e=>e.status==='local_only'&&e.channel==='official_meta_whatsapp'&&!JSON.stringify(e).includes(p.mobile)));
    assert.equal(db.prepare('SELECT count(*) n FROM payables').get().n,1);
  } finally {db.close();}
});

test('all ten notification contracts are stable, private, local-only and bound to application and committed event',()=>{
  const sample='APP-local-synthetic';
  for(const event of domain.partnerNoticeKinds){
    const a=domain.partnerNotice(sample,'event-1',event),b=domain.partnerNotice(sample,'event-1',event);
    assert.deepEqual(a,b);assert.equal(a.applicationId,sample);assert.equal(a.channel,'official_meta_whatsapp');assert.equal(a.status,'local_only');
    assert.notEqual(a.key,domain.partnerNotice(sample,'event-2',event).key);
  }
});

test('two processes racing the same authenticated application create exactly one application and received notice',async()=>{
  const {file,payload}=example('race');const data={payload:payload(),actor:applicant,key:next()};
  const code="const s=require(process.argv[1]).partnerRegistryStore(process.argv[2]);const d=JSON.parse(process.argv[3]);process.stdout.write(s.submit(d.actor,d.payload,d.key).id)";
  const call=()=>promisify(execFile)(process.execPath,['--no-warnings','-e',code,join(dir,'medical/partner-registry-store.js'),file,JSON.stringify(data)]);
  const [a,b]=await Promise.all([call(),call()]);assert.equal(a.stdout,b.stdout);
  const db=new DatabaseSync(file,{readOnly:true});try{
    assert.equal(db.prepare('SELECT count(*) n FROM applications').get().n,1);
    assert.equal(db.prepare('SELECT count(*) n FROM notices').get().n,1);
  }finally{db.close();}
});
