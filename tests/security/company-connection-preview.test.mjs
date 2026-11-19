import assert from 'node:assert/strict';
import test from 'node:test';
import {randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {publicAuthConfiguration} from '../../src/lib/security/public-auth-config.ts';
const load=(file,deps,extra={})=>{
 const src=readFileSync(new URL('../../'+file,import.meta.url),'utf8');
 const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mod={exports:{}};
 vm.runInNewContext(js,{exports:mod.exports,module:mod,require:k=>deps[k]??{},AbortSignal,URL,Request,Response,process:{env:{}},...extra});return mod.exports;
};
const registry=load('src/lib/companies/business-project.ts',{'../security/public-auth-config':{publicAuthConfiguration}});
const {localCompanyConnectionPreview,publicConnectionLanding,anonymousCompanyTransport}=load('src/lib/companies/connection-transport.ts',{
 './business-project':registry,'../security/workspace-origin':{workspaceHostMatches:r=>!r.headers.has('host')||r.headers.get('host')===new URL(r.url).host}
});
test('pre-auth transport probes only allowlisted loopback and the exact company public RPC',async()=>{
 const local=new Request('http://127.0.0.1:39841/api/preview/company-connection',{headers:{Host:'127.0.0.1:39841'}});
 const env={NODE_ENV:'development',APP_ENV:'isolated',APP_ORIGIN:'http://127.0.0.1:39841',COMPANY_CONNECTION_PREVIEW:'true'};
 assert.ok(localCompanyConnectionPreview(local,env));
 const normalized=new Request('http://localhost:39841/api/preview/company-connection',{headers:{Host:'127.0.0.1:39841'}});
 assert.ok(localCompanyConnectionPreview(normalized,env));
 for(const badHost of ['localhost:39841','evil.invalid','127.0.0.1:9631'])assert.equal(localCompanyConnectionPreview(new Request(normalized,{headers:{Host:badHost}}),env),false);
 assert.equal(localCompanyConnectionPreview(local,{...env,VERCEL_ENV:'production'}),false);
 assert.equal(localCompanyConnectionPreview(new Request(local,{headers:{'sec-fetch-site':'cross-site'}}),env),false);
 const outside={'host':'127.0.0.1:39841','sec-fetch-site':'cross-site','sec-fetch-mode':'navigate','sec-fetch-dest':'document'};
 const external=new Request(normalized,{headers:outside});
 assert.equal(localCompanyConnectionPreview(external,env),false);
 assert.equal(publicConnectionLanding(external,env),true);
 assert.equal(publicConnectionLanding(new Request(external,{method:'POST'}),env),false);
 for(const change of [{Origin:'https://other.invalid'},{'sec-fetch-dest':'iframe'},{'sec-fetch-mode':'cors'},{host:'localhost:39841'}]){
  assert.equal(publicConnectionLanding(new Request(normalized,{headers:{...outside,...change}}),env),false);
 }
 const apiKey='sb_publishable_' + randomBytes(18).toString('hex');
 for(const [company,ref] of Object.entries(registry.companyProjectRefs)){
  const vars={...env,[company.toUpperCase()+'_WORKSPACE_DATA_MODE']:'destination',[company.toUpperCase()+'_DATA_URL']:`https://${ref}.supabase.co`,[company.toUpperCase()+'_DATA_PUBLIC_KEY']:apiKey};
  const calls=[];
  const response=(status,body)=>async(url,init)=>{calls.push({url,init});return Response.json(body,{status});};
  assert.equal((await anonymousCompanyTransport(company,vars,response(401,{code:'42501',message:'permission denied for function company_business_binding'}))).state,'anonymous-denied');
  const rejected=await anonymousCompanyTransport(company,vars,response(401,{message:'Invalid API key'}));
  assert.equal(rejected.state,'unconfirmed');assert.equal(rejected.reason,'key-rejected');
  assert.equal((await anonymousCompanyTransport(company,vars,response(404,{code:'PGRST202'}))).state,'unconfirmed');
  assert.equal((await anonymousCompanyTransport(company,vars,response(200,{company}))).state,'unexpected-access');
  assert.equal(calls.length,4);assert.ok(calls.every(({url,init})=>url===`https://${ref}.supabase.co/rest/v1/rpc/company_business_binding`&&init.redirect==='error'&&!init.headers.Authorization&&init.headers.apikey===apiKey));
 }
});

const {PGlite}=await import('@electric-sql/pglite');
const {createHash}=await import('node:crypto');
const sha=text=>createHash('sha256').update(text).digest('hex');
const masterId='00000000-0000-4000-8000-000000000001',org='00000000-0000-4000-8000-000000000002',run='00000000-0000-4000-8000-000000000003';
const serviceSql=readFileSync(new URL('../../supabase/destination-migrations/202611190003_master_connection_review.sql',import.meta.url),'utf8');
test('real company journal test requires the exact Master, project, username, action, nonce and expiry; retry records one recognized activity',async()=>{
 const username='SyntheticMaster',expires='2099-01-01T00:00:00Z',readKey='a'.repeat(64),writeKey='b'.repeat(64);
 for(const [company,ref] of Object.entries(registry.companyProjectRefs)){
  const db=new PGlite();try{
   await db.exec(`create role anon;create role authenticated;create role service_role;
    create schema lead_inbox;create table lead_inbox.installation(singleton boolean,agency text,project_ref text);
    create schema ${company};create table ${company}.work_categories(id bigint);alter table ${company}.work_categories enable row level security;
    insert into ${company}.work_categories values(15),(16);create table ${company}.activity_logs(id bigint generated by default as identity primary key,
    username text not null,role text,action_type text not null,module text not null,details text,created_at timestamptz default now());
    alter table ${company}.activity_logs enable row level security;`);
   await db.query('insert into lead_inbox.installation values(true,$1,$2)',[company,ref]);
   await db.exec(serviceSql);
   const actorDigest=sha([company,masterId,org,'7'].join('|')),userDigest=sha(username);
   const proof=(action,key)=>sha([company,ref,actorDigest,userDigest,run,expires,action,key].join('|'));
   const opts={authorized_master:actorDigest,master_username_digest:userDigest,preview_run:run,preview_expires:expires,read_commitment:proof('read',readKey),write_commitment:proof('write',writeKey)};
   const authorize=opts=>db.exec(`create or replace function company_connection_private.authorized_review() returns jsonb language sql immutable set search_path='' as $$select '${JSON.stringify(opts)}'::jsonb$$;`);
   await authorize(opts);
   const query=async(write,key,replace={})=>{
    const p={company,ref,masterId,org,staff:'7',username,write,run:write?run:null,key,...replace};
    const result=await db.query('select public.company_master_connection_review($1,$2,$3,$4,$5,$6,$7,$8,$9) r',
     [p.company,p.ref,p.masterId,p.org,p.staff,p.username,p.write,p.run,p.key]);return result.rows[0].r;
   };
   await db.exec('set role anon');
   await assert.rejects(db.exec(`select * from ${company}.activity_logs`),e=>e.code==='42501');
   const first=await query(false,readKey);assert.deepEqual(first,{company,project:ref,run,categories:2,journalId:null});
   for(const overrides of [{org:masterId},{masterId:org},{staff:'99'},{username:'Other'},{ref:'unrelated'},{company:'alislah'},{run:org}]){
    await assert.rejects(query(true,writeKey,overrides),e=>e.code==='42501');
   }
   await assert.rejects(query(true,readKey),e=>e.code==='42501');
   await assert.rejects(query(false,writeKey),e=>e.code==='42501');
   const stored=await query(true,writeKey);assert.ok(stored.journalId>0);assert.deepEqual(await query(true,writeKey),stored);
   assert.deepEqual(await query(false,readKey),stored);
   await db.exec('reset role');
   assert.deepEqual((await db.query(`select count(*) as n from ${company}.activity_logs`)).rows,[{n:1}]);
   await db.exec(`create function ${company}.side_effect() returns trigger language plpgsql as $$begin raise exception 'UNEXPECTED_EFFECT';end$$;
    create trigger block_effect before insert on ${company}.activity_logs for each row execute function ${company}.side_effect();set role anon`);
   await assert.rejects(query(true,writeKey),e=>e.code==='55000');
   await db.exec('reset role');await authorize({...opts,preview_expires:'2020-01-01T00:00:00Z'});await db.exec('set role anon');
   await assert.rejects(query(false,readKey),e=>e.code==='42501');
  }finally{await db.close();}
 }
});

test('Master gateway derives Central identity and company role on server; preview keys never traverse business-database service paths',async()=>{
 const probes=[];
 const actual={user:{id:masterId},organizationId:org,masterStaffId:'7'},company='mahmuda',ref=registry.companyProjectRefs[company],origin='http://127.0.0.1:39841';
 let agencyRole='owner';const env={APP_ORIGIN:origin,MAHMUDA_MASTER_CONNECTION_READ_CAPABILITY:'a'.repeat(64),MAHMUDA_MASTER_CONNECTION_WRITE_CAPABILITY:'b'.repeat(64)};
 class AccessError extends Error{constructor(status,why){super(why);this.status=status;}}
 const compiled=load('src/lib/companies/master-connection-check.ts',{
  '@/lib/security/master-owner':{requireMasterOwner:async()=>actual},'@/lib/security/access':{AccessError},
  './access':{requireCompanyAccess:async()=>({company,user:actual.user,companyRole:agencyRole,profile:{username:'SyntheticMaster'}})},
  './business-project':{companyProjectRefs:registry.companyProjectRefs,businessProject:()=>({url:'https://'+ref+'.supabase.co',key:'sb_publishable_fixture'})},
  './connection-transport':{localCompanyConnectionPreview:()=>true},
 },{process:{env},fetch:async(url,init)=>{
  const p=JSON.parse(init.body);probes.push({url,init,p});
  return Response.json({company,project:ref,run,categories:2,journalId:p.p_record?43:null});
 }});
 const record=new Request(origin+'/api/preview/company-connection/'+company+'/master',{method:'POST',headers:{Origin:origin}});
 assert.equal((await compiled.masterConnectionCheck(record,company,run)).journalId,43);
 assert.ok(probes.every(({url,init,p})=>url==='https://'+ref+'.supabase.co/rest/v1/rpc/company_master_connection_review'&&init.headers.apikey==='sb_publishable_fixture'&&!init.headers.Authorization&&p.p_actor===masterId&&p.p_organization===org&&p.p_record&&p.p_expected_run===run));
 agencyRole='staff';await assert.rejects(compiled.masterConnectionCheck(record,company,run),e=>e.status===403);
 await assert.rejects(compiled.masterConnectionCheck(new Request(record,{headers:{Origin:'https://other.invalid'}}),company,run),e=>e.status===404);
 assert.equal(probes.length,1);
});
