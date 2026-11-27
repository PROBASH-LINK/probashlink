import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const user='10000000-0000-4000-8000-000000000005', invitation='10000000-0000-4000-8000-000000000002';
const asOf='2026-11-24T02:30:00Z', rev='b'.repeat(64), agency='agency_মৌলভী / A';
class AccessError extends Error {constructor(status,code){super(code);this.code=code;this.status=status;}}
const access={AccessError,accessFailure:e=>Response.json({error:e.code??'UNAVAILABLE'},{status:e.status??503})};
function load(file,modules={}) {
  const source=readFileSync(new URL('../../src/'+file,import.meta.url),'utf8');
  const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
  const target={exports:{}};
  Function('module','exports','require',js)(target,target.exports,id=>{
    assert.ok(Object.hasOwn(modules,id),'Unexpected fixture dependency '+id);return modules[id];
  });return target.exports;
}
const registry=load('lib/access-control/registry.ts'),policy=load('lib/access-control/policy.ts',{'./registry':registry});
const centralContract=load('lib/central-dashboard/data-contract.ts');
const centralData=load('lib/central-dashboard/data.ts',{'./data-contract':centralContract,'../access-control/policy':policy,
  '../access-control/registry':registry,'../security/access':access});
const contract=load('lib/agency-dashboard/contract.ts',{'../central-dashboard/data-contract':centralContract});
const data=load('lib/agency-dashboard/data.ts',{'../access-control/policy':policy,'../access-control/registry':registry,
  '../central-dashboard/data':centralData,'../security/access':access,'./contract':contract});
const staff=load('lib/agency-dashboard/data-staff.ts',{'../access-control/policy':policy,'../access-control/registry':registry,
  '../central-dashboard/data':centralData,'../security/access':access,'./contract':contract,'./data':data,
  '../security/policy':{isUuid:v=>typeof v==='string'&&/^[\da-f-]{36}$/.test(v)}});
const perm=['staff.view','staff.access.assign','staff.access.revoke','staff.task.view','staff.task.edit','passport.view','report.view','whatsapp.view','agency.view'];
const bound=(permissions=perm,id=agency)=>({userId:user,role:'agency_admin',agencyId:id,platformMaster:false,permissions});
const page=(section,extra={})=>({agencyId:agency,section,asOf,state:'available',total:null,hasMore:false,rows:[],metrics:[],...extra});
const metric=(key,value,state='available')=>({key,label:key,value,state});

function fixture() {
  const state={assignments:[bound()],queries:[],ok:true,data:null,error:null,writes:true,visited:[]};
  const db={rpc:async(name,args)=>{state.queries.push({name,args});return state.rpc?state.rpc(name,args):{data:state.data,error:state.error};}};
  const guards=load('lib/agency-dashboard/server.ts',{'server-only':{},'@/lib/access-control/server':{currentAccess:async()=>({client:db,choices:state.assignments})},
    '@/lib/access-control/policy':policy,'@/lib/security/access':access});
  const http={'@/lib/security/workspace-origin':{workspaceReadOrigin:()=>state.ok,workspaceSameOrigin:req=>state.ok&&req.headers.get('origin')==='http://fixture.invalid'},
    '@/lib/security/access':access,'@/lib/security/http':{readJson:req=>req.json(),privateHeaders:{'cache-control':'private, no-store'}}};
  const native={calls:[],source:null,enabled:true,afterRead:()=>{}};
  const receipts=load('lib/agency-dashboard/data-receipts.ts',{'server-only':{},'@/lib/access-control/policy':policy,
    '@/lib/central-dashboard/data':centralData,'./data':data,'./server':guards,
    '@/lib/companies/server-config':{requireCompanyWorkspaces:()=>{}},
    '@/lib/central-dashboard/data-company-report':{requireNativeCompanyOwnerOrAdmin:async(req,id,subject)=>{
      native.calls.push(['verify',id,subject]);if(!native.enabled)throw new AccessError(403,'NO_NATIVE_MEMBERSHIP');
      return {profile:{id:'42'},companyRole:'admin'};}},
    '@/lib/companies/business-data':{companyBusinessData:async(actor,req)=>{
      assert.equal(new URL(req.url).pathname,'/api/companies/thawabet/receipts');return {client:{rpc:async(name,args)=>{
        native.calls.push([name,args]);native.afterRead();return {data:native.source,error:null};}}};}},
  });
  const modules={...http,'@/lib/agency-dashboard/data-receipts':receipts,'@/lib/agency-dashboard/data':data,'@/lib/agency-dashboard/data-http':load('lib/agency-dashboard/data-http.ts',http),
    '@/lib/agency-dashboard/data-staff':staff,'@/lib/agency-dashboard/server':guards,'@/lib/central-dashboard/data':centralData,
    '@/lib/access-control/policy':policy,'@/lib/lead-routing/communication-mode':{communicationWritesEnabled:()=>state.writes},
    '@/lib/central-dashboard/data-company-report':{addScopedCompanyMetrics:async(req,input,auth,payload,role,refresh)=>{
      assert.equal(role,'agency_admin');assert.equal(refresh,guards.requireAgencyAdmin);assert.equal(auth.agencyId,input.agency);
      state.visited.push(input.agency);return payload;
    }}};
  const routes=Object.fromEntries(['context','workspace','staff/member','staff/access','staff/invite','tasks/status'].map(path=>[
    path,load('app/api/agency-admin/'+path+'/route.ts',modules)]));
  const get=(path,params={},headers={})=>routes[path].GET(new Request('http://fixture.invalid/api/agency-admin/'+path+'?'+new URLSearchParams(params),{headers}));
  const post=(path,body,origin='http://fixture.invalid')=>routes[path].POST(new Request('http://fixture.invalid/api/agency-admin/'+path,{
    method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)}));
  return {state,native,get,post};
}

