import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {randomBytes,randomUUID} from 'node:crypto';
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import test from 'node:test';
import {pathToFileURL} from 'node:url';
import {promisify} from 'node:util';
import {seedSprint18,signInWorkflow,workflowMigrations,leaderId,masterId,firstMemberId,secondMemberId,agencyAdminId,opsId} from '../fixtures/sprint18-workflows.mjs';
const pgBin=process.env.PROBASH_TEST_PG_BIN,pgDriver=process.env.PROBASH_TEST_PG_CLIENT;
const source=(directory,name)=>readFile(new URL('../../supabase/'+directory+'/'+name,import.meta.url),'utf8');
const command=(action,fields={})=>({action,requestId:randomUUID(),confirmed:true,...fields});
const write=async(client,role,c)=>(await client.query('select public.s18_workflow_action($1,$2,$3) result',[role,'alislah',JSON.stringify(c)])).rows[0].result;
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

test('PostgreSQL serializes workflow reassignment, approval and revocation, and retains history over downgrade', {
  skip:!pgBin||!pgDriver?'requires disposable native PostgreSQL binaries and pg client':false,
},async t=>{
  const {default:{Client}}=await import(pathToFileURL(pgDriver).href);
  const directory=await mkdtemp('/tmp/s18-work-'),data=join(directory,'data'),socket=join(directory,'socket');
  const password=randomBytes(24).toString('hex'),pw=join(directory,'bootstrap-password'),connections=[];
  const run=(binary,args)=>promisify(execFile)(join(pgBin,binary),args,{env:{PATH:'/usr/bin:/bin',LC_ALL:'C',TZ:'UTC'},timeout:60000});
  let running=false;
  try{
    await mkdir(socket,{mode:0o700});
    await writeFile(pw,password+'\n',{mode:0o600});
    await run('initdb',['-D',data,'-U','postgres','--no-locale','--encoding=UTF8','--auth-host=reject','--auth-local=scram-sha-256','--pwfile='+pw]);
    await rm(pw);
    await writeFile(join(data,'postgresql.auto.conf'),`listen_addresses=''\nunix_socket_directories='${socket}'\nunix_socket_permissions=0700\nport=34568\nstatement_timeout='12s'\n`);
    await run('pg_ctl',['-D',data,'-l',join(directory,'log'),'-w','start']);running=true;
    for(let i=0;i<4;i++){
      const client=new Client({host:socket,port:34568,database:'postgres',user:'postgres',password});
      await client.connect();connections.push(client);
    }
    const [admin,left,right,owner]=connections;
    await seedSprint18({exec:sql=>admin.query(sql),query:(...args)=>admin.query(...args)});
    const make=()=>command('create',{module:'internal',assigneeRole:'operations_staff',assigneeId:firstMemberId,priority:'normal'});
    const mutate=(action,t,extra={})=>command(action,{id:t.id,version:t.version,...extra});
    await Promise.all([signInWorkflow(left,leaderId),signInWorkflow(right,leaderId),signInWorkflow(owner,masterId)]);
    await t.test('simultaneous same request returns one task and one committed assignment event',async()=>{
      const req=make(),wait=await waitForDatabaseLock(admin,right);
      await left.query('begin');
      const first=await write(left,'team_leader',req);const replay=write(right,'team_leader',req);
      try{await wait();}finally{await left.query('commit');}
      const second=await replay;assert.equal(first.id,second.id);assert.ok(second.replayed);
      const {rows:[{n}]}=await admin.query('select count(*)::int n from app_private.s18_history where request_id=$1',[req.requestId]);assert.equal(n,1);
    });
    await t.test('stale simultaneous reassignment cannot override the first committed recipient',async()=>{
      const task=await write(left,'team_leader',make());
      const change=()=>mutate('reassign',task,{assigneeRole:'operations_staff',assigneeId:secondMemberId,reason:'coverage'});
      const wait=await waitForDatabaseLock(admin,right);
      await left.query('begin');await write(left,'team_leader',change());
      const stale=assert.rejects(write(right,'team_leader',change()),{code:'40001'});
      try{await wait();}finally{await left.query('commit');}await stale;
      const {rows}=await admin.query('select version,assignee from app_private.s18_history where task_id=$1 order by version',[task.id]);
      assert.deepEqual(rows,[{version:1,assignee:firstMemberId},{version:2,assignee:secondMemberId}]);
    });
    await t.test('simultaneous independent approval decisions produce one business outcome',async()=>{
      let task=await write(left,'team_leader',make());await signInWorkflow(left,firstMemberId);
      task=await write(left,'operations_staff',mutate('start',task));task=await write(left,'operations_staff',mutate('submit',task));
      await signInWorkflow(left,agencyAdminId);await signInWorkflow(right,masterId);
      const wait=await waitForDatabaseLock(admin,right);
      await left.query('begin');const approved=await write(left,'agency_admin',mutate('approve',task));
      const stale=assert.rejects(write(right,'master_admin',mutate('reject',task,{reason:'incomplete'})),{code:'40001'});
      try{await wait();}finally{await left.query('commit');}await stale;
      assert.equal(approved.status,'approved');
      assert.equal((await admin.query("select count(*)::int n from app_private.s18_history where task_id=$1 and action in ('approve','reject')",[task.id])).rows[0].n,1);
    });
    await t.test('an already waiting grant revocation prevents a new assignment to its superseded recipient',async()=>{
      await signInWorkflow(right,leaderId);const wait=await waitForDatabaseLock(admin,right);
      await owner.query('begin');
      const grant=await owner.query("select public.s11_set_agency_grant($1,'operations_staff','alislah','revoked','{}',null,true) result",[firstMemberId]);
      assert.equal(grant.rows[0].result.ok,true);
      const req=make(),refusal=assert.rejects(write(right,'team_leader',req),{code:'42501'});
      try{await wait();}finally{await owner.query('commit');}await refusal;
      assert.equal((await admin.query('select count(*)::int n from app_private.s18_history where request_id=$1',[req.requestId])).rows[0].n,0);
    });
    await t.test('atomic rollback, retained work, retained history and unchanged identifiers on downgrade and reapply',async()=>{
      await signInWorkflow(left,opsId);await left.query('begin');const request=make();request.assigneeId=opsId;
      await write(left,'operations_staff',request);await left.query('rollback');
      assert.equal((await admin.query('select count(*)::int n from app_private.s18_history where request_id=$1',[request.requestId])).rows[0].n,0);
      const snapshot=async()=> (await admin.query(`select h.tableoid::oid history_oid,t.tableoid::oid task_oid,h.task_id,h.id,h.request_hash,h.version,t.status
        from app_private.s18_history h join app_private.s18_tasks t on t.id=h.task_id order by h.id`)).rows;
      const old=await snapshot();
      const grants=(await admin.query("select user_id,role::text role,agency_id,array_remove(permissions,'workflow.approve') keep from app_private.s11_agency_grants where permissions @> array['workflow.approve']")).rows;
      for(const g of grants)await owner.query("select public.s11_set_agency_grant($1,$2,$3,'active',$4,null,true)",[g.user_id,g.role,g.agency_id,g.keep]);
      for(const name of workflowMigrations.toReversed())await admin.query(await source('rollbacks',name));
      assert.deepEqual(await snapshot(),old);
      await assert.rejects(admin.query('delete from app_private.s18_history'),{code:'42501'});
      for(const name of workflowMigrations)await admin.query(await source('migrations',name));
      assert.deepEqual(await snapshot(),old);
      const rights=await admin.query("select has_table_privilege('authenticated','app_private.s18_tasks','UPDATE') as writable, has_table_privilege('anon','app_private.s18_history','SELECT') as visible");
      assert.deepEqual(rights.rows,[{writable:false,visible:false}]);
    });
  }finally{
    try{await Promise.all(connections.map(client=>client.end()));if(running)await run('pg_ctl',['-D',data,'-m','fast','-w','stop']);}
    finally{await rm(directory,{recursive:true,force:true});}
  }
});
