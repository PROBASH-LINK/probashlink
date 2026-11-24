import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const primaryOrigin = 'https://probashlink.com';
const forward = 'probashlink-abc123xyz-probashlink.vercel.app';
const fallback = 'probashlink-def456xyz-probashlink.vercel.app';
const project = 'prj_VsGIedhOsnfMZeHAgCzOiF9WC6bq';
const routePath = '/api/admin/overview';
const agencyIds = ['alislah', 'thawabet', 'srp', 'mahmuda', 'ayman'];
const source = new URL('../../src/', import.meta.url);
const reportOrigin = 'https://synthetic-report.invalid';
const compiled = new Map();

class AccessError extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}

function deployment(host = forward) {
  return {
    NODE_ENV: 'production', APP_ORIGIN: primaryOrigin, VERCEL: '1', VERCEL_ENV: 'production',
    VERCEL_PROJECT_ID: project, VERCEL_DEPLOYMENT_ID: 'dpl_' + host.split('-')[1].repeat(3),
    VERCEL_URL: host, PROBASHLINK_MASTER_SUMMARY_STAGING: 'enabled',
  };
}

function dashboardRequest(host, {headers = {}, path = routePath, scheme = 'https', method = 'GET'} = {}) {
  return new Request(scheme + '://' + host + path, {
    method, headers: {host, 'sec-fetch-site': 'same-origin', ...headers},
  });
}

function fixture(env = deployment(), identity = {}) {
  const restCalls = [], agencyCalls = [], registryCalls = [], dashboardPermissions = [];
  const user = {id:'synthetic-master'};
  const org = 'synthetic-agency';
  const mapping = {legacy_id:'7', legacy_table:'staff_list', verified_at:'2026-01-01'};
  const membership = {user_id:identity.memberUser ?? user.id, organization_id:identity.memberOrg ?? org,
    portal:identity.portal ?? 'management', active:identity.active ?? true};
  const session = {user:{id:identity.sessionId ?? user.id}, access_token:identity.token ?? 'synthetic-session'};
  const supabase = {
    auth:{getSession:async()=>({data:{session}})},
    from(table) {
      assert.equal(table, 'app_memberships');
      const query = {select:()=>query, eq:()=>query, maybeSingle:async()=>({data:mapping})};
      return query;
    },
  };
  const actor = {user, membership, organizationId:org, masterStaffId:mapping.legacy_id, supabase};
  const globals = {
    Request, Response, Headers, URL, URLSearchParams, AbortSignal, process:{env},
    async fetch(input, init) {
      const url = new URL(input);
      assert.equal(url.origin, reportOrigin);
      restCalls.push({table:url.pathname.split('/').at(-1), query:url.searchParams, init});
      if (init.method === 'GET') {
        assert.equal(url.pathname,'/rest/v1/money_receipts');
        assert.equal(url.searchParams.get('select'),'id,amount');
        assert.equal(url.searchParams.get('status'),'eq.Approved');
        return Response.json([{id:1,amount:'3.07'},{id:2,amount:'9.94'}],{headers:{'Content-Range':'0-1/2'}});
      }
      return new Response(null, {headers:{'Content-Range':'0-0/8'}});
    },
  };
  const cache = new Map();
  const deps = {
    'server-only':{},
    '@/lib/security/access':{
      AccessError, accessFailure:error=>Response.json({error:error.code}, {status:error.status ?? 500}),
      async requirePermission(key) {
        assert.equal(key, 'portal.management');
        if (!identity.signedOut && membership.portal === 'management') return actor;
        throw new AccessError(identity.signedOut ? 401 : 403, 'ACCESS_DENIED');
      },
    },
    '@/lib/security/master-access':{verifiedMasterAccess:async()=>!identity.notMaster},
    '@/lib/access-control/server':{readAccessChoices:async()=>[], selectAuthority:()=>{}},
    '@/lib/access-control/master-dashboard':{async requireDashboardMaster(permission) {
      dashboardPermissions.push(permission);
      if(identity.noPlatformGrant)throw new AccessError(403,'MASTER_ACCESS_DENIED');
      return {authority:{userId:identity.platformUser ?? user.id},client:{async rpc(name) {
        registryCalls.push(name);
        return {data:{agencies:5,activeAgencies:2,suspendedAgencies:1,inheritedAgencies:2,assignedUsers:4,
          privateFixture:'DO_NOT_RETURN'}};
      }}};
    }},
    '@/lib/security/public-auth-config':{centralProjectOrigin:reportOrigin},
    '@/lib/security/auth-config':{authConfiguration:async()=>({url:identity.dataOrigin ?? reportOrigin, key:'fixture-public', preview:identity.preview ?? false})},
    '@/lib/live-chat/conversation-access':{}, '@/lib/companies/server-config':{requireCompanyWorkspaces(){}},
    '@/lib/companies/catalog':{companies:Object.fromEntries(agencyIds.map(id=>[id,{id}])),isCompanyId:id=>agencyIds.includes(id)},
    '@/lib/master-dashboard/export':{portfolioCsv:()=>null},
    '@/lib/master-dashboard/company-report':{masterOverviewSource:()=>'destination'},
    '@/lib/companies/report-gateway':{
      // The isolated Finance release uses the original reader. The consolidated app also returns role.
      readPortalCompanyReport:async(_req,id)=>report(id),
      readScopedPortalCompanyReport:async(_req,id)=>({report:report(id), role:'owner'}),
    },
  };
  function report(id) {
    agencyCalls.push(id);
    return {company:id, leads:1, passports:1, staff:1, conversations:1, leadsByStatus:[],
      followupsToday:0, followupsOverdue:0, receiptsByStatus:[],currency:'BDT',generatedAt:'2026-01-01T00:00:00Z',
      processing:{medical:1,visa:0,flight:0},privateFixture:'DO_NOT_RETURN'};
  }
  function load(key) {
    if (Object.hasOwn(deps, key)) return deps[key];
    if (cache.has(key)) return cache.get(key);
    assert.ok(key.startsWith('@/'), 'Unexpected test dependency: ' + key);
    const file = new URL(key.slice(2) + '.ts', source);
    if (!compiled.has(key)) {
      const js = ts.transpileModule(readFileSync(file,'utf8'), {
        compilerOptions:{module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022},
      }).outputText;
      compiled.set(key, new vm.Script(js, {filename:file.pathname}));
    }
    const loaded = {exports:{}};
    function resolve(id) {
      if (!id.startsWith('.')) return load(id);
      const absolute = new URL(id, file);
      return load('@/' + absolute.href.slice(source.href.length));
    }
    compiled.get(key).runInNewContext({...globals, module:loaded, exports:loaded.exports, require:resolve});
    cache.set(key, loaded.exports);
    return loaded.exports;
  }
  return {load, restCalls, agencyCalls, registryCalls, dashboardPermissions, actor};
}

