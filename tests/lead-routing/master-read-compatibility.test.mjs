import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {previewRuntime} from '../../src/lib/security/preview-write-policy.ts';
import * as mode from '../../src/lib/lead-routing/communication-mode.ts';
import * as operations from '../../src/lib/lead-routing/operations-policy.ts';
import {missingMasterRpc} from '../../src/lib/lead-routing/missing-master-rpc.ts';
import * as inboxWork from '../../src/lib/lead-routing/inbox-work.ts';
import {staffSendEnabled} from '../../src/lib/lead-routing/staff-send-gate.ts';

const origin='https://fixture.invalid';
const setupRpc='app_master_phase4_routing_setup', ledgerRpc='app_master_marketplace_routing_results';
const missing=name=>({error:{code:'PGRST202',message:'Could not find the function public.'+name+'(p_org) in the schema cache'}});
const compiled=new Map();
function load(path,imports,env) {
  if(!compiled.has(path)){
    const source=readFileSync(new URL('../../src/'+path,import.meta.url),'utf8');
    compiled.set(path,new vm.Script(ts.transpileModule(source,{compilerOptions:{
      module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,
    }}).outputText,{filename:path}));
  }
  const exports={};
  compiled.get(path).runInNewContext({exports,URL,Response,process:{env},require:key=>{
    assert.ok(Object.hasOwn(imports,key),key);return imports[key];
  }});
  return exports;
}

test('Central routing exposes transfer decisions only when Central, read, and write controls all allow it',()=>{
  const base={PROBASHLINK_COMMUNICATION_MODE:'central',PROBASHLINK_MASTER_ROUTING_READ:'enabled',PROBASHLINK_COMMUNICATION_WRITES_ENABLED:'true'};
  const allowed=env=>load('lib/lead-routing/agency-intake-policy.ts',{
    '@/lib/security/preview-write-policy':{previewRuntime},'./communication-mode':mode,
  },env).centralRoutingDecisionsEnabled();
  assert.equal(allowed(base),true);
  for(const controls of [
    {PROBASHLINK_COMMUNICATION_MODE:'native'}, {PROBASHLINK_MASTER_ROUTING_READ:undefined},
    {PROBASHLINK_COMMUNICATION_WRITES_ENABLED:'false'}, {APP_ENV:'isolated'}, {APP_ENV:'localqa'},
    {VERCEL_ENV:'preview'}, {PROBASHLINK_DASHBOARD_READ_MODE:'central-read-only'},
  ]) assert.equal(allowed({...base,...controls}),false);
});

