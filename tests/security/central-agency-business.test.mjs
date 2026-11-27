import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash,randomBytes} from 'node:crypto';
import vm from 'node:vm';
import ts from 'typescript';
import {createClient} from '@supabase/supabase-js';
import {createJiti} from 'jiti';
import {PGlite} from '@electric-sql/pglite';
import {publicAuthConfiguration} from '../../src/lib/security/public-auth-config.ts';
import {companyServices,isCompanyId,isIsolatedCompanyId} from '../../src/lib/companies/catalog.ts';
import {workspaceDestination,workspaceTransport,splitWorkspaceAccess} from '../../supabase/functions/_shared/agency-gateway.ts';

const read = path => readFileSync(new URL('../../'+path,import.meta.url),'utf8');
const subject='00000000-0000-4000-8000-000000000001';
const other='00000000-0000-4000-8000-000000000002';
const serviceId='00000000-0000-4000-8000-000000000003';
const documentId='00000000-0000-4000-8000-000000000004';
const central='https://qxuxaymcsrjpzjserwzd.supabase.co';
const key='sb_publishable_123456789012345678901';
const baseEnv={PROBASHLINK_DATABASE_MODE:'central',NEXT_PUBLIC_SUPABASE_URL:central,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:key};
class AccessError extends Error {constructor(status,code){super(code);this.status=status;}}
function loadFile(file,deps,globals={}){
  const compiled={exports:{}};
  const js=ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  vm.runInNewContext(js,{module:compiled,exports:compiled.exports,require:id=>{assert.ok(Object.hasOwn(deps,id),id);return deps[id];},
    URL,Request,Response,Headers,URLSearchParams,AbortSignal,Buffer,crypto,Error,...globals});
  return compiled.exports;
}
function loadPassportDemo(deps,globals) {
  const mock=loadFile('src/lib/lead-routing/official-meta-mock.ts',deps,globals);
  return loadFile('src/lib/lead-routing/passport-demo.ts',{...deps,'./official-meta-mock':mock},globals);
}
const load=(name,deps,globals)=>loadFile('src/lib/companies/'+name+'.ts',deps,globals);
const routing=load('business-project',{'../security/public-auth-config':{publicAuthConfiguration}});
const denied=()=>{throw Error('unexpected transport');};

