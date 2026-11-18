import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

const refs={thawabet:'yuiwevtkskpnadgxshoz',srp:'ubeopzisaiymwguqchvm',mahmuda:'pkvklrqjievifymscozs',ayman:'xwrkcgiqbeksczvwqgux'};
const uid='e8750a64-b096-4eda-886c-aee4d370eae1';
for(const [company,ref] of Object.entries(refs)){
  test(company+' checks the native role, readiness and assigned passport before exposing a document',async()=>{
    const db=new PGlite();
    const sql=await readFile(new URL('../../supabase/destination-migrations/'+company+'/20261119023000_native_passport_reader_actions.sql',import.meta.url),'utf8');
    try{
      await db.exec(`create role anon;create role authenticated;create role service_role;
create schema auth;create schema app_private;create schema lead_inbox;create schema ${company}_private;
create table lead_inbox.installation(singleton boolean,agency text,project_ref text);
create function auth.uid() returns uuid language sql as $$select '${uid}'::uuid$$;
create table app_private.fixture(active boolean,ready boolean,role text,staff text,record bigint);
insert into app_private.fixture values(true,true,'operations','12',17);
create function public.company_business_binding(text) returns jsonb language sql as $$select jsonb_build_object('subject',auth.uid(),'company',$1,'project_ref','${ref}','company_role',role,'target_staff','12') from app_private.fixture$$;
create function app_private.session_is_active() returns boolean language sql as $$select active from app_private.fixture$$;
create function app_private.employee_account_ready(uuid) returns boolean language sql as $$select ready from app_private.fixture$$;
create function public.app_my_${company}_access() returns jsonb language sql as $$select jsonb_build_object('company','${company}','role',role,'id',staff) from app_private.fixture$$;
create function public.app_operations_passport_page(text,text,integer,text,text,text,bigint) returns jsonb language sql as $$select jsonb_build_object('company',$1,'passport',jsonb_build_object('id',record)) from app_private.fixture where record=$7$$;
create function ${company}_private.can_staff_record(uuid,text,text) returns boolean language sql as $$select record::text=$3 from app_private.fixture$$;
create table public.passport_reader_files(id uuid primary key,company text not null,actor_id uuid not null,kind text,path text unique,mime_type text,byte_size int,file_name text,created_at timestamptz default now(),expires_at timestamptz default now()+interval '1 hour',passport_id bigint);`);
      await assert.rejects(db.exec(sql),/WRONG_DESTINATION_PROJECT/);await db.exec('rollback');
      await db.query('insert into lead_inbox.installation values(true,$1,$2)',[company,ref]);await db.exec(sql);
      const rights=(await db.query("select count(*)::int n from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('app_private','public') and p.proname in ('app_passport_reader_actor','app_passport_reader_file','app_passport_reader_upload','passport_reader_can_read','passport_reader_can_register') and not has_function_privilege('authenticated',p.oid,'execute') and not has_function_privilege('anon',p.oid,'execute') and not has_function_privilege('service_role',p.oid,'execute')")).rows;
      assert.equal(rights[0].n,5);
      const actor=c=>db.query('select app_passport_reader_actor($1) actor',[c]);
      assert.equal((await actor(company)).rows[0].actor.role,'Operations');await assert.rejects(actor('alislah'),/DENIED/);
      const draft=(await db.query("select app_passport_reader_upload($1,'passport','application/pdf',17,'fixture.pdf') doc",[company])).rows[0].doc;
      const read=(registered)=>db.query('select app_passport_reader_file($1,$2,$3) doc',[company,draft.id,registered]);
      assert.equal((await read(false)).rows[0].doc.actor_id,uid);
      await db.exec("update public.passport_reader_files set passport_id=17");
      assert.equal((await read(true)).rows[0].doc.id,draft.id);
      await db.exec('update app_private.fixture set record=19');await assert.rejects(read(true),/REQUIRED/);
      await db.exec("update app_private.fixture set record=17, role='staff'");
      assert.equal((await read(true)).rows[0].doc.id,draft.id);
      await assert.rejects(db.query('select app_private.passport_reader_can_register($1)',[company]),/DENIED/);
      for(const setting of ["staff='13'","staff='12',active=false","active=true,ready=false"]){
        await db.exec('update app_private.fixture set '+setting);await assert.rejects(read(true),/DENIED/);
      }
    }finally{await db.close();}
  });
}
