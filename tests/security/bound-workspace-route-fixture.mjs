import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

// The route, fresh-caller adapter and destination SQL are the candidate implementations.
// Only the HTTP transport and authenticated test identities are substituted.
export async function verifyBoundWorkflowRoutes(db, company, project, grant) {
  class AccessError extends Error {
    constructor(status, message) {super(message);this.status=status;}
  }
  const modules = new Map();
  const env = {
    [company.toUpperCase()+'_MASTER_WORKSPACE_MODE']:'bound-master',
    [company.toUpperCase()+'_MASTER_WORKSPACE_WRITES_ENABLED']:'true',
  };
  function load(path) {
    const source=ts.transpileModule(readFileSync(path,'utf8'), {
      compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},
    }).outputText;
    const mod={exports:{}};
    vm.runInNewContext(source,{module:mod,exports:mod.exports,URL,Request,Response,process:{env},
      require:name=>{assert.ok(modules.has(name),name);return modules.get(name);}});
    return mod.exports;
  }
  let active=true, wrongEcho=false, calls=0;
  const actor={company,companyRole:'owner',user:{id:grant().subject},profile:{role:'Admin',identityScope:'management',organizationId:grant().organization}};
  const master={user:actor.user,organizationId:actor.profile.organizationId,masterStaffId:'7',supabase:{
    rpc:async name=>{assert.equal(name,'company_master_workspace_caller');return active
      ?{data:grant(),error:null}:{data:null,error:{code:'42501'}};},
  }};
  modules.set('server-only',{});
  modules.set('./official-meta-mock',load('src/lib/lead-routing/official-meta-mock.ts'));
  modules.set('@/lib/lead-routing/passport-demo',load('src/lib/lead-routing/passport-demo.ts'));
  modules.set('@/lib/security/access',{AccessError,accessFailure:e=>Response.json({error:e.message},{status:e.status??500})});
  modules.set('@/lib/security/master-owner',{requireMasterOwner:async()=>master});
  modules.set('./business-project',{companyProjectRefs:{[company]:project}});
  modules.set('./business-service',{companyMasterWorkspaceService:(destination,write)=>{
    assert.equal(destination,company);
    return {rpc:async(name,args)=>{
      calls++;
      const {p_company:c,p_authority:g}=args;
      try {
        let result;
        if(name==='company_master_workflow_page'){
          assert.equal(write,false);
          result=await db.query('select public.company_master_workflow_page($1,$2,$3,$4,$5) v',[c,g,args.p_page,args.p_search,args.p_filter]);
        }else{
          assert.equal(name,'company_master_passport_status');assert.equal(write,true);
          result=await db.query('select public.company_master_passport_status($1,$2,$3,$4,$5,$6,$7) v',
            [c,g,args.p_request,args.p_id,args.p_field,args.p_expected,args.p_value]);
        }
        const data=result.rows[0].v;
        return {data:wrongEcho?{...data,project:'other-project'}:data,error:null};
      } catch(e){return {data:null,error:{code:e.code,message:e.message}};}
    }};
  }});
  modules.set('@/lib/companies/master-workspace-rpc',load('src/lib/companies/master-workspace-rpc.ts'));
  modules.set('./catalog',{isIsolatedCompanyId:s=>s===company});
  modules.set('@/lib/companies/request-company',load('src/lib/companies/request-company.ts'));
  modules.set('@/lib/companies/access',{requireCompanyAccess:async c=>{assert.equal(c,company);return actor;}});
  modules.set('@/lib/companies/server-config',{requireCompanyWorkspaces:()=>{}});
  modules.set('@/lib/security/preview-write-policy',{previewRuntime:()=>false});
  modules.set('@/lib/security/http',{readJson:r=>r.json(),privateHeaders:{'Cache-Control':'private, no-store'}});
  modules.set('@/lib/security/policy',{isUuid:v=>/^[0-9a-f-]{36}$/.test(v)});
  modules.set('./official-meta-mock',load('src/lib/lead-routing/official-meta-mock.ts'));
  modules.set('@/lib/lead-routing/passport-demo',load('src/lib/lead-routing/passport-demo.ts'));
  for(const name of ['@/lib/companies/business-data','@/lib/live-chat/inbox-request','@/lib/companies/chat-inbox','@/lib/companies/passport-document'])modules.set(name,{});
  const {GET}=load('src/app/api/companies/thawabet/read-model/route.ts');
  const {POST}=load('src/app/api/companies/thawabet/update/route.ts');
  const path='https://synthetic.invalid/api/companies/'+company;
  const get=()=>GET(new Request(path+'/read-model?view=workflow&search=TEST001'));
  const save=(id,value,expected)=>POST(new Request(path+'/update',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({action:'workflow.update',requestId:id,id:1,field:'police_status',expected,value})}));
  const key='c150483c-8b1a-45ff-a57f-366503ed005d';
  const initial=await get();assert.equal(initial.status,200);
  assert.deepEqual((await initial.json()).editableSimpleStages,['police_status']);
  for(let i=0;i<2;i++){const res=await save(key,'NO','YES');assert.equal(res.status,200);assert.equal((await res.json()).saved,true);}
  assert.equal((await (await get()).json()).rows[0].police_status,'NO');
  assert.equal((await save('3b7f1626-aff8-4d9c-82e7-67b9262171ea','YES','YES')).status,409);
  // Independent fixture observation uses the test database owner.
  await db.exec('reset role');
  assert.equal((await db.query('select count(*)::int n from finance_workspace_private.requests where request_id=$1',[key])).rows[0].n,1);
  await db.exec('set role service_role');
  wrongEcho=true;assert.equal((await get()).status,503);wrongEcho=false;
  const count=calls;active=false;assert.equal((await get()).status,403);assert.equal((await save(key,'NO','YES')).status,403);assert.equal(calls,count);
}
