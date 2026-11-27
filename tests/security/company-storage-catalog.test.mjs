import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {PGlite} from '@electric-sql/pglite';
const projects=JSON.parse(readFileSync(new URL('../../supabase/destination-migrations/storage-buckets.json',import.meta.url),'utf8')).projects;
const script=fileURLToPath(new URL('../../scripts/company-business-schema/storage_catalog.py',import.meta.url));
test('private destination module buckets retain exact per-project restrictions while legacy buckets remain inventory only',()=>{
 let created=0,reused=0;
 for(const [co,p] of Object.entries(projects)){
  assert.equal(new Set(p.buckets.map(b=>b.id)).size,p.buckets.length);
  for(const b of p.buckets.filter(b=>b.state!=='retained')){
   assert.ok(b.moduleContract);assert.equal(b.public,false);
   if(b.state==='createdPrivate')created++;else{assert.equal(co,'srp');assert.equal(b.state,'existingPreparedPrivate');reused++;}
  }
 }
 assert.equal(created,52);assert.equal(reused,3);
});
test('read-only SQL catalog gate detects private bucket, RLS, policy and deployment drift without accessing an object path',async()=>{
 const company='thawabet',p=projects[company],sql=execFileSync(process.env.PROBASH_TEST_PYTHON || 'python3',[script,company],{encoding:'utf8'}),db=new PGlite();
 try{
  await db.exec('create schema storage;create schema lead_inbox;create table lead_inbox.installation(singleton boolean,agency text,project_ref text);create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(bucket_id text);alter table storage.objects enable row level security');
  await db.query('insert into lead_inbox.installation values(true,$1,$2)',[company,p.projectRef]);
  for(const b of p.buckets)await db.query('insert into storage.buckets values($1,$2,$3,$4,$5)',[b.id,b.name,b.public,b.byteLimit,b.allowedMimes]);
  const check=async()=>(await db.exec(sql))[1].rows[0];
  assert.equal((await check()).catalog_matches,true);
  await db.exec("update storage.buckets set public=true where id='passport-reader-private'");
  assert.equal((await check()).bucket_differences[0].issue,'config_changed');
  await db.exec("update storage.buckets set public=false where id='passport-reader-private';create policy fixture_policy on storage.objects for select using (false)");
  const policy=await check();assert.equal(policy.catalog_matches,false);assert.deepEqual(policy.changed_policy_names,['fixture_policy']);
  await db.exec("drop policy fixture_policy on storage.objects;insert into storage.objects values('passport-reader-private')");
  const diff=await check();assert.equal(diff.catalog_matches,true);assert.equal(diff.object_count_changes[0].observed,1);
  await db.exec("update lead_inbox.installation set project_ref='wrong'");assert.equal((await check()).catalog_matches,false);
  await db.exec('alter table storage.objects disable row level security');assert.equal((await check()).objects_rls,false);
 }finally{await db.close();}
});
