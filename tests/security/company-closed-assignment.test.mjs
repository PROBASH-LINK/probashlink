import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
for(const [co,ref] of [['mahmuda','pkvklrqjievifymscozs'],['ayman','xwrkcgiqbeksczvwqgux']]){
 test(co+' prepares source-compatible intake and single-owner structures with no enabled public intake or outbound side effect',async()=>{
  const db=new PGlite();
  const sql=name=>readFileSync(new URL('../../supabase/destination-migrations/'+co+'/'+name,import.meta.url),'utf8');
  try{
   await db.exec(`create role anon;create role authenticated;create role service_role;create schema ai_private;create schema lead_inbox;create schema ${co};create schema ${co}_private;
    create table lead_inbox.installation(singleton boolean,agency text,project_ref text);
    create table ${co}_private.website_intake_requests(request_id uuid,payload_hash text,conversation_id uuid,message_id uuid);
    create table ${co}_private.conversations(id uuid,lead_id bigint,assigned_staff text,assignment_issue text,channel text,account_id text);
    create table ${co}_private.messages(id uuid);create table ${co}_private.memberships(auth_user_id uuid);
    create table ${co}.leads(id bigint);create table ${co}.staff_list(id bigint);`);
   await db.query('insert into lead_inbox.installation values(true,$1,$2)',[co,ref]);
   const pure=sql('20261118184958_company_scalar_helpers.sql').match(/EXECUTE \$install\$(CREATE FUNCTION ai_private\.customer_chat_phone[\s\S]*?)\$install\$/)[1];
   await db.exec(pure);await db.exec(sql('20261119020000_owned_website_intake.sql'));
   await db.exec(sql('20261119021900_closed_native_website_intake.sql'));
   const count=await db.query("select (select count(*) from ai_private.customer_chat_config)::int configs,(select count(*) from ai_private.customer_chat_alerts)::int alerts,(select count(*) from ai_private.customer_chat_assignment_audit)::int audits,(select count(*) from pg_constraint where conname='physical_company_only')::int checks");
   assert.deepEqual(count.rows,[{configs:0,alerts:0,audits:0,checks:8}]);
   const sig='public.app_'+co+'_website_intake(uuid,text,text,text,text,boolean,text)';
   for(const role of ['anon','authenticated','service_role']){
    assert.equal((await db.query("select has_function_privilege($1,$2,'execute') ok",[role,sig])).rows[0].ok,false);
    const grants=await db.query("select p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='ai_private' and p.proname<>'customer_chat_phone' and has_function_privilege($1,p.oid,'execute')",[role]);assert.equal(grants.rows.length,0);
   }
   assert.equal((await db.query('select ai_private.customer_chat_active($1) ok',[co])).rows[0].ok,false);
   await assert.rejects(db.query('insert into ai_private.customer_chat_config(company) values($1)',[co==='mahmuda'?'ayman':'mahmuda']),e=>e.code==='23514');
   await db.query("insert into ai_private.customer_chat_config(company,enabled) values($1,false)",[co]);
   await db.exec('set role service_role');const args=[ref,co,crypto.randomUUID(),'a'.repeat(64),'fixture','fixture','fixture',true,'inquiry'];
   await assert.rejects(db.query('select public.company_owned_website_intake($1,$2,$3,$4,$5,$6,$7,$8,$9)',args),/WEBSITE_NATIVE_INTAKE_NOT_READY/);
  }finally{await db.close();}
 });
}
