import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const OWNER='10000000-0000-4000-8000-000000000007';
const DELEGATE='10000000-0000-4000-8000-000000000008';
const OTHER='10000000-0000-4000-8000-000000000009';
const ORG='20000000-0000-4000-8000-000000000001';
const OTHER_ORG='20000000-0000-4000-8000-000000000002';

test('Master delegation core executes fail-closed in isolated PostgreSQL',async t=>{
 const db=new PGlite();t.after(()=>db.close());
 await db.exec(`
 CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role;
 CREATE SCHEMA auth;CREATE SCHEMA app_private;
 CREATE TABLE auth.users(id uuid PRIMARY KEY,banned_until timestamptz,email_confirmed_at timestamptz DEFAULT now(),deleted_at timestamptz,is_anonymous boolean DEFAULT false);
 CREATE TABLE public.app_organizations(id uuid PRIMARY KEY,active boolean);
 CREATE TABLE public.staff_list(id bigint PRIMARY KEY,role text,name text,username text);
 CREATE TABLE public.app_memberships(user_id uuid,organization_id uuid,legacy_table text,legacy_id text,portal text,permissions text[],active boolean,verified_at timestamptz,verified_by uuid);
 CREATE TABLE app_private.employee_deletions(company text,staff_id bigint);
 CREATE TABLE app_private.employee_transfers(company text,staff_id bigint);
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT jsonb_build_object('aal','aal1')$$;
 CREATE FUNCTION app_private.session_is_active() RETURNS boolean LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('test.session_active',true),'')::boolean$$;
 INSERT INTO auth.users(id) VALUES ('${OWNER}'),('${DELEGATE}'),('${OTHER}');
 INSERT INTO public.app_organizations VALUES ('${ORG}',true),('${OTHER_ORG}',true);
 INSERT INTO public.staff_list VALUES(7,'Admin','Original owner','owner'),(8,'Admin','Approved Master','delegate'),(9,'Admin','Other Admin','other');
 INSERT INTO public.app_memberships VALUES
 ('${OWNER}','${ORG}','staff_list','7','management',ARRAY['portal.management'],true,now(),'${OWNER}'),
 ('${DELEGATE}','${ORG}','staff_list','8','management',ARRAY['portal.management'],true,now(),'${OWNER}'),
 ('${OTHER}','${ORG}','staff_list','9','management',ARRAY['portal.management'],true,now(),'${OWNER}');
 `);
 const migration=readFileSync(new URL('../../supabase/migrations/202611180001_master_delegation.sql',import.meta.url),'utf8');
 const boundary=migration.indexOf('-- Reviewed, hash-guarded updates');
 assert.ok(boundary>0,'Core boundary must exist; patch compatibility is a separate verification');
 await db.exec(migration.slice(0,boundary)+'\nCOMMIT;');
 async function access(userId=DELEGATE,session='true',organization=ORG){
  await db.query("SELECT set_config('request.jwt.claim.sub',$1,false),set_config('test.session_active',$2,false)",[userId??'',session??'']);
  await db.exec('SET ROLE authenticated');
  try{return (await db.query('SELECT public.app_master_access($1) AS result',[organization])).rows[0].result;}
  finally{await db.exec('RESET ROLE');}
 }
 async function deniedAfter(sql){
  await db.exec('BEGIN');
  try{await db.exec(sql);assert.equal((await access()).master,false);}
  finally{await db.exec('ROLLBACK');}
 }
 await t.test('original owner remains Master and ordinary Admin has no implicit grant',async()=>{
  const owner=await access(OWNER);assert.equal(owner.master,true);assert.equal(owner.staffId,7);
  assert.equal((await access()).master,false);
  const count=(await db.query('SELECT count(*)::integer AS n FROM app_private.master_grants')).rows[0].n;assert.equal(count,0);
 });
 await db.query(`INSERT INTO app_private.master_grants(user_id,organization_id,staff_id,granted_by,reason) VALUES($1,$2,8,$3,'Explicit test-only owner delegation')`,[DELEGATE,ORG,OWNER]);
 await t.test('distinct approved Admin receives the exact full-Master identity',async()=>{
  const actual=await access();assert.deepEqual(actual,{master:true,userId:DELEGATE,organizationId:ORG,staffId:8});
  assert.equal((await access(OWNER)).master,true);
  assert.equal((await db.query('SELECT app_private.master_delegated_identity($1) AS yes',[DELEGATE])).rows[0].yes,true);
  assert.equal((await db.query('SELECT app_private.master_delegated_identity($1) AS yes',[OWNER])).rows[0].yes,false);
 });
 await t.test('company entry is caller-bound and identifies the real management staff without a company ID',async()=>{
  await access();
  await db.exec('SET ROLE authenticated');
  try{
   for(const company of ['thawabet','srp','mahmuda','ayman']){
    const result=(await db.query('SELECT public.app_master_company_access($1) AS result',[company])).rows[0].result;
    assert.deepEqual(result,{company,role:'owner',master:true,identityScope:'management',authUserId:DELEGATE,organizationId:ORG,staffId:8,name:'Approved Master',username:'delegate'});
    assert.equal(Object.hasOwn(result,'id'),false);
   }
   for(const company of [null,'alislah','unrecognized'])assert.equal((await db.query('SELECT public.app_master_company_access($1) AS result',[company])).rows[0].result,null);
  }finally{await db.exec('RESET ROLE');}
 });
 const cases=[
  ['revoked',`UPDATE app_private.master_grants SET active=false,revoked_at=now(),revoked_by='${OWNER}'`],
  ['expired',`UPDATE app_private.master_grants SET granted_at=now()-interval '2 days',expires_at=now()-interval '1 day'`],
  ['unconfirmed email',`UPDATE auth.users SET email_confirmed_at=NULL WHERE id='${DELEGATE}'`],
  ['soft-deleted Auth account',`UPDATE auth.users SET deleted_at=now() WHERE id='${DELEGATE}'`],
  ['anonymous Auth account',`UPDATE auth.users SET is_anonymous=true WHERE id='${DELEGATE}'`],
  ['missing actor username',`UPDATE public.staff_list SET username='' WHERE id=8`],
  ['banned Auth account',`UPDATE auth.users SET banned_until=now()+interval '1 day' WHERE id='${DELEGATE}'`],
  ['disabled organization',`UPDATE public.app_organizations SET active=false WHERE id='${ORG}'`],
  ['NULL organization state',`UPDATE public.app_organizations SET active=NULL WHERE id='${ORG}'`],
  ['non-Admin role',`UPDATE public.staff_list SET role='Staff' WHERE id=8`],
  ['missing staff row',`DELETE FROM public.staff_list WHERE id=8`],
  ['disabled membership',`UPDATE public.app_memberships SET active=false WHERE user_id='${DELEGATE}'`],
  ['unverified membership',`UPDATE public.app_memberships SET verified_at=NULL WHERE user_id='${DELEGATE}'`],
  ['missing verifier',`UPDATE public.app_memberships SET verified_by=NULL WHERE user_id='${DELEGATE}'`],
  ['missing portal permission',`UPDATE public.app_memberships SET permissions=ARRAY[]::text[] WHERE user_id='${DELEGATE}'`],
  ['wrong portal',`UPDATE public.app_memberships SET portal='ksa' WHERE user_id='${DELEGATE}'`],
  ['deleted employee',`INSERT INTO app_private.employee_deletions VALUES('alislah',8)`],
  ['transferred employee',`INSERT INTO app_private.employee_transfers VALUES('alislah',8)`],
  ['ambiguous user mapping',`INSERT INTO public.app_memberships SELECT user_id,'${OTHER_ORG}',legacy_table,legacy_id,portal,permissions,active,verified_at,verified_by FROM public.app_memberships WHERE user_id='${DELEGATE}'`],
  ['ambiguous reverse staff mapping',`UPDATE public.app_memberships SET legacy_id='8' WHERE user_id='${OTHER}'`],
 ];
 for(const [name,sql] of cases)await t.test(`${name} denies additional Master authority`,()=>deniedAfter(sql));
 await t.test('an ambiguous owner-plus-delegate alias cannot bypass company revocation',async()=>{
  await db.exec('BEGIN');
  try{
   await db.query(`INSERT INTO public.app_memberships(user_id,organization_id,legacy_table,legacy_id,portal,permissions,active,verified_at,verified_by) VALUES($1,$2,'staff_list','9','management',ARRAY['portal.management'],true,now(),$1)`,[OWNER,ORG]);
   await db.query(`INSERT INTO app_private.master_grants(user_id,organization_id,staff_id,granted_by,reason) VALUES($1,$2,9,$1,'Ambiguous owner mapping fixture')`,[OWNER,ORG]);
   assert.equal((await db.query('SELECT app_private.master_delegated_identity($1) AS delegated',[OWNER])).rows[0].delegated,false);
  }finally{await db.exec('ROLLBACK');}
 });
 await t.test('no session, NULL session, missing actor and wrong organization deny',async()=>{
  for(const session of ['false',null])assert.equal((await access(DELEGATE,session)).master,false);
  assert.equal((await access(null)).master,false);
  assert.equal((await access(DELEGATE,'true',OTHER_ORG)).master,false);
  assert.equal((await access(DELEGATE,'true',null)).master,false);
 });
 await t.test('private grants and predicates have no public browser or service-role write/execution ACL',async()=>{
  for(const role of ['anon','authenticated','service_role']){
   for(const table of ['app_private.master_grants','app_private.master_grant_audit']){
    for(const privilege of ['SELECT','INSERT','UPDATE','DELETE'])assert.equal((await db.query('SELECT has_table_privilege($1,$2,$3) AS allowed',[role,table,privilege])).rows[0].allowed,false);
   }
   for(const fn of ['app_private.master_identity(uuid,uuid)','app_private.master_delegated_identity(uuid)','app_private.audit_master_grant()','app_private.master_actor_profile(uuid)'])assert.equal((await db.query('SELECT has_function_privilege($1,$2,\'EXECUTE\') AS allowed',[role,fn])).rows[0].allowed,false);
   assert.equal((await db.query('SELECT has_function_privilege($1,\'public.app_master_access(uuid)\',\'EXECUTE\') AS allowed',[role])).rows[0].allowed,role==='authenticated');
   assert.equal((await db.query('SELECT has_function_privilege($1,\'public.app_master_company_access(text)\',\'EXECUTE\') AS allowed',[role])).rows[0].allowed,role==='authenticated');
   assert.equal((await db.query('SELECT has_function_privilege($1,\'app_private.master_current_delegated()\',\'EXECUTE\') AS allowed',[role])).rows[0].allowed,role==='authenticated');
  }
 });
 await t.test('owner cannot be rewritten into a delegate and grant writes leave an audit event',async()=>{
  await assert.rejects(db.query(`INSERT INTO app_private.master_grants(user_id,organization_id,staff_id,granted_by,reason) VALUES($1,$2,7,$1,'Forbidden owner alias fixture')`,[OWNER,ORG]),/check constraint/);
  const audit=(await db.query('SELECT operation,user_id,staff_id FROM app_private.master_grant_audit')).rows;assert.equal(audit.length,1);assert.equal(audit[0].operation,'INSERT');assert.equal(audit[0].user_id,DELEGATE);assert.equal(Number(audit[0].staff_id),8);
 });
 await t.test('production routing summary verifies the current Master in SQL, scopes counts and paginates without peer or content',async()=>{
  for(const name of ['202611180002_lead_routing_authority','202611180003_lead_delivery','202611180007_master_routing_overview']){
   await db.exec(readFileSync(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8'));
  }
  await db.exec("insert into lead_routing.agency(id,position) values('srp',1),('alislah',2);");
  await db.exec("insert into lead_routing.staff(agency,id,position,auth_user_id) values ('srp','S1',1,gen_random_uuid())");
  await db.exec("insert into lead_routing.conversation(account,peer_key) select '1316430438228100','synthetic-private-peer-'||i from generate_series(1,28) i");
  await db.exec("update lead_routing.conversation set agency='srp',staff='S1' where id<=27");
  async function overview(user=OWNER,org=ORG,agency=null,view='assignments',before=null,session='true'){
   await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('test.session_active',$2,false)",[user,session]);
   await db.exec('set role authenticated');
   try{return (await db.query("select public.app_master_routing_overview($1,$2,$3,$4) as result",[org,agency,view,before])).rows[0].result;}
   finally{await db.exec('reset role');}
  }
  await assert.rejects(overview(),/MASTER_ROUTING_DENIED/);
  await db.query('update lead_routing.master_read_control set organization_id=$1',[ORG]);
  for(const who of [OTHER,''])await assert.rejects(overview(who),/MASTER_ROUTING_DENIED/);
  await assert.rejects(overview(OWNER,OTHER_ORG),/MASTER_ROUTING_DENIED/);
  await assert.rejects(overview(OWNER,ORG,null,'assignments',null,'false'),/MASTER_ROUTING_DENIED/);
  assert.equal((await db.query("select has_function_privilege('anon','public.app_master_routing_overview(uuid,text,text,bigint)','EXECUTE') as permitted")).rows[0].permitted,false);
  assert.equal((await db.query("select has_function_privilege('service_role','public.app_master_routing_overview(uuid,text,text,bigint)','EXECUTE') as permitted")).rows[0].permitted,false);
  const first=await overview(DELEGATE,ORG,'srp');assert.equal(first.rows.length,25);assert.deepEqual(first.counts,{total:27,assigned:27,unassigned:0});assert.equal(first.next,'3');
  const second=await overview(OWNER,ORG,'srp','assignments',first.next);assert.equal(second.rows.length,2);assert.equal(second.next,null);
  assert.deepEqual((await overview(OWNER,ORG,'alislah')).rows,[]);
  assert.equal((await overview(OWNER,ORG,null,'unassigned')).rows[0].lead,'28');
  assert.equal((await overview(OWNER,ORG,'srp','history')).rows[0].state,'assign');
  assert.ok(!JSON.stringify(first).includes('synthetic-private-peer'));
  assert.deepEqual(Object.keys(first.rows[0]).sort(),['agency','failed','lead','pending','staff','state']);
  await db.query("update app_private.master_grants set active=false,revoked_at=now() where user_id=$1",[DELEGATE]);
  await assert.rejects(overview(DELEGATE),/MASTER_ROUTING_DENIED/);
 });
});