test('each reviewed staging host serves five scoped summaries through the Master route using its own deployment identity', async()=>{
  for (const host of [forward, fallback]) {
    const {load, restCalls, agencyCalls} = fixture(deployment(host));
    const request = dashboardRequest(host, host === fallback ? {headers:{origin:'https://' + host}} : {});
    const response = await load('@/app/api/admin/overview/route').GET(request);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('cache-control'), /private, no-store/);
    const {companies} = await response.json();
    assert.deepEqual(companies.map(item=>[item.id,item.status]), agencyIds.map(id=>[id,'available']));
    assert.equal(companies[0].metrics.passports, 8);
    assert.deepEqual([...agencyCalls].sort(), agencyIds.slice(1).sort());
    assert.ok(restCalls.length >= 7);
    for (const {query, init} of restCalls) {
      assert.equal(init.method,'HEAD');
      assert.equal(query.get('select'),'id');
      assert.equal(query.get('limit'),'1');
      assert.equal(new Headers(init.headers).get('Prefer'),'count=exact');
      assert.equal(new Headers(init.headers).get('Authorization'),'Bearer synthetic-session');
    }
  }
});

test('canonical Master overview remains available without deployment opt-in', async()=>{
  const {load} = fixture({APP_ORIGIN:primaryOrigin});
  const res = await load('@/app/api/admin/overview/route').GET(dashboardRequest('probashlink.com'));
  assert.equal(res.status,200);
  assert.ok((await res.json()).companies.every(row=>row.status==='available'));
});

