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
const Image=({src,alt,sizes})=>React.createElement('img',{src,alt,sizes});
function load(path,stubs){
  const source=readFileSync(new URL('../../'+path,import.meta.url),'utf8');
  const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
  const exports={};
  vm.runInNewContext(js,{exports,URLSearchParams,require:key=>key.endsWith('.css')?styles:Object.hasOwn(stubs,key)?stubs[key]:require(key)});
  return exports;
}
const visuals=load('src/components/market/visual-assets.ts',{});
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
function home({query='lang=en',empty=false,mode='published'}={}){
  const {default:Home}=load('src/components/market/MarketHome.tsx',{
    './visual-assets':visuals,'next/image':Image,'next/link':Link,'next/navigation':{useRouter:()=>({push:()=>{}})},
    './PublicCatalog':{usePublicCatalog:()=>({agencies:empty?[]:[agency],countries:empty?[]:[country],works:empty?[]:[work],central:true,mode})},
    './navigation':navigation(query),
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
  assert.match(html,/href="#home-search"/);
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
  const {default:Shell}=load('src/components/market/MarketShell.tsx',{
    'next/link':Link,'next/navigation':{usePathname:()=>path,useRouter:()=>({push:()=>{}})},
    '@/components/branding/BrandLogo':()=>React.createElement('span',null,'PROBASH LINK'),
    './navigation':navigation(),'./PublicCatalog':{usePublicOfferings:()=>[]},
    './catalog':{offerContext:()=>({})},'./MarketIcons':{WhatsAppMark:()=>null},
    './MarketContactContext':{useMarketContact:()=>null},
    './MarketTheme':{usePublicTheme:()=>'light',MarketThemeControl:()=>null},
  });
  return renderToStaticMarkup(React.createElement(Shell,{initialTheme:'light'},'Public content'));
}
test('mobile disclosure appears before its controlled links in keyboard order and remains initially closed',()=>{
  const html=shell('/');
  const toggle=html.indexOf('aria-controls="market-nav"');
  assert.ok(toggle>0&&toggle<html.indexOf('id="market-nav"'));
  assert.match(html,/aria-expanded="false"/);
  assert.match(html,/href="\/login"[^>]*>.*?Team login/);
  assert.match(html,/href="#market-content"/);
});
test('homepage tokens and Team login entry do not activate on other public routes',()=>{
  assert.match(shell('/'),/data-market-home="true"/);
  const directory=shell('/agencies');
  assert.match(directory,/data-market-home="false"/);
  assert.doesNotMatch(directory,/Team login/);
  assert.match(directory,/Public content/);
});