class AccessError extends Error {constructor(status,code){super(code);this.status=status;}}
function fixture(results,overrides={}) {
  const calls=[];
  const env={PROBASHLINK_COMMUNICATION_MODE:'central',PROBASHLINK_MASTER_ROUTING_READ:'enabled',
    PROBASHLINK_ROUTING_REVIEW:'enabled',PROBASHLINK_COMMUNICATION_WRITES_ENABLED:'true',
    LEAD_ROUTING_STAFF_INBOX_ENABLED:'true',...overrides.env};
  const actor={organizationId:'fixture-org',supabase:{rpc:async(name,args)=>{
    calls.push({name,args:structuredClone(args)});
    return results[name]??{error:{code:'UNEXPECTED_RPC'}};
  }}};
  const policy=load('lib/lead-routing/agency-intake-policy.ts',{
    '@/lib/security/preview-write-policy':{previewRuntime},'./communication-mode':mode,
  },env);
  const trusted=request=>request.headers.get('origin')===origin;
  const report=load('lib/lead-routing/agency-report-csv.ts',{
    './master-communication-report':load('lib/lead-routing/master-communication-report.ts',{'./inbox-work':inboxWork},env),
  },env);
  const imports={
    '@/lib/lead-routing/agency-intake-policy':policy,
    '@/lib/lead-routing/communication-mode':{centralCommunicationEnabled:()=>mode.centralCommunicationEnabled(env),
      communicationWritesEnabled:()=>mode.communicationWritesEnabled(env)},
    '@/lib/lead-routing/missing-master-rpc':{missingMasterRpc},
    '@/lib/lead-routing/operations-policy':operations,
    '@/lib/lead-routing/agency-report-csv':report,
    '@/lib/companies/catalog':{isCompanyId:id=>['alislah','srp','ayman','thawabet','mahmuda'].includes(id)},
    '@/lib/security/http':{privateHeaders:{'Cache-Control':'private, no-store'},readJson:r=>r.json(),textField:v=>v},
    '@/lib/security/workspace-origin':{workspaceReadOrigin:trusted,workspaceSameOrigin:trusted},
    '@/lib/security/owner-pilot':{ownerPilotOrigin:origin},
    '@/lib/security/auth-config':{authConfiguration:async()=>({url:origin,preview:false})},
    '@/lib/security/master-owner':{requireMasterOwner:async()=>{
      if(overrides.denied)throw new AccessError(403,'DENIED');
      return actor;
    }},
    '@/lib/security/access':{AccessError,accessFailure:error=>Response.json({error:error.message},{status:error.status||503})},
  };
  const invoke=(path,query='',body,requestOrigin=origin)=>{
    const method=body===undefined?'GET':'POST';
    return load('app/api/admin/'+path+'/route.ts',imports,env)[method](new Request(origin+'/'+path+query,{
      method,headers:{origin:requestOrigin,'content-type':'application/json'},body:JSON.stringify(body),
    }));
  };
  const inbox=(company,query='')=>{
    const staffImports={...imports,
      '@/lib/companies/access':{},'@/lib/security/policy':{},
      '@/lib/lead-routing/inbox-work':inboxWork,'@/lib/lead-routing/staff-send-gate':{staffSendEnabled},
      '@/lib/lead-routing/project-refs.mjs':{projectRefs:{alislah:'fixture'}},
      '@/lib/security/auth-config':{authConfiguration:async()=>({url:'https://fixture.supabase.co'})},
      '@/utils/supabase/server':{createServerSupabase:async()=>({...actor.supabase,auth:{
        getUser:async()=>({data:{user:overrides.signedOut?null:{id:'fixture-user'}}}),
      }})},
    };
    staffImports['./recorded-inbox']=load('app/api/lead-routing/inbox/[company]/recorded-inbox.ts',staffImports,env);
    staffImports['./work-inbox']=load('app/api/lead-routing/inbox/[company]/work-inbox.ts',staffImports,env);
    const request=new Request(origin+'/api/lead-routing/inbox/'+company+query,{headers:{origin}});
    return load('app/api/lead-routing/inbox/[company]/route.ts',staffImports,env).GET(request,{params:Promise.resolve({company})});
  };
  return {calls,invoke,inbox,metricKeys:Object.keys(report.agencyMetricNames)};
}
const baseSetup={agencies:[{id:'srp',name:'One'},{id:'ayman',name:'Two'}],
  topics:[{id:'first',agencies:['srp','ayman']},{id:'second',agencies:['ayman']}],
  staff:[{id:'1',agency:'ayman'},{id:'2',agency:'srp'}]};
const ledger={counts:{total:1,assigned:1,unassigned:0},next:null,rows:[{lead:'1',agency:'srp'}]};
const agencies=['alislah','thawabet','srp','mahmuda','ayman'];
const inboxRpc='app_marketplace_work_inbox', detailRpc='app_marketplace_inbox_detail';
const reportRpc='app_master_inquiry_report', failuresRpc='app_master_marketplace_channel_failures';
const inboxCounts=Object.fromEntries(inboxWork.inboxViews.map(view=>[view,view==='all'||view==='assigned'?1:0]));

