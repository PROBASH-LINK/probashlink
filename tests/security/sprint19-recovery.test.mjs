import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {mkdir,mkdtemp,readFile,realpath,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import test from 'node:test';
import {pathToFileURL} from 'node:url';
import {promisify} from 'node:util';
import {restoreCapture,sealCapture} from '../../scripts/agency-recovery.mjs';
import {seedSprint18,signInWorkflow,leaderId,firstMemberId,workflowMigrations} from '../fixtures/sprint18-workflows.mjs';

const pgBin=process.env.PROBASH_TEST_PG_BIN,pgClient=process.env.PROBASH_TEST_PG_CLIENT;
const buckets=['passport_docs','payment_proofs','agent_docs','remote_docs','receipts','tickets'];
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const run=promisify(execFile);
const isolatedEnv={PATH:'/usr/bin:/bin',LC_ALL:'C',TZ:'UTC'};
function boundary(kind,checkpoint,files) {
  return {project:'synthetic-sprint19-'+kind,snapshot:checkpoint,entries:[...files].map(([path,bytes])=>({path,sha256:digest(bytes)}))};
}
async function state(client) {
  const one=async sql=>(await client.query(sql)).rows[0];
  return {
    controls:await one(`select (select count(*)::int from auth.users) users,
      (select count(*)::int from public.app_memberships) memberships,
      (select count(*)::int from app_private.s11_agency_grants) grants,
      (select count(*)::int from public.app_record_ownership) owners,
      (select count(*)::int from public.passport_list) applicants,
      (select count(*)::int from public.money_receipts) receipts,
      (select sum(amount)::text from public.money_receipts) amount,
      (select count(*)::int from app_private.s11_audit) access_evidence,
      (select count(*)::int from app_private.s18_history) workflow_evidence,
      (select count(*)::int from app_private.s18_tasks) tasks,
      (select count(*)::int from s19_rehearsal.versions) migration_pins`),
    definitions:(await client.query(`select p.proname,pg_get_function_identity_arguments(p.oid) args,md5(pg_get_functiondef(p.oid)) definition,
      p.prosecdef,p.proconfig,p.proacl::text grants from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='public' and p.proname ~ '^s1[1-8]_' order by 1,2`)).rows,
    guardedRelations:(await client.query(`select n.nspname,c.relname,c.relrowsecurity,c.relforcerowsecurity,c.relacl::text grants
      from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('auth','public','lead_routing','app_private')
      and c.relkind in ('r','p') order by 1,2`)).rows,
    policies:(await client.query(`select schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check from pg_policies order by 1,2,3`)).rows,
    migrationPins:(await client.query('select version,sha256 from s19_rehearsal.versions order by version')).rows,
    documents:(await client.query('select bucket,sha256 from s19_rehearsal.documents order by bucket')).rows,
  };
}

test('encrypted cold database and separate object archive restore into a second native PostgreSQL directory', {
  skip:!pgBin||!pgClient?'requires local native test PostgreSQL and pg client':false,
  timeout:120000,
},async t=>{
  const {default:{Client}}=await import(pathToFileURL(pgClient).href);
  const root=await mkdtemp('/tmp/s19rec-'),socket=join(root,'socket'),source=join(root,'source'),target=join(root,'restore');
  const password=randomBytes(24).toString('hex'),passwordFile=join(root,'init-password'),port=35439;
  const pg=(binary,args)=>run(join(pgBin,binary),args,{env:isolatedEnv,timeout:45000});
  let live=null,client=null;
  async function start(directory) {
    await pg('pg_ctl',['-D',directory,'-l',join(root,'server.log'),'-w','start']);live=directory;
    client=new Client({user:'postgres',database:'postgres',password,host:socket,port});
    await client.connect();
    assert.equal(await realpath((await client.query("select current_setting('data_directory') d")).rows[0].d),await realpath(directory));
  }
  async function stop() {
    if(client){await client.end();client=null;}
    if(live){await pg('pg_ctl',['-D',live,'-m','fast','-w','stop']);live=null;}
  }
  try{
    await mkdir(socket,{mode:0o700});
    await writeFile(passwordFile,password+'\n',{mode:0o600});
    await pg('initdb',['-D',source,'-U','postgres','--no-locale','--encoding=UTF8','--auth-host=reject','--auth-local=scram-sha-256','--pwfile='+passwordFile]);
    await rm(passwordFile);
    await writeFile(join(source,'postgresql.auto.conf'),`listen_addresses=''\nunix_socket_directories='${socket}'\nunix_socket_permissions=0700\nport=${port}\nstatement_timeout='15s'\n`,{mode:0o600});
    await start(source);
    const db={exec:sql=>client.query(sql),query:(...a)=>client.query(...a)};
    await seedSprint18(db);
    const migrations=new URL('../../supabase/migrations/',import.meta.url);
    await client.query(await readFile(new URL('20261123212403_sprint15_operations_transitions.sql',migrations),'utf8'));
    await signInWorkflow(db,leaderId);
    const command={action:'create',requestId:randomUUID(),confirmed:true,module:'internal',priority:'normal',
      assigneeId:firstMemberId,assigneeRole:'operations_staff'};
    await client.query("select public.s18_workflow_action('team_leader','alislah',$1::jsonb)",[JSON.stringify(command)]);
    await client.query('reset role');
    await client.query('create schema s19_rehearsal;create table s19_rehearsal.versions(version text primary key,sha256 text not null);create table s19_rehearsal.documents(bucket text primary key,sha256 text not null)');
    for(const name of workflowMigrations){
      await client.query('insert into s19_rehearsal.versions values($1,$2)',[name,digest(await readFile(new URL(name,migrations)))]);
    }
    const objects=new Map();
    for(const bucket of buckets){
      const bytes=Buffer.from('synthetic object for '+bucket);
      objects.set(bucket+'/example',bytes);
      await client.query('insert into s19_rehearsal.documents values($1,$2)',[bucket,digest(bytes)]);
    }
    const expected=await state(client);
    assert.equal(expected.definitions.length,39);assert.equal(expected.controls.workflow_evidence,1);
    for(const field of ['users','memberships','grants','owners','applicants','receipts','access_evidence'])assert.ok(expected.controls[field]>0);
    assert.ok(expected.guardedRelations.some(r=>r.relname==='s18_history'&&r.relrowsecurity));
    assert.ok(expected.policies.length>0);
    await stop();
    const archive=join(root,'fixture.tgz');await run('/usr/bin/tar',['-czf',archive,'-C',source,'.'],{env:isolatedEnv});
    const bytes=await readFile(archive),checkpoint=digest(bytes),dbFiles=new Map([['fixture.tgz',bytes]]);
    const dbManifest=boundary('database',checkpoint,dbFiles),objectManifest=boundary('objects',checkpoint,objects);
    const dbKey=randomBytes(32),objectKey=randomBytes(32),dbFile=join(root,'database.enc'),objectFile=join(root,'objects.enc');
    await writeFile(dbFile,sealCapture(dbManifest,dbFiles,dbKey),{mode:0o600});
    await writeFile(objectFile,sealCapture(objectManifest,objects,objectKey),{mode:0o600});
    await rm(archive);
    const encrypted=await readFile(dbFile),encryptedObjects=await readFile(objectFile);
    assert.throws(()=>restoreCapture(encrypted,dbManifest,objectKey));
    assert.throws(()=>restoreCapture(encryptedObjects.subarray(0,-1),objectManifest,objectKey));
    assert.throws(()=>sealCapture(objectManifest,new Map([...objects].slice(1)),objectKey));
    const restored=restoreCapture(encrypted,dbManifest,dbKey);
    await writeFile(archive,restored.get('fixture.tgz'),{mode:0o600});
    await mkdir(target,{mode:0o700});
    await run('/usr/bin/tar',['-xzf',archive,'-C',target],{env:isolatedEnv});
    await start(target);
    const observed=await state(client);
    assert.deepEqual(observed,expected);
    const restoredObjects=restoreCapture(encryptedObjects,objectManifest,objectKey);
    const restoredRoot=join(root,'recovered-objects');
    await mkdir(restoredRoot,{mode:0o700});
    for(const o of observed.documents){
      assert.ok(buckets.includes(o.bucket));
      const bucket=join(restoredRoot,o.bucket),file=join(bucket,'example');
      await mkdir(bucket,{mode:0o700});
      await writeFile(file,restoredObjects.get(o.bucket+'/example'),{mode:0o600,flag:'wx'});
      assert.equal(digest(await readFile(file)),o.sha256);
    }
    await signInWorkflow(db,leaderId);
    const tasks=(await client.query("select public.s18_workflow_read('team_leader','alislah','team',null,null,0,25,null) result")).rows[0].result;
    assert.equal(tasks.items.length,1);assert.equal(tasks.items[0].assigneeId,firstMemberId);
    await client.query('set role anon');
    await assert.rejects(client.query('select count(*) from app_private.s18_history'),{code:'42501'});
    t.diagnostic(JSON.stringify({synthetic:true,independentDirectory:true,databaseEncryption:'AES-256-GCM',restoredControls:observed.controls,
      rpcDefinitions:observed.definitions.length,policies:observed.policies.length,relations:observed.guardedRelations.length,objectBuckets:restoredObjects.size}));
  }finally{
    await stop();await rm(root,{recursive:true,force:true});
  }
});