test('own-agency session, exact opaque selector, fresh role and unambiguous membership guard every route',async()=>{
  const {state,get,post}=fixture();
  state.data={userId:user,asOf,agencies:[{id:agency,name:'Agency test',state:'inherited',permissions:perm}]};
  const dir=await get('context');assert.equal(dir.status,200);assert.match(dir.headers.get('cache-control'),/no-store/);
  const out=await dir.json();assert.equal(out.assignments[0].agencyId,agency);assert.equal(out.binding,centralContract.centralAssignmentBinding(out.assignments));
  assert.equal((await get('context',{agency})).status,400);
  state.data=page('passport',{rows:[{id:'4',status:'active',label:'Passport record #4',passportNumber:'PRIVATE_IDENTIFIER'}]});
  const read=async()=>get('workspace',{agency,view:'recruitment',resource:'passport',q:'41',page:'2'});
  assert.equal((await read()).status,200);assert.equal(state.queries.at(-1).args.p_offset,40);
  assert.doesNotMatch(await (await read()).text(),/PRIVATE_IDENTIFIER/);
  assert.equal((await get('workspace',{agency:'other',view:'overview'})).status,403);
  assert.equal((await get('workspace',{agency,view:'overview',role:'master_admin'})).status,400);
  assert.equal((await get('workspace',{agency,view:'overview'},{'x-organization-id':user})).status,400);
  state.ok=false;assert.equal((await read()).status,403);state.ok=true;
  for(const choices of [[],[bound(),bound(perm,'other')],[bound(),bound()],
     [{...bound(),role:'master_admin',platformMaster:true}],[{...bound(),role:'central_admin'}]]) {
    state.assignments=choices;assert.equal((await read()).status,403);assert.equal((await get('context')).status,403);
    assert.equal((await post('staff/invite',{agency,id:'1',role:'operations_staff',expected:rev,confirmed:true})).status,403);
  }
});

test('agency finance, communications, documents and reporting each enforce the exact permission',async()=>{
  const {state,get}=fixture();
  for(const [view,resource,key] of [['finance','finance','finance.receipt.view'],['finance','financeReport','finance.report.view'],
    ['recruitment','documents','document.view'],['communications','conversations','whatsapp.view'],['communications','notifications','whatsapp.view'],
    ['settings','preferences','agency.view'],['reports','overview','report.view']]){
    state.assignments=[bound([])];const params={agency,view,resource};
    assert.equal((await get('workspace',params)).status,403);
    state.assignments=[bound([key])];state.data=page(resource,{state:'unavailable',total:null,metrics:[...(resource==='overview'?[]:[metric(resource,null,'unavailable')])]});
    const response=await get('workspace',params);assert.equal(response.status,200);assert.equal((await response.json()).state,'unavailable');
    state.data=page(resource,{state:'empty',total:0,metrics:[]});
    assert.equal((await (await get('workspace',params)).json()).state,'empty');
  }
  state.assignments=[bound(['report.view'])];state.data=page('overview',{metrics:[{...metric('financeReport','1.00'),unit:'BDT'}]});
  assert.equal((await get('workspace',{agency,view:'reports'})).status,503);
  state.assignments=[bound(['staff.access.assign'])];state.data=page('overview',{metrics:[metric('pendingInvitations',1),metric('pendingStaffApprovals',1)]});
  assert.equal((await get('workspace',{agency,view:'overview'})).status,503);
  state.assignments=[bound(['staff.view','staff.access.assign'])];assert.equal((await get('workspace',{agency,view:'overview'})).status,200);
  state.data=page('overview',{agencyId:'other'});assert.equal((await get('workspace',{agency,view:'overview'})).status,503);
});

