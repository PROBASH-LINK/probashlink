import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {createClient} from '@supabase/supabase-js';
import {companies,companyServices} from '../../src/lib/companies/catalog.ts';
import {ownerPilotOrigin} from '../../src/lib/security/owner-pilot.ts';
import {previewRuntime} from '../../src/lib/security/preview-write-policy.ts';

const principal={user:{id:'synthetic-owner'},organizationId:'synthetic-organization',masterStaffId:'7',membership:{portal:'management'}};
const request=new Request('https://fixture.invalid/api/admin/overview');
class AccessError extends Error {constructor(status,code){super(code);this.code=code;this.status=status;}}
function load(filename,deps,globals={}) {
  const path=new URL('../../src/'+filename,import.meta.url);
  const js=ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,
  }}).outputText;
  const mod={exports:{}};
  vm.runInNewContext(js,{exports:mod.exports,module:mod,require:key=>{assert.ok(Object.hasOwn(deps,key),key);return deps[key];},
    Headers,URLSearchParams,Response,AbortSignal,...globals});
  return mod.exports;
}
function fixture(options={}) {
  const calls=[],centralCalls=[];
  function client(company) {
    return createClient('https://'+company+'.example.invalid','sb_publishable_fixture',{accessToken:async()=>'fixture-user-jwt',global:{
      fetch:async (input,init)=>{
        const url=new URL(input);calls.push({company,url,method:init.method,token:new Headers(init.headers).get('authorization')});
        if(options.fail===company)return Response.json({error:'unavailable'},{status:503});
        if(options.deny===company)return Response.json({error:'denied'},{status:403});
        const data={company:options.wrongCompany??company,currency:'BDT',leads:3,conversations:4,passports:5,activePassports:2,
          staff:2,interviews:1,followupsToday:2,followupsOverdue:1,processing:{},leadsBySource:[],receiptsByStatus:options.receipts??[],
          leadsByStatus:options.stages??[{label:'New',count:3}]};
        return Response.json(data);
      },
    }});
  }
  const readConfig={
    '@/lib/security/owner-pilot':{ownerPilotOrigin},'@/lib/security/preview-write-policy':{previewRuntime},
    '@/lib/security/auth-config':{authConfiguration:async()=>({url:options.centralOrigin??ownerPilotOrigin,key:'synthetic-public-key',preview:options.preview??false})},
  };
  const globals={process:{env:options.env??{}},AbortSignal,fetch:async(input,init)=>{
    const url=new URL(input);
    const company=Object.keys(companyServices).find(id=>url.pathname==='/functions/v1/central-'+companyServices[id].functionPrefix+'-workspace');
    centralCalls.push({company,url,init});
    if(options.emptyCompany===company)return Response.json({company,currency:'BDT',leads:0,conversations:0,passports:0,
      activePassports:0,staff:0,interviews:0,followupsToday:0,followupsOverdue:0,processing:{},
      leadsByStatus:[],leadsBySource:[],receiptsByStatus:[]});
    if(options.centralStatus)return Response.json({error:'sensitive upstream detail'},{status:options.centralStatus});
    return Response.json({company:options.centralCompany??company,currency:'BDT',leads:11,conversations:4,passports:7,activePassports:1,
      staff:2,interviews:1,followupsToday:2,followupsOverdue:1,processing:{},leadsBySource:[],receiptsByStatus:[],
      leadsByStatus:options.centralStages??[{label:'New',count:1},{label:'Contacted',count:10}]});
  }};
  const business=load('lib/companies/business-data.ts',{'server-only':{},'./catalog':{companyServices},
    '@supabase/supabase-js':{},'./business-project':{},'@/lib/security/access':{AccessError,authenticationFailureStatus:()=>401},...readConfig,
  },globals);
  const gateway=load('lib/companies/report-gateway.ts',{'server-only':{},'@/lib/security/access':{AccessError},'./catalog':{companyServices},
    './access':{requireCompanyAccess:async(company)=>({company,companyRole:options.role??'owner',user:options.actorUser??principal.user,
      supabase:{auth:{getSession:async()=>({data:{session:{user:options.sessionUser??principal.user,access_token:'fixture-user-jwt'}}}),
        getUser:async token=>{assert.equal(token,'fixture-user-jwt');return {data:{user:options.verifiedUser??principal.user}};}}},
      profile:{identityScope:'management',organizationId:options.actorOrg??principal.organizationId}})},
    './business-data':{...business,companyBusinessData:async actor=>({client:client(actor.company)})},
  },globals);
  const central=load('lib/master-dashboard/company-report.ts',{'server-only':{},'@/lib/companies/catalog':{companyServices},
    '@/lib/companies/report-gateway':gateway,'@/lib/security/access':{AccessError,authenticationFailureStatus:()=>401},...readConfig,
  },globals);
  const overview=load('lib/master-dashboard/load.ts',{'server-only':{},'@/lib/companies/catalog':{companies},
    './operational-summary':load('lib/master-dashboard/operational-summary.ts'),
    './company-report':central,'@/lib/security/access':{AccessError},
    '@/lib/dashboard/overview':{dhakaDay:()=>'2026-11-18'},'@/lib/companies/report-gateway':gateway,
    '@/lib/security/preview-reader':{createMasterOverviewCountReader:async()=>async()=>new Response(null,{headers:{'Content-Range':'0-0/5'}})},
  },{process:{env:options.env??{}}});
  const accessFailure=error=>Response.json({error:error.message},{status:error.status??503});
  const master=load('app/api/admin/overview/route.ts',{
    '@/lib/security/master-owner':{requireMasterOwner:async()=>{
      if(options.masterDenied)throw new AccessError(403,'MASTER_ACCESS_DENIED');
      return {...principal,supabase:{auth:{getSession:async()=>({data:{session:{user:principal.user}}})}}};
    }},
    '@/lib/security/grand-master':{requireGrandMasterOwner:async()=>{throw new AccessError(403,'GRAND_MASTER_ACCESS_DENIED');}},
    '@/lib/security/access':{AccessError,accessFailure},'@/lib/companies/server-config':{requireCompanyWorkspaces:()=>{}},
    '@/lib/master-dashboard/load':overview,'@/lib/master-dashboard/export':{},
  },{URL});
  const management=load('app/api/companies/report/route.ts',{
    '@/lib/security/access':{AccessError,requirePermission:async()=>({...principal,
      supabase:{auth:{getSession:async()=>({data:{session:{user:principal.user}}})}}}),
      accessFailure},
    '@/lib/companies/server-config':{requireCompanyWorkspaces:()=>{}},
    '@/lib/companies/report-gateway':gateway,'@/lib/companies/catalog':{companies},
    '@/lib/dashboard/load-overview':{loadOverview:async()=>({leads:5,passports:5})},
  });
  return {calls,centralCalls,gateway,overview,management,master};
}
test('Founder portfolio JSON and CSV require founder access before any report readers',async()=>{
 const {master,calls,centralCalls}=fixture();
 for(const format of ['', '&format=csv']){
   const res=await master.GET(new Request(request.url+'?workspace=grand-master'+format));
   assert.equal(res.status,403);
   assert.deepEqual(await res.json(),{error:'GRAND_MASTER_ACCESS_DENIED'});
 }
 assert.equal(calls.length+centralCalls.length,0);
});
test('portfolio scheduling limits simultaneous organization reads and preserves directory order',async()=>{
 const ids=Array.from({length:100},(_,index)=>'fixture-'+index);
 let active=0,peak=0;
 const {loadMasterSnapshot}=load('lib/master-dashboard/load.ts',{
   'server-only':{},'@/lib/security/access':{AccessError},'@/lib/security/preview-reader':{},'@/lib/dashboard/overview':{},
   '@/lib/companies/catalog':{companies:Object.fromEntries(ids.map(id=>[id,{id}]))},
   './company-report':{masterOverviewSource:()=>undefined},
   '@/lib/companies/report-gateway':{readPortalCompanyReport:async(_request,id,actor)=>{
     assert.equal(actor,principal);
     peak=Math.max(peak,++active);
     await new Promise(resolve=>setTimeout(resolve,id.endsWith('0')?4:1));
     active--;
     return {leads:0,leadsByStatus:[],passports:0,staff:0,conversations:0,followupsToday:0,followupsOverdue:0,receiptsByStatus:[]};
   }},
 },{process:{env:{}}});
 const result=await loadMasterSnapshot(request,{request,actor:principal});
 assert.deepEqual(Array.from(result.companies,row=>row.id),ids);
 assert.ok(result.companies.every(row=>row.status==='available'));
 assert.equal(peak,4);
});
test('Master portfolio reads four authorized destination Edge origins and withholds only an unavailable company',async()=>{
  const {calls,overview}=fixture({fail:'thawabet'});
  const data=await overview.loadMasterSnapshot(request,{request,actor:principal});
  assert.equal(data.companies.length,5);
  for (const company of Object.keys(companies)) {
    const row=data.companies.find(row=>row.id===company);
    assert.equal(row.status,company==='thawabet'?'unavailable':'available');
    if(company==='thawabet'){assert.equal(row.metrics,null);}
    else assert.equal(row.metrics.passports,5);
  }
  assert.equal(calls.length,4);
  for (const {company,url,method,token} of calls){
    assert.equal(url.hostname,company+'.example.invalid');
    assert.equal(url.pathname,'/functions/v1/'+companyServices[company].functionPrefix+'-workspace');
    assert.equal(url.search,'?report=1');assert.equal(method,'GET');assert.equal(token,'Bearer fixture-user-jwt');
  }
});
test('report read denies mismatched subject/organization before contacting a destination',async()=>{
  for(const options of [{actorUser:{id:'other'}},{actorOrg:'other'},{role:'operations'}]){
    const {gateway,calls}=fixture(options);
    await assert.rejects(gateway.readPortalCompanyReport(request,'srp',principal),error=>error.status===403);
    assert.equal(calls.length,0);
  }
});

