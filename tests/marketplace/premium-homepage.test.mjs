import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import test from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';

const require=createRequire(import.meta.url);
const styles=new Proxy({},{get:(_,key)=>String(key)});
const Link=({href,children,...props})=>{delete props.scroll;delete props.onNavigate;return React.createElement('a',{href,...props},children);};
const Image=({src,alt,sizes,loading,preload})=>React.createElement('img',{src,alt,sizes,loading,'data-preload':preload?'true':undefined});
function load(path,stubs){
  const source=readFileSync(new URL('../../'+path,import.meta.url),'utf8');
  const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
  const exports={};
  vm.runInNewContext(js,{exports,URLSearchParams,require:key=>key.endsWith('.css')?styles:Object.hasOwn(stubs,key)?stubs[key]:require(key)});
  return exports;
}
const catalogue=load('src/components/market/catalog.ts',{});
const visuals=load('src/components/market/visual-assets.ts',{});
const cinematic=load('src/components/market/cinematic-hero.ts',{});
const country={id:'malaysia',bn:'মালয়েশিয়া',en:'Malaysia'};
const work={id:'driving',bn:'ড্রাইভিং',en:'Driving',image:'/market/driving.webp'};
const agency={id:'srp',name:'Example <Agency>',type:'recruiting',initial:'S',color:'#007e67'};
function navigation(query='lang=en'){
  const params=new URLSearchParams(query),lang=params.get('lang')==='en'?'en':'bn';
  return {useMarketReady:()=>true,useMarket:()=>({lang,params,t:(bn,en)=>lang==='en'?en:bn,href:(path,updates={})=>{
    const next=new URLSearchParams(lang==='en'?'lang=en':'');
    for(const[k,v]of Object.entries(updates)){if(v)next.set(k,v);else next.delete(k);}
    return path+(next.size?'?'+next:'');
  }})};
}
function home({query='lang=en',empty=false,mode='published',offers=[],contact=null}={}){
  const {default:Gallery}=load('src/components/market/CinematicHero.tsx',{'next/image':Image,'./cinematic-hero':cinematic,'./navigation':navigation(query)});
  const {default:Home}=load('src/components/market/MarketHome.tsx',{
    './cinematic-hero':cinematic,'./catalog':catalogue,'./CinematicHero':Gallery,'./visual-assets':visuals,'next/image':Image,'next/link':Link,'next/navigation':{useRouter:()=>({push:()=>{}})},
    './PublicCatalog':{usePublicCatalog:()=>({agencies:empty?[]:[agency],countries:empty?[]:[country],works:empty?[]:[work],central:true,mode,offerings:offers})},
    './navigation':navigation(query),'./MarketContactContext':{useMarketContact:()=>contact},
    './MarketIcons':{Flag:()=>null,WhatsAppMark:()=>null,WorkIcon:()=>null,SteeringWheel:()=>null},
  });
  return renderToStaticMarkup(React.createElement(Home));
}
test('homepage renders supplied public catalogue and labelled search, without invented statistics or listings',()=>{
  const html=home();
  assert.equal((html.match(/<h1\b/g)||[]).length,1);
  assert.match(html,/id="home-search"/);assert.match(html,/aria-labelledby="home-search-title"/);
  assert.match(html,/Malaysia/);assert.match(html,/Example &lt;Agency&gt;/);assert.doesNotMatch(html,/<Agency>/);
  assert.match(html,/>Destination country<\/span>/);
  assert.doesNotMatch(html,/href="#home-search"/);assert.equal((html.match(/type="submit"/g)||[]).length,1);
  assert.doesNotMatch(html,/Government Approved|10,000|Qatar|Saudi Arabia|Design preview/);
});
test('conversion and directory links retain language and selected public filters',()=>{
  const html=home({query:'lang=en&country=malaysia&work=driving&agency=srp'});
  assert.match(html,/href="\/contact\?lang=en&amp;country=malaysia&amp;work=driving&amp;agency=srp"/);
  assert.match(html,/href="\/agencies\/srp\?lang=en&amp;country=malaysia&amp;work=driving&amp;agency=srp"/);
  assert.match(html,/name="country"/);assert.match(html,/value="malaysia" selected=""/);
});
test('empty published catalogue reports actual empty states instead of manufacturing opportunities',()=>{
  const html=home({empty:true});
  assert.match(html,/No destinations are currently published/);
  assert.match(html,/No work categories are currently published/);
  assert.match(html,/No agencies are currently published/);
  assert.doesNotMatch(html,/Example|Malaysia|Design preview/);
});
test('existing sample-data disclosure and Bengali route context remain visible',()=>{
  const html=home({query:'country=malaysia',mode:'demo'});
  assert.match(html,/নমুনা তথ্য/);assert.match(html,/আপনার খোঁজ শুরু করুন/);
  assert.match(html,/href="\/contact\?country=malaysia"/);assert.doesNotMatch(html,/lang=en/);
});
function shell(path){
  const {default:Shell,PersistentPublicNavbar}=load('src/components/market/MarketShell.tsx',{
    './routes':load('src/components/market/routes.ts',{}),'./agency-navigation':load('src/components/market/agency-navigation.ts',{}),
    './PublicNavbarContext':{useNavbarOfferings:()=>[],useMedicalNavbar:()=>false,usePublishMedicalNavbar:()=>{}},'@/components/useBrowserLocation':{useBrowserLocation:()=>({hostname:'localhost'})},
    './PublicChannels':{FloatingContact:()=>null,PublicSocialLinks:()=>null},'./navbar-motion':{startNavbarMotion:()=>()=>{}},'next/link':Link,'next/navigation':{usePathname:()=>path,useRouter:()=>({push:()=>{}})},
    '@/components/branding/BrandLogo':()=>React.createElement('span',null,'PROBASH LINK'),
    './navigation':navigation(),'./PublicCatalog':{usePublicOfferings:()=>[]},
    './catalog':{offerContext:()=>({})},'./MarketIcons':{WhatsAppMark:()=>null},
    './MarketContactContext':{useMarketContact:()=>null},
    './MarketTheme':{usePublicTheme:()=>'light',MarketThemeControl:()=>null},
  });
  return renderToStaticMarkup(React.createElement(React.Fragment,null,React.createElement(PersistentPublicNavbar),React.createElement(Shell,{initialTheme:'light'},'Public content')));
}
test('mobile disclosure appears before its controlled links in keyboard order and remains initially closed',()=>{
  const html=shell('/');
  const toggle=html.indexOf('aria-controls="market-nav"');
  assert.ok(toggle>0&&toggle<html.indexOf('id="market-nav"'));
  assert.match(html,/aria-expanded="false"/);
  assert.equal((html.match(/href="\/login"/g)||[]).length,1);
  assert.doesNotMatch(html.match(/<header\b[\s\S]*?<\/header>/)[0],/href="\/login"/);
  assert.match(html.match(/<footer\b[\s\S]*?<\/footer>/)[0],/href="\/login"[^>]*>[\s\S]*?<svg\b[\s\S]*?<\/svg>Login<\/a>/);
  assert.match(html,/Apply now/);
  assert.match(html,/href="#market-content"/);
});
test('homepage tokens stay on the homepage; Login lives only in the footer on every public route',()=>{
  // Owner, 26 Nov 2026: customer navigation in the header, business and team entries in the footer.
  // Supersedes the earlier home-only header 'Team login' entry (premium homepage, 23 Nov 2026).
  for(const path of ['/','/agencies']){
    const html=shell(path);
    const header=html.slice(0,html.indexOf('id="market-content"'));
    assert.doesNotMatch(header,/Team login|\/agency-join/);
    assert.match(html.slice(html.indexOf('<footer')),/href="\/login"[^>]*>[\s\S]*?<svg\b[\s\S]*?<\/svg>Login<\/a>/);
  }
  assert.match(shell('/'),/data-market-home="true"/);
  const directory=shell('/agencies');
  assert.match(directory,/data-market-home="false"/);
  assert.match(directory,/Public content/);
});

