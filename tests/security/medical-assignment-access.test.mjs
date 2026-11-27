import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import * as sessionStorage from '../../src/lib/medical/partner-session-store.mjs';

const compiled=new Map();
function load(path,deps,env) {
  if(!compiled.has(path)) compiled.set(path,ts.transpileModule(readFileSync(new URL('../../src/'+path+'.ts',import.meta.url),'utf8'),
    {compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText);
  const exports={};
  vm.runInNewContext(compiled.get(path),{exports,require:id=>{assert.ok(Object.hasOwn(deps,id),id);return deps[id];},process:{env},
    URL,Request,Response,Headers,TextDecoder,Uint8Array},{filename:path+'.ts'});
  return exports;
}
function setup(t) {
  const dir=mkdtempSync(join(tmpdir(),'pl-assignment-access-'));t.after(()=>rmSync(dir,{force:true,recursive:true}));
  const env={NODE_ENV:'development',APP_ENV:'localqa',PL_MEDICAL_LOCAL_PREVIEW:'1',PROBASHLINK_LOCAL_READ_ONLY:'true'};
  const policy=load('lib/security/policy',{},env),task=load('lib/medical/task',{},env);
  const foundation=load('lib/medical/foundation',{'server-only':{},'./task':task},env);
  const session=load('lib/medical/partner-session',{'server-only':{},'./partner-session-store.mjs':sessionStorage,
    './customer-order-directory':{customerPreviewDirectory:()=>dir},'./foundation':foundation},env);
  const orders=load('lib/medical/customer-order',{'./integrations':load('lib/medical/integrations',{},env)},env);
  const types=load('lib/medical/assignment-types',{},env);
  class AccessError extends Error {constructor(status,code){super(code);this.status=status;this.code=code;}}
  const http=load('lib/security/http',{'./access':{AccessError},'./policy':policy},env);
  const orderId='MED-'+randomUUID(),offerId='OFFER-'+randomUUID(),partnerId='PARTNER-'+randomUUID();
  const cases=new Map(),calls=[];
  const base={state:'awaiting_confirmation',orderId,offerId,district:'Dhaka',service:'document_collection',
    offeredAt:'2026-11-01T04:00:00.000Z',confirmBy:'2026-11-01T05:00:00.000Z',confirmedAt:null,taskDueAt:null,
    contact:{name:'demo',mobile:'01000000000',extra:'private'},documents:[],payableRef:null,internalScore:5,clinicalValue:'excluded'};
  const store={
    managerView(actor){calls.push(['managerView',actor]);return [{orderId,state:'awaiting_confirmation'}];},
    partnerView(actor){calls.push(['partnerView',actor]);const row=cases.get(actor.subject);return row?[row]:[];},
    runWorker(actor){calls.push(['run',actor]);return this.managerView(actor);},manualOffer(actor){calls.push(['manual',actor]);},retryException(actor){calls.push(['retry',actor]);},
    respond(actor,id,decision){const row=cases.get(actor.subject);if(row?.offerId!==id)throw new types.AssignmentError('not_found');
      row.state=decision==='confirm'?'confirmed':'declined';row.confirmedAt=decision==='confirm'?'2026-11-01T04:20:00.000Z':null;calls.push(['respond',actor]);return this.partnerView(actor);},
    collect(actor,id){const row=cases.get(actor.subject);if(row?.offerId!==id)throw new types.AssignmentError('not_found');calls.push(['collect',actor]);return this.partnerView(actor);},
  };
  const access=load('lib/medical/assignment-access',{'server-only':{},'../security/policy':policy,'./task':task,
    './partner-session':session,'./assignment-store':{assignmentStore:()=>store},'./assignment-types':types,'./customer-order':orders},env);
  const route=load('app/api/medical/assignment/route',{'@/lib/security/access':{AccessError},'@/lib/security/http':http,
    '@/lib/medical/assignment-types':types,'@/lib/medical/assignment-access':access,'@/lib/medical/partner-session':session},env);
  const parentRoute=load('app/api/medical/partner/route',{'@/lib/medical/finance-session':{FinanceSessionError:class extends Error{}},'@/lib/security/access':{AccessError},'@/lib/security/http':http,
    '@/lib/security/policy':policy,'@/lib/medical/customer-order':orders,'@/lib/medical/task':task,
    '@/lib/medical/partner-registry':{PartnerRegistryError:class extends Error{}},'@/lib/medical/partner-registry-store':{},'@/lib/medical/partner-session':session},env);
  function call(which='assignment',method='GET',{body,cookie,view,wire='localhost:3000',urlHost=wire,origin='http://localhost:3000',site='same-origin',query='',headers={}}={}) {
    const h=new Headers({host:wire,'sec-fetch-site':site,...headers});
    if(origin!==null)h.set('origin',origin);if(cookie)h.set('cookie',cookie);if(body!==undefined&&!h.has('content-type'))h.set('content-type','application/json');
    return (which==='assignment'?route:parentRoute)[method](new Request('http://'+urlHost+'/api/medical/'+which+(view?'?view='+view:query),
      {method,headers:h,body:typeof body==='string'?body:JSON.stringify(body)}));
  }
  async function login(role) {
    const body=role==='manager'?{action:'manager',code:sessionStorage.issueLocalManagerInvite(dir)}:{action:'start'};
    const start=await call('partner','POST',{body});assert.equal(start.status,200);
    const parent=start.headers.get('set-cookie').split(';')[0];
    const exchange=await call('partner','POST',{body:{action:'assignment_access'},cookie:parent});assert.equal(exchange.status,200);
    assert.deepEqual(await exchange.json(),{ready:true});
    const cookie=exchange.headers.get('set-cookie');assert.match(cookie,/Path=\/api\/medical\/assignment; HttpOnly; SameSite=Strict/);
    return {parent,assignment:cookie.split(';')[0]};
  }
  return {dir,env,call,login,session,cases,calls,base,orderId,offerId,partnerId};
}

test('exchange and reads require the genuine parent and an exact local same-origin request',async t=>{
  const {dir,call,env}=setup(t);
  assert.equal((await call('assignment','GET',{view:'manager'})).status,401);
  assert.equal((await call('partner','POST',{body:{action:'assignment_access',role:'manager'}})).status,400);
  assert.deepEqual(readdirSync(dir),[]);
  const body={action:'run',idempotencyKey:'write.request'};
  for(const req of [{origin:'http://localhost:3001'},{site:'same-site'},{site:'cross-site'},{origin:null,headers:{'x-forwarded-host':'localhost:3000'}},{urlHost:'different.invalid'}])
    assert.equal((await call('assignment','POST',{body,...req})).status,403);
  assert.equal((await call('assignment','POST',{body,query:'?view=manager'})).status,400);
  assert.equal((await call('assignment','POST',{body:'x'.repeat(4097)})).status,413);
  assert.equal((await call('assignment','GET',{query:'?view=partner&subject=someone'})).status,400);
  env.APP_ENV='isolated';
  assert.equal((await call('assignment','POST',{body,wire:'localhost:3021',origin:'http://localhost:3021'})).status,403);
  env.NODE_ENV='production';
  assert.equal((await call('assignment','GET',{view:'manager'})).status,404);
});

test('tickets are host, actor, purpose and lifetime bound and reread the parent on each operation',async t=>{
  const {call,login,dir}=setup(t);const partner=await login('partner'),manager=await login('manager');
  const opaque=c=>c.slice(c.indexOf('=')+1);
  assert.notEqual(opaque(partner.parent),opaque(partner.assignment));
  const repeat=await call('partner','POST',{body:{action:'assignment_access'},cookie:partner.parent});assert.equal(repeat.headers.get('set-cookie').split(';')[0],partner.assignment);
  assert.equal((await call('assignment','GET',{view:'partner',cookie:partner.parent})).status,401);
  assert.equal((await call('assignment','GET',{view:'partner',cookie:'pl_medical_assignment_fixture='+opaque(partner.parent)})).status,401);
  const reversed=await call('partner','GET',{view:'session',cookie:'pl_medical_partner_fixture='+opaque(manager.assignment)});
  assert.equal((await reversed.json()).session.active,false);
  assert.equal((await call('assignment','GET',{view:'manager',cookie:partner.assignment})).status,403);
  assert.equal((await call('assignment','GET',{view:'partner',cookie:manager.assignment})).status,403);
  assert.equal((await call('assignment','GET',{view:'partner',cookie:partner.assignment+'; '+manager.assignment})).status,401);
  assert.equal((await call('assignment','GET',{view:'partner',cookie:partner.assignment,wire:'127.0.0.1:3000',origin:'http://127.0.0.1:3000'})).status,401);
  assert.throws(()=>sessionStorage.assignmentFixtureActor(dir,'localhost:3000',opaque(partner.assignment),'partner',false,Date.now()+3600_001),e=>e.status===401);
  assert.equal((await call('partner','POST',{body:{action:'end'},cookie:manager.parent})).status,200);
  assert.equal((await call('assignment','GET',{view:'manager',cookie:manager.assignment})).status,401);
  assert.equal((await call('assignment','GET',{view:'partner',cookie:partner.assignment})).status,200);
});

test('a partner sees only their authorized projection and necessary contact only while confirmed; managers cannot respond as partners',async t=>{
  const {call,login,cases,calls,base,offerId,orderId,partnerId}=setup(t);
  const a=await login('partner'),b=await login('partner'),manager=await login('manager');
  const get=async c=>(await (await call('assignment','GET',{cookie:c.assignment,view:'partner'})).json()).assignments;
  assert.deepEqual(await get(a),[]);
  const scopedActor=calls.at(-1)[1];assert.deepEqual([...scopedActor.permissions],['availability']);
  const subject=scopedActor.subject;cases.set(subject,{...base});
  const initial=(await get(a))[0];assert.equal(initial.contact,null);
  assert.ok(!Object.hasOwn(initial,'clinicalValue'));assert.ok(!Object.hasOwn(initial,'internalScore'));
  assert.deepEqual(await get(b),[]);
  const write=(c,body)=>call('assignment','POST',{cookie:c.assignment,body:{idempotencyKey:'synthetic-key-01',...body}});
  const confirm={action:'respond',offerId,decision:'confirm',reason:'partner_confirmed'};
  assert.equal((await write(b,confirm)).status,404);assert.equal((await write(manager,confirm)).status,403);
  assert.equal((await write(a,{...confirm,forceClock:0})).status,400);
  assert.equal((await write(a,{...confirm,reason:'unavailable'})).status,400);
  assert.equal((await write(a,{action:'manual',partnerId,orderId,reason:'reviewed_eligible_partner'})).status,403);
  let changed=await write(a,confirm);assert.equal(changed.status,200);
  assert.deepEqual((await changed.json()).assignments[0].contact,{name:'demo',mobile:'01000000000'});
  assert.equal((await write(a,{action:'collect',offerId,kind:'passport_scan'})).status,400);
  assert.equal(calls.filter(([op])=>op==='collect').length,0);
  assert.equal((await write(a,{action:'collect',offerId,kind:'clinical_report'})).status,400);
  assert.equal((await write(a,{action:'collect',offerId,kind:'passport_scan',verified:true})).status,400);
  for(const state of ['declined','confirmation_expired','cancelled','assignment_closed']){
    cases.set(subject,{...base,state,confirmedAt:'2026-11-01T04:15:00Z'});assert.equal((await get(a))[0].contact,null);
  }
  cases.delete(subject);assert.deepEqual(await get(a),[]);
  changed=await write(manager,{action:'manual',orderId,partnerId,reason:'reviewed_eligible_partner'});assert.equal(changed.status,200);
  assert.equal((await write(manager,{action:'manual',orderId,partnerId,reason:'override_license'})).status,400);
  assert.equal((await write(manager,{action:'run',now:'2099-01-01'})).status,400);
  assert.equal((await write(manager,{action:'run'})).status,200);
  assert.equal((await write(manager,{action:'retry',orderId,reason:'verified_conditions_changed'})).status,200);
  for(const [op,actor] of calls.filter(([op])=>['run','manual','retry'].includes(op))){
    assert.equal(actor.role,'manager',op);assert.equal(actor.sector,'medical');assert.ok(actor.permissions.includes('approve'));
  }
});

test('assignment mutations and registry mutations share one per-person rate limit',async t=>{
  const {call,login}=setup(t);const manager=await login('manager');
  const run=()=>call('assignment','POST',{cookie:manager.assignment,body:{action:'run',idempotencyKey:'local-run-01'}});
  for(let i=0;i<59;i++)assert.equal((await run()).status,200); // The exchange already consumed one.
  const response=await run();assert.equal(response.status,429);assert.equal(response.headers.get('retry-after'),'60');
});
