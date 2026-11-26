import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

// Owner decisions of 26–27 Nov 2026 for the Saudi Pre-Departure Hub: public prices (website) and the all-inclusive
// internal/B2B prices (own passengers and other agencies). The price book is the one reference for both channels.

const read=path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8');
function load(path,stubs){
  const js=ts.transpileModule(read(path),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
  const exports={};
  vm.runInNewContext(js,{exports,require(name){assert.ok(Object.hasOwn(stubs,name),'Unexpected import '+name);return stubs[name];}});
  return exports;
}
const plain=value=>JSON.parse(JSON.stringify(value));
const customerOrder={fixedUsdToBdtMinor:12_500,wafidSlipUsd:10};
const pricing=load('src/lib/saudi-hub/pricing.ts',{'@/lib/medical/customer-order':customerOrder});
const book=load('src/lib/saudi-hub/price-book.ts',{'@/lib/medical/customer-order':customerOrder,'./pricing':pricing});

test('the price book lists the five services once, in journey order, under one version',()=>{
  assert.equal(book.priceBookVersion,'saudi-hub-20261127');
  assert.deepEqual(plain(book.priceBook.map(e=>e.service)),['medical','takamol','police_clearance','mofa_attestation','pre_departure_pack']);
  assert.deepEqual(plain(book.priceBook.map(e=>e.unit)),['passport','passport','passport','document','passport']);
  for(const entry of book.priceBook){
    for(const text of [entry.name,entry.public.officialLabel,entry.public.upfront,entry.public.refund,entry.internal.includes,entry.internal.upfront,entry.internal.refund])
      assert.ok(text.bn&&text.en,entry.service+' needs Bengali and English text');
    assert.ok(entry.public.tiers.length>=1);
    assert.ok(Number.isSafeInteger(entry.internal.totalMinor)&&entry.internal.totalMinor>0);
  }
  assert.throws(()=>book.priceBookEntry('visa'),/Unknown price book service/);
});

test('public totals follow the owner figures: official cost plus the service fee per level',()=>{
  const totals=Object.fromEntries(book.priceBook.map(e=>[e.service,e.public.tiers.map(t=>[t.id,t.serviceFeeMinor,t.totalMinor])]));
  assert.deepEqual(plain(totals),{
    medical:[['normal',300_000,1_275_000],['premium',500_000,1_475_000]],
    takamol:[['choice_slip',300_000,1_362_500],['normal',800_000,1_862_500],['premium',1_400_000,2_462_500]],
    police_clearance:[['standard',100_000,null]],
    mofa_attestation:[['normal',300_000,null],['premium',500_000,null]],
    pre_departure_pack:[['standard',1_000_000,1_000_000]],
  });
  assert.equal(book.priceBookEntry('medical').public.officialMinor,975_000);
  assert.equal(book.priceBookEntry('takamol').public.officialMinor,1_062_500);
});

test('internal/B2B prices are all-inclusive per unit and never below the public premium total',()=>{
  const internal=Object.fromEntries(book.priceBook.map(e=>[e.service,e.internal.totalMinor]));
  assert.deepEqual(plain(internal),{medical:2_000_000,takamol:2_500_000,police_clearance:1_000_000,mofa_attestation:1_000_000,pre_departure_pack:1_000_000});
  for(const entry of book.priceBook){
    const premium=Math.max(...entry.public.tiers.map(t=>t.totalMinor??0));
    assert.ok(entry.internal.totalMinor>=premium,entry.service+': internal '+entry.internal.totalMinor+' below public '+premium);
  }
  assert.equal(book.internalPriceMinor('takamol'),2_500_000);
  assert.equal(book.internalServiceShareMinor('medical'),1_025_000);
  assert.equal(book.internalServiceShareMinor('takamol'),1_437_500);
  assert.equal(book.internalServiceShareMinor('police_clearance'),null);
  assert.equal(book.internalServiceShareMinor('pre_departure_pack'),1_000_000);
});

test('the master price-book view renders the five services in both languages from the book',async()=>{
  const React=(await import('react')).default,{renderToStaticMarkup}=await import('react-dom/server');
  const styles=new Proxy({},{get:(_,key)=>key==='__esModule'?true:key==='default'?styles:String(key)});
  const js=ts.transpileModule(read('src/components/master-dashboard/PriceBookPanel.tsx'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
  const exports={};
  const {createRequire}=await import('node:module');const require=createRequire(import.meta.url);
  vm.runInNewContext(js,{exports,require:key=>key.endsWith('.css')?styles:key==='@/lib/saudi-hub/price-book'?book:require(key)});
  const bn=renderToStaticMarkup(React.createElement(exports.default,{language:'bn'}));
  assert.match(bn,/<h2 id="price-book-title">সৌদি হাবের দামের তালিকা<\/h2>/);
  assert.deepEqual([...bn.matchAll(/<tr id="price-([a-z_]+)">/g)].map(m=>m[1]),['medical','takamol','police_clearance','mofa_attestation','pre_departure_pack']);
  for(const text of ['৳১২,৭৫০','৳১৪,৭৫০','৳২০,০০০','৳১৩,৬২৫','৳২৪,৬২৫','৳২৫,০০০','সরকারি ফি + ৳১,০০০','সরকারি ফি + ৳৩,০০০','৳১০,০০০','saudi-hub-20261127','আমাদের অংশ ৳১০,২৫০'])assert.ok(bn.includes(text),'missing '+text);
  const en=renderToStaticMarkup(React.createElement(exports.default,{language:'en'}));
  assert.match(en,/Saudi Hub price book/);
  for(const text of ['৳12,750','৳20,000','৳25,000','official fee + ৳1,000','per document','our share ৳14,375'])assert.ok(en.includes(text),'missing '+text);
  // The control-centre registry knows the view, so /admin?view=price-book resolves.
  const control=(()=>{const src=read('src/lib/master-dashboard/control-center.ts');return src;})();
  assert.match(control,/'price-book':\{bn:'দামের তালিকা',en:'Price book'\}/);
});