test('static hero copy is outside the rotating slides and precedes the existing search',()=>{
 const html=home();
 assert.match(html,/<h1 id="home-title">Your future<br\/><em>Beyond borders<\/em>/);
 assert.doesNotMatch(html,/href="#home-search"/);assert.equal((html.match(/type="submit"/g)||[]).length,1);assert.match(html,/<form/);assert.match(html,/<select/);
 assert.equal((html.match(/data-cinematic-slide=/g)||[]).length,4);
 assert.ok(html.indexOf('aria-roledescription="carousel"')<html.indexOf('id="home-title"'));
 assert.ok(html.indexOf('data-cinematic-slide="3"')<html.indexOf('id="home-title"'));
 assert.ok(html.indexOf('aria-roledescription="carousel"')<html.indexOf('id="home-search"'));
 assert.doesNotMatch(html,/hero-alternate/);
});


test('featured content comes only from the supplied catalogue and preserves opportunity scope',()=>{
 const offers=[
  {id:'verified-service',bn:'কাজ',en:'Published work',country:'malaysia',work:'driving',agency:'srp',image:'/market/driving.webp',opportunityType:'verified_service'},
  {id:'information-topic',bn:'তথ্য',en:'Information topic',country:'malaysia',work:'driving',agency:'missing',image:'/market/driving.webp',opportunityType:'information'},
  {id:'broken-mapping',bn:'ভুল',en:'Broken mapping',country:'malaysia',work:'driving',agency:'missing',image:'/market/driving.webp',opportunityType:'verified_service'}
 ];
 const html=home({offers});
 assert.match(html,/Published work/);assert.match(html,/Information topic/);
 assert.doesNotMatch(html,/Broken mapping/);
 assert.match(html,/href="\/jobs\/verified-service\?lang=en&amp;country=malaysia&amp;work=driving&amp;agency=srp&amp;service=verified-service"/);
 assert.match(html,/href="\/jobs\/information-topic\?lang=en&amp;country=malaysia&amp;work=driving&amp;service=information-topic"/);
 // Owner decision (26 Nov 2026): the featured list carries no availability note.
 assert.doesNotMatch(html,/not a guarantee of an active vacancy/);
 assert.doesNotMatch(html,/Apply now|Guaranteed|Customer testimonial/);
});
test('expanded homepage keeps illustrative service cards distinct from booking actions',()=>{
 const html=home();
 for(const slide of cinematic.cinematicHeroSlides)assert.match(html,new RegExp(slide.src.replaceAll('.','\\.')));
 assert.match(html,/No work or service listings are currently published/);
 assert.match(html,/Why PROBASH LINK/);assert.match(html,/Clarity before commitment/);
 // The whole card is a link and the marker-free list stays exposed to VoiceOver.
 const steps = html.split('aria-labelledby="home-process-title"')[1].split('</section>')[0];
 assert.match(steps, /<ol role="list">/);
 assert.deepEqual([...steps.matchAll(/<li><a href="([^"]+)"/g)].map(match => match[1]),
   ['/jobs?lang=en', '/agencies?lang=en', '/contact?lang=en']);
 assert.doesNotMatch(html,/href="\/(?:hajj|flights|travel-booking)/);
 assert.equal((html.match(/aria-roledescription="carousel"/g)||[]).length,1);
});

test('featured topics respect active filters and collapse only equivalent unpinned catalogue topics',()=>{
 const first={id:'one',bn:'এক',en:'First topic',country:'malaysia',work:'driving',agency:'srp',image:'/market/driving.webp',opportunityType:'information',serviceId:'transport'};
 const second={...first,id:'two',en:'Duplicate topic',agency:'other'};
 const html=home({offers:[first,second]});
 assert.match(html,/First topic/);
 assert.doesNotMatch(html,/Duplicate topic/);
 const filtered=home({query:'lang=en&country=malaysia&work=driving&agency=srp',offers:[second,first]});
 assert.match(filtered,/href="\/jobs\/one\?lang=en&amp;country=malaysia&amp;work=driving&amp;agency=srp&amp;service=one"/);
 assert.doesNotMatch(home({query:'lang=en&country=qatar',offers:[first]}),/First topic/);
});

test('one cinematic hero leads to a single search panel then illustrative service cards',()=>{
 const html=home();
 assert.equal((html.match(/<h1\b/g)||[]).length,1);
 assert.equal((html.match(/aria-roledescription="carousel"/g)||[]).length,1);
 assert.doesNotMatch(html,/data-hero-orbit|preservedGallery|heroMap/);
 assert.ok(html.indexOf('id="home-title"')<html.indexOf('id="home-services-title"'));
 assert.ok(html.indexOf('id="home-title"')<html.indexOf('id="home-search"'));
 assert.ok(html.indexOf('id="home-search"')<html.indexOf('id="home-services-title"'));
 assert.equal((html.match(/id="home-search"/g)||[]).length,1);
});

test('public contact links retain context and do not promise a retired WhatsApp flow',()=>{
 const fallback=home({query:'lang=en&country=malaysia'});
 assert.match(fallback,/href="\/apply\?lang=en&amp;country=malaysia"/);
 assert.match(fallback,/href="\/apply\?lang=en&amp;country=malaysia&amp;intent=status"/);
 assert.match(fallback,/href="\/contact\?lang=en&amp;country=malaysia"/);
 for(const slide of cinematic.cinematicHeroSlides)assert.ok(fallback.includes('interest='+slide.id));
 const configured=home({contact:{display:'Configured test contact'}});
 assert.match(configured,/Contact information/);
 assert.match(configured,/href="\/contact\?lang=en"/);
 assert.doesNotMatch(configured,/WhatsApp|start a central inquiry|Configured test contact|href="#home-search"/i);
 const footer=shell('/').split('<footer')[1];
 assert.match(footer,/href="\/contact\?lang=en"[^>]*>.*?Contact information/);
 assert.doesNotMatch(footer,/WhatsApp|Connection setup pending/);
});
test('public pages expose a single navbar without a redundant utility strip',()=>{
 for (const path of ['/','/countries']) {
  const html=shell(path);
  assert.equal((html.match(/<header\b/g)||[]).length,1);
  assert.doesNotMatch(html,/class="mk-utility"|Team login/);
 }
});

test('the shared bar stays on public service and policy pages and outside protected or token routes',()=>{
  const {hasPlatformNavbar}=load('src/components/market/routes.ts',{});
  for(const path of ['/apply','/app-download','/privacy-policy','/workspace','/services/asia','/company/about','/ksa/visa'])
    assert.equal(hasPlatformNavbar(path),true,path);
  for(const path of ['/grand-master','/admin','/login','/ksa/dashboard','/agent/dashboard','/connect/private','/takamol-pay/private'])
    assert.equal(hasPlatformNavbar(path),false,path);
});
