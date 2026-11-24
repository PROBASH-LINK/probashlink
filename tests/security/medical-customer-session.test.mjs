import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';

const require=createRequire(import.meta.url);
const compiled=new Map();
function load(path,deps,globals) {
  if(!compiled.has(path)){
    const source=readFileSync(new URL('../../src/'+path+'.ts',import.meta.url),'utf8');
    compiled.set(path,ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText);
  }
  const exports={};
  vm.runInNewContext(compiled.get(path),{exports,require:id=>{
    if(id.startsWith('node:'))return require(id);
    if(!Object.hasOwn(deps,id))throw Error('Unexpected dependency '+id);
    return deps[id];
  },...globals},{filename:path+'.ts'});
  return exports;
}
function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'medical-browser-fixture-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const env={NODE_ENV:'development',APP_ENV:'localqa',PROBASHLINK_LOCAL_READ_ONLY:'true',PL_MEDICAL_LOCAL_PREVIEW:'1'};
  let clock=Date.now();
  class Clock extends Date {static now(){return clock;}}
  const globals={process:{env,getBuiltinModule:id=>process.getBuiltinModule(id),getuid:()=>process.getuid()},
    Request,Response,Headers,URL,URLSearchParams,TextDecoder,Uint8Array,Date:Clock};
  const types=load('lib/medical/customer-order',{'./integrations':load('lib/medical/integrations',{},globals)},globals);
  const foundation=load('lib/medical/foundation',{'server-only':{},'./task':load('lib/medical/task',{},globals)},globals);
  const shared={'server-only':{},'./customer-order-directory':{customerPreviewDirectory:()=>dir}};
  const session=load('lib/medical/customer-session',{...shared,'./foundation':foundation},globals);
  const pricing=load('lib/medical/customer-pricing',{...shared,'./customer-order':types},globals);
  const store=load('lib/medical/customer-order-store',{...shared,'./customer-pricing':pricing,'./customer-order':types,'./customer-pricing':{localCustomerPriceConfiguration:()=>undefined},'./customer-events':load('lib/medical/customer-events',{},globals)},globals);
  class AccessError extends Error {constructor(status,code){super(code);this.code=code;this.status=status;}}
  const policy=load('lib/security/policy',{},globals);
  const http=load('lib/security/http',{'./access':{AccessError},'./policy':policy},globals);
  const resultPreview=load('lib/medical/result-preview',{'server-only':{},'./foundation':foundation,'./customer-order':types},globals);
  const routes=load('app/api/medical/customer/route',{'@/lib/medical/finance-session':{FinanceSessionError:class extends Error{}},
    '@/lib/medical/result-preview':resultPreview,'@/lib/security/access':{AccessError},'@/lib/security/policy':policy,'@/lib/security/http':http,
    '@/lib/medical/customer-pricing':pricing,'@/lib/medical/customer-order':types,'@/lib/medical/customer-order-store':store,'@/lib/medical/customer-session':session,
    '@/lib/medical/document-store':{documentStore:()=>({customerProgress:(owner,id)=>{
      store.getCustomerOrder(owner,id);return 'not_started';
    }})},
    '@/lib/medical/assignment-store':{assignmentStore:()=>({
      syncOrder:(owner,id)=>store.getCustomerOrder(owner,id),
      customerStatus:(owner,id)=>{store.getCustomerOrder(owner,id);return 'awaiting_partner';},
    })},
  },globals);
  function call(method,{query='',body,cookie,host='localhost:3000',origin='http://localhost:3000',site='same-origin',urlHost=host,headers={}}={}){
    const h=new Headers({host,'sec-fetch-site':site,...headers});
    if(origin!==null)h.set('origin',origin);if(cookie)h.set('cookie',cookie);
    if(body!==undefined&&!h.has('content-type'))h.set('content-type','application/json');
    const req=new Request('http://'+urlHost+'/api/medical/customer'+query,{method,headers:h,body:typeof body==='string'?body:JSON.stringify(body)});
    return routes[method](req);
  }
  const start=async()=>{const r=await call('POST',{body:{action:'start'}});assert.equal(r.status,200);return r.headers.get('set-cookie').split(';')[0];};
  const input={...types.customerDemoContact,...types.customerDemoLocations[0],service:'center_visit',paymentChoice:'pay_later',priceVersion:types.getCustomerOffer().version,termsAccepted:true};
  return {dir,env,call,start,input,advance:ms=>clock+=ms};
}

