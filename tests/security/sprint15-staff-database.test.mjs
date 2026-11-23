import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { seedSprint14 } from '../fixtures/sprint14-agency.mjs';
import { applySprint15,seedSprint15,signInStaff as sign,financeId as finance,opsId as ops,leaderId as leader,remoteMemberId as member,
  otherMemberId as other,masterId as master,orgId as org,agencyAdminId as admin,financeKeys,opsKeys,sprint15Migration } from '../fixtures/sprint15-staff.mjs';
const rpc=async(db,fn,...args)=>(await db.query(`select public.${fn}(${args.map((_,i)=>'$'+(i+1)).join(',')}) x`,args)).rows[0].x;
const page=(db,role,section,agency='alislah',q='',status='',offset=0,limit=20)=>rpc(db,'s15_staff_workspace',role,agency,section,q,status,offset,limit);
const grant=(db,user,role,agency,permissions=[],state='active',expiry=null)=>rpc(db,'s11_set_agency_grant',user,role,agency,state,permissions,expiry,true);
const ctx=db=>rpc(db,'s15_staff_context');
const denied=e=>e.code==='42501';
const opsPage=(db,view,...rest)=>page(db,'operations_staff',view,...rest);
const finPage=(db,view,...rest)=>page(db,'finance_staff',view,...rest);
const teamPage=(db,view,...rest)=>page(db,'team_leader',view,...rest);
const task=(db,row,status='completed',agency='alislah')=>rpc(db,'s15_staff_task_status','operations_staff',agency,row.id,status,row.revision,row.version,true);
const follow=(db,row,due)=>rpc(db,'s15_staff_task_followup','operations_staff','alislah',row.id,due,row.revision,row.version,true);
const doc=(db,id,role='operations_staff',agency='alislah')=>rpc(db,'s15_staff_document',role,agency,id);
const opts=db=>rpc(db,'s15_staff_receipt_options','finance_staff','alislah','',0,20);
const ok=r=>assert.equal(r.code,'OK',JSON.stringify(r));
const scoped=async(db,op)=>{await db.exec('reset role');await db.exec('begin');try{await op();}finally{await db.exec('rollback');}};
const source=value=>(new URL('../../'+value,import.meta.url));
test('Sprint 15 installs without optional legacy record, team, document and finance sources',async()=>{
 const db=new PGlite();try{
  await seedSprint14(db);await applySprint15(db);await sign(db,master);ok(await grant(db,ops,'operations_staff','alislah',opsKeys));
  await sign(db,ops);assert.deepEqual((await ctx(db)).assignments.map(g=>g.role),['operations_staff']);assert.equal((await opsPage(db,'tasks')).total,1);
  assert.equal((await opsPage(db,'documents')).state,'unavailable');assert.equal((await opsPage(db,'passport')).total,null);
 }finally{await db.close();}
});

