import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import ts from 'typescript';

const source = readFileSync(new URL('../../src/lib/medical/foundation.ts',import.meta.url),'utf8');
const code = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
const env = {NODE_ENV:'development', APP_ENV:'isolated', PL_MEDICAL_LOCAL_PREVIEW:'1'};
const api = {};
vm.runInNewContext(code,{exports:api,require:id=>assert.equal(id,'server-only'),process:{env}});
test('isolated opt-in, development and the exact loopback host are all required',()=>{
  assert.equal(api.medicalPreviewEnabled('localhost:3021'),true);
  for(const host of ['localhost:3000','localhost:3021.example','probashlink.com']) assert.equal(api.medicalPreviewEnabled(host),false);
  for(const [key,value] of Object.entries({...env})){
    env[key]='';assert.equal(api.medicalPreviewEnabled('localhost:3021'),false);env[key]=value;
  }
});
test('fixed preview personas only see permitted order references',()=>{
  for(const [role,ids] of Object.entries({master:['DEMO-001','DEMO-002','DEMO-003'],manager:['DEMO-001','DEMO-002'],customer:['DEMO-001'],partner:['DEMO-002']})){
    const rows=api.medicalPreviewOrders(role);
    assert.deepEqual(Array.from(rows,r=>r.id),ids);
    for(const row of rows) assert.deepEqual(Object.keys(row).sort(),['id','status']);
  }
});
test('scope conflicts and missing authority deny access',()=>{
  const order={id:'1',sector:'medical',organization:'a',customer:'one',assignedPartner:'p',status:'assigned'};
  for(const actor of [null,{role:'master',subject:''},{role:'manager',subject:'one',organization:'b'},{role:'customer',subject:'two',organization:'a'},{role:'partner',subject:'one',partner:'p',organization:'b'},{role:'partner',subject:'one',partner:'x',organization:'a'}]) assert.equal(api.canReadMedicalOrder(actor,order),false);
  assert.equal(api.canReadMedicalOrder({role:'master',subject:'verified'},{...order,sector:'other'}),false);
});