test('protected local fixture requests bind host, origin, method, headers and strict input before storage',async t=>{
  const {call,env,dir}=fixture(t);
  for(const req of [{origin:null},{origin:'http://127.0.0.1:3000'},{site:'same-site'},{site:'cross-site'},{urlHost:'other.invalid'},
    {origin:null,headers:{'x-forwarded-host':'localhost:3000','x-forwarded-proto':'http'}}]){
    assert.equal((await call('POST',{body:{action:'start'},...req})).status,403);
  }
  assert.equal((await call('POST',{query:'?role=master',body:{action:'start'}})).status,400);
  assert.equal((await call('POST',{body:{action:'start',subject:'other'}})).status,400);
  assert.equal((await call('POST',{headers:{'content-type':'text/plain'},body:'{}'})).status,415);
  assert.equal((await call('POST',{body:'x'.repeat(4100)})).status,413);
  assert.equal((await call('GET',{query:'?view=orders',site:'cross-site'})).status,403);
  assert.equal((await call('GET',{query:'?view=session&view=catalog'})).status,400);
  assert.equal((await call('GET',{query:'?view=catalog'})).status,200);
  env.APP_ENV='isolated';
  assert.equal((await call('POST',{host:'127.0.0.1:3021',origin:'http://127.0.0.1:3021',urlHost:'localhost:3021',body:{action:'start'}})).status,403);
  env.NODE_ENV='production';
  assert.equal((await call('GET',{query:'?view=catalog'})).status,404);
  assert.deepEqual(readdirSync(dir),[]);
});

test('independent browsers, wrong-host cookies, duplicates, expiry and explicit revocation',async t=>{
  const {call,start,input,advance,env}=fixture(t);
  const unauth=await call('GET',{query:'?view=session'});
  assert.deepEqual(await unauth.json(),{session:{active:false,expiresAt:null}});
  const initiated=await call('POST',{body:{action:'start'}});
  assert.equal(initiated.status,200);assert.match(initiated.headers.get('cache-control'),/no-store/);
  const set=initiated.headers.get('set-cookie');assert.match(set,/HttpOnly/);assert.match(set,/SameSite=Strict/);
  assert.match(set,/Path=\/api\/medical\/customer/);assert.doesNotMatch(set,/Domain=/);
  const a=set.split(';')[0],b=await start();assert.notEqual(a,b);
  assert.deepEqual(Object.keys((await initiated.json()).session).sort(),['active','expiresAt']);
  assert.equal((await call('POST',{cookie:a,body:{action:'start'}})).headers.get('set-cookie'),null);
  for(const cookie of ['pl_medical_demo=untrusted',a+'; '+b])
    assert.equal((await call('GET',{cookie,query:'?view=orders'})).status,401);
  assert.equal((await call('GET',{host:'127.0.0.1:3000',origin:'http://127.0.0.1:3000',cookie:a,query:'?view=orders'})).status,401);
  const numeric=await call('POST',{host:'127.0.0.1:3000',origin:'http://127.0.0.1:3000',urlHost:'localhost:3000',body:{action:'start'}});
  assert.equal(numeric.status,200);
  const idempotencyKey='fixture-request-0001';
  const draft={...input,step:3,idempotencyKey};
  assert.equal((await call('POST',{cookie:a,body:{action:'draft',draft}})).status,200);
  assert.equal((await (await call('GET',{cookie:a,query:'?view=draft'})).json()).draft.idempotencyKey,idempotencyKey);
  assert.equal((await (await call('GET',{cookie:b,query:'?view=draft'})).json()).draft,null);
  const create=()=>call('POST',{cookie:a,body:{action:'create',input,idempotencyKey}});
  const r=await create();assert.equal(r.status,200);
  const {order}=await r.json();assert.equal(order.paymentStatus,'pending');
  assert.equal((await (await create()).json()).order.id,order.id);
  assert.equal((await (await call('GET',{cookie:a,query:'?view=draft'})).json()).draft,null);
  for(const body of [{action:'payment',id:order.id,choice:'pay_now',idempotencyKey:'unique-payment'},{action:'support',id:order.id,category:'delay',idempotencyKey:'unique-support'}]){
    assert.equal((await call('POST',{cookie:b,body})).status,404);
    assert.equal((await call('POST',{cookie:a,body})).status,200);
  }
  const detail='?view=order&id='+order.id;
  assert.equal((await call('GET',{cookie:b,query:detail})).status,404);
  const own=(await (await call('GET',{cookie:a,query:detail})).json()).order;
  assert.equal(own.id,order.id);assert.equal(own.paymentStatus,'pending');assert.equal(own.support.length,1);
  assert.equal((await call('POST',{cookie:a,body:{action:'payment',id:order.id,choice:'pay_now',paymentStatus:'verified',idempotencyKey:'fake-paid'}})).status,400);
  assert.equal((await call('POST',{cookie:b,body:{action:'clinical.publish'}})).status,400);
  assert.deepEqual((await (await call('GET',{cookie:b,query:'?view=orders'})).json()).orders,[]);
  const end=await call('POST',{cookie:a,body:{action:'end'}});assert.match(end.headers.get('set-cookie'),/Max-Age=0/);
  assert.equal((await call('GET',{cookie:a,query:detail})).status,401);
  const c=await start();assert.equal((await call('GET',{cookie:c,query:detail})).status,404);
  advance(60*60*1000+1);
  assert.equal((await call('GET',{cookie:b,query:'?view=orders'})).status,401);
  assert.equal((await (await call('GET',{cookie:b,query:'?view=session'})).json()).session.active,false);
  env.PL_MEDICAL_LOCAL_PREVIEW='0';
  assert.equal((await call('GET',{cookie:c,query:detail})).status,404);
});

