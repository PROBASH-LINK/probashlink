import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {previewRuntime} from '../../src/lib/security/preview-write-policy.ts';
import * as mode from '../../src/lib/lead-routing/communication-mode.ts';
import * as operations from '../../src/lib/lead-routing/operations-policy.ts';
import {missingMasterRpc} from '../../src/lib/lead-routing/missing-master-rpc.ts';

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
class AccessError extends Error {constructor(status,code){super(code);this.status=status;}}
function fixture(results,overrides={}) {
  const calls=[];
  const env={PROBASHLINK_COMMUNICATION_MODE:'central',PROBASHLINK_MASTER_ROUTING_READ:'enabled',
    PROBASHLINK_ROUTING_REVIEW:'enabled',PROBASHLINK_COMMUNICATION_WRITES_ENABLED:'true',...overrides.env};
  const actor={organizationId:'fixture-org',supabase:{rpc:async(name,args)=>{
    calls.push({name,args:structuredClone(args)});
    return results[name]??{error:{code:'UNEXPECTED_RPC'}};
  }}};
  const policy=load('lib/lead-routing/agency-intake-policy.ts',{
    '@/lib/security/preview-write-policy':{previewRuntime},'./communication-mode':mode,
  },env);
  const trusted=request=>request.headers.get('origin')===origin;
  const imports={
    '@/lib/lead-routing/agency-intake-policy':policy,
    '@/lib/lead-routing/communication-mode':{centralCommunicationEnabled:()=>mode.centralCommunicationEnabled(env),
      communicationWritesEnabled:()=>mode.communicationWritesEnabled(env)},
    '@/lib/lead-routing/missing-master-rpc':{missingMasterRpc},
    '@/lib/lead-routing/operations-policy':operations,
    '@/lib/lead-routing/agency-report-csv':{agencyMetricNames:{}},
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
  return {calls,invoke};
}
const baseSetup={agencies:[{id:'srp',name:'One'},{id:'ayman',name:'Two'}],
  topics:[{id:'first',agencies:['srp','ayman']},{id:'second',agencies:['ayman']}],
  staff:[{id:'1',agency:'ayman'},{id:'2',agency:'srp'}]};
const ledger={counts:{total:1,assigned:1,unassigned:0},next:null,rows:[{lead:'1',agency:'srp'}]};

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

test('detailed report, failure log and rule history require their own read models; saves have no alternate RPC',async()=>{
  for(const [path,query,rpc] of [['communication/report','?agency=srp&channel=website','app_master_inquiry_report'],
    ['communication','?view=channel-failures','app_master_marketplace_channel_failures'],
    ['communication/setup','?view=history','app_master_routing_rule_history']]){
    const f=fixture({[rpc]:missing(rpc)});const res=await f.invoke(path,query);assert.equal(res.status,503);
    if (rpc==='app_master_marketplace_channel_failures') assert.equal((await res.json()).error,'CHANNEL_FAILURES_SCHEMA_UNAVAILABLE');
    assert.deepEqual(f.calls.map(c=>c.name),[rpc]);
  }
  const rpc='app_master_distribution_rule',f=fixture({[rpc]:missing(rpc)});
  assert.equal((await f.invoke('communication/setup','',{action:'agency_receiving',agency:'srp',expected:false,enabled:true})).status,503);
  assert.deepEqual(f.calls.map(c=>c.name),[rpc]);
});

test('preview and read-only deployments block recovery, rule and registry writes, even with production flags',async()=>{
  const actions=[
    ['communication',{action:'retry-inbound',issue:'event:'+'a'.repeat(64)},'app_master_marketplace_retry_event',true],
    ['communication',{action:'recheck-messenger-owner',eventKey:'page:'+'b'.repeat(64)},'app_master_marketplace_reconcile_page','pending_owner_review'],
    ['communication',{action:'sla-policy',agency:'srp',kind:'unassigned',staffMinutes:null,managerMinutes:30,expected:0},'app_master_marketplace_sla',{}],
    ['communication',{action:'transfer',id:'1',approve:true},'app_master_review_marketplace_transfer',{}],
    ['communication/setup',{action:'staff_topics',agency:'srp',staff:'2',revision:'a'.repeat(64),mode:'all',topics:[]},'app_master_edit_staff_topics',{}],
    ['communication/setup',{action:'agency_receiving',agency:'srp',expected:false,enabled:true},'app_master_distribution_rule',true],
    ['marketplace-agencies',{id:'fixture',name:'Fixture',kind:'recruiting',registration:'',publish:false},'app_register_marketplace_agency','fixture'],
  ];
  const results=Object.fromEntries(actions.map(([, ,rpc,data])=>[rpc,{data}]));
  for(const env of [{VERCEL_ENV:'preview'},{APP_ENV:'localqa'},{APP_ENV:'isolated'},{UPGRADE_PREVIEW:'true'},
    {PROBASHLINK_COMMUNICATION_DEMO:'true'},{PROBASHLINK_DASHBOARD_READ_MODE:'central-read-only'}]){
    const f=fixture({...results,app_master_marketplace_channel_failures:{data:[]},app_master_handover_queue:{data:{items:[]}}},
      {env:{...env,PROBASHLINK_CENTRAL_WRITES_ENABLED:'true'}});
    for(const [path,body] of actions)assert.equal((await f.invoke(path,'',body)).status,403);
    assert.equal(f.calls.length,0);
    for(const view of ['channel-failures','handover']){
      const res=await f.invoke('communication','?view='+view);
      assert.equal(res.status,200);assert.equal((await res.json()).canRetry,false);
    }
  }
  const production=fixture(results,{env:{VERCEL_ENV:'production',PROBASHLINK_CENTRAL_WRITES_ENABLED:'true'}});
  for(const [path,body,rpc] of actions){
    assert.equal((await production.invoke(path,'',body)).status,200);assert.equal(production.calls.at(-1).name,rpc);
  }
});
