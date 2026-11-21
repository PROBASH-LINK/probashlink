// Compiles the checkout's Next handlers. Authentication and the provider transport are synthetic.
// The end-to-end review case executes both production RPCs as PostgreSQL's authenticated role.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import vm from 'node:vm';
import ts from 'typescript';
import { PGlite } from '@electric-sql/pglite';
import { projectRefs } from '../../src/lib/lead-routing/project-refs.mjs';

const root = new URL('../../',import.meta.url);
const origin = 'http://localhost';
const central = 'https://' + projectRefs.alislah + '.supabase.co';
const operator = randomUUID(), org = randomUUID();
const blocked = () => { throw Error('Unexpected dependency or transport'); };

function load(file, imports = {}, globals = {}) {
  const compiled = ts.transpileModule(readFileSync(new URL(file, root),'utf8'),{
    compilerOptions:{ module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(compiled,{
    exports, module:{exports}, Response, Request, URL, URLSearchParams,
    AbortSignal, Uint8Array, TextDecoder, fetch:blocked, process:{env:{}}, ...globals,
    require: name => { assert.ok(Object.hasOwn(imports,name),name); return imports[name]; },
  },{filename:file});
  return exports;
}

// Only error handling comes from access.ts. All identity-sensitive dependencies are explicitly injected.
const accessImports = Object.fromEntries(['server-only','next/headers','@/utils/supabase/server',
  './policy','./auth-config','./workspace-origin','./onboarding'].map(key=>[key,{}]));
const { AccessError, accessFailure } = load('src/lib/security/access.ts', accessImports);
const policy = load('src/lib/security/policy.ts');
const http = load('src/lib/security/http.ts',{'./access':{AccessError},'./policy':policy});
const preview = load('src/lib/security/preview-write-policy.ts');
const reviewPath = 'src/app/api/admin/lead-routing/review/route.ts';
const mediaPath = 'src/app/api/lead-routing/inbox/[company]/media/route.ts';

function reviewHandler(rpc, options = {}) {
  const guards = [];
  const env={PROBASHLINK_ROUTING_REVIEW:'enabled',...options.env};
  const managementPolicy=load('src/lib/lead-routing/agency-intake-policy.ts',{
    '@/lib/security/preview-write-policy':preview,'./communication-mode':{},
  },{process:{env}});
  const routes = load(reviewPath,{
    '@/lib/security/access':{AccessError,accessFailure}, '@/lib/security/http':http,
    '@/lib/security/auth-config':{authConfiguration:async()=>({url:options.url??central,preview:!!options.preview})},
    '@/lib/security/policy':policy, '@/lib/lead-routing/agency-intake-policy':managementPolicy,
    '@/lib/lead-routing/project-refs.mjs':{projectRefs},
    '@/lib/security/master-owner':{requireMasterOwner:async request=>{
      guards.push(request.method);
      if(options.denied)throw new AccessError(403,'MASTER_ACCESS_DENIED');
      return {user:{id:operator},organizationId:org,supabase:{rpc}};
    }},
  },{process:{env}});
  return {...routes,guards};
}
const get = query => new Request(origin+'/api/admin/lead-routing/review?'+query);
const post = body => new Request(origin+'/api/admin/lead-routing/review',{
  method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body),
});
const retry = () => ({action:'retry',lead:'2',requestId:randomUUID()});

test('Master review validates request, Central project, preview pause, RPC errors and acknowledgment',async()=>{
  const noRpc = reviewHandler(blocked);
  for(const q of ['lead=1&lead=2','lead=2&after=x&after=y','lead=9223372036854775808','lead=1&unexpected=1'])
    assert.equal((await noRpc.GET(get(q))).status,400);
  for(const body of [{...retry(),action:['resolve'],evidence:'x'},{...retry(),evidence:'x'},{...retry(),subject:operator}])
    assert.equal((await noRpc.POST(post(body))).status,400);
  assert.equal((await reviewHandler(blocked,{url:'https://'+projectRefs.srp+'.supabase.co'}).GET(get('lead=1'))).status,503);
  assert.equal((await reviewHandler(blocked,{env:{PROBASHLINK_ROUTING_REVIEW:''}}).GET(get('lead=1'))).status,404);
  for (const env of [{APP_ENV:'isolated'},{VERCEL_ENV:'preview'},{PROBASHLINK_DASHBOARD_READ_MODE:'central-read-only'}]) {
    const held=reviewHandler(blocked,{env});
    assert.equal((await held.POST(post(retry()))).status,403);
    assert.equal(held.guards.length,0);
  }
  assert.equal((await reviewHandler(blocked,{denied:true}).GET(get('lead=1'))).status,403);
  for(const [status,code] of [[403,'42501'],[409,'55000'],[503,'08006']]){
    const r = await reviewHandler(async()=>({error:{code}})).POST(post(retry()));
    assert.equal(r.status,status); assert.match(r.headers.get('cache-control'),/no-store/);
  }
  for(const data of [null,{},false]){
    const route = reviewHandler(async()=>({data}));
    assert.equal((await route.GET(get('lead=1'))).status,503);
    assert.equal((await route.POST(post(retry()))).status,503);
  }
});

test('Master GET and POST reread current scoped evidence and preserve one decision after HTTP retry',async()=>{
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role;
      create schema auth; create schema app_private;
      create table auth.users(id uuid primary key); create table public.app_organizations(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$select current_setting('fixture.uid')::uuid$$;
      create function auth.jwt() returns jsonb language sql stable as $$select '{"aal":"aal1"}'::jsonb$$;
      create function app_private.session_is_active() returns boolean language sql stable as $$select true$$;
      create function app_private.master_identity(uuid,uuid) returns boolean language sql stable as
        $$select $1=auth.uid() and $2=current_setting('fixture.org')::uuid$$;`);
    await db.query("select set_config('fixture.uid',$1,false),set_config('fixture.org',$2,false)",[operator,org]);
    await db.query('insert into auth.users values($1)',[operator]);
    await db.query('insert into public.app_organizations values($1)',[org]);
    for(const f of ['202611180002_lead_routing_authority','202611180003_lead_delivery','202611180004_wa_ingress',
      '202611180006_controlled_reply','202611180007_master_routing_overview','20261119090100_inquiry_routing','20261119090400_inquiry_review'])
      await db.exec(readFileSync(new URL('supabase/migrations/'+f+'.sql',root),'utf8'));
    await db.query('update lead_routing.master_read_control set organization_id=$1',[org]);
    await db.exec(`update lead_routing.ingress_control set new_peer_lane='central';
      insert into lead_routing.agency(id,position) values('srp',1);
      insert into lead_routing.intake_choice(campaign,topic,customer_text,preferred_agency,enabled)
        values('fixture','job','job choice','srp',true);`);
    const upload = 'fixture-file', proof = 'fixture-proof', account = '1316430438228100';
    for(const [id,content] of [[upload,{type:'document',text:'[document]'}],[proof,{type:'text',text:'job choice',routing:{replyTo:upload}}]]){
      await db.query('select public.app_route_bound_whatsapp($1,$2,$3,now(),$4::jsonb)',[account,id,'15550100000',JSON.stringify(content)]);
    }
    const held = (await db.query('select conversation::text as id from lead_routing.event where provider_event=$1',[upload])).rows[0].id;
    const rpc = async (name,p) => {
      assert.equal(p.p_org,org);
      const isRead = name==='app_master_inquiry_review_evidence';
      assert.ok(isRead || name==='app_master_review_inquiry');
      const sql = isRead?'select public.app_master_inquiry_review_evidence($1,$2,$3) as r':'select public.app_master_review_inquiry($1,$2,$3,$4,$5) as r';
      const args = isRead?[p.p_org,p.p_source,p.p_after]:[p.p_org,p.p_request,p.p_action,p.p_source,p.p_evidence];
      await db.exec('set role authenticated');
      try {return {data:(await db.query(sql,args)).rows[0].r};} catch (err) {return {error:{code:err.code}};}
      finally {await db.exec('reset role');}
    };
    const route = reviewHandler(rpc);
    assert.equal((await route.GET(get('lead='+held))).status,403);
    await db.query("insert into lead_routing.inquiry_reviewer values($1,$2,now()+interval '30 minutes')",[org,operator]);
    const candidates = await route.GET(get('lead='+held));
    assert.match(candidates.headers.get('cache-control'),/private, no-store/);
    const {evidence:[found],next} = await candidates.json();
    assert.deepEqual(Object.keys(found).sort(),['action','evidence','occurred_at','preferred_agency','topic']);
    assert.equal(found.evidence,proof); assert.equal(found.action,'resolve'); assert.equal(next,null);
    const decision = {requestId:randomUUID(),action:'resolve',lead:held,evidence:proof};
    const first = await route.POST(post(decision)), replay = await route.POST(post(decision));
    assert.equal(first.status,200); assert.equal(replay.status,200);
    const result = await first.json();
    assert.equal(result.state,'preferred_agency_unavailable_consent_required');
    assert.deepEqual(await replay.json(),result);
    assert.equal((await db.query('select count(*)::int as n from lead_routing.inquiry_review')).rows[0].n,1);
    await db.exec("update lead_routing.inquiry_reviewer set valid_until=now()-interval '1 second'");
    assert.equal((await route.POST(post(decision))).status,403);
  } finally { await db.close(); }
});

function mediaHandler(options={}) {
  const calls = [], bytes = new TextEncoder().encode('%PDF-fixture');
  const grant = async()=>{if(options.forbidden)throw new AccessError(403,'ACCESS_DENIED');
    return {user:{id:operator},companyRole:options.role??'staff',supabase:{auth:{getSession:async()=>({
      data:{session:{user:{id:options.subject??operator},access_token:'fixture-session'}},error:null,
    })}}};
  };
  const routes = load(mediaPath,{
    '@/lib/lead-routing/communication-mode':{centralCommunicationEnabled:()=>options.env?.PROBASHLINK_COMMUNICATION_MODE==='central'||options.env?.PROBASHLINK_DATABASE_MODE==='central'},
    '@/lib/security/access':{AccessError,accessFailure,requirePermission:grant},
    '@/lib/security/auth-config':{authConfiguration:async()=>({url:options.url??central,key:'fixture-public',preview:false})},
    '@/lib/security/http':http,'@/lib/companies/catalog':{isCompanyId:id=>Object.hasOwn(projectRefs,id)},
    '@/lib/companies/access':{requireCompanyAccess:grant},'@/lib/lead-routing/project-refs.mjs':{projectRefs},
  },{process:{env:{LEAD_ROUTING_STAFF_INBOX_ENABLED:'true',LEAD_ROUTING_STAFF_MEDIA_ENABLED:'true',...options.env}},
    fetch:async(url,init)=>{
      calls.push(String(url));
      assert.equal(init.headers.Authorization,'Bearer fixture-session'); assert.equal(init.redirect,'error');
      assert.equal(init.cache,'no-store'); assert.equal(init.headers.apikey,'fixture-public');
      return options.response ? options.response() : new Response(bytes,{headers:{
        'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="fixture.pdf"',
      }});
    }});
  return {calls,bytes,run:(query='id=11&event=fixture-proof')=>routes.GET(new Request(origin+'/api/media?'+query),{params:Promise.resolve({company:'srp'})})};
}

test('Staff media HTTP handler uses the current session and the pinned broker for the exact inquiry and event',async()=>{
  const route = mediaHandler(), response = await route.run();
  assert.equal(response.status,200);
  assert.match(response.headers.get('cache-control'),/no-store/);
  assert.match(response.headers.get('content-security-policy'),/sandbox/);
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()),route.bytes);
  assert.deepEqual(route.calls,[central+'/functions/v1/ai-channel/routed-media?id=11&event=fixture-proof&company=srp']);
  for(const [options,status] of [[{url:'https://wrong.invalid'},503],[{subject:randomUUID()},401],
    [{env:{LEAD_ROUTING_STAFF_MEDIA_ENABLED:'false'}},404],[{role:'admin'},403],[{forbidden:true},403]]){
    const denied=mediaHandler(options); assert.equal((await denied.run()).status,status); assert.equal(denied.calls.length,0);
  }
  const invalid=mediaHandler();
  assert.equal((await invalid.run('id=11&event=x&event=y')).status,400);
  assert.equal(invalid.calls.length,0);
});

test('Staff media withholds unconfirmed or partial bytes and maps downstream denial without exposing protected data', async()=>{
  for(const [options,expected] of [
    [{response:()=>new Response('private',{status:403})},404],
    [{response:()=>new Response('private',{status:503})},503],
    [{response:()=>new Response('%PDF',{status:206,headers:{'content-type':'application/pdf','content-disposition':'attachment; filename="a.pdf"'}})},502],
    [{response:()=>new Response(null,{status:200,headers:{'content-type':'application/pdf','content-disposition':'attachment; filename="a.pdf"'}})},502],
    [{response:()=>new Response('private',{headers:{'content-type':'application/pdf','content-disposition':'inline; filename="a.pdf"'}})},502],
    [{response:()=>new Response('private',{headers:{'content-type':'application/vnd.unknown','content-disposition':'attachment; filename="a.doc"'}})},502],
  ]){
    const response = await mediaHandler(options).run();
    assert.equal(response.status,expected);
    assert.equal((await response.json()).error,'MEDIA_UNAVAILABLE');
  }
});