test('the staging exception requires the exact server identity and the ordinary same-origin dashboard request', async()=>{
  const conditions = [
    ['no opt-in',{PROBASHLINK_MASTER_SUMMARY_STAGING:undefined}],
    ['unrecognized opt-in',{PROBASHLINK_MASTER_SUMMARY_STAGING:'true'}],
    ['unverified runtime',{VERCEL:undefined}],
    ['development build',{NODE_ENV:'development'}],
    ['preview environment',{VERCEL_ENV:'preview'}],
    ['other project',{VERCEL_PROJECT_ID:'prj_unrelated'}],
    ['missing deployment id',{VERCEL_DEPLOYMENT_ID:undefined}],
    ['another immutable deployment',{VERCEL_URL:fallback}],
    ['scheme in runtime hostname',{VERCEL_URL:'https://' + forward}],
    ['userinfo in runtime hostname',{VERCEL_URL:'synthetic@' + forward}],
    ['port in runtime hostname',{VERCEL_URL:forward + ':444'}],
    ['alias',{},dashboardRequest('probashlink-release-probashlink.vercel.app')],
    ['non-TLS request',{},dashboardRequest(forward,{scheme:'http'})],
    ['nonstandard request port',{},dashboardRequest(forward + ':444')],
    ['request Host mismatch',{},dashboardRequest(forward,{headers:{host:fallback}})],
    ['cross-site navigation',{},dashboardRequest(forward,{headers:{'sec-fetch-site':'cross-site'}})],
    ['direct navigation',{},dashboardRequest(forward,{headers:{'sec-fetch-site':'none'}})],
    ['other Origin',{},dashboardRequest(forward,{headers:{origin:'https://' + fallback}})],
    ['only forwarded host matches',{},dashboardRequest('untrusted.invalid',{headers:{'x-forwarded-host':forward}})],
    ['CSV export',{},dashboardRequest(forward,{path:routePath + '?format=csv'})],
    ['unexpected query',{},dashboardRequest(forward,{path:routePath + '?records=1'})],
    ['duplicate query parameter',{},dashboardRequest(forward,{path:routePath + '?details=executive&details=executive'})],
    ['unrelated read path',{},dashboardRequest(forward,{path:'/api/other'})],
    ['POST',{},dashboardRequest(forward,{method:'POST',headers:{origin:'https://' + forward}})],
  ];
  for (const [label, overrides, req=dashboardRequest(forward)] of conditions) {
    const {load, actor, restCalls} = fixture({...deployment(),...overrides});
    const reader = load('@/lib/security/preview-reader');
    await assert.rejects(reader.createMasterOverviewCountReader(req,{request:req,actor}),error=>error.status===403, label);
    assert.equal(restCalls.length,0,label);
  }
});

test('only the verified management Master session reaches the summary route', async()=>{
  for (const [id,status] of [[{signedOut:true},401],[{notMaster:true},403],[{portal:'remote'},403],[{sessionId:'other-user'},401]]) {
    const {load,restCalls,agencyCalls} = fixture(deployment(), id);
    const route = load('@/app/api/admin/overview/route');
    assert.equal(route.POST,undefined);
    const response = await route.GET(dashboardRequest(forward));
    assert.equal(response.status,status);
    assert.deepEqual(restCalls,[]);
    assert.deepEqual(agencyCalls,[]);
  }
});

test('staging approval leaves generic owner data reads and workspace writes closed', async()=>{
  const {load,actor,restCalls} = fixture();
  const request = dashboardRequest(forward);
  const readers = load('@/lib/security/preview-reader');
  await assert.rejects(readers.createOwnerReader(request,{request,actor}),error=>error.status===403);
  const origin = load('@/lib/security/workspace-origin');
  assert.equal(origin.workspaceReadOrigin(request,primaryOrigin),false);
  const write = dashboardRequest(forward,{method:'POST',headers:{origin:'https://' + forward}});
  assert.equal(origin.workspaceSameOrigin(write,primaryOrigin),false);
  await assert.rejects(readers.createMasterOverviewCountReader(request,{request:dashboardRequest(forward),actor}),error=>error.status===403);
  assert.deepEqual(restCalls,[]);
});

