import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {isCompanyId} from '../../src/lib/companies/catalog.ts';

const routeSource = ts.transpileModule(readFileSync(
  new URL('../../src/app/api/master/company-finance/route.ts', import.meta.url), 'utf8',
), {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;

class AccessError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function financeRoute(options = {}) {
  const calls = [];
  const attestationCalls = [];
  const user = {id: 'synthetic-master'};
  const client = (database) => ({
    async rpc(name, args) {
      calls.push({database, name, args});
      if (name === 'master_company_finance_receipts') return {data:null,error:{code:'PGRST202'}};
      const country = Object.hasOwn(options,'reportedCountry') ? options.reportedCountry : args.p_country;
      return {data: {company: args.p_company, country, passports:[]}, error: options.rpcError ?? null};
    },
  });
  const modules = {
    '@/lib/company-finance/package-attestation': {applyPackageAttestation: (value,company,country,setting) => {
      attestationCalls.push({company,country,setting});
      return value;
    }},
    '@/lib/company-finance/closing-summary': {closingFinanceSummary: (data,company,country) => ({company,country,passports:data.passports.length})},
    '@/lib/companies/business-project': {centralBusinessOrigin:'https://central.invalid'},
    '@/lib/company-finance/exact-response': {exactFinanceResponse: async (_input,_init,response)=>response},
    '@/lib/security/access': {AccessError, accessFailure: error => Response.json({error: error.message}, {status: error.status ?? 503})},
    '@/lib/security/preview-write-policy': {previewRuntime: () => false},
    '@/lib/security/http': {privateHeaders: {'Cache-Control':'private, no-store'}, readJson: request => request.json()},
    '@/lib/security/master-owner': {requireMasterOwner: async () => {
      if (options.masterDenied) throw new AccessError(403, 'MASTER_ACCESS_DENIED');
      return {user, organizationId:'fixture-org',supabase:client('alislah')};
    }},
    '@/lib/finance/country-scope': {isSupportedCountry: country => country === 'Saudi Arabia'},
    '@/lib/companies/catalog': {isCompanyId},
    '@/lib/companies/access': {requireCompanyAccess: async company => {
      if (options.membershipDenied) throw new AccessError(403, 'COMPANY_ACCESS_DENIED');
      return {user:options.mismatchedUser ? {id:'another-subject'} : user, company,
        profile:{identityScope:'management',organizationId:options.mismatchedOrg?'another-org':'fixture-org'}};
    }},
    '@/lib/companies/master-workspace-rpc': {
      masterWorkspaceMode:()=>options.bound??false,
      masterWorkspaceRpc:(_master,actor,name,args)=>client(actor.company).rpc(name,args),
    },
    '@/lib/companies/business-data': {companyBusinessData: async actor => {
      if (options.unavailable) throw new AccessError(503, 'DESTINATION_UNAVAILABLE');
      return {client:client(actor.company),origin:options.sourceOrigin};
    }},
  };
  const mod = {exports:{}};
  vm.runInNewContext(routeSource, {
    module:mod, exports:mod.exports, URL, Response,
    process:{env:{COMPANY_WORKSPACE_WRITES_ENABLED:'true',NEXT_PUBLIC_SUPABASE_URL:options.authOrigin,MASTER_FINANCE_PACKAGE_ATTESTATION:'fixture'}},
    require: name => { assert.ok(Object.hasOwn(modules,name), name); return modules[name]; },
  });
  const post = (company, key = 'c6187ed3-c4a9-47d0-89d7-289caa879ea1') => mod.exports.POST(new Request(
    `https://fixture.invalid/api/master/company-finance?company=${company}&view=savings`, {
      method:'POST', headers:{'Content-Type':'application/json','Idempotency-Key':key},
      body:JSON.stringify({resource:'debt_repayments',action:'insert',input:{amount:'0.15'}}),
    },
  ));
  const get = (company,view='finance') => mod.exports.GET(new Request(`https://fixture.invalid/api/master/company-finance?company=${company}&view=${view}`));
  return {get, post, calls, attestationCalls};
}

test('a detailed Finance read rejects a missing or mismatched report country before returning rows', async () => {
  for (const company of ['alislah','srp']) {
    for (const reportedCountry of [undefined,'Malaysia']) {
      const fixture=financeRoute({reportedCountry});
      const response=await fixture.get(company);
      assert.equal(response.status,503);
      assert.deepEqual(await response.json(),{error:'FINANCE_COUNTRY_MISMATCH'});
      assert.equal(fixture.calls.length,1);
      assert.equal(fixture.calls[0].args.p_country,'Saudi Arabia');
    }
  }
});

test('Master finance reads AL ISLAH on its own client and sends each isolated RPC only to the resolved business client', async () => {
  const fixture = financeRoute();
  assert.equal((await fixture.get('alislah')).status, 200);
  for (const company of ['thawabet','srp','mahmuda','ayman']) {
    assert.equal((await fixture.get(company)).status, 200);
    assert.equal((await fixture.post(company)).status, 200);
  }
  assert.equal(fixture.calls.length, 10);
  for (const {database,name,args} of fixture.calls) {
    assert.equal(database,args.p_company);
    if (name === 'master_company_finance_save') assert.equal(args.p_request_id,'c6187ed3-c4a9-47d0-89d7-289caa879ea1');
    else if(name==='master_company_finance_receipts')assert.equal(database,'alislah');
    else assert.equal(name,'master_company_finance_read');
  }
});

test('financial RPCs stop on denied access, missing routes and inconsistent verified subjects', async () => {
  for (const [options,status] of [[{masterDenied:true},403],[{membershipDenied:true},403],[{mismatchedUser:true},403],[{mismatchedOrg:true},403],[{unavailable:true},503]]) {
    const fixture = financeRoute(options);
    assert.equal((await fixture.get('srp')).status,status);
    assert.equal((await fixture.post('srp')).status,status);
    assert.equal(fixture.calls.length,0);
  }
  const fixture = financeRoute();
  assert.equal((await fixture.post('srp','')).status,400);
  assert.equal(fixture.calls.length,0);
});

test('a destination RPC denial or unavailable finance function never retries on Central', async () => {
  for (const [code,status] of [['42501',403],['PGRST202',503]]) {
    const fixture = financeRoute({rpcError:{code,message:'failed'}});
    assert.equal((await fixture.post('ayman')).status,status);
    assert.deepEqual(fixture.calls.map(call=>call.database),['ayman']);
  }
});

test('package declarations are only consulted for original Central Finance reads',async()=>{
  const central='https://central.invalid';
  for(const [company,options,allowed] of [
    ['alislah',{authOrigin:central},true],['alislah',{authOrigin:'https://other.invalid'},false],
    ['srp',{sourceOrigin:central},true],['ayman',{sourceOrigin:'https://native.invalid'},false],
    ['mahmuda',{bound:true,sourceOrigin:central},false],
  ]){
    const fixture=financeRoute(options);
    assert.equal((await fixture.get(company)).status,200);
    assert.deepEqual(fixture.attestationCalls,allowed?[{company,country:'Saudi Arabia',setting:'fixture'}]:[]);
    const count=fixture.attestationCalls.length;
    assert.equal((await fixture.get(company,'savings')).status,200);
    assert.equal((await fixture.post(company)).status,200);
    assert.equal(fixture.attestationCalls.length,count);
  }
});
