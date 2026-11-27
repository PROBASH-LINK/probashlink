import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import ts from 'typescript';
import {PGlite} from '@electric-sql/pglite';
import {seedSprint15,signInStaff,opsId,opsKeys,financeId,financeKeys,leaderId,teamKeys} from '../fixtures/sprint15-staff.mjs';
import {installOperationsWriter} from '../fixtures/sprint15-operations-writer.mjs';

const src=fileURLToPath(new URL('../../src/',import.meta.url));
const user='10000000-0000-4000-8000-000000000001', account='10000000-0000-4000-8000-000000000002', token='10000000-0000-4000-8000-000000000003';
const asOf='2030-06-01T10:00:00Z',rev='a'.repeat(64), agency='alislah';
const finance='finance_staff',operations='operations_staff',leader='team_leader';
const posting=['finance.receipt.create','finance.payment.verify','finance.payment.approve'];
const owner=(role,permissions,agencyId=agency)=>({role,permissions,agencyId,userId:user,platformMaster:false});
class AccessError extends Error{constructor(status,code){super(code);this.status=status;this.code=code;}}
class LegacyDocumentError extends Error{constructor(status,code){super(code);this.status=status;}}
function fixture() {
  const state={choices:[owner(finance,posting),owner(operations,['staff.task.view','staff.task.edit','document.view'])],result:null,error:null,
    calls:[],writes:true,origin:true,native:true,nativeUser:user,source:null,proof:null,downloaded:0,afterDownload:()=>{}};
  const client={rpc:async(name,args)=>{state.calls.push({name,args});return state.source?state.source(name,args):{data:state.result,error:state.error};}};
  const deps={'server-only':{},'@/lib/security/access':{AccessError,accessFailure:e=>Response.json({error:e.code??'UNAVAILABLE'},{status:e.status??503})},
    '@/lib/security/http':{privateHeaders:{'cache-control':'private, no-store'},readJson:r=>r.json(),readBody:async r=>new Uint8Array(await r.arrayBuffer())},
    '@/lib/security/workspace-origin':{workspaceReadOrigin:()=>state.origin,workspaceSameOrigin:r=>state.origin&&r.headers.get('origin')==='https://fixture.invalid'},
    '@/lib/lead-routing/communication-mode':{communicationWritesEnabled:()=>state.writes},
    '@/lib/access-control/server':{currentAccess:async()=>({client,choices:state.choices}),isStaffAssignment:a=>[finance,operations,leader].includes(a.role)&&!a.platformMaster&&a.agencyId},
    '@/lib/receipt-accounts/server':{requireReceiptAccountsActor:async()=>{if(!state.native)throw new AccessError(403,'NATIVE_DENIED');return {user:{id:state.nativeUser},snapshot:{enabled:true}};}},
    '@/lib/operations/business-client':{operationsBusinessClient:async()=>{if(!state.native)throw new AccessError(403,'NATIVE_DENIED');return client;}},
    '@/lib/documents/legacy-handler':{LegacyDocumentError},
    '@/lib/documents/legacy-server':{legacyDocumentDependencies:{
      authenticate:async()=>({user:{id:state.nativeUser}}),authorize:async()=>{if(!state.native)throw new LegacyDocumentError(403,'DENIED');},
      signedUrl:async ref=>state.signed??'https://qxuxaymcsrjpzjserwzd.supabase.co/storage/v1/object/sign/tickets/'+ref.name+'?token=synthetic',
      inspect:async()=>({mime:'application/pdf',extension:'pdf'}),
    }},
  };
  const cache=new Map();
  const fetch=async(url,opts)=>{state.downloaded++;assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error');
    assert.match(url,/^https:\/\/qxuxaymcsrjpzjserwzd\.supabase\.co\/storage\/v1\/object\/sign\/tickets\//);state.afterDownload();
    return new Response('%PDF-1.4 synthetic');};
  function load(file) {
    const absolute=resolve(src,file);if(cache.has(absolute))return cache.get(absolute);
    const js=ts.transpileModule(readFileSync(absolute+'.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
    const target={exports:{}};
    Function('module','exports','require','fetch',js)(target,target.exports,id=>{
      const path=id.startsWith('@/')?resolve(src,id.slice(2)):id.startsWith('.')?resolve(dirname(absolute),id):'';
      const alias=path.startsWith(src)?'@/'+path.slice(src.length):id;
      if(Object.hasOwn(deps,alias))return deps[alias];if(Object.hasOwn(deps,id))return deps[id];
      assert.ok(path.startsWith(src),id);return load(path);
    },fetch);
    cache.set(absolute,target.exports);return target.exports;
  }
  const routes=Object.fromEntries(['context','workspace','tasks/status','tasks/followup','receipts/options','receipts/create','documents/[id]','workflow/options','workflow/update'].map(name=>[name,load('app/api/staff-dashboard/'+name+'/route')]));
  const get=(name,params={},id='71',headers={})=>routes[name].GET(new Request('https://fixture.invalid/api/staff-dashboard/'+name+'?'+new URLSearchParams(params),{headers}),{params:Promise.resolve({id})});
  const post=(name,body,origin='https://fixture.invalid')=>routes[name].POST(new Request('https://fixture.invalid/api/staff-dashboard/'+name,{
    method:'POST',headers:{'content-type':'application/json',origin},body:JSON.stringify(body)}));
  return {state,get,post,load};
}
const page=(role,section,overrides={})=>({role,agencyId:agency,section,state:'available',total:null,metrics:[],rows:[],asOf,hasMore:false,...overrides});
const task={id:'71',label:'Assigned follow-up 71',status:'new',canEdit:true,revision:rev,version:'3',followUpAt:null};
const ws=(role,section,extra={})=>({role,agency,section,...extra});

test('verified role/agency binding covers 101+ assignments, duplicate/changed permissions and ambiguous identities',async()=>{
  const {state,get}=fixture();
  state.choices=Array.from({length:104},(_,i)=>owner(operations,['passport.view'],'Agency_বাংলা/'+i));
  state.choices.push(owner(finance,posting,state.choices[0].agencyId));
  state.result={userId:user,asOf,assignments:state.choices.map(a=>({role:a.role,agencyId:a.agencyId,name:a.agencyId,permissions:a.permissions}))};
  const response=await get('context');assert.equal(response.status,200);const data=await response.json();
  assert.equal(data.assignments.length,105);assert.equal(data.userId,user);assert.equal(JSON.parse(data.binding).length,105);assert.match(response.headers.get('cache-control'),/no-store/);
  state.result.assignments.reverse();assert.equal((await (await get('context')).json()).binding,data.binding);
  state.result.assignments.pop();assert.equal((await get('context')).status,409);
  state.result.assignments=[state.result.assignments[0],state.result.assignments[0]];assert.equal((await get('context')).status,403);
  state.result.userId=token;assert.equal((await get('context')).status,503);
  for(const role of ['master_admin','agency_admin','central_admin','marketing_staff']){state.choices=[owner(role,posting)];assert.equal((await get('context')).status,403);}
});

test('workspace checks exact role, agency, permission and response scope; search, page and projected workflow rows are isolated',async()=>{
  const {state,get}=fixture();state.choices=[owner(operations,['visa.view','document.view']),owner(finance,['finance.view'],'other')];
  state.result=page(operations,'visa',{total:1,rows:[{id:'11',status:'processing',label:'File 11',passportNo:'PRIVATE',storagePath:'SECRET'}]});
  const result=await get('workspace',ws(operations,'visa',{q:'11',page:'2'}));assert.equal(result.status,200);
  assert.deepEqual(state.calls.at(-1).args,{p_role:operations,p_agency:agency,p_section:'visa',p_query:'11',p_status:'',p_offset:40,p_limit:20});
  const body=await result.json();assert.equal(body.userId,user);assert.equal(body.role,operations);assert.doesNotMatch(JSON.stringify(body),/PRIVATE|SECRET/);
  for(const params of [ws(operations,'finance'),ws(operations,'passport'),ws(finance,'finance'),ws(leader,'tasks'),ws(operations,'visa',{agency:'other'})])
    assert.equal((await get('workspace',params)).status,403);
  state.result.agencyId='other';assert.equal((await get('workspace',ws(operations,'visa'))).status,503);
  state.result.agencyId=agency;state.result.role=finance;assert.equal((await get('workspace',ws(operations,'visa'))).status,503);
  state.result=page(operations,'overview',{metrics:[{key:'financeReport',label:'Finance',state:'available',value:3}]});
  assert.equal((await get('workspace',ws(operations,'overview'))).status,503);
  state.result=page(operations,'visa',{state:'unavailable',total:null});assert.equal((await(await get('workspace',ws(operations,'visa'))).json()).state,'unavailable');
  state.result=page(operations,'visa',{state:'empty',total:0});assert.equal((await(await get('workspace',ws(operations,'visa'))).json()).state,'empty');
  assert.equal((await get('workspace',ws(operations,'visa',{page:'-1'}))).status,400);
  assert.equal((await get('workspace',ws(operations,'visa'),'1',{'x-organization-id':user})).status,400);
});

test('task status, future follow-up and clear need the same owned record/version plus current edit grant and rollout',async()=>{
  const {state,get,post}=fixture(),scope=ws(operations,'tasks');
  state.result=page(operations,'tasks',{rows:[task]});const row=(await(await get('workspace',scope)).json()).rows[0];
  assert.equal(row.canFollowUp,true);assert.equal(row.followUpAt,null);assert.equal(row.action.version,'3');
  const changes={role:operations,agency,id:'71',version:'3',expected:rev,confirmed:true},due='2099-06-15T10:30:00+06:00';
  state.result={ok:true,role:operations,agencyId:agency,id:'71',status:'in_progress'};assert.equal((await post('tasks/status',{...changes,status:'in_progress'})).status,200);
  state.result={ok:true,role:operations,agencyId:agency,id:'71',due:'2099-06-15T04:30:00Z'};assert.equal((await post('tasks/followup',{...changes,due})).status,200);
  assert.equal(state.calls.at(-1).name,'s15_staff_task_followup');
  state.result.due=null;assert.equal((await post('tasks/followup',{...changes,due:null})).status,200);
  for(const value of ['', '2020-01-01T00:00:00Z','2099-06-15T10:00'])assert.equal((await post('tasks/followup',{...changes,due:value})).status,400);
  assert.equal((await post('tasks/followup',{...changes,due:null,confirmed:false})).status,400);
  state.error={code:'40001'};assert.equal((await post('tasks/followup',{...changes,due})).status,409);
  state.writes=false;assert.equal((await post('tasks/status',{...changes,status:'completed'})).status,403);
  state.writes=true;state.choices=[owner(operations,['staff.task.edit'])];assert.equal((await post('tasks/followup',{...changes,due:null})).status,403);
});

test('finance posting enforces all three independent grants, native collector and exact input, acknowledgments and idempotency key',async()=>{
  const {state,get,post}=fixture();
  const body={role:finance,agency,passportId:'101',accountId:account,requestId:token,amount:'12.4',expected:rev,confirmed:true};
  state.result={role:finance,agencyId:agency,available:true,hasMore:false,passports:[{id:'101',label:'Passport 101',due:'33.20',revision:rev,phone:'PRIVATE'}],accounts:[{id:account,label:'Own cash account',balance:'PRIVATE'}]};
  state.result.passports[0].due='1234567890123.90';
  const options=await get('receipts/options',{role:finance,agency});assert.equal(options.status,200);assert.doesNotMatch(await options.text(),/PRIVATE/);
  state.result={ok:true,role:finance,agencyId:agency,id:'301',status:'approved',amount:'12.40'};
  assert.equal((await post('receipts/create',body)).status,200);assert.equal(state.calls.at(-1).args.p_request,token);
  const count=state.calls.length;
  for(const key of posting){state.choices=[owner(finance,posting.filter(k=>k!==key))];assert.equal((await post('receipts/create',body)).status,403);}
  assert.equal(state.calls.length,count);state.choices=[owner(finance,posting)];
  for(const amount of ['-1','0','1e2','1.234','10000000000.01','000.1',5])assert.equal((await post('receipts/create',{...body,amount})).status,400);
  for(const patch of [{confirmed:false},{purpose:'other'},{reference:'bank transfer'},{expected:'bad'},{role:'team_leader'}])assert.ok([400,403].includes((await post('receipts/create',{...body,...patch})).status));
  assert.equal((await post('receipts/create',body,'https://elsewhere.invalid')).status,403);
  state.nativeUser=token;assert.equal((await post('receipts/create',body)).status,403);state.nativeUser=user;
  state.result.amount='13.00';assert.equal((await post('receipts/create',body)).status,503);
  state.error={code:'PT409'};assert.equal((await post('receipts/create',body)).status,409);
  state.choices=[owner(finance,posting,'other')];assert.equal((await get('receipts/options',{role:finance,agency:'other'})).status,200);
  assert.equal((await post('receipts/create',{...body,agency:'other'})).status,409);
});

test('document URL exposes only the row id; bytes require two fresh role, record and legacy-gateway proofs',async()=>{
  const {state,get}=fixture();state.result=page(operations,'documents',{rows:[{id:'71',label:'Record 71',status:'recorded',canOpen:true,name:'SECRET/name.pdf'}]});
  const record=(await(await get('workspace',ws(operations,'documents'))).json()).rows[0];
  assert.equal(record.documentUrl,'/api/staff-dashboard/documents/71?role=operations_staff&agency=alislah');assert.equal(record.name,undefined);
  const proof={userId:user,role:operations,agencyId:agency,id:'71',kind:'passport-scan',bucket:'tickets',name:'bound-file.pdf'};
  state.result=proof;
  const params={role:operations,agency};
  const file=await get('documents/[id]',params);assert.equal(file.status,200);assert.equal(file.headers.get('location'),null);assert.match(await file.text(),/%PDF/);
  for(const patch of [{agencyId:'other'},{id:'72'},{bucket:'private'},{name:'../not-bound'},{userId:token}]){
    const calls=state.downloaded;state.result={...proof,...patch};assert.equal((await get('documents/[id]',params)).status,403);assert.equal(calls,state.downloaded);
  }
  state.result=proof;state.signed='https://other.invalid/private';assert.equal((await get('documents/[id]',params)).status,503);
  state.signed=undefined;state.native=false;assert.equal((await get('documents/[id]',params)).status,403);
  state.native=true;state.afterDownload=()=>{state.result={...proof,name:'replaced.pdf'}};assert.equal((await get('documents/[id]',params)).status,403);
  state.afterDownload=()=>{state.choices=[]};state.result=proof;assert.equal((await get('documents/[id]',params)).status,403);
  assert.equal((await get('documents/[id]',{role:leader,agency})).status,403);
});

test('Operations HTTP pair accepts only exact native options, open-stage decisions, role gates and acknowledgement',async()=>{
  const {get,post,state}=fixture(),scope={role:operations,agency,section:'medical',id:'1501'};
  state.choices=[owner(operations,['medical.view','medical.edit'])];
  state.result={role:operations,agencyId:agency,section:'medical',id:'1501',available:true,current:null,revision:rev,options:['IN-PROGRESS','UNDER REVIEW'],privateNote:'PRIVATE'};
  const offer=await get('workflow/options',scope);assert.equal(offer.status,200);assert.doesNotMatch(await offer.text(),/PRIVATE/);
  state.result.options=['FIT'];assert.equal((await get('workflow/options',scope)).status,503);
  state.result.options=['IN-PROGRESS'];state.result.id='1502';assert.equal((await get('workflow/options',scope)).status,503);
  const body={...scope,value:'IN-PROGRESS',expected:rev,confirmed:true};
  state.result={ok:true,role:operations,agencyId:agency,section:'medical',id:'1501',value:'IN-PROGRESS'};
  assert.equal((await post('workflow/update',body)).status,200);
  for(const b of [{value:'FIT'},{value:'ISSUE'},{confirmed:false},{expected:''},{privateField:'test'}])assert.equal((await post('workflow/update',{...body,...b})).status,400);
  state.result.value='UNDER REVIEW';assert.equal((await post('workflow/update',body)).status,503);
  state.error={code:'40001'};assert.equal((await post('workflow/update',body)).status,409);
  state.native=false;assert.equal((await post('workflow/update',body)).status,403);state.native=true;
  for(const k of ['medical.view','medical.edit']){
    state.choices=[owner(operations,[k])];assert.equal((await get('workflow/options',scope)).status,403);
  }
  assert.equal((await get('workflow/options',{...scope,agency:'other'})).status,403);
  assert.equal((await get('workflow/options',{...scope,role:finance})).status,403);
});

test('team member workloads require independent task-view permission in the returned projection',async()=>{
  const {state,get}=fixture();
  const row={id:'251',label:'Synthetic member',status:'Approved',detail:'Open 1 · Overdue 1 · Completed 1'};
  state.choices=[owner(leader,['staff.view'])];state.result=page(leader,'team',{total:1,rows:[row]});
  const requested=ws(leader,'team');const restricted=await get('workspace',requested);assert.equal(restricted.status,200);
  assert.equal((await restricted.json()).rows[0].detail,undefined);
  state.choices=[owner(leader,['staff.view','staff.task.view'])];
  assert.equal((await (await get('workspace',requested)).json()).rows[0].detail,row.detail);
});

test('real isolated SQL through each Staff HTTP role and section returns only matching subject/day-to-day scopes',async()=>{
  const db=new PGlite();
  const names={
    s15_staff_context:[],s15_staff_workspace:['p_role','p_agency','p_section','p_query','p_status','p_offset','p_limit'],
    s15_staff_task_followup:['p_role','p_agency','p_id','p_due','p_expected','p_version','p_confirmed'],
    s15_staff_workflow_options:['p_role','p_agency','p_section','p_id'],
    s15_staff_workflow_update:['p_role','p_agency','p_section','p_id','p_value','p_expected','p_confirmed'],
  };
  try{
    await seedSprint15(db);
    const native=process.env.SPRINT15_OPERATIONS_SOURCE;
    if(native)await installOperationsWriter(db,native);
    const {state,get,post,load}=fixture();
    state.source=async(name,args={})=>{
      const keys=names[name];assert.ok(keys,name);
      try{return {data:(await db.query('select public.'+name+'('+keys.map((_,i)=>'$'+(i+1)).join(',')+') x',keys.map(k=>args[k]))).rows[0].x,error:null};}
      catch(e){return {data:null,error:{code:e.code,message:e.message}};}
    };
    const {sectionsFor}=load('lib/staff-dashboard/contract');
    for(const [role,actor,keys] of [[operations,opsId,native?[...opsKeys,'medical.edit','flight.edit']:opsKeys],[finance,financeId,financeKeys],[leader,leaderId,teamKeys]]){
      await signInStaff(db,actor);state.choices=[{...owner(role,keys),userId:actor}];
      const context=await get('context');assert.equal(context.status,200);assert.equal((await context.json()).userId,actor);
      for(const section of sectionsFor(role,keys)){
        const res=await get('workspace',ws(role,section)),data=await res.json();
        assert.equal(res.status,200,[role,section,data.error].join('/'));assert.equal(data.userId,actor);assert.equal(data.section,section);
        assert.equal(data.role,role);assert.equal(data.agencyId,agency);assert.doesNotMatch(JSON.stringify(data),/S15_PRIVATE_NOTE|S15_HIDDEN|S15_PRIVATE_NUMBER/);
      }
      if(role===operations){
        const data=await(await get('workspace',ws(role,'tasks'))).json(),row=data.rows.find(r=>r.action);
        assert.ok(row);
        const request={role,agency,id:row.id,version:row.action.version,expected:row.action.revision,confirmed:true,due:null};
        assert.equal((await post('tasks/followup',request)).status,200);
        if(native){
          const params={role,agency,section:'medical',id:'1501'};
          const res=await get('workflow/options',params),offer=await res.json();assert.equal(res.status,200);assert.equal(offer.available,true);
          const ack=await post('workflow/update',{...params,value:'UNDER REVIEW',expected:offer.revision,confirmed:true});assert.equal(ack.status,200);
          const act=await(await get('workspace',ws(role,'activity'))).json();
          assert.ok(act.rows.some(r=>r.label==='medical.workflow.updated'||r.status==='medical.workflow.updated'));
        }
      }
    }
  }finally{await db.close();}
});
