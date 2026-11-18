import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';
const supabase=new URL('../../supabase/',import.meta.url);
const read=p=>readFileSync(new URL(p,supabase),'utf8');
const projects=JSON.parse(read('destination-migrations/connection-install-manifest.json')).projects;
const version='20261119022001_company_medical_payment_list.sql';
const historical=readFileSync(new URL('../fixtures/company-medical-list-catalog.sql',import.meta.url),'utf8');
for(const company of ['alislah',...Object.keys(projects)]) {
 test(company+' medical queue uses its own company, existing Master gate and cursor',async()=>{
  const db=new PGlite();
  try {
   const install=read(company==='alislah'?'migrations/'+version:'destination-migrations/'+company+'/'+version);
   await db.exec("CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA app_private; CREATE SCHEMA auth; CREATE SCHEMA medical_payments_private; CREATE SCHEMA lead_inbox; CREATE TABLE lead_inbox.installation(singleton boolean,agency text,project_ref text);");
   if(company!=='alislah')await db.query('INSERT INTO lead_inbox.installation VALUES(true,$1,$2)',[company,projects[company].projectRef]);
   await db.exec("CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT '0fd9d898-1803-4ce4-80a0-af967ddfaa70'::uuid$$; CREATE FUNCTION app_private.session_is_active() RETURNS boolean LANGUAGE sql AS $$SELECT true$$; CREATE FUNCTION app_private.employee_account_ready(uuid) RETURNS boolean LANGUAGE sql AS $$SELECT true$$; CREATE FUNCTION app_private.master_staff_owner() RETURNS void LANGUAGE plpgsql AS $$BEGIN IF current_setting('fixture.verified_master',true) IS DISTINCT FROM 'yes' THEN RAISE insufficient_privilege; END IF; END$$;");
   await db.exec("CREATE FUNCTION public.company_business_binding(text) RETURNS jsonb LANGUAGE sql AS $$SELECT jsonb_build_object('company',agency,'project_ref',project_ref,'subject',auth.uid(),'identity_scope','management','company_role','owner') FROM lead_inbox.installation WHERE singleton AND agency=$1$$;");
   await db.exec("CREATE TABLE medical_payments_private.payments(id uuid PRIMARY KEY,company text,passport_id bigint,amount_minor bigint,currency text,state text,revision int,reference text,receipt_number text,created_at timestamptz,submitted_at timestamptz,completed_at timestamptz,candidate_name text,passport_no text,phone text,proof_id uuid,photo_file uuid,slip_language text,created_by uuid); CREATE TABLE medical_payments_private.enrollments(company text,passport_id bigint,created_by uuid); CREATE TABLE medical_payments_private.proofs(id uuid,payment_id uuid,company text,actor_id uuid); CREATE FUNCTION medical_payments_private.actor_name(text,uuid) RETURNS text LANGUAGE sql AS $$SELECT null::text$$;");
   await assert.rejects(db.exec(install),/NOT_READY/);await db.exec('ROLLBACK');
   await db.exec(historical);
   await db.exec(install);await db.exec(install);
   const st='2026-11-19T02:00:00.000987Z';
   const own='6b3338d8-d9d4-4ac8-9e3f-eacdd797adf5',other='56af293c-4c2e-4fa9-b173-232d4d184a15';
   await db.query("INSERT INTO medical_payments_private.payments(id,company,state,created_at,amount_minor) VALUES($1,$2,'pending',$3,4500),($4,$5,'pending',$3,9300)",[own,company,st,other,company==='alislah'?'srp':'alislah']);
   const call=(co,cursor=null)=>db.query("SELECT public.app_medical_payment_company_list($1,'pending',$2::jsonb) AS page",[co,cursor?JSON.stringify(cursor):null]);
   await assert.rejects(call(company),/MASTER_ACCESS_DENIED/);
   await db.exec("SET fixture.verified_master='yes'");
   const {page}=(await call(company)).rows[0];assert.equal(page.company,company);assert.equal(page.payments.length,1);assert.equal(page.payments[0].id,own);assert.equal(page.payments[0].amountMinor,4500);
   await assert.rejects(call(company==='alislah'?'srp':'alislah'),/MASTER_ACCESS_DENIED/);
   assert.equal((await call(company,{company,id:own,createdAt:st})).rows[0].page.payments.length,0);
   await assert.rejects(call(company,{id:own,createdAt:st}),/INVALID_PAYMENT_INPUT/);
   const {anon,authorized}=(await db.query("SELECT has_function_privilege('anon','public.app_medical_payment_company_list(text,text,jsonb)','EXECUTE') anon, has_function_privilege('authenticated','public.app_medical_payment_company_list(text,text,jsonb)','EXECUTE') authorized")).rows[0];
   assert.equal(anon,false);assert.equal(authorized,true);
  }finally{await db.close();}
 });
}
