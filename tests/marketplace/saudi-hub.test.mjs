import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import test from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';

// Owner, 27 Nov 2026: the public header's single Medical link became the Saudi Hub, a mega menu of the five
// pre-departure services, with a /saudi-hub page behind it. Both share the Medical portal's gate (the header test is in
// public-medical-booking.test.mjs). Only Medical is open; the others are announced with their public prices.

const require=createRequire(import.meta.url);
const read=path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8');
// CSS modules resolve to their class names; the proxy answers the interop's __esModule/default probes too.
const styles=new Proxy({},{get:(_,key)=>key==='__esModule'?true:key==='default'?styles:String(key)});
const plain=value=>JSON.parse(JSON.stringify(value)); // values built inside the vm context
const Link=({href,children,...props})=>{delete props.scroll;delete props.onNavigate;delete props.prefetch;return React.createElement('a',{href,...props},children);};
function load(path,stubs){
  const js=ts.transpileModule(read(path),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
  const exports={};
  vm.runInNewContext(js,{exports,URLSearchParams,require:key=>key.endsWith('.css')?styles:Object.hasOwn(stubs,key)?stubs[key]:require(key)});
  return exports;
}
function compile(path,dependencies,globals={}){
  const js=ts.transpileModule(read(path),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  const exports={};
  vm.runInNewContext(js,{exports,require(name){assert.ok(Object.hasOwn(dependencies,name),'Unexpected import '+name);return dependencies[name];},...globals});
  return exports;
}
const jsx=require('react/jsx-runtime');
const routes=load('src/components/market/routes.ts',{});
const portalApi=load('src/app/medical/customer/portal-api.ts',{});
const pricing=load('src/lib/saudi-hub/pricing.ts',{'@/lib/medical/customer-order':{fixedUsdToBdtMinor:12_500}});
const saudiHub=load('src/components/market/saudi-hub.ts',{'@/app/medical/customer/portal-api':portalApi,'@/lib/saudi-hub/pricing':pricing});

function navigation(query='lang=en'){
  const params=new URLSearchParams(query),lang=params.get('lang')==='en'?'en':'bn';
  return {useMarket:()=>({lang,params,t:(bnText,en)=>lang==='en'?en:bnText,href:(path,updates={})=>{
    const next=new URLSearchParams(lang==='en'?'lang=en':'');
    for(const[k,v]of Object.entries(updates)){if(v)next.set(k,v);else next.delete(k);}
    return path+(next.size?'?'+next:'');
  }})};
}
function hub(query,{payments=false,contact=null}={}){
  const {default:Hub}=load('src/components/market/SaudiHub.tsx',{
    'next/link':Link,'./navigation':navigation(query),'./saudi-hub':saudiHub,
    './MarketContactContext':{useMarketContact:()=>contact},'./MarketIcons':{WhatsAppMark:()=>null},
    './SupportCommon':{SupportCrumb:({label})=>React.createElement('nav',{'aria-label':'Breadcrumb'},label)},
  });
  return renderToStaticMarkup(React.createElement(Hub,{medicalFromMinor:1_275_000,payments}));
}

test('the public price list follows the owner decisions of 26–27 Nov 2026',()=>{
  assert.equal(pricing.takamolOfficialMinor,1_062_500); // USD 85 at ৳125
  assert.deepEqual(plain(pricing.takamolServiceFeeMinor),{choice_slip:300_000,normal:800_000,premium:1_400_000});
  assert.equal(pricing.policeClearanceServiceFeeMinor,100_000);
  assert.deepEqual(plain(pricing.mofaAttestationServiceFeeMinor),{normal:300_000,premium:500_000});
  assert.equal(pricing.preDeparturePackMinor,1_000_000);
  assert.deepEqual(plain(pricing.saudiHubFromMinor),{takamol:1_362_500,pre_departure_pack:1_000_000});
});

test('the five services come in journey order; only Medical is open and links to its own page',()=>{
  const {t,lang,href}=navigation().useMarket();
  const services=saudiHub.saudiServices({t,lang,href,medicalFromMinor:1_275_000});
  assert.deepEqual(plain(services.map(s=>s.id)),['medical','takamol','police_clearance','mofa_attestation','pre_departure_pack']);
  assert.deepEqual(plain(services.map(s=>s.open)),[true,false,false,false,false]);
  assert.deepEqual(plain(services.map(s=>s.href)),['/medical-booking?lang=en','/saudi-hub?lang=en#takamol','/saudi-hub?lang=en#police_clearance','/saudi-hub?lang=en#mofa_attestation','/saudi-hub?lang=en#pre_departure_pack']);
  assert.deepEqual(plain(services.map(s=>s.price)),['from 12,750 BDT','from 13,625 BDT','Service fee 1,000 BDT + official fee','Service fee from 3,000 BDT + official fee','10,000 BDT']);
  const bengali=navigation('').useMarket();
  const bn=saudiHub.saudiServices({...bengali,medicalFromMinor:1_275_000});
  assert.deepEqual(plain(bn.map(s=>s.price)),['১২,৭৫০ টাকা থেকে','১৩,৬২৫ টাকা থেকে','সার্ভিস ফি ১,০০০ টাকা + সরকারি ফি','সার্ভিস ফি ৩,০০০ টাকা থেকে + সরকারি ফি','১০,০০০ টাকা']);
  assert.equal(bn[0].href,'/medical-booking');
  for(const service of services)assert.ok(service.name&&service.blurb&&service.detail&&service.Icon,service.id);
});

test('/saudi-hub lists the services as numbered cards, sends Medical to its page and announces the rest',()=>{
  const html=hub('lang=en');
  assert.match(html,/<h1>Saudi Hub<\/h1>/);
  assert.equal((html.match(/<h1\b/g)||[]).length,1);
  const ids=[...html.matchAll(/<li id="([a-z_]+)" class="service" data-open="(true|false)">/g)].map(m=>[m[1],m[2]]);
  assert.deepEqual(ids,[['medical','true'],['takamol','false'],['police_clearance','false'],['mofa_attestation','false'],['pre_departure_pack','false']]);
  assert.match(html,/<li id="medical"[^>]*><span class="mark" aria-hidden="true">1<\/span>/);
  assert.match(html,/<h3>Medical test<\/h3>[^]*?<a href="\/medical-booking\?lang=en" class="pl-btn pl-btn--primary cta">Details and apply/);
  assert.equal((html.match(/<span class="soon">Soon<\/span>/g)||[]).length,4);
  // With no customer contact configured the announced services carry a note, never a dead WhatsApp link.
  assert.equal((html.match(/You will be able to apply here once this service opens\./g)||[]).length,4);
  assert.doesNotMatch(html,/\/contact|medical\/finance/);
  assert.match(html,/href="\/medical\/customer\?lang=en&amp;view=orders"/);
  assert.match(html,/href="\/medical\/customer\?lang=en&amp;view=support"/);
  // With a contact, each announced service offers WhatsApp with its topic; payments add the finance link.
  const withContact=hub('lang=en',{contact:{whatsapp:'0100'},payments:true});
  assert.deepEqual([...withContact.matchAll(/href="\/contact\?lang=en&amp;topic=([a-z_]+)"/g)].map(m=>m[1]),['takamol','police_clearance','mofa_attestation','pre_departure_pack']);
  assert.match(withContact,/href="\/medical\/finance\/customer"/);
});

test('the Bengali hub page uses the Bengali name, numerals and money format, with no lang parameter',()=>{
  const html=hub('');
  assert.match(html,/<h1>সৌদি হাব<\/h1>/);
  assert.match(html,/<span class="mark" aria-hidden="true">১<\/span>/);
  for(const text of ['মেডিকেল পরীক্ষা','১২,৭৫০ টাকা থেকে','Takamol দক্ষতা পরীক্ষা','পুলিশ ক্লিয়ারেন্স','MOFA সত্যায়ন','যাত্রার প্রস্তুতি প্যাক','১০,০০০ টাকা','শীঘ্রই','বিস্তারিত ও আবেদন'])assert.ok(html.includes(text),'missing '+text);
  assert.doesNotMatch(html,/lang=en/);
  assert.match(html,/href="\/medical\/customer\?lang=bn&amp;view=orders"/);
});

test('/saudi-hub is a public market path and a 404 wherever the Medical portal is closed',async()=>{
  assert.equal(routes.isMarketPath('/saudi-hub'),true);
  assert.equal(routes.isMarketPath('/saudi-hub/'),true);
  assert.equal(routes.isMarketPath('/saudi-hubs'),false);
  const Hub=()=>null;
  const page=(open,env)=>compile('src/app/(market)/saudi-hub/page.tsx',{
    'react/jsx-runtime':jsx,'next/headers':{headers:async()=>({get:()=>'localhost:3000'})},
    'next/navigation':{notFound:()=>{throw new Error('NEXT_HTTP_ERROR_FALLBACK;404');}},
    '@/components/market/SaudiHub':{default:Hub},
    '@/lib/medical/foundation':{medicalPreviewEnabled:host=>open&&host==='localhost:3000'},
    '@/lib/medical/customer-pricing':{getLocalCustomerOffer:()=>({tiers:{normal:{totalMinor:1_275_000}}})},
  },{process:{env}});
  await assert.rejects(page(false,{}).default(),/404/);
  assert.deepEqual(plain(await page(false,{}).generateMetadata()),{});
  const element=await page(true,{APP_ENV:'localqa',PROBASHLINK_LOCAL_READ_ONLY:'true'}).default();
  assert.equal(element.type,Hub);
  assert.deepEqual(plain(element.props),{medicalFromMinor:1_275_000,payments:true});
  assert.equal((await page(true,{APP_ENV:'isolated'}).default()).props.payments,false);
  const metadata=await page(true,{}).generateMetadata();
  assert.equal(metadata.title.absolute,'সৌদি হাব | PROBASH LINK');
  assert.deepEqual(plain(metadata.robots),{index:false,follow:false});
});