const staffBody={agency,id:'41',role:'operations_staff',expected:rev,confirmed:true};
const member={agencyId:agency,staffId:'41',label:'Fixture staff',manageable:true,revision:rev,canAssign:true,canRevoke:true,
  grants:[{role:'operations_staff',state:'active',permissions:['passport.view'],effectivePermissions:['passport.view'],expiresAt:null}],
  invitations:[{id:invitation,role:'operations_staff',state:'accepted',createdAt:asOf,canFulfill:true,issuedByMe:true}],assignable:{operations_staff:['passport.view']}};

test('staff detail and scoped in-app invitations bind a verified roster position and restrict output',async()=>{
  const {state,get,post}=fixture();state.data={...member,internalUserId:'PRIVATE_SUBJECT'};
  const read=()=>get('staff/member',{agency,id:'41'});
  const result=await read();assert.equal(result.status,200);const output=await result.json();
  assert.equal(output.canInvite,true);assert.equal(output.invitations[0].canFulfill,true);assert.equal(output.internalUserId,undefined);
  state.assignments=[bound(['staff.view'])];let readonly=await (await read()).json();assert.equal(readonly.canInvite,false);assert.equal(readonly.canRevoke,false);
  assert.equal(readonly.invitations[0].canFulfill,false);assert.deepEqual(readonly.assignable,{});
  state.assignments=[bound()];state.data={...member,agencyId:'other'};assert.equal((await read()).status,503);
  state.data={ok:true,code:'OK',secret:'PRIVATE'};const response=await post('staff/invite',staffBody);assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{ok:true,code:'OK'});
  assert.deepEqual(state.queries.at(-1),{name:'s14_agency_invite',args:{p_agency:agency,p_staff_id:'41',p_role:'operations_staff',p_expected:rev,p_confirmed:true}});
  for(const payload of [{...staffBody,confirmed:false},{...staffBody,email:'fixture@example.invalid'},{...staffBody,role:'central_admin'},
    {...staffBody,id:'-1'},{...staffBody,expected:'stale'}])assert.equal((await post('staff/invite',payload)).status,400);
  state.assignments=[bound(['user.edit','staff.view'])];assert.equal((await post('staff/invite',staffBody)).status,403);
});

test('staff access mutation needs distinct owner-issued scoped keys, matching role ceiling, confirmation, consent and optimistic revision',async()=>{
  const {state,post}=fixture();state.data={ok:true,code:'OK'};
  const active={...staffBody,state:'active',permissions:['passport.view']};
  assert.equal((await post('staff/access',active)).status,200);
  assert.equal((await post('staff/access',{...active,agency:'wrong'})).status,403);
  assert.equal((await post('staff/access',{...active,role:'master_admin'})).status,400);
  assert.equal((await post('staff/access',{...active,permissions:['finance.payment.approve']})).status,400);
  assert.equal((await post('staff/access',{...active,permissions:['visa.edit']})).status,403);
  assert.equal((await post('staff/access',{...active,state:'suspended'})).status,400);
  assert.equal((await post('staff/access',active,'https://other.invalid')).status,403);
  for(const code of ['STALE_VERSION','INVITATION_REQUIRED']) {state.data={ok:false,code};assert.equal((await post('staff/access',active)).status,409);}
  state.assignments=[bound(['staff.view','staff.access.revoke'])];state.data={ok:true,code:'OK'};
  assert.equal((await post('staff/access',active)).status,403);
  assert.equal((await post('staff/access',{...active,state:'suspended',permissions:[]})).status,200);
  assert.equal((await post('staff/access',{...active,state:'revoked',permissions:[]})).status,200);
  state.assignments=[bound(['staff.view','staff.access.assign'])];assert.equal((await post('staff/access',{...active,state:'revoked',permissions:[]})).status,403);
  state.data={ok:true,code:'other'};assert.equal((await post('staff/access',{...active,permissions:[]})).status,503);
});

