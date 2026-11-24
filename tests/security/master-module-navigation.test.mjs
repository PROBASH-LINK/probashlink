import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const transpile=source=>ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const routeModule={exports:{}};vm.runInNewContext(transpile(readFileSync('src/lib/master-dashboard/menu-routes.ts','utf8')),{module:routeModule,exports:routeModule.exports,URL});
const path=process.env.MASTER_NAV_BASELINE==='true'?'output/work-checkpoint-20261124/before/MasterModuleNavigation.tsx':'src/components/master-dashboard/MasterModuleNavigation.tsx';
function harness(company){
 const pushed=[],sandboxModule={exports:{}};
 const deps={react:{createContext:()=>({Provider:'provider'})},'react/jsx-runtime':{jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})},'next/link':{},'next/navigation':{useRouter:()=>({push:url=>pushed.push(url)})},'lucide-react':{},'@/lib/master-dashboard/menu-routes':routeModule.exports,'./master-dashboard.module.css':{}};
 vm.runInNewContext(transpile(readFileSync(path,'utf8')),{exports:sandboxModule.exports,module:sandboxModule,require:name=>{assert.ok(Object.hasOwn(deps,name));return deps[name];}});
 const tree=sandboxModule.exports.MasterModuleContent({company,children:null});
 const handlers=tree.props.children.props;
 function link(href,extra={}){const attrs=new Map(Object.entries({href,...extra}));const anchor={getAttribute:key=>attrs.get(key)??null,setAttribute:(key,value)=>attrs.set(key,value),hasAttribute:key=>attrs.has(key)};return {anchor,target:{closest:tag=>tag==='a'?anchor:null},attrs};}
 function event(l,extra={}){return {button:0,defaultPrevented:false,ctrlKey:false,metaKey:false,altKey:false,shiftKey:false,target:l.target,preventDefault(){this.defaultPrevented=true;},stopPropagation(){this.stopped=true;},...extra};}
 return {handlers,pushed,link,event};
}
for(const company of ['alislah','thawabet','srp','mahmuda','ayman']){
 const original=company==='alislah'?'/management/dashboard/reports?tab=summary#totals':`/management/agencies/${company}?module=reports&tab=summary#totals`;
 const expected=`/admin/companies/${company}/reports?tab=summary#totals`;
 test(`${company}: ordinary and native Ctrl-click preserve the same Master module and selectors`,()=>{
  const h=harness(company),l=h.link(original),e=h.event(l);h.handlers.onClickCapture(e);assert.deepEqual(h.pushed,[expected]);assert.equal(e.defaultPrevented,true);
  const ctrl=h.event(l,{ctrlKey:true});h.handlers.onClickCapture(ctrl);assert.equal(l.attrs.get('href'),expected);assert.equal(ctrl.defaultPrevented,false);assert.equal(h.pushed.length,1);
  const later=h.event(l);h.handlers.onClickCapture(later);assert.deepEqual(h.pushed,[expected,expected],'Next Link old props must not restore the organization URL');
 });
 test(`${company}: middle-click, context menu and named new-tab targets retain native browser behavior`,()=>{
  const h=harness(company);
  for(const kind of ['middle','context','target','meta','shift']){const l=h.link(original,kind==='target'?{target:'_blank'}:{});const e=h.event(l,kind==='middle'?{button:1}:kind==='meta'?{metaKey:true}:kind==='shift'?{shiftKey:true}:{});
   if(kind==='middle')h.handlers.onAuxClickCapture(e);else if(kind==='context')h.handlers.onContextMenuCapture(e);else h.handlers.onClickCapture(e);
   assert.equal(l.attrs.get('href'),expected);assert.equal(e.defaultPrevented,false);assert.deepEqual(h.pushed,[]);
  }
 });
}
test('downloads, external URLs, other-company links and cancelled events stay untouched',()=>{
 const h=harness('srp');for(const [href,attrs,extra] of [
  ['/management/agencies/srp?module=reports',{download:''},{}],['https://example.invalid/report',{},{}],['/management/agencies/ayman?module=reports',{},{}],['/management/agencies/srp?module=reports',{},{defaultPrevented:true}],['http://[',{},{}],
 ]){const l=h.link(href,attrs);h.handlers.onClickCapture(h.event(l,extra));assert.equal(l.attrs.get('href'),href);assert.deepEqual(h.pushed,[]);}
 const l=h.link('/management/agencies/srp?module=reports');h.handlers.onAuxClickCapture(h.event(l,{button:2}));assert.equal(l.attrs.get('href'),'/management/agencies/srp?module=reports');
});
