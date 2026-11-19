import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import vm from 'node:vm';
import ts from 'typescript';

const refs={thawabet:'yuiwevtkskpnadgxshoz',srp:'ubeopzisaiymwguqchvm',mahmuda:'pkvklrqjievifymscozs',ayman:'xwrkcgiqbeksczvwqgux'};
const user='2b33aafd-23d1-4bee-8555-70f8bbaa0001';
const file='66870a80-5fe4-431a-bf41-70f8bbaa0002';
const key='5983ee0b-7eb8-48ba-8eb1-d18875da0003';
const origin='https://qxuxaymcsrjpzjserwzd.supabase.co';
const hash='1'.repeat(64);
const read=(path)=>readFile(new URL('../../'+path,import.meta.url),'utf8');
const source=await read('src/lib/passport-reader/storage-ticket.ts');
const loadedModule={exports:{}};
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
vm.runInNewContext(code,{exports:loadedModule.exports,module:loadedModule,URL,require:n=>({
  '@/lib/companies/business-project':{companyDataOrigin:c=>'https://'+refs[c]+'.supabase.co'},
  '@/lib/security/owner-pilot':{ownerPilotOrigin:origin},
  '@/lib/security/policy':{isUuid:x=>typeof x==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(x)},
  './registration-model':{PASSPORT_READER_BUCKET:'passport-reader-private'},
}[n])});
const validate=loadedModule.exports.passportUploadDestination;
test('the ticket, actor, company, bucket, project and object must agree before bytes leave the browser',()=>{
  for(const [company,ref] of Object.entries({alislah:'qxuxaymcsrjpzjserwzd',...refs})){
    const ticket='https://'+ref+'.supabase.co/storage/v1/object/upload/sign/passport-reader-private/'+company+'/'+user+'/'+file+'?token=fixture';
    assert.equal(validate(company,file,ticket,user),ticket);
    for(const wrong of [ticket.replace(ref,'another'),ticket.replace('passport-reader-private','receipts'),ticket.replace('/'+company+'/','/other/'),ticket.replace(user,key),ticket.replace(file,key),ticket+'&token=2',ticket+'#append']){
      assert.throws(()=>validate(company,file,wrong,user));
    }
  }
});
for(const [company,ref] of Object.entries(refs)){
  test(company+' reserves one native draft per subject and request, retains its checksum, fails closed on changes', async()=>{
    const db=new PGlite();
    const sql=await read('supabase/destination-migrations/'+company+'/20261119022500_passport_reader_reservation.sql');
    try{
      await db.exec(`create role anon;create role authenticated;create role service_role;
create schema auth;create schema lead_inbox;create schema app_private;create schema company_binding_private;
create table auth.users(id uuid primary key);insert into auth.users values('${user}');
create table lead_inbox.installation(singleton boolean,agency text,project_ref text);
create function auth.uid() returns uuid language sql as $$select '${user}'::uuid$$;
create table app_private.fixture_access(active boolean);insert into app_private.fixture_access values(true);
create function public.company_business_binding(text) returns jsonb language sql as $$select jsonb_build_object('company',$1,'subject',auth.uid(),'project_ref','${ref}')$$;
create function app_private.passport_reader_can_register(text) returns jsonb language plpgsql as $$begin
 if not exists(select from app_private.fixture_access where active) then raise exception 'DENIED' using errcode='42501'; end if;return jsonb_build_object('company',$1,'role','Operations');end$$;
create table passport_reader_files(id uuid primary key default gen_random_uuid(),company text,actor_id uuid,kind text,mime_type text,byte_size integer,file_name text,sha256 text,passport_id bigint,path text unique,verified_at timestamptz,expires_at timestamptz default now()+interval '1 day');
create function public.app_passport_reader_upload(text,text,text,integer,text) returns jsonb language plpgsql as $$declare f public.passport_reader_files%rowtype; fid uuid:=gen_random_uuid();begin
 insert into public.passport_reader_files(id,company,actor_id,kind,mime_type,byte_size,file_name,path) values(fid,$1,auth.uid(),$2,$3,$4,$5,$1||'/'||auth.uid()||'/'||fid) returning * into f;
 return jsonb_build_object('company',f.company,'id',f.id,'path',f.path);end$$;`);
      await assert.rejects(db.exec(sql),/WRONG_DESTINATION_PROJECT/);await db.exec('rollback;');
      await db.query('insert into lead_inbox.installation values(true,$1,$2)',[company,ref]);await db.exec(sql);
      const permissions=await db.query("select has_function_privilege('authenticated','public.app_passport_reader_reserve(text,text,text,integer,text,uuid,text)','execute') as exec");
      assert.equal(permissions.rows[0].exec,false);
      const reserve=(digest=hash)=>db.query('select app_passport_reader_reserve($1,$2,$3,$4,$5,$6,$7) as doc',[company,'photo','image/png',57,'fixture.png',key,digest]);
      assert.deepEqual((await reserve()).rows,(await reserve()).rows);
      await assert.rejects(reserve('2'.repeat(64)),/REQUEST_CONFLICT/);
      assert.deepEqual((await db.query('select count(*)::int as n,max(sha256) as digest from passport_reader_files')).rows,[{n:1,digest:hash}]);
      await db.exec("create function auth.role() returns text language sql as $$select current_setting('fixture.actor_role',true)$$;");
      await db.exec(await read('supabase/destination-migrations/'+company+'/20261119023520_reader_byte_verification.sql'));
      const draft=(await reserve()).rows[0].doc;
      const verify=(digest=hash,subject=user)=>db.query('select company_reader_verify_bytes($1,$2,$3,$4,$5,$6,$7) as ok',[company,subject,draft.id,draft.path,'image/png',57,digest]);
      await assert.rejects(verify(),/SERVICE_DENIED/);
      await db.exec("set fixture.actor_role='service_role'");
      assert.equal((await verify()).rows[0].ok,true);
      const stamp=(await db.query('select verified_at from passport_reader_files')).rows[0].verified_at;
      assert.equal((await verify()).rows[0].ok,true);
      assert.deepEqual((await db.query('select verified_at from passport_reader_files')).rows[0].verified_at,stamp);
      assert.equal((await verify('2'.repeat(64))).rows[0].ok,false);
      assert.equal((await verify(hash,key)).rows[0].ok,false);
      const verifyRole=await db.query("select has_function_privilege('authenticated','public.company_reader_verify_bytes(text,uuid,uuid,text,text,integer,text)','execute') as direct");
      assert.equal(verifyRole.rows[0].direct,false);
      await db.exec('update app_private.fixture_access set active=false');
      await assert.rejects(reserve(),/DENIED/);
      await db.exec('update app_private.fixture_access set active=true; update passport_reader_files set expires_at=now()');
      await assert.rejects(reserve(),/PASSPORT_FILE_EXPIRED/);
    }finally{await db.close();}
  });
}
