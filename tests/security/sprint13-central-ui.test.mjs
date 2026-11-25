import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import * as React from 'react';
import * as jsx from 'react/jsx-runtime';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import * as registry from '../../src/lib/access-control/registry.ts';
import * as contract from '../../src/lib/central-dashboard/data-contract.ts';
import {enterpriseModules} from '../fixtures/enterprise-shell.mjs';

const a = {agencyId:'one',name:'First fixture',state:'active',permissions:['staff.task.view','staff.task.edit','report.view']};
const b = {agencyId:'two',name:'Second fixture',state:'inherited',permissions:['finance.receipt.view']};
const now='2026-11-24T03:00:00+00:00';
function workspace(agencyId,view,extra={}) {
  return {agencyId,view,resource:view,asOf:now,page:0,total:0,state:'empty',metrics:[],rows:[],hasMore:false,...extra};
}
function harness() {
  const state = {language:'en',calls:[],assignments:{status:200,data:{assignments:[a,b]}},page:workspace('one','overview')};
  const modules = new Map([['react',React],['react/jsx-runtime',jsx],['@/lib/access-control/registry',registry],
    ['@/lib/central-dashboard/data-contract',contract],['./central-dashboard.module.css',{default:{}}],
    ['lucide-react',new Proxy({}, {get:()=>()=>React.createElement('i')})],
    ['@/utils/supabase/client',{createClient:async()=>{throw Error('unexpected auth call during render');}}],
    ['@/components/master-dashboard/MasterDashboardPreferences',{useMasterLanguage:()=>({language:state.language,setLanguage(){}})}],
    ['./use-central-data',{useCentralData(url) {
      if (!url) return null;
      state.calls.push(url);
      return url==='/api/central/assignments' ? state.assignments : state.page===null ? null : {status:200,data:state.page};
    }}],...enterpriseModules(React,()=>state.language)]);
  function load(file) {
    const code = ts.transpileModule(readFileSync(new URL('../../src/components/central-dashboard/'+file,import.meta.url),'utf8'),
      {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
    const exports={};
    vm.runInNewContext(code,{exports,URL,URLSearchParams,Date,require(name){
      assert.ok(modules.has(name),'Unknown module '+name);return modules.get(name);
    }});
    return exports;
  }
  const ui=load('central-ui.ts');modules.set('./central-ui',ui);
  const panels=load('CentralSections.tsx');modules.set('./CentralSections',panels);
  const page=load('CentralDashboard.tsx').default;
  const render=(component,props={})=>renderToStaticMarkup(React.createElement(component,props));
  const list=props=>render(panels.AgencySection,{assignment:a,section:'tasks',language:'en',revision:0,
    denied(){},refresh(){},filter:panels.initialFilter,apply(){},done(){},...props});
  return {state,ui,panels,render,page,list};
}

test('only verified assigned agencies enter the selector; invalid, duplicate, four and revoked choices never expose records',()=>{
  const f=harness();
  const fake=Array.from({length:105},(_,i)=>({...a,agencyId:'agency-'+i,name:'Fixture '+i}));
  for(let n=0;n<=3;n++) {
    f.state.calls=[];f.state.assignments.data.assignments=fake.slice(0,n);
    const html=f.render(f.page);
    assert.equal(f.ui.assignmentsFrom(f.state.assignments.data).length,n);
    assert.equal((html.match(/<option\b/g)||[]).length,n);
    if(n===0){assert.ok(html.includes('No active agency assignments.'));assert.deepEqual(f.state.calls,['/api/central/assignments']);}
  }
  for(const invalid of [[a,a],fake.slice(0,4),[{...a,permissions:['bad.key']}],[{...a,state:'revoked'}]]) {
    assert.equal(f.ui.assignmentsFrom({assignments:invalid}),null);
  }
  f.state.assignments.data.assignments=[a,b];f.state.calls=[];
  const html=f.render(f.page,{selectedAgency:'unassigned'});
  assert.ok(html.includes('This agency is no longer available'));assert.deepEqual(f.state.calls,['/api/central/assignments']);
});

test('real dashboard and module visibility respond to isolated grants and selected language',()=>{
  const f=harness();const first=f.render(f.page,{selectedAgency:a.agencyId});
  assert.ok(first.includes('Tasks'));assert.ok(!first.includes('>Finance</button>'));
  assert.ok(first.includes('Central Admin'));assert.ok(first.includes('Sign out'));
  f.state.page=workspace('two','overview');const second=f.render(f.page,{selectedAgency:b.agencyId});
  assert.ok(second.includes('>Finance</button>'));assert.ok(!second.includes('>Tasks</button>'));
  f.state.language='bn';const bn=f.render(f.page,{selectedAgency:b.agencyId});
  assert.ok(bn.includes('সেন্ট্রাল অ্যাডমিন'));assert.ok(bn.includes('আর্থিক তথ্য'));assert.ok(bn.includes('সাইন আউট'));
  assert.ok(!f.ui.availableSections({...a,permissions:['activity.audit']},[a]).includes('audit'));
  assert.ok(!f.ui.availableSections({...b,permissions:['finance.payment.approve']},[b]).includes('finance'));
});

test('loading, zero, missing source, denied, and stale cross-agency records render distinctly',()=>{
  const f=harness();f.state.page=null;assert.ok(f.list().includes('Loading verified data'));
  f.state.page=workspace('one','tasks',{metrics:[{key:'tasks',label:'Tasks',state:'empty',value:0}]});
  const empty=f.list();assert.ok(empty.includes('Verified empty'));assert.ok(empty.includes('<strong>0</strong>'));
  f.state.page=workspace('one','tasks',{state:'unavailable',total:null,metrics:[{key:'tasks',label:'Tasks',state:'unavailable',value:null}]});
  const missing=f.list();assert.ok(missing.includes('Source unavailable'));assert.ok(!missing.includes('<strong>0</strong>'));
  f.state.page=workspace('one','tasks',{state:'denied',total:null});assert.ok(f.list().includes('Access denied'));
  for(const extra of [{agencyId:'two'},{page:1},{resource:'staff'},{view:'staff'}]) {
    f.state.page=workspace('one','tasks',{state:'available',rows:[{id:'1',label:'Private fixture',status:'open'}],...extra});
    assert.ok(!f.list().includes('Private fixture'));
  }
});

test('comparison requests only currently delegated reporting agencies and explicit task offers remain record-bound',()=>{
  const f=harness();f.state.page=workspace('one','overview');
  const compared=f.render(f.panels.AgencyComparison,{assignments:[a,b],language:'en',revision:0,denied(){}});
  assert.ok(compared.includes('Access denied'));assert.equal(f.state.calls.length,1);
  assert.match(f.state.calls[0],/agency=one/);assert.match(f.state.calls[0],/compare=1/);
  const task={id:'73',label:'ফলো-আপ #73',status:'new',action:{kind:'status',current:'new',options:['completed'],version:'11',revision:'a'.repeat(64)}};
  f.state.page=workspace('one','tasks',{state:'available',total:1,rows:[task]});
  const editable=f.list();assert.ok(editable.includes('Follow-up #73'));assert.ok(editable.includes('Review change'));
  assert.match(editable,/<option value="new" disabled="" selected="">new<\/option>/);
  assert.ok(!f.list({assignment:{...a,permissions:['staff.task.view']}}).includes('Review change'));
  f.state.page=workspace('one','tasks',{state:'available',total:1,rows:[{...task,action:undefined}]});
  assert.ok(f.list().includes('Read-only workspace view'));
});

test('agency-report stage counts show their own source and observation time when the record list is unavailable',()=>{
  const f=harness();
  const assignment={...a,permissions:['medical.view']};
  const sourceTime='2026-11-22T06:15:00Z';
  const keys=[['medicalFit','Medical FIT','মেডিকেল ফিট'],['visaStamped','Visa stamping','ভিসা স্ট্যাম্পিং'],
    ['bmetPermission','BMET permission','বিএমইটি অনুমতি'],['flightConfirmed','Confirmed flights','নিশ্চিত ফ্লাইট']];
  f.state.page=workspace('one','recruitment',{resource:'medical',state:'unavailable',total:null,
    metrics:[{key:'medicalFit',label:'মেডিকেল ফিট',value:9,state:'available',source:'agency-report',asOf:sourceTime}]});
  for (const [language,source,listMessage] of [['en','Agency report','The record list is unavailable.'],
    ['bn','এজেন্সির রিপোর্ট','বিস্তারিত রেকর্ডের তালিকা পাওয়া যাচ্ছে না।']]) {
    const html=f.list({assignment,language,section:'recruitment',filter:{q:'',status:'',page:0,resource:'medical'}});
    assert.ok(html.includes(source));assert.ok(html.includes(listMessage));assert.ok(html.includes('dateTime="'+sourceTime+'"'));
    assert.ok(html.includes(language==='en'?'<strong>9</strong>':'<strong>৯</strong>'));
    assert.ok(!html.includes('No matching records.'));assert.ok(!html.includes('কোনো রেকর্ড পাওয়া যায়নি।'));
  }
  f.state.page=workspace('one','overview',{state:'available',metrics:keys.map(([key,,label])=>
    ({key,label,value:2,state:'available',source:'agency-report',asOf:sourceTime}))});
  const overview=f.list({assignment,section:'overview'});
  for(const [,english] of keys)assert.ok(overview.includes(english));
});