test('restored read models serve authorized Master, Agency and Staff requests with the selected agency',async()=>{
  for(const agency of agencies){
    const results={},f=fixture(results);
    const counts=Object.fromEntries(f.metricKeys.map(key=>[key,key==='inquiries'?1:0]));
    const summary={revision:'a'.repeat(64),asOf:'2026-11-01T00:00:00Z',totals:counts,
      agencies:[{id:agency,name:'Fixture agency',counts}],staff:[],
      dataGaps:{assignmentTime:0,completionTime:0,receiptTime:0,firstReplyTime:0}};
    results[reportRpc]={data:summary};
    const report=await f.invoke('communication/report','?agency='+agency+'&channel=whatsapp');
    assert.equal(report.status,200);assert.deepEqual(await report.json(),summary);
    assert.equal(f.calls.at(-1).args.p_agency,agency);assert.equal(f.calls.at(-1).args.p_channel,'whatsapp');
    const originalAgency=agencies.find(id=>id!==agency);
    const page={counts:{total:3,assigned:1,unassigned:2},next:null,rows:[
      {lead:'1',agency,staff:'fixture-staff'},{lead:'2',requested_agency:agency,state:'unassigned'},
      {lead:'3',pending_scope_agency:agency,requested_agency:originalAgency,state:'allocation_paused'},
    ]};
    results[ledgerRpc]={data:page};
    const result=await f.invoke('lead-routing','?scope='+agency+'&view=assignments');
    assert.equal(result.status,200);assert.deepEqual(await result.json(),page);
    assert.deepEqual(f.calls.at(-1).args,{p_org:'fixture-org',p_agency:agency,p_view:'assignments',p_before:null});
    const inboxPage={counts:inboxCounts,assignments:[{id:'1',agency,staff:'fixture-staff'}],nextBefore:null};
    results[inboxRpc]={data:inboxPage};
    results[detailRpc]={data:{lead:{id:'1',agency},messages:[]}};
    for(const [query,scope] of [['','staff'],['?scope=agency','agency']]){
      const response=await f.inbox(agency,query);
      assert.equal(response.status,200);assert.deepEqual(await response.json(),inboxPage);
      assert.equal(f.calls.at(-1).args.p_scope,scope);assert.equal(f.calls.at(-1).args.p_agency,agency);
      const detail=await f.inbox(agency,query?query+'&id=1':'?id=1');
      assert.equal(detail.status,200);assert.equal((await detail.json()).lead.agency,agency);
      assert.deepEqual([f.calls.at(-1).name,f.calls.at(-1).args.p_id],[detailRpc,'1']);
    }
    const totals=await f.inbox(agency,'?scope=agency&summary=counts');
    assert.deepEqual(await totals.json(),{counts:inboxCounts});assert.equal(f.calls.at(-1).args.p_counts_only,true);
  }
  const key='event:'+'a'.repeat(64),at='2026-11-01T00:00:00Z';
  const f=fixture({[failuresRpc]:{data:[{issue_key:key,occurred_at:at,reason:'fixture',channel:'whatsapp',
    conversation:null,attempts:1,receipt_status:null}]}});
  const failures=await f.invoke('communication','?view=channel-failures');
  assert.equal(failures.status,200);assert.deepEqual((await failures.json()).items,
    [{id:key,at,reason:'fixture',code:null,channel:'whatsapp',inquiry:null,attempts:1,receipt:null}]);
  assert.deepEqual(f.calls[0],{name:failuresRpc,args:{p_org:'fixture-org',p_before_time:null,p_before_key:null}});
  assert.equal((await f.invoke('communication','?view=channel-failures&agency=srp')).status,400);
  assert.equal(f.calls.length,1);
});

