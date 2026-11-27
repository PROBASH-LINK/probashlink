import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import ts from 'typescript';
import * as fixtureStore from '../../src/lib/medical/partner-session-store.mjs';

const require=createRequire(import.meta.url);
const compiled=new Map();
function load(path,deps,env) {
  if(!compiled.has(path)){
    const source=readFileSync(new URL('../../src/'+path+'.ts',import.meta.url),'utf8');
    compiled.set(path,ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText);
  }
  const exports={};
  vm.runInNewContext(compiled.get(path),{exports,require:id=>{if(id.startsWith('node:'))return require(id);assert.ok(Object.hasOwn(deps,id),id);return deps[id];},
    process:{env,getBuiltinModule:id=>process.getBuiltinModule(id)},Request,Response,Headers,URL,TextDecoder,Uint8Array},{filename:path+'.ts'});
  return exports;
}
function setup(t,integrated=false) {
  const dir=mkdtempSync(join(tmpdir(),'partner-auth-qa-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const env={NODE_ENV:'development',APP_ENV:'localqa',PL_MEDICAL_LOCAL_PREVIEW:'1',PROBASHLINK_LOCAL_READ_ONLY:'true'};
  const task=load('lib/medical/task',{},env);
  const foundation=load('lib/medical/foundation',{'server-only':{},'./task':task},env);
  const sessions=load('lib/medical/partner-session',{'server-only':{},'./foundation':foundation,
    './customer-order-directory':{customerPreviewDirectory:()=>dir},'./partner-session-store.mjs':fixtureStore},env);
  const policy=load('lib/security/policy',{},env);
  class AccessError extends Error {constructor(status,code){super(code);this.status=status;this.code=code;}}
  class PartnerRegistryError extends Error {constructor(code){super(code);this.code=code;}}
  const http=load('lib/security/http',{'./access':{AccessError},'./policy':policy},env);
  const orders=load('lib/medical/customer-order',{'./integrations':load('lib/medical/integrations',{},env)},env);
  const records=new Map(), calls=[];
  const store={
    fixture(actor){return {institutionName:'Synthetic institution '+actor.subject.slice(-8)};},
    profile(actor){return records.get(actor.subject)??null;},
    submit(actor){calls.push(['submit',actor]);const profile={id:'APP-'+randomUUID(),state:'submitted',tasks:[]};records.set(actor.subject,profile);return profile;},
    list(actor){calls.push(['list',actor]);return [...records.values()];},
    review(actor,id){calls.push(['review',actor]);const row=[...records.values()].find(r=>r.id===id);if(!row)throw new PartnerRegistryError('not_found');return row;},
    setAvailability(actor,id){calls.push(['availability',actor]);if(records.get(actor.subject)?.id!==id)throw new PartnerRegistryError('not_found');return records.get(actor.subject);},
  };
  let registryModule={PartnerRegistryError},registryStore={partnerStore:()=>store};
  if(integrated){
    const directory={'./customer-order-directory':{customerPreviewDirectory:()=>dir}};
    const geography=load('lib/medical/partner-geography',{'../bangladesh-districts':load('lib/bangladesh-districts',{},env),
      './partner-upazilas':load('lib/medical/partner-upazilas',{},env)},env);
    registryModule=load('lib/medical/partner-registry',{'./partner-geography':geography},env);
    const live=load('lib/medical/partner-registry-store',{'server-only':{},...directory,
      './customer-order':orders,'./task':task,'./partner-registry':registryModule},env);
    // 12:00 in Bangladesh, within the fixture's configured operating hours.
    registryStore={partnerStore:()=>live.partnerRegistryStore(join(dir,'registry.sqlite'),()=>Date.UTC(2026,10,25,6))};
  }
  const route=load('app/api/medical/partner/route',{'@/lib/medical/finance-session':{FinanceSessionError:class extends Error{}},
    '@/lib/security/access':{AccessError},'@/lib/security/http':http,'@/lib/security/policy':policy,
    '@/lib/medical/customer-order':orders,'@/lib/medical/task':task,'@/lib/medical/partner-registry':registryModule,
    '@/lib/medical/partner-registry-store':registryStore,'@/lib/medical/partner-session':sessions},env);
  function call(method,{body,view,cookie,host='localhost:3000',urlHost=host,origin='http://localhost:3000',site='same-origin',query='',headers={}}={}) {
    const h=new Headers({host,'sec-fetch-site':site,...headers});if(origin!==null)h.set('origin',origin);if(cookie)h.set('cookie',cookie);
    if(body!==undefined&&!h.has('content-type'))h.set('content-type','application/json');
    return route[method](new Request('http://'+urlHost+'/api/medical/partner'+(view?'?view='+view:query),
      {method,headers:h,body:typeof body==='string'?body:JSON.stringify(body)}));
  }
  const newSession=async body=>{
    const r=await call('POST',{body});assert.equal(r.status,200);const value=r.headers.get('set-cookie');assert.ok(value);
    assert.match(value,/Path=\/api\/medical\/partner/);assert.match(value,/HttpOnly/);assert.match(value,/SameSite=Strict/);assert.doesNotMatch(value,/Domain=/);
    return value.split(';')[0];
  };
  return {dir,env,call,newSession,calls,registryModule};
}

test('gates process mode, physical loopback, request origin, JSON and exact action keys before touching fixture state',async t=>{
  const {call,env,dir}=setup(t);
  for(const changes of [{origin:null},{origin:'http://localhost:3010'},{site:'same-site'},{site:'cross-site'},
    {urlHost:'other.invalid'},{origin:null,headers:{'x-forwarded-origin':'http://localhost:3000'}}])
    assert.equal((await call('POST',{body:{action:'start'},...changes})).status,403);
  assert.equal((await call('POST',{body:{action:'start',role:'master'}})).status,400);
  assert.equal((await call('POST',{query:'?role=manager',body:{action:'start'}})).status,400);
  assert.equal((await call('POST',{body:{action:'start'},headers:{'content-type':'text/plain'}})).status,415);
  assert.equal((await call('POST',{body:'x'.repeat(8193)})).status,413);
  assert.equal((await call('GET',{query:'?view=session&role=master'})).status,400);
  env.PL_MEDICAL_LOCAL_PREVIEW='0';assert.equal((await call('GET',{view:'session'})).status,404);env.PL_MEDICAL_LOCAL_PREVIEW='1';
  env.APP_ENV='isolated';assert.equal((await call('POST',{host:'localhost:3021',origin:'http://localhost:3021',body:{action:'start'}})).status,403);
  env.NODE_ENV='production';assert.equal((await call('GET',{view:'session'})).status,404);
  assert.deepEqual(readdirSync(dir),[]);
});

test('role is derived from independent issued local sessions; a partner cannot self-approve or redeem manager authority',async t=>{
  const {dir,call,newSession,calls}=setup(t);
  const a=await newSession({action:'start'}),b=await newSession({action:'start'});
  const decompose=s=>s.slice(s.indexOf('=')+1);
  assert.notEqual(a,b);
  for(const cookie of ['pl_medical_demo='+decompose(a),a+'; '+b]){
    assert.equal((await call('GET',{view:'profile',cookie})).status,401);
  }
  assert.equal((await call('GET',{view:'profile',cookie:a,host:'127.0.0.1:3000',origin:'http://127.0.0.1:3000'})).status,401);
  const started=await (await call('GET',{view:'session',cookie:a})).json();assert.equal(started.session.role,'partner');
  assert.deepEqual(Object.keys(started.session).sort(),['active','expiresAt','role']);
  const req={action:'submit',idempotencyKey:'qa-application',input:{}};
  const own=(await (await call('POST',{cookie:a,body:req})).json()).profile;
  assert.equal((await (await call('GET',{view:'profile',cookie:b})).json()).profile,null);
  const review={action:'review',id:own.id,review:{action:'approve',reason:'operations_approved'},idempotencyKey:'qa-review'};
  assert.equal((await call('POST',{cookie:a,body:review})).status,403);
  assert.equal((await call('GET',{view:'registry',cookie:a})).status,403);
  assert.equal((await call('POST',{cookie:b,body:{action:'availability',id:own.id,availability:{},idempotencyKey:'qa-availability'}})).status,404);
  assert.equal((await call('POST',{body:{action:'manager',code:'inapplicable'}})).status,403);
  const code=fixtureStore.issueLocalManagerInvite(dir);
  assert.equal((await call('POST',{cookie:a,body:{action:'manager',code}})).status,403);
  const reviewer=await newSession({action:'manager',code});
  assert.equal((await call('POST',{body:{action:'manager',code}})).status,403);
  assert.equal((await call('GET',{cookie:reviewer,view:'profile'})).status,403);
  assert.equal((await call('POST',{cookie:reviewer,body:{action:'start'}})).status,403);
  assert.equal((await call('POST',{cookie:reviewer,body:review})).status,200);
  assert.equal((await call('GET',{cookie:reviewer,view:'registry'})).status,200);
  const actor=calls.find(([op])=>op==='review')[1];
  assert.equal(actor.role,'manager');assert.equal(actor.sector,'medical');assert.ok(actor.permissions.includes('approve'));
  const self=calls.find(([op])=>op==='submit')[1];assert.equal(self.role,'partner');assert.ok(!self.permissions.includes('approve'));
  for(const action of ['clinical.publish','finance.execute','assign_unrelated_order']){
    assert.equal((await call('POST',{cookie:a,body:{action}})).status,400);
  }
  const ended=await call('POST',{cookie:reviewer,body:{action:'end'}});assert.match(ended.headers.get('set-cookie'),/Max-Age=0/);
  assert.equal((await call('GET',{cookie:reviewer,view:'registry'})).status,401);
  assert.equal((await call('GET',{cookie:a,view:'profile'})).status,200);
});

test('one-use local manager invitation expiry, independent change rates, session expiry and revocation',t=>{
  const {dir}=setup(t),host='localhost:3000',now=Date.now();
  const code=fixtureStore.issueLocalManagerInvite(dir);
  assert.throws(()=>fixtureStore.createPartnerFixture(dir,host,null,'manager',code,now+6*60_000),e=>e.code==='reviewer_code_invalid');
  const fresh=fixtureStore.createPartnerFixture(dir,host,null,'partner',undefined,now),token=fresh.token;
  assert.equal(fixtureStore.readPartnerFixture(dir,host,token,'partner',false,now).role,'partner');
  assert.equal(fixtureStore.readPartnerFixture(dir,host,token,'partner',false,now+3600_000),null);
  assert.throws(()=>fixtureStore.readPartnerFixture(dir,host,token,'manager',true,now),e=>e.status===403);
  for(let i=0;i<60;i++)fixtureStore.readPartnerFixture(dir,host,token,'partner',true,now);
  assert.throws(()=>fixtureStore.readPartnerFixture(dir,host,token,'partner',true,now),e=>e.status===429);
  assert.ok(fixtureStore.readPartnerFixture(dir,host,token,'partner',true,now+60_001));
  fixtureStore.revokePartnerFixture(dir,host,token);assert.equal(fixtureStore.readPartnerFixture(dir,host,token,'partner',false,now),null);
  for(let n=0;n<12;n++)assert.throws(()=>fixtureStore.createPartnerFixture(dir,host,null,'manager','wrong',now+12*60_000),e=>e.status===403);
  assert.throws(()=>fixtureStore.createPartnerFixture(dir,host,null,'manager','wrong',now+12*60_000),e=>e.status===429);
});

test('actual registry authorizes and audits a separate reviewer before a partner ever receives its scoped collection task',async t=>{
  const {call,newSession,dir,registryModule}=setup(t,true);
  const owner=await newSession({action:'start'}),other=await newSession({action:'start'});
  const manager=await newSession({action:'manager',code:fixtureStore.issueLocalManagerInvite(dir)});
  const {fixture}=await (await call('GET',{cookie:owner,view:'profile'})).json();
  const input={...fixture,division:'Dhaka',district:'Dhaka',...registryModule.partnerFixtureArea('Dhaka'),
    coverageDistricts:['Dhaka'],documents:{license:true,photo:true},termsVersion:registryModule.partnerTermsVersion,
    consent:true,requestedCapabilities:['document_collection']};
  const send=(cookie,body)=>call('POST',{cookie,body:{idempotencyKey:randomUUID(),...body}});
  const submitted=await send(owner,{action:'submit',input});assert.equal(submitted.status,200);
  const {id,state}= (await submitted.json()).profile;assert.equal(state,'submitted');
  const review=(action,extra={})=>({action:'review',id,review:{action,reason:registryModule.partnerReviewReasons[action],...extra}});
  assert.equal((await send(owner,review('approve'))).status,403);
  assert.equal((await send(manager,review('approve'))).status,409);
  for(const [action,extra] of [
    ['begin_review'],['verify_identity'],['verify_license',{expiresOn:'2026-12-09'}],
    ['verify_capabilities',{capabilities:['document_collection'],evidenceKinds:['document_collection']}],['verify'],['approve'],
  ]) assert.equal((await send(manager,review(action,extra))).status,200,action);
  const available=await send(owner,{action:'availability',id,availability:{available:true,capacity:2,opens:'08:00',closes:'18:00'}});
  assert.equal(available.status,200);
  const seeded=await send(manager,review('seed_demo_task',{feeMinor:45_000}));assert.equal(seeded.status,200);
  const task=(await seeded.json()).profile.tasks[0];
  assert.equal((await send(other,{action:'confirm',id,taskId:task.id})).status,404);
  assert.equal((await send(owner,{action:'confirm',id,taskId:task.id})).status,200);
  for(const cookie of [owner,other]) {
    const response=await send(cookie,{action:'upload',id,taskId:task.id,kind:'passport_scan'});
    assert.equal(response.status,410);
    assert.deepEqual(await response.json(),{error:'document_verification_required'});
  }
  const own=await (await call('GET',{cookie:owner,view:'profile'})).json();
  assert.equal(own.tasks[0].status,'pending_documents');
  assert.equal(own.tasks[0].payableRef,null);
  const unrelated=await (await call('GET',{cookie:other,view:'profile'})).json();assert.equal(unrelated.profile,null);assert.deepEqual(unrelated.tasks,[]);
});
