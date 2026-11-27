import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

// The server side of Saudi Hub service orders: the browser names services only; prices and the price book version are
// added here before the hosted RPC pins them.

const read=path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8');
class AccessError extends Error{constructor(status,code){super(code);this.status=status;this.code=code;}}
function load(path,stubs){
  const js=ts.transpileModule(read(path),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
  const exports={};
  vm.runInNewContext(js,{exports,require(name){assert.ok(Object.hasOwn(stubs,name),'Unexpected import '+name);return stubs[name];}});
  return exports;
}
const customerOrder={fixedUsdToBdtMinor:12_500,wafidSlipUsd:10};
const pricing=load('src/lib/saudi-hub/pricing.ts',{'@/lib/medical/customer-order':customerOrder});
const book=load('src/lib/saudi-hub/price-book.ts',{'@/lib/medical/customer-order':customerOrder,'./pricing':pricing});
const orders=load('src/lib/saudi-hub/service-orders.ts',{'server-only':{},'@/lib/security/access':{AccessError},'./price-book':book});
const plain=v=>JSON.parse(JSON.stringify(v));
const requestId='7f2d7a1e-9b3c-4d2e-8f1a-2b3c4d5e6f70';

test('items carry the internal price per unit and the price book version; selections are validated',()=>{
  const built=orders.buildServiceItems([{service:'medical'},{service:'mofa_attestation',quantity:3},{service:'pre_departure_pack'}]);
  assert.equal(built.priceBookVersion,'saudi-hub-20261127');
  assert.deepEqual(plain(built.items),[{service:'medical',quantity:1,unitAmountMinor:2_000_000},{service:'mofa_attestation',quantity:3,unitAmountMinor:1_000_000},{service:'pre_departure_pack',quantity:1,unitAmountMinor:1_000_000}]);
  for(const bad of [[],null,[{service:'visa'}],[{service:'medical'},{service:'medical'}],[{service:'medical',quantity:2}],[{service:'mofa_attestation',quantity:0}],[{service:'mofa_attestation',quantity:21}],[{service:'takamol',amount:5}],[1]])
    assert.throws(()=>orders.buildServiceItems(bad),e=>e.code==='INVALID_SERVICE_SELECTION'&&e.status===400,JSON.stringify(bad));
});

test('the order body is strict: agency, request id, passport number, channel and services; the role is optional',()=>{
  const body={agency:'alislah',requestId,passportNo:' ab1234567 ',passportId:4101,channel:'internal',services:[{service:'takamol'}]};
  const parsed=orders.parseServiceOrderBody(body);
  assert.deepEqual(plain({...parsed,items:undefined}),{role:null,agency:'alislah',requestId,passportNo:'AB1234567',passportId:4101,channel:'internal',priceBookVersion:'saudi-hub-20261127'});
  assert.equal(orders.parseServiceOrderBody({...body,role:'agency_admin'}).role,'agency_admin');
  assert.equal(orders.parseServiceOrderBody({agency:'srp',requestId,passportNo:'CD7654321',channel:'b2b',services:[{service:'medical'}]}).passportId,undefined);
  for(const bad of [{...body,extra:1},{...body,agency:'ALISLAH'},{...body,requestId:'nope'},{...body,passportNo:'ab'},{...body,channel:'public'},{...body,passportId:0},{...body,passportId:'4101'},{...body,services:[]},{...body,role:5}])
    assert.throws(()=>orders.parseServiceOrderBody(bad),e=>e.status===400,JSON.stringify(bad));
});

test('the RPC call carries exactly the recorded command and maps database refusals to HTTP statuses',async()=>{
  const calls=[];
  const client={rpc:async(name,args)=>{calls.push([name,args]);return {data:{ok:true},error:null};}};
  const order=orders.parseServiceOrderBody({agency:'alislah',requestId,passportNo:'AB1234567',passportId:4101,channel:'b2b',services:[{service:'medical'}]});
  assert.deepEqual(plain(await orders.recordServiceOrders(client,{...order,role:'agency_admin'})),{ok:true});
  assert.deepEqual(plain(calls),[['s19_saudi_services_action',{p_role:'agency_admin',p_agency:'alislah',p_command:{action:'record',requestId,confirmed:true,passportNo:'AB1234567',passportId:4101,priceBookVersion:'saudi-hub-20261127',channel:'b2b',items:[{service:'medical',quantity:1,unitAmountMinor:2_000_000}]}}]]);
  for(const [code,status,message] of [['28000',401,'SIGN_IN_REQUIRED'],['42501',403,'ACCESS_DENIED'],['PGRST202',503,'SAUDI_SERVICES_NOT_INSTALLED'],['40001',409,'SERVICE_VERSION_CHANGED'],['22023',400,'REQUEST_CONFLICT'],['XX000',503,'SAUDI_SERVICES_UNAVAILABLE']]){
    const failing={rpc:async()=>({data:null,error:{code,message:code==='22023'?'REQUEST_CONFLICT':'boom'}})};
    await assert.rejects(orders.recordServiceOrders(failing,{...order,role:'agency_admin'}),e=>e.status===status&&e.message===message,code);
    await assert.rejects(orders.readServiceOrders(failing,'agency_admin','alislah',null),e=>e.status===status,code);
  }
  const reads=[];const reader={rpc:async(name,args)=>{reads.push([name,args]);return {data:{total:0,items:[]},error:null};}};
  await orders.readServiceOrders(reader,'operations_staff','alislah','AB1234567');
  assert.deepEqual(plain(reads),[['s19_saudi_services_read',{p_role:'operations_staff',p_agency:'alislah',p_passport_no:'AB1234567',p_limit:100}]]);
});