test('combined management report publishes complete destination counts only',async()=>{
  const ready=fixture();
  const response=await ready.management.GET(request);
  assert.equal(response.status,200);
  const report=await response.json();
  assert.equal(report.companies.length,5);
  assert.equal(report.totalLeads,17);
  assert.equal(report.totalPassports,25);
  for(const [options,status] of [[{fail:'mahmuda'},503],[{deny:'srp'},403]]){
    const failed=await fixture(options).management.GET(request);
    assert.equal(failed.status,status);
    assert.equal(Object.hasOwn(await failed.json(),'totalLeads'),false);
  }
});
test('combined Central report uses each verified agency and the original AL ISLAH overview',async()=>{
  const env={PROBASHLINK_DASHBOARD_READ_MODE:'central-read-only'};
  const route=new Request('https://fixture.invalid/api/companies/report?company=outside&module=finance');
  const {management,calls,centralCalls}=fixture({env});
  const result=await management.GET(route);
  assert.equal(result.status,200);
  const report=await result.json();
  assert.deepEqual(report.companies.map(row=>row.id).sort(),Object.keys(companies).sort());
  assert.equal(report.totalLeads,49);
  assert.equal(report.totalPassports,33);
  assert.equal(calls.length,0);
  assert.equal(centralCalls.length,4);
  for(const {company,url,init} of centralCalls){
    assert.equal(url.href,ownerPilotOrigin+'/functions/v1/central-'+companyServices[company].functionPrefix+'-workspace?report=1');
    assert.equal(init.method,'GET');
    assert.equal(init.headers.Authorization,'Bearer fixture-user-jwt');
  }
  for(const [options,status] of [
    [{actorUser:{id:'unrelated'}},403],[{actorOrg:'unrelated'},403],[{role:'operations'},403],
    [{verifiedUser:{id:'unrelated'}},401],[{centralCompany:'srp'},503],[{centralStatus:403},403],
    [{env:{...env,PROBASHLINK_DATABASE_MODE:'central'}},503],
  ]){
    const denied=fixture({env,...options});
    const response=await denied.management.GET(route);
    assert.equal(response.status,status);
    assert.equal(Object.hasOwn(await response.json(),'totalLeads'),false);
    assert.equal(denied.calls.length,0);
  }
});
test('report checks destination membership denial, company identity, and complete lead grouping',async()=>{
  for(const [options,status] of [[{deny:'srp'},403],[{wrongCompany:'ayman'},503],[{stages:[]},503],
    [{stages:[{label:'New',count:2},{label:'New',count:1}]},503]]) {
    const {gateway,calls}=fixture(options);
    await assert.rejects(gateway.readPortalCompanyReport(request,'srp',principal),error=>error.status===status);
    assert.deepEqual(calls.map(call=>call.company),['srp']);
  }
});

