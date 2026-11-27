import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const user = 'fdddabc1-faae-4229-bead-233d04c19201', observed = '2026-11-24T05:00:00Z';
const owner = (agencyId, permissions) => ({ userId:user, role:'central_admin', agencyId, permissions, platformMaster:false });
class AccessError extends Error { constructor(status, code) { super(code); this.status=status; this.code=code; } }
const access = { AccessError, accessFailure:e=>Response.json({error:e.code || 'UNAVAILABLE'},{status:e.status || 503}) };
function load(file, imports) {
  const src = readFileSync(new URL('../../src/' + file, import.meta.url),'utf8');
  const js = ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
  const mod={exports:{}};
  Function('module','exports','require',js)(mod,mod.exports,id=>{
    assert.ok(Object.hasOwn(imports,id),'unplanned dependency '+id);return imports[id];
  });
  return mod.exports;
}
const registry=load('lib/access-control/registry.ts',{});
const policy=load('lib/access-control/policy.ts',{'./registry':registry});
const contract=load('lib/central-dashboard/data-contract.ts',{});
const data=load('lib/central-dashboard/data.ts',{
  './data-contract':contract,'../access-control/policy':policy,'../access-control/registry':registry,'../security/access':access,
});

function fixture(transport) {
  const state={ role:'central_admin', assignments:[owner('alpha',['staff.task.view','staff.task.edit','report.view']),
    owner('beta',['passport.view','finance.receipt.view'])], queries:[], enabled:true, response:null, failure:null, origin:true };
  const client={rpc:async(name,args)=>{
    state.queries.push({name,args});
    return transport ? transport(name,args) : {data:state.response,error:state.failure};
  }};
  const guards={
    requireCentralContext:async()=> {
      if(state.role!=='central_admin') throw new AccessError(403,'CENTRAL_ACCESS_DENIED');
      return {client,userId:user,assignments:state.assignments};
    },
    requireCentralAgency:async(agency,permission)=> {
      const {assignments}=await guards.requireCentralContext();
      const authority=assignments.find(a=>a.agencyId===agency);
      if(!authority || (permission && !authority.permissions.includes(permission))) throw new AccessError(403,'CENTRAL_ACCESS_DENIED');
      return {client,authority};
    },
  };
  const native={ calls:[], role:'admin', subject:user, agency:'srp', scope:'company', snapshot:null, afterRead:()=>{} };
  const supplement=load('lib/central-dashboard/data-company-report.ts',{
    'server-only':{},'@/lib/access-control/policy':policy,'@/lib/security/access':access,'./server':guards,
    '@/lib/companies/catalog':{isIsolatedCompanyId:id=>['srp','thawabet','ayman','mahmuda'].includes(id)},
    '@/lib/companies/server-config':{requireCompanyWorkspaces:()=>{}},
    '@/lib/companies/access':{requireCompanyAccess:async(id,request,scope)=>{
      native.calls.push(['membership',id,scope]);assert.equal(scope,'company-only');
      return {company:native.agency,user:{id:native.subject},profile:{id:'42',identityScope:native.scope},companyRole:native.role};}},
    '@/lib/companies/business-data':{companyBusinessData:async(actor,req)=>{
      native.calls.push(['source',actor.company,new URL(req.url).pathname]);
      assert.equal(req.method,'GET');assert.equal(new URL(req.url).search,'');
      return {edgeUrl:()=>'/fixed/'+actor.company,publicKey:'fixture',accessToken:'fixture'};}},
    '@/lib/companies/report-gateway':{readFixedCompanyReport:async(id,url)=>{
      native.calls.push(['read',id,url]);native.afterRead();return native.snapshot;}},
  });
  const imports={'@/lib/central-dashboard/data-company-report':supplement,'@/lib/central-dashboard/data':data,'@/lib/central-dashboard/server':guards,
    '@/lib/security/access':access,'@/lib/security/http':{readJson:r=>r.json(),privateHeaders:{'Cache-Control':'private, no-store'}},
    '@/lib/security/workspace-origin':{workspaceReadOrigin:()=>state.origin,workspaceSameOrigin:r=>state.origin && r.headers.get('origin')==='http://fixture.invalid'},
    '@/lib/lead-routing/communication-mode':{communicationWritesEnabled:()=>state.enabled},
  };
  const routes=Object.fromEntries(['workspace','assignments','tasks/status'].map(key=>[key,load('app/api/central/'+key+'/route.ts',imports)]));
  const get = (query='', headers={})=>routes.workspace.GET(new Request('http://fixture.invalid/api/central/workspace?' +query,{headers}));
  const assignments=()=>routes.assignments.GET(new Request('http://fixture.invalid/api/central/assignments'));
  const post=(body,origin='http://fixture.invalid')=>routes['tasks/status'].POST(new Request('http://fixture.invalid/api/central/tasks/status',{
    method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(body)}));
  return {state,native,get,post,assignments};
}
const result = (agencyId, section, patch={}) => ({agencyId,section,asOf:observed,state:'available',total:1,
  rows:[],metrics:[],hasMore:false,...patch});
