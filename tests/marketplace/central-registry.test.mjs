import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import ts from 'typescript';
import vm from 'node:vm';
import * as communication from '../../src/lib/lead-routing/communication-mode.ts';
import {previewRuntime} from '../../src/lib/security/preview-write-policy.ts';
import {sameOrigin} from '../../src/lib/security/policy.ts';
import {setup as setupMarketplace} from '../lead-routing/central-marketplace-fixture.mjs';

const root = new URL('../../', import.meta.url);
const sql = name => readFile(new URL('supabase/migrations/' + name, root), 'utf8');
const ref = 'https://qxuxaymcsrjpzjserwzd.supabase.co';
class AccessError extends Error {
  constructor(status, code) { super(code); this.status = status; }
}
const errors = { AccessError, accessFailure: e => Response.json({}, { status: e.status || 503 }) };

async function loadRoute(path, modules, env) {
  const src = await readFile(new URL(path, root), 'utf8');
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  vm.runInNewContext(js, { exports, Response, Request, URL, fetch: () => { throw Error('unexpected transport'); },
    process: { env }, require(key) { assert.ok(Object.hasOwn(modules,key), key); return modules[key]; } }, {filename:path});
  return exports;
}

test('Master registration and public catalog use one database without provisioning a new staff, grant or work assignment', async () => {
  const db = new PGlite();
  const master = randomUUID(), org = randomUUID(), staff = randomUUID();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role;
      create schema auth; create schema app_private;
      create table auth.users(id uuid primary key,confirmed_at timestamptz,deleted_at timestamptz,banned_until timestamptz,is_anonymous boolean);
      create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.subject',true),'')::uuid$$;
      create function auth.jwt() returns jsonb language sql as $$select '{"aal":"aal2"}'::jsonb$$;
      create function app_private.session_is_active() returns boolean language sql as $$select true$$;
      create function app_private.master_identity(uuid,uuid) returns boolean language sql as $$select $1='${master}' and $2='${org}'$$;`);
    await db.exec(await sql('202611180002_lead_routing_authority.sql'));
    await db.exec(await sql('202611180003_lead_delivery.sql'));
    await db.exec(`create table lead_routing.master_read_control(organization_id uuid); insert into lead_routing.master_read_control values('${org}');
      create table lead_routing.campaign_agency(campaign text,agency text references lead_routing.agency, enabled boolean, primary key(campaign,agency));`);
    await db.exec(await sql('20261119232000_central_marketplace_catalog.sql'));
    const val = async (q,args=[]) => Object.values((await db.query(q,args)).rows[0])[0];
    const catalog = () => val('select public.app_marketplace_catalog()');
    assert.equal((await catalog()).agencies.length,5);
    assert.equal((await catalog()).offerings.length,0);
    await db.exec(`set test.subject='${master}'; set role authenticated;`);
    const env={PROBASHLINK_DATABASE_MODE:'central',PROBASHLINK_CENTRAL_WRITES_ENABLED:'true'};
    const post = fields => new Request('https://probashlink.com/api/admin/marketplace-agencies',{
      method:'POST',headers:{Origin:'https://probashlink.com','Content-Type':'application/json'},body:JSON.stringify(fields)});
    const req = (id='sixth-agency',name='Sixth Agency',publish=true) => post({id,name,registration:'',kind:'recruiting',publish});
    let registeredId;
    const route=await loadRoute('src/app/api/admin/marketplace-agencies/route.ts',{
      '@/lib/security/master-owner':{requireMasterOwner:async()=>({organizationId:org,supabase:{rpc:async (name,args)=>{
        try {
          const data= name==='app_master_marketplace_agencies' ? await val('select public.app_master_marketplace_agencies($1)',[org]) :
            await val('select public.app_register_marketplace_agency($1,$2,$3,$4,$5,$6)',Object.values(args));
          return {data:registeredId ?? data};
        } catch(e) { return {error:{code:e.code}}; }
      }}})},
      '@/lib/security/access':errors,'@/lib/security/http':{privateHeaders:{},readJson:r=>r.json(),textField:v=>v},
      '@/lib/security/auth-config':{authConfiguration:async()=>({url:ref})},'@/lib/security/owner-pilot':{ownerPilotOrigin:ref},
      '@/lib/security/workspace-origin':{workspaceReadOrigin:()=>true,workspaceSameOrigin:()=>true},
      '@/lib/lead-routing/communication-mode':{centralCommunicationEnabled:()=>communication.centralCommunicationEnabled(env)},
      '@/lib/lead-routing/agency-intake-policy':await loadRoute('src/lib/lead-routing/agency-intake-policy.ts',{
        '@/lib/security/preview-write-policy':{previewRuntime},'./communication-mode':communication,
      },env),
    },env);
    assert.equal((await route.POST(req())).status,403);
    await db.exec('reset role; update lead_routing.marketplace_control set registry_writes_enabled=true; set role authenticated;');
    env.VERCEL_ENV='preview';
    assert.equal((await route.POST(req())).status,403);
    delete env.VERCEL_ENV;
    const fields={id:'sixth-agency',name:'Sixth Agency',registration:'',kind:'recruiting',publish:true};
    assert.equal((await route.POST(post({...fields,approved:true}))).status,400);
    assert.equal((await route.POST(post({...fields,kind:['recruiting']}))).status,400);
    assert.equal((await route.POST(post({...fields,registration:undefined}))).status,400);
    assert.equal((await route.POST(req('all'))).status,400);
    assert.equal((await route.POST(req())).status,200);
    registeredId='unrelated-id';
    assert.equal((await route.POST(req())).status,503);
    registeredId=undefined;
    assert.equal((await route.POST(req())).status,200);
    assert.equal((await route.POST(req('sixth-agency','Changed'))).status,409);
    assert.equal((await route.POST(req('private-agency','Private',false))).status,200);
    await db.exec(`set test.subject='${staff}'`);
    assert.equal((await route.POST(req('unapproved'))).status,403);
    assert.equal((await route.GET(new Request('https://probashlink.com/api/admin/marketplace-agencies'))).status,403);
    await db.exec('reset role');
    assert.equal(await val('select count(*)::int from lead_routing.marketplace_registry_audit'),2);
    assert.deepEqual((await db.query("select approved,receiving from lead_routing.agency where id='sixth-agency'")).rows,[{approved:false,receiving:false}]);
    await db.exec(`insert into lead_routing.campaign_agency values('fixture','sixth-agency',true),('fixture','private-agency',true);
      insert into lead_routing.marketplace_service values('service-six','fixture','qatar','driving','পরীক্ষা','Fixture','reviewed fixture',now(),null),
      ('old-service','fixture','qatar','driving','পুরোনো','Expired','fixture',now()-interval '2 days',now()-interval '1 day');
      set role anon;`);
    const published=await catalog();
    assert.equal(published.agencies.length,6);
    assert.deepEqual(published.offerings.map(x=>[x.serviceId,x.agency]),[['service-six','sixth-agency']]);
    assert.ok(!JSON.stringify(published).includes('private-agency'));
    await assert.rejects(val('select count(*) from lead_routing.marketplace_member'),/permission denied/);
    await assert.rejects(val("select public.app_master_marketplace_agencies($1)",[org]),/permission denied/);
    await db.exec(`reset role; insert into auth.users values('${staff}',now(),null,null,false);
      insert into lead_routing.staff(agency,id,position,auth_user_id,membership_verified_until,active,suspended) values('sixth-agency','1',1,'${staff}',now()+interval '1 day',true,false);
      insert into lead_routing.marketplace_member values('sixth-agency','1','${staff}','staff',true,now()+interval '1 day');`);
    const scope = (agency,subject=staff) => val('select lead_routing.marketplace_member_role($1,$2,$3)',[agency,'1',subject]);
    assert.equal(await scope('sixth-agency'),'staff');
    assert.deepEqual((await db.query('select * from public.app_marketplace_my_agencies()')).rows,[{id:'sixth-agency',name:'Sixth Agency',role:'staff'}]);
    await assert.rejects(val('select * from public.app_marketplace_agency_team($1)',['sixth-agency']),/AGENCY_TEAM_ACCESS_DENIED/);
    await db.exec("update lead_routing.marketplace_member set role='manager'");
    assert.deepEqual((await db.query("select staff,member_role,assigned_open::int from public.app_marketplace_agency_team('sixth-agency')")).rows,[{staff:'1',member_role:'manager',assigned_open:0}]);
    await assert.rejects(val('select * from public.app_marketplace_agency_team($1)',['srp']),/AGENCY_TEAM_ACCESS_DENIED/);
    await db.exec("update lead_routing.staff set suspended=true");
    assert.equal((await db.query('select * from public.app_marketplace_my_agencies()')).rows.length,0);
    await db.exec("update lead_routing.staff set suspended=false");
    assert.equal(await scope('srp'),null);
    assert.equal(await scope('sixth-agency',master),null);
    await db.exec("update auth.users set banned_until=now()+interval '1 hour'");
    assert.equal(await scope('sixth-agency'),null);
    assert.equal((await db.query('select * from public.app_marketplace_my_agencies()')).rows.length,0);
    await db.exec("update auth.users set banned_until=null; update lead_routing.marketplace_member set verified_until=now()-interval '1 second'");
    assert.equal(await scope('sixth-agency'),null);
  } finally {await db.close();}
});

test('directory PATCH controls only the requested receiving rule, independently of reporting and broad writes', async (t) => {
  const env = {APP_ORIGIN:'http://localhost:3000',PROBASHLINK_DATABASE_MODE:'central',
    PROBASHLINK_CENTRAL_WRITES_ENABLED:'false',PROBASHLINK_AGENCY_INTAKE_WRITES_ENABLED:'true'};
  const intake = await loadRoute('src/lib/lead-routing/agency-intake-policy.ts',{
    '@/lib/security/preview-write-policy':{previewRuntime},'./communication-mode':communication,
  },env);
  const origins = await loadRoute('src/lib/security/workspace-origin.ts',{'./policy':{sameOrigin}},env);
  const ids = ['alislah','thawabet','srp','mahmuda','ayman'];
  const db = new PGlite();
  t.after(()=>db.close());
  await setupMarketplace(db);
  await db.exec(`create table public.ai_settings(key text,value text);
    create table ai_private.channels(account_id text,channel text,enabled boolean,verified_at timestamptz,webhook_verified_at timestamptz);
    create table ai_private.delivery_jobs(account_id text,channel text,peer text);`);
  for (const migration of ['20261120010000_marketplace_communication','20261120032000_marketplace_contact_consent',
    '20261120040000_marketplace_linked_replies','20261120235900_marketplace_communication_monitoring']) {
    await db.exec(await sql(migration+'.sql'));
  }
  const master=randomUUID(),org=randomUUID();
  await db.exec(`create or replace function app_private.master_identity(uuid,uuid) returns boolean language sql stable
    as $$select $1='${master}'::uuid and $2='${org}'::uuid$$;`);
  await db.query('insert into public.app_organizations(id,active) values($1,true)',[org]);
  await db.query('update lead_routing.master_read_control set organization_id=$1',[org]);
  await db.query('update lead_routing.agency set receiving=true where id=any($1)',[ids]);
  await db.exec(`set test.subject='${master}';set role authenticated;`);
  let permitted = true;
  const route = await loadRoute('src/app/api/admin/marketplace-agencies/route.ts',{
    '@/lib/lead-routing/communication-mode':{centralCommunicationEnabled:()=>communication.centralCommunicationEnabled(env)},
    '@/lib/lead-routing/agency-intake-policy':intake,'@/lib/security/workspace-origin':origins,
    '@/lib/security/access':errors,'@/lib/security/http':{privateHeaders:{},readJson:r=>r.json()},
    '@/lib/security/auth-config':{authConfiguration:async()=>({url:ref,preview:false})},
    '@/lib/security/owner-pilot':{ownerPilotOrigin:ref},
    '@/lib/security/master-owner':{requireMasterOwner:async()=>{
      if (!permitted) throw new AccessError(403,'MASTER_ACCESS_DENIED');
      return {organizationId:org,supabase:{rpc:async(name,args)=>{
        assert.equal(args.p_org,org);
        try {
          if (name==='app_master_marketplace_agencies')
            return {data:(await db.query('select public.app_master_marketplace_agencies($1) as data',[org])).rows[0].data};
          assert.equal(name,'app_master_distribution_rule');
          assert.equal(args.p_staff,null);
          const result=await db.query('select public.app_master_distribution_rule($1,$2,$3,$4,$5) as data',
            [org,args.p_agency,args.p_staff,args.p_expected,args.p_enabled]);
          return {data:result.rows[0].data};
        } catch (e) {return {error:{code:e.code}};}
      }}};
    }},
  },env);
  const url=env.APP_ORIGIN+'/api/admin/marketplace-agencies';
  const patch=(body,origin=env.APP_ORIGIN)=>route.PATCH(new Request(url,{method:'PATCH',
    headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)}));
  const read=async()=> (await (await route.GET(new Request(url))).json()).agencies;
  for (const agency of ids) {
    assert.deepEqual(await (await patch({agency,expected:true,enabled:false})).json(),{agency,receiving:false});
    assert.deepEqual((await read()).filter(row=>!row.receiving).map(row=>row.id),[agency]);
    assert.deepEqual(await (await patch({agency,expected:false,enabled:true})).json(),{agency,receiving:true});
  }
  const change={agency:'alislah',expected:true,enabled:false};
  assert.equal((await patch({...change,staff:'14'})).status,400);
  assert.equal((await patch({...change,expected:false})).status,409);
  assert.equal((await patch(change,'https://unrelated.invalid')).status,403);
  permitted=false;
  assert.equal((await patch(change)).status,403);
  permitted=true;
  // With an allowed application actor, the database still rejects a different subject.
  await db.exec(`set test.subject='${randomUUID()}';`);
  assert.equal((await patch(change)).status,403);
  await db.exec(`set test.subject='${master}';`);
  for (const [key,value] of [['VERCEL_ENV','preview'],['APP_ENV','isolated'],['APP_ENV','localqa'],
    ['UPGRADE_PREVIEW','true'],['PROBASHLINK_DASHBOARD_READ_MODE','central-read-only'],['PROBASHLINK_AGENCY_INTAKE_WRITES_ENABLED','false']]) {
    const original=env[key];env[key]=value;
    assert.equal((await patch(change)).status,403,key);
    if (original===undefined) delete env[key]; else env[key]=original;
  }
  delete env.PROBASHLINK_DATABASE_MODE;
  Object.assign(env,{NODE_ENV:'production',VERCEL_ENV:'production',APP_ENV:'production',
    PROBASHLINK_COMMUNICATION_MODE:'central',PROBASHLINK_COMMUNICATION_WRITES_ENABLED:'true',
    PROBASHLINK_DASHBOARD_READ_MODE:'central-read-only'});
  delete env.PROBASHLINK_AGENCY_INTAKE_WRITES_ENABLED;
  assert.equal((await patch(change)).status,403);
  env.PROBASHLINK_AGENCY_INTAKE_WRITES_ENABLED='true';
  assert.equal(intake.masterManagementReadOnly(env),true);
  assert.equal((await route.POST(new Request(url,{method:'POST',headers:{origin:env.APP_ORIGIN}}))).status,403);
  assert.equal((await patch(change)).status,200);
  assert.deepEqual((await read()).filter(row=>!row.receiving).map(row=>row.id),['alislah']);
  assert.equal((await patch({...change,expected:false,enabled:true})).status,200);
  for (const [key,value] of [['VERCEL_ENV','preview'],['NODE_ENV','development'],['APP_ENV','localqa'],
    ['APP_ENV','isolated'],['UPGRADE_PREVIEW','true'],['PROBASHLINK_COMMUNICATION_DEMO','true'],
    ['ROUTING_FIXTURE_DATABASE','fixture'],['PROBASHLINK_AGENCY_INTAKE_WRITES_ENABLED','false']]) {
    assert.equal(intake.agencyIntakeWritesEnabled({...env,[key]:value}),false,key);
  }
  assert.ok((await read()).every(row=>row.receiving));
});

test('Central assistant uses the selected inquiry, rechecks scope, and returns a handoff when context changes',async()=>{
  let state='assist', version='1', calls=0, changeAfter=false, denied=false;
  const rpc=async(name,params)=>{
    assert.equal(name,'app_marketplace_ai_context');assert.deepEqual(Object.values(params),['sixth-agency','21']);
    if(denied)return {error:{code:'42501'}};
    return {data:{state,version,agency:'sixth-agency',country:'qatar',work:'driving',service:'fixture-job',customer:'MUST_NOT_LEAVE',body:'MUST_NOT_LEAVE'}};
  };
  const env={PROBASHLINK_DATABASE_MODE:'central',PROBASHLINK_CENTRAL_AI_MODE:'draft',OPENAI_API_KEY:'fixture'};
  const route=await loadRoute('src/app/api/lead-routing/inbox/[company]/assistant/route.ts',{
    '@/lib/lead-routing/communication-mode':{centralCommunicationEnabled:()=>communication.centralCommunicationEnabled(env)},
    '@/lib/security/access':errors,'@/lib/security/auth-config':{authConfiguration:async()=>({url:ref})},
    '@/lib/security/http':{privateHeaders:{},readJson:req=>req.json()},
    '@/lib/security/workspace-origin':{workspaceSameOrigin:()=>true},'@/lib/security/owner-pilot':{ownerPilotOrigin:ref},
    '@/utils/supabase/server':{createServerSupabase:async()=>({rpc,auth:{getUser:async()=>({data:{user:{id:'fixture'}}})}})},
    '@/lib/ai-center/openai-wire':{responsesRequest:async(_key,prompt)=>{
      calls++;assert.deepEqual(JSON.parse(prompt.contents[0].parts[0].text),{country:'qatar',work:'driving',service:'fixture-job'});
      if(changeAfter)version='2';return {candidates:[{content:{parts:[{text:'Fixture draft.'}]}}]};
    }},
  },env);
  const post=(body={id:'21'})=>route.POST(new Request('https://probashlink.com/api/test',{method:'POST',body:JSON.stringify(body)}),{params:Promise.resolve({company:'sixth-agency'})});
  assert.equal((await post({id:'21',version:1})).status,400);
  assert.deepEqual(await (await post({id:'21',version:'0'})).json(),{state:'handoff'});
  assert.equal(calls,0);
  assert.deepEqual(await (await post()).json(),{state:'draft',draft:'Fixture draft.'});
  state='handoff'; assert.deepEqual(await (await post()).json(),{state:'handoff'});assert.equal(calls,1);
  state='assist';changeAfter=true;assert.deepEqual(await (await post({id:'21',version:'1'})).json(),{state:'handoff'});
  denied=true;assert.equal((await post()).status,403);assert.equal(calls,2);
});
