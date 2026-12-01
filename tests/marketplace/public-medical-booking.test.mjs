import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import test from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';

// Owner, 26 Nov 2026: the public site gains a Medical entry (header link, homepage band, the /medical-booking page and
// a footer link for diagnostic partners). Each one uses the Medical portal's own gate, so production, where that gate
// is closed, keeps today's site and never links to a 404. The Bengali copy is the portal's own, byte for byte.

const require=createRequire(import.meta.url);
const read=path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8');
const styles=new Proxy({},{get:(_,key)=>String(key)});
const Link=({href,children,...props})=>{delete props.scroll;delete props.onNavigate;delete props.prefetch;return React.createElement('a',{href,...props},children);};
const Image=({src,alt,sizes,loading})=>React.createElement('img',{src,alt,sizes,loading});
// Render loader (as in premium-homepage.test.mjs): stubbed local modules, real packages, CSS as a proxy.
function load(path,stubs){
  const js=ts.transpileModule(read(path),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
  const exports={};
  vm.runInNewContext(js,{exports,URLSearchParams,require:key=>key.endsWith('.css')?styles:Object.hasOwn(stubs,key)?stubs[key]:require(key)});
  return exports;
}
// Strict loader for server files: every import must be declared.
function compile(path,dependencies,globals={}){
  const js=ts.transpileModule(read(path),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  const exports={};
  vm.runInNewContext(js,{exports,require(name){assert.ok(Object.hasOwn(dependencies,name),'Unexpected import '+name);return dependencies[name];},...globals});
  return exports;
}
/** The Bengali half of a Medical `t('English', 'বাংলা')` call or `['English', 'বাংলা']` pair, read from its source. */
function portal(path,english){
  const source=read(path),key="'"+english+"', '",start=source.indexOf(key)+key.length;
  assert.ok(start>=key.length,'missing '+english+' in '+path);
  return source.slice(start,source.indexOf("'",start));
}
const landing='src/app/medical/customer/Landing.tsx',progress='src/app/medical/customer/MedicalProgress.tsx',customer='src/app/medical/customer/page.tsx';
const bn={
  medical:portal(customer,'Medical service').split(' ')[0],
  service:portal(customer,'Medical service'),
  kicker:portal(landing,'For passengers going to Saudi Arabia'),
  title:portal(landing,'Saudi Arabia')+' '+portal(landing,'medical service'),
  description:portal(landing,'Choose your service area and apply online. See your payment and order updates in one place.'),
  apply:portal(landing,'Apply for a medical test'),
  orders:portal(landing,'View my orders'),
  help:portal(landing,'Get help'),
  price:portal(landing,'Total with normal service'),
  steps:['Enter your details','Choose a service','Review and confirm'].map(step=>portal(landing,step)),
  stages:['Application completed','Medical processing','Awaiting result','Result published'].map(stage=>portal(progress,stage)),
  payments:portal(customer,'My payments and receipts'),
};
const jsx=require('react/jsx-runtime');
const routes=load('src/components/market/routes.ts',{});
const catalogue=load('src/components/market/catalog.ts',{});
const visuals=load('src/components/market/visual-assets.ts',{});
const cinematic=load('src/components/market/cinematic-hero.ts',{});
const portalApi=load('src/app/medical/customer/portal-api.ts',{});
const {documentLabels}=load('src/app/medical/document-labels.ts',{});

function navigation(query='lang=en'){
  const params=new URLSearchParams(query),lang=params.get('lang')==='en'?'en':'bn';
  return {useMarketReady:()=>true,useMarket:()=>({lang,params,t:(bnText,en)=>lang==='en'?en:bnText,href:(path,updates={})=>{
    const next=new URLSearchParams(lang==='en'?'lang=en':'');
    for(const[k,v]of Object.entries(updates)){if(v)next.set(k,v);else next.delete(k);}
    return path+(next.size?'?'+next:'');
  }})};
}
function shell(path,props={},query='lang=en'){
  const {default:Shell,PersistentPublicNavbar}=load('src/components/market/MarketShell.tsx',{
    './routes':routes,'./agency-navigation':load('src/components/market/agency-navigation.ts',{}),
    './PublicNavbarContext':{useNavbarOfferings:()=>[],useMedicalNavbar:()=>Boolean(props.medicalBooking),usePublishMedicalNavbar:()=>{}},
    '@/components/useBrowserLocation':{useBrowserLocation:()=>({hostname:'localhost'})},
    '@/components/branding/BrandLogo':()=>React.createElement('span',null,'PROBASH LINK'),
    './PublicChannels':{FloatingContact:()=>null,PublicSocialLinks:()=>null},
    './navbar-motion':{startNavbarMotion:()=>()=>{}},'next/link':Link,'next/navigation':{usePathname:()=>path,useRouter:()=>({push:()=>{}})},
    './navigation':navigation(query),'./PublicCatalog':{usePublicOfferings:()=>[]},
    './catalog':{offerContext:()=>({})},'./MarketIcons':{WhatsAppMark:()=>null},
    './MarketContactContext':{useMarketContact:()=>null},
    './MarketTheme':{usePublicTheme:()=>'dark',MarketThemeControl:()=>null},
  });
  return renderToStaticMarkup(React.createElement(React.Fragment,null,React.createElement(PersistentPublicNavbar),React.createElement(Shell,{initialTheme:'dark',...props},'Public content')));
}
const headerOf=html=>html.slice(0,html.indexOf('id="market-content"'));
const footerOf=html=>html.slice(html.indexOf('<footer'));
function navLinks(html){
  const start=html.indexOf('id="market-nav"'),nav=html.slice(start,html.indexOf('<div class="mk-mobile-actions">',start));
  return [...nav.matchAll(/<a [^>]*?href="([^"]+)"/g)].map(match=>match[1]);
}
function home(query,props){
  const {default:Gallery}=load('src/components/market/CinematicHero.tsx',{'next/image':Image,'./cinematic-hero':cinematic,'./navigation':navigation(query)});
  const {default:Home}=load('src/components/market/MarketHome.tsx',{
    './cinematic-hero':cinematic,'./catalog':catalogue,'./CinematicHero':Gallery,'./visual-assets':visuals,'next/image':Image,'next/link':Link,'next/navigation':{useRouter:()=>({push:()=>{}})},
    './PublicCatalog':{usePublicCatalog:()=>({agencies:[],countries:[{id:'malaysia',bn:'মালয়েশিয়া',en:'Malaysia'}],works:[],central:true,mode:'published',offerings:[]})},
    './navigation':navigation(query),'./MarketContactContext':{useMarketContact:()=>null},
    './MarketIcons':{Flag:()=>null,WhatsAppMark:()=>null,WorkIcon:()=>null,SteeringWheel:()=>null},
  });
  return renderToStaticMarkup(React.createElement(Home,props));
}
function booking(query,payments){
  const {default:Booking}=load('src/components/market/MedicalBooking.tsx',{
    'next/image':Image,'next/link':Link,'./navigation':navigation(query),
    './SupportCommon':{SupportCrumb:({label})=>React.createElement('nav',{'aria-label':'Breadcrumb'},label)},
    '@/app/medical/customer/portal-api':portalApi,'@/app/medical/document-labels':{documentLabels},
  });
  return renderToStaticMarkup(React.createElement(Booking,{offer:{packageMinor:1_275_000,estimatedMedicalMinor:850_000,estimatedAppointmentMinor:125_000,tiers:{normal:{serviceFeeMinor:300_000,totalMinor:1_275_000},premium:{serviceFeeMinor:500_000,totalMinor:1_475_000}}},payments}));
}

test('the header adds the Saudi Hub after Work only where the Medical portal is open, keeping the language',()=>{
  // Owner, 27 Nov 2026: the single Medical link became the Saudi Hub entry; the /saudi-hub page lists the five services
  // (the owner chose the page over a hover mega menu).
  const closed=shell('/');
  assert.doesNotMatch(closed,/medical-booking|saudi-hub|data-medical|>Medical</);
  assert.deepEqual(navLinks(closed),['/?lang=en','/countries?lang=en','/jobs?lang=en','/agencies?lang=en','/how-it-works?lang=en','/help?lang=en']);
  const open=shell('/',{medicalBooking:true});
  assert.deepEqual(navLinks(open),['/?lang=en','/countries?lang=en','/jobs?lang=en','/saudi-hub?lang=en','/agencies?lang=en','/how-it-works?lang=en','/help?lang=en']);
  // One element serves the desktop row and the drawer; the drawer shows its Landmark icon.
  assert.match(open,/<a href="\/saudi-hub\?lang=en"><svg [^>]*class="lucide lucide-landmark[^"]*"[^>]*aria-hidden="true"[^>]*>.*?<\/svg>Saudi Hub<\/a>/);
  assert.match(open,/class="mk-wrap mk-header-row" data-detail="false" data-medical="true"/);
  assert.doesNotMatch(open,/medical-booking|mk-mega/);
});

test('the hub link is current on the hub and Medical pages and titled on narrow screens; Bengali links carry no lang',()=>{
  const page=shell('/medical-booking',{medicalBooking:true});
  assert.match(headerOf(page),/<a href="\/saudi-hub\?lang=en" aria-current="page">/);
  assert.match(headerOf(page),/<strong>Medical service<\/strong>/);
  const hub=shell('/saudi-hub',{medicalBooking:true});
  assert.match(headerOf(hub),/<a href="\/saudi-hub\?lang=en" aria-current="page">/);
  assert.match(headerOf(hub),/<strong>Saudi Hub<\/strong>/);
  assert.doesNotMatch(headerOf(shell('/agencies',{medicalBooking:true})),/saudi-hub\?lang=en" aria-current/);
  const bengali=shell('/medical-booking',{medicalBooking:true},'');
  assert.ok(headerOf(bengali).includes('<a href="/saudi-hub" aria-current="page">'));
  assert.ok(headerOf(bengali).includes('</svg>সৌদি হাব</a>'));
  assert.ok(headerOf(bengali).includes('<strong>'+bn.service+'</strong>'));
  assert.match(headerOf(shell('/saudi-hub',{medicalBooking:true},'')),/<strong>সৌদি হাব<\/strong>/);
  assert.deepEqual(navLinks(bengali),['/','/countries','/jobs','/saudi-hub','/agencies','/how-it-works','/help']);
});

test('where the Medical portal is closed, the /medical-booking 404 header shows no Medical title or back link',()=>{
  // notFound() renders (market)/not-found.tsx inside the public shell, so the header still sees /medical-booking.
  for(const html of [shell('/medical-booking'),shell('/medical-booking',{},'')]){
    const header=headerOf(html);
    assert.doesNotMatch(header,/Medical|Saudi Hub|data-detail="true"|mk-detail-head|<strong>/);
    assert.ok(!header.includes(bn.medical),'Bengali Medical text in the header');
  }
  // Every other public section keeps its narrow-screen title and back link.
  for(const section of ['jobs','agencies','countries','contact','agency-join','how-it-works','about','help','privacy','terms'])
    assert.match(headerOf(shell('/'+section)),/data-detail="true"[^]*?<div class="mk-detail-head"><a [^>]*aria-label="Return to the directory">[^]*?<strong>[^<]+<\/strong>/,section);
});

test('the diagnostic-partner link is a footer business entry and needs its own gate',()=>{
  for(const props of [{},{medicalBooking:true}])assert.doesNotMatch(shell('/',props),/medical\/partners/);
  const html=shell('/',{medicalBooking:true,medicalPartners:true});
  assert.doesNotMatch(headerOf(html),/medical\/partners|Team login|\/agency-join/);
  assert.match(footerOf(html),/href="\/agency-join\?lang=en">Join as an agency<\/a>.*?href="\/medical\/partners\/apply">Join as a medical partner<\/a>/);
  assert.equal((footerOf(html).match(/href="\/login"/g)||[]).length,1);
  assert.match(footerOf(html),/href="\/login"[^>]*>[\s\S]*?<\/svg>Login<\/a>/);
});

test('the homepage band sits between the search and the destinations only where the Medical portal is open',()=>{
  for(const props of [undefined,{medicalBooking:false}])assert.doesNotMatch(home('lang=en',props),/home-medical-title|\/medical\/customer|medical-booking|medical-hero/);
  const html=home('lang=en',{medicalBooking:true});
  assert.match(html,/<section class="mk-wrap pl-section" aria-labelledby="home-medical-title">/);
  assert.match(html,/<h2 id="home-medical-title" class="pl-h2">Saudi Arabia medical service<\/h2>/);
  assert.match(html,/<a href="\/medical\/customer\?lang=en" class="pl-btn pl-btn--primary">Apply for a medical test<\/a>/);
  assert.match(html,/href="\/medical-booking\?lang=en">See details<\/a>/);
  assert.match(html,/<img src="\/medical\/medical-hero.webp" alt=""/);
  assert.match(html,/<ol[^>]*><li><span aria-hidden="true">1<\/span>Enter your details<\/li><li><span aria-hidden="true">2<\/span>Choose a service<\/li><li><span aria-hidden="true">3<\/span>Review and confirm<\/li><\/ol>/);
  // Safari with VoiceOver drops list semantics from a list with no visible markers, so the sequence keeps role="list".
  assert.match(html,/<ol role="list"><li><span aria-hidden="true">1<\/span>Enter your details<\/li>/);
  assert.ok(html.indexOf('id="home-search"')<html.indexOf('id="home-medical-title"'));
  assert.ok(html.indexOf('id="home-medical-title"')<html.indexOf('id="home-services-title"'));
  assert.equal((html.match(/<h1\b/g)||[]).length,1);
  assert.equal((html.match(/type="submit"/g)||[]).length,1);
  // No price and no notice paragraph on the homepage.
  assert.doesNotMatch(html,/BDT|টাকা|20,000|Local sample|no real booking|Proposed package/);
});

test('the Bengali band repeats the portal copy byte for byte and opens the portal in Bengali',()=>{
  const html=home('',{medicalBooking:true});
  for(const text of [bn.kicker,bn.title,bn.description,bn.apply,...bn.steps])assert.ok(html.includes(text),'missing '+text);
  assert.ok(html.includes('<span aria-hidden="true">১</span>'+bn.steps[0]+'</li>'));
  assert.match(html,/href="\/medical\/customer\?lang=bn"/);
  assert.match(html,/href="\/medical-booking"/);
  assert.doesNotMatch(html,/lang=en/);
});

test('/medical-booking explains the service and sends every action to the Medical customer portal',()=>{
  const html=booking('lang=en',true);
  assert.equal((html.match(/<h1\b/g)||[]).length,1);
  assert.match(html,/<h1>Saudi Arabia medical service<\/h1>/);
  assert.match(html,/<a href="\/medical\/customer\?lang=en" class="pl-btn pl-btn--primary">Apply for a medical test<\/a>/);
  assert.match(html,/<a href="\/medical\/customer\?lang=en&amp;view=orders" class="pl-btn pl-btn--secondary"><svg[^>]*>.*?<\/svg>View my orders<\/a>/);
  assert.match(html,/href="\/medical\/customer\?lang=en&amp;view=support">.*?Get help/);
  assert.match(html,/href="\/medical\/finance\/customer">.*?My payments and receipts/);
  assert.ok(html.includes('>'+portalApi.money(1_275_000,'en')+'</p>'));
  assert.equal(portalApi.money(1_275_000,'en'),'12,750 BDT');
  for(const kind of ['passport_scan','passport_size_photo','guided_camera_photo'])assert.ok(html.includes('<span>'+documentLabels[kind].en+'</span>'));
  const stages=['Application completed','Medical processing','Awaiting result','Result published'].map(stage=>html.indexOf('<span>'+stage+'</span>'));
  assert.ok(stages.every((at,i)=>at>0&&(i===0||at>stages[i-1])),'stages in order');
  // Headings stay in order: one h1, then h2 sections with h3 step titles.
  assert.deepEqual([...html.matchAll(/<h([1-3])\b/g)].map(match=>match[1]).join(''),'1223332222');
  // The steps, documents and stages show no list markers, so each keeps role="list" for Safari with VoiceOver.
  assert.deepEqual([...html.matchAll(/<(?:ol|ul)\b[^>]*>/g)].map(match=>match[0]),['<ul role="list">','<ol role="list">','<ul role="list">','<ol role="list">']);
  // Conversion details (owner, 26 Nov 2026): price beside the actions, flow facts, CTAs in the price card, the closing
  // band and the phone bar all open the one booking flow, and no claim beyond the portal's own flow appears.
  assert.equal((html.match(/href="\/medical\/customer\?lang=en"/g)||[]).length,4);
  for(const text of ['Service fee now or later, as you prefer','No documents to upload when you apply','Track progress with your order number','Common questions','Start your Saudi medical today'])assert.ok(html.includes(text),'missing '+text);
  assert.equal((html.match(/<details>/g)||[]).length,5);
  assert.doesNotMatch(html,/guarantee[ds]? (?:visa|result)|100%|\d+\+ (?:customers|orders)/i);
  assert.doesNotMatch(html,/Local sample|no real booking|Saudi Arabia,|Qatar|Kuwait/);
  // Customer payments appear only where the finance pages are open.
  assert.doesNotMatch(booking('lang=en',false),/medical\/finance/);
});

test('the Bengali /medical-booking page uses the portal copy, money format and language',()=>{
  const html=booking('',true);
  for(const text of [bn.medical,bn.kicker,bn.title,bn.description,bn.apply,bn.orders,bn.help,bn.price,bn.payments,...bn.steps,...bn.stages])assert.ok(html.includes(text),'missing '+text);
  for(const kind of Object.keys(documentLabels))assert.ok(html.includes(documentLabels[kind].bn));
  assert.ok(html.includes('>'+portalApi.money(1_275_000,'bn')+'</p>'));
  assert.match(html,/href="\/medical\/customer\?lang=bn"/);
  assert.match(html,/href="\/medical\/customer\?lang=bn&amp;view=orders"/);
  assert.doesNotMatch(html,/lang=en/);
});

test('/medical-booking is a public page, so the legacy floating widgets stay hidden there',()=>{
  assert.equal(routes.isMarketPath('/medical-booking'),true);
  assert.equal(routes.isMarketPath('/medical-booking/'),true);
  assert.equal(routes.isMarketPath('/medical-bookings'),false);
  assert.equal(routes.isMarketPath('/medical/customer'),false);
});

test('the server decides the Medical flags from the portal gate; partner pages also need local QA',async()=>{
  const Shell=()=>null,Provider=({children})=>children;
  for(const [open,env,partners] of [[false,{APP_ENV:'localqa'},false],[true,{APP_ENV:'localqa'},true],[true,{APP_ENV:'isolated'},false]]){
    const hosts=[];
    const {default:Layout}=compile('src/components/market/PublicMarketLayout.tsx',{
      'react/jsx-runtime':jsx,
      'next/headers':{cookies:async()=>({get:()=>undefined}),headers:async()=>({get:name=>name==='host'?'localhost:3000':null})},
      '@/lib/medical/foundation':{medicalPreviewEnabled:host=>{hosts.push(host);return open;}},
      './central-catalog.server':{loadMarketplaceDirectory:async()=>({mode:'published',offerings:[],agencies:[],central:true,unavailable:false})},
      './PublicCatalog':{PublicCatalogProvider:Provider},'./MarketShell':{default:Shell},'./MarketLoadError':{default:()=>null},
      './theme':{publicThemeCookie:'theme',publicThemePreference:()=>'dark'},
    },{process:{env}});
    const shellElement=(await Layout({children:'page'})).props.children;
    assert.equal(shellElement.type,Shell);
    assert.equal(shellElement.props.medicalBooking,open);
    assert.equal(shellElement.props.medicalPartners,partners);
    assert.deepEqual(hosts,['localhost:3000']);
  }
  for(const open of [false,true]){
    const Layout=({children})=>children,Home=()=>null,none={default:()=>null};
    const root=compile('src/app/page.tsx',{
      'react/jsx-runtime':jsx,'next/headers':{headers:async()=>({get:()=>'localhost:3000'})},
      '@/components/market/routes':{isCompanyHome:()=>false},'@/components/market/metadata':{marketMetadata:{}},
      '@/components/market/PublicMarketLayout':{default:Layout},'@/components/market/MarketHome':{default:Home},
      '@/lib/medical/foundation':{medicalPreviewEnabled:host=>open&&host==='localhost:3000'},
      '@/components/Navbar':none,'@/components/Hero':none,'@/components/Services':none,'@/components/Testimonials':none,'@/components/CTA':none,'@/components/Footer':none,
    });
    const homeElement=(await root.default()).props.children;
    assert.equal(homeElement.type,Home);
    assert.equal(homeElement.props.medicalBooking,open);
  }
});

test('/medical-booking is a 404 wherever the Medical portal is closed, and passes only plain offer fields',async()=>{
  const Booking=()=>null;
  const page=(open,env)=>compile('src/app/(market)/medical-booking/page.tsx',{
    'react/jsx-runtime':jsx,'next/headers':{headers:async()=>({get:()=>'localhost:3000'})},
    'next/navigation':{notFound:()=>{throw new Error('NEXT_HTTP_ERROR_FALLBACK;404');}},
    '@/components/market/MedicalBooking':{default:Booking},
    '@/lib/medical/foundation':{medicalPreviewEnabled:host=>open&&host==='localhost:3000'},
    '@/lib/medical/customer-pricing':{getLocalCustomerOffer:()=>({version:'medical-local-2',packageMinor:1_275_000,estimatedMedicalMinor:850_000,estimatedAppointmentMinor:125_000,tiers:{normal:{serviceFeeMinor:300_000,totalMinor:1_275_000},premium:{serviceFeeMinor:500_000,totalMinor:1_475_000}},termsVersion:'medical-request-local-1',currency:'BDT',homeAvailable:false,grossServiceRevenueMinor:1_000_000})},
  },{process:{env}});
  const closed=page(false,{APP_ENV:'localqa',PROBASHLINK_LOCAL_READ_ONLY:'true'});
  await assert.rejects(closed.default(),/404/);
  assert.equal(JSON.stringify(await closed.generateMetadata()),'{}');
  const open=page(true,{APP_ENV:'localqa',PROBASHLINK_LOCAL_READ_ONLY:'true'});
  const element=await open.default();
  assert.equal(element.type,Booking);
  // Objects from the compiled module belong to another realm, so they are compared as JSON.
  assert.equal(JSON.stringify(element.props),JSON.stringify({offer:{packageMinor:1_275_000,estimatedMedicalMinor:850_000,estimatedAppointmentMinor:125_000,tiers:{normal:{serviceFeeMinor:300_000,totalMinor:1_275_000},premium:{serviceFeeMinor:500_000,totalMinor:1_475_000}}},payments:true}));
  const metadata=await open.generateMetadata();
  assert.equal(metadata.title.absolute,bn.medical+' '+portal('src/app/medical/medical-navigation.ts','Appointments & booking').split(' ').pop()+' | PROBASH LINK');
  assert.equal(JSON.stringify(metadata.alternates),'{"canonical":"/medical-booking"}');
  assert.equal(JSON.stringify(metadata.robots),'{"index":false,"follow":false}');
  assert.equal((await page(true,{APP_ENV:'isolated'}).default()).props.payments,false);
});
