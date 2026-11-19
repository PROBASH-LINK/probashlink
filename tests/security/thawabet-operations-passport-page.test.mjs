import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import {isUuid} from '../../src/lib/security/policy.ts';
import * as rehearsal from '../../src/lib/operations/thawabet-passport-rehearsal.ts';

const isolated = {NODE_ENV: 'development', APP_ENV: 'isolated'};
const fixture = {
  company: 'thawabet', page: 0, pageSize: 10, total: 2,
  rows: [{id: 3, name: 'Example', passport_no: 'TEST3'}, {id: 2, name: null, passport_no: null}],
  stats: {total: 8, currentMonth: 1, previousMonth: 1}, staff: [], categories: [],
};
const request = (module, method, body) => new Request('http://localhost/api/operations/' + module +
  (method === 'GET' ? '?company=thawabet' : ''), method === 'GET' ? {} : {
    method, headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body),
  });

class AccessError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function loadRoute(module, env, role = 'operations', result = fixture) {
  const path = 'src/app/api/operations/' + module + '/route.ts';
  const code = ts.transpileModule(readFileSync(new URL('../../' + path, import.meta.url), 'utf8'), {
    fileName: path, compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022},
  }).outputText;
  const compiled = {exports: {}};
  const calls = [];
  const actor = {
    company: 'thawabet', companyRole: role, profile: {role: role === 'operations' ? 'Operations' : role, identityScope: 'company'},
    supabase: {rpc: async () => { calls.push('central business RPC'); return {data: fixture}; }},
  };
  const dependencies = {
    '@/lib/operations/thawabet-passport-rehearsal': rehearsal,
    '@/lib/security/access': {AccessError, accessFailure: e => Response.json({error: e.message}, {status: e.status || 500})},
    '@/lib/companies/access': {requireCompanyAccess: async company => { assert.equal(company, 'thawabet'); calls.push('member'); return actor; }},
    '@/lib/companies/catalog': {isCompanyId: s => s === 'thawabet'},
    '@/lib/security/http': {readJson: req => req.json(), privateHeaders: {'Cache-Control':'private, no-store'}},
    '@/lib/security/auth-config': {authConfiguration: async () => ({preview:false})},
    '@/lib/security/preview-write-policy': {previewRuntime: config => config.APP_ENV === 'isolated'},
    '@/lib/companies/business-data': {companyBusinessData: async verified => {
      assert.equal(verified, actor); calls.push('verified destination');
      if(env.NODE_ENV==='production'&&env.THAWABET_WORKSPACE_DATA_MODE!=='destination')throw new AccessError(503,'COMPANY_DATA_NOT_CONFIGURED');
      return {client: {rpc: async (name, args) => {
        assert.equal(args.p_company, 'thawabet');
        calls.push('destination page'); return {data: result};
      }}};
    }},
    '@/lib/security/policy': {isUuid},
  };
  const wrap=(target,source)=>vm.runInNewContext(source,{module:target,exports:target.exports,require:key=>dependencies[key],process:{env},URL,Response,Error});
  const business={exports:{}};
  const helper=ts.transpileModule(readFileSync(new URL('../../src/lib/operations/business-client.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  wrap(business,helper);
  dependencies['@/lib/operations/business-client']=business.exports;
  wrap(compiled,code);
  return {...compiled.exports, calls};
}

test('normal Operations list entry in isolation verifies the actor, project and returned company', async () => {
  const source = {...fixture, rows: fixture.rows.map(row => ({...row, passport_scan: 'hidden', unrelated: 'hidden'}))};
  const route = loadRoute('passports', isolated, 'operations', source);
  const response = await route.GET(request('passports','GET'));
  assert.equal(response.status, 200);
  const value = await response.json();
  assert.equal(value.destinationReadOnly, true);
  assert.deepEqual(value.rows, fixture.rows);
  assert.deepEqual(route.calls, ['member','verified destination','destination page']);
  const wrong = loadRoute('passports', isolated, 'operations', {...fixture,company:'srp'});
  assert.equal((await wrong.GET(request('passports','GET'))).status, 503);
  assert.ok(!wrong.calls.includes('central business RPC'));
});

test('only Operations can reach the isolated RPC and record documents remain closed', async () => {
  for (const role of ['owner','admin','hr','staff']) {
    const route = loadRoute('passports', isolated, role);
    assert.equal((await route.GET(request('passports','GET'))).status,403);
    assert.deepEqual(route.calls,['member']);
  }
  const route = loadRoute('passports', isolated);
  assert.equal((await route.GET(new Request('http://localhost/api/operations/passports?company=thawabet&view=record&id=2'))).status,503);
  assert.deepEqual(route.calls,['member','verified destination']);
});

test('a partial or selected hosted split fences list, registration, scans and work writes before any business RPC', async () => {
  for(const key of ['WORKSPACE_DATA_MODE','DATA_URL','DATA_PUBLIC_KEY','DATA_SERVICE_ROLE_KEY','DATA_WRITES_ENABLED']){
    const env={NODE_ENV:'production',['THAWABET_'+key]:''};
    for(const [module,body] of [
      ['passports',{company:'thawabet',id:1,expected:'a'.repeat(32),input:{scan:'bf64c885-cfa1-4a9b-b4bb-a3a904643e72'}}],
      ['registration',{company:'thawabet',requestId:'6e7a18d4-eb05-41be-b7ea-b6d33b6482d5',confirmed:true,input:{}}],
      ['work',{company:'thawabet',id:1,field:'test',value:'test',expected:null}],
    ]){
      const route=loadRoute(module,env);
      assert.equal((await route.GET(request(module,'GET'))).status,503);
      assert.equal((await route.POST(request(module,'POST',body))).status,503);
      assert.ok(route.calls.every(v=>v==='member'||v==='verified destination'));
    }
  }
  const old=loadRoute('passports',{NODE_ENV:'production'});
  assert.equal((await old.GET(request('passports','GET'))).status,503);
  assert.deepEqual(old.calls,['member','verified destination']);
  const ready=loadRoute('passports',{NODE_ENV:'production',THAWABET_WORKSPACE_DATA_MODE:'destination'});
  assert.equal((await ready.GET(request('passports','GET'))).status,200);
  assert.deepEqual(ready.calls,['member','verified destination','destination page']);
});

test('a workflow result is accepted only if complete; invalid, repeated or mismatched rows fail validation', () => {
  const workflow = {...fixture, pageSize:10000, rows: fixture.rows.map(row=>({...row,visa_status:'PENDING'}))};
  assert.equal(rehearsal.verifiedThawabetOperationsPage(workflow,'workflow',0).rows[0].visa_status,'PENDING');
  for (const changes of [{total:3}, {page:1}, {rows:[workflow.rows[0],workflow.rows[0]]}, {pageSize:10},
    {stats:{total:1,currentMonth:0,previousMonth:0}}, {staff:[{}]}, {categories:[{}]}]) {
    assert.equal(rehearsal.verifiedThawabetOperationsPage({...workflow,...changes},'workflow',0),null);
  }
});
