import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import * as React from 'react';
import {enterpriseModules} from '../fixtures/enterprise-shell.mjs';
import * as jsx from 'react/jsx-runtime';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import Link from 'next/link.js';
import * as registry from '../../src/lib/access-control/registry.ts';
import * as central from '../../src/lib/central-dashboard/data-contract.ts';

const userId='16000000-0000-4000-8000-000000000001',now='2026-11-24T07:00:00Z';
const required='marketing.dashboard.view';
const a={agencyId:'alpha',name:'Synthetic Alpha',role:'marketing_staff',permissions:[required,'lead.view','lead.edit','inquiry.view','inquiry.edit','campaign.view','campaign.report.view','whatsapp.view','staff.task.view','staff.task.edit','marketing.report.view','audit.view']};
const b={agencyId:'beta',name:'Synthetic Beta',role:'marketing_staff',permissions:[required,'lead.view']};
const page=(section='overview',extra={})=>({agencyId:a.agencyId,userId,role:'marketing_staff',section,asOf:now,state:'available',rows:[],metrics:[],total:0,hasMore:false,page:0,...extra});
const detail=(section='leads',extra={})=>({userId,role:'marketing_staff',agencyId:a.agencyId,section,id:'16',record:{id:'16',label:'Synthetic record',status:'New',source:'Meta',owner:'self',followUpAt:null},
  actions:['status','followup'],statusOptions:['New','Interested'],note:null,history:[],historyState:'empty',revision:'a'.repeat(64),...extra});
