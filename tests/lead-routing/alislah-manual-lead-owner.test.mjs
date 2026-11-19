import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';

const load=path=>readFile(new URL(path,import.meta.url),'utf8');
const name='20261120020200_alislah_manual_lead_owner.sql';
test('existing Master entrypoint assigns only current same-organization staff and verifies historical retries',async()=>{
  const db=new PGlite(),org=randomUUID(),other=randomUUID(),subject=randomUUID(),external=randomUUID();
  try{
    await db.exec(`CREATE SCHEMA auth;CREATE SCHEMA app_private;
      CREATE TABLE auth.users(id uuid PRIMARY KEY,deleted_at timestamptz,is_anonymous boolean DEFAULT false);
      CREATE TABLE public.app_organizations(id uuid PRIMARY KEY,active boolean DEFAULT true);
      CREATE TABLE public.app_memberships(organization_id uuid,legacy_id text,legacy_table text DEFAULT 'staff_list',active boolean DEFAULT true,
        verified_at timestamptz DEFAULT now(),portal text DEFAULT 'management',permissions text[] DEFAULT array['portal.management'],user_id uuid);
      CREATE TABLE public.staff_list(id bigint PRIMARY KEY, username text, on_ad boolean DEFAULT true);
      CREATE TABLE public.leads(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,name text,mobile text,city text,country text,
        target_country text,trade text,notes text,source text,assigned_to text,status text);
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS 'SELECT gen_random_uuid()';
      CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql AS $$ SELECT '{"aal":"aal1"}'::jsonb $$;
      CREATE FUNCTION app_private.session_is_active() RETURNS boolean LANGUAGE sql AS 'SELECT true';
      CREATE FUNCTION app_private.master_identity(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT $2='${org}'::uuid $$;
      CREATE FUNCTION app_private.employee_account_ready(uuid) RETURNS boolean LANGUAGE sql AS 'SELECT true';
      CREATE FUNCTION app_private.staff_assignment_eligible(text,bigint) RETURNS boolean LANGUAGE sql AS $$ SELECT $1='alislah' $$;
      CREATE FUNCTION app_private.staff_edit_lock() RETURNS void LANGUAGE sql AS 'SELECT pg_advisory_xact_lock(11001)';
      INSERT INTO public.staff_list(id,username) VALUES (1,'fixture'),(2,'other'),(3,'unbound');`);
    await db.query('INSERT INTO public.app_organizations(id) VALUES ($1),($2)',[org,other]);
    await db.query('INSERT INTO auth.users(id) VALUES($1),($2)',[subject,external]);
    await db.query("INSERT INTO public.app_memberships(organization_id,legacy_id,user_id) VALUES ($1,'1',$3),($2,'2',$4)",[org,other,subject,external]);
    await db.exec(await load('../fixtures/alislah-manual-lead-owner-source.sql'));
    const read=()=>db.query("SELECT md5(prosrc) AS hash,proacl::text,proconfig,prosecdef FROM pg_proc WHERE oid='public.app_owner_assign_live_lead(uuid,jsonb)'::regprocedure");
    const original=(await read()).rows;const forward=await load('../../supabase/migrations/'+name);
    await db.exec(forward);await db.exec(forward);
    const rpc=(organization,username,mobile='55500001001')=>db.query('SELECT public.app_owner_assign_live_lead($1,$2) AS result',
      [organization,JSON.stringify({name:'Fixture',mobile,staff_username:username})]);
    await assert.rejects(rpc(other,'other'),err=>err.code==='42501');
    for(const label of ['other','unbound']) await assert.rejects(rpc(org,label),/ASSIGNEE_NOT_AVAILABLE/);
    const once=(await rpc(org,'fixture')).rows[0].result;assert.equal(once.duplicate,false);
    const twice=(await rpc(org,'fixture')).rows[0].result;assert.equal(twice.duplicate,true);assert.equal(twice.id,once.id);
    await db.exec("UPDATE public.leads SET assigned_to=NULL");
    await assert.rejects(rpc(org,'fixture'),/LEAD_ALREADY_ASSIGNED/);
    await db.query('UPDATE auth.users SET deleted_at=now() WHERE id=$1',[subject]);
    await assert.rejects(rpc(org,'fixture','55500001002'),/ASSIGNEE_NOT_AVAILABLE/);
    assert.equal((await db.query('SELECT count(*)::int n FROM public.leads')).rows[0].n,1);
    const reverse=await load('../../supabase/rollbacks/'+name);await db.exec(reverse);await db.exec(reverse);
    assert.deepEqual((await read()).rows,original);
  } finally {await db.close();}
});
