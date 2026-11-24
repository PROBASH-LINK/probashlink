import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import {createClient} from '@supabase/supabase-js';
import * as catalog from '../../src/lib/companies/catalog.ts';
import * as countries from '../../src/lib/finance/country-scope.ts';
import {publicAuthConfiguration} from '../../src/lib/security/public-auth-config.ts';
import * as overview from '../../src/lib/dashboard/overview.ts';
import {exactFinanceResponse} from '../../src/lib/company-finance/exact-response.ts';

const origin='https://qxuxaymcsrjpzjserwzd.supabase.co';
const key='sb_publishable_fixture123456789012345';
const user={id:'00000000-0000-4000-8000-000000000019'};
const organizationId='00000000-0000-4000-8000-000000000011';
const companies=Object.keys(catalog.companies);
const compiled=new Map();
function load(path,modules,globals={}) {
  if(!compiled.has(path)){
    const source=readFileSync(new URL('../../src/'+path,import.meta.url),'utf8');
    compiled.set(path,ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText);
  }
  const mod={exports:{}};
  vm.runInNewContext(compiled.get(path),{module:mod,exports:mod.exports,URL,URLSearchParams,Request,Response,Headers,AbortSignal,Error,Intl,JSON,
    require:name=>{assert.ok(Object.hasOwn(modules,name),name);return modules[name];},...globals});
  return mod.exports;
}
class AccessError extends Error {
  constructor(status,message){super(message);this.status=status;}
}
const security={AccessError,authenticationFailureStatus:()=>401,accessFailure:e=>Response.json({error:e.message},{status:e.status??503})};
const routing=load('lib/companies/business-project.ts',{'../security/public-auth-config':{publicAuthConfiguration}});
const amounts=load('lib/company-finance/report-amounts.ts',{'@/lib/dashboard/overview':overview});
const attestation=load('lib/company-finance/package-attestation.ts',{
  'server-only':{},'node:crypto':{createHash},'@/lib/companies/catalog':catalog,
  '@/lib/finance/country-scope':countries,'@/lib/company-finance/report-amounts':amounts,
});
const closing=load('lib/company-finance/closing-summary.ts',{'@/lib/company-finance/report-amounts':amounts,'./report-amounts':amounts});
const auth={getSession:async()=>({data:{session:{user,access_token:'synthetic-owner-token'}}}),getUser:async()=>({data:{user}})};
function fixture(options={}) {
  const calls=[];
  const env={PROBASHLINK_DASHBOARD_READ_MODE:'central-read-only',NEXT_PUBLIC_SUPABASE_URL:origin,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:key,
    MASTER_FINANCE_PACKAGE_ATTESTATION:options.attestation};
  async function transport(input,init) {
    const url=new URL(input);
    assert.equal(url.origin,origin);
    assert.equal(init.method,'POST');
    assert.equal(new Headers(init.headers).get('authorization'),'Bearer synthetic-owner-token');
    const name=url.pathname.split('/').at(-1);
    const args=JSON.parse(init.body);
    const company=args.p_company,country=args.p_country;
    calls.push({name,company,country});
    if(name==='app_master_company_access')return Response.json({company,master:true,role:'owner',identityScope:'management',authUserId:user.id,organizationId,staffId:12});
    const index=companies.indexOf(company)*countries.REPORT_COUNTRIES.length+countries.REPORT_COUNTRIES.indexOf(country)+1;
    assert.ok(index>=1 && index<=95);
    if(name==='master_company_finance_receipts'){
      if(options.receiptError)return Response.json({code:options.receiptError,message:'fixture'},{status:options.receiptError==='42501'?403:404});
      const approvedCount=options.empty?0:1;
      return Response.json({company:options.otherReceiptAgency??company,country:options.otherReceiptCountry??country,
        approvedCount,unknownCurrencyCount:0,unknownAmountCount:0,unresolvedCountryCount:0,unresolvedStatusCount:0,
        buckets:approvedCount?[{currency:'BDT',count:1,amount:index+'.01'}]:[]});
    }
    assert.equal(name,'master_company_finance_read');
    assert.equal(args.p_view,'finance');
    const data={company:options.otherAgency??company,country:options.otherCountry??country,passports:[],
      commissions:[],transactions:[]};
    if(!options.unknown)data.currency='BDT';
    if(!options.empty)data.passports.push({id:index,amount:'__exactAmount__',paid:'__exactPaid__',due:'__exactDue__',name:'CONFIDENTIAL_FIXTURE'});
    const gross=9007199254740992n+BigInt(index);
    const raw=JSON.stringify(data).replace('"__exactAmount__"',gross+'.19').replace('"__exactPaid__"','0.17').replace('"__exactDue__"',gross+'.02');
    return new Response(raw,{headers:{'content-type':'application/json'}});
  }
  const wrapped=(input,init)=>transport(input,init).then(r=>exactFinanceResponse(input,init,r));
  const canonical=createClient(origin,key,{accessToken:async()=>'synthetic-owner-token',global:{fetch:wrapped}});
  const data=load('lib/companies/business-data.ts',{
    'server-only':{},'./catalog':catalog,'./business-project':routing,'@/lib/security/access':security,'@supabase/supabase-js':{createClient},
    '@/lib/security/auth-config':{authConfiguration:async()=>({url:origin,key,preview:false})},'@/lib/security/owner-pilot':{ownerPilotOrigin:origin},
    '@/lib/security/preview-write-policy':{previewRuntime:()=>false},
  },{process:{env},fetch:transport});
  const route=load('app/api/master/company-finance/route.ts',{
    '@/lib/finance/country-scope':countries,'@/lib/companies/catalog':catalog,'@/lib/companies/business-data':data,
    '@/lib/companies/business-project':routing,'@/lib/company-finance/exact-response':{exactFinanceResponse},
    '@/lib/security/master-owner':{requireMasterOwner:async()=>{if(options.denied)throw new AccessError(403,'MASTER_ACCESS_DENIED');return {user,organizationId,supabase:canonical};}},
    '@/lib/companies/access':{requireCompanyAccess:async company=>{
      if(options.noGrant)throw new AccessError(403,'COMPANY_ACCESS_DENIED');
      return {company,companyRole:'owner',user,profile:{identityScope:'management',organizationId,masterStaffId:'12'},supabase:{auth}};
    }},
    '@/lib/companies/master-workspace-rpc':{masterWorkspaceMode:()=>false},'@/lib/security/access':security,
    '@/lib/security/preview-write-policy':{previewRuntime:()=>false},'@/lib/security/http':{privateHeaders:{'Cache-Control':'private, no-store'}},
    '@/lib/company-finance/closing-summary':closing,'@/lib/company-finance/package-attestation':attestation,
  },{process:{env}});
  return {calls,async get(company,country,extra='',detail=false){
    const query=new URLSearchParams({company,view:'finance',country});
    if(!detail)query.set('summary','executive');
    return route.GET(new Request('https://test.invalid/api/master/company-finance?'+query+extra));
  }};
}

