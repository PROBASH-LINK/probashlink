import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';

const agencies=['thawabet','srp','mahmuda','ayman'];
const load=path=>readFile(new URL(path,import.meta.url),'utf8');
const baseline=await load('../fixtures/central-company-lead-log-source.sql');
const migrationName='20261120020100_central_lead_log_actor.sql';
const apply=await load('../../supabase/migrations/'+migrationName);
const rollback=await load('../../supabase/rollbacks/'+migrationName);
const fingerprint=db=>db.query(`SELECT p.proname,md5(p.prosrc) AS hash,p.proacl::text AS grants,p.proconfig,p.prosecdef FROM pg_proc p
  WHERE p.pronamespace='public'::regnamespace AND (p.proname like '%company_lead_call_outcome' OR p.proname like '%company_followup_save') ORDER BY 1`);
async function setup(db) {
  await db.exec(`CREATE SCHEMA app_private;
    CREATE FUNCTION app_private.master_delegated_identity(uuid) RETURNS boolean LANGUAGE sql AS 'SELECT false';
    CREATE FUNCTION app_private.master_actor_profile(uuid) RETURNS jsonb LANGUAGE sql AS 'SELECT NULL::jsonb';`);
  for(const a of agencies){
    const p=a+'_private', prefix=a==='thawabet'?'':a+'_';
    await db.exec(`CREATE SCHEMA ${a};CREATE SCHEMA ${p};
      CREATE TABLE ${a}.staff_list(id bigint PRIMARY KEY,username text);
      CREATE TABLE ${p}.memberships(auth_user_id uuid PRIMARY KEY,staff_id bigint,active boolean DEFAULT true);
      CREATE TABLE ${a}.leads(id bigint PRIMARY KEY,next_followup_date text,status text,target_country text);
      CREATE TABLE ${p}.chat_requests(request_id uuid PRIMARY KEY,actor_id uuid,action text,input jsonb,result jsonb);
      CREATE TABLE ${p}.lead_call_logs(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,lead_id bigint,staff_username text,actor_id uuid,
        request_id uuid UNIQUE,duration_seconds integer,call_status text,note text,next_followup_date date,country text,visit_date date,created_at timestamptz DEFAULT now());
      CREATE TABLE ${p}.lead_details(lead_id bigint PRIMARY KEY,visit_date date,updated_at timestamptz);
      CREATE FUNCTION ${p}.staff_username(uuid) RETURNS text LANGUAGE sql AS
        'SELECT s.username FROM ${a}.staff_list s JOIN ${p}.memberships m ON m.staff_id=s.id WHERE m.auth_user_id=$1 AND active';
      CREATE FUNCTION ${p}.require_staff_record(uuid,text,text) RETURNS void LANGUAGE plpgsql AS $f$
        BEGIN IF NOT EXISTS(SELECT FROM ${p}.memberships WHERE auth_user_id=$1 AND active) THEN RAISE insufficient_privilege;END IF;END $f$;
      INSERT INTO ${a}.leads VALUES (1,NULL,'New','Test');`);
    // Actual Central source bodies differ by tenant prefix and optimistic-conflict SQLSTATE.
    const ddl=baseline.replaceAll('public.company_', 'public.'+prefix+'company_').replaceAll('thawabet',a);
    await db.exec(a==='ayman'||a==='mahmuda'?ddl.replaceAll('40001','PT409'):ddl);
    await db.exec(`REVOKE ALL ON FUNCTION ${prefix}company_followup_save(uuid,uuid,jsonb), ${prefix}company_lead_call_outcome(uuid,uuid,jsonb) FROM PUBLIC;`);
  }
}

test('eight agency call/feedback RPCs retain authorization, audit the real caller, reject unresolvable authors and deduplicate retries',async()=>{
  const db=new PGlite();
  try {
    await setup(db);const before=(await fingerprint(db)).rows;
    await db.exec(apply);await db.exec(apply);
    const after=(await fingerprint(db)).rows;
    assert.deepEqual(before.map(({hash,...r})=>r),after.map(({hash,...r})=>r));
    for(const a of agencies){
      const p=a+'_private',prefix=a==='thawabet'?'':a+'_';
      const actor=randomUUID(),other=randomUUID(),missing=randomUUID();
      await db.query(`INSERT INTO ${a}.staff_list VALUES (1,'fixture-actor')`);
      await db.query(`INSERT INTO ${p}.memberships(auth_user_id,staff_id) VALUES ($1,1),($2,NULL)`,[actor,missing]);
      for(const action of ['lead_call_outcome','followup_save']){
        const fn=prefix+'company_'+action;
        const latest=(await db.query(`SELECT max(id)::int AS id FROM ${p}.lead_call_logs`)).rows[0].id;
        const body={lead_id:1,action:'feedback',call_status:'No Answer',expected_log_id:latest,expected_status:'New',expected_date:null};
        const rpc=(subject,requestId,data)=> db.query(`SELECT ${fn}($1,$2,$3) AS result`,[subject,requestId,JSON.stringify(data)]);
        const key=randomUUID();
        await assert.rejects(rpc(other,key,body),err=>err.code==='42501');
        await assert.rejects(rpc(missing,key,body),err=>err.code==='42501' && err.message==='STAFF_IDENTITY_NOT_VERIFIED');
        const first=(await rpc(actor,key,body)).rows[0].result;
        assert.equal(first.company,a);assert.equal(first.success,true);
        assert.deepEqual((await rpc(actor,key,body)).rows[0].result,first);
        await assert.rejects(rpc(actor,key,{...body,note:'changed'}),err=>['40001','PT409'].includes(err.code));
      }
      const logs=(await db.query(`SELECT actor_id,staff_username FROM ${p}.lead_call_logs`)).rows;
      assert.deepEqual(logs,[{actor_id:actor,staff_username:'fixture-actor'},{actor_id:actor,staff_username:'fixture-actor'}]);
      assert.equal((await db.query(`SELECT count(*)::int n FROM ${p}.chat_requests`)).rows[0].n,2);
    }
    await db.exec(rollback);await db.exec(rollback);
    assert.deepEqual((await fingerprint(db)).rows,before);
  } finally {await db.close();}
});