test('pre-cutover Master reads use only the four pinned report operations and expose aggregate provenance',async()=>{
  const env=Object.fromEntries(Object.keys(companyServices).map(id=>[id.toUpperCase()+'_MASTER_OVERVIEW_SOURCE','central-company-gateway']));
  const {calls,centralCalls,overview,management}=fixture({env});
  const snapshot=await overview.loadMasterSnapshot(request,{request,actor:principal});
  assert.equal(calls.length,0);
  assert.equal(centralCalls.length,4);
  for(const {company,url,init} of centralCalls) {
    assert.equal(url.href,ownerPilotOrigin+'/functions/v1/central-'+companyServices[company].functionPrefix+'-workspace?report=1');
    assert.equal(init.method,'GET');assert.equal(init.redirect,'error');assert.equal(init.cache,'no-store');assert.equal(init.credentials,'omit');
    assert.deepEqual({...init.headers},{apikey:'synthetic-public-key',Authorization:'Bearer fixture-user-jwt'});
    const row=snapshot.companies.find(r=>r.id===company);
    assert.equal(row.status,'available');assert.equal(row.source,'central-company-gateway');
    assert.deepEqual({...row.metrics},{leads:11,newLeads:1,passports:7,staff:2,conversations:4,followupsToday:2,followupsOverdue:1});
    assert.equal(row.reason,undefined);
  }
  assert.equal(snapshot.companies.find(r=>r.id==='alislah').metrics.leads,5);
  assert.equal((await management.GET(request)).status,200);
  assert.equal(calls.length,4);assert.equal(centralCalls.length,4);
});

