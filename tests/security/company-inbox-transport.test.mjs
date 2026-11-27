import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import {isIsolatedCompanyId} from '../../src/lib/companies/catalog.ts';
import {publicAuthConfiguration} from '../../src/lib/security/public-auth-config.ts';

const root = new URL('../../', import.meta.url);
const script = fileURLToPath(new URL('scripts/company-business-schema/check-inbox-config.ts', root));
const require = createRequire(import.meta.url);
const jiti = resolve(dirname(require.resolve('jiti/package.json')),require('jiti/package.json').bin.jiti);
const fixture = 'sb_publishable_123456789012345678901';
const target = 'https://yuiwevtkskpnadgxshoz.supabase.co';
const ready = {
  THAWABET_WORKSPACE_DATA_MODE: 'destination', THAWABET_DATA_URL: target,
  THAWABET_DATA_PUBLIC_KEY: fixture,
  THAWABET_VERIFIED_CENTRAL_ISSUER: 'https://qxuxaymcsrjpzjserwzd.supabase.co/auth/v1',
};

test('offline destination preflight separates absent, wrong and valid settings without printing keys', () => {
  for (const [vars, exit, result] of [
    [{}, 1, ['missing','missing','missing','missing']],
    [{...ready, THAWABET_DATA_URL:'https://other.invalid', THAWABET_VERIFIED_CENTRAL_ISSUER:'wrong', NEXT_PUBLIC_SUPABASE_ANON_KEY:fixture}, 1, ['valid','invalid','invalid','invalid']],
    [ready, 0, ['valid','valid','valid','valid']],
  ]) {
    const run = spawnSync(process.execPath, [jiti, script, 'thawabet'],
      {cwd:root, env:{PATH:process.env.PATH, ...vars}, encoding:'utf8'});
    assert.equal(run.status, exit, run.stderr);
    assert.ok(!run.stdout.includes(fixture));
    const data = JSON.parse(run.stdout);
    assert.deepEqual(Object.values(data.checks), result);
    assert.equal(data.records, 'not_checked');
  }
});

test('scoped inbox preflight validates THAWABET read settings independently of workspace settings', () => {
  const mode = 'THAWABET_INBOX_DATA_MODE';
  const key = 'THAWABET_INBOX_DATA_PUBLIC_KEY';
  const issuer = 'THAWABET_INBOX_VERIFIED_CENTRAL_ISSUER';
  const scoped = {[mode]:'destination-read-only', [key]:fixture, [issuer]:ready.THAWABET_VERIFIED_CENTRAL_ISSUER};
  const privileged = 'sb_secret_' + randomUUID();
  const badIssuer = 'https://wrong-issuer.invalid/auth/v1';
  const wrongProjectKey = 'header.' + Buffer.from(JSON.stringify({role:'anon',ref:'wrongproject'})).toString('base64url') + '.fixture';
  for (const [vars, exit, statuses] of [
    [ready, 1, ['missing','missing','missing']],
    [{...ready, [mode]:scoped[mode]}, 1, ['valid','missing','missing']],
    [{...ready, ...scoped, [mode]:'destination', [key]:privileged, [issuer]:badIssuer}, 1, ['invalid','invalid','invalid']],
    [{...scoped, [key]:wrongProjectKey}, 1, ['valid','invalid','valid']],
    [{...scoped, NEXT_PUBLIC_SUPABASE_ANON_KEY:fixture}, 1, ['valid','invalid','valid']],
    [{...scoped, THAWABET_DATA_URL:'https://ignored.invalid', THAWABET_DATA_WRITES_ENABLED:'true'}, 0, ['valid','valid','valid']],
  ]) {
    const run = spawnSync(process.execPath, [jiti, script, 'thawabet', '--inbox'],
      {cwd:root, env:{PATH:process.env.PATH, ...vars}, encoding:'utf8'});
    for (const privateValue of [fixture, privileged, wrongProjectKey, badIssuer, ready.THAWABET_VERIFIED_CENTRAL_ISSUER, target]) {
      assert.ok(!(run.stdout + run.stderr).includes(privateValue), 'diagnostics must only print setting names and decisions');
    }
    assert.equal(run.status, exit, run.stderr);
    const data = JSON.parse(run.stdout);
    assert.deepEqual(data.checks, {[mode]:statuses[0], [key]:statuses[1], [issuer]:statuses[2]});
    assert.equal(data.destinationReadSettings, exit === 0 ? 'valid' : 'incomplete');
    for (const gate of ['destinationAuthentication','membership','records']) assert.equal(data[gate], 'not_checked');
  }
});