const entry = (id, permissions)=>({id,name:id.toUpperCase(),state:'inherited',permissions});

test('assignment list verifies both fresh role and database snapshot; handles zero through three and rejects drift',async()=>{
  const {state,assignments} = fixture();
  for(let n=0;n<=3;n++) {
    state.assignments=Array.from({length:n},(_,i)=>owner('a'+i,['staff.task.view']));
    state.response={userId:user,asOf:observed,agencies:state.assignments.map(a=>entry(a.agencyId,['staff.task.view']))};
    const r=await assignments(); assert.equal(r.status,200);
    const body=await r.json(); assert.equal(body.assignments.length,n); assert.equal(body.userId,user);
    assert.equal(body.binding,contract.centralAssignmentBinding(body.assignments)); assert.match(r.headers.get('cache-control'),/no-store/);
  }
  const clean=[...state.response.agencies];
  for(const agencies of [[...clean,entry('d',[])],[clean[0],clean[0]],clean.slice(1)]) {
    state.response.agencies=agencies; assert.notEqual((await assignments()).status,200);
  }
  state.response.agencies=[{...clean[0],permissions:['finance.report.view']},...clean.slice(1)];
  assert.equal((await assignments()).status,409);
});

test('authority follows the selected agency on each read; search, pagination and comparison pass only validated criteria',async()=>{
  const {state,get}=fixture();
  state.response=result('alpha','tasks',{rows:[{id:'19',label:'Follow-up 19',status:'new'}]});
  let r=await get('agency=alpha&view=tasks&q=note&status=new&page=2');
  assert.equal(r.status,200); assert.deepEqual(state.queries[0],{name:'s13_central_section',args:{
    p_agency:'alpha',p_section:'tasks',p_query:'note',p_status:'new',p_offset:40,p_limit:20}});
  for (const query of ['agency=beta&view=tasks','agency=outside&view=overview','agency=beta&view=overview&compare=1',
    'agency=alpha&view=finance&resource=finance','agency=beta&view=finance&resource=financeReport']) {
    assert.equal((await get(query)).status,403);
  }
  for (const query of ['agency=alpha&view=tasks&page=-1','agency=alpha&view=tasks&agency=beta','agency=alpha&view=tasks&role=master_admin',
    'agency=alpha&view=tasks&resource=finance','agency=alpha&view=tasks&q='+'a'.repeat(81),'agency=alpha&view=tasks&compare=1']) {
    assert.equal((await get(query)).status,400);
  }
  assert.equal((await get('agency=alpha&view=tasks',{'x-organization-id':user})).status,400);
  assert.equal(state.queries.length,1);
  for(const role of ['agency_admin','operations_staff','master_admin']) {state.role=role;assert.equal((await get('agency=alpha&view=tasks')).status,403);}
  state.role='central_admin';state.assignments=[];assert.equal((await get('agency=alpha&view=tasks')).status,403);
});