test('all 95 country selections bind the real Central adapter and exact authenticated Finance read and receipt RPCs',async t=>{
  const app=fixture();
  for(const [agencyIndex,company] of companies.entries()){
    for(const [countryIndex,country] of countries.REPORT_COUNTRIES.entries()){
      const start=app.calls.length;
      const response=await app.get(company,country);
      const body=await response.json();
      assert.equal(response.status,200,JSON.stringify(body));assert.equal(body.company,company);assert.equal(body.country,country);
      const n=agencyIndex*19+countryIndex+1;
      const base=(9007199254740992n+BigInt(n))*100n;
      assert.equal(body.passports,1);assert.equal(body.amountMinor,String(base+19n));assert.equal(body.paidMinor,'17');assert.equal(body.dueMinor,String(base+2n));
      assert.equal(body.currency,'BDT');assert.equal(body.currencyStatus,'verified');assert.equal(body.unknownPackageCount,0);
      const display=amounts.formatCurrencyMinor(BigInt(body.amountMinor),body.currency,'en');
      assert.match(display,/ BDT$/);
      assert.deepEqual(body.receipts.buckets,[{currency:'BDT',count:1,amountMinor:String(n*100+1)}]);assert.equal(body.receipts.approvedCount,1);
      assert.equal(body.coverage.packages,'available');assert.equal(body.coverage.receipts,'available');
      assert.ok(!JSON.stringify(body).includes('CONFIDENTIAL_FIXTURE'));
      const calls=app.calls.slice(start);
      assert.deepEqual(calls.map(c=>c.name),company==='alislah'?['master_company_finance_read','master_company_finance_receipts']:
        ['app_master_company_access','master_company_finance_read','master_company_finance_receipts']);
      assert.ok(calls.every(c=>c.company===company));assert.ok(calls.slice(-2).every(c=>c.country===country));
      t.diagnostic('finance-cell '+JSON.stringify({company,country,http:response.status,source:'authenticated-central-rpc',passports:body.passports,
        amountMinor:body.amountMinor,paidMinor:body.paidMinor,dueMinor:body.dueMinor,currency:body.currency,currencyLabel:body.currency,display,
        receiptCount:body.receipts.approvedCount,receiptBuckets:body.receipts.buckets,coverage:body.coverage}));
    }
  }
});

test('scope errors, contradictory selectors and denied receipt reads fail closed',async()=>{
  for(const [options,query,status] of [
    [{denied:true},'',403],[{noGrant:true},'',403],[{},'&company=ayman',400],[{},'&country=Malaysia',400],[{},'&view=savings',400],
    [{otherAgency:'ayman'},'',503],[{otherCountry:'Malaysia'},'',503],[{otherReceiptAgency:'ayman'},'',503],[{otherReceiptCountry:'Malaysia'},'',503],
    [{receiptError:'42501'},'',403],
  ]){
    const check=fixture(options);const r=await check.get('srp','Italy',query);assert.equal(r.status,status);
    assert.ok(!JSON.stringify(await r.json()).includes('CONFIDENTIAL_FIXTURE'));
    if(status===400||options.noGrant||options.denied)assert.equal(check.calls.length,0);
    if(options.otherAgency||options.otherCountry)assert.ok(check.calls.every(c=>c.name!=='master_company_finance_receipts'));
  }
});

