import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {createClient} from '@supabase/supabase-js';
import {companies,companyServices,isIsolatedCompanyId} from '../../src/lib/companies/catalog.ts';

const principal={user:{id:'synthetic-owner'},organizationId:'synthetic-organization'};
const request=new Request('https://fixture.invalid/api/admin/overview');
class AccessError extends Error {constructor(status,code){super(code);this.status=status;}}
function load(filename,deps) {
  const path=new URL('../../src/'+filename,import.meta.url);
  const js=ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,
  }}).outputText;
  const mod={exports:{}};
  vm.runInNewContext(js,{exports:mod.exports,module:mod,require:key=>{assert.ok(Object.hasOwn(deps,key),key);return deps[key];},
    Headers,URLSearchParams,Response});
  return mod.exports;
}
function fixture(options={}) {
  const calls=[];
  function client(company) {
    return createClient('https://'+company+'.example.invalid','sb_publishable_fixture',{accessToken:async()=>'fixture-user-jwt',global:{
      fetch:async (input,init)=>{
        const url=new URL(input);calls.push({company,url,method:init.method,token:new Headers(init.headers).get('authorization')});
        if(options.fail===company)return Response.json({error:'unavailable'},{status:503});
        if(options.deny===company)return Response.json({error:'denied'},{status:403});
        const data={company:options.wrongCompany??company,currency:'BDT',leads:3,conversations:4,passports:5,activePassports:2,
          staff:2,interviews:1,followupsToday:2,followupsOverdue:1,processing:{},leadsBySource:[],receiptsByStatus:[],
          leadsByStatus:options.stages??[{label:'New',count:3}]};
        return Response.json(data);
      },
    }});
  }
  const gateway=load('lib/companies/report-gateway.ts',{'server-only':{},'@/lib/security/access':{AccessError},'./catalog':{companyServices},
    './access':{requireCompanyAccess:async(company)=>({company,companyRole:options.role??'owner',user:options.actorUser??principal.user,
      profile:{identityScope:'management',organizationId:options.actorOrg??principal.organizationId}})},
    './business-data':{companyBusinessData:async actor=>({client:client(actor.company)})},
  });
  const overview=load('lib/master-dashboard/load.ts',{'server-only':{},'@/lib/companies/catalog':{companies,isIsolatedCompanyId},
    '@/lib/dashboard/overview':{dhakaDay:()=>'2026-11-18'},'@/lib/companies/report-gateway':gateway,
    '@/lib/security/preview-reader':{createOwnerReader:async()=>async()=>new Response(null,{headers:{'Content-Range':'0-0/5'}})},
  });
  const management=load('app/api/companies/report/route.ts',{
    '@/lib/security/access':{AccessError,requirePermission:async()=>({...principal,
      supabase:{auth:{getSession:async()=>({data:{session:{user:principal.user}}})}}}),
      accessFailure:error=>Response.json({error:error.message},{status:error.status??503})},
    '@/lib/companies/server-config':{requireCompanyWorkspaces:()=>{}},
    '@/lib/companies/report-gateway':gateway,'@/lib/companies/catalog':{companies},
    '@/lib/dashboard/load-overview':{loadOverview:async()=>({leads:5,passports:5})},
  });
  return {calls,gateway,overview,management};
}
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
test('report checks destination membership denial, company identity, and complete lead grouping',async()=>{
  for(const [options,status] of [[{deny:'srp'},403],[{wrongCompany:'ayman'},503],[{stages:[]},503],
    [{stages:[{label:'New',count:2},{label:'New',count:1}]},503]]) {
    const {gateway,calls}=fixture(options);
    await assert.rejects(gateway.readPortalCompanyReport(request,'srp',principal),error=>error.status===status);
    assert.deepEqual(calls.map(call=>call.company),['srp']);
  }
});