test('scoped inbox preflight rejects unsupported company or arguments', () => {
  for (const args of [['srp','--inbox'], ['thawabet','--unknown'], ['thawabet','--inbox','unexpected']]) {
    const run = spawnSync(process.execPath, [jiti, script, ...args],
      {cwd:root, env:{PATH:process.env.PATH}, encoding:'utf8'});
    assert.equal(run.status,2);
    assert.equal(run.stdout,'');
    assert.match(run.stderr,/Usage:/);
  }
});

test('chat API stops at incomplete destination configuration and preserves verified gateway error types', async () => {
  class AccessError extends Error {
    constructor(status, code) { super(code); this.status = status; }
  }
  const env = {};
  let upstream = {status:500, body:{}};
  let hits = 0;
  const deps = {
    'server-only':{}, '../security/public-auth-config':{publicAuthConfiguration},
    '@supabase/supabase-js':{createClient(){throw Error('Configuration must fail before constructing a client');}},
    './catalog':{isIsolatedCompanyId}, '@/lib/companies/server-config':{requireCompanyWorkspaces(){}},
    '@/lib/companies/master-workspace-rpc':{}, '@/lib/companies/passport-document':{},
    '@/lib/lead-routing/passport-demo':{passportDemoEnabled(){assert.fail('The chat inbox must use its verified business gateway');}},
    '@/lib/security/preview-write-policy':{}, '@/lib/companies/chat-inbox':{},
    '@/lib/security/access':{AccessError, accessFailure:e=>Response.json({error:e.message},{status:e.status})},
    '@/lib/companies/access':{requireCompanyAccess:async company=>({company, profile:{role:'Staff'}})},
  };
  const compile = file => {
    const code = ts.transpileModule(readFileSync(new URL(file,root),'utf8'),
      {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
    const mod = {exports:{}};
    vm.runInNewContext(code, {module:mod,exports:mod.exports,URL,Request,Response,AbortSignal,Error,
      require:name=>{assert.ok(Object.hasOwn(deps,name),name);return deps[name];},
      process:{env},fetch:async url=>{
        assert.equal(new URL(url).origin,target);
        hits++;
        return Response.json(upstream.body,{status:upstream.status});
      }});
    return mod.exports;
  };
  deps['@/lib/companies/request-company'] = compile('src/lib/companies/request-company.ts');
  deps['@/lib/live-chat/inbox-request'] = compile('src/lib/live-chat/inbox-request.ts');
  deps['./business-project'] = compile('src/lib/companies/business-project.ts');
  const businessData = compile('src/lib/companies/business-data.ts');
  deps['@/lib/companies/business-data'] = businessData;
  const {GET} = compile('src/app/api/companies/thawabet/read-model/route.ts');
  const request = new Request('http://localhost/api/companies/thawabet/read-model?view=chat-inbox&inbox=all&limit=100');
  const first = await GET(request);
  assert.equal(first.status,503);
  assert.equal((await first.json()).error,'COMPANY_DATA_NOT_CONFIGURED');
  assert.equal(hits,0);
  // A separate test covers the real membership/binding adapter. Isolate its
  // successful return here to exercise the following gateway errors.
  businessData.companyWorkspaceReader = async()=>({publicKey:fixture,accessToken:'fixture',edgeUrl:()=>target+'/functions/v1/company-workspace'});
  for(const [status, body, expectedStatus, code] of [
    [400,{error:'INVALID_FILTER'},400,'INVALID_FILTER'],
    [400,{error:'internal_database_failure'},503,'COMPANY_DATA_UNAVAILABLE'],
    [401,{},401,'SIGN_IN_REQUIRED'], [403,{},403,'COMPANY_ACCESS_DENIED'],
    [404,{},503,'COMPANY_DATA_UNAVAILABLE'], [500,{},503,'COMPANY_DATA_UNAVAILABLE'],
    [200,{company:'srp'},503,'COMPANY_DATA_UNAVAILABLE'],
  ]) {
    upstream = {status,body};
    const result = await GET(request);
    assert.equal(result.status,expectedStatus);
    assert.deepEqual(await result.json(),{error:code});
  }
});
