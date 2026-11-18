import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';

const text=path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8');
const name='202611190002_mahmuda_readiness_message_count.sql';
const apply=text('supabase/migrations/'+name),rollback=text('supabase/rollbacks/'+name);
const before='8576e65c841e2b59577707a586a71011',after='d381b9653a2535ffed1e742d253036e2';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');

async function fixture(db){
 await db.exec(`create role service_role;create role authenticated;create role anon;
  create schema auth;create schema app_private;create schema mahmuda_private;create schema mahmuda;create schema fixture;
  create table auth.users(id uuid primary key,banned_until timestamptz);
  create table mahmuda_private.memberships(auth_user_id uuid primary key, staff_id integer,access_role text,active boolean,verified_at timestamptz,verified_by uuid);
  create table mahmuda.staff_list(id integer primary key, username text);
  create table mahmuda.passport_list(id bigint,staff text);
  create table mahmuda.leads(id bigint primary key,assigned_to text);
  create table mahmuda_private.conversations(id uuid primary key,assigned_staff text,lead_id bigint,archived boolean);
  create table mahmuda_private.messages(conversation_id uuid);
  create table mahmuda_private.staff_group_messages(id integer);
  create table mahmuda_private.ai_knowledge(approval_status text);
  create table mahmuda_private.ai_settings(key text,value jsonb);
  create table mahmuda_private.channel_accounts(channel text,enabled boolean,verified_at timestamptz);
  create sequence fixture.role_reads;
  create function app_private.master_delegated_identity(actor uuid) returns boolean language plpgsql as $$
   begin perform nextval('fixture.role_reads'); return actor='${id(7)}'::uuid; end;$$;
  create function app_private.operations_staff_aliases(text,integer) returns text[] language sql as
   $$select case when $2=5 then array['team'] else array['different operator'] end$$;
  create function app_private.staff_edit_aliases(text,integer) returns text[] language sql as $$select array['team']$$;
  create function mahmuda_private.staff_username(uuid) returns text language sql as $$
   select s.username from mahmuda_private.memberships m join mahmuda.staff_list s on s.id=m.staff_id where m.auth_user_id=$1$$;
  create function mahmuda_private.visible_conversations(uuid) returns setof uuid language sql as $$
   select id from mahmuda_private.conversations where not archived$$;
  insert into mahmuda.leads values(1,'team'),(2,'another');
  insert into mahmuda_private.staff_group_messages values(3),(4);
  insert into mahmuda_private.ai_knowledge values('approved'),('draft');
  insert into mahmuda_private.ai_settings values('enabled','true'::jsonb);
  insert into mahmuda_private.channel_accounts values('whatsapp',true,now()),('messenger',false,null);`);
 for(const [i,role] of ['owner','admin','staff','hr','operations','operations'].entries()){
  const uid=id(i+1);
  await db.query('insert into auth.users values ($1,null)',[uid]);
  await db.query("insert into mahmuda.staff_list values($1,'team')",[i+1]);
  await db.query('insert into mahmuda_private.memberships values($1,$2,$3,true,now(),$1)',[uid,i+1,role]);
 }
 const rows=[['team',null,false,4],['team',1,true,2],['team',2,false,3],['another',null,false,1],['team',99,false,1]];
 for(const [i,[username,lead,archived,n]] of rows.entries()){
  await db.query('insert into mahmuda_private.conversations values($1,$2,$3,$4)',[id(i+30),username,lead,archived]);
  await db.query('insert into mahmuda_private.messages select $1 from generate_series(1,$2::integer)',[id(i+30),n]);
 }
 await db.query('insert into mahmuda_private.messages values($1),(null)',[id(80)]);
 await db.exec(text('tests/fixtures/mahmuda-readiness-original.sql'));
 await db.exec(`revoke all on function public.mahmuda_company_messaging_readiness(uuid) from public,anon,authenticated,service_role;
  grant execute on function public.mahmuda_company_messaging_readiness(uuid) to service_role;`);
}
const metadata=async db=>(await db.query(`select md5(pg_get_functiondef(oid)) hash,proacl::text acl,pg_get_userbyid(proowner) owner,provolatile,
 oid::text as oid from pg_proc where oid='public.mahmuda_company_messaging_readiness(uuid)'::regprocedure`)).rows[0];
const report=async(db,user)=>(await db.query('select public.mahmuda_company_messaging_readiness($1::uuid) body',[id(user)])).rows[0].body;

