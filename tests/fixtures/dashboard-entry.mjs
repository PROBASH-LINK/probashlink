import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const actor = 'a1000000-1111-4111-8111-111111111111';

export function dashboardEntryFixture(kind) {
  const state = { user: {id:actor}, authority: {userId:actor, master:false, roles:['central_admin'], grants:[]} };
  const modules = new Map();
  function load(file, dependencies=modules) {
    const path = new URL('../../src/' + file, import.meta.url);
    const {outputText} = ts.transpileModule(readFileSync(path,'utf8'), {compilerOptions:{
      target:ts.ScriptTarget.ES2022, module:ts.ModuleKind.CommonJS, jsx:ts.JsxEmit.ReactJSX,
    }});
    const mod = {exports:{}};
    vm.runInNewContext(outputText,{module:mod,exports:mod.exports,URL,URLSearchParams,AbortSignal,AbortController,Response,
      setTimeout,clearTimeout,process:{env:{}},require(id){assert.ok(dependencies.has(id),id);return dependencies.get(id);}});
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
  modules.set('@/lib/access-control/registry',modules.get('./registry'));
  modules.set('./policy',load('lib/access-control/policy.ts'));
  modules.set('@/lib/access-control/policy',modules.get('./policy'));
  modules.set('@/lib/access-control/server',load('lib/access-control/server.ts'));
  const guard=load(`lib/${kind}-dashboard/server.ts`);
  modules.set(`@/lib/${kind}-dashboard/server`,guard);
  modules.set('next/navigation',{redirect:path=>{throw Error(path);},notFound:()=>{throw Error('NOT_FOUND');}});
  if(kind==='marketing'){
    modules.set('next/headers',{headers:async()=>new Headers({host:'localhost:3000'})});
    modules.set('@/lib/medical/marketing-preview',load('lib/medical/marketing-preview.ts'));
  }
  // The enterprise display wrapper only seeds language/theme; the page under test still returns the dashboard's props.
  const EnterpriseDisplay=Symbol('EnterpriseDisplay');
  modules.set('@/components/enterprise-ui/EnterpriseDisplay',{default:EnterpriseDisplay});
  const unwrap=(type,props)=>type===EnterpriseDisplay?props.children:props;
  modules.set('react/jsx-runtime',{jsx:unwrap,jsxs:unwrap});
  const route={central:'central',agency:'agency-admin',staff:'staff-dashboard',marketing:'marketing-dashboard'}[kind];
  if(kind==='staff'||kind==='marketing'){
    modules.set('../access-control/registry',modules.get('./registry'));
    modules.set('../central-dashboard/data-contract',load('lib/central-dashboard/data-contract.ts'));
    modules.set(`@/lib/${kind}-dashboard/contract`,load(`lib/${kind}-dashboard/contract.ts`));
  }
  modules.set(`@/components/${kind}-dashboard/${kind==='staff'?'UnifiedStaff':kind[0].toUpperCase()+kind.slice(1)}Dashboard`,{});
  const page=load(`app/${route}/page.tsx`).default;
  modules.set('@/lib/companies/catalog',{isIsolatedCompanyId:()=>false});
  const persistence=load('lib/security/session-persistence.ts');
  modules.set('@/lib/security/session-persistence',persistence);
  const founderDependencies=new Map([
    ['server-only',{}], ['./access',{AccessError}], ['./policy',load('lib/security/policy.ts')],
    ['./master-owner',{requireMasterOwner(){assert.fail('Dashboard entry cannot grant Master authority');}}],
  ]);
  modules.set('@/lib/security/grand-master',load('lib/security/grand-master.ts',founderDependencies));
  modules.set('@/lib/security/master-access',{});
  modules.set('@/lib/lead-routing/communication-mode',{});
  modules.set('@/lib/security/onboarding',{employeeOnboardingStatus:async()=>'ready',OnboardingReadError:class extends Error{}});
  modules.set('next/server',{NextResponse:{json(value,opts){const r=Response.json(value,opts);r.cookies={delete(){}};return r;}}});
  const sessionRoute=load('app/api/auth/session/route.ts');
  const session={GET:(request=new Request('http://localhost:3000/api/auth/session'))=>sessionRoute.GET(request)};
  return {state,guard,page,session,persistence};
}
