import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import test from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';

// Owner, 27 Nov 2026: the public site gains a dark/light switch beside the language toggle. Dark stays the default;
// the choice is a cookie the server reads, so the chosen theme is in the first HTML. The light theme only redefines
// the colour tokens in market.css.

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

test('the cookie decides the theme; anything but "light" is the dark default',()=>{
  assert.equal(theme.publicThemeCookie,'probashlink-market-theme');
  for(const value of [undefined,'','dark','system','auto','LIGHT'])assert.equal(theme.publicThemePreference(value),'dark',String(value));
  assert.equal(theme.publicThemePreference('light'),'light');
  assert.equal(theme.publicThemeFromPreference('system'),'dark');
});

test('usePublicTheme renders the server value until the visitor switches',()=>{
  const {usePublicTheme}=marketTheme();
  const Probe=({initial})=>React.createElement('span',null,usePublicTheme(initial));
  assert.equal(renderToStaticMarkup(React.createElement(Probe,{initial:'light'})),'<span>light</span>');
  assert.equal(renderToStaticMarkup(React.createElement(Probe,{initial:'dark'})),'<span>dark</span>');
  assert.equal(renderToStaticMarkup(React.createElement(Probe,{initial:'system'})),'<span>dark</span>');
});

test('the switch names the theme it leads to, in the page language, as an icon button or a drawer row',()=>{
  const {MarketThemeControl}=marketTheme();
  const dark=renderToStaticMarkup(React.createElement(MarketThemeControl,{value:'dark'}));
  assert.match(dark,/^<button type="button" class="mk-icon-action mk-theme" aria-label="Switch to light mode" title="Switch to light mode"><svg [^>]*class="lucide lucide-sun[^"]*"[^>]*aria-hidden="true"/);
  const light=renderToStaticMarkup(React.createElement(MarketThemeControl,{value:'light'}));
  assert.match(light,/aria-label="Switch to dark mode"[^>]*><svg [^>]*class="lucide lucide-moon/);
  const row=renderToStaticMarkup(React.createElement(MarketThemeControl,{value:'dark',variant:'row'}));
  assert.match(row,/^<button type="button" class="mk-theme-row"><svg [^>]*lucide-sun[^]*<\/svg>Switch to light mode<\/button>$/);
  const bengali=renderToStaticMarkup(React.createElement(marketTheme('').MarketThemeControl,{value:'dark'}));
  assert.match(bengali,/aria-label="লাইট মোডে দেখুন"/);
});

test('the shell carries the theme on data-market-theme and shows the switch in the bar, the drawer and the desktop actions',()=>{
  for(const value of ['dark','light']){
    const {default:Shell,PersistentPublicNavbar}=load('src/components/market/MarketShell.tsx',{
      './agency-navigation':{aiCategories:[],visaRegions:[]},'./routes':{hasPlatformNavbar:()=>true,isCompanyHome:()=>false,isMarketPath:()=>true},
      './PublicNavbarContext':{useNavbarOfferings:()=>[],useMedicalNavbar:()=>false,usePublishMedicalNavbar:()=>{}},'@/components/useBrowserLocation':{useBrowserLocation:()=>({hostname:'localhost'})},'@/components/branding/BrandLogo':()=>null,'./PublicChannels':{FloatingContact:()=>null,PublicSocialLinks:()=>null},
      './navbar-motion':{startNavbarMotion:()=>()=>{}},'next/link':Link,'next/navigation':{usePathname:()=>'/',useRouter:()=>({push:()=>{}})},
      './navigation':navigation(),'./PublicCatalog':{usePublicOfferings:()=>[]},
      './catalog':{offerContext:()=>({})},'./MarketIcons':{WhatsAppMark:()=>null},
      './MarketContactContext':{useMarketContact:()=>null},
      './MarketTheme':{usePublicTheme:()=>value,MarketThemeControl:({value:v,variant})=>React.createElement('button',{'data-theme-switch':v,'data-variant':variant||'icon'})},
    });
    const html=renderToStaticMarkup(React.createElement(React.Fragment,null,React.createElement(Shell,{initialTheme:value},'Public content'),React.createElement(PersistentPublicNavbar)));
    assert.match(html,new RegExp('^<div class="market" lang="en" data-market-theme="'+value+'"'));
    const switches=[...html.matchAll(/<button data-theme-switch="(\w+)" data-variant="(\w+)">/g)].map(m=>m[1]+':'+m[2]);
    assert.deepEqual(switches,[value+':icon',value+':row',value+':icon']);
    // The bar's switch follows BN/EN; the drawer row comes after the drawer's buttons.
    assert.match(html,/class="mk-lang"[^]*?<\/a><button data-theme-switch="\w+" data-variant="icon"><\/button><\/div><button type="button" class="mk-menu-toggle"/);
    assert.match(html,/<div class="mk-mobile-actions">[^]*?<button data-theme-switch="\w+" data-variant="row"><\/button><\/div><\/nav>/);
  }
});

test('the light theme redefines colour tokens only, and the dark islands keep white text',()=>{
  const css=read('src/components/market/market.css');
  const light=css.slice(css.indexOf('.market[data-market-theme=light] {'),css.indexOf('}',css.indexOf('.market[data-market-theme=light] {')));
  for(const token of ['--pl-bg','--pl-surface','--pl-text-strong','--pl-text','--pl-text-2','--pl-link','--pl-line','--pl-control','--pl-focus','--pl-focus-ring'])assert.ok(light.includes(token+':'),token);
  for(const token of ['--pl-fs-','--pl-s1','--pl-r-','--pl-font-','--pl-header-h','--pl-accent:'])assert.ok(!light.includes(token),token+' must not change in the light theme');
  assert.match(css,/:root:has\(\.market\[data-market-theme=light\]\) \{background-color:#F3F7FB\}/);
  assert.match(css,/\.market\[data-market-theme=light\]\{color-scheme:light\}/);
  // Text that used to be hard-coded white now follows the theme; fills that stay navy keep white text.
  assert.doesNotMatch(css,/\.pl-faq summary\{[^}]*color:#fff/);
  assert.match(css,/\.pl-chip\[aria-pressed=true\]\{[^}]*color:#fff/);
  const home=read('src/components/market/home.module.css');
  assert.match(home,/\.dockTitle\{[^}]*color:#fff\}/);
  assert.match(home,/\.dock :global\(\.pl-field\)>span\{color:#fff\}/);
  assert.match(read('src/components/market/CinematicHero.module.css'),/\.frame\{background:#0B1533;color:#E6F4FC\}/);
});