test('task mutation is limited to existing status writer with agency-bound optimistic proof and rollout; records stay redacted',async()=>{
  const {state,get,post}=fixture();state.data=page('tasks',{rows:[{id:'71',label:'Follow-up 71',status:'new',canEdit:true,version:'2',revision:rev,phone:'PRIVATE'}]});
  const read=async()=>get('workspace',{agency,view:'tasks'});
  const row=(await (await read()).json()).rows[0];assert.equal(row.action.version,'2');assert.equal(row.phone,undefined);
  const change={agency,id:'71',status:'completed',version:'2',expected:rev,confirmed:true};
  state.writes=false;assert.equal((await post('tasks/status',change)).status,403);assert.equal((await (await read()).json()).rows[0].action,undefined);
  state.writes=true;assert.equal((await post('tasks/status',{...change,assignee:'different'})).status,400);
  state.data={ok:true,id:'71',agencyId:agency,status:'completed'};assert.equal((await post('tasks/status',change)).status,200);
  state.error={code:'40001'};assert.equal((await post('tasks/status',change)).status,409);
  state.error={code:'42501'};assert.equal((await post('tasks/status',change)).status,403);
  state.error=null;state.data.agencyId='other';assert.equal((await post('tasks/status',change)).status,503);
});

test('native receipts require own agency, matching native owner or admin, both current authorizations and a verified scoped page',async()=>{
  const previous=process.env.THAWABET_WORKSPACE_DATA_MODE;process.env.THAWABET_WORKSPACE_DATA_MODE='destination';
  try {
    const {state,native,get}=fixture(), financial=['finance.receipt.view'];
    state.assignments=[bound(financial,'thawabet')];state.data=page('finance',{agencyId:'thawabet',state:'unavailable',total:null,
      metrics:[metric('finance',null,'unavailable'),metric('pending',null,'unavailable')]});
    const source={company:'thawabet',page:0,pageSize:20,total:1,rows:[{id:98,status:'Approved',amount:'12.45',currency:'BDT',
      passport_no:'PRIVATE_ID',attachment_url:'PRIVATE_SIGNED_URL',name:'PRIVATE_NAME'}]};
    native.source=source;
    const params={agency:'thawabet',view:'finance',resource:'finance',q:'voucher'};
    const result=await get('workspace',params);assert.equal(result.status,200);const body=await result.json();
    assert.equal(body.total,1);assert.equal(body.recordSource,'agency-receipts');assert.deepEqual(body.rows,[{id:'98',label:'রসিদ #98',status:'approved',detail:'12.45 BDT'}]);
    assert.doesNotMatch(JSON.stringify(body),/PRIVATE/);assert.equal(body.metrics[1].value,null);
    assert.deepEqual(native.calls.map(c=>c[0]),['verify','thawabet_receipts_read','verify']);
    assert.deepEqual(native.calls[1][1],{p_view:'receipts',p_search:'voucher',p_page:0,p_document:null});
    native.calls=[];assert.equal((await (await get('workspace',{...params,status:'approved'})).json()).state,'unavailable');assert.deepEqual(native.calls,[]);
    for(const malformed of [{...source,company:'different'},{...source,total:2},{...source,rows:[{...source.rows[0],company:'other'}]}]){
      native.source=malformed;assert.equal((await (await get('workspace',params)).json()).state,'unavailable');
    }
    native.source=source;native.afterRead=()=>{native.enabled=false};assert.equal((await (await get('workspace',params)).json()).state,'unavailable');
    native.enabled=true;native.afterRead=()=>{state.assignments=[]};assert.equal((await get('workspace',params)).status,403);
  } finally{if(previous===undefined)delete process.env.THAWABET_WORKSPACE_DATA_MODE;else process.env.THAWABET_WORKSPACE_DATA_MODE=previous;}
});

