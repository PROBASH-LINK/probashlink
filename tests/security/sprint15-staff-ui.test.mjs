import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import * as React from 'react';
import {enterpriseModules} from '../fixtures/enterprise-shell.mjs';
import * as jsx from 'react/jsx-runtime';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import * as registry from '../../src/lib/access-control/registry.ts';
import * as central from '../../src/lib/central-dashboard/data-contract.ts';

const userId='15000000-0000-4000-8000-000000000001',now='2026-11-24T06:00:00Z';
const finance={agencyId:'alpha',name:'Synthetic Alpha',role:'finance_staff',permissions:['finance.receipt.view','finance.report.view','audit.view']};
const operations={agencyId:'beta',name:'Synthetic Beta',role:'operations_staff',permissions:['passport.view','medical.view','document.view','staff.task.view','staff.task.edit','audit.view']};
const team={agencyId:'alpha',name:'Synthetic Alpha',role:'team_leader',permissions:['staff.view','staff.task.view','staff.task.assign','report.view']};
const page=(scope,section,extra={})=>({userId,role:scope.role,agencyId:scope.agencyId,section,asOf:now,state:'empty',rows:[],metrics:[],total:0,hasMore:false,page:0,...extra});
function harness(){
  const h={assignments:[finance,operations,team],language:'en',status:200,result:page(finance,'overview'),requests:[],binding:null,options:{userId,role:'finance_staff',agencyId:'alpha',available:true,hasMore:false,passports:[{id:'1',label:'Test record',due:'80.00',revision:'a'.repeat(64)}],accounts:[{id:'account',label:'Cash'}]}};
  const ledger=new Map();
  const storage={getItem:k=>ledger.get(k)??null,setItem:(k,v)=>ledger.set(k,v),removeItem:k=>ledger.delete(k)};
  const modules=new Map(Object.entries({'react':React,'react/jsx-runtime':jsx,'lucide-react':new Proxy({}, {get:()=>()=>React.createElement('i')}),
    '@/lib/access-control/registry':registry,'../access-control/registry':registry,'@/lib/central-dashboard/data-contract':central,'../central-dashboard/data-contract':central,
    '@/utils/supabase/client':{createClient(){throw Error('Unexpected auth call');}},'@/components/master-dashboard/MasterDashboardPreferences':{
      useMasterLanguage:()=>({language:h.language,setLanguage(){}})}}));
  for(const [name,value] of enterpriseModules(React,()=>h.language))modules.set(name,value);
  function load(path,...aliases){
    const js=ts.transpileModule(readFileSync(new URL('../../src/'+path,import.meta.url),'utf8'),{compilerOptions:{
      module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
    const exports={};vm.runInNewContext(js,{exports,URL,URLSearchParams,Date,TextEncoder,crypto:globalThis.crypto,sessionStorage:storage,require(name){
      if(name.endsWith('.module.css'))return {default:{}};
      assert.ok(modules.has(name),'Unknown import '+name);return modules.get(name);
    }});
    for(const alias of aliases)modules.set(alias,exports);return exports;
  }
  const contract=load('lib/staff-dashboard/contract.ts','@/lib/staff-dashboard/contract');
  const data={useCentralData(url){
    if(!url)return null;
    h.requests.push(url);
    if(url==='/api/staff-dashboard/context')return {status:h.status,data:{userId,asOf:now,
      assignments:h.assignments,binding:h.binding??contract.staffAssignmentBinding(h.assignments)}};
    if(url.startsWith('/api/staff-dashboard/receipts/options?'))return {status:200,data:h.options};
    return h.result?{status:200,data:h.result}:null;
  }};
  modules.set('./use-central-data',data);modules.set('@/components/central-dashboard/use-central-data',data);
  load('components/central-dashboard/central-ui.ts','./central-ui','@/components/central-dashboard/central-ui');
  load('components/central-dashboard/CentralSections.tsx','@/components/central-dashboard/CentralSections');
  load('lib/agency-dashboard/contract.ts','@/lib/agency-dashboard/contract');
  load('components/agency-dashboard/presentation.ts','@/components/agency-dashboard/presentation');
  const presentation=load('components/staff-dashboard/presentation.ts','./presentation');
  load('components/staff-dashboard/StaffActions.tsx','./StaffActions');
  const receipt=load('components/staff-dashboard/ReceiptCreation.tsx','./ReceiptCreation');
  const processing=load('components/staff-dashboard/ProcessingUpdate.tsx','./ProcessingUpdate');
  load('components/staff-dashboard/StaffWorkspace.tsx','./StaffWorkspace');
  const dashboard=load('components/staff-dashboard/UnifiedStaffDashboard.tsx').default;
  const render=(scope,section='overview')=>renderToStaticMarkup(React.createElement(dashboard,{selectedRole:scope?.role,selectedAgency:scope?.agencyId,initialSection:section}));
  return {h,contract,presentation,receipt,render,ledger,processing};
}
test('one staff dashboard exposes role-specific actions and permissions independently in both languages',()=>{
  const {h,render,presentation}=harness();
  assert.equal(presentation.rowText('Open 3 · Overdue 1 · Completed 2','bn'),'চলমান ৩ · মেয়াদ পেরিয়েছে ১ · সম্পন্ন ২');
  assert.equal(presentation.rowText('Workload unavailable','bn'),'কাজের পরিমাণ যাচাই করা যায়নি');
  assert.equal(presentation.statusLabel('not_booked','bn'),'বুকিং হয়নি');assert.equal(presentation.statusLabel('under_review','en'),'Under review');
  assert.equal(presentation.rowText('medical.workflow.updated','en'),'Medical processing status updated');
  assert.equal(presentation.rowText('flight.workflow.updated','bn'),'ফ্লাইট প্রসেসিংয়ের অবস্থা হালনাগাদ');
  assert.ok(render(finance).includes('Money receipts'));assert.ok(!render(finance).includes('>Medical</button>'));
  h.result=page(operations,'overview');const ops=render(operations);assert.ok(ops.includes('>Documents</button>'));assert.ok(!ops.includes('>Money receipts</button>'));
  h.result=page(team,'overview');const lead=render(team);assert.ok(lead.includes('>My team</button>'));assert.ok(!lead.includes('>Documents</button>'));assert.ok(!lead.includes('Create cash receipt'));
  h.language='bn';assert.ok(render(team).includes('কর্মী ড্যাশবোর্ড'));assert.ok(render(team).includes('দলের প্রতিবেদন'));
  h.result=page(team,'team',{state:'available',rows:[{id:'1',label:'Workload unavailable',detail:'Open 3 · Overdue 1 · Completed 2',status:'approved'}]});
  const people=render(team,'team');assert.ok(people.includes('<strong>Workload unavailable</strong>'));assert.ok(people.includes('চলমান ৩'));
});
test('only valid unambiguous grants permit requests, including 101 distinct agencies and multi-role users',()=>{
  const {h,render,contract,presentation}=harness();
  assert.ok(render().includes('Select a role and agency'));assert.deepEqual(h.requests,['/api/staff-dashboard/context']);
  h.assignments=Array.from({length:101},(_,i)=>({...finance,agencyId:'fixture-'+i,name:'Office '+i}));h.requests=[];
  const html=render();assert.ok(html.includes('Office 100'));assert.equal(h.requests.length,1);assert.ok(!html.includes('>Financial reports</button>'));
  h.assignments=[finance,operations];h.requests=[];assert.ok(render({...finance,agencyId:'beta'}).includes('Access denied'));assert.equal(h.requests.length,1);
  for(const invalid of [[finance,finance],[{...finance,role:'master_admin'}],[{...finance,permissions:['platform.configure']}]]){
    assert.equal(presentation.readAssignments({userId,asOf:now,binding:contract.staffAssignmentBinding(invalid),assignments:invalid}),null);
  }
  h.binding='incorrect';assert.ok(!render(finance).includes('Synthetic Alpha'));
  h.status=403;assert.ok(render(finance).includes('Access denied'));
});
test('foreign user, role, agency and resource payloads are masked immediately; raw storage links are never rendered',()=>{
  const {h,render}=harness();const valid=page(operations,'documents',{state:'available',rows:[{id:'1',label:'Synthetic document',status:'recorded',
    documentUrl:'/api/staff-dashboard/documents/1?role=operations_staff&agency=beta'}],total:1});
  h.result=valid;assert.ok(render(operations,'documents').includes('Open verified document'));
  for(const extra of [{userId:'second-user'},{role:'finance_staff'},{agencyId:'alpha'},{section:'passport'},{page:1},{state:'denied'}]){
    h.result={...valid,...extra};assert.ok(!render(operations,'documents').includes('Synthetic document'));
  }
  for(const location of ['https://storage.invalid/private.pdf','/api/staff-dashboard/documents/2?role=operations_staff&agency=beta','/api/staff-dashboard/documents/1?role=operations_staff&agency=alpha']){
    h.result={...valid,rows:[{...valid.rows[0],documentUrl:location}]};const html=render(operations,'documents');
    assert.ok(!html.includes('Open verified document'));assert.ok(!html.includes('private.pdf'));
  }
});
test('record status, follow-up and financial posting require explicit permissions and a verified source offer',()=>{
  const {h,render}=harness();
  const row={id:'1',label:'ফলো-আপ #1',status:'new',action:{kind:'status',current:'new',options:['completed'],version:'1',revision:'a'.repeat(64)},canFollowUp:true,followUpAt:'2027-01-02T01:30:00Z'};
  h.result=page(operations,'tasks',{state:'available',rows:[row],total:1});
  const html=render(operations,'tasks');assert.ok(html.includes('Review change'));assert.ok(html.includes('Review follow-up'));assert.ok(html.includes('2027-01-02T07:30'));
  h.assignments=[{...operations,permissions:['staff.task.view']}];assert.ok(!render(operations,'tasks').includes('Review follow-up'));assert.ok(!render(operations,'tasks').includes('Review change'));
  h.assignments=[operations];h.result.rows=[{...row,canFollowUp:false}];assert.ok(!render(operations,'tasks').includes('Review follow-up'));
  h.result=page(finance,'overview');const keys=['finance.receipt.create','finance.payment.approve','finance.payment.verify'];
  for(const key of keys){h.assignments=[{...finance,permissions:keys.filter(k=>k!==key)}];assert.ok(!render(finance).includes('Create cash receipt'));}
  h.assignments=[{...finance,permissions:keys}];assert.ok(render(finance).includes('Create cash receipt'));
  h.options.available=false;assert.ok(!render(finance).includes('Create cash receipt'));
  h.options.available=true;h.options.userId='other';assert.ok(!render(finance).includes('Create cash receipt'));
});
test('show empty, missing and denied independently; account and scope held in workspace URL; amounts are exact decimal cents',()=>{
  const {h,render,presentation,receipt}=harness();
  h.result=null;assert.ok(render(finance,'receipts').includes('Loading verified data'));
  h.result=page(finance,'receipts',{metrics:[{key:'receipts',label:'Receipts',value:0,state:'empty'}]});
  assert.ok(render(finance,'receipts').includes('<strong>0</strong>'));assert.ok(render(finance,'receipts').includes('No matching records'));
  h.result={...h.result,state:'unavailable',metrics:[{key:'receipts',label:'Receipts',state:'unavailable',value:null}]};
  const missing=render(finance,'receipts');assert.ok(missing.includes('record list is unavailable'));assert.ok(!missing.includes('<strong>0</strong>'));
  assert.match(presentation.workspaceUrl(finance,'receipts',{q:'R',status:'approved',page:2}),/role=finance_staff&agency=alpha&section=receipts&page=2&q=R&status=approved/);
  for(const m of ['1e2','1.234','-1','.01'])assert.equal(receipt.money(m),null);
  assert.equal(receipt.partialPayment(100n,100n),false);assert.equal(receipt.partialPayment(101n,100n),false);
  assert.equal(receipt.partialPayment(99n,100n),true);assert.equal(receipt.partialPayment(0n,100n),false);
  assert.equal(receipt.partialPayment(1_000_000_000_001n,1_000_000_000_002n),false);
  assert.equal(receipt.money('0.01'),1n);assert.equal(receipt.money('1.10'),110n);
});

test('receipt retries keep the same request UUID and original revision per user, agency, applicant, account and amount',async()=>{
  const {receipt,ledger}=harness(),base=['synthetic-user','fixture-alpha','123','fixture-account','75.00'];
  const one=await receipt.receiptRequest(...base,'a'.repeat(64));
  const retry=await receipt.receiptRequest(...base,'b'.repeat(64));assert.equal(retry.requestId,one.requestId);assert.equal(retry.expected,'a'.repeat(64));
  ledger.set(one.key,JSON.stringify({requestId:one.requestId,expected:one.expected,reviewedAgain:true}));
  const reviewed=await receipt.receiptRequest(...base,'c'.repeat(64));assert.equal(reviewed.requestId,one.requestId);assert.equal(reviewed.expected,'c'.repeat(64));
  for(let index=0;index<base.length;index++){const changed=[...base];changed[index]+='-new';
    assert.notEqual((await receipt.receiptRequest(...changed,'b'.repeat(64))).requestId,one.requestId);}
  for(const [key,value] of ledger){for(const sensitive of ['synthetic-user','fixture-alpha','fixture-account','75.00'])assert.ok(!(key+value).includes(sensitive));}
});

test('operations changes expose only source-authorized nonterminal transitions bound to the selected record and identity',()=>{
  const {h,render,processing}=harness();
  const assignment={...operations,agencyId:'alislah',permissions:['medical.view','medical.edit']};
  const row={id:'10',label:'Medical record',status:'pending'};h.assignments=[assignment];h.result=page(assignment,'medical',{state:'available',rows:[row]});
  const initial=render(assignment,'medical');assert.ok(initial.includes('Check available updates'));assert.ok(!initial.includes('Review update'));
  const scope={assignment,userId,row,section:'medical'},offer={userId,agencyId:assignment.agencyId,role:assignment.role,id:row.id,
    section:'medical',available:true,current:'PENDING',revision:'d'.repeat(64),options:['IN-PROGRESS','UNDER REVIEW']};
  assert.ok(processing.verifiedOptions(offer,scope));assert.ok(processing.verifiedOptions({...offer,current:null},scope));
  for(const change of [{userId:'different'},{agencyId:'beta'},{id:'20'},{section:'flight'},{options:['FIT']},{available:false}]){
    assert.equal(processing.verifiedOptions({...offer,...change},scope),null);
  }
  h.assignments=[{...assignment,permissions:['medical.view']}];assert.ok(!render(assignment,'medical').includes('Check available updates'));
});