test('opaque assigned agency identifiers round-trip exactly across directory, selection and RPC parameters', async () => {
  const {state,assignments,get}=fixture();
  const opaque='ঐতিহাসিক_Office / East + #42 ' + 'X'.repeat(64);
  const permissions=['staff.view'];
  state.assignments=[owner(opaque,permissions)];
  state.response={userId:user,asOf:observed,agencies:[{id:opaque,name:'Fixture office',state:'inherited',permissions}]};
  assert.equal((await (await assignments()).json()).assignments[0].agencyId,opaque);
  state.response=result(opaque,'staff',{state:'empty',total:0});
  const requestFor = key => get(new URLSearchParams({agency:key,view:'staff'}).toString());
  assert.equal((await requestFor(opaque)).status,200);
  assert.equal(state.queries.at(-1).args.p_agency,opaque);
  assert.equal((await requestFor(opaque.toLowerCase())).status,403);
  assert.equal((await requestFor(' '+opaque)).status,400);
  assert.equal((await requestFor(opaque+'\n')).status,400);
});

test('financial data is both agency-bound and permission-specific, including inside authorized comparisons',async()=>{
  const {state,get}=fixture();
  state.response=result('alpha','overview',{metrics:[{key:'financeReport',label:'Approved BDT',state:'available',value:'900.00',unit:'BDT'}]});
  assert.equal((await get('agency=alpha&view=overview&compare=1')).status,503);
  state.response=result('alpha','overview',{rows:[{id:'7',label:'private detail',status:'new'}]});
  assert.equal((await get('agency=alpha&view=overview')).status,503);
  state.response=result('beta','finance',{rows:[{id:'1',label:'Receipt 1',status:'Approved',fullPassport:'SENSITIVE',phone:'PRIVATE'}]});
  let r=await get('agency=beta&view=finance'); assert.equal(r.status,200);
  const body=await r.json(); assert.deepEqual(body.rows,[{id:'1',label:'Receipt 1',status:'Approved'}]);
  state.response.agencyId='alpha'; assert.equal((await get('agency=beta&view=finance')).status,503);
  state.response=result('beta','finance',{state:'empty',total:0,rows:[]});
  assert.equal((await (await get('agency=beta&view=finance')).json()).state,'empty');
  state.response=result('beta','finance',{state:'unavailable',total:null,rows:[]});
  assert.equal((await (await get('agency=beta&view=finance')).json()).total,null);
  state.response.total=0; assert.equal((await get('agency=beta&view=finance')).status,503);
  state.failure={code:'PGRST202'};r=await get('agency=beta&view=finance'); assert.equal(r.status,503);
  assert.equal((await r.json()).error,'CENTRAL_DASHBOARD_NOT_INSTALLED');
});

test('task action needs source-level eligibility plus exact agency edit permission and enabled business writes',async()=>{
  const {state,get,post}=fixture(), revision='a'.repeat(64);
  const row={id:'901',label:'Follow-up 901',status:'new',revision,version:'4',canEdit:true};
  state.response=result('alpha','tasks',{rows:[row]});
  const path='agency=alpha&view=tasks';
  let item=(await (await get(path)).json()).rows[0];
  assert.deepEqual(item.action,{kind:'status',current:'new',version:'4',revision,options:['in_progress','waiting_customer','completed']});
  for(const gate of ['rollout','record','permission']) {
    state.enabled=gate!=='rollout';row.canEdit=gate!=='record';state.assignments[0]=owner('alpha',
      gate==='permission'?['staff.task.view']:['staff.task.view','staff.task.edit']);
    item=(await (await get(path)).json()).rows[0]; assert.equal(item.action,undefined);
  }
  const body={agency:'alpha',id:'901',status:'in_progress',expected:revision,version:'4',confirmed:true};
  assert.equal((await post(body)).status,403);
  state.assignments[0]=owner('alpha',['staff.task.view','staff.task.edit']);
  for(const patch of [{confirmed:false},{expected:'short'},{version:'9223372036854775808'},{assignee:'outsider'},{status:'reassigned'}]) {
    assert.equal((await post({...body,...patch})).status,400);
  }
  assert.equal((await post(body,'https://different.invalid')).status,403);
  const before=state.queries.length; state.enabled=false; assert.equal((await post(body)).status,403); assert.equal(state.queries.length,before);
  state.enabled=true; state.response={ok:true,id:'901',agencyId:'alpha',status:'in_progress',privateNote:'PRIVATE'};
  assert.deepEqual(await (await post(body)).json(),{ok:true,id:'901',agencyId:'alpha',status:'in_progress'});
  assert.deepEqual(state.queries.at(-1),{name:'s13_central_task_status',args:{p_agency:'alpha',p_id:'901',p_status:'in_progress',p_expected:revision,p_version:'4',p_confirmed:true}});
  state.failure={code:'40001'}; assert.equal((await post(body)).status,409);
  state.failure={code:'42501'}; assert.equal((await post(body)).status,403);
  state.failure=null;state.response.agencyId='beta';assert.equal((await post(body)).status,503);
});