test('recorded inbox only serves the requested role and assignment after a named missing reader',async()=>{
  const recorded='app_marketplace_recorded_inbox';
  for(const agency of agencies){
    for(const [rpc,query] of [[inboxRpc,''],[inboxRpc,'?scope=agency'],[detailRpc,'?id=1']]){
      for(const [result,status] of [[missing(rpc),503],[{error:{code:'42501'}},403]]){
        const f=fixture({[rpc]:result,[recorded]:missing(recorded)});
        assert.equal((await f.inbox(agency,query)).status,status);
        assert.deepEqual(f.calls.map(c=>[c.name,c.args.p_agency]),status===503?[[rpc,agency],[recorded,agency]]:[[rpc,agency]]);
      }
    }
    const signedOut=fixture({},{signedOut:true});
    assert.equal((await signedOut.inbox(agency)).status,401);assert.equal(signedOut.calls.length,0);
    const lead={id:'1',agency,staff:'fixture-staff',version:'3',open:true,channel:'whatsapp',country:null,work:null};
    for(const role of ['staff','agency']){
      const scope=role==='agency'?'scope=agency':'';
      const list={mode:'recorded',assignments:[lead],nextBefore:null};
      const history={mode:'recorded',lead,messages:[],next:null};
      for(const [rpc,query,data] of [[inboxRpc,'?'+scope,list],[detailRpc,'?id=1'+(scope?'&'+scope:''),history]]){
        const f=fixture({[rpc]:missing(rpc),[recorded]:{data}});
        const response=await f.inbox(agency,query);
        assert.equal(response.status,200);assert.deepEqual(await response.json(),data);
        assert.deepEqual(f.calls.map(c=>[c.name,c.args.p_agency,c.args.p_scope]),[[rpc,agency,role],[recorded,agency,role]]);
      }
    }
    const foreign=fixture({[detailRpc]:missing(detailRpc),[recorded]:{data:{mode:'recorded',lead:{...lead,agency:'foreign'},messages:[],next:null}}});
    assert.equal((await foreign.inbox(agency,'?id=1')).status,503);
    const denied=fixture({[detailRpc]:missing(detailRpc),[recorded]:{error:{code:'42501'}}});
    assert.equal((await denied.inbox(agency,'?id=1')).status,403);
    const nested=fixture({[detailRpc]:missing('private_nested_dependency')});
    assert.equal((await nested.inbox(agency,'?id=1')).status,503);assert.equal(nested.calls.length,1);
  }
});

test('missing, denied and invalid database reads never become an empty or cross-agency success',async()=>{
  const denied=fixture({},{denied:true});
  for(const [path,query] of [['communication/report','?agency=srp'],['communication','?view=channel-failures'],['lead-routing','?scope=srp']])
    assert.equal((await denied.invoke(path,query)).status,403);
  assert.equal(denied.calls.length,0);
  const unowned={lead:'2',state:'unassigned'};
  const invalidPending=[unowned,{...unowned,requested_agency:'ayman'},
    {...unowned,pending_scope_agency:'ayman',requested_agency:'srp'},
    {...unowned,pending_scope_agency:null,requested_agency:'srp'},
    {lead:'2',requested_agency:'srp'},{...unowned,requested_agency:'srp',staff:'fixture-staff'}];
  for(const data of [null,{}, {...ledger,rows:[{lead:'1',agency:'ayman'}]}, {...ledger,next:'invalid'},
    ...invalidPending.map(row=>({...ledger,rows:[row]}))]){
    const f=fixture({[ledgerRpc]:{data}});
    assert.equal((await f.invoke('lead-routing','?scope=srp')).status,503);
    assert.deepEqual(f.calls.map(c=>c.name),[ledgerRpc]);
  }
  const empty=fixture({[inboxRpc]:{data:{counts:Object.fromEntries(inboxWork.inboxViews.map(view=>[view,0])),assignments:[],nextBefore:null}}});
  assert.equal((await empty.inbox('srp')).status,200);
  for(const [query,page] of [['?scope=agency&summary=counts',{}],
    ['?scope=agency&summary=counts',{counts:{...inboxCounts,overdue:-1}}],
    ['',{counts:inboxCounts,assignments:[{id:'1',agency:'ayman'}]}],
    ['',{counts:inboxCounts,assignments:Array.from({length:51},()=>({id:'1',agency:'srp'}))}]]){
    const f=fixture({[inboxRpc]:{data:page}});
    assert.equal((await f.inbox('srp',query)).status,503);
    assert.deepEqual(f.calls.map(c=>c.name),[inboxRpc]);
  }
});