test('real SQL and HTTP agree on verified roster, invitation acceptance and grant, finance and official status projections',async()=>{
  const {PGlite}=await import('@electric-sql/pglite');
  const {seedSprint14,signInAgency,agencyAdminId,agencyStaffId,agencyAdminKeys}=await import('../fixtures/sprint14-agency.mjs');
  const db=new PGlite();
  try {
    await seedSprint14(db);await signInAgency(db,agencyAdminId);
    const {state,get,post}=fixture();
    state.assignments=[{...bound(agencyAdminKeys,'alislah'),userId:agencyAdminId}];
    const procedures={
      s14_agency_context:[],s14_agency_workspace:['p_agency','p_section','p_query','p_status','p_offset','p_limit'],
      s14_agency_task_status:['p_agency','p_id','p_status','p_expected','p_version','p_confirmed'],
      s14_agency_staff_member:['p_agency','p_staff_id'],s14_agency_invite:['p_agency','p_staff_id','p_role','p_expected','p_confirmed'],
      s14_agency_staff_access:['p_agency','p_staff_id','p_role','p_state','p_permissions','p_expected','p_confirmed'],
    };
    state.rpc=async(name,args)=>{
      const keys=procedures[name];assert.ok(keys);const sql='select public.'+name+'('+keys.map((_,i)=>'$'+(i+1)).join(',')+') result';
      try{return {data:(await db.query(sql,keys.map(k=>args[k]))).rows[0].result,error:null};}
      catch(e){return {data:null,error:{code:e.code,message:e.message}};}
    };
    const directory=await get('context');assert.equal(directory.status,200);assert.equal((await directory.json()).assignments[0].agencyId,'alislah');
    const check=async(view,resource)=>(await get('workspace',{agency:'alislah',view,resource}));
    for(const [view,resource] of [['overview','overview'],['reports','overview'],['communications','conversations'],
      ['communications','notifications'],['finance','finance'],['finance','financeReport'],['settings','profile'],['settings','preferences'],
      ['recruitment','documents'],['staff','staff'],['audit','audit']]) {
      const response=await check(view,resource);assert.equal(response.status,200,resource);
      const body=await response.json();assert.equal(body.agencyId,'alislah');
      assert.doesNotMatch(JSON.stringify(body),/SYNTHETIC-PASSPORT-SECRET|private\.invalid|synthetic-provider-|Synthetic applicant name/);
    }
    const tasks=await (await check('tasks','tasks')).json(), work=tasks.rows.find(r=>r.id==='1301');
    assert.ok(work.action);
    const move={agency:'alislah',id:work.id,status:'waiting_customer',version:work.action.version,expected:work.action.revision,confirmed:true};
    assert.equal((await post('tasks/status',move)).status,200);
    assert.equal((await post('tasks/status',{...move,status:'completed'})).status,409);
    const detail=async()=>{const response=await get('staff/member',{agency:'alislah',id:'2'});assert.equal(response.status,200);return response.json();};
    let member=await detail();assert.equal(member.canInvite,true);
    const change={agency:'alislah',id:'2',role:'operations_staff',state:'active',permissions:['passport.view'],expected:member.revision,confirmed:true};
    assert.equal((await post('staff/access',change)).status,409);
    const offer={agency:'alislah',id:'2',role:'operations_staff',expected:member.revision,confirmed:true};
    assert.equal((await post('staff/invite',offer)).status,200);
    member=await detail();const sent=member.invitations.find(i=>i.state==='pending');assert.ok(sent);assert.equal(sent.issuedByMe,true);
    await signInAgency(db,agencyStaffId);
    assert.equal((await db.query('select public.s14_answer_invitation($1,true,true) r',[sent.id])).rows[0].r.ok,true);
    await signInAgency(db,agencyAdminId);member=await detail();assert.equal(member.invitations.find(i=>i.id===sent.id).canFulfill,true);
    const awaiting=await (await check('overview','overview')).json();assert.equal(awaiting.metrics.find(m=>m.key==='pendingStaffApprovals').value,1);
    assert.equal(awaiting.metrics.find(m=>m.key==='pendingInvitations').value,0);
    assert.equal((await post('staff/access',{...change,expected:member.revision})).status,200);
    const fulfilled=await (await check('overview','overview')).json();assert.equal(fulfilled.metrics.find(m=>m.key==='pendingStaffApprovals').value,0);
    member=await detail();assert.deepEqual(member.grants.find(g=>g.role==='operations_staff').effectivePermissions,['passport.view']);
    assert.equal((await post('staff/access',{...change,state:'suspended',permissions:[],expected:member.revision})).status,200);
    member=await detail();assert.deepEqual(member.grants.find(g=>g.role==='operations_staff').effectivePermissions,[]);
    await signInAgency(db,agencyStaffId);assert.equal((await check('finance','finance')).status,403);
  } finally {await db.close();}
});

