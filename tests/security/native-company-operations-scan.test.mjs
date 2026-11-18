import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import test from 'node:test';
import {prepare,projects,read,subject,version as operations} from '../fixtures/native-operations-project.mjs';

const source=JSON.parse(readFileSync(new URL('../fixtures/native-operations-source-triggers.json',import.meta.url),'utf8'));
const scan='20261119023550_native_operations_scan.sql';
const canonical='20261119023551_native_operations_canonical_links.sql';
const file1='f09645ea-bbc1-45a5-aa04-dac70dad6441';
const file2='af712760-ad3f-4465-8c85-3b77c5da61e2';
const file3='2082e76f-3dc2-49f9-b453-2079b1bb30a2';
const file4='80851e1f-199d-4640-9296-b04b1f77d4d3';
const key='fbd3d14c-edc5-48b6-826c-774edb689773';

async function prepareDocuments(db,c) {
  await db.exec(`
    CREATE SCHEMA central_services_private;
    CREATE SCHEMA company_binding_private;
    CREATE SCHEMA storage;
    CREATE TABLE storage.buckets(id text,public boolean);
    INSERT INTO storage.buckets VALUES('passport-reader-private',false);
    CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$SELECT current_user::text$$;
    CREATE TABLE central_services_private.orders(id bigint,company text,passport_id bigint,passport_no text,service text,is_current bool);
    CREATE TABLE central_services_private.company_config(company text,enforcement_enabled boolean);
    CREATE TABLE public.passport_reader_files(id uuid PRIMARY KEY, company text NOT NULL, actor_id uuid NOT NULL, kind text NOT NULL, path text NOT NULL,
      passport_id bigint, verified_at timestamptz, sha256 text, file_name text, byte_size int, mime_type text, expires_at timestamptz,created_at timestamptz default now());
    CREATE TABLE app_private.passport_reader_pending(transaction_id bigint,actor_id uuid,company text,passport_no text,passport_file uuid,photo_file uuid);
    CREATE TABLE ${c}.staff_commissions(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,passport_id bigint,staff_name text,amount numeric,status text,admin text);
    CREATE TABLE ${c}_private.finance_passports(passport_id bigint,base_amount numeric,cancelled_at timestamptz);
    CREATE FUNCTION ${c}_private.finance_sync(bigint,uuid) RETURNS void LANGUAGE sql AS $$SELECT$$;
    ALTER TABLE ${c}_private.finance_settings ADD COLUMN activated_at timestamptz;
    ALTER TABLE ${c}.passport_list ALTER COLUMN country SET DEFAULT 'Saudi Arabia';
    ALTER TABLE ${c}.passport_list ADD COLUMN whatsapp_no text, ADD COLUMN category text, ADD COLUMN amount numeric,ADD COLUMN due numeric,ADD COLUMN paid numeric,ADD COLUMN medical_fee text,ADD COLUMN admin text;
    CREATE SEQUENCE ${c}.fixture_id START WITH 4;
    ALTER TABLE ${c}.passport_list ALTER COLUMN id SET DEFAULT nextval('${c}.fixture_id');
    CREATE FUNCTION app_private.staff_edit_lock() RETURNS void LANGUAGE sql AS $$SELECT$$;
    CREATE FUNCTION app_private.staff_edit_aliases(text,bigint) RETURNS text[] LANGUAGE sql AS $$SELECT app_private.operations_local_staff_aliases($1,$2)$$;
    CREATE FUNCTION public.app_my_${c}_access() RETURNS jsonb LANGUAGE sql AS $$SELECT jsonb_build_object('company','${c}','id',current_setting('fixture.staff'),'role',current_setting('fixture.role'))$$;
  `);
  // THAWABET's existing access function is also named app_my_thawabet_access.
  await db.exec(read(c+'/20261119023000_native_passport_reader_actions.sql'));
  await db.exec(read(c+'/20261119022500_passport_reader_reservation.sql'));
  await db.exec(read(c+'/20261119023520_reader_byte_verification.sql'));
  for(const {routine,definition} of source.triggers[c]){
    await db.exec(source.routines[routine]+';');
    await db.exec(definition+';');
  }
  await db.exec(read(c+'/'+scan));
  await db.exec(read(c+'/'+scan));
  const checks=(await db.query(read(c+'/verify/'+scan))).rows;
  assert.equal(checks.length,6); assert.ok(checks.every(x=>x.verified));
  await db.exec(read(c+'/'+canonical));
  await db.exec(read(c+'/'+canonical));
  const historical=(await db.query(read(c+'/verify/'+canonical))).rows;
  assert.equal(historical.length,2); assert.ok(historical.every(row=>row.verified));
  // Document delivery has its own byte read-back tests. These fixtures stand for completed byte-verification metadata.
  for(const file of [file1,file2,file3,file4]){
    await db.query(`INSERT INTO public.passport_reader_files VALUES($1::uuid,$2::text,$3::uuid,'passport',$2::text||'/'||$3::uuid::text||'/'||$1::uuid::text,
      NULL,now(),repeat('a',64),'fixture.jpg',1024,'image/jpeg',now()+interval '1 hour',now())`,[file,c,subject]);
  }
}
for (const [c,{projectRef}] of Object.entries(projects)){
 test(c+' correctly attaches one verified private file with genuine source triggers, rejects foreign/stale/reused files, and preserves retry',async()=>{
  const db=new PGlite();
  try{
    await prepare(db,c,projectRef); await db.exec(read(c+'/'+operations)); await prepareDocuments(db,c);
    const rpc=async(s,args)=>(await db.query('SELECT '+s+' AS value',args)).rows[0].value;
    const page=async(id)=>(await rpc("public.app_operations_passport_page($1,'record',0,'','All','',$2)",[c,id])).passport;
    const attach=(co,id,file,version)=>rpc('public.app_operations_passport_attach($1,$2,$3,$4)',[co,id,file,version]);
    const caps=()=>rpc('public.app_operations_attachment_capabilities($1)',[c]);
    assert.deepEqual(await caps(),{company:c,scan:false,registration:false});
    const original=(await page(1)).editVersion;
    await assert.rejects(attach('alislah',1,file1,original),/OPERATIONS_ACCESS_DENIED/);
    await assert.rejects(attach(c,1,file1,'0'.repeat(32)),/RECORD_CHANGED/);
    await db.query('UPDATE public.passport_reader_files SET verified_at=NULL WHERE id=$1',[file1]);
    await assert.rejects(attach(c,1,file1,original),/PASSPORT_FILE_REQUIRED/);
    await db.query("UPDATE public.passport_reader_files SET verified_at=now(),path='foreign-path' WHERE id=$1",[file1]);
    await assert.rejects(attach(c,1,file1,original),/PASSPORT_FILE_REQUIRED/);
    await db.query("UPDATE public.passport_reader_files SET path=company||'/'||actor_id::text||'/'||id::text WHERE id=$1",[file1]);
    await db.exec("SET fixture.ready='false'");
    await assert.rejects(attach(c,1,file1,original),/OPERATIONS_ACCESS_DENIED/);
    await db.exec("SET fixture.ready='true'");
    const saved=await attach(c,1,file1,original);
    assert.equal(saved.document,'/api/passport-reader/document/'+file1+'.jpg?company='+c);
    const stored=await page(1);
    assert.equal(stored.editVersion,saved.editVersion); assert.equal(stored.passport_scan,saved.document);
    assert.deepEqual(await attach(c,1,file1,original),saved);
    const setSavedLink=link=>db.query('UPDATE '+c+'.passport_list SET passport_scan=$1 WHERE id=1',[link]);
    await setSavedLink('https://probashlink.com'+saved.document);
    assert.equal((await page(1)).passport_scan,saved.document);
    assert.equal((await attach(c,1,file1,original)).document,saved.document);
    for(const link of ['http://probashlink.com'+saved.document,'https://probashlink.com.example.invalid'+saved.document,'https://probashlink.com'+saved.document+'&extra=1','https://probashlink.com'+saved.document.replace(file1,file2)]){
      await setSavedLink(link);
      assert.equal(Object.hasOwn(await page(1),'passport_scan'),false);
      await assert.rejects(attach(c,1,file1,original),/RECORD_CHANGED/);
    }
    await setSavedLink('https://probashlink.com'+saved.document);
    await db.exec('UPDATE '+c+'_private.memberships SET active=false');
    await assert.rejects(page(1),/OPERATIONS_ACCESS_DENIED/);
    await db.exec('UPDATE '+c+'_private.memberships SET active=true');
    await setSavedLink(saved.document);
    await assert.rejects(attach(c,2,file1,(await page(2)).editVersion),/PASSPORT_FILE_REQUIRED/);
    assert.equal((await db.query('SELECT count(*)::int n FROM app_private.operations_work_audit')).rows[0].n,1);
    await db.query("UPDATE public.passport_reader_files SET sha256=NULL WHERE id=$1",[file1]);
    assert.equal(Object.hasOwn(await page(1),'passport_scan'),false);
    await db.query("UPDATE public.passport_reader_files SET sha256=repeat('a',64) WHERE id=$1",[file1]);
    const input={name:'Sample Scan',passport_no:'TEST444',mobile:'0123456789',category:'Welder',rateType:'Normal',staffId:'8',date:'2020-01-01'};
    const register=(token,data,file)=>rpc('public.app_operations_register_with_scan($1,$2,$3,$4)',[c,token,JSON.stringify(data),file]);
    if(c==='thawabet'){
      await assert.rejects(register(key,input,file1),/PASSPORT_FILE_REQUIRED/);
      assert.equal((await db.query("SELECT count(*)::int n FROM thawabet.passport_list WHERE passport_no='TEST444'")).rows[0].n,0);
      assert.equal((await db.query('SELECT count(*)::int n FROM thawabet.staff_commissions')).rows[0].n,0);
      const created=await register(key,input,file2);
      assert.equal(created.fileId,file2);assert.equal((await page(created.id)).passport_scan,created.document);
      assert.deepEqual(await register(key,input,file2),created);
      await assert.rejects(rpc('public.app_operations_register_passport($1,$2,$3)',[c,key,JSON.stringify(input)]),/REQUEST_CONFLICT/);
      await assert.rejects(register(key,input,file3),/REQUEST_CONFLICT/);
      assert.equal((await db.query('SELECT count(*)::int n FROM thawabet.staff_commissions')).rows[0].n,1);
      const plain='eb4e8866-3b99-4a6d-9100-3afe8841e847';
      const plainInput={...input,passport_no:'TEST555'};
      await rpc('public.app_operations_register_passport($1,$2,$3)',[c,plain,JSON.stringify(plainInput)]);
      await assert.rejects(register(plain,plainInput,file3),/REQUEST_CONFLICT/);
      await db.query("INSERT INTO central_services_private.company_config VALUES($1,true)",[c]);
      await assert.rejects(register('6d2df3dc-84b9-4adc-8b13-0f8d975d0ffb',{...input,passport_no:'TEST666'},file4),/MEDICAL_INTAKE_REQUIRED/);
    }else{
      await assert.rejects(register(key,input,file2),/NATIVE_OPERATIONS_SAVE_UNAVAILABLE/);
      assert.equal((await db.query('SELECT count(*)::int n FROM app_private.operations_registration_scans')).rows[0].n,0);
    }
    for(const user of ['anon','authenticated','service_role']){
      await db.exec('SET ROLE '+user);await assert.rejects(attach(c,1,file1,original),/permission denied/);await db.exec('RESET ROLE');
    }
    // Only this disposable DB simulates reviewed end-user EXECUTE. No package grants any business actions.
    for(const name of ['app_passport_reader_actor(text)','app_passport_reader_reserve(text,text,text,integer,text,uuid,text)',
      'app_passport_reader_file(text,uuid,boolean)','app_operations_passport_page(text,text,integer,text,text,text,bigint)',
      'app_operations_passport_attach(text,bigint,uuid,text)','app_operations_register_with_scan(text,uuid,jsonb,uuid)',
      'app_operations_registration_options(text)','app_operations_attachment_capabilities(text)']){
      await db.exec('GRANT EXECUTE ON FUNCTION public.'+name+' TO authenticated');
    }
    await db.exec('SET ROLE authenticated');
    assert.deepEqual(await caps(),{company:c,scan:true,registration:false});
    await db.exec('RESET ROLE');
    if(c==='thawabet'){
      await db.query('UPDATE central_services_private.company_config SET enforcement_enabled=false WHERE company=$1',[c]);
      assert.deepEqual(await caps(),{company:c,scan:true,registration:true});
    }
    await db.exec("UPDATE storage.buckets SET public=true");
    assert.deepEqual(await caps(),{company:c,scan:false,registration:false});
  }finally{await db.close();}
 });
}