test('Master can read original scoped setup and account ledger for the exact missing extension',async()=>{
  const results={[setupRpc]:missing(setupRpc),app_master_communication_setup:{data:baseSetup},
    [ledgerRpc]:missing(ledgerRpc),app_master_routing_overview:{data:ledger}};
  const {invoke,calls}=fixture(results);
  const setup=await invoke('communication/setup','?agency=srp');
  assert.equal(setup.status,200);assert.match(setup.headers.get('cache-control'),/private, no-store/);
  assert.deepEqual(await setup.json(),{mode:'basic',agencies:[baseSetup.agencies[0]],topics:[{id:'first',agencies:['srp']}],
    staff:[baseSetup.staff[1]]});
  assert.deepEqual(calls[0].args,{p_org:'fixture-org'});assert.deepEqual(calls[1].args,calls[0].args);
  for(const view of ['assignments','unassigned','history','processing']) {
    const response=await invoke('lead-routing','?scope=srp&view='+view+'&before=15');
    assert.equal(response.status,200);assert.deepEqual(await response.json(),{...ledger,mode:'account-ledger'});
    assert.deepEqual(calls.at(-1).args,{p_org:'fixture-org',p_agency:'srp',p_view:view,p_before:'15'});
    assert.deepEqual(calls.at(-1).args,calls.at(-2).args);
  }
  const all=await invoke('lead-routing','?scope=all');
  assert.equal(all.status,200);assert.equal(calls.at(-1).args.p_agency,null);
  results[ledgerRpc]={data:{...ledger,marketplace:true}};
  assert.deepEqual(await (await invoke('lead-routing')).json(),results[ledgerRpc].data);
  assert.equal(calls.at(-1).name,ledgerRpc);
  results[setupRpc]={data:{...baseSetup,staffTopics:[]}};
  assert.deepEqual(await (await invoke('communication/setup')).json(),results[setupRpc].data);
  assert.equal(calls.at(-1).name,setupRpc);
});

test('denied, nested failures, schema cache ambiguity and malformed account rows cannot trigger a broader successful read',async()=>{
  for(const [path,rpc] of [['communication/setup',setupRpc],['lead-routing',ledgerRpc]]){
    const denied=fixture({},{denied:true});assert.equal((await denied.invoke(path)).status,403);
    assert.equal(denied.calls.length,0);
    for(const [result,status] of [[missing('other_function'),503],[{error:{code:'PGRST202'}},503],
      [{error:{code:'42883'}},503],[{error:{code:'57014'}},503],[{error:{code:'42501'}},403]]){
      const f=fixture({[rpc]:result});
      assert.equal((await f.invoke(path)).status,status);assert.deepEqual(f.calls.map(c=>c.name),[rpc]);
    }
  }
  for(const data of [{...ledger,rows:[{lead:'1',agency:'ayman'}]},{...ledger,rows:[{lead:'bad',agency:'srp'}]},
    {...ledger,next:'bad'},{...ledger,counts:{}}]){
    const f=fixture({[ledgerRpc]:missing(ledgerRpc),app_master_routing_overview:{data}});
    assert.equal((await f.invoke('lead-routing','?scope=srp')).status,503);
  }
  for(const [path,query] of [['lead-routing','?scope=srp&scope=all'],['communication/setup','?agency=srp&agency=ayman']]){
    const f=fixture({});assert.equal((await f.invoke(path,query)).status,400);assert.equal(f.calls.length,0);
  }
  const invalidOrigin=fixture({});assert.equal((await invalidOrigin.invoke('communication/setup','',undefined,'https://other.invalid')).status,403);
  assert.equal(invalidOrigin.calls.length,0);
});

