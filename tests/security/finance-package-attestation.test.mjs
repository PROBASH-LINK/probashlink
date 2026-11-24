import test from 'node:test';
import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {PGlite} from '@electric-sql/pglite';
import {createJiti} from 'jiti';
import ts from 'typescript';

const load=createJiti(import.meta.url,{alias:{'@':path.resolve('src')}});
const modules={
  'server-only':{},'node:crypto':crypto,'@/lib/companies/catalog':load('../../src/lib/companies/catalog.ts'),
  '@/lib/finance/country-scope':load('../../src/lib/finance/country-scope.ts'),
  '@/lib/company-finance/report-amounts':load('../../src/lib/company-finance/report-amounts.ts'),
};
const compiled=ts.transpileModule(readFileSync(new URL('../../src/lib/company-finance/package-attestation.ts',import.meta.url),'utf8'),
  {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const mod={exports:{}};
vm.runInNewContext(compiled,{exports:mod.exports,require:key=>{assert.ok(Object.hasOwn(modules,key));return modules[key];}});
const {applyPackageAttestation}=mod.exports;

const company='srp',country='Malaysia',currency='BDT';
const passports=[{id:'12',amount:'009007199254740992.0100',paid:'-0.00',due:'9007199254740992.01'},
  {id:2,amount:'120.00',paid:'8.20',due:'111.8'}];
const native={company,country,passports,commissions:[],transactions:[]};
const fingerprint=crypto.createHash('sha256').update(
  'probashlink.master-finance.package-attestation.v1\nsrp\nMalaysia\nBDT\n2\n2|120|8.2|111.8\n12|9007199254740992.01|0|9007199254740992.01\n'
).digest('hex');
const policy={company,country,currency,rows:2,sha256:fingerprint};
const apply=(input,overrides={})=>applyPackageAttestation(input,company,country,JSON.stringify({...policy,...overrides}));

test('Node and PostgreSQL derive the same package attestation from exact decimal values and numerical ID order',async()=>{
  const db=new PGlite();
  try{
    const pg=await db.query(`
      WITH rows AS (
        SELECT x.id::bigint,x.amount::numeric,x.paid::numeric,x.due::numeric
        FROM jsonb_to_recordset($1::jsonb) AS x(id text,amount text,paid text,due text)
      )
      SELECT encode(sha256(convert_to('probashlink.master-finance.package-attestation.v1'||chr(10)||
        $2::text||chr(10)||$3::text||chr(10)||$4::text||chr(10)||count(*)::text||chr(10)||
        string_agg(id::text||'|'||trim_scale(amount)::text||'|'||trim_scale(paid)::text||'|'||trim_scale(due)::text||chr(10),'' ORDER BY id),
        'UTF8')),'hex') AS digest FROM rows
    `,[JSON.stringify(passports),company,country,currency]);
    assert.equal(pg.rows[0].digest,fingerprint);
    const result=apply(native,{sha256:pg.rows[0].digest});
    assert.equal(result.currency,'BDT');assert.equal(native.currency,undefined);
    assert.equal(result.passports,native.passports);
    assert.deepEqual({...result},{...native,currency});
    assert.equal(apply({...native,passports:[...passports].reverse()}).currency,'BDT');
    const legacyNumber={...passports[1],paid:8.2,due:111.8};
    assert.equal(apply({...native,passports:[passports[0],legacyNumber]}).currency,'BDT');
  }finally{await db.close();}
});

test('absent, malformed, stale, out-of-scope and conflicting attestations leave the original package unchanged',()=>{
  const request=(input,setting)=>applyPackageAttestation(input,company,country,setting);
  for(const input of [undefined,'','{}','[]','{',JSON.stringify({...policy,unexpected:true}),JSON.stringify({...policy,sha256:fingerprint.toUpperCase()})]){
    assert.equal(request(native,input),native);
  }
  for(const change of [{company:'alislah'},{country:'Kuwait'},{currency:'XXX'},{currency:'SAR'},{rows:0},{rows:3},{sha256:'0'.repeat(64)}]){
    assert.equal(apply(native,change),native);
  }
  const first=passports[0];
  for(const scoped of [
    {...native,company:'alislah'}, {...native,country:'Kuwait'}, {...native,currency:'USD'}, {...native,currency_code:'invalid'},
    {...native,passports:[]},{...native,passports:[first,first]}, {...native,commissions:null},
    ...[{id:0},{id:'-1'},{id:2},{id:'9999999999999999999'},{amount:'9007199254740992.02'},{paid:null},{due:Infinity},
      {amount:1.125},{amount:9007199254740992},{amount:'1.001'},{paid:'1e0'},{amount:'1|2'},
      {currency_code:'SAR'},{currency:'BDT',currency_code:'USD'}].map(patch=>({...native,passports:[{...first,...patch},passports[1]]})),
  ]){
    assert.equal(apply(scoped),scoped);
  }
  assert.equal(apply({...native,passports:[{...first,currency:'bdt'},passports[1]]}).currency,'BDT');
  assert.equal(applyPackageAttestation(native,'__proto__',country,JSON.stringify(policy)),native);
  assert.equal(applyPackageAttestation(native,company,'No such country',JSON.stringify(policy)),native);
});
