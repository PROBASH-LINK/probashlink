import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import test from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';

// The public shell fixes the Aurora palette while preserving both languages and navigation.

const require=createRequire(import.meta.url);
const read=path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8');
const styles=new Proxy({},{get:(_,key)=>key==='__esModule'?true:key==='default'?styles:String(key)});
const Link=({href,children,...props})=>{delete props.scroll;delete props.onNavigate;delete props.prefetch;return React.createElement('a',{href,...props},children);};
function load(path,stubs){
  const js=ts.transpileModule(read(path),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
  const exports={};
  vm.runInNewContext(js,{exports,URLSearchParams,require:key=>key.endsWith('.css')?styles:Object.hasOwn(stubs,key)?stubs[key]:require(key)});
  return exports;
}
function navigation(query='lang=en'){
  const params=new URLSearchParams(query),lang=params.get('lang')==='en'?'en':'bn';
  return {useMarketReady:()=>true,useMarket:()=>({lang,params,t:(bnText,en)=>lang==='en'?en:bnText,href:(path,updates={})=>{
    const next=new URLSearchParams(lang==='en'?'lang=en':'');
    for(const[k,v]of Object.entries(updates)){if(v)next.set(k,v);else next.delete(k);}
    return path+(next.size?'?'+next:'');
  }})};
}
const theme=load('src/components/market/theme.ts',{});
const marketTheme=query=>load('src/components/market/MarketTheme.tsx',{'./theme':theme,'./navigation':navigation(query)});

test('legacy cookies and theme hints always render Aurora on the server',()=>{
  assert.equal(theme.publicThemeCookie,'probashlink-market-theme');
  const {usePublicTheme, MarketThemeControl}=marketTheme();
  const Probe=({initial})=>React.createElement('span',null,usePublicTheme(initial));
  for(const value of [undefined,'light','dark','system','invalid']){
    assert.equal(theme.publicThemePreference(value),'dark');
    assert.equal(renderToStaticMarkup(React.createElement(Probe,{initial:value})),'<span>dark</span>');
    assert.equal(renderToStaticMarkup(React.createElement(MarketThemeControl,{value})), '');
  }
});

test('the public shell uses Aurora with responsive language and navigation controls',()=>{
  for(const value of ['dark','light','system']){
    const {default:Shell,PersistentPublicNavbar}=load('src/components/market/MarketShell.tsx',{
      './agency-navigation':{aiCategories:[],visaRegions:[]},'./routes':{hasPlatformNavbar:()=>true,isCompanyHome:()=>false,isMarketPath:()=>true},
      './PublicNavbarContext':{useNavbarOfferings:()=>[],useMedicalNavbar:()=>false,usePublishMedicalNavbar:()=>{}},'@/components/useBrowserLocation':{useBrowserLocation:()=>({hostname:'localhost'})},'@/components/branding/BrandLogo':()=>null,'./PublicChannels':{FloatingContact:()=>null,PublicSocialLinks:()=>null},
      './navbar-motion':{startNavbarMotion:()=>()=>{}},'next/link':Link,'next/navigation':{usePathname:()=>'/',useRouter:()=>({push:()=>{}})},
      './navigation':navigation(),'./PublicCatalog':{usePublicOfferings:()=>[]},
      './catalog':{offerContext:()=>({})},'./MarketIcons':{WhatsAppMark:()=>null},
      './MarketContactContext':{useMarketContact:()=>null},
      './MarketTheme':marketTheme(),
    });
    const html=renderToStaticMarkup(React.createElement(React.Fragment,null,React.createElement(Shell,{initialTheme:value},'Public content'),React.createElement(PersistentPublicNavbar)));
    assert.match(html,/data-market-theme="dark"/);
    assert.match(html,/class="mk-lang"/);
    assert.match(html,/class="mk-menu-toggle"/);
    assert.doesNotMatch(html,/data-market-theme="light"|mk-theme-row|Switch to (dark|light) mode|data-theme-switch/);
  }
});

test('Aurora keeps palette, focus and reduced-motion rules in the shared stylesheet',()=>{
  const css=read('src/styles/aurora.css');
  for(const token of ['#090f1f','#0b1f3a','#15243c','#43d9ef','#8b5cf6','#e8edf7'])assert.ok(css.includes(token),token);
  assert.match(css,/:focus-visible/);
  assert.match(css,/prefers-reduced-motion:reduce/);
});