test('unavailable or inconsistent pre-cutover returns never expose raw errors or retry a different source',async()=>{
  const env={SRP_MASTER_OVERVIEW_SOURCE:'central-company-gateway'};
  for(const [options,reason,requests] of [
    [{centralStatus:503},'unavailable',1],[{centralStatus:403},'access',1],[{centralStatus:401},'session',1],
    [{centralCompany:'ayman'},'unavailable',1],[{centralStages:[]},'unavailable',1],[{role:'operations'},'access',0],
    [{actorUser:{id:'other'}},'access',0],[{actorOrg:'other'},'access',0],[{sessionUser:{id:'other'}},'session',0],
    [{verifiedUser:{id:'other'}},'session',0],
    [{centralOrigin:'https://incorrect.invalid'},'configuration',0],[{preview:true},'configuration',0],
  ]) {
    const {overview,calls,centralCalls}=fixture({...options,env});
    const snap=await overview.loadMasterSnapshot(request,{request,actor:principal});
    const row=snap.companies.find(r=>r.id==='srp');
    assert.equal(row.status,'unavailable');assert.equal(row.metrics,null);assert.equal(row.reason,reason);
    assert.equal(row.source,'central-company-gateway');assert.equal(centralCalls.length,requests);
    assert.equal(calls.some(v=>v.company==='srp'),false);
    assert.doesNotMatch(JSON.stringify(row),/upstream detail|fixture-user|synthetic-public/);
  }
});

test('Master uses their authorized scoped company report while a non-Master cannot enter the overview',async()=>{
  const env={SRP_MASTER_OVERVIEW_SOURCE:'central-company-gateway'};
  for(const role of ['admin','hr','staff']) {
    const {master,centralCalls}=fixture({role,env});
    const response=await master.GET(request);
    assert.equal(response.status,200);
    const row=(await response.json()).companies.find(r=>r.id==='srp');
    assert.equal(row.status,'available');assert.equal(row.metrics.newLeads,1);assert.equal(centralCalls.length,1);
  }
  const denied=fixture({env,masterDenied:true});
  assert.equal((await denied.master.GET(request)).status,403);
  assert.equal(denied.calls.length,0);assert.equal(denied.centralCalls.length,0);
});

test('invalid or conflicting source stops before either gateway and a client query cannot select it',async()=>{
  const central={SRP_MASTER_OVERVIEW_SOURCE:'central-company-gateway'};
  for(const env of [{SRP_MASTER_OVERVIEW_SOURCE:''},{SRP_MASTER_OVERVIEW_SOURCE:'auto'}, {...central,SRP_WORKSPACE_DATA_MODE:'destination'},
    {...central,SRP_DATA_WRITES_ENABLED:'true'}]){
    const {overview,calls,centralCalls}=fixture({env});
    const {companies:rows}=await overview.loadMasterSnapshot(request,{request,actor:principal});
    const srp=rows.find(r=>r.id==='srp');
    assert.equal(srp.status,'unavailable');assert.equal(srp.reason,'configuration');assert.equal(srp.metrics,null);
    assert.equal(calls.some(v=>v.company==='srp'),false);assert.equal(centralCalls.length,0);
    assert.equal(rows.filter(r=>r.status==='available').length,4);
  }
  const {overview,calls,centralCalls}=fixture();
  const query=new Request(request.url+'?source=central-company-gateway&company=srp');
  await assert.rejects(overview.loadMasterSnapshot(query,{request,actor:principal}),e=>e.status===403);
  await overview.loadMasterSnapshot(query,{request:query,actor:principal});
  assert.equal(centralCalls.length,0);assert.equal(calls.length,4);
  const isolated=fixture({env:{...central,APP_ENV:'isolated'}});
  const local=await isolated.overview.loadMasterSnapshot(request,{request,actor:principal});
  assert.equal(local.companies.find(r=>r.id==='srp').reason,'configuration');
  assert.equal(isolated.centralCalls.length,0);
});