test('actual Sprint 13 RPC output passes the API projection with real database grants, empty sources and revocation', async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  const { seedSprint12, signIn, masterId, centralId } = await import('../fixtures/sprint12-master.mjs');
  const db = new PGlite();
  const keys = ['staff.view','report.view','finance.receipt.view'];
  try {
    await seedSprint12(db);
    await db.exec(readFileSync(new URL('../../supabase/migrations/20261123202357_sprint13_central_dashboard.sql',import.meta.url),'utf8'));
    await db.exec(`create table lead_routing.staff(agency text,id text,position int,active bool,suspended bool,
      membership_verified_until timestamptz,on_leave bool,auth_user_id uuid);
      insert into lead_routing.staff values ('mahmuda','foreign-private-id',1,true,false,now()+interval '1 hour',false,null)`);
    const grant = state => db.query("select public.s11_set_agency_grant($1,'central_admin','alislah',$2,$3,null,true) result",
      [centralId,state,keys]);
    await signIn(db,masterId);
    assert.equal((await grant('active')).rows[0].result.ok,true);
    await signIn(db,centralId);
    const authority={...owner('alislah',keys),userId:centralId};
    const directory=(await db.query('select public.s13_central_agencies() d')).rows[0].d;
    assert.equal(data.assignmentResponse(directory,centralId,[authority]).assignments[0].agencyId,'alislah');
    const read=async(view,section)=>{
      const raw=(await db.query("select public.s13_central_section('alislah',$1,'','',0,20) d",[section])).rows[0].d;
      const parameters=data.workspaceQuery(new URLSearchParams({agency:'alislah',view,...(view==='finance'?{resource:section}:{})}));
      return data.workspaceResponse(raw,parameters,data.selectSection(parameters,authority),authority,false);
    };
    const staff=await read('staff','staff');
    assert.equal(staff.total,0); assert.deepEqual(staff.rows,[]); assert.equal(staff.state,'empty');
    const overview=await read('overview','overview');
    assert.equal(overview.metrics.find(m=>m.key==='financeReport').state,'denied');
    assert.equal(overview.metrics.find(m=>m.key==='outstandingDue').value,null);
    assert.equal(overview.metrics.find(m=>m.key==='staff').value,0);
    assert.equal((await read('finance','finance')).state,'unavailable');
    await signIn(db,masterId); assert.equal((await grant('revoked')).rows[0].result.ok,true);
    await signIn(db,centralId);
    await assert.rejects(db.query("select public.s13_central_section('alislah','staff','','',0,20)"),e=>e.code==='42501');
  } finally { await db.close(); }
});