test('an approved staging transport returns exact counts only for the permitted portfolio query shape', async()=>{
  const {load,actor,restCalls} = fixture();
  const request = dashboardRequest(forward,{path:routePath + '?details=executive'});
  const read = await load('@/lib/security/preview-reader').createMasterOverviewCountReader(request,{request,actor});
  const counts = new Headers({Prefer:'count=exact'});
  const parameters = 'select=id&limit=1';
  const invalid = [
    ['passport_list', parameters, counts, 'GET'],
    ['unrelated_table', parameters, counts, 'HEAD'],
    ['passport_list', 'select=name&limit=1', counts, 'HEAD'],
    ['passport_list', 'select=id&limit=25', counts, 'HEAD'],
    ['passport_list', parameters + '&name=eq.synthetic', counts, 'HEAD'],
    ['leads', parameters + '&status=eq.Unrelated', counts, 'HEAD'],
    ['leads', parameters + '&status=eq.New&status=eq.New', counts, 'HEAD'],
    ['leads', parameters + '&next_followup_date=eq.invalid&status=not.in.(Not Interested,Recycled)', counts, 'HEAD'],
    ['passport_list', parameters + '&select=id', counts, 'HEAD'],
    ['passport_list', parameters + '&limit=1', counts, 'HEAD'],
    ['passport_list', parameters, new Headers({Prefer:'count=planned'}), 'HEAD'],
  ];
  for (const [table,query,headers,method] of invalid) {
    await assert.rejects(read(table,new URLSearchParams(query),headers,method));
  }
  assert.deepEqual(restCalls,[]);
  const withExtra = new Headers({Prefer:'count=exact','x-test-only':'discard'});
  const response = await read('interview_list',new URLSearchParams(parameters),withExtra,'HEAD');
  assert.equal(response.headers.get('Content-Range'),'0-0/8');
  assert.equal(restCalls.length,1);
  assert.equal(restCalls[0].init.headers.has('x-test-only'),false);
});

test('the scoped exception depends on an active matching organization, user, and central data source', async()=>{
  for (const overrides of [
    {actor:{organizationId:''}}, {actor:{masterStaffId:''}},
    {member:{active:false}}, {member:{user_id:'someone-else'}}, {member:{organization_id:'different-company'}},
    {member:{portal:'remote'}}, {identity:{dataOrigin:'https://other-report.invalid'}}, {identity:{preview:true}},
  ]) {
    const {load,actor,restCalls} = fixture(deployment(),overrides.identity);
    const req = dashboardRequest(forward);
    const context = {...actor,...overrides.actor,membership:{...actor.membership,...overrides.member}};
    await assert.rejects(load('@/lib/security/preview-reader').createMasterOverviewCountReader(req,{request:req,actor:context}),
      error=>error.status===403);
    assert.deepEqual(restCalls,[]);
  }
});

const operationsPath = '/api/master/operations-overview';
const operationsRequest = (host, query, options={}) =>
  dashboardRequest(host,{path:operationsPath+'?'+query,...options});
const operationsEnv = host => ({...deployment(host),PROBASHLINK_MASTER_OPERATIONS_STAGING:'enabled'});

test('each staging deployment serves the registry and five agency summaries for its bound Master', async()=>{
  for(const host of [forward,fallback]){
    const {load,restCalls,agencyCalls,registryCalls,dashboardPermissions}=fixture(operationsEnv(host));
    const route=load('@/app/api/master/operations-overview/route');
    const registry=await route.GET(operationsRequest(host,'source=registry'));
    assert.equal(registry.status,200);
    assert.deepEqual(await registry.json(),{agencies:5,activeAgencies:2,suspendedAgencies:1,inheritedAgencies:2,assignedUsers:4});
    assert.deepEqual(registryCalls,['s12_master_overview']);
    assert.deepEqual(restCalls,[]);
    assert.deepEqual(agencyCalls,[]);
    for(const agency of agencyIds){
      const response=await route.GET(operationsRequest(host,'source=agency&agency='+agency));
      assert.equal(response.status,200,agency);
      assert.match(response.headers.get('cache-control'),/private, no-store/);
      const summary=await response.json();
      assert.deepEqual(Object.keys(summary).sort(),['agency','asOf','source','staff','passports','medical','visas','flights','overdue','pendingReceipts','approvedBDT'].sort());
      assert.equal(summary.agency,agency);
      if(agency==='alislah'){
        assert.equal(summary.approvedBDT,'13.01');
        for(const metric of ['staff','passports','medical','visas','flights','overdue','pendingReceipts'])assert.equal(summary[metric],8);
      }
    }
    assert.deepEqual(dashboardPermissions,['agency.view',...agencyIds.map(()=>'report.view')]);
    assert.deepEqual(agencyCalls,agencyIds.slice(1));
    assert.equal(restCalls.filter(c=>c.init.method==='HEAD').length,7);
    assert.equal(restCalls.filter(c=>c.init.method==='GET').length,1);
    for(const {query,init} of restCalls){
      assert.equal(init.headers.get('Authorization'),'Bearer synthetic-session');
      assert.equal(init.headers.get('Prefer'),'count=exact');
      assert.equal(init.redirect,'error');
      if(init.method==='HEAD')assert.equal(query.get('select'),'id');
    }
  }
});