test('MAHMUDA readiness preserves the full result, role scopes, ACL, archived, orphan and NULL message semantics',async()=>{
 const db=new PGlite();
 try{
  await fixture(db);
  const initial=await metadata(db); assert.equal(initial.hash,before);
  const previous=[];
  for(let user=1;user<=7;user++)previous.push(await report(db,user));
  assert.deepEqual(previous.map(row=>row.messages),[13,13,6,6,6,0,13]);
  assert.deepEqual(previous[0],{company:'mahmuda',messages:13,conversations:4,groupMessages:2,approvedKnowledge:1,aiEnabled:true,channels:[
   {channel:'messenger',enabled:false,verified:false},{channel:'whatsapp',enabled:true,verified:true}]});
  await db.exec(apply);
  assert.deepEqual(await metadata(db),{...initial,hash:after});
  await db.exec('set role service_role');
  for(let user=1;user<=7;user++)assert.deepEqual(await report(db,user),previous[user-1]);
  await assert.rejects(report(db,8),e=>e.code==='42501');
  for(const role of ['anon','authenticated']){
   await db.exec('reset role;set role '+role);await assert.rejects(report(db,1),e=>e.code==='42501');
  }
  await db.exec('reset role');
  await db.query('update mahmuda_private.memberships set active=false where auth_user_id=$1',[id(3)]);
  await assert.rejects(report(db,3),e=>e.code==='42501');
  await db.exec('delete from mahmuda_private.messages;delete from mahmuda_private.channel_accounts;delete from mahmuda_private.ai_settings');
  for(const user of [1,4,5,6,7]){
   const body=await report(db,user);assert.equal(body.messages,0);assert.equal(body.channels,null);assert.equal(body.aiEnabled,false);
  }
  await db.exec(rollback);assert.deepEqual(await metadata(db),initial);
 }finally{await db.close();}
});

test('delegated Master computes all 5136 messages while role lookups stay constant; helper drift stops the migration',async()=>{
 const db=new PGlite();
 try{
  await fixture(db);
  await db.exec("insert into mahmuda_private.messages select null from generate_series(1,5123)");
  const measured=async()=>{
   await db.exec("alter sequence fixture.role_reads restart with 1");
   const body=await report(db,7);
   const {last_value}= (await db.query('select last_value from fixture.role_reads')).rows[0];
   return {body,roleReads:Number(last_value)};
  };
  const old=await measured();
  assert.equal(old.body.messages,5136);assert.ok(old.roleReads>=5136);
  await db.exec(apply);const revised=await measured();assert.deepEqual(revised.body,old.body);
  assert.equal(revised.roleReads,2);
  await db.exec(rollback);
  await db.exec(`create or replace function mahmuda_private.can_staff_record(p_actor uuid,p_kind text,p_id text)
    returns boolean language sql stable security definer set search_path='' as $$select false$$;`);
  await assert.rejects(db.exec(apply),e=>e.message==='MAHMUDA_READINESS_DEFINITION_OR_ACL_CHANGED');
  await db.exec('rollback');assert.equal((await metadata(db)).hash,before);
 }finally{await db.close();}
});

test('migration replay verifies the installed definition, helpers and ACL and leaves the catalog row untouched',async()=>{
 const db=new PGlite();
 try{
  await fixture(db);
  await db.exec(apply);
  const identity=await metadata(db);
  const body=await report(db,7);
  const catalogVersion=async()=>(await db.query("select ctid::text v from pg_proc where oid='public.mahmuda_company_messaging_readiness(uuid)'::regprocedure")).rows[0].v;
  const originalVersion=await catalogVersion();
  await db.exec(apply);
  assert.deepEqual(await metadata(db),identity);
  assert.equal(await catalogVersion(),originalVersion);
  assert.deepEqual(await report(db,7),body);
  await db.exec('grant execute on function public.mahmuda_company_messaging_readiness(uuid) to authenticated');
  await assert.rejects(db.exec(apply),e=>e.message==='MAHMUDA_READINESS_DEFINITION_OR_ACL_CHANGED');
  await db.exec('rollback; revoke execute on function public.mahmuda_company_messaging_readiness(uuid) from authenticated');
  await db.exec(`create or replace function mahmuda_private.can_staff_record(p_actor uuid,p_kind text,p_id text)
   returns boolean language sql stable security definer set search_path='' as $$select false$$;`);
  await assert.rejects(db.exec(apply),e=>e.message==='MAHMUDA_READINESS_DEFINITION_OR_ACL_CHANGED');
  await db.exec('rollback');
  assert.deepEqual(await metadata(db),identity);
 }finally{await db.close();}
});
