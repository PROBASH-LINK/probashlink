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
import {roleNames} from '../../src/lib/access-control/administration.ts';

const now='2026-11-24T03:00:00Z';
const assignment={agencyId:'fixture-a',name:'Synthetic agency A',state:'active',permissions:[
  'staff.view','staff.task.view','staff.task.edit','staff.access.assign','staff.access.revoke','passport.view',
  'document.view','finance.receipt.view','inquiry.view','report.view','agency.view']};
const page=(view,resource=view,props={})=>({agencyId:assignment.agencyId,view,resource,page:0,asOf:now,
  state:'available',metrics:[],rows:[],total:0,hasMore:false,...props});
const detail={agencyId:assignment.agencyId,staffId:'1',label:'Synthetic routing worker',revision:'a'.repeat(64),
  manageable:true,canAssign:true,canInvite:true,canRevoke:true,grants:[],invitations:[],assignable:{finance_staff:['finance.receipt.view']}};
function harness() {
  const context='/api/agency-admin/context';
  const h={language:'en',assignments:[assignment],status:200,detail:{status:200,data:detail},workspace:page('overview'),requests:[]};
  const fakeData={useCentralData(url) {
    if(!url)return null;
    h.requests.push(url);
    if(url===context)return {status:h.status,data:{assignments:h.assignments}};
    if(url.startsWith('/api/agency-admin/staff/member?'))return h.detail;
    return h.workspace?{status:200,data:h.workspace}:null;
  }};
  const modules=new Map(Object.entries({
    'react':React,'react/jsx-runtime':jsx,'lucide-react':new Proxy({},{get:()=>()=>React.createElement('i')}),
    '@/lib/access-control/registry':registry,'../../lib/access-control/registry':registry,'@/lib/central-dashboard/data-contract':central,
    '../central-dashboard/data-contract':central,'@/lib/access-control/administration':{roleNames},
    '@/components/central-dashboard/use-central-data':fakeData,'./use-central-data':fakeData,
    '@/utils/supabase/client':{createClient(){throw Error('Unexpected auth invocation');}},
    '@/components/master-dashboard/MasterDashboardPreferences':{useMasterLanguage:()=>({language:h.language,setLanguage(){}})}
  }));
  for(const [name,value] of enterpriseModules(React,()=>h.language))modules.set(name,value);
  function load(relative,...aliases) {
    const js=ts.transpileModule(readFileSync(new URL('../../src/'+relative,import.meta.url),'utf8'),
      {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
    const exports={};vm.runInNewContext(js,{exports,URL,URLSearchParams,Date,require(name) {
      if(name.endsWith('.module.css'))return {default:{}};
      assert.ok(modules.has(name),'Unexpected dependency '+name);return modules.get(name);
    }});
    for(const alias of aliases)modules.set(alias,exports);
    return exports;
  }
  load('lib/agency-dashboard/contract.ts','@/lib/agency-dashboard/contract');
  load('components/central-dashboard/central-ui.ts','@/components/central-dashboard/central-ui','./central-ui');
  load('components/central-dashboard/CentralSections.tsx','@/components/central-dashboard/CentralSections');
  const presentation=load('components/agency-dashboard/presentation.ts','./presentation');
  const controls=load('components/agency-dashboard/AgencyControls.tsx','./AgencyControls');
  load('components/agency-dashboard/AgencyWorkspace.tsx','./AgencyWorkspace');
  const dashboard=load('components/agency-dashboard/AgencyDashboard.tsx').default;
  const render=(c,p)=>renderToStaticMarkup(React.createElement(c,p));
  return {h,presentation,render:(props={})=>render(dashboard,props),member:()=>render(controls.StaffMember,
    {id:'1',assignment,language:h.language,revision:0,denied(){},done(){}})};
}

test('only a single verified own agency enters the workspace; foreign hints, ambiguity, revocation and elevated sections expose no records',()=>{
  const {h,render,presentation}=harness();
  assert.ok(render().includes('Synthetic agency A'));
  for(const count of [2,101]){h.assignments=Array.from({length:count},(_,i)=>({...assignment,agencyId:'agency-'+i}));
    h.requests=[];assert.equal(presentation.readContext({assignments:h.assignments}),null);
    assert.ok(!render().includes('Synthetic agency A'));assert.deepEqual(h.requests,['/api/agency-admin/context']);}
  h.assignments=[assignment];h.requests=[];assert.ok(render({selectedAgency:'other'}).includes('Access denied'));
  assert.deepEqual(h.requests,['/api/agency-admin/context']);
  for(const initialSection of ['master_admin','central_admin','admin','compare']) {
    h.requests=[];assert.ok(render({initialSection}).includes('Access denied'));assert.deepEqual(h.requests,['/api/agency-admin/context']);
  }
  h.status=403;assert.ok(!render().includes('Synthetic agency A'));
});

test('module navigation and resource choices agree with independent grants in English and Bengali',()=>{
  const {h,render,presentation}=harness();
  const en=render();for(const label of ['Agency Admin','Staff','Recruitment','Finance','Tasks','Communications','Reports &amp; activity','Agency settings','Sign out'])assert.ok(en.includes(label),label);
  h.language='bn';const bn=render();for(const label of ['এজেন্সি অ্যাডমিন','যোগাযোগ','আর্থিক তথ্য','সাইন আউট'])assert.ok(bn.includes(label),label);
  const offered=(area,keys)=>Array.from(presentation.sources(area,keys),x=>x.resource);
  assert.deepEqual(offered('recruitment',['medical.view','document.view']),['medical','documents']);
  assert.deepEqual(offered('communications',['inquiry.view']),['inquiries']);
  assert.deepEqual(offered('communications',['whatsapp.view']),['conversations','notifications']);
  assert.deepEqual(offered('finance',['finance.payment.approve']),[]);
  assert.deepEqual(offered('settings',['agency.view']),['profile','preferences']);
  assert.deepEqual(offered('reports',['audit.view']),['audit']);
  h.assignments=[{...assignment,permissions:['inquiry.view']}];h.requests=[];h.language='en';
  assert.ok(render({initialSection:'finance'}).includes('Access denied'));assert.equal(h.requests.length,1);
});

test('status and data bindings prevent stale lists, and unavailable rows preserve independently verified report metrics',()=>{
  const {h,render}=harness();const props={initialSection:'recruitment'};
  h.assignments=[{...assignment,permissions:['medical.view']}];h.workspace=null;assert.ok(render(props).includes('Loading verified data'));
  h.workspace=page('recruitment','medical',{state:'empty',metrics:[{key:'medical',state:'empty',label:'Medical',value:0}]});
  assert.ok(render(props).includes('<strong>0</strong>'));assert.ok(render(props).includes('Verified empty'));
  const source=now.replace('24T','22T');h.workspace=page('recruitment','medical',{state:'unavailable',total:null,metrics:[
    {key:'medicalFit',state:'available',label:'মেডিকেল ফিট',value:7,source:'agency-report',asOf:source},
    {key:'medical',state:'unavailable',label:'Unavailable',value:null}]});
  const missing=render(props);for(const part of ['Medical FIT','Agency report','<strong>7</strong>',source,'record list is unavailable'])assert.ok(missing.includes(part));
  assert.ok(!missing.includes('No matching records'));assert.ok(!missing.includes('<strong>0</strong>'));
  for(const change of [{page:1},{agencyId:'b'},{view:'finance'},{resource:'visa'},{state:'denied'}]){
    h.workspace=page('recruitment','medical',{rows:[{id:'1',label:'Unrelated record',status:'restricted'}],...change});assert.ok(!render(props).includes('Unrelated record'));
  }
});

test('only supported scoped roster rows offer detail; task changes need both a verified action and explicit edit permission',()=>{
  const {h,render}=harness();
  const row={id:'4',label:'ফলো-আপ #4',status:'new',action:{kind:'status',current:'new',options:['completed'],version:'1',revision:'a'.repeat(64)}};
  h.workspace=page('tasks','tasks',{rows:[row],total:1});const props={initialSection:'tasks'};
  assert.ok(render(props).includes('Review change'));assert.ok(render(props).includes('Follow-up #4'));
  h.assignments=[{...assignment,permissions:['staff.task.view']}];assert.ok(!render(props).includes('Review change'));
  h.assignments=[assignment];h.workspace.rows=[{...row,action:undefined}];assert.ok(!render(props).includes('Review change'));
  h.workspace=page('staff','staff',{rows:[{id:'1',label:'Roster position',status:'active'},{id:'user-hint',label:'Ambiguous record',status:'inactive'}]});
  assert.equal((render({initialSection:'staff'}).match(/>Staff access</g)||[]).length,1);
});

test('staff role changes and invitations render against the verified member, issuer and independent management permissions',()=>{
  const {h,member}=harness();const form=member();
  assert.ok(form.includes('Review invitation'));assert.match(form,/<button type="button" disabled="">Review change/);
  assert.ok(form.includes('Acceptance')||form.includes('accepted invitation'));assert.ok(!form.includes('Master Admin'));assert.ok(!form.includes('Central Admin'));
  const invite={id:'synthetic-id',role:'finance_staff',createdAt:now,state:'accepted',canFulfill:true,issuedByMe:true};
  h.detail={status:200,data:{...detail,invitations:[invite]}};assert.match(member(),/<button type="button">Review change/);
  h.detail.data.invitations=[{...invite,canFulfill:false,issuedByMe:false}];assert.match(member(),/<button type="button" disabled="">Review change/);
  assert.ok(member().includes('Review invitation'));
  h.detail.data={...detail,canAssign:false,canRevoke:false,canInvite:false};assert.ok(!member().includes('Review invitation'));assert.ok(!member().includes('Review change'));
  h.detail.data={...detail,agencyId:'foreign'};assert.ok(!member().includes('Synthetic routing worker'));
  h.detail.data={...detail,staffId:'2'};assert.ok(!member().includes('Synthetic routing worker'));
  h.detail.data={...detail,grants:[{role:'master_admin',permissions:[],effectivePermissions:[],state:'active'}]};assert.ok(!member().includes('Staff role'));
});

test('active permissions cannot be reduced without the independent revoke permission or blindly replaced beyond the delegation ceiling',()=>{
  const {h,member}=harness();
  const grant={role:'finance_staff',state:'active',permissions:['finance.receipt.view'],effectivePermissions:['finance.receipt.view'],expiresAt:null};
  h.detail={status:200,data:{...detail,canRevoke:false,grants:[grant]}};
  assert.match(member(),/<input type="checkbox" disabled="" checked=""/);
  h.detail.data={...detail,grants:[{...grant,permissions:['finance.receipt.view','finance.payment.approve']}]};
  const protectedGrant=member();assert.ok(protectedGrant.includes('outside your delegation'));
  assert.match(protectedGrant,/<button type="button" disabled="">Review change/);
  h.detail.data={...detail,grants:[grant]};assert.doesNotMatch(member(),/<input type="checkbox" disabled=""/);
});

test('aggregates with no list and verified agency receipt fallback show accurate provenance in both languages',()=>{
  const {h,render}=harness();h.assignments=[{...assignment,permissions:['finance.report.view']}];
  h.workspace=page('finance','financeReport',{metrics:[{key:'financeReport',label:'ফাইনান্স',state:'available',value:75,unit:'BDT'}]});
  const sum=render({initialSection:'finance'});assert.ok(sum.includes('Approved receipt amount'));assert.ok(!sum.includes('No matching records'));assert.ok(!sum.includes('Search records'));
  h.assignments=[{...assignment,permissions:['finance.receipt.view']}];
  const checked='2026-11-23T19:15:00Z';
  h.workspace=page('finance','finance',{recordSource:'agency-receipts',recordCheckedAt:checked,rows:[{id:'1',label:'রসিদ #1',status:'approved'}]});
  assert.ok(render({initialSection:'finance'}).includes('Agency receipt system · checked'));
  h.language='bn';const bn=render({initialSection:'finance'});assert.ok(bn.includes('এজেন্সির রসিদ ব্যবস্থা'));assert.ok(bn.includes(checked));
});

test('task assignment permission explains current routing ownership in both languages',()=>{
  const {h,render}=harness();const props={initialSection:'tasks'};
  h.workspace=page('tasks','tasks',{state:'empty'});
  assert.ok(!render(props).includes('Assign or reassign operational tasks'));
  h.assignments=[{...assignment,permissions:['staff.task.view','staff.task.assign']}];
  assert.ok(render(props).includes('Inquiry routing sets the assignee for each inquiry follow-up.'));
  assert.ok(render(props).includes('Assign or reassign operational tasks'));
  h.language='bn';assert.ok(render(props).includes('কাজ বরাদ্দ বা পুনর্বণ্টন করুন'));
});

test('overview distinguishes recipient replies from administrator approvals; report-only interviews hide participant data and filters',()=>{
  const {h,render,presentation}=harness();
  h.workspace=page('overview','overview',{metrics:['pendingInvitations','pendingStaffApprovals'].map(key=>({key,state:'available',label:key,value:1}))});
  const en=render();assert.ok(en.includes('Staff invitations awaiting a reply'));assert.ok(en.includes('Accepted staff invitations awaiting your approval'));
  h.language='bn';const bn=render();assert.ok(bn.includes('কর্মীর উত্তরের অপেক্ষায়'));assert.ok(bn.includes('আপনার চূড়ান্ত অনুমোদনের অপেক্ষায়'));
  assert.equal(presentation.statusName('selected','bn'),'নির্বাচিত');assert.equal(presentation.statusName('scheduled','bn'),'নির্ধারিত');
  assert.equal(presentation.statusName('other','bn'),'অন্যান্য');assert.equal(presentation.recordLabel('ইন্টারভিউ #1401','en'),'Interview #1401');
  h.assignments=[{...assignment,permissions:['report.view']}];h.language='en';
  h.workspace=page('recruitment','interviews',{metrics:[{key:'interviews',state:'available',label:'Interviews',value:3}],
    rows:[{id:'1',label:'Participant fixture',status:'selected'}]});
  const aggregate=render({initialSection:'recruitment'});
  assert.ok(aggregate.includes('<strong>3</strong>'));assert.ok(aggregate.includes('Individual interview records require'));
  assert.ok(!aggregate.includes('Participant fixture'));assert.ok(!aggregate.includes('Search records'));
});