function harness(){
  const state={assignments:[a],language:'en',status:200,workspace:page(),detail:detail(),requests:[],binding:null};
  const modules=new Map(Object.entries({'react':React,'react/jsx-runtime':jsx,'lucide-react':new Proxy({},{get:()=>()=>React.createElement('i')}),
    'next/link':Link,'@/lib/access-control/registry':registry,'../access-control/registry':registry,'@/lib/central-dashboard/data-contract':central,'../central-dashboard/data-contract':central,
    '@/utils/supabase/client':{createClient(){throw Error('Unexpected auth operation');}},'@/components/master-dashboard/MasterDashboardPreferences':{
      useMasterLanguage:()=>({language:state.language,setLanguage(){}})}}));
  for(const [name,value] of enterpriseModules(React,()=>state.language))modules.set(name,value);
  function load(path,...aliases){
    const js=ts.transpileModule(readFileSync(new URL('../../src/'+path,import.meta.url),'utf8'),{compilerOptions:{
      module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
    const exports={};vm.runInNewContext(js,{exports,URL,URLSearchParams,Date,require(name){
      if(name.endsWith('.module.css'))return {default:{}};
      assert.ok(modules.has(name),'Unknown dependency '+name);return modules.get(name);}});
    for(const alias of aliases)modules.set(alias,exports);return exports;
  }
  const contract=load('lib/marketing-dashboard/contract.ts','@/lib/marketing-dashboard/contract');
  const access={useCentralData(url){
    if(!url)return null;
    state.requests.push(url);
    if(url==='/api/marketing-dashboard/context')return {status:state.status,data:{userId,asOf:now,assignments:state.assignments,binding:state.binding??contract.marketingAssignmentBinding(state.assignments)}};
    if(url.startsWith('/api/marketing-dashboard/detail?'))return state.detail?{status:200,data:state.detail}:null;
    return state.workspace?{status:200,data:state.workspace}:null;
  }};
  modules.set('@/components/central-dashboard/use-central-data',access);modules.set('./use-central-data',access);
  load('components/central-dashboard/central-ui.ts','./central-ui','@/components/central-dashboard/central-ui');
  load('components/central-dashboard/CentralSections.tsx','@/components/central-dashboard/CentralSections');
  load('lib/agency-dashboard/contract.ts','@/lib/agency-dashboard/contract');
  load('components/agency-dashboard/presentation.ts','@/components/agency-dashboard/presentation');
  load('lib/staff-dashboard/contract.ts','@/lib/staff-dashboard/contract');
  load('components/staff-dashboard/presentation.ts','./presentation');
  load('components/staff-dashboard/StaffActions.tsx','@/components/staff-dashboard/StaffActions');
  const presentation=load('components/marketing-dashboard/presentation.ts','./presentation');
  const record=load('components/marketing-dashboard/MarketingRecord.tsx','./MarketingRecord');
  load('components/marketing-dashboard/MarketingWorkspace.tsx','./MarketingWorkspace');
  const dashboard=load('components/marketing-dashboard/MarketingDashboard.tsx').default;
  const render=(section='overview',agency)=>renderToStaticMarkup(React.createElement(dashboard,{initialSection:section,selectedAgency:agency}));
  const showRecord=(section='leads',assignment=a)=>renderToStaticMarkup(React.createElement(record.default,{id:'16',assignment,section,userId,language:state.language,revision:0,denied(){},done(){}}));
  return {state,presentation,record,render,showRecord};
}
test('one required entry grant and isolated module permissions drive the bilingual dashboard',()=>{
  const {state,render}=harness();const first=render();
  for(const word of ['Marketing Dashboard','Leads','Meta Lead Ads submissions','Inquiries','Campaigns','Official Meta inbox','Marketing reports','My activity','Sign out'])assert.ok(first.includes(word),word);
  assert.ok(first.includes('href="/management/agencies/access-control">My workspaces</a>'));
  state.language='bn';const bn=render();assert.ok(bn.includes('আমার কর্মক্ষেত্র'));assert.ok(bn.includes('মার্কেটিং ড্যাশবোর্ড'));assert.ok(bn.includes('ফলো-আপের কাজ'));
  state.language='en';state.assignments=[b];state.workspace=page('overview',{agencyId:'beta'});
  assert.ok(!render().includes('>Official Meta inbox</button>'));assert.ok(!render().includes('>Campaigns</button>'));
  state.assignments=[{...a,permissions:['lead.view']}];state.requests=[];assert.ok(!render().includes('Synthetic Alpha'));assert.equal(state.requests.length,1);
});
test('exact user/agency/role binding and row scope prevent stale data across browser selections and revocation',()=>{
  const {state,render,showRecord}=harness();state.assignments=[a,b];assert.ok(render().includes('Select an assigned agency'));
  const many=Array.from({length:101},(_,i)=>({...b,agencyId:'tenant-'+i,name:'Office '+i}));state.assignments=many;state.requests=[];
  assert.ok(render().includes('Office 100'));assert.equal(state.requests.length,1);
  state.assignments=[a,b];state.requests=[];assert.ok(render('leads','foreign').includes('Access denied'));assert.equal(state.requests.length,1);
  for(const extra of [{userId:'other'},{agencyId:'beta'},{role:'operations_staff'},{section:'inquiries'},{page:1}]){
    state.workspace=page('leads',{rows:[{id:'1',label:'Other scope',status:'new'}],...extra});assert.ok(!render('leads','alpha').includes('Other scope'));
  }
  for(const extra of [{userId:'other'},{agencyId:'beta'},{id:'17'},{section:'tasks'},{record:{id:'88',label:'Synthetic record',status:'new'}}]){
    state.detail=detail('leads',extra);assert.ok(!showRecord().includes('Synthetic record'));}
  state.binding='changed';assert.ok(!render('leads','alpha').includes('Synthetic Alpha'));state.status=403;assert.ok(render().includes('Access denied'));
});
test('CRM and Meta lead submissions show independent records and capabilities including a permanently read-only submission detail',()=>{
  const {state,showRecord,render}=harness();state.workspace=page('adLeads',{rows:[{id:'16',label:'Native submission',status:'new'}]});
  const submissions=render('adLeads');assert.ok(submissions.includes('View submission'));assert.ok(!submissions.includes('>View lead<'));
  state.detail=detail('adLeads',{actions:['status','note','followup']});assert.ok(!showRecord('adLeads').includes('Change status'));
  state.detail=detail();assert.ok(showRecord().includes('Change status'));assert.ok(showRecord().includes('Change follow-up'));
  assert.ok(!showRecord('leads',b).includes('Change status'));
  state.detail=detail('inquiries',{note:'Scoped internal note',actions:['note']});assert.ok(showRecord('inquiries').includes('Scoped internal note'));assert.ok(showRecord('inquiries').includes('Edit internal note'));
  state.detail=detail('tasks',{actions:[]});assert.ok(!showRecord('tasks').includes('Change follow-up'));
});
test('campaign attribution, Meta channel access, opt-out, window and human takeover are displayed from their scoped source',()=>{
  const {state,render}=harness();
  state.workspace=page('campaigns',{rows:[{id:'2',label:'Campaign reference',status:'active',attributedInquiries:4}]});
  assert.ok(render('campaigns').includes('Attributed inquiries'));state.assignments=[{...a,permissions:[required,'campaign.view']}];
  assert.ok(!render('campaigns').includes('Attributed inquiries'));state.assignments=[a];
  state.workspace=page('inbox',{rows:[{id:'1',label:'Delivery state',status:'delivered',source:'whatsapp',preference:'stop_observed',replyWindow:'closed',takeover:'staff_active'}]});
  const inbox=render('inbox');for(const word of ['Opt-out observed','Human staff active','Local thread window','Delivered'])assert.ok(inbox.includes(word),word);
  assert.ok(!inbox.includes('Send message'));state.workspace.rows[0].source='messenger';assert.ok(!render('inbox').includes('Delivery state'));
});
test('loading, true zero, missing metrics, hidden records, direct module denial and search/paging bindings are explicit',()=>{
  const {state,render,presentation}=harness();state.workspace=null;assert.ok(render('leads').includes('Loading verified data'));
  state.workspace=page('leads',{state:'empty',metrics:[{key:'leads',label:'Leads',state:'empty',value:0}]});
  assert.ok(render('leads').includes('<strong>0</strong>'));assert.ok(render('leads').includes('No matching records'));
  state.workspace=page('leads',{state:'unavailable',metrics:[{key:'leads',label:'Leads',state:'unavailable',value:null}]});
  assert.ok(render('leads').includes('record list is unavailable'));assert.ok(!render('leads').includes('<strong>0</strong>'));
  state.workspace=page('activity',{state:'denied',rows:[{id:'1',label:'Hidden',status:'allowed'}]});assert.ok(!render('activity').includes('Hidden'));
  for(const section of ['master_admin','finance','documents','team','settings']){state.requests=[];assert.ok(render(section).includes('Access denied'));assert.equal(state.requests.length,1);}
  assert.equal(presentation.filterCode('চলমান'),'in_progress');assert.equal(presentation.filterCode('গ্রাহকের অপেক্ষায়'),'waiting_customer');
  assert.match(presentation.queryUrl('alpha','tasks',{q:'16',status:'overdue',page:2}),/agency=alpha&section=tasks&page=2&q=16&status=overdue/);
});

test('the native lead table, source language, report limits and recorded activity retain their precise meaning',()=>{
  const {state,render,showRecord}=harness();
  state.language='bn';state.workspace=page('leads',{rows:[{id:'16',label:'Lead #16',status:'new',source:'facebook',owner:'self',followUpAt:null}]});
  const leads=render('leads');for(const word of ['<table','scope="col"','scope="row"','লিড #16','ফেসবুক','দায়িত্বপ্রাপ্ত কর্মী','নির্ধারিত নেই'])assert.ok(leads.includes(word),word);
  state.workspace=page('adLeads',{rows:[{id:'16',label:'Lead Ads #16',status:'submitted',source:'lead_ads',owner:'self'}]});
  assert.ok(render('adLeads').includes('লিড বিজ্ঞাপনের ফর্ম #16'));assert.ok(render('adLeads').includes('জমা হয়েছে'));
  state.workspace=page('activity',{rows:[{id:'e16',label:'official.whatsapp.reply_requested',status:'recorded'}]});
  state.workspace.metrics=[{key:'crmActivity',label:'crmActivity',value:0,state:'empty'},{key:'workActivity',label:'workActivity',value:null,state:'unavailable'},
    {key:'communicationActivity',label:'communicationActivity',value:1,state:'available'}];
  const history=render('activity');for(const label of ['হোয়াটসঅ্যাপে উত্তরের অনুরোধ করা হয়েছে','আমার সিআরএম লিডের কার্যক্রম','আমার ইনকোয়ারি ও কাজের কার্যক্রম','আমার যোগাযোগের কার্যক্রম'])assert.ok(history.includes(label));
  state.detail=detail('leads',{historyState:'available',history:[{id:'e16',label:'lead.status.changed',status:'recorded',updatedAt:'2026-11-24T00:00:00Z'}]});
  assert.ok(showRecord().includes('লিডের অবস্থা পরিবর্তিত হয়েছে'));
  state.language='en';state.workspace=page('reports');assert.ok(render('reports').includes('Ad spend and return on ad spend are unavailable'));
});