test('staff SQL under synthetic users with independent role, agency, applicant, team and document authorities',async t=>{
 const db=new PGlite();try{
  await seedSprint15(db);
  await t.test('fresh staff context, closed RPCs, explicit multi-role/multi-agency selections and admin separation',async()=>{
    await sign(db,master);await assert.rejects(ctx(db),denied);
    await sign(db,admin);await assert.rejects(ctx(db),denied);
    await sign(db,ops);assert.deepEqual((await ctx(db)).assignments.map(x=>[x.role,x.agencyId]),[['operations_staff','alislah']]);
    for(const fn of ['s12_master_overview','s13_central_agencies','s14_agency_context'])await assert.rejects(rpc(db,fn),denied);
    for(const q of ["select * from app_private.s15_posted_requests","select app_private.s15_team('alislah',null,'{}')",
     "select app_private.s15_page('finance_staff','srp','receipts','','',0,20,'[\"finance.receipt.view\"]')"])await assert.rejects(db.query(q),denied);
    await assert.rejects(opsPage(db,'passport','test-101'),denied);await assert.rejects(finPage(db,'receipts'),denied);
    await sign(db,master);ok(await grant(db,ops,'finance_staff','test-101',['finance.receipt.view']));
    await sign(db,ops);assert.deepEqual((await ctx(db)).assignments.map(g=>[g.role,g.agencyId]),[['finance_staff','test-101'],['operations_staff','alislah']]);
    assert.deepEqual((await finPage(db,'receipts','test-101')).rows,[]);await assert.rejects(finPage(db,'receipts','alislah'),denied);
    await assert.rejects(opsPage(db,'receipts'),denied);await assert.rejects(opsPage(db,'passport','test-101'),denied);
  });
  await t.test('record projections, separate finance views, independent native collector, headroom and no raw sensitive fields',async()=>{
    await sign(db,ops);
    for(const v of ['passport','visa','medical','bmet','flight','iqama','documents'])assert.deepEqual((await opsPage(db,v)).rows.map(r=>r.id),['1501']);
    const docs=await opsPage(db,'documents');assert.equal(docs.rows[0].canOpen,true);assert.doesNotMatch(JSON.stringify(docs),/s15-ops-scan|S15_PRIVATE|https:/);
    assert.deepEqual(await doc(db,1501),{agencyId:'alislah',role:'operations_staff',userId:ops,id:'1501',kind:'passport-scan',bucket:'tickets',name:'s15-ops-scan.pdf'});
    await assert.rejects(doc(db,1502),denied);await assert.rejects(doc(db,1501,'team_leader'),denied);
    await sign(db,finance);assert.deepEqual((await finPage(db,'receipts')).rows.map(r=>r.id),['1512','1511']);assert.deepEqual((await finPage(db,'payments')).rows.map(r=>r.id),['1511']);
    const report=await finPage(db,'financeReport');assert.equal(report.rows.length,0);assert.equal(report.metrics.find(m=>m.key==='outstandingDue').value,'1000.00');
    assert.equal(report.metrics.find(m=>m.key==='approvedAmount').value,'200.00');await assert.rejects(opts(db),denied);
    await sign(db,master);ok(await grant(db,finance,'finance_staff','alislah',['finance.payment.verify','finance.receipt.create','finance.payment.approve']));
    await sign(db,finance);assert.equal((await opts(db)).available,false);await assert.rejects(finPage(db,'receipts'),denied);
    await sign(db,master);ok(await grant(db,finance,'finance_staff','alislah',financeKeys));
  });
  await t.test('legacy name collision, explicit mismatched owner, wrong native organization and reassigned document all fail closed',async()=>{
    await scoped(db,async()=>{
      for(const [raw,expected] of [['PENDING','pending'],['NOT BOOKED','not_booked'],['BOOKING','booking'],[null,null]]){
        await db.exec('reset role');await db.query('update public.passport_list set ticket_status=$1,flight_date=null where id=1501',[raw]);
        await sign(db,ops);const result=await opsPage(db,'flight');
        assert.deepEqual(result.rows.map(r=>[r.id,r.status]),expected?[['1501',expected]]:[]);
      }
      for(const [raw,expected] of [['UNDER REVIEW','under_review'],['IN-PROGRESS','in_progress']]){
        await db.exec('reset role');await db.query('update public.passport_list set medical_status=$1 where id=1501',[raw]);
        await sign(db,ops);assert.equal((await opsPage(db,'medical')).rows[0].status,expected);
      }
    });
    await scoped(db,async()=>{
      await db.exec("update public.app_record_ownership set assigned_user_id='"+other+"' where table_name='passport_list' and record_id='1501'");
      await sign(db,ops);assert.equal((await opsPage(db,'passport')).total,0);await assert.rejects(doc(db,1501),denied);
    });
    await scoped(db,async()=>{
      await db.exec("update public.app_record_ownership set assigned_user_id='"+ops+"' where table_name='money_receipts' and record_id='1511'");
      await sign(db,finance);assert.equal((await finPage(db,'receipts')).total,1);assert.equal((await finPage(db,'payments')).total,0);
    });
    await scoped(db,async()=>{
      await db.exec("insert into public.staff_list(id,username,name,role) values(593,'another','S15-OPS','Staff')");
      await sign(db,ops);assert.equal((await opsPage(db,'passport')).total,0);
      await db.exec('reset role');await db.exec("update public.staff_list set name='s15-ops',username='S15 Operations' where id=593");
      await sign(db,ops);assert.equal((await opsPage(db,'passport')).state,'unavailable');
    });
    await scoped(db,async()=>{
      await db.exec("update public.passport_list set passport_scan='https://other.invalid/storage/v1/object/public/tickets/s15-ops-scan.pdf' where id=1501");
      await sign(db,ops);assert.equal((await opsPage(db,'documents')).rows[0].canOpen,false);await assert.rejects(doc(db,1501),denied);
    });
    await scoped(db,async()=>{
      await db.query('update public.app_memberships set portal=$1 where user_id=$2',['agent',ops]);
      await sign(db,ops);assert.equal((await opsPage(db,'passport')).state,'unavailable');
    });
  });
  await t.test('team and applicants require actual approved mapping; exact team ownership never enables reassignment, documents or finance',async()=>{
    await sign(db,leader);
    assert.deepEqual((await teamPage(db,'team')).rows.map(r=>r.id),['251']);
    assert.equal((await teamPage(db,'team')).rows[0].detail,'Open 1 · Overdue 1 · Completed 0');
    await scoped(db,async()=>{
      await sign(db,master);ok(await grant(db,leader,'team_leader','alislah',['staff.view']));
      await sign(db,leader);assert.equal((await teamPage(db,'team')).rows[0].detail,undefined);
    });
    await scoped(db,async()=>{
      await db.query("update lead_routing.staff set suspended=true where agency='alislah' and auth_user_id=$1",[member]);
      await sign(db,leader);assert.equal((await teamPage(db,'team')).rows[0].detail,'Workload unavailable');
    });
    await sign(db,leader);
    assert.deepEqual((await teamPage(db,'teamTasks')).rows.map(r=>r.id),['1515']);assert.deepEqual((await teamPage(db,'applicants')).rows.map(r=>r.id),['1505']);
    assert.equal((await teamPage(db,'teamReport')).total,0);await assert.rejects(teamPage(db,'documents'),denied);
    await assert.rejects(teamPage(db,'receipts'),denied);const tr=(await teamPage(db,'teamTasks')).rows[0];assert.equal(tr.revision,undefined);
    await assert.rejects(rpc(db,'s15_staff_task_status','team_leader','alislah',tr.id,'completed','0'.repeat(64),1,true),denied);
    await scoped(db,async()=>{await db.exec("update public.remote_staff_list set team_leader='Another Leader' where id=251");
      await sign(db,leader);assert.equal((await teamPage(db,'teamTasks')).total,0);assert.equal((await teamPage(db,'applicants')).total,0);});
    await scoped(db,async()=>{await db.exec("insert into public.staff_list(id,username,name,role) values(594,'remote one','Collision','Staff')");
      await sign(db,leader);assert.equal((await teamPage(db,'applicants')).total,0);});
    await scoped(db,async()=>{await db.query("update public.app_memberships set permissions='{}' where user_id=$1",[member]);
      await sign(db,leader);assert.equal((await teamPage(db,'teamTasks')).state,'unavailable');});
    await scoped(db,async()=>{await db.query("update public.app_record_ownership set assigned_user_id=$1 where table_name='interview_list' and record_id='1505'",[other]);
      await sign(db,leader);assert.equal((await teamPage(db,'applicants')).total,0);});
  });
  await t.test('personal status and followup use existing writer, validate assignment version, preserve notes and record actual history',async()=>{
    await sign(db,ops);const row=(await opsPage(db,'tasks')).rows[0];assert.equal(row.id,'1302');assert.equal(row.canEdit,true);
    await assert.rejects(task(db,{...row,id:'1301'}),denied);await assert.rejects(task(db,row,'completed','mahmuda'),denied);
    const due=new Date(Date.now()+48*3600000).toISOString();const scheduled=await follow(db,row,due);assert.equal(Date.parse(scheduled.due),Date.parse(due));
    await assert.rejects(task(db,row),e=>e.code==='40001');let fresh=(await opsPage(db,'tasks')).rows[0];
    assert.equal((await follow(db,fresh,null)).due,null);fresh=(await opsPage(db,'tasks')).rows[0];
    assert.equal((await task(db,fresh)).status,'completed');assert.equal((await task(db,fresh)).ok,true);
    assert.ok((await opsPage(db,'activity')).rows.some(r=>r.label==='inquiry_work_updated'));await sign(db,finance);assert.equal((await finPage(db,'activity')).total,0);
    await db.exec('reset role');assert.equal((await db.query('select note from lead_routing.marketplace_inquiry_work where conversation=1302')).rows[0].note,'UNPUBLISHED_INTERNAL_NOTE');
  });
  await t.test('own nonterminal native workflow history is personal, permission-specific, and still requires the current record',async()=>{
    await scoped(db,async()=>{
      await db.exec(`create table app_private.operations_work_audit(id bigint primary key,company text,actor_id uuid,passport_id bigint,
        field text,previous_value text,new_value text,created_at timestamptz default now());
        alter table app_private.operations_work_audit enable row level security;
        revoke all on app_private.operations_work_audit from public,anon,authenticated,service_role;`);
      await db.query(`insert into app_private.operations_work_audit(id,company,actor_id,passport_id,field,previous_value,new_value) values
        (1,'alislah',$1,1501,'medical_status','PRIVATE_VALUE','UNDER REVIEW'),(2,'alislah',$1,1501,'ticket_status','PRIVATE_VALUE','BOOKING'),
        (3,'alislah',$2,1501,'medical_status',null,'UNDER REVIEW'),(4,'alislah',$1,1502,'medical_status',null,'UNDER REVIEW'),
        (5,'test-101',$1,1501,'medical_status',null,'UNDER REVIEW'),(6,'alislah',$1,1501,'medical_status','PRIVATE_VALUE','FIT'),
        (7,'alislah',$1,1501,'visa_status',null,'DONE')`,[ops,finance]);
      const workflow=async()=> (await opsPage(db,'activity')).rows.filter(r=>r.id.startsWith('workflow-'));
      await sign(db,ops);let events=await workflow();assert.deepEqual(events.map(r=>r.label).sort(),['flight.workflow.updated','medical.workflow.updated']);
      assert.doesNotMatch(JSON.stringify(events),/PRIVATE_VALUE|1501|BOOKING|UNDER REVIEW/);
      await db.exec('reset role');await db.exec('grant insert on app_private.operations_work_audit to authenticated');
      await sign(db,ops);assert.deepEqual(await workflow(),[]);
      await db.exec('reset role');await db.exec('revoke insert on app_private.operations_work_audit from authenticated');
      await sign(db,master);ok(await grant(db,ops,'operations_staff','alislah',['audit.view','medical.view']));
      await sign(db,ops);assert.deepEqual((await workflow()).map(r=>r.id),['workflow-1']);
      await db.exec('reset role');await db.query("update public.app_record_ownership set assigned_user_id=$1 where table_name='passport_list' and record_id='1501'",[other]);
      await sign(db,ops);assert.deepEqual(await workflow(),[]);
      await db.exec('reset role');await db.exec('alter table app_private.operations_work_audit rename column new_value to unsupported');
      await sign(db,ops);assert.ok((await opsPage(db,'activity')).rows.some(r=>r.label==='inquiry_work_updated'));
    });
  });
  await t.test('105+ agencies and 20/20/3 exact own roster/record pages amid identical-looking foreign or unassigned records',async()=>{
    await db.exec('reset role');assert.equal((await db.query('select count(*)::int n from lead_routing.agency')).rows[0].n,106);
    await scoped(db,async()=>{
      await db.query(`insert into public.passport_list(id,status,staff) select 300000+n,'Pending','s15-ops' from generate_series(1,43)n;
        `);
      await db.query("insert into public.app_record_ownership select 'passport_list',id::text,$1,now(),$2 from public.passport_list where id>300000",[org,ops]);
      await db.query("insert into public.passport_list(id,status,staff) select 400000+n,'Pending','s15-ops' from generate_series(1,4343)n");
      await db.query("insert into public.app_record_ownership select 'passport_list',id::text,md5(('agency-'||(id%101))::text)::uuid,now(),$1 from public.passport_list where id>400000",[ops]);
      await sign(db,ops);const seen=new Set();
      for(const [offset,len] of [[0,20],[20,20],[40,3]]){
        const p=await opsPage(db,'passport','alislah','','pending',offset);assert.equal(p.total,43);assert.equal(p.hasMore,offset<40);
        assert.equal(p.rows.length,len);for(const r of p.rows){assert.ok(!seen.has(r.id));assert.ok(Number(r.id)<400000);seen.add(r.id);}
      }
      assert.equal((await opsPage(db,'passport','alislah','400002')).total,0);await assert.rejects(opsPage(db,'passport','test-101'),denied);
    });
  });
  await t.test('agency and role revocation, expired grants, logout and guarded rollback',async()=>{
    await sign(db,master);ok(await grant(db,ops,'operations_staff','alislah',opsKeys,'active',new Date(Date.now()+200).toISOString()));
    await new Promise(r=>setTimeout(r,250));await sign(db,ops);await assert.rejects(opsPage(db,'tasks'),denied);
    await sign(db,master);ok(await grant(db,ops,'operations_staff','alislah',opsKeys));ok(await rpc(db,'s12_set_agency_access','alislah','suspended','0',true));
    await sign(db,ops);await assert.rejects(opsPage(db,'passport'),denied);await sign(db,master);ok(await rpc(db,'s12_set_agency_access','alislah','active','1',true));
    ok(await grant(db,ops,'operations_staff','alislah',[],'revoked'));await sign(db,ops);await assert.rejects(opsPage(db,'tasks'),denied);
    await db.exec('reset role');await db.query('delete from auth.sessions where user_id=$1',[ops]);await sign(db,ops);await assert.rejects(ctx(db),e=>e.code==='28000');
    const rollback=await readFile(source('supabase/rollbacks/'+sprint15Migration),'utf8');
    await db.exec('reset role');await assert.rejects(db.exec(rollback),/REVIEW_ACTIVE_SPRINT15_FINANCE_GRANTS/);await db.exec('rollback');
    await sign(db,master);ok(await grant(db,finance,'finance_staff','alislah',[],'revoked'));await db.exec('reset role');await db.exec(rollback);
    await sign(db,admin);assert.equal((await rpc(db,'s14_agency_context')).agencies[0].id,'alislah');
  });
 } finally{await db.close();}
});

