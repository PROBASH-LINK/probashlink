import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
function load(file,dependencies={}){
 const sandboxModule={exports:{}};
 const source=readFileSync(file,'utf8');
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
 vm.runInNewContext(code,{module:sandboxModule,exports:sandboxModule.exports,URLSearchParams,AbortController,require:name=>{
  if(Object.hasOwn(dependencies,name))return dependencies[name];
  throw Error('Unexpected dependency: '+name);
 }});
 return sandboxModule.exports;
}
const countries=load('src/lib/finance/country-scope.ts');
const inbox=load('src/lib/leads/inbox.ts',{'@/lib/finance/country-scope':countries,'@/lib/reports/country-report':{leadCountryFilter:()=>{throw Error('No database query expected');}}});
const inert=()=>null;
function harness({leadView='new',company='alislah',withActor=true,globalCountry='Saudi Arabia'}={}){
 const states=[],refs=[],queries=[],requests=[];let stateIndex=0,refIndex=0;
 const actor=withActor?{username:'fixture-staff',name:'Fixture Staff',admin:false}:null;
 const props={actor,verifiedUserId:'fixture-auth-id',selectedId:null,onSelect:inert,onOpenConversation:async()=>{},onBack:inert,actorUnavailable:!actor,onReconnect:inert,
  workspace:{key:company,readOnly:true,href:module=>'/existing/'+company+'?module='+module,read:async(url,signal)=>{requests.push({url,signal});return {rows:[],total:90,today:'2026-11-24'};},openConversation:async()=>null}};
 const react={useState:initial=>{const i=stateIndex++;if(!(i in states))states[i]=typeof initial==='function'?initial():initial;return [states[i],value=>{states[i]=typeof value==='function'?value(states[i]):value;}];},useRef:initial=>{const i=refIndex++;return refs[i]??(refs[i]={current:initial});},useEffect:inert};
 const jsx={jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props}),Fragment:'fragment'};
 const source=load('src/components/live-chat/LeadInbox.tsx',{
  react,'react/jsx-runtime':jsx,'@/components/branding/BrandLogo':inert,'@/components/notifications/LeadReadReceipt':{LeadReadReceipt:inert},
  '@tanstack/react-query':{useQuery:options=>{queries.push(options);return {data:{rows:[],total:90,today:'2026-11-24'},isError:false,isPending:false,isFetching:false,refetch:inert};},useQueryClient:()=>({invalidateQueries:inert})},
  'next/link':inert,'next/navigation':{useSearchParams:()=>new URLSearchParams({view:'leads',lead_view:leadView}),useRouter:()=>({push:inert})},
  'lucide-react':new Proxy({},{get:()=>inert}),'react-hot-toast':{success:inert,error:inert},
  '@/context/CountryContext':{useCountry:()=>({selectedCountry:globalCountry})},
  '@/lib/supabase':{isReadOnlyPreview:true,supabase:{from:()=>{throw Error('No database write permitted');}}},
  '@/lib/leads/inbox':inbox,'@/lib/finance/country-scope':countries,'next/dynamic':()=>inert,
  '@/components/dashboard/my-leads/ApplyLeadDetails':inert,'./LeadReportDrilldown':inert,'./LeadCandidateLink':inert,'./LeadInbox.module.css':new Proxy({},{get:(_,key)=>String(key)}),'./lead-inbox-feed':{useLeadInboxFeed:inert},
 });
 let tree;
 const render=()=>{stateIndex=0;refIndex=0;queries.length=0;tree=source.LeadInbox(props);return tree;};
 const nodes=()=>{const found=[];function walk(node){if(Array.isArray(node)){node.forEach(walk);return;}if(!node||typeof node!=='object')return;found.push(node);walk(node.props?.children);}walk(tree);return found;};
 const labelled=label=>{const node=nodes().find(n=>n.props?.['aria-label']===label);assert.ok(node,'Missing control '+label);return node;};
 const viewButton=label=>{const node=nodes().find(n=>n.type==='button'&&n.props?.children===label);assert.ok(node);return node;};
 render();return {render,nodes,labelled,viewButton,queries,requests};
}

test('country filter exposes existing supported destinations, not just the global selection',()=>{
 const h=harness({globalCountry:'Unrecognized saved value'});
 const select=h.labelled('Lead country');
 const options=h.nodes().filter(n=>n.type==='option').map(n=>n.props.value);
 assert.deepEqual(options,['All',...countries.REPORT_COUNTRIES]);
 assert.ok(options.includes('Malaysia'));assert.ok(options.includes('Italy'));assert.ok(options.includes('Qatar'));
 assert.equal(options.includes('Unrecognized saved value'),false);assert.equal(new Set(options).size,options.length);
 assert.equal(select.props.value,'All');
});
for(const [view,label]of [['new','New'],['all','All leads'],['today','Today'],['overdue','Overdue']]){
 test('saved '+view+' lead view opens the matching tab and read query',async()=>{
  const h=harness({leadView:view});assert.equal(h.viewButton(label).props['aria-pressed'],true);
  await h.queries[0].queryFn({signal:new AbortController().signal});
  const params=new URL(h.requests[0].url,'http://localhost').searchParams;
  assert.equal(params.get('view'),'inbox');assert.equal(params.get('status'),view);
 });
}
test('unrecognized lead view falls back to New without adding a request parameter',async()=>{
 const h=harness({leadView:'all&agency=other'});assert.equal(h.viewButton('New').props['aria-pressed'],true);
 await h.queries[0].queryFn({signal:new AbortController().signal});
 const params=new URL(h.requests[0].url,'http://localhost').searchParams;
 assert.equal(params.get('status'),'new');assert.equal(params.has('agency'),false);
});
for(const company of ['alislah','srp']){
 test(company+': changing country resets pagination and retains the scoped reader/cache identity',async()=>{
  const h=harness({company,leadView:'all'});
  h.labelled('Next lead page').props.onClick();h.render();
  h.labelled('Next lead page').props.onClick();h.render();
  h.labelled('Lead country').props.onChange({target:{value:'Malaysia'}});h.render();
  const key=JSON.parse(h.queries[0].queryKey[1]);assert.equal(key[0],company);assert.equal(key[1],'fixture-auth-id');assert.equal(key[2],'fixture-staff');assert.equal(key[3],false);
  const signal=new AbortController().signal;await h.queries[0].queryFn({signal});
  assert.equal(h.requests.length,1);assert.equal(h.requests[0].signal,signal);
  const params=new URL(h.requests[0].url,'http://localhost').searchParams;
  assert.equal(params.get('page'),'0');assert.equal(params.get('country'),'Malaysia');assert.equal(params.get('status'),'all');assert.equal(params.has('agency'),false);
 });
}
test('changing a display filter does not enable lead reads without a verified reader',()=>{
 const h=harness({withActor:false});h.labelled('Lead country').props.onChange({target:{value:'Qatar'}});h.render();
 assert.equal(h.queries[0].enabled,false);assert.equal(h.queries[1].enabled,false);assert.equal(h.requests.length,0);
});