test('a missing receipt source permits verified package reporting and differs from verified zero',async()=>{
  const incomplete=fixture({receiptError:'PGRST202',unknown:true});
  const partial=await (await incomplete.get('alislah','Bahrain')).json();
  assert.equal(partial.passports,1);assert.equal(partial.currency,null);assert.equal(partial.amountMinor,null);
  assert.equal(partial.receipts,null);assert.deepEqual(partial.coverage,{packages:'partial',receipts:'unavailable'});
  const empty=await (await fixture({empty:true}).get('ayman','Bahrain')).json();
  assert.equal(empty.passports,0);assert.equal(empty.amountMinor,'0');assert.equal(empty.receipts.approvedCount,0);
  assert.equal(empty.coverage.receipts,'available');assert.deepEqual(empty.receipts.buckets,[]);
});

test('the receipt transport rejects unbound scope, extra parameters and changed country',async()=>{
  const url=origin+'/rest/v1/rpc/master_company_finance_receipts';
  const call=(args,country)=>routing.centralTenantRequest('srp',user.id,url,{method:'POST',body:JSON.stringify(args)},'app_my_srp_access',false,country);
  const args={p_company:'srp',p_country:'Italy'};
  assert.equal((await call(args,'Italy')).href,url);
  for(const [value,country] of [[args,undefined],[args,'Malaysia'],[{...args,p_company:'ayman'},'Italy'],[{...args,p_actor:user.id},'Italy']])
    await assert.rejects(call(value,country),/COMPANY_ACCESS_DENIED/);
});

test('the Finance wire adapter preserves safe legacy primitives and exact large decimals and IDs',async()=>{
  const body='{"passports":[{"id":127,"amount":10.10,"paid":0.10,"due":10.00},{"id":9007199254740993,"amount":9007199254740992.01,"paid":1.00000000000000001,"due":9007199254740991.01}]}';
  const rpc=origin+'/rest/v1/rpc/master_company_finance_read';
  const options=view=>({method:'POST',body:JSON.stringify({p_view:view})});
  for(const path of [rpc,origin+'/rest/v1/rpc/company_master_finance_read']){
    const exact=await (await exactFinanceResponse(path,options('finance'),new Response(body))).json();
    assert.deepEqual(exact.passports[0],{id:127,amount:10.1,paid:0.1,due:10});
    assert.deepEqual(exact.passports[1],{id:'9007199254740993',amount:'9007199254740992.01',paid:'1.00000000000000001',due:'9007199254740991.01'});
  }
  for(const view of ['ksa','savings']){
    const response=new Response(body);
    assert.equal(await exactFinanceResponse(rpc,options(view),response),response);
  }
  const malformed=new Response('{"passports":[{"id":1.000000000000000001}]}');
  await assert.rejects(exactFinanceResponse(rpc,options('finance'),malformed),/FINANCE_ID_UNVERIFIED/);
});

test('an exact owner declaration labels the same Central package ledger in detail and summary and leaves receipts independent',async()=>{
  const country='Bahrain';
  for(const company of companies){
    const index=companies.indexOf(company)*countries.REPORT_COUNTRIES.length+countries.REPORT_COUNTRIES.indexOf(country)+1;
    const gross=9007199254740992n+BigInt(index);
    const digest=createHash('sha256').update([
      'probashlink.master-finance.package-attestation.v1',company,country,'USD','1',
      `${index}|${gross}.19|0.17|${gross}.02`,'',
    ].join('\n')).digest('hex');
    const declaration={company,country,currency:'USD',rows:1,sha256:digest};
    const app=fixture({unknown:true,attestation:JSON.stringify(declaration)});
    const executive=await (await app.get(company,country)).json();
    const detail=await (await app.get(company,country,'',true)).json();
    assert.equal(executive.currency,'USD');
    assert.equal(executive.amountMinor,String(gross*100n+19n));
    assert.equal(executive.receipts.buckets[0].currency,'BDT');
    assert.equal(detail.currency,'USD');
    assert.deepEqual(detail.financeSummary,executive);
    assert.equal(detail.passports[0].paid,0.17);
    assert.equal(JSON.stringify(executive).includes('CONFIDENTIAL_FIXTURE'),false);
    const stale=fixture({unknown:true,attestation:JSON.stringify({...declaration,sha256:'0'.repeat(64)})});
    const unchanged=await (await stale.get(company,country,'',true)).json();
    assert.equal(Object.hasOwn(unchanged,'currency'),false);
    assert.equal(unchanged.financeSummary.unknownPackageCount,1);
  }
});
