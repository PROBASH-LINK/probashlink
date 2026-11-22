import assert from 'node:assert/strict';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';
import {fixtureBaseline,setup} from './central-marketplace-fixture.mjs';
import {stagingSql} from '../../scripts/lead-routing/official-meta-staging.mjs';

test('staging package refuses a missing baseline and rehearses transactional apply and pause',async()=>{
  const db=new PGlite();
  try{
    const apply=await stagingSql('apply-receive');
    await assert.rejects(db.exec(apply),/STAGING_BASELINE_REQUIRED/);
    await db.exec('rollback');
    const count=async sql=>Number(Object.values((await db.query(sql)).rows[0])[0]);
    assert.equal(await count("select count(*) from pg_class where relname='official_meta_revision'"),0);
    await setup(db);
    await db.exec('create table auth.sessions (id uuid primary key); create publication supabase_realtime');
    await db.exec(apply);
    assert.equal(await count(`select count(*) from pg_publication_tables where pubname='supabase_realtime'
      and schemaname='public' and tablename='official_meta_revision'`),1);
    assert.equal(await count(`select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relname='official_meta_revision' and c.relrowsecurity`),1);
    assert.equal(await count("select count(*) from pg_class where relname='official_meta_interaction'"),0);
    await db.exec(await stagingSql('pause-receive'));
    assert.equal(await count(`select count(*) from pg_publication_tables where pubname='supabase_realtime'
      and tablename='official_meta_revision'`),0);
    assert.equal(await count("select count(*) from pg_class where relname='official_meta_event'"),1);
  }finally{await db.close();}
});

test('blank local staging bootstrap preserves Supabase Auth and seeds two separate inquiry owners',async()=>{
  const db=new PGlite();
  try{
    const [authBootstrap]=await fixtureBaseline();
    await db.exec(authBootstrap.split('create schema app_private')[0]);
    await db.exec(`create table auth.users(id uuid primary key,confirmed_at timestamptz,is_anonymous boolean,deleted_at timestamptz,banned_until timestamptz);
      create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
      create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.subject',true),'')::uuid $$;
      create function auth.jwt() returns jsonb language sql as $$ select coalesce(nullif(current_setting('test.jwt',true),''),'{}')::jsonb $$;
      create publication supabase_realtime;`);
    const baseline=await stagingSql('baseline');
    await db.exec(baseline);
    await assert.rejects(db.exec(baseline),/FRESH_SUPABASE_FIXTURE_REQUIRED/);
    await db.exec(await stagingSql('apply'));
    const subjects=['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'];
    await db.query('insert into auth.users(id,confirmed_at,is_anonymous) values ($1,now(),false),($2,now(),false)',subjects);
    await db.exec(await stagingSql('seed',subjects));
    const {rows}=await db.query(`select c.agency,t.channel,s.auth_user_id as owner
      from lead_routing.official_meta_thread t join lead_routing.conversation c on c.id=t.inquiry
      join lead_routing.staff s on (s.agency,s.id)=(c.agency,c.staff) order by s.auth_user_id`);
    assert.deepEqual(rows,[{agency:'agency-six',channel:'whatsapp',owner:subjects[0]},
      {agency:'agency-seven',channel:'messenger',owner:subjects[1]}]);
    const sessions=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222'];
    for(const [index,subject] of subjects.entries()){
      await db.query('insert into auth.sessions(id,user_id) values ($1,$2)',[sessions[index],subject]);
      await db.transaction(async tx=>{
        await tx.query("select set_config('test.subject',$1,true),set_config('test.jwt',$2,true)",
          [subject,JSON.stringify({aal:'aal1',session_id:sessions[index]})]);
        await tx.exec('set local role authenticated');
        const own=index===0?'agency-six':'agency-seven',other=index===0?'agency-seven':'agency-six';
        assert.equal((await tx.query('select * from public.app_marketplace_staff_scope($1,null,null)',[own])).rows.length,1);
        assert.equal((await tx.query('select * from public.app_marketplace_staff_scope($1,null,null)',[other])).rows.length,0);
      });
    }
    await assert.rejects(stagingSql('seed',[subjects[0],subjects[0]]),/two different/);
  }finally{await db.close();}
});
