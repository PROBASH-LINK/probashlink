import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const root=new URL('../../supabase/',import.meta.url),read=path=>readFileSync(new URL(path,root),'utf8');
const projects=JSON.parse(read('destination-migrations/connection-install-manifest.json')).projects;
const version='20261119022002_company_medical_delivery_candidates.sql';
const source=readFileSync(new URL('../fixtures/company-medical-delivery-catalog.sql',import.meta.url),'utf8');
for(const c of ['alislah',...Object.keys(projects)])test(c+' candidate list excludes other tenants before queue ordering, limit or a claim',async()=>{
 const db=new PGlite();
 try{
  await db.exec("CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth; CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql AS $$SELECT jsonb_build_object('role',current_setting('fixture.role',true))$$; CREATE SCHEMA lead_inbox; CREATE TABLE lead_inbox.installation(singleton boolean,agency text,project_ref text); CREATE SCHEMA central_services_private; CREATE TABLE central_services_private.company_config(company text PRIMARY KEY, feature_enabled bool, dispatch_enabled bool, notification_destination text,destination_version int); CREATE TABLE central_services_private.orders(id uuid PRIMARY KEY,company text,revision int); CREATE TABLE central_services_private.delivery_jobs(id uuid PRIMARY KEY,company text,order_id uuid,created_at timestamptz,state text,destination text,destination_version int,lease_until timestamptz); CREATE FUNCTION central_services_private.gate(central_services_private.orders,text) RETURNS text LANGUAGE sql AS $$SELECT 'OK'::text$$;");
  if(c!=='alislah')await db.query('INSERT INTO lead_inbox.installation VALUES(true,$1,$2)',[c,projects[c].projectRef]);
  const install=read(c==='alislah'?'migrations/'+version:'destination-migrations/'+c+'/'+version);
  await assert.rejects(db.exec(install),/DEPENDENCIES_NOT_READY/);await db.exec('ROLLBACK');
  await db.exec(source);await db.exec(install);await db.exec(install);
  const other=c==='alislah'?'srp':'alislah', own='8157a1f5-62ed-43aa-a123-ef20aa75a219',foreign='6a20e884-274a-4479-91d9-56c0664fc1b3';
  await db.query("INSERT INTO central_services_private.company_config VALUES($1,true,true,'fixture',1),($2,true,true,'fixture',1)",[c,other]);
  await db.query('INSERT INTO central_services_private.orders VALUES($1,$2,1),($3,$4,1)',[own,c,foreign,other]);
  await db.query("INSERT INTO central_services_private.delivery_jobs VALUES($1,$2,$1,'2026-11-19','queued','fixture',1,NULL),($3,$4,$3,'2026-11-10','queued','fixture',1,NULL),('96962493-b98c-428f-bb45-94c780c7d0c3',$2,$3,'2026-11-05','queued','fixture',1,NULL)",[own,c,foreign,other]);
  const next=async co=>(await db.query('SELECT public.company_medical_delivery_candidates($1,1) as jobs',[co])).rows[0].jobs;
  await assert.rejects(next(c),/SERVER_ONLY/);await db.exec("SET fixture.role='service_role'");
  assert.equal((await next(c))[0].jobId,own);assert.equal((await next(c))[0].company,c);await assert.rejects(next(other),/WRONG_DELIVERY_COMPANY/);
  assert.equal((await db.query("SELECT count(*)::int AS n FROM central_services_private.delivery_jobs WHERE state='queued'")).rows[0].n,3);
 }finally{await db.close();}
});