test('the executive stage scope is exact, separately opted in, and cannot yield a general owner data reader',async()=>{
  const env=operationsEnv(forward);
  for(const [override,req] of [
    [{PROBASHLINK_MASTER_OPERATIONS_STAGING:undefined},operationsRequest(forward,'source=registry')],
    [{VERCEL_PROJECT_ID:'another-project'},operationsRequest(forward,'source=registry')],
    [{VERCEL_DEPLOYMENT_ID:undefined},operationsRequest(forward,'source=registry')],
    [{VERCEL_URL:fallback},operationsRequest(forward,'source=registry')],
    [{},operationsRequest(forward,'source=registry',{headers:{host:fallback}})],
    [{},operationsRequest(forward,'source=registry',{headers:{origin:primaryOrigin}})],
    [{},operationsRequest(forward,'source=registry',{headers:{'sec-fetch-site':'cross-site'}})],
    [{},operationsRequest(forward,'source=registry',{method:'POST'})],
    [{},operationsRequest(forward,'source=agency&agency=alislah',{scheme:'http'})],
    [{},dashboardRequest(forward,{path:routePath})],
    ...['source=messaging','source=medical-browser','source=agency&agency=unknown','source=agency&agency=alislah&detail=1',
      'source=registry&agency=alislah','source=registry&source=registry','source=agency&agency=alislah&agency=srp'].map(q=>[{},operationsRequest(forward,q)]),
  ]){
    const {load,registryCalls,restCalls,agencyCalls}=fixture({...env,...override});
    const res=await load('@/app/api/master/operations-overview/route').GET(req);
    assert.equal(res.status,403);
    assert.deepEqual([...registryCalls,...restCalls,...agencyCalls],[]);
  }
  const {load,actor,restCalls}=fixture(env);
  const reader=load('@/lib/security/preview-reader');
  for(const scope of ['source=registry','source=agency&agency=srp']){
    const req=operationsRequest(forward,scope);
    const summary=await reader.stagedManagementSummary(req,{request:req,actor});
    assert.throws(()=>summary(),{code:'RESOURCE_ACCESS_DENIED'});
    await assert.rejects(reader.stagedManagementSummary(req,{request:operationsRequest(forward,scope),actor}),{code:'INVALID_AUTH_CONTEXT'});
    await assert.rejects(reader.createOwnerReader(req,{request:req,actor}),{code:'INVALID_ORIGIN'});
  }
  assert.deepEqual(restCalls,[]);
});

test('both executive sources verify the platform role and the same active management identity before any data read',async()=>{
  for(const query of ['source=registry','source=agency&agency=alislah','source=agency&agency=srp']){
    for(const [identity,status] of [
      [{noPlatformGrant:true},403],[{notMaster:true},403],[{signedOut:true},401],[{portal:'remote'},403],
      [{platformUser:'other-subject'},403],[{sessionId:'other-subject'},401],[{token:''},401],
      [{memberUser:'other-subject'},403],[{memberOrg:'other-agency'},403],[{active:false},403],
      [{dataOrigin:'https://another.invalid'},403],[{preview:true},403],
    ]){
      const {load,registryCalls,restCalls,agencyCalls}=fixture(operationsEnv(forward),identity);
      const res=await load('@/app/api/master/operations-overview/route').GET(operationsRequest(forward,query));
      assert.equal(res.status,status,JSON.stringify(identity));
      assert.deepEqual([...registryCalls,...restCalls,...agencyCalls],[]);
    }
  }
});

test('canonical registry keeps its native platform authority while canonical agency reports still require the legacy Master',async()=>{
  const {load,registryCalls,agencyCalls}=fixture(deployment(),{notMaster:true});
  const route=load('@/app/api/master/operations-overview/route');
  const registry=await route.GET(operationsRequest('probashlink.com','source=registry'));
  assert.equal(registry.status,200);
  assert.deepEqual(registryCalls,['s12_master_overview']);
  const agency=await route.GET(operationsRequest('probashlink.com','source=agency&agency=srp'));
  assert.equal(agency.status,403);
  assert.deepEqual(agencyCalls,[]);
});
