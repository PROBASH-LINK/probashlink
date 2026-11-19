import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const read = file => readFileSync(new URL('../../'+file,import.meta.url),'utf8');
const migration = read('supabase/migrations/20261120000954_central_passport_reader_reservation.sql');
const source = read('supabase/destination-migrations/srp/20261119023000_native_passport_reader_actions.sql');
const upload = source.match(/CREATE FUNCTION public\.app_passport_reader_upload\([\s\S]+?end \$function\$;/)[0];
const issuer='https://qxuxaymcsrjpzjserwzd.supabase.co/auth/v1';
const actor='f0000000-0000-4000-8000-000000000001';
const other='f0000000-0000-4000-8000-000000000002';
const key='f0000000-0000-4000-8000-000000000003';
const hash='3'.repeat(64);

test('Central upload reservations retain exact agency, bytes and actor, and verification requires a private backend role',async()=>{
  const db = new PGlite();
  const grant=async(company,role='Operations',iss=issuer,user=actor)=>{
    await db.query("select set_config('fixture.company',$1,false),set_config('fixture.role',$2,false),set_config('fixture.issuer',$3,false),set_config('fixture.user',$4,false)",[company,role,iss,user]);
  };
  const reserve=(company,request=key,checksum=hash)=>db.query("select public.probashlink_passport_reader_reserve($1,'passport','image/png',8,'fixture.png',$2,$3) as ticket",[company,request,checksum]);
  const verify=(company,ticket,sub=actor,checksum=hash)=>db.query("select public.probashlink_passport_reader_verify($1,$2,$3,$4,'image/png',8,$5) as verified",[company,sub,ticket.id,ticket.path,checksum]);
  try{
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema app_private; create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql as $$select current_setting('fixture.user')::uuid$$;
      create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('iss',current_setting('fixture.issuer'))$$;
      create function app_private.passport_reader_can_register(c text) returns jsonb language plpgsql as $$begin
        if c<>current_setting('fixture.company') then raise exception 'DENIED' using errcode='42501'; end if;
        return jsonb_build_object('company',c,'role',current_setting('fixture.role'));end$$;
      create table public.passport_reader_files(id uuid primary key,company text,actor_id uuid,kind text,path text unique,
        mime_type text,byte_size integer,file_name text,created_at timestamptz default now(),expires_at timestamptz default now()+interval '1 day',
        sha256 text,verified_at timestamptz,passport_id bigint);
      alter table public.passport_reader_files enable row level security;
      grant select,update on public.passport_reader_files to service_role;`);
    await db.query('insert into auth.users values($1),($2)',[actor,other]);await db.exec(upload);await db.exec(migration);
    const controls=(await db.query(`select relrowsecurity as rls,
      has_table_privilege('authenticated',oid,'select') as user_read,
      has_table_privilege('anon',oid,'select') as public_read
      from pg_class where oid='central_passport_reader_private.upload_requests'::regclass`)).rows[0];
    assert.deepEqual(controls,{rls:true,user_read:false,public_read:false});
    const companies=['thawabet','srp','mahmuda','ayman'];
    for(const [i,c] of companies.entries()){
      const request=key.slice(0,-1)+(4+i);
      await grant(c);await db.exec('set role authenticated');
      const ticket=(await reserve(c,request)).rows[0].ticket;
      assert.equal(ticket.company,c);assert.equal(ticket.path,[c,actor,ticket.id].join('/'));
      assert.deepEqual((await reserve(c,request)).rows[0].ticket,ticket);
      await assert.rejects(reserve(c,request,'4'.repeat(64)),/REQUEST_CONFLICT/);
      await assert.rejects(verify(c,ticket),/permission denied/);
      await db.exec('reset role; set role service_role');
      const before=await db.query('select sha256,verified_at from public.passport_reader_files where id=$1',[ticket.id]);
      assert.deepEqual(before.rows,[{sha256:null,verified_at:null}]);
      assert.equal((await verify(c,ticket,other)).rows[0].verified,false);
      assert.equal((await verify(c,ticket,actor,'9'.repeat(64))).rows[0].verified,false);
      assert.equal((await verify(c,ticket)).rows[0].verified,true);
      const stored=await db.query('select sha256,verified_at from public.passport_reader_files where id=$1',[ticket.id]);
      assert.equal(stored.rows[0].sha256,hash);assert.ok(stored.rows[0].verified_at);
      assert.equal((await verify(c,ticket)).rows[0].verified,true);
      assert.deepEqual((await db.query('select verified_at from public.passport_reader_files where id=$1',[ticket.id])).rows[0].verified_at,stored.rows[0].verified_at);
      await db.query('update public.passport_reader_files set passport_id=12 where id=$1',[ticket.id]);
      assert.equal((await verify(c,ticket)).rows[0].verified,false);
      await db.exec('reset role; set role authenticated');
      await assert.rejects(reserve(c,request),/PASSPORT_FILE_EXPIRED/);
      await db.exec('reset role');
    }
    await db.exec('set role authenticated');await grant('srp','Staff');await assert.rejects(reserve('srp'),/ACCESS_DENIED/);
    await grant('thawabet','Admin');await assert.rejects(reserve('thawabet'),/ACCESS_DENIED/);
    await grant('ayman','Admin','https://old.invalid/auth/v1');await assert.rejects(reserve('ayman'),/ACCESS_DENIED/);
    await grant('mahmuda');await assert.rejects(reserve('srp'),/DENIED/);
    await grant('alislah');await assert.rejects(reserve('alislah'),/ACCESS_DENIED/);
    await grant('srp');await db.exec('reset role;set role anon');await assert.rejects(reserve('srp'),/permission denied/);
  }finally{await db.close();}
});
