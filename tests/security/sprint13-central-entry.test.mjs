import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const actor = 'a1000000-1111-4111-8111-111111111111';

function fixture() {
  const state = { user: {id:actor}, authority: {userId:actor, master:false, roles:['central_admin'], grants:[]} };
  const modules = new Map();
  function load(file) {
    const path = new URL('../../src/' + file, import.meta.url);
    const {outputText} = ts.transpileModule(readFileSync(path,'utf8'), {compilerOptions:{
      target:ts.ScriptTarget.ES2022, module:ts.ModuleKind.CommonJS, jsx:ts.JsxEmit.ReactJSX,
    }});
    const mod = {exports:{}};
    vm.runInNewContext(outputText,{module:mod,exports:mod.exports,URLSearchParams,AbortSignal,AbortController,Response,
      setTimeout,clearTimeout,process:{env:{}},require(id){assert.ok(modules.has(id),id);return modules.get(id);}});
    return mod.exports;
  }
  class AccessError extends Error { constructor(status,code){super(code);this.status=status;this.code=code;} }
  const client = {
    auth:{getUser:async()=>({data:{user:state.user}}),getClaims:async()=>({data:{claims:{aal:'aal2'}}})},
    rpc:async name=>{assert.equal(name,'s11_access_context');return {data:state.authority};},
    from(name){assert.equal(name,'app_memberships');const q={select:()=>q,eq:()=>q,limit:async()=>({data:[]})};return q;},
  };
  modules.set('server-only',{});
  modules.set('@/utils/supabase/server',{createServerSupabase:async()=>client});
  modules.set('@/lib/security/access',{AccessError,authenticationFailureStatus:()=>401,accessFailure:e=>Response.json({error:e.code},{status:e.status??503})});
  modules.set('@/lib/security/auth-config',{configuredIdentityAllowed:async()=>true,authConfiguration:async()=>({organizationCookie:'org'})});
  modules.set('./registry',load('lib/access-control/registry.ts'));
  modules.set('./policy',load('lib/access-control/policy.ts'));
  modules.set('@/lib/access-control/policy',modules.get('./policy'));
  modules.set('@/lib/access-control/server',load('lib/access-control/server.ts'));
  const guard=load('lib/central-dashboard/server.ts');
  modules.set('@/lib/central-dashboard/server',guard);
  modules.set('next/navigation',{redirect:path=>{throw Error(path);},notFound:()=>{throw Error('NOT_FOUND');}});
  modules.set('react/jsx-runtime',{jsx:(_type,props)=>props,jsxs:(_type,props)=>props});
  modules.set('@/components/central-dashboard/CentralDashboard',{});
  const page=load('app/central/page.tsx').default;
  modules.set('@/lib/companies/catalog',{isIsolatedCompanyId:()=>false});
  const persistence=load('lib/security/session-persistence.ts');
  modules.set('@/lib/security/session-persistence',persistence);
  modules.set('@/lib/security/master-access',{});
  modules.set('@/lib/lead-routing/communication-mode',{});
  modules.set('@/lib/security/onboarding',{employeeOnboardingStatus:async()=>'ready',OnboardingReadError:class extends Error{}});
  modules.set('next/server',{NextResponse:{json(value,opts){const r=Response.json(value,opts);r.cookies={delete(){}};return r;}}});
  return {state,guard,page,session:load('app/api/auth/session/route.ts'),persistence};
}
const grant=(agencyId,permissions=[],role='central_admin')=>({role,agencyId,permissions});

test('verified Central login, including mobile and restored sessions, works with zero, one, two or three assignments',async()=>{
  const {state,guard,session,persistence}=fixture();
  for(let length=0;length<=3;length++){
    state.authority.grants=Array.from({length},(_,i)=>grant('agency-'+i,['agency.view']));
    assert.equal((await guard.requireCentralContext()).assignments.length,length);
    const response=await session.GET();assert.equal(response.status,200);
    const body=await response.json();assert.equal(persistence.verifiedDashboardPath(body),'/central');
    assert.equal(persistence.verifiedAppDashboardPath(body,{}),'/central');
    const destination=await persistence.resumeVerifiedSession(new AbortController().signal,async url=>{
      assert.equal(url,'/api/auth/session');return Response.json(body);
    },true);
    assert.equal(destination,'/central');
  }
});

test('ambiguous or oversized grants fail closed and a genuine second role requires selection during login',async()=>{
  const {state,guard,session,persistence}=fixture();
  for(const grants of [[grant('a'),grant('a')],['a','b','c','d'].map(id=>grant(id))]){
    state.authority.grants=grants;await assert.rejects(guard.requireCentralContext(),{status:503});
  }
  state.authority.grants=[];state.authority.roles=['central_admin','central_admin'];
  await assert.rejects(guard.requireCentralContext(),{status:503});
  state.authority.roles=['central_admin','agency_admin'];
  state.authority.grants=[grant('a',['agency.view']),grant('b',['finance.report.view'],'agency_admin')];
  assert.equal(persistence.verifiedDashboardPath(await (await session.GET()).json()),'/management/agencies/access-control');
  await assert.rejects(guard.requireCentralAgency('b','finance.report.view'),{status:403});
  state.authority.master=true;
  assert.equal(persistence.verifiedDashboardPath(await (await session.GET()).json()),'/admin');
});

test('the Central page and permission guard use current actor, exact assignment and per-agency permission on every request',async()=>{
  const {state,guard,page}=fixture();
  state.authority.grants=[grant('north',['agency.view']),grant('south',['finance.report.view'])];
  const enter=agency=>page({searchParams:Promise.resolve({agency})});
  assert.equal((await enter('north')).selectedAgency,'north');
  await assert.rejects(enter('elsewhere'),/NOT_FOUND/);
  await assert.rejects(enter(['north','south']),/NOT_FOUND/);
  await assert.rejects(guard.requireCentralAgency('north','finance.report.view'),{status:403});
  assert.equal((await guard.requireCentralAgency('south','finance.report.view')).authority.agencyId,'south');
  state.authority.grants=[grant('north',[])];
  await assert.rejects(enter('south'),/NOT_FOUND/);
  await assert.rejects(guard.requireCentralAgency('north','agency.view'),{status:403});
  for(const role of ['agency_admin','operations_staff','master_admin']){
    state.authority.roles=role==='master_admin'?[]:[role];state.authority.master=role==='master_admin';
    state.authority.grants=role==='master_admin'?[]:[grant('north',['agency.view'],role)];
    await assert.rejects(enter(undefined),/NOT_FOUND/);
  }
  state.user=null;await assert.rejects(enter(undefined),/\/login/);
});