test('HTTP task page and confirmed update exercise the real scoped SQL and unchanged business writer', async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  const { seedSprint13, signInCentral, masterId, centralActorId, taskId, selectedAgencyId } = await import('../fixtures/sprint13-central.mjs');
  const keys=['staff.task.view','staff.task.edit'];
  const db = new PGlite();
  try {
    await seedSprint13(db);
    await signInCentral(db,masterId);
    const grant=(await db.query("select public.s11_set_agency_grant($1,'central_admin',$2,'active',$3,null,true) v",
      [centralActorId,selectedAgencyId,keys])).rows[0].v;
    assert.equal(grant.ok,true);
    await signInCentral(db,centralActorId);
    let sourceError;
    const {state,post,get}=fixture(async (name,args)=>{
      assert.ok(['s13_central_section','s13_central_task_status'].includes(name));
      const parameters=Object.values(args);
      try {const answer=await db.query('select public.'+name+'('+parameters.map((_,i)=>'$'+(i+1)).join(',')+') d',parameters);
        return {data:answer.rows[0].d,error:null};}
      catch(error){sourceError=error;return {data:null,error:{code:error.code}};}
    });
    state.assignments=[{...owner(selectedAgencyId,keys),userId:centralActorId}];
    const path='agency='+selectedAgencyId+'&view=tasks';
    const first=await get(path); assert.equal(first.status,200);
    const page=await first.json(), task=page.rows.find(row=>row.id===taskId);
    assert.equal(task.action.current,'in_progress');
    assert.ok(!JSON.stringify(page).includes('UNPUBLISHED_INTERNAL_NOTE'));
    const body={agency:selectedAgencyId,id:taskId,status:'waiting_customer',expected:task.action.revision,version:task.action.version,confirmed:true};
    assert.deepEqual(await (await post(body)).json(),{ok:true,id:taskId,agencyId:selectedAgencyId,status:'waiting_customer'},sourceError?.message);
    const refreshed=await (await get(path)).json();
    assert.equal(refreshed.rows.find(row=>row.id===taskId).status,'waiting_customer');
    assert.equal((await post({...body,status:'completed'})).status,409);
    await signInCentral(db,masterId);
    await db.query("select public.s11_set_agency_grant($1,'central_admin',$2,'revoked','{}',null,true)",[centralActorId,selectedAgencyId]);
    await signInCentral(db,centralActorId);
    assert.equal((await get(path)).status,403,'the database independently rejects an obsolete request context');
  } finally {await db.close();}
});

test('selected native owner/admin report fills only permitted unavailable facts, preserves timestamps, and never invents rows',async()=>{
  const original=process.env.SRP_WORKSPACE_DATA_MODE;
  process.env.SRP_WORKSPACE_DATA_MODE='destination';
  try {
    const {state,native,get}=fixture(), asOf='2026-11-23T17:40:18Z';
    const missing=key=>({key,label:key,state:'unavailable',value:null,...(key==='financeReport'?{unit:'BDT'}:{})});
    const permissions=['passport.view','visa.view','report.view','finance.report.view','finance.receipt.view'];
    state.assignments=[owner('srp',permissions)];
    state.response=result('srp','overview',{metrics:[
      {key:'passport',label:'Passports',state:'available',value:29},missing('visa'),missing('interviews'),missing('finance'),
      missing('financeReport'),missing('pending'),missing('outstandingDue'),missing('medical'),
    ]});
    native.snapshot={company:'srp',currency:'BDT',generatedAt:asOf,passports:31,interviews:2,processing:{visa:5,medical:125},
      receiptsByStatus:[{label:'Pending',count:3,amount:'25.25'},{label:'Approved',count:2,amount:'42.75'}],
      expenses:{count:1,amount:'123456789.99'}};
    const route='agency=srp&view=overview&compare=1';
    const response=await get(route);assert.equal(response.status,200);const workspace=await response.json();
    const measures=Object.fromEntries(workspace.metrics.map(m=>[m.key,m]));
    assert.equal(measures.passport.value,29);assert.equal(measures.passport.source,undefined);
    assert.equal(measures.visa.value,null);assert.equal(measures.visaStamped.value,5);assert.equal(measures.visaStamped.asOf,asOf);
    for(const [key,value] of [['finance',5],['financeReport','42.75'],['pending',3],['interviews',2]]) {
      assert.equal(measures[key].value,value);assert.equal(measures[key].source,'agency-report');assert.equal(measures[key].asOf,asOf);
    }
    assert.equal(measures.medicalFit,undefined);assert.equal(measures.outstandingDue.value,null);
    assert.doesNotMatch(JSON.stringify(workspace),/123456789/);
    assert.deepEqual(native.calls,[['membership','srp','company-only'],['source','srp','/api/companies/srp/report'],
      ['read','srp','/fixed/srp'],['membership','srp','company-only']]);
    state.response=result('srp','financeReport',{state:'unavailable',total:null,metrics:[missing('financeReport'),missing('outstandingDue')]});
    const finance=await (await get('agency=srp&view=finance&resource=financeReport')).json();
    assert.equal(finance.state,'available');assert.equal(finance.total,2);assert.deepEqual(finance.rows,[]);
    state.response=result('srp','visa',{state:'unavailable',total:null,metrics:[missing('visa')]});
    const records=await (await get('agency=srp&view=recruitment&resource=visa')).json();
    assert.equal(records.state,'unavailable');assert.equal(records.total,null);assert.deepEqual(records.rows,[]);
    assert.equal(records.metrics.find(m=>m.key==='visaStamped').value,5);
    native.calls=[];const filtered=await (await get('agency=srp&view=recruitment&resource=visa&q=case')).json();
    assert.deepEqual(native.calls,[]);assert.equal(filtered.metrics.length,1);
    state.response=result('srp','overview',{metrics:[missing('interviews'),missing('financeReport')]});
    state.assignments=[owner('srp',['passport.view'])];native.calls=[];
    assert.ok((await (await get('agency=srp&view=overview')).json()).metrics.every(m=>m.value===null));
    assert.deepEqual(native.calls,[]);
  } finally { if(original===undefined) delete process.env.SRP_WORKSPACE_DATA_MODE;else process.env.SRP_WORKSPACE_DATA_MODE=original; }
});

