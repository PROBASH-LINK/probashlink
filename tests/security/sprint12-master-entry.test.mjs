import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

const userId = '2635aa43-dddd-4222-9abc-92c5cc0a0f44';
const organization = '1265cb84-5432-4321-aaaa-deadbeef4321';
class AccessError extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}
function load(file, deps) {
  const code = ts.transpileModule(readFileSync(new URL('../../src/' + file, import.meta.url), 'utf8'),
    {compilerOptions:{module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022, jsx:ts.JsxEmit.ReactJSX}}).outputText;
  const mod = {exports:{}};
  vm.runInNewContext(code, {module:mod, exports:mod.exports, URL, URLSearchParams, Response, AbortSignal, AbortController,
    setTimeout, clearTimeout, process:{env:{}}, require(id){assert.ok(Object.hasOwn(deps,id),id);return deps[id];}});
  return mod.exports;
}
function fixture() {
  const state = {master:true, roles:[], grants:[], userId, user:{id:userId,user_metadata:{role:'master_admin'}}, homes:[], rpcError:null};
  const client = {
    auth:{getUser:async()=>({data:{user:state.user}}),getClaims:async()=>({data:{claims:{aal:'aal1'}}})},
    rpc:async(method)=>{assert.equal(method,'s11_access_context');return {data:state,error:state.rpcError};},
    from(table){assert.ok(['app_memberships','app_organizations'].includes(table));
      const q={select:()=>q,eq:()=>q,limit:async()=>({data:state.homes}),
        maybeSingle:async()=>({data:{id:organization}}),then(resolve){resolve({data:state.homes});}};return q;},
  };
  const reg = load('lib/access-control/registry.ts',{});
  const policy = load('lib/access-control/policy.ts',{'./registry':reg});
  const security = {AccessError,authenticationFailureStatus:()=>401,accessFailure:e=>Response.json({error:e.code},{status:e.status||503})};
  const baseDeps = {'@/lib/security/grand-master':{isConfiguredGrandMaster:()=>false},'@/lib/security/ksa-workspace':{},'server-only':{}, '@/lib/security/access':security, '@/utils/supabase/server':{createServerSupabase:async()=>client},
    '@/lib/security/auth-config':{configuredIdentityAllowed:async()=>true,authConfiguration:async()=>({organizationCookie:'org'})}};
  const server = load('lib/access-control/server.ts',{...baseDeps, './policy':policy,'./registry':reg});
  const gate=load('lib/access-control/master-dashboard.ts',{...baseDeps,'./server':server,'./policy':policy});
  const company = {isIsolatedCompanyId:()=>false};
  const persistence = load('lib/security/session-persistence.ts',{'@/lib/companies/catalog':company});
  const session = load('app/api/auth/session/route.ts',{...baseDeps,'@/lib/access-control/server':server,
    '@/lib/security/session-persistence':persistence,'@/lib/companies/catalog':company,
    '@/lib/security/master-access':{verifiedMasterAccess:async()=>{throw Error('Unexpected legacy promotion');}},
    '@/lib/security/onboarding':{employeeOnboardingStatus:async()=>'ready',OnboardingReadError:class extends Error{}},
    '@/lib/lead-routing/communication-mode':{centralCommunicationEnabled:()=>false},
    'next/server':{NextResponse:{json(data,options){const res=Response.json(data,options);res.cookies={set(){},delete(){}};return res;}}}});
  const profile=load('app/api/auth/profile/route.ts',{...baseDeps,'@/lib/access-control/master-dashboard':gate,
    '@/lib/companies/catalog':company,'@/lib/companies/access':{},'@/lib/security/http':{privateHeaders:{'Cache-Control':'private, no-store'}},
    '@/lib/security/profile':{},'@/lib/security/management-access':{},'@/lib/security/master-owner':{}});
  return {state,server,gate,session,profile,persistence};
}

test('platform Master with no home membership enters the normal web and mobile dashboard, including session resume',async()=>{
  const {session,persistence,gate}=fixture();const result=await session.GET(new Request('http://localhost/api/auth/session'));assert.equal(result.status,200);
  const body=await result.json();assert.equal(persistence.verifiedDashboardPath(body),'/admin');
  const urls=[];const fetchSession=async path=>{urls.push(path);return Response.json(body);};
  assert.equal(await persistence.resumeVerifiedSession(new AbortController().signal,fetchSession,true),'/admin');
  assert.deepEqual(urls,['/api/auth/session']);assert.equal((await gate.requireDashboardMaster('user.view')).authority.userId,userId);
  await assert.rejects(gate.requireDashboardMaster('document.delete'),{status:403});
});

test('agency roles cannot enter platform APIs through a client role, expired session or another subject',async()=>{
  const {state,gate}=fixture();state.master=false;
  state.roles=['agency_admin','operations_staff'];state.grants=state.roles.map(role=>({role,agencyId:'a',permissions:['agency.view']}));
  await assert.rejects(gate.requireDashboardMaster(),{status:403});
  state.userId=organization;state.master=true;await assert.rejects(gate.requireDashboardMaster(),{status:503});
  state.userId=userId;state.rpcError={code:'28000',message:'AUTH_REQUIRED'};await assert.rejects(gate.requireDashboardMaster(),{status:401});
  state.user=null;await assert.rejects(gate.requireDashboardMaster(),{status:401});
});

test('denied or ambiguous Master remains an ordinary verified legacy portal member',async()=>{
  const {state,session,persistence}=fixture();state.master=false;
  state.homes=[{organization_id:organization,portal:'management',permissions:['portal.management'],legacy_table:'staff_list',legacy_id:'7',verified_at:'2026-01-01'}];
  const result=await session.GET(new Request('http://localhost/api/auth/session'));assert.equal(result.status,200);const body=await result.json();
  assert.equal(body.masterDashboard,false);assert.equal(persistence.verifiedDashboardPath(body),'/management/dashboard');
});

test('an open platform dashboard rechecks its own identity without an agency membership and rejects revocation',async()=>{
  const {state,profile}=fixture();
  const request=new Request('http://localhost/api/auth/profile?view=platform-scope');
  const active=await profile.GET(request);
  assert.equal(active.status,200);
  assert.equal((await active.json()).userId,userId);
  assert.equal(active.headers.get('cache-control'),'private, no-store');
  state.master=false;
  assert.equal((await profile.GET(request)).status,403);
});

test('missing Sprint 11 migration cannot authorize new Master APIs; an unrelated legacy portal can still sign in',async()=>{
  const {state,gate,session,persistence}=fixture();state.rpcError={code:'PGRST202'};
  await assert.rejects(gate.requireDashboardMaster(),{status:503,code:'ACCESS_FOUNDATION_NOT_INSTALLED'});
  state.homes=[{organization_id:organization,portal:'agent',permissions:['portal.agent']}];
  const result=await session.GET(new Request('http://localhost/api/auth/session'));assert.equal(result.status,200);assert.equal(persistence.verifiedDashboardPath(await result.json()),'/agent/dashboard');
});