for (const company of Object.keys(companyServices)) {
  test(company+' Central workspace verifies the current session and agency and ignores legacy destination settings',async()=>{
    const prefix=company.toUpperCase(), env={...baseEnv,[prefix+'_MASTER_OVERVIEW_SOURCE']:'central-company-gateway',[prefix+'_WORKSPACE_DATA_MODE']:'destination',
      [prefix+'_DATA_URL']:routing.companyDataOrigin(company),[prefix+'_DATA_WRITES_ENABLED']:'true',THAWABET_INBOX_DATA_MODE:'verified-snapshot-read-only'};
    let grant={company,id:7,role:'staff'}, principal=subject;
    const seen=[];
    const data=load('business-data',{'server-only':{},'./business-project':routing,'./catalog':{companyServices},
      '@/lib/security/access':{AccessError,authenticationFailureStatus:()=>401},'@supabase/supabase-js':{createClient}},
    {process:{env},fetch:async (input,init)=>{
      const url=new URL(input);
      assert.equal(url.origin,central);
      assert.equal(new Headers(init.headers).get('Authorization'),'Bearer synthetic-session');
      seen.push(url.pathname);
      if (url.pathname.endsWith(companyServices[company].accessRpc) || url.pathname.endsWith('app_master_company_access')) return Response.json(grant);
      if (url.pathname.startsWith('/functions/v1/central-')) return Response.json({company});
      throw Error('unexpected route');
    }});
    const actor={company,companyRole:'staff',profile:{id:'7',identityScope:'company'},user:{id:subject},
      supabase:{auth:{getSession:async()=>({data:{session:{access_token:'synthetic-session',user:{id:subject}}}}),
       getUser:async()=>({data:{user:{id:principal}}})}}};
    const url='https://unit.invalid/api/companies/'+company+'/read-model?view=chat-inbox';
    const op=await data.companyWorkspaceReader(actor,new Request(url));
    assert.equal(op.origin,central);
    assert.equal(op.edgeUrl('workspace'),central+'/functions/v1/central-'+companyServices[company].functionPrefix+'-workspace');
    assert.throws(()=>op.edgeUrl('whatsapp'),/CENTRAL_CHANNEL_NOT_CONFIGURED/);
    const report=await op.client.functions.invoke(companyServices[company].functionPrefix+'-workspace?report=1',{method:'GET'});
    assert.deepEqual(report.data,{company});assert.equal(seen.length,2);
    const foreign=company==='mahmuda'?'ayman':'mahmuda';
    for (const [name,args] of [['app_'+foreign+'_finance_read',{}],['probashlink_finance_document',{p_company:foreign}],
      ['app_'+company+'_finance_command',{}],['probashlink_staff_account',{p_company:company,p_update:true}],
      ['app_central_service_read',{p_company:company,p_actor:other}]]) {
      assert.ok((await op.client.rpc(name,args)).error);
    }
    assert.equal(seen.length,2);
    await assert.rejects(data.companyBusinessData(actor,new Request(url,{method:'POST'})),/WRITES_DISABLED/);
    env.PROBASHLINK_CENTRAL_WRITES_ENABLED='true';
    assert.equal((await data.companyBusinessData(actor,new Request(url,{method:'POST'}))).origin,central);
    for (const change of [{id:8},{company:'wrong'},{role:'admin'}]) {
      grant={company,id:7,role:'staff',...change};await assert.rejects(data.companyBusinessData(actor,new Request(url)),/COMPANY_ACCESS_DENIED/);
    }
    grant=null;await assert.rejects(data.companyBusinessData(actor,new Request(url)),/COMPANY_ACCESS_DENIED/);
    const master={...actor,companyRole:'owner',profile:{identityScope:'management',organizationId:other,masterStaffId:'9'}};
    grant={company,role:'owner',master:true,identityScope:'management',authUserId:subject,organizationId:other,staffId:9};
    assert.equal((await data.companyBusinessData(master,new Request(url))).origin,central);
    grant={...grant,organizationId:subject};
    await assert.rejects(data.companyBusinessData(master,new Request(url)),/COMPANY_ACCESS_DENIED/);
    principal=other;await assert.rejects(data.companyBusinessData(actor,new Request(url)),/SIGN_IN_REQUIRED/);
    assert.throws(()=>routing.businessProject(company,true,env));
    assert.throws(()=>routing.centralBusinessProject(false,{...env,NEXT_PUBLIC_SUPABASE_URL:routing.companyDataOrigin(company)}));
    const cfg={centralUrl:central,databaseUrl:central,serviceKey:'local',centralPublicKey:key,destinationPublicKey:key,allowWrites:true,allowInternalReactions:false};
    const runtime={...env,SUPABASE_URL:central,PROBASHLINK_CENTRAL_WRITES_ENABLED:'false'};
    const edge=workspaceDestination(company,cfg,k=>runtime[k]);assert.equal(edge.databaseUrl,central);
    assert.equal((await splitWorkspaceAccess(company,new Request(url,{method:'POST'}),edge,denied)).status,403);
    assert.throws(()=>workspaceTransport(edge,denied)(routing.companyDataOrigin(company)),/DESTINATION_MISMATCH/);
    assert.equal(workspaceDestination(company,{...cfg,databaseUrl:routing.companyDataOrigin(company)},k=>runtime[k]),null);
  });
}

