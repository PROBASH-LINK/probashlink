import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {dirname,join,normalize} from 'node:path';
import {tmpdir} from 'node:os';
import vm from 'node:vm';
import ts from 'typescript';
import * as financeStorage from '../../src/lib/medical/finance-session-store.mjs';
import * as partnerStorage from '../../src/lib/medical/partner-session-store.mjs';

const require=createRequire(import.meta.url);
const compiled=new Map();
class AccessError extends Error {constructor(status,code){super(code);this.status=status;this.code=code;}}
function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'pl-finance-http-'));
  t.after(()=>rmSync(dir,{force:true,recursive:true}));
  const env={NODE_ENV:'development',APP_ENV:'localqa',PL_MEDICAL_LOCAL_PREVIEW:'1',PROBASHLINK_LOCAL_READ_ONLY:'true'};
  const globals={process:{env,getBuiltinModule:id=>process.getBuiltinModule(id),getuid:()=>process.getuid()},Buffer,URL,Request,Response,Headers,TextDecoder,Uint8Array};
  const modules=new Map([
    ['lib/medical/customer-order-directory',{customerPreviewDirectory:()=>dir}],
    ['lib/medical/finance-session-store.mjs',financeStorage],['lib/medical/partner-session-store.mjs',partnerStorage],
    ['lib/security/access',{AccessError}],['server-only',{}],
  ]);
  function load(path){
    if(modules.has(path))return modules.get(path);
    if(!compiled.has(path))compiled.set(path,ts.transpileModule(readFileSync(new URL('../../src/'+path+'.ts',import.meta.url),'utf8'),
      {compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText);
    const exports={};modules.set(path,exports);
    vm.runInNewContext(compiled.get(path),{...globals,exports,require:id=>{
      if(id.startsWith('node:'))return require(id);
      const resolved=id.startsWith('@/')?id.slice(2):id.startsWith('.')?normalize(join(dirname(path),id)):id;
      return load(resolved);
    }},{filename:path});
    return exports;
  }
  const host='localhost:3000',origin='http://'+host;
  function call(path,{body,cookie,view,query='',headers={},urlHost=host}={}){
    const method=body===undefined?'GET':'POST',h=new Headers({host,origin,'sec-fetch-site':'same-origin',...headers});
    if(cookie)h.set('cookie',cookie);
    if(method==='POST' && !h.has('content-type'))h.set('content-type','application/json');
    const req=new Request('http://'+urlHost+'/api/medical/'+path+(view?'?view='+view:query),
      {method,headers:h,body:body===undefined?undefined:body instanceof Uint8Array?body:JSON.stringify(body)});
    return load('app/api/medical/'+path+'/route')[method](req);
  }
  function cookie(response){const header=response.headers.get('set-cookie');assert.ok(header);return header.split(';')[0];}
  async function identity(role){
    if(role==='customer'||role==='partner'){
      const started=await call(role,{body:{action:'start'}});
      assert.equal(started.status,200);
      const parent=cookie(started);
      const child=await call(role,{cookie:parent,body:{action:'finance_access'}});
      assert.equal(child.status,200);assert.deepEqual(await child.json(),{ready:true});
      assert.match(child.headers.get('set-cookie'),/Path=\/api\/medical\/finance; HttpOnly; SameSite=Strict/);
      return {role,parent,child:cookie(child)};
    }
    const code=financeStorage.issueFinanceCode(dir,role),login=await call('finance',{body:{action:'operator',code}});
    assert.equal(login.status,200);assert.deepEqual(await login.json(),{role});
    return {role,child:cookie(login)};
  }
  async function order(customer){
    const spec=load('lib/medical/customer-order');
    const input={...spec.customerDemoContact,...spec.customerDemoLocation,service:'center_visit',paymentChoice:'pay_later',
      priceVersion:spec.getCustomerOffer().version,termsAccepted:true};
    const response=await call('customer',{cookie:customer.parent,body:{action:'create',input,idempotencyKey:randomUUID()}});
    assert.equal(response.status,200);return (await response.json()).order;
  }
  return {call,dir,env,identity,order};
}

test('finance parent exchange is role/path/host bound and child access expires with actual customer or partner logout',async t=>{
  const {call,env,identity,dir}=fixture(t);
  const customer=await identity('customer'),partner=await identity('partner'),master=await identity('master');
  for(const c of [customer.parent,partner.child,master.child,'pl_medical_finance_customer='+customer.parent.split('=')[1]])
    assert.equal((await call('finance',{view:'customer',cookie:c})).status,401);
  const get=await call('finance',{view:'customer',cookie:customer.child});assert.equal(get.status,200);
  assert.match(get.headers.get('cache-control'),/private, no-store/);assert.equal((await get.json()).role,'customer');
  assert.equal((await call('finance',{view:'customer',cookie:customer.child+'; '+customer.child})).status,401);
  assert.equal((await call('finance',{view:'partner',cookie:partner.child,headers:{host:'127.0.0.1:3000',origin:'http://127.0.0.1:3000'},urlHost:'127.0.0.1:3000'})).status,401);
  const falseView=await call('finance',{cookie:master.child,view:'manager'});assert.equal(falseView.status,403);
  const manager=await call('partner',{body:{action:'manager',code:partnerStorage.issueLocalManagerInvite(dir)}});
  assert.equal((await call('partner',{cookie:manager.headers.get('set-cookie').split(';')[0],body:{action:'finance_access'}})).status,403);
  for(const principal of [partner,customer]){
    assert.equal((await call(principal.role,{cookie:principal.parent,body:{action:'end'}})).status,200);
    assert.equal((await call('finance',{view:principal.role,cookie:principal.child})).status,401);
  }
  const cmd={action:'open_payment',orderId:'MED-'+randomUUID(),idempotencyKey:randomUUID()};
  for(const headers of [{origin:'http://other.invalid'},{'sec-fetch-site':'same-site'}])
    assert.equal((await call('finance',{body:cmd,headers})).status,403);
  env.NODE_ENV='production';assert.equal((await call('finance',{view:'master',cookie:master.child})).status,404);
});

test('payment initiation signs only a source-bound intent; exact raw-byte callback, replay and receipt isolation',async t=>{
  const {call,identity,order,dir}=fixture(t),one=await identity('customer'),two=await identity('customer');
  const original=await order(one),orderId=original.id;
  const command=(c,body)=>call('finance',{cookie:c.child,body});
  const open={action:'open_payment',orderId,idempotencyKey:randomUUID()};
  assert.equal((await command(two,open)).status,404);
  const opened=await command(one,open);assert.equal(opened.status,200);
  const {intent}=await opened.json();assert.ok(!Object.hasOwn(intent,'organization'));
  const simulate={action:'simulate_payment',intentId:intent.id};
  assert.equal((await command(one,{...simulate,amountMinor:1})).status,400);
  assert.equal((await command(two,simulate)).status,404);
  const fixtureIntent={...intent,organization:financeStorage.financeOrganization};
  const envelope=financeStorage.signFixtureIntent(dir,fixtureIntent);
  const signed=(e,body=e.raw)=>call('finance',{body,headers:{'x-pl-sandbox-timestamp':e.timestamp,'x-pl-sandbox-signature':e.signature}});
  assert.equal((await signed(envelope,Buffer.concat([envelope.raw,Buffer.from(' ')]))).status,401);
  const stale=financeStorage.signFixtureIntent(dir,fixtureIntent,Date.now()-301_000);
  assert.equal((await signed(stale)).status,401);
  assert.equal((await signed({...envelope,signature:'v1='+'0'.repeat(64)})).status,401);
  const wrongAmount=financeStorage.signFixtureIntent(dir,{...fixtureIntent,amountMinor:intent.amountMinor+1});
  assert.equal((await signed(wrongAmount)).status,409);
  const incorrectOrder=financeStorage.signFixtureIntent(dir,{...fixtureIntent,orderId:'MED-'+randomUUID()});
  assert.equal((await signed(incorrectOrder)).status,409);
  const pending=await (await call('finance',{view:'customer',cookie:one.child})).json();
  assert.equal(pending.orders[0].receipt,null);
  const captured=await signed(envelope);assert.equal(captured.status,200);
  const {receipt}=await captured.json();assert.equal(receipt.orderId,orderId);assert.equal(receipt.amountMinor,intent.amountMinor);
  assert.match(receipt.receiptRef,/^DEMO-MR-/);assert.deepEqual((await (await signed(envelope)).json()).receipt,receipt);
  assert.deepEqual((await (await command(one,simulate)).json()).receipt,receipt);
  const paid=await (await call('finance',{view:'customer',cookie:one.child})).json();
  assert.equal(paid.orders[0].receivedMinor,intent.amountMinor);assert.equal(paid.orders[0].outstandingMinor,0);
  assert.deepEqual((await (await call('finance',{view:'customer',cookie:two.child})).json()).orders,[]);
});

test('independent operator grants, single-use redemption, sign-out vs revocation and maker/checker/poster separation',async t=>{
  const {call,dir,identity,order}=fixture(t);
  const customer=await identity('customer'),maker=await identity('maker'),checker=await identity('checker'),poster=await identity('poster'),manager=await identity('manager');
  const {id:orderId}=await order(customer);
  const change=(identity,body)=>call('finance',{cookie:identity.child,body});
  const code=financeStorage.issueFinanceCode(dir,'master');
  assert.equal((await change(maker,{action:'operator',code})).status,409);
  assert.equal((await call('finance',{body:{action:'operator',code}})).status,200);
  assert.equal((await call('finance',{body:{action:'operator',code}})).status,403);
  assert.equal((await call('finance',{body:{action:'operator',role:'master',code:randomUUID()}})).status,400);
  const input={orderId,kind:'medical_expense',amountMinor:10500,reference:'DEMO-EXPENSE01',reason:'fixture_reviewed'};
  const propose={action:'propose',input,idempotencyKey:randomUUID()};
  assert.equal((await change(manager,propose)).status,403);
  const proposal=await change(maker,propose);assert.equal(proposal.status,200);
  const operation=(await proposal.json()).request,approve={action:'decide',requestId:operation.id,decision:'approve',idempotencyKey:randomUUID()};
  assert.equal((await change(maker,approve)).status,403);
  assert.equal((await change(poster,{...approve,decision:'post'})).status,409);
  const makerSubject=financeStorage.resolveFinanceSession(dir,'localhost:3000',maker.child.split('=')[1],'maker',false).subject;
  assert.equal((await change(maker,{action:'end'})).status,200);
  assert.equal(financeStorage.signerAuthorized(dir,makerSubject,'maker',financeStorage.financeOrganization),true);
  assert.equal((await change(checker,approve)).status,200);
  assert.equal(financeStorage.revokeFinanceGrant(dir,makerSubject),true);
  const denied=await change(poster,{...approve,decision:'post',idempotencyKey:randomUUID()});
  assert.equal(denied.status,409);assert.deepEqual(await denied.json(),{error:'signer_unavailable'});
  const view=await (await call('finance',{view:'manager',cookie:manager.child})).json();
  assert.equal(view.requests[0].state,'approved');assert.equal(view.orders[0].medicalExpenseMinor,0);
});

test('local grant expires, limits failed enrollment and denies wrong sector role binding',()=>{
  const dir=mkdtempSync(join(tmpdir(),'pl-finance-rates-'));
  try{
    const now=Date.now(),host='localhost:3000';
    const expired=financeStorage.issueFinanceCode(dir,'checker',now-6*60_000);
    assert.throws(()=>financeStorage.redeemFinanceCode(dir,host,null,expired,now),e=>e.status===403);
    const future=now+60_001;
    for(let n=0;n<16;n++)assert.throws(()=>financeStorage.redeemFinanceCode(dir,host,null,'bad',future),e=>e.status===403);
    assert.throws(()=>financeStorage.redeemFinanceCode(dir,host,null,'bad',future),e=>e.status===429);
    const clock=future+60_001;
    const code=financeStorage.issueFinanceCode(dir,'poster',clock);
    const {token}=financeStorage.redeemFinanceCode(dir,host,null,code,clock);
    const actor=financeStorage.resolveFinanceSession(dir,host,token,'poster',false,clock);
    assert.equal(financeStorage.signerAuthorized(dir,actor.subject,'maker',actor.organization,clock),false);
    assert.equal(financeStorage.signerAuthorized(dir,actor.subject,'poster','other-synthetic-organization',clock),false);
    assert.throws(()=>financeStorage.resolveFinanceSession(dir,host,token,'poster',false,clock+3600_000),e=>e.status===401);
  }finally{rmSync(dir,{recursive:true,force:true});}
});