test('recorded inquiry report preserves Master scope, revision and coverage for summaries, drills and CSV',async()=>{
  const recorded='app_master_recorded_inquiry_report';
  const results={[reportRpc]:missing(reportRpc),[recorded]:missing(recorded)};
  const f=fixture(results),query='?agency=srp&channel=whatsapp',path='communication/report';
  const absent=await f.invoke(path,query);
  assert.equal(absent.status,503);
  assert.equal((await absent.json()).error,'REPORT_SCHEMA_UNAVAILABLE');
  const counts=Object.fromEntries(f.metricKeys.map(key=>[key,key==='inquiries'?1:0]));
  const asOf='2026-11-01T00:00:00Z',revision='b'.repeat(64);
  const summary={asOf,revision,coverage:'recorded',totals:counts,agencies:[{id:'srp',name:'Fixture',counts}],staff:[],
    dataGaps:{assignmentTime:0,completionTime:0,receiptTime:0,firstReplyTime:0}};
  results[recorded]={data:summary};
  const response=await f.invoke(path,query);
  assert.equal(response.status,200);assert.deepEqual(await response.json(),summary);
  assert.deepEqual(f.calls.at(-1),{name:recorded,args:f.calls.at(-2).args});
  assert.equal(f.calls.at(-1).args.p_agency,'srp');
  const snapshot=query+'&asOf='+asOf+'&revision='+revision;
  const csv=await f.invoke(path,snapshot+'&format=csv');
  assert.equal(csv.status,200);assert.match(await csv.text(),/Historical coverage/);
  const row={id:'7',agency:'srp',channel:'whatsapp',priorTakenAt:null,customerRequestedAt:null,
    transfer:null,ingressRetry:null,fallbackConsent:'unknown',fallbackConsentAt:null};
  const page={asOf,revision,coverage:'recorded',items:[row],matchedCount:1,next:null};
  results[recorded]={data:page};
  const drill=await f.invoke(path,snapshot+'&metric=inquiries&drillAgency=srp');
  assert.equal(drill.status,200);assert.equal((await drill.json()).items[0].id,'7');
  assert.equal(f.calls.at(-1).args.p_revision,revision);
  const recordedRetry={state:'recovered',attempts:2,totalAttempts:2,receivedAt:asOf,nextAt:null,failedAt:null,conflictAt:null};
  results[recorded]={data:{...page,items:[{...row,priorTakenAt:asOf,customerRequestedAt:asOf,ingressRetry:recordedRetry}]}};
  assert.equal((await f.invoke(path,snapshot+'&metric=inquiries')).status,200);
  for(const invalid of [[row,row],[{...row,agency:'ayman'}],[{...row,fallbackConsent:'recorded_change'}],
    [{...row,ingressRetry:{...recordedRetry,totalAttempts:1}}],[{...row,ingressRetry:{...recordedRetry,nextAt:'invalid'}}]]) {
    results[recorded]={data:{...page,items:invalid,matchedCount:invalid.length}};
    assert.equal((await f.invoke(path,snapshot+'&metric=inquiries')).status,503);
  }
  results[recorded]={error:{code:'40001'}};assert.equal((await f.invoke(path,snapshot+'&metric=inquiries')).status,409);
  results[recorded]={data:{...summary,coverage:undefined}};assert.equal((await f.invoke(path,query)).status,503);
  const denied=fixture(results,{denied:true});
  assert.equal((await denied.invoke(path,query)).status,403);assert.equal(denied.calls.length,0);
  for(const [error,status] of [[missing('nested_reader').error,503],[{code:'42501'},403],[{code:'57014'},503]]){
    const nested=fixture({[reportRpc]:{error},[recorded]:{data:summary}});
    assert.equal((await nested.invoke(path,query)).status,status);assert.equal(nested.calls.length,1);
  }
});

