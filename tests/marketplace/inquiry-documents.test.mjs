import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {PGlite} from '@electric-sql/pglite';

const read=path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8');
const usr='00000000-0000-4000-8000-000000000001';
const central='https://qxuxaymcsrjpzjserwzd.supabase.co';
function definition(file,name){
 const sql=read('supabase/migrations/'+file+'.sql');
 const start=sql.indexOf('create function '+name+'(');
 assert.notEqual(start,-1);
 const end=sql.indexOf('$$;',start);assert.notEqual(end,-1);
 return sql.slice(start,end+3);
}
test('sixth agency documents use the same verified staff grant as the inbox, isolate same-customer inquiries and return only metadata',async()=>{
 const db=new PGlite();
 try{
  await db.exec(`create role authenticated;create role service_role;create role anon;create schema auth;create schema app_private;create schema lead_routing;
    create function auth.uid() returns uuid language sql as $$select '${usr}'::uuid$$;
    create function auth.jwt() returns jsonb language sql as $$select '{"aal":"aal2"}'::jsonb$$;
    create function app_private.session_is_active() returns boolean language sql as $$select true$$;
    create table auth.users(id uuid,confirmed_at timestamptz,deleted_at timestamptz,banned_until timestamptz,is_anonymous boolean);
    create table lead_routing.agency(id text primary key,approved boolean,connection_verified_until timestamptz);
    create table lead_routing.staff(agency text,id text,auth_user_id uuid,staff_role text,active boolean,suspended boolean,lead_permission boolean,membership_verified_until timestamptz);
    create table lead_routing.marketplace_member(agency text,staff text,subject uuid,role text,active boolean,verified_until timestamptz);
    create table lead_routing.conversation(id bigint,agency text,staff text,version bigint,peer_key text,closed_at timestamptz,account text default 'a');
    create table lead_routing.event(conversation bigint,account text,provider_event text);
    create table lead_routing.message(account text,provider_event text,occurred_at timestamptz,content jsonb);
    create function public.routing_my_scope(text,bigint,bigint) returns table(id text,agency text,staff text,version text)
      language sql as $$select null::text,null::text,null::text,null::text where false$$;
    insert into auth.users values('${usr}',now(),null,null,false);
    insert into lead_routing.agency values('agency-six',true,now()+interval '1 day'),('agency-seven',true,now()+interval '1 day');
    insert into lead_routing.staff values('agency-six','s1','${usr}','Staff',true,false,true,now()+interval '1 day');
    insert into lead_routing.marketplace_member values('agency-six','s1','${usr}','staff',true,now()+interval '1 day');
    insert into lead_routing.conversation values(1,'agency-six','s1',1,'same-peer',null),(2,'agency-seven','s1',1,'same-peer',null),(3,'agency-six','s2',1,'same-peer',null);
    insert into lead_routing.event values(1,'a','e'),(2,'a','f'),(3,'a','g'),(1,'a','h');
    insert into lead_routing.message values('a','e',now(),'{"type":"document","text":"private body","media":{"filename":"private-folder/receipt.pdf","id":"private-id","url":"private-url"}}'),
      ('a','f',now(),'{"type":"document","media":{"filename":"other-agency.pdf"}}'),('a','g',now(),'{"type":"document","media":{"filename":"other-staff.pdf"}}'),
      ('a','h',now(),'{"type":"text","text":"private body"}');`);
  await db.exec(definition('20261119232000_central_marketplace_catalog','lead_routing.marketplace_member_role'));
  await db.exec(definition('20261119233000_central_marketplace_inquiry_intake','public.app_marketplace_staff_scope'));
  await db.exec(read('supabase/migrations/20261119234000_marketplace_inquiry_documents.sql'));
  await db.exec('set role authenticated');
  class AccessError extends Error {constructor(status,code){super(code);this.status=status;}}
  const env={LEAD_ROUTING_STAFF_INBOX_ENABLED:'true',PROBASHLINK_DATABASE_MODE:'central'};
  let signedIn=true;
  const deps={
    '@/lib/security/access':{AccessError,accessFailure:e=>new Response(null,{status:e.status})},
    '@/lib/security/http':{privateHeaders:{'Cache-Control':'private, no-store'}},
    '@/lib/security/auth-config':{authConfiguration:async()=>({preview:false,url:central})},
    '@/lib/security/owner-pilot':{ownerPilotOrigin:central},
    '@/lib/security/workspace-origin':{workspaceReadOrigin:req=>new URL(req.url).origin==='https://unit.invalid'},
    '@/utils/supabase/server':{createServerSupabase:async()=>({auth:{getUser:async()=>({data:{user:signedIn?{id:usr}:null}})},
      rpc:async(name,args)=>{
        assert.equal(name,'app_marketplace_inquiry_documents');
        try {return {data:(await db.query('select public.app_marketplace_inquiry_documents($1,$2) doc',[args.p_agency,args.p_id])).rows[0].doc};}
        catch(error){return {error};}
      }})},
  };
  const out={exports:{}},js=ts.transpileModule(read('src/app/api/marketplace/inquiry-documents/route.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  vm.runInNewContext(js,{module:out,exports:out.exports,require:k=>{assert.ok(Object.hasOwn(deps,k));return deps[k];},URL,Date,Response,process:{env}});
  const get=(company,id)=>out.exports.GET(new Request('https://unit.invalid/api/marketplace/inquiry-documents?'+new URLSearchParams({company,id})));
  const own=await get('agency-six','1');assert.equal(own.status,200);assert.match(own.headers.get('Cache-Control'),/no-store/);
  const result=await own.json();assert.equal(result.inquiry,'1');assert.equal(result.agency,'agency-six');assert.equal(result.more,false);
  assert.deepEqual(result.documents.map(d=>Object.keys(d).sort()),[['filename','receivedAt']]);assert.equal(result.documents[0].filename,'receipt.pdf');
  for(const [c,id] of [['agency-seven','2'],['agency-six','2'],['agency-six','3']])assert.equal((await get(c,id)).status,403);
  await db.exec("reset role;update lead_routing.marketplace_member set verified_until=now()-interval '1 second';set role authenticated");
  assert.equal((await get('agency-six','1')).status,403);
  signedIn=false;assert.equal((await get('agency-six','1')).status,401);
  await db.exec('reset role;set role anon');
  await assert.rejects(db.query("select public.app_marketplace_inquiry_documents('agency-six',1)"),/permission denied/);
 } finally {await db.close();}
});
