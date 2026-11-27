import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import ts from 'typescript';

const source = name => readFileSync(new URL(`../../src/lib/medical/${name}.ts`,import.meta.url),'utf8');
function moduleFor(name, dependencies, env) {
  const code = ts.transpileModule(source(name),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
  const exports = {};
  vm.runInNewContext(code,{exports,require:id=>{assert.ok(Object.hasOwn(dependencies,id),id);return dependencies[id];},process:{env}});
  return exports;
}
const env = {};
const task = moduleFor('task',{},env);
const api = moduleFor('foundation',{'server-only':{},'./task':task},env);
const permissions = ['order.read','order.update','contact.read','task.confirm','partner.manage','complaint.manage',
  'document.read','document.upload','document.verify','clinical.read','clinical.verify','clinical.publish','customer.result.read'];
const actor = (scope, allowed=permissions) => ({subject:'login',verified:true,grant:{subject:'login',active:true,sector:'medical',scope,permissions:allowed}});
const platform = actor({kind:'platform'}), manager = actor({kind:'sector'}), agency = actor({kind:'agency',organization:'a'});
const customer = actor({kind:'customer',customer:'patient-one',organization:'a'});
const partner = actor({kind:'partner',partner:'lab',organization:'a',approved:true});
const clinician = purpose => actor({kind:'clinical',organization:'a',institution:'clinic',orderId:'one',providerAuthorized:true,purpose,auditRef:'event'});
const order = {id:'one',sector:'medical',organization:'a',customer:'patient-one',status:'assigned',clinicalInstitution:'clinic',
  assignment:{taskId:'task',partner:'lab',active:true,collecting:true,contactRequired:true}};
const doc = {id:'doc',orderId:'one',organization:'a',taskId:'task',kind:'passport_scan',current:true,releasedToCustomer:'patient-one',authorizedSubjects:['login']};
const result = {orderId:'one',organization:'a',originatingInstitution:'clinic',provenanceVerified:true,revision:1,current:true,
  state:'draft',verifiedRevision:null,publishedRevision:null,releasedToCustomer:null};

test('only correctly paired isolated 3021 and read-only localqa 3000 loopback hosts enable the preview',()=>{
  Object.assign(env,{NODE_ENV:'development',APP_ENV:'isolated',PL_MEDICAL_LOCAL_PREVIEW:'1'});
  for(const h of ['localhost:3021','127.0.0.1:3021']) assert.equal(api.medicalPreviewEnabled(h),true);
  assert.equal(api.medicalPreviewEnabled('localhost:3000'),false);
  for(const [key,value] of Object.entries({...env})){
    env[key]='';assert.equal(api.medicalPreviewEnabled('localhost:3021'),false);env[key]=value;
  }
  env.APP_ENV='localqa';
  for(const flag of [undefined,'false','TRUE']) {
    env.PROBASHLINK_LOCAL_READ_ONLY=flag;assert.equal(api.medicalPreviewEnabled('localhost:3000'),false);
  }
  env.PROBASHLINK_LOCAL_READ_ONLY='true';
  for(const h of ['localhost:3000','127.0.0.1:3000']) assert.equal(api.medicalPreviewEnabled(h),true);
  for(const h of ['localhost:3021','localhost:3000.example','probashlink.com','localhost','127.0.0.1:3000@evil.invalid'])
    assert.equal(api.medicalPreviewEnabled(h),false);
  for(const [key,value] of Object.entries({...env})){
    env[key]='';assert.equal(api.medicalPreviewEnabled('localhost:3000'),false);env[key]=value;
  }
  env.NODE_ENV='production';assert.equal(api.medicalPreviewEnabled('localhost:3000'),false);
});
test('fixed personas expose only allowed order references, and partner tasks derive from the same assignment',()=>{
  for(const [role,ids] of Object.entries({master:['DEMO-001','DEMO-002','DEMO-003'],manager:['DEMO-001','DEMO-002','DEMO-003'],customer:['DEMO-001'],partner:['DEMO-002']})){
    const rows=api.medicalPreviewOrders(role);assert.deepEqual(Array.from(rows,r=>r.id),ids);
    for(const row of rows) assert.deepEqual(Object.keys(row).sort(),['id','status']);
  }
  const tasks=api.medicalPreviewPartnerTasks();assert.equal(tasks.length,1);
  assert.deepEqual({...tasks[0]},{kind:'document_collection',id:'demo-task-002',orderId:'DEMO-002',organizationId:'demo-agency-a',partnerId:'demo-partner-a',confirmedAt:null,agreedFeeMinor:0});
});
test('all verified identity and grant attributes are required, old or mismatched grants fail closed',()=>{
  for(const bad of [null,{}, {role:'master',subject:'login'}, {...manager,verified:false},{...manager,subject:''},
    ...[{subject:'other'},{active:false},{sector:'recruiting'},{permissions:[]},{expiresAt:'2001-01-01T00:00:00Z'},
      {expiresAt:'invalid'}].map(change=>({...manager,grant:{...manager.grant,...change}}))])
    assert.equal(api.canReadMedicalOrder(bad,order),false);
});
test('medical sector manager and platform oversight can read across agencies; an agency grant stays local',()=>{
  for(const a of [platform,manager,agency]) assert.equal(api.canReadMedicalOrder(a,order),true);
  for(const a of [platform,manager]) assert.equal(api.canReadMedicalOrder(a,{...order,organization:'b'}),true);
  assert.equal(api.canReadMedicalOrder(agency,{...order,organization:'b'}),false);
  for(const a of [platform,manager,agency,partner,customer]){
    assert.equal(api.canReadMedicalOrder(a,{...order,sector:'recruiting'}),false);
    assert.equal(api.canPerformMedicalOperation(a,order,'finance.execute'),false);
  }
  for(const op of ['order.update','partner.manage','complaint.manage']){
    assert.equal(api.canPerformMedicalOperation(manager,order,op),true);
    assert.equal(api.canPerformMedicalOperation(customer,order,op),false);
    assert.equal(api.canPerformMedicalOperation(partner,order,op),false);
  }
  assert.equal(api.canPerformMedicalOperation(actor({kind:'sector'},['order.read']),order,'order.update'),false);
});
test('verified customer binding identifies only owned orders and authorized current documents',()=>{
  assert.equal(api.canReadMedicalOrder(customer,order),true);
  assert.equal(api.canReadMedicalOrder(customer,{...order,customer:'login'}),false);
  assert.equal(api.canReadMedicalOrder(customer,{...order,organization:'b'}),false);
  assert.equal(api.canAccessMedicalDocument(customer,order,doc,'document.read'),true);
  assert.equal(api.canAccessMedicalDocument(customer,{...order,assignment:null},doc,'document.read'),true);
  for(const change of [{orderId:'other'},{organization:'b'},{current:false},{authorizedSubjects:[]},{releasedToCustomer:'other'}])
    assert.equal(api.canAccessMedicalDocument(customer,order,{...doc,...change},'document.read'),false);
  assert.equal(api.canAccessMedicalDocument(customer,order,doc,'document.upload'),false);
});
test('approved partner needs the current assignment, required contact purpose and exact open collection task',()=>{
  for(const action of ['order.read','task.confirm','contact.read']) assert.equal(api.canPerformMedicalOperation(partner,order,action),true);
  for(const stale of [{...order,assignment:null},{...order,assignment:{...order.assignment,active:false}},
    {...order,assignment:{...order.assignment,partner:'lab-b'}},{...order,organization:'b'}]){
    assert.equal(api.canReadMedicalOrder(partner,stale),false);
    assert.equal(api.canAccessMedicalDocument(partner,stale,doc,'document.upload'),false);
  }
  assert.equal(api.canReadMedicalOrder(actor({...partner.grant.scope,approved:false}),order),false);
  for(const change of [{collecting:false},{contactRequired:false}])
    assert.equal(api.canPerformMedicalOperation(partner,{...order,assignment:{...order.assignment,...change}},'contact.read'),false);
  for(const kind of task.requiredDocumentKinds)
    assert.equal(api.canAccessMedicalDocument(partner,order,{...doc,kind,authorizedSubjects:[]},'document.upload'),true);
  for(const change of [{taskId:'other'},{orderId:'other'},{organization:'b'},{kind:'unapproved'},{current:false}])
    assert.equal(api.canAccessMedicalDocument(partner,order,{...doc,...change},'document.upload'),false);
  assert.equal(api.canAccessMedicalDocument(partner,{...order,assignment:{...order.assignment,collecting:false}},doc,'document.upload'),false);
  assert.equal(api.canAccessMedicalDocument(partner,order,doc,'document.verify'),false);
});
test('operational updates, private document review and clinical verification use separate permissions',()=>{
  const verifier=actor({kind:'sector'},['document.verify']);
  assert.equal(api.canAccessMedicalDocument(verifier,order,doc,'document.verify'),true);
  assert.equal(api.canAccessMedicalDocument(verifier,order,{...doc,authorizedSubjects:[]},'document.verify'),false);
  assert.equal(api.canPerformMedicalOperation(verifier,order,'order.update'),false);
  assert.equal(api.canAccessMedicalResult(verifier,order,result,'clinical.verify'),false);
  assert.equal(api.canAccessMedicalDocument(actor({kind:'sector'},['order.update']),order,doc,'document.verify'),false);
});
test('clinical authority binds verified institution and provenance, case, purpose, grant and exact revision',()=>{
  const verified={...result,state:'verified',verifiedRevision:1};
  assert.equal(api.canAccessMedicalResult(clinician('verification'),order,result,'clinical.verify'),true);
  assert.equal(api.canAccessMedicalResult(clinician('publication'),order,verified,'clinical.publish'),true);
  assert.equal(api.canAccessMedicalResult(clinician('treatment'),order,verified,'clinical.read'),true);
  for(const a of [manager,platform,partner,customer,agency]){
    for(const action of ['clinical.read','clinical.verify','clinical.publish'])
      assert.equal(api.canAccessMedicalResult(a,order,verified,action),false);
  }
  for(const change of [{institution:'unverified-clinic'},{orderId:'other'},{organization:'b'},{providerAuthorized:false},
    {purpose:'treatment'},{auditRef:''}])
    assert.equal(api.canAccessMedicalResult(actor({...clinician('publication').grant.scope,...change}),order,verified,'clinical.publish'),false);
  for(const change of [{state:'draft'},{current:false},{originatingInstitution:'unknown'},{provenanceVerified:false},
    {orderId:'other'},{organization:'b'},{revision:2},{revision:0}])
    assert.equal(api.canAccessMedicalResult(clinician('publication'),order,{...verified,...change},'clinical.publish'),false);
  assert.equal(api.canAccessMedicalResult(actor(clinician('publication').grant.scope,['clinical.verify']),order,verified,'clinical.publish'),false);
});
test('customer sees a released current result only on their own authorized case and revision',()=>{
  const published={...result,state:'published',verifiedRevision:1,publishedRevision:1,releasedToCustomer:'patient-one'};
  assert.equal(api.canAccessMedicalResult(customer,order,published,'customer.result.read'),true);
  for(const change of [{state:'verified'},{releasedToCustomer:'another'},{publishedRevision:null},{verifiedRevision:null},{current:false},{revision:2}])
    assert.equal(api.canAccessMedicalResult(customer,order,{...published,...change},'customer.result.read'),false);
  for(const change of [{organization:'b'},{customer:'another'}]) assert.equal(api.canAccessMedicalResult(customer,{...order,...change},published,'customer.result.read'),false);
  assert.equal(api.canAccessMedicalResult(partner,order,published,'customer.result.read'),false);
});