test('failure log and rule history require their own read models; saves have no alternate RPC',async()=>{
  for(const [path,query,rpc] of [['communication','?view=channel-failures','app_master_marketplace_channel_failures'],
    ['communication/setup','?view=history','app_master_routing_rule_history']]){
    const f=fixture({[rpc]:missing(rpc)});const res=await f.invoke(path,query);assert.equal(res.status,503);
    if (rpc==='app_master_marketplace_channel_failures') assert.equal((await res.json()).error,'CHANNEL_FAILURES_SCHEMA_UNAVAILABLE');
    assert.deepEqual(f.calls.map(c=>c.name),[rpc]);
  }
  const rpc='app_master_distribution_rule',f=fixture({[rpc]:missing(rpc)});
  assert.equal((await f.invoke('communication/setup','',{action:'agency_receiving',agency:'srp',expected:false,enabled:true})).status,503);
  assert.deepEqual(f.calls.map(c=>c.name),[rpc]);
});

test('legacy recovery stays retired and preview and read-only deployments still block rule and registry writes',async()=>{
  const retiredActions=[
    {action:'retry-inbound',issue:'event:'+'a'.repeat(64)},
    {action:'recheck-messenger-owner',eventKey:'page:'+'b'.repeat(64)},
    {action:'sla-policy',agency:'srp',kind:'unassigned',staffMinutes:null,managerMinutes:30,expected:0},
    {action:'transfer',id:'1',approve:true},
  ];
  const assertRetired=async f=>{
    for(const body of retiredActions){
      const response=await f.invoke('communication','',body);
      assert.equal(response.status,410);
      assert.deepEqual(await response.json(),{error:'META_CHANNEL_DISCONNECTED'});
    }
    assert.equal(f.calls.length,0);
  };
  const actions=[
    ['communication/setup',{action:'staff_topics',agency:'srp',staff:'2',revision:'a'.repeat(64),mode:'all',topics:[]},'app_master_edit_staff_topics',{}],
    ['communication/setup',{action:'agency_receiving',agency:'srp',expected:false,enabled:true},'app_master_distribution_rule',true],
    ['marketplace-agencies',{id:'fixture',name:'Fixture',kind:'recruiting',registration:'',publish:false},'app_register_marketplace_agency','fixture'],
  ];
  const results=Object.fromEntries(actions.map(([, ,rpc,data])=>[rpc,{data}]));
  for(const env of [{VERCEL_ENV:'preview'},{APP_ENV:'localqa'},{APP_ENV:'isolated'},{UPGRADE_PREVIEW:'true'},
    {PROBASHLINK_COMMUNICATION_DEMO:'true'},{PROBASHLINK_DASHBOARD_READ_MODE:'central-read-only'}]){
    const f=fixture({...results,app_master_marketplace_channel_failures:{data:[]},app_master_handover_queue:{data:{items:[]}}},
      {env:{...env,PROBASHLINK_CENTRAL_WRITES_ENABLED:'true'}});
    await assertRetired(f);
    for(const [path,body] of actions) {
      const res=await f.invoke(path,'',body);
      if(path==='communication') {
        assert.equal(res.status,410);
        assert.equal((await res.json()).error,'META_CHANNEL_DISCONNECTED');
      } else assert.equal(res.status,403);
    }
    assert.equal(f.calls.length,0);
    for(const view of ['channel-failures','handover']){
      const res=await f.invoke('communication','?view='+view);
      assert.equal(res.status,200);assert.equal((await res.json()).canRetry,false);
    }
  }
  const production=fixture(results,{env:{VERCEL_ENV:'production',PROBASHLINK_CENTRAL_WRITES_ENABLED:'true'}});
  await assertRetired(production);
  for(const [path,body,rpc] of actions){
    const before=production.calls.length;
    const res=await production.invoke(path,'',body);
    if(path==='communication') {
      assert.equal(res.status,410);assert.equal((await res.json()).error,'META_CHANNEL_DISCONNECTED');
      assert.equal(production.calls.length,before);
    } else {
      assert.equal(res.status,200);assert.equal(production.calls.at(-1).name,rpc);
    }
  }
});