test('Central finance proof checks the actual caller and record on both reads, bounds Storage and detects revocation',async()=>{
  const db=new PGlite();const bytes=Buffer.from('synthetic document bytes');
  const digest=createHash('sha256').update(bytes).digest('hex');
  const env={...baseEnv,SUPABASE_SERVICE_ROLE_KEY:'sb_secret_synthetic'};
  let reads=0,afterDownload=async()=>{};
  try {
    await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema app_private;
      create table auth.users(id uuid primary key,deleted_at timestamptz,confirmed_at timestamptz,banned_until timestamptz);
      create function auth.jwt() returns jsonb language sql stable as $$select current_setting('request.jwt.claims')::jsonb$$;
      create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
      create function app_private.session_is_active() returns boolean language sql as $$select true$$;
      create function app_private.master_identity(uuid,uuid) returns boolean language sql as $$select false$$;
      create function public.app_employee_onboarding_status() returns text language sql as $$select 'ready'::text$$;
      create table public.app_memberships(user_id uuid,organization_id uuid,portal text,legacy_table text,legacy_id text,active boolean,verified_at timestamptz);`);
    await db.query('insert into auth.users(id,confirmed_at) values($1,now()),($2,now())',[subject,other]);
    for(const c of ['mahmuda','ayman']){
      const ns=c+'_private',who=c==='mahmuda'?subject:other;
      await db.exec(`create schema ${c};create schema ${ns};create table ${c}.staff_list(id bigint primary key);
        create table ${ns}.memberships(auth_user_id uuid,staff_id bigint,access_role text,active boolean,verified_at timestamptz,verified_by uuid);
        create table ${ns}.finance_services(id uuid primary key,passport_id bigint);
        create table ${ns}.finance_documents(id uuid,service_id uuid,ready boolean,path text,mime text,size bigint,sha256 text);
        create table ${ns}.assigned(actor uuid,passport bigint);
        create function ${ns}.finance_is_master(uuid) returns boolean language sql as $$select false$$;
        create function ${ns}.staff_role(uuid) returns text language sql as $$select access_role from ${ns}.memberships where auth_user_id=$1 and active$$;
        create function ${ns}.finance_can_view(uuid,bigint) returns boolean language sql as $$select exists(select from ${ns}.assigned where actor=$1 and passport=$2)$$;
        insert into ${c}.staff_list values(7);`);
      await db.query('insert into '+ns+'.memberships values($1,7,\'staff\',true,now(),$1)',[who]);
      await db.query('insert into '+ns+'.assigned values($1,20)',[who]);
      await db.query('insert into '+ns+'.finance_services values($1,20)',[serviceId]);
      await db.query('insert into '+ns+'.finance_documents values($1,$2,true,$3,\'application/pdf\',$4,$5)',[documentId,serviceId,c+'/'+serviceId+'/'+documentId+'.pdf',bytes.length,digest]);
    }
    await db.exec(read('supabase/migrations/20261119043100_finance_caller_authority.sql'));
    await db.exec(read('supabase/migrations/20261119222000_central_finance_document.sql'));
    const claims=async id=>db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:id,iss:central+'/auth/v1',role:'authenticated'})]);
    await claims(subject);await db.exec('set role authenticated');
    const client={rpc:async(name,args)=>{
      assert.equal(name,'probashlink_finance_document');
      try{return {data:(await db.query('select public.probashlink_finance_document($1,$2,$3) as doc',[args.p_company,args.p_service,args.p_document])).rows[0].doc,error:null};}
      catch(error){return {data:null,error};}
    }};
    const business=load('business-service',{'server-only':{},'./business-project':routing,'./catalog':{isCompanyId},
      '@/lib/security/access':{AccessError},'@/lib/security/owner-pilot':{ownerPilotOrigin:central},'@/lib/security/preview-write-policy':{previewRuntime:()=>false},
      '@supabase/supabase-js':{createClient(origin){assert.equal(origin,central);return {storage:{from(bucket){assert.equal(bucket,'mahmuda-finance-documents');return {async download(path){
        assert.equal(path,'mahmuda/'+serviceId+'/'+documentId+'.pdf');reads++;await afterDownload();return {data:new Blob([bytes])};
      }};}}};}}},{process:{env}});
    const act={user:{id:subject},company:'mahmuda',client};
    const proof=await business.readCentralFinanceProof(act,serviceId,documentId);
    assert.equal(Buffer.from(proof.bytes).toString(),bytes.toString());assert.equal(reads,1);
    await assert.rejects(business.readCentralFinanceProof({...act,company:'ayman'},serviceId,documentId));
    await assert.rejects(business.readCentralFinanceProof(act,other,documentId));
    await assert.rejects(business.readCentralFinanceProof(act,serviceId,other));assert.equal(reads,1);
    afterDownload=async()=>{await db.exec('reset role;delete from mahmuda_private.assigned;set role authenticated');};
    await assert.rejects(business.readCentralFinanceProof(act,serviceId,documentId));assert.equal(reads,2);
    await db.exec('reset role;set role anon');
    await assert.rejects(db.query('select public.probashlink_finance_document($1,$2,$3)',['mahmuda',serviceId,documentId]),/permission denied/);
  } finally {await db.close();}
});

test('four Central workspaces serve Today, Chats and Leads through their website handlers and serve the Master report through Edge',async()=>{
  const secret='sb_secret_' + randomBytes(18).toString('hex');
  const runtime={...baseEnv,COMPANY_WORKSPACES_ENABLED:'true',SUPABASE_URL:central,
    SUPABASE_PUBLISHABLE_KEYS:JSON.stringify({default:key}),SUPABASE_SECRET_KEYS:JSON.stringify({default:secret})};
  const originalFetch=globalThis.fetch,originalDeno=globalThis.Deno;
  const jiti=createJiti(import.meta.url);
  const inbox=jiti('../../src/lib/companies/chat-inbox.ts');
  const dashboard=load('dashboard-adapter',{'@/lib/dashboard/overview':jiti('../../src/lib/dashboard/overview.ts')});
  const security={AccessError,authenticationFailureStatus:()=>401,accessFailure:error=>Response.json(
    {error:error.message},{status:error instanceof AccessError?error.status:500})};
  let handler;
  try {
    globalThis.Deno={env:{get:name=>runtime[name]},serve:callback=>{handler=callback;}};
    for(const [company,entry] of Object.entries(companyServices)){
      const prefix=company==='thawabet'?'':company+'_',calls=[];
      // A stale secondary override is ignored by the deployed Central runtime.
      runtime[company.toUpperCase()+'_WORKSPACE_DATA_MODE']='destination';
      runtime[company.toUpperCase()+'_DATA_URL']=routing.companyDataOrigin(company);
      runtime[company.toUpperCase()+'_MASTER_OVERVIEW_SOURCE']='central-company-gateway';
      runtime[company.toUpperCase()+'_CENTRAL_PUBLIC_KEY']='obsolete-per-agency-public';
      let permitted=true;
      let customerCompany=company;
      const grant={company,role:'admin',id:7,name:'Fixture',username:'fixture'};
      const actor={company,companyRole:'admin',profile:{...grant,id:'7',role:'Admin',identityScope:'company'},user:{id:subject},
        supabase:{auth:{getSession:async()=>({data:{session:{access_token:'fixture-session',user:{id:subject}}}}),
          getUser:async()=>({data:{user:{id:subject}}})}}};
      globalThis.fetch=async(input,init)=>{
        const url=new URL(input);assert.equal(url.origin,central);assert.equal(init.redirect,'error');
        const name=url.pathname.split('/').at(-1);
        const headers=new Headers(init.headers);
        if(name==='user'||name==='app_my_'+company+'_access'){
          assert.equal(headers.get('apikey'),key);
          assert.equal(headers.get('authorization'),'Bearer fixture-session');
          if(name==='user')return Response.json({id:subject,email_confirmed_at:'2026-01-01T00:00:00Z'});
          return Response.json(permitted?grant:{company:'other',role:'admin'});
        }
        const args=JSON.parse(init.body);assert.equal(args.p_auth_user_id,subject);
        assert.equal(headers.get('apikey'),secret);assert.equal(headers.get('authorization'),null);calls.push(name);
        if(name===prefix+'company_workspace_overview')return Response.json({company,role:grant.role,leads:2,newLeads:1});
        if(name===prefix+'company_workspace_report')return Response.json({company,currency:'BDT',generatedAt:'2026-01-01T12:00:00Z',
          leads:2,conversations:1,passports:1,activePassports:1,interviews:0,staff:1,followupsToday:0,followupsOverdue:0,
          leadsByStatus:[{label:'New',count:2}],leadsBySource:[],receiptsByStatus:[],expenses:{count:0,amount:'0'},
          processing:{medical:0,police:0,biometric:0,mofa:0,visa:0,work:0,permission:0,manpower:0,scheduled:0,ticket:0,flight:0}});
        if(name===prefix+'company_messaging_readiness')return Response.json({company,conversations:1});
        if(name===prefix+'company_customer_context')return Response.json({company:customerCompany,work:{stage:'Active'},previousLeads:[]});
        if(name===prefix+'company_lead_inbox')return Response.json({company,rows:[{id:12}],total:1});
        if(name===prefix+'company_chat_inbox_page')return Response.json({company,rows:[{id:other,phone_number:'synthetic',is_ai_active:false}],
          selected:null,page:{total:1,authorizedTotal:1,pageSize:100,hasMore:false,nextCursor:null,staffOptions:[],summary:{unread:0,unassigned:0,followup:0}},
          controlsAvailable:false,eligible:[],counts:{total:0,unread:0,newLeads:0,overdue:0,groupUnread:0}});
        throw Error('Unexpected privileged operation '+name);
      };
      handler=undefined;
      await import('../../supabase/functions/central-'+entry.functionPrefix+'-workspace/index.ts');
      assert.equal(typeof handler,'function');
      const url=central+'/functions/v1/central-'+entry.functionPrefix+'-workspace?report=1';
      const req=()=>new Request(url,{headers:{authorization:'Bearer fixture-session'}});
      const report=await handler(req());assert.equal(report.status,200);assert.equal((await report.json()).company,company);
      assert.ok(calls.includes(prefix+'company_workspace_report'));
      const customer=()=>handler(new Request(url.split('?')[0]+'?view=customer&id='+other,{headers:{authorization:'Bearer fixture-session'}}));
      assert.equal((await customer()).status,200);
      customerCompany=company==='srp'?'ayman':'srp';
      const mismatched=await customer();
      assert.equal(mismatched.status,503);assert.deepEqual(await mismatched.json(),{error:'INVALID_COMPANY_RESPONSE'});
      const globals={process:{env:runtime},fetch:(input,init)=>{
        const target=new URL(input);assert.equal(target.origin,central);
        if(target.pathname.startsWith('/rest/'))return globalThis.fetch(input,init);
        assert.equal(target.pathname,'/functions/v1/central-'+entry.functionPrefix+'-workspace');
        return handler(new Request(target,init));
      }};
      const deps={'server-only':{},'@supabase/supabase-js':{createClient},
        './business-project':routing,'./catalog':{companyServices,isIsolatedCompanyId},
        '@/lib/security/access':security,'@/lib/companies/access':{requireCompanyAccess:async id=>{assert.equal(id,company);return actor;}},
        '@/lib/companies/chat-inbox':inbox,'@/lib/companies/master-workspace-rpc':{},'@/lib/companies/passport-document':{},
        '@/lib/lead-routing/passport-demo':{passportDemoEnabled:denied},
        '@/lib/security/preview-write-policy':{previewRuntime:()=>false},
        '@/lib/security/auth-config':{authConfiguration:async()=>({url:central,key,preview:false})},
        '@/lib/security/owner-pilot':{ownerPilotOrigin:central}};
      deps['@/lib/companies/request-company']=load('request-company',deps,globals);
      deps['@/lib/companies/gateway']=load('gateway',deps,globals);
      deps['@/lib/companies/server-config']=load('server-config',deps,globals);
      deps['@/lib/companies/business-data']=load('business-data',deps,globals);
      deps['./business-data']=deps['@/lib/companies/business-data'];
      deps['./access']=deps['@/lib/companies/access'];
      deps['@/lib/companies/catalog']=deps['./catalog'];
      deps['@/lib/companies/report-gateway']=load('report-gateway',deps,globals);
      deps['@/lib/live-chat/inbox-request']=loadFile('src/lib/live-chat/inbox-request.ts',deps,globals);
      const masterReport=loadFile('src/lib/master-dashboard/company-report.ts',deps,globals);
      const masterRequest=new Request('https://probashlink.com/api/admin/overview?company='+company);
      const management={request:masterRequest,actor:{user:{id:subject},organizationId:other,masterStaffId:'9',membership:{portal:'management'}}};
      const {report:master}=await masterReport.readCentralMasterReport(masterRequest,company,management);
      assert.equal(master.company,company);assert.equal(master.leads,2);

      const reportRoute=loadFile('src/app/api/companies/thawabet/report/route.ts',deps,globals);
      const overview=loadFile('src/app/api/companies/thawabet/overview/route.ts',deps,globals);
      deps['@/lib/lead-routing/passport-demo']=loadPassportDemo(deps,globals);
      const readModel=loadFile('src/app/api/companies/thawabet/read-model/route.ts',deps,globals);
      const routes=[
        [reportRoute,'report','workspace_report'],[overview,'overview','workspace_overview'],
        [readModel,'read-model?view=lead-inbox','lead_inbox'],
        [readModel,'read-model?view=chat-inbox&inbox=all&limit=100','chat_inbox_page'],
      ];
      for(const [role,display] of Object.entries({admin:'Admin',owner:'Admin',hr:'HR',staff:'Staff',operations:'Operations'})){
       grant.role=role;actor.companyRole=role;actor.profile.role=display;
       for(const [route,path,rpc] of routes){
        calls.length=0;
        const request=new Request('https://probashlink.com/api/companies/'+company+'/'+path);
        const response=await route.GET(request);
        const payload=await response.json();
        if(role==='operations' && (route===reportRoute || route===overview)){
          assert.equal(response.status,403);assert.deepEqual(calls,[]);continue;
        }
        assert.equal(response.status,200,company+' '+role+' '+path+' '+JSON.stringify(payload));
        assert.equal(payload.company,company);assert.ok(calls.includes(prefix+'company_'+rpc));
        if(route===reportRoute){
          const snapshot=dashboard.thawabetDashboardSnapshot(payload,company);
          assert.equal(snapshot.leads,2);assert.equal(snapshot.conversations,1);
        }
        if(rpc==='chat_inbox_page'){assert.equal(payload.rows[0].id,other);assert.equal(payload.draftScope.userId,subject);}
        permitted=false;calls.length=0;
        assert.equal((await route.GET(request)).status,403);
        assert.deepEqual(calls,[]);permitted=true;
       }
      }
      calls.length=0;permitted=false;
      assert.equal((await handler(req())).status,403);assert.deepEqual(calls,[]);
      assert.equal((await handler(new Request(url,{method:'POST'}))).status,403);
    }
  }finally{globalThis.fetch=originalFetch;if(originalDeno===undefined)delete globalThis.Deno;else globalThis.Deno=originalDeno;}
});

test('dashboard-only rollout uses the fixed agency alias and current session for approved reads',async()=>{
  for (const [company,service] of Object.entries(companyServices)) {
    const env={PROBASHLINK_DASHBOARD_READ_MODE:'central-read-only'};
    let principal=subject;
    const actor={company,user:{id:subject},supabase:{auth:{
      getSession:async()=>({data:{session:{user:{id:subject},access_token:'fixture-session'}}}),
      getUser:async()=>({data:{user:{id:principal}}}),
    }}};
    const business=load('business-data',{
      'server-only':{},'./business-project':routing,'./catalog':{companyServices},
      '@/lib/security/access':{AccessError,authenticationFailureStatus:()=>401},
      '@supabase/supabase-js':{createClient:denied},
      '@/lib/security/auth-config':{authConfiguration:async()=>({url:central,key,preview:false})},
      '@/lib/security/owner-pilot':{ownerPilotOrigin:central},
      '@/lib/security/preview-write-policy':{previewRuntime:()=>false},
    },{process:{env},fetch:denied});
    const read=(route,method='GET')=>business.companyWorkspaceReader(actor,new Request('https://app.invalid/api/companies/'+company+'/'+route,{method}));
    for (const route of ['report','overview','read-model?view=chat-inbox&limit=100','read-model?view=lead-inbox',
      'read-model?view=chat&conversation='+other,'read-model?view=chat-receipts&conversation='+other+'&ids='+subject,
      'read-model?view=chat-context&conversation='+other,'lead-chat?id=1']) {
      const selected=await read(route);
      assert.equal(selected.edgeUrl('workspace'),central+'/functions/v1/central-'+service.functionPrefix+'-workspace');
      assert.equal(selected.accessToken,'fixture-session');
      assert.throws(()=>selected.client,/COMPANY_ACCESS_DENIED/);
      assert.throws(()=>selected.edgeUrl('whatsapp'),/COMPANY_ACCESS_DENIED/);
    }
    for (const action of ['lead-chat','lead-center','customer','send','group']) {
      await assert.rejects(read(action,'POST'),/COMPANY_DATA_WRITES_DISABLED/);
    }
    for (const route of ['read-model?view=chat-inbox&module=staff','read-model?view=chat&view=lead-inbox','lead-chat?id=0','report?wide=true']) {
      await assert.rejects(read(route),/COMPANY_DATA_NOT_CONFIGURED/);
    }
    principal=other;
    await assert.rejects(read('report'),/SIGN_IN_REQUIRED/);
    principal=subject;
    env[company.toUpperCase()+'_WORKSPACE_DATA_MODE']='destination';
    await assert.rejects(read('report'),/COMPANY_DATA_NOT_CONFIGURED/);
  }
});

test('THAWABET lead list and existing chat use the verified snapshot reader only for an eligible company session',async()=>{
  const env={THAWABET_INBOX_DATA_MODE:'verified-snapshot-read-only',THAWABET_INBOX_DATA_PUBLIC_KEY:key,COMPANY_WORKSPACE_WRITES_ENABLED:'true'};
  const actor={company:'thawabet',companyRole:'staff',user:{id:subject},profile:{role:'Staff',identityScope:'company'},
    supabase:{auth:{getSession:async()=>({data:{session:{user:{id:subject},access_token:'fixture-token'}}})}}};
  const visited=[];
  const globals={process:{env},fetch:async(url,init)=>{
    const target=new URL(url);
    assert.equal(target.origin,routing.companyDataOrigin('thawabet'));
    assert.equal(target.pathname,'/functions/v1/thawabet-inbox-snapshot');
    assert.equal(init.headers.Authorization,'Bearer fixture-token');
    assert.equal(init.method??'GET','GET');
    visited.push(target.searchParams.get('view'));
    return Response.json({company:'thawabet'});
  }};
  const deps={
    'server-only':{},'./business-project':routing,'./catalog':{companyServices},
    '@supabase/supabase-js':{createClient:denied},'@/lib/security/preview-write-policy':{previewRuntime:()=>false},
    '@/lib/security/access':{AccessError,accessFailure:e=>Response.json({error:e.message},{status:e.status??503})},
    '@/lib/companies/access':{requireCompanyAccess:async()=>actor},'@/lib/companies/request-company':{requestCompany:()=>actor.company},
    '@/lib/companies/server-config':{requireCompanyWorkspaces(){}},'@/lib/companies/passport-document':{},
    '@/lib/companies/master-workspace-rpc':{},'@/lib/live-chat/inbox-request':{},'@/lib/companies/chat-inbox':{},
    '@/lib/lead-routing/passport-demo':{passportDemoEnabled:denied}
  };
  deps['@/lib/companies/business-data']=load('business-data',deps,globals);
  deps['@/lib/lead-routing/passport-demo']=loadPassportDemo(deps,globals);
  const list=loadFile('src/app/api/companies/thawabet/read-model/route.ts',deps,globals);
  const chat=loadFile('src/app/api/companies/thawabet/lead-chat/route.ts',deps,globals);
  const request=(path,method='GET')=>new Request('https://fixture.invalid/api/companies/thawabet/'+path,{method});
  assert.equal((await list.GET(request('read-model?view=lead-inbox'))).status,200);
  assert.equal((await chat.GET(request('lead-chat?id=7'))).status,200);
  actor.profile.identityScope='management';
  assert.equal((await list.GET(request('read-model?view=lead-inbox'))).status,403);
  assert.equal((await chat.GET(request('lead-chat?id=7'))).status,403);
  actor.profile.identityScope='company';
  assert.equal((await chat.POST(request('lead-chat','POST'))).status,403);
  assert.deepEqual(visited,['lead-inbox','lead-chat']);
});