test('issuance and scoped mutation limits persist between requests, throttle one owner and recover after a minute',async t=>{
  const {call,start,input,advance}=fixture(t);
  const a=await start(), b=await start();
  const body={action:'create',input,idempotencyKey:'same-demo-request'};
  for(let n=0;n<24;n++)assert.equal((await call('POST',{cookie:a,body})).status,200);
  const limited=await call('POST',{cookie:a,body});assert.equal(limited.status,429);assert.equal(limited.headers.get('retry-after'),'60');
  assert.equal((await call('POST',{cookie:b,body})).status,200);
  for(let n=2;n<60;n++)await start();
  assert.equal((await call('POST',{body:{action:'start'}})).status,429);
  advance(60_001);
  assert.equal((await call('POST',{cookie:a,body})).status,200);
  assert.equal((await call('POST',{body:{action:'start'}})).status,200);
});

test('only the active owner may read the explicitly labeled result fixture, without advancing the order',async t=>{
  const {call,start,input,advance,env}=fixture(t);
  const owner=await start(), other=await start();
  const created=await call('POST',{cookie:owner,body:{action:'create',input,idempotencyKey:'result-preview-fixture'}});
  assert.equal(created.status,200);
  const {order}=await created.json();
  const base='?view=result&id='+order.id;
  const sample=base+'&sample=published';
  const get=(query,cookie,options)=>call('GET',{query,cookie,...options});
  assert.equal((await get(sample)).status,401);
  assert.equal((await get(sample,other)).status,404);
  assert.equal((await get(sample,owner,{site:'cross-site'})).status,403);
  assert.equal((await get(base,owner)).status,404);
  assert.equal((await get(base+'&sample=private',owner)).status,404);
  for(const extra of ['&sample=published','&organization=other','&id='+order.id]) {
    assert.equal((await get(sample+extra,owner)).status,400);
  }
  const allowed=await get(sample,owner);
  assert.equal(allowed.status,200);
  assert.match(allowed.headers.get('cache-control'),/private.*no-store/);
  assert.equal(allowed.headers.get('referrer-policy'),'no-referrer');
  assert.deepEqual(await allowed.json(),{result:{orderId:order.id,kind:'synthetic'}});
  const {order:after}=await (await get('?view=order&id='+order.id,owner)).json();
  assert.deepEqual(after,order);
  advance(60*60*1000+1);
  assert.equal((await get(sample,owner)).status,401);
  env.NODE_ENV='production';
  assert.equal((await get(sample,owner)).status,404);
});
