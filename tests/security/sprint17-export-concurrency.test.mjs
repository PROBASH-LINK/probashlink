import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {randomBytes,randomUUID} from 'node:crypto';
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import test from 'node:test';
import {pathToFileURL} from 'node:url';
import {promisify} from 'node:util';
import {auditCentralId,auditMigrations,masterId,seedSprint17,signInAudit} from '../fixtures/sprint17-audit.mjs';

const pgBin=process.env.PROBASH_TEST_PG_BIN;
const pgDriver=process.env.PROBASH_TEST_PG_CLIENT;
const source=(directory,name)=>readFile(new URL('../../supabase/'+directory+'/'+name,import.meta.url),'utf8');

async function exportPage(client,request,agency='test-1',role='master_admin') {
  const result=await client.query(`select public.s17_audit_export(
    p_role=>$1,p_agency=>$2,p_request=>$3,p_confirmed=>true) as page`,[role,agency,request]);
  return result.rows[0].page;
}
async function journalCount(db,request) {
  const result=await db.query("select count(*)::int n from app_private.s11_audit where action='audit.exported' and export_request=$1",[request]);
  return result.rows[0].n;
}
async function waitForDatabaseLock(observer,client) {
  const {rows:[{pid}]}=await client.query('select pg_backend_pid() pid');
  return async function wait(){
    for(let i=0;i<150;i++){
      const result=await observer.query("select wait_event_type='Lock' as blocked from pg_stat_activity where pid=$1",[pid]);
      if(result.rows[0]?.blocked)return;
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    assert.fail('Expected the second transaction to wait on the first');
  };
}

test('PostgreSQL audit exports serialize each request and preserve the authoritative journal on rollback', {
  skip:!pgBin||!pgDriver?'requires disposable native PostgreSQL binaries and pg client':false,
},async t=>{
  const {default:{Client}}=await import(pathToFileURL(pgDriver).href);
  const directory=await mkdtemp('/tmp/s17-audit-'),data=join(directory,'data'),socket=join(directory,'socket');
  const password=randomBytes(24).toString('hex'),pw=join(directory,'bootstrap-password'),connections=[];
  const run=(binary,args)=>promisify(execFile)(join(pgBin,binary),args,{env:{PATH:'/usr/bin:/bin',LC_ALL:'C',TZ:'UTC'},timeout:60000});
  let running=false;
  try{
    await mkdir(socket,{mode:0o700});
    await writeFile(pw,password+'\n',{mode:0o600});
    await run('initdb',['-D',data,'-U','postgres','--no-locale','--encoding=UTF8','--auth-host=reject','--auth-local=scram-sha-256','--pwfile='+pw]);
    await rm(pw);
    await writeFile(join(data,'postgresql.auto.conf'),`listen_addresses=''\nunix_socket_directories='${socket}'\nunix_socket_permissions=0700\nport=34567\nstatement_timeout='12s'\n`);
    await run('pg_ctl',['-D',data,'-l',join(directory,'log'),'-w','start']);running=true;
    for(let i=0;i<4;i++){
      const client=new Client({host:socket,port:34567,database:'postgres',user:'postgres',password});
      await client.connect();connections.push(client);
    }
    const [admin,left,right,owner]=connections;
    await seedSprint17({exec:sql=>admin.query(sql),query:(...args)=>admin.query(...args)});
    await Promise.all([signInAudit(left,masterId),signInAudit(right,masterId),signInAudit(owner,masterId)]);
    const request=randomUUID();
    await t.test('two independent clients receive the same authorized export and one immutable row',async()=>{
      const wait=await waitForDatabaseLock(admin,right);
      await left.query('begin');
      try {
        const first=await exportPage(left,request);
        assert.ok(first.items.length>0);
        const replay=exportPage(right,request);
        await wait();
        assert.equal(await journalCount(admin,request),0,'uncommitted material is invisible to other sessions');
        await left.query('commit');
        const second=await replay;
        assert.deepEqual(second,first);
        assert.equal(await journalCount(admin,request),1);
      } finally {await left.query('rollback');}
    });
    await t.test('changed filters and changed historical evidence cannot reuse an exported request',async()=>{
      await assert.rejects(exportPage(right,request,'test-2'),{code:'40001',message:'AUDIT_EXPORT_CHANGED'});
      await admin.query(`insert into app_private.s11_audit(occurred_at,actor_id,action,outcome,agency_id)
        select export_cutoff-interval '1 second',actor_id,'permission.changed','allowed',agency_id
        from app_private.s11_audit where export_request=$1`,[request]);
      await assert.rejects(exportPage(left,request),{code:'40001',message:'AUDIT_EXPORT_CHANGED'});
      assert.equal(await journalCount(admin,request),1);
    });
    await t.test('rolled-back output has no committed journal and can be regenerated on retry',async()=>{
      const nonce=randomUUID();
      await left.query('begin');
      const provisional=await exportPage(left,nonce);
      await left.query('rollback');
      assert.equal(await journalCount(admin,nonce),0);
      const committed=await exportPage(right,nonce);
      assert.notEqual(committed.exportId,provisional.exportId);
      assert.equal(await journalCount(admin,nonce),1);
    });
    await t.test('a pending agency grant revocation is honored before a waiting export can log or return rows',async()=>{
      const nonce=randomUUID();
      await signInAudit(right,auditCentralId);
      const wait=await waitForDatabaseLock(admin,right);
      await owner.query('begin');
      try{
        const grant=await owner.query("select public.s11_set_agency_grant($1,'central_admin','alislah','revoked','{}',null,true) as result",[auditCentralId]);
        assert.equal(grant.rows[0].result.ok,true);
        const refusal=assert.rejects(exportPage(right,nonce,'alislah','central_admin'),{code:'42501'});
        await wait();await owner.query('commit');await refusal;
      }finally{await owner.query('rollback');}
      assert.equal(await journalCount(admin,nonce),0);
    });
    await t.test('downgrade, reapply and second downgrade retain journal identity, entries, fingerprint and guards',async()=>{
      const journal=async()=> (await admin.query(`select 'app_private.s11_audit'::regclass::oid oid,
        i.id,i.export_request,i.export_query_hash,i.export_result_hash,i.export_count from app_private.s11_audit i
        where i.action='audit.exported' order by i.id`)).rows;
      const before=await journal();
      const associations=await admin.query(`select user_id,role::text,agency_id,
        array_remove(array_remove(permissions,'audit.team.view'),'audit.export') as keep from app_private.s11_agency_grants
        where permissions && array['audit.export','audit.team.view']`);
      for(const g of associations.rows){
        const {rows:[{result}]}=await owner.query('select public.s11_set_agency_grant($1,$2,$3,\'active\',$4,null,true) result',
          [g.user_id,g.role,g.agency_id,g.keep]);
        assert.ok(result.ok);
      }
      for(const m of auditMigrations.toReversed())await admin.query(await source('rollbacks',m));
      assert.deepEqual(await journal(),before);
      const retained=await admin.query("select to_regprocedure('public.s17_audit_read(text,text,date,date,uuid,text,text,text,text,text,timestamptz,text,int)') is null absent");
      assert.equal(retained.rows[0].absent,true);
      for(const m of auditMigrations)await admin.query(await source('migrations',m));
      assert.deepEqual(await journal(),before);
      await assert.rejects(admin.query('delete from app_private.s11_audit where export_request=$1',[request]),{code:'42501'});
      for(const m of auditMigrations.toReversed())await admin.query(await source('rollbacks',m));
      assert.deepEqual(await journal(),before);
    });
  }finally{
    try{await Promise.all(connections.map(client=>client.end()));if(running)await run('pg_ctl',['-D',data,'-m','fast','-w','stop']);}
    finally{await rm(directory,{recursive:true,force:true});}
  }
});