const pgBin=process.env.PROBASH_TEST_PG_BIN,pgDriver=process.env.PROBASH_TEST_PG_CLIENT;
test('concurrent own task versions and a committed revocation before queued writes', {
 skip:!pgBin||!pgDriver?'requires private native PostgreSQL and pg client':false,
},async t=>{
 const {execFile}=await import('node:child_process');const {promisify}=await import('node:util');
 const {randomBytes}=await import('node:crypto');const {mkdtemp,mkdir,writeFile,rm}=await import('node:fs/promises');
 const {join}=await import('node:path');const {pathToFileURL}=await import('node:url');const {default:{Client}}=await import(pathToFileURL(pgDriver).href);
 const dir=await mkdtemp('/tmp/s15-pg-'),data=join(dir,'data'),socket=join(dir,'socket'),pw=join(dir,'pw'),password=randomBytes(24).toString('hex');
 const run=(bin,args)=>promisify(execFile)(join(pgBin,bin),args,{env:{PATH:'/usr/bin:/bin',LC_ALL:'C',TZ:'UTC'},timeout:60000});
 let running=false;const clients=[];
 try{
   await mkdir(socket,{mode:0o700});await writeFile(pw,password+'\n',{mode:0o600});
   await run('initdb',['-D',data,'-U','fixture','--no-locale','--encoding=UTF8','--auth-host=reject','--auth-local=scram-sha-256','--pwfile='+pw]);await rm(pw);
   await writeFile(join(data,'postgresql.auto.conf'),`listen_addresses=''\nunix_socket_directories='${socket}'\nunix_socket_permissions=0700\nport=34565\nstatement_timeout='12s'\n`);
   await run('pg_ctl',['-D',data,'-l',join(dir,'log'),'-w','start']);running=true;
   for(let n=0;n<4;n++){const c=new Client({host:socket,port:34565,user:'fixture',database:'postgres',password});await c.connect();clients.push(c);}
   const [sql,left,right,owner]=clients;
   await seedSprint15({exec:q=>sql.query(q),query:(...args)=>sql.query(...args)});
   await Promise.all([sign(left,ops),sign(right,ops),sign(owner,master)]);
   const first=(await opsPage(left,'tasks')).rows[0];
   const attempts=await Promise.allSettled([task(left,first,'waiting_customer'),follow(right,first,new Date(Date.now()+24*3600000).toISOString())]);
   assert.deepEqual(attempts.map(x=>x.status).sort(),['fulfilled','rejected']);
   assert.equal(attempts.find(x=>x.status==='rejected').reason.code,'40001');
   const next=(await opsPage(left,'tasks')).rows[0];await owner.query('begin');ok(await grant(owner,ops,'operations_staff','alislah',[],'revoked'));
   const {pid}=(await left.query('select pg_backend_pid() pid')).rows[0];
   const delayed=assert.rejects(task(left,next,'completed'),denied);
   try {
     let blocked=false;for(let i=0;i<100&&!blocked;i++){
       blocked=(await sql.query("select wait_event_type='Lock' blocked from pg_stat_activity where pid=$1",[pid])).rows[0]?.blocked;
       if(!blocked)await new Promise(r=>setTimeout(r,10));
     }assert.ok(blocked,'writer has reached the shared authorization lock');
   } finally {await owner.query('commit');}
   await delayed;assert.notEqual((await sql.query('select status from lead_routing.marketplace_inquiry_work where conversation=1302')).rows[0].status,'completed');
   await t.test('original receipt ledger posts a replay once and rejects a competing stale cash receipt', {
     skip:!process.env.SPRINT15_RECEIPT_SOURCE?'requires byte-pinned original AL receipt functions':false,
   },async()=>{
     const {verifyConcurrentReceipts}=await import('../fixtures/sprint15-receipt-writer.mjs');
     await verifyConcurrentReceipts({admin:sql,left,right,financeId:finance,source:process.env.SPRINT15_RECEIPT_SOURCE,sign,masterId:master});
   });
 } finally {
   try {await Promise.all(clients.map(c=>c.end()));if(running)await run('pg_ctl',['-D',data,'-m','fast','-w','stop']);}
   finally {await rm(dir,{recursive:true,force:true});}
 }
});
