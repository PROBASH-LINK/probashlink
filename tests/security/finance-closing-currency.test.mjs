import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import React from 'react';
import * as jsx from 'react/jsx-runtime';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import {createJiti} from 'jiti';

const jiti=createJiti(import.meta.url,{alias:{'@':path.resolve('src')}});
const {closingFinanceSummary,isClosingFinanceSummary}=jiti('../../src/lib/company-finance/closing-summary.ts');
const amounts=jiti('../../src/lib/company-finance/report-amounts.ts');
const company='srp',country='Kuwait';
const row=(id,currency,amount)=>({id,currency,amount,paid:'0',due:amount});
const summary=(passports,receipts,header={})=>closingFinanceSummary(
  {company,country,passports,commissions:[],transactions:[],...header},company,country,receipts);
const empty={company,country,approvedCount:0,unknownCurrencyCount:0,unknownAmountCount:0,
  unresolvedStatusCount:0,unresolvedCountryCount:0,buckets:[]};
const implementation=ts.transpileModule(readFileSync(new URL('../../src/components/company-finance/FinanceLedgerSummary.tsx',import.meta.url),'utf8'),
  {compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const modules={'react/jsx-runtime':jsx,'@/lib/company-finance/report-amounts':amounts,'@/components/mahmuda-finance/finance.module.css':{default:{}}};
const component={exports:{}};vm.runInNewContext(implementation,{exports:component.exports,require:key=>{assert.ok(key in modules);return modules[key];}});
const render=data=>renderToStaticMarkup(React.createElement(component.exports.default,{summary:data,language:'en'}));

test('recorded package totals and receipt totals use separate verified currency groups',()=>{
  const data=summary([row(1,'KWD','8796093022208.001'),row(2,'KWD','0.002'),row(3,'JPY','5'),row(4,null,'200')],
    {...empty,approvedCount:3,unknownCurrencyCount:1,buckets:[
      {currency:'BDT',count:1,amount:'123456789012345678901.99'},{currency:'JPY',count:1,amount:'15'}]});
  assert.ok(isClosingFinanceSummary(data,company,country));
  assert.equal(data.passports,4);assert.equal(data.unknownPackageCount,1);assert.equal(data.paidMinor,null);
  assert.deepEqual(data.packageBuckets,[{currency:'JPY',count:1,amountMinor:'5',paidMinor:'0',dueMinor:'5'},
    {currency:'KWD',count:2,amountMinor:'8796093022208003',paidMinor:'0',dueMinor:'8796093022208003'}]);
  assert.deepEqual(data.receipts.buckets,[{currency:'BDT',count:1,amountMinor:'12345678901234567890199'},
    {currency:'JPY',count:1,amountMinor:'15'}]);
  assert.deepEqual(data.coverage,{packages:'partial',receipts:'partial'});
  const html=render(data);
  for(const value of ['KWD 8,796,093,022,208.003','JPY 5','123,456,789,012,345,678,901.99 BDT','JPY 15',
    'Recorded package collection','Approved Money Receipts','Packages with unverified currency','receipts with unverified currency'])assert.ok(html.includes(value),value);
});

test('known empty, unreachable, and unresolved receipt sources remain distinct on both wire and screen',()=>{
  const missing=summary([],null),zero=summary([],empty);
  const unknown=summary([],{...empty,unresolvedCountryCount:1,unresolvedStatusCount:2});
  const legacy=summary([row(1,null,'50')],empty);
  for(const data of [missing,zero,unknown,legacy])assert.ok(isClosingFinanceSummary(data,company,country));
  assert.equal(missing.coverage.receipts,'unavailable');assert.match(render(missing),/unavailable for this country/);
  assert.equal(zero.coverage.receipts,'available');assert.match(render(zero),/Verified zero approved receipts/);
  assert.equal(unknown.coverage.receipts,'partial');assert.doesNotMatch(render(unknown),/Verified zero/);
  assert.match(render(unknown),/unresolved destination/);assert.match(render(unknown),/unresolved approval status/);
  assert.equal(legacy.coverage.packages,'partial');assert.doesNotMatch(render(legacy),/৳50|KWD 50/);
  const zeroWithUnit=summary([],empty,{currency:'SAR'});
  assert.equal(zeroWithUnit.amountMinor,'0');assert.match(render(zeroWithUnit),/SAR 0/);
});

test('financial coverage validates receipt counts, scope, native minor-unit precision and canonical currency codes',()=>{
  const native={...empty,approvedCount:3,unknownAmountCount:1,unknownCurrencyCount:1,
    buckets:[{currency:'KWD',count:1,amount:'100.001'}]};
  const ok=summary([],native);
  assert.ok(isClosingFinanceSummary(ok,company,country));
  assert.match(render(ok),/unverified amount/);
  for(const extra of [{company:'other'},{country:'Malaysia'},{approvedCount:4},{unknownCurrencyCount:-1},
    {unresolvedStatusCount:null},{unresolvedCountryCount:1.5},{buckets:[...native.buckets,...native.buckets]},
    ...[1.1,'1.0009','NaN','-1','0'].map(amount=>({buckets:[{currency:'KWD',count:1,amount}]})),
    {buckets:[{currency:'unsupported',count:1,amount:'2'}]}]){
    assert.equal(summary([],{...native,...extra}),null);
  }
  assert.equal(summary([row('01','BDT','2'),row(1,'BDT','2')],empty),null);
  assert.equal(summary([row(1,'KWD',JSON.parse('8796093022208.001'))],empty),null);
  assert.equal(isClosingFinanceSummary({...ok,coverage:{packages:'available',receipts:'available'}},company,country),false);
  assert.equal(isClosingFinanceSummary({...ok,unknownPackageCount:1},company,country),false);
});

test('a reported BDT zero requires the single empty native receipt group and complete coverage',()=>{
  const zero={currency:'BDT',count:0,amount:'0.00'};
  const data=summary([],{...empty,buckets:[zero]});
  assert.ok(isClosingFinanceSummary(data,company,country));
  assert.deepEqual(data.receipts.buckets,[{currency:'BDT',count:0,amountMinor:'0'}]);
  assert.match(render(data),/৳0 BDT/);
  for(const other of [null,empty,{...empty,unresolvedCountryCount:1}])assert.doesNotMatch(render(summary([],other)),/৳0 BDT/);
  for(const key of ['approvedCount','unknownCurrencyCount','unknownAmountCount','unresolvedCountryCount','unresolvedStatusCount']){
    assert.equal(summary([],{...empty,[key]:1,buckets:[zero]}),null,key);
  }
  for(const buckets of [[{...zero,amount:'0.01'}],[{...zero,currency:'USD'}],[zero,zero],[{...zero,count:1}]]){
    assert.equal(summary([],{...empty,buckets}),null);
  }
  const modified={...data,receipts:{...data.receipts,buckets:[{currency:'BDT',count:0,amountMinor:'1'}]}};
  assert.equal(isClosingFinanceSummary(modified,company,country),false);
});


test('matching counts in a second receipt read cannot assign currency to historical packages',()=>{
  const data=summary([row(1,null,'77')],{...empty,packageEvidence:{packageCount:1,verifiedCount:1,
    buckets:[{currency:'BDT',count:1,billed:'77',paid:'0',due:'77'}]}});
  assert.equal(data.currency,null);
  assert.equal(data.amountMinor,null);
  assert.equal(data.unknownPackageCount,1);
  assert.deepEqual(data.packageBuckets,[]);
  assert.equal('packageEvidence' in data.receipts,false);
  const complete=summary([row(1,'BDT','3.22'),row(2,'SAR','3.22')],empty);
  assert.equal(complete.currencyStatus,'mixed');
  assert.deepEqual(complete.coverage,{packages:'available',receipts:'available'});
  assert.equal(isClosingFinanceSummary({...complete,currencyStatus:'unverified'},company,country),false);
});