test('interview totals and scheduled record details enforce independent scopes and safe row fields',async()=>{
  const {state,get}=fixture();
  const params={agency,view:'recruitment',resource:'interviews'};
  state.assignments=[bound(['report.view'])];
  const value=page('interviews',{state:'unavailable',total:null,metrics:[metric('interviews',2)]});
  state.data=value;
  const summary=await get('workspace',params);assert.equal(summary.status,200);
  assert.deepEqual((await summary.json()).metrics,[metric('interviews',2)]);
  for (const filter of [{q:'1401'},{status:'selected'},{page:'1'}])assert.equal((await get('workspace',{...params,...filter})).status,403);
  const interview={id:'1401',label:'PRIVATE_NAME',detail:'2026-11-24',status:'selected',assignee:'PRIVATE_STAFF',updatedAt:asOf,
    followUp:'PRIVATE',passportNumber:'PRIVATE',document:'PRIVATE'};
  state.data=page('interviews',{total:2,rows:[interview],metrics:[metric('interviews',2)]});
  assert.equal((await get('workspace',params)).status,503);
  state.data=page('overview',{rows:[interview],metrics:[metric('interviews',2)]});assert.equal((await get('workspace',{agency,view:'reports'})).status,503);
  state.assignments=[bound(['passport.view'])];assert.equal((await get('workspace',params)).status,403);
  state.assignments=[bound(['report.view','passport.view'])];state.data=page('interviews',{total:1,rows:[interview],metrics:[metric('interviews',1)]});
  const records=await (await get('workspace',{...params,status:'selected'})).json();
  assert.deepEqual(records.rows,[{id:'1401',label:'ইন্টারভিউ #1401',status:'selected',detail:'2026-11-24'}]);
  for(const change of [{id:'secret'},{status:'PRIVATE_NOTES'},{detail:'Private applicant date'},{detail:'2026-02-31'}]){
    state.data.rows=[{...interview,...change}];assert.equal((await get('workspace',params)).status,503);
  }
});

test('local management interview schedule separates appointment records, native report counts and unavailable sources',async()=>{
  const {PGlite}=await import('@electric-sql/pglite');
  const {seedSprint14,seedScheduledInterviews,signInAgency,agencyAdminId,masterId}=await import('../fixtures/sprint14-agency.mjs');
  const db=new PGlite();
  try{
    await seedSprint14(db);
    const {state,get}=fixture();
    state.rpc=async(name,args)=>{
      assert.equal(name,'s14_agency_workspace');
      try{return {data:(await db.query('select public.s14_agency_workspace($1,$2,$3,$4,$5,$6) r',
        [args.p_agency,args.p_section,args.p_query,args.p_status,args.p_offset,args.p_limit])).rows[0].r,error:null};}
      catch(e){return {data:null,error:{code:e.code,message:e.message}};}
    };
    const grant=async keys=>{
      await signInAgency(db,masterId);
      const {rows}=await db.query("select public.s11_set_agency_grant($1,'agency_admin','alislah','active',$2,null,true) r",[agencyAdminId,keys]);
      assert.equal(rows[0].r.ok,true);
      state.assignments=[{...bound(keys,'alislah'),userId:agencyAdminId}];await signInAgency(db,agencyAdminId);
    };
    const request=async(params={})=>get('workspace',{agency:'alislah',view:'recruitment',resource:'interviews',...params});
    await grant(['report.view','passport.view']);
    let page=await (await request()).json();assert.equal(page.metrics[0].state,'unavailable');assert.equal(page.metrics[0].value,null);
    await db.exec('reset role');await seedScheduledInterviews(db);await signInAgency(db,agencyAdminId);
    page=await (await request()).json();assert.equal(page.metrics[0].value,3);assert.deepEqual(page.rows.map(row=>row.id).sort(),['1401','1402','1403']);
    assert.doesNotMatch(JSON.stringify(page),/S14_PRIVATE_INTERVIEW/);assert.ok(page.rows.every(r=>/^\d{4}-\d\d-\d\d$/.test(r.detail)));
    page=await (await request({status:'selected'})).json();assert.deepEqual(page.rows.map(r=>r.id),['1401']);
    await grant(['report.view']);page=await (await request()).json();assert.deepEqual(page.rows,[]);assert.equal(page.total,null);
    assert.equal(page.state,'unavailable');assert.equal(page.metrics[0].value,3);
    assert.equal((await request({q:'1401'})).status,403);
    const report=await (await get('workspace',{agency:'alislah',view:'reports'})).json();assert.deepEqual(report.rows,[]);
    assert.equal(report.metrics.find(m=>m.key==='interviews').value,3);
    await grant(['passport.view']);assert.equal((await request()).status,403);
  } finally {await db.close();}
});