test('Central operating mode routes all four Master reports through the normal scoped adapter despite legacy selectors',async()=>{
  const env={PROBASHLINK_DATABASE_MODE:'central',SRP_MASTER_OVERVIEW_SOURCE:'destination',
    SRP_WORKSPACE_DATA_MODE:'destination',THAWABET_MASTER_OVERVIEW_SOURCE:'central-company-gateway'};
  const current=fixture({env});
  const snapshot=await current.overview.loadMasterSnapshot(request,{request,actor:principal});
  assert.ok(snapshot.companies.every(row=>row.status==='available'));
  assert.equal(current.centralCalls.length,0);
  assert.deepEqual(current.calls.map(call=>call.company).sort(),Object.keys(companyServices).sort());
  assert.ok(snapshot.companies.filter(row=>row.id!=='alislah').every(row=>row.source==='central-company-gateway'));
  const denied=fixture({env,actorOrg:'unrelated'});
  const refused=await denied.overview.loadMasterSnapshot(request,{request,actor:principal});
  assert.equal(refused.companies.filter(row=>row.id!=='alislah'&&row.reason==='access').length,4);
  assert.equal(denied.calls.length,0);assert.equal(denied.centralCalls.length,0);
});

test('Master uses active Central aliases in staged mode and distinguishes an empty report from missing data',async()=>{
  const env={PROBASHLINK_DASHBOARD_READ_MODE:'central-read-only'};
  const ready=fixture({env,emptyCompany:'srp'});
  const response=await ready.master.GET(request);
  assert.equal(response.status,200);
  const snapshot=await response.json();
  assert.equal(snapshot.companies.filter(r=>r.status==='available').length,5);
  assert.equal(snapshot.companies.find(r=>r.id==='srp').metrics.passports,0);
  assert.equal(snapshot.companies.find(r=>r.id==='srp').moneyReceipts,0);
  assert.equal(ready.calls.length,0);
  assert.deepEqual(ready.centralCalls.map(c=>c.company).sort(),Object.keys(companyServices).sort());

  const broken=fixture({env:{...env,SRP_WORKSPACE_DATA_MODE:'destination'}});
  const data=await (await broken.master.GET(request)).json();
  const srp=data.companies.find(r=>r.id==='srp');
  assert.equal(srp.status,'unavailable');
  assert.equal(srp.reason,'configuration');
  assert.equal(srp.metrics,null);
  assert.equal(broken.calls.length,0);
  assert.equal(broken.centralCalls.some(c=>c.company==='srp'),false);
});

test('agency report presentation preserves loading, scoped emptiness and failure reasons',()=>{
  const section=load('lib/master-dashboard/section-model.ts',{
    './companies':{companies}, './model':{combinedMetrics:()=>null},
    './control-center':{controlLinks:()=>[],scopeRows:(snapshot,scope)=>snapshot.companies.filter(r=>scope==='all'||r.id===scope)},
  });
  const metrics=Object.fromEntries(['leads','newLeads','passports','staff','conversations','followupsToday','followupsOverdue'].map(k=>[k,0]));
  assert.equal(section.sectionCompanyStatus({metrics,moneyReceipts:0},false)[1],'No records');
  assert.equal(section.sectionCompanyStatus({metrics},false)[1],'Available');
  assert.equal(section.sectionCompanyStatus({metrics,moneyReceipts:2},false)[1],'Available');
  assert.equal(section.sectionCompanyStatus({metrics:{...metrics,passports:2}},false)[1],'Available');
  for(const [reason,expected] of [['access','Report access denied'],['session','Report session needs verification'],
      ['configuration','Report source is not configured'],['unavailable','Report source not responding']]) {
    const snap={companies:[{id:'srp',status:'unavailable',reason,metrics:null}]};
    const [row]=section.sectionCompanies(snap,'srp');
    assert.equal(row.id,'srp');
    assert.equal(section.sectionCompanyStatus(row,false)[1],expected);
    assert.equal(section.sectionCompanyStatus(row,true)[1],'Loading…');
  }
});

test('a scoped report distinguishes authorized zero receipts from results hidden by role',async()=>{
  for(const [role,receipts,expected] of [
    ['owner',[],0],['admin',[{label:'Approved',count:2,amount:'50.25'}],2],
    ['hr',[],undefined],['staff',[],undefined],
    ['staff',[{label:'Approved',count:2,amount:'50.25'}],undefined],
  ]) {
    const {overview}=fixture({role,receipts});
    const snapshot=await overview.loadMasterSnapshot(request,{request,actor:principal});
    assert.equal(snapshot.companies.find(r=>r.id==='srp').moneyReceipts,expected);
  }
});
