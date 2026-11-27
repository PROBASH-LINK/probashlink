// Disposable PG17. Unix socket on POSIX, loopback with a unique SCRAM password on Windows.
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';

import {join} from 'node:path';
import {existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {createServer} from 'node:net';
import {pathToFileURL} from 'node:url';
import {generate,referenceDatabase} from '../../scripts/lead-routing/build-database-readiness.mjs';

// SHA-256 of each approved SQL stage, in application order.
const stageFingerprints=[
  ['routing-storage','0d1b875f28f7ce41277c05ffd3af220346e95a127f6501a23ed6985b3d036932'],
  ['work-storage','f69443f51e0fbd6d43c88e915727367da4107f24de10fb13e544f5f324307be0'],
  ['ledger','b3bd091d72f1e7e891f5f9d8b7ac5e2fbc3ecc61a43f963bf914c1e486e6d0b5'],
  ['failure-fields','ac429eb56973b51549c5b2ae6bb2fa56620f0204650604f1236ec4739a5d787b'],
  ['failures','b539c182f6666bfc2ac72fe204c05c46a7c0ce3cf31283e381b0b19df5923bec'],
  ['report-fields','722e4c6fc535f22ddda59a0ad68841d9e7421c4e727dd517596cf72762fef52a'],
];
async function reviewedStages(){
  // Derive the SQL from the canonical schema in a separate in-memory database.
  const {db}=await referenceDatabase();
  try{
    const stages=new Map();
    for(const [name,fingerprint] of stageFingerprints){
      const sql=await generate(db,name,{repair:true});
      assert.equal(createHash('sha256').update(sql).digest('hex'),fingerprint,name+' differs from the approved SQL');
      stages.set(name,sql);
    }
    return stages;
  }finally{await db.close();}
}
const official=['20261120023546_official_whatsapp_ai_dispatch_guard','20261120023618_whatsapp_cloud_receipt_evidence',
  '20261120023835_official_whatsapp_takeover_and_preferences','20261120023950_official_whatsapp_inquiry_templates',
  '20261120024052_whatsapp_delivery_monitoring','20261120024404_official_whatsapp_reassigned_takeover',
  '20261120105117_marketplace_wa_processing_recovery','20261120110500_marketplace_wa_ingress_recovery'];
export async function fixtureHostedPins(db,sql){
      // Only fixture equivalents of previously fingerprinted hosted authorities.
      const tuples=[...sql.matchAll(/(\(select jsonb_build_array\(md5\(pg_get_functiondef\(p.oid\)\),pg_get_userbyid\(p.proowner\),p.prosecdef,[\s\S]*?to_regprocedure\('[^']+'\)\)) is not distinct from ('\[.*?\]'::jsonb)/g)];
      for(const [old,probe] of tuples){
        const [row]=(await db.query('select '+probe)).rows,value=Object.values(row)[0];assert.ok(Array.isArray(value));
        sql=sql.replace(old,probe+" is not distinct from '"+JSON.stringify(value)+"'::jsonb");
      }
      return sql;
    }
export async function emptyNativeDatabase({encoding}={}){
  const bin=process.env.PROBASH_TEST_PG_BIN,clientPath=process.env.PROBASH_TEST_PG_CLIENT;
  if(!bin||!clientPath)throw Error('Set PROBASH_TEST_PG_BIN and PROBASH_TEST_PG_CLIENT to local PostgreSQL 17 binaries and pg client.');
  assert.match(execFileSync(join(bin,'postgres'),['--version'],{encoding:'utf8'}),/PostgreSQL\) 17\./);
  const {Client}=(await import(pathToFileURL(clientPath))).default;
  const windows=process.platform==='win32';
  const port=windows?await new Promise((resolve,reject)=>{
    const server=createServer();
    server.once('error',reject).listen(0,'127.0.0.1',()=>{
      const selected=server.address().port;
      server.close(error=>error?reject(error):resolve(selected));
    });
  }):34338;
  const dir=await mkdtemp(join(windows?tmpdir():'/tmp','probash-staff-')),data=join(dir,'db'),socket=join(dir,'s'),pw=join(dir,'pw');
  const password=randomBytes(24).toString('hex');
  let pgStarted=false,client;
  const pg=(name,args)=>execFileSync(join(bin,name),args,{env:{
    ...(windows?{
      SystemRoot:process.env.SystemRoot,WINDIR:process.env.SystemRoot,ComSpec:process.env.ComSpec,
      USERPROFILE:process.env.USERPROFILE,APPDATA:process.env.APPDATA,LOCALAPPDATA:process.env.LOCALAPPDATA,
      PATH:bin+';'+join(process.env.SystemRoot,'System32'),TEMP:dir,TMP:dir
    }: {PATH:'/usr/bin:/bin'}),
    TZ:'UTC',LC_ALL:'C'},stdio:windows?'ignore':'pipe',windowsHide:true,timeout:90000});
  const close=async()=>{try{if(client)await client.end();}finally{
    if(pgStarted||existsSync(join(data,'postmaster.pid')))pg('pg_ctl',['-D',data,'-w','-m','fast','stop']);
    await rm(dir,{recursive:true,force:true,maxRetries:5,retryDelay:150});
  }};
  try{
    // Use /tmp if a long TMPDIR would exceed the Unix socket PATH_MAX on macOS.
    await mkdir(socket,{mode:0o700});await writeFile(pw,password+'\n',{mode:0o600});
    // Central is UTF8. A caller that exercises Unicode normalization asks for the same server encoding.
    const clusterEncoding=encoding??(windows?'UTF8':undefined);
    pg('initdb',['-D',data,'-U','postgres','--no-locale',...(clusterEncoding?['--encoding='+clusterEncoding]:[]),'--auth-local=scram-sha-256','--auth-host='+(windows?'scram-sha-256':'reject'),'--pwfile='+pw]);
    await rm(pw);
    const listener=windows?"listen_addresses='127.0.0.1'\nunix_socket_directories=''":"listen_addresses=''\nunix_socket_directories='"+socket+"'\nunix_socket_permissions=0700";
    await writeFile(join(data,'postgresql.auto.conf'),listener+'\nport='+port+'\n',{mode:0o600});
    pg('pg_ctl',['-D',data,'-l',join(dir,'pg.log'),'-w','start']);pgStarted=true;
    const connect=async()=>{
      const connection=new Client({user:'postgres',database:'postgres',password,host:windows?'127.0.0.1':socket,port});
      await connection.connect();return connection;
    };
    client=await connect();
    const db={exec:text=>client.query(text),query:(text,values)=>client.query(text,values),connect,close:async()=>{}};
    return {db,close};
  }catch(e){await close();throw e;}
}

export async function earlyNativeDatabase({baseOnly=false,encoding}={}){
  const {db,close}=await emptyNativeDatabase({encoding});
  try{
    const {subjects,members}=await referenceDatabase({observedBase:true,db});
    await db.exec(`create schema cron;create table cron.job(jobid bigserial,jobname text,schedule text,command text,
      username text default current_user,database text default current_database(),active boolean default true,unique(jobname,username));
      create function cron.schedule(text,text,text) returns bigint language sql as $$insert into cron.job(jobname,schedule,command)
        values($1,$2,$3) on conflict(jobname,username) do update set schedule=excluded.schedule,command=excluded.command returning jobid$$;
      create function cron.unschedule(bigint) returns boolean language sql as $$delete from cron.job where jobid=$1 returning true$$;`);
    for(const name of official)await db.exec(await readFile(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8'));
    if(baseOnly)return {db,subjects,members,close};
    const stages=await reviewedStages();
    await assert.rejects(db.exec(stages.get('ledger')),e=>e.code==='55000'&&e.detail.includes('hosted authority'));await db.exec('rollback');
    for(const sql of stages.values())await db.exec(await fixtureHostedPins(db,sql));
    return {db,subjects,members,close};
  }catch(e){await close();throw e;}
}