test('native report enforces company and subject before loading, verifies response, and rechecks both authorities afterwards',async()=>{
  const original=process.env.SRP_WORKSPACE_DATA_MODE;process.env.SRP_WORKSPACE_DATA_MODE='destination';
  try {
    for(const gate of ['staff','delegated','subject','agency','bad-report','bad-time','revoked-native','revoked-central','changed-grants']) {
      const {state,native,get}=fixture();state.assignments=[owner('srp',['passport.view'])];
      native.snapshot={company:gate==='bad-report'?'other':'srp',currency:'BDT',generatedAt:gate==='bad-time'?'bad':observed,passports:789};
      state.response=result('srp','overview',{metrics:[{key:'passport',label:'Passports',state:'unavailable',value:null}]});
      if(gate==='staff') native.role='staff';if(gate==='delegated') native.scope='management';
      if(gate==='subject') native.subject='different';if(gate==='agency') native.agency='ayman';
      if(gate==='revoked-native') native.afterRead=()=>{native.role='staff'};
      if(gate==='revoked-central') native.afterRead=()=>{state.assignments=[]};
      if(gate==='changed-grants') native.afterRead=()=>{state.assignments=[owner('srp',['report.view'])]};
      const res=await get('agency=srp&view=overview');
      assert.equal(res.status,['revoked-central','changed-grants'].includes(gate)?403:200,gate);
      assert.doesNotMatch(await res.text(),/789/,gate);
      if(['staff','delegated','subject','agency'].includes(gate))assert.equal(native.calls.length,1,gate);
    }
  } finally { if(original===undefined)delete process.env.SRP_WORKSPACE_DATA_MODE;else process.env.SRP_WORKSPACE_DATA_MODE=original; }
});

test('company-only authorization never attempts the legacy delegated Master membership fallback',async()=>{
  let checks=[];const client={auth:{getUser:async()=>({data:{user:{id:user}},error:null})},
    rpc:async(name)=>{checks.push(name);return {data:null,error:null}}};
  const companyAccess=load('lib/companies/access.ts',{'server-only':{},
    './catalog':{isIsolatedCompanyId:id=>id==='srp',companyServices:{srp:{accessRpc:'app_my_srp_access'}}},
    '@/utils/supabase/server':{createServerSupabase:async()=>client},'@/lib/security/access':access,
    '@/lib/security/auth-config':{configuredIdentityAllowed:async()=>true},'./request-origin':{},
    '@/lib/security/workspace-origin':{},'@/lib/security/onboarding':{employeeOnboardingStatus:async()=>'ready'},'@/lib/security/policy':{}});
  await assert.rejects(companyAccess.requireCompanyAccess('srp',undefined,'company-only'),{code:'COMPANY_ACCESS_DENIED'});
  assert.deepEqual(checks,['app_my_srp_access']);
});
