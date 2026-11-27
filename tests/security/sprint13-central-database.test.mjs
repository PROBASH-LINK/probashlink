import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { centralActorId as central, masterId as master, outsiderId as outsider, seedSprint13, signInCentral as sign } from '../fixtures/sprint13-central.mjs';
const rpc = async (db,name,...args) => (await db.query(`select public.${name}(${args.map((_,i)=>'$'+(i+1)).join(',')}) data`,args)).rows[0].data;
const directory = db=>rpc(db,'s13_central_agencies');
const section = (db,agency,view,query='',status='',offset=0,limit=20)=>rpc(db,'s13_central_section',agency,view,query,status,offset,limit);
const assign = (db,agency,keys=[],state='active',expires=null,subject=central,role='central_admin')=>
  rpc(db,'s11_set_agency_grant',subject,role,agency,state,keys,expires,true);
const save = (db,row,status='completed',agency='alislah',confirmed=true)=>rpc(db,'s13_central_task_status',agency,row.id,status,row.revision,row.version,confirmed);
const denied = e=>e.code==='42501';
const keys=['staff.view','staff.task.view','staff.task.edit','lead.view','inquiry.view','passport.view','visa.view','medical.view','bmet.view',
  'flight.view','iqama.view','document.view','audit.view','finance.receipt.view','finance.report.view'];

test('Central dashboard SQL on an isolated authority and agency catalog',async t=>{
  const db=new PGlite();
  try {
    await seedSprint13(db);
    await t.test('verified role and zero, one, two or three assigned agencies among 106',async()=>{
      assert.equal((await db.query('select count(*)::int n from lead_routing.agency')).rows[0].n,106);
      await assert.rejects(directory(db),e=>e.code==='28000');
      await sign(db,master); await assert.rejects(directory(db),denied);
      assert.equal((await assign(db,null)).ok,true);
      for(const [i,selected] of [[],['alislah'],['alislah','mahmuda'],['alislah','mahmuda','test-101']].entries()) {
        if(i){await sign(db,master);await assign(db,selected[i-1],i===1?keys:i===2?['staff.view']:['finance.receipt.view']);}
        await sign(db,central);assert.deepEqual((await directory(db)).agencies.map(a=>a.id),selected);
      }
      assert.equal((await assign(db,'srp')).code,'FORBIDDEN');
      await sign(db,master);assert.equal((await assign(db,'srp')).code,'AGENCY_LIMIT');
      assert.equal((await assign(db,'mahmuda',['staff.view'])).ok,true);
      await assign(db,'alislah',['staff.view'],'active',null,outsider,'agency_admin');
      await sign(db,outsider);await assert.rejects(directory(db),denied);await assert.rejects(section(db,'alislah','staff'),denied);
      await sign(db,central);await assert.rejects(rpc(db,'s12_master_overview'),denied);
      await assert.rejects(section(db,'srp','overview'),denied);
      await assert.rejects(db.query("select app_private.s13_page('srp','finance','','',0,10,'[\"finance.receipt.view\"]')"),denied);
      await assert.rejects(db.query('select * from app_private.s13_central_sources'),denied);
    });
    await t.test('exact permission selection, stable paging and sanitized processing and ledger fields',async()=>{
      const all=await section(db,'alislah','overview');
      assert.equal(all.metrics.find(m=>m.key==='financeReport').value,'1200.00');
      assert.equal(all.metrics.find(m=>m.key==='outstandingDue').value,'1000.00');
      assert.equal(all.metrics.find(m=>m.key==='overdue').value,2);
      assert.equal(all.metrics.find(m=>m.key==='interviews').state,'unavailable');
      assert.equal((await section(db,'alislah','flight')).state,'empty');
      const roster=await section(db,'alislah','staff');const firstMember=roster.rows.find(r=>r.id==='1');
      assert.equal(firstMember.label,'Fixture Staff One');assert.match(firstMember.detail,/ফলো-আপ 1.*পেরিয়েছে 1.*ইনকোয়ারি 0/);
      assert.equal((await section(db,'mahmuda','staff')).rows[0].detail,undefined);
      assert.equal((await section(db,'alislah','iqama')).state,'empty','default In Room alone is not placement evidence');
      await db.exec('reset role');await db.exec("update public.passport_list set iqama_no='PRIVATE-DOCUMENT-SENTINEL',status='Flight Confirmed' where id=201");
      await sign(db,central);const iqama=await section(db,'alislah','iqama');assert.equal(iqama.rows[0].status,'issued');
      assert.doesNotMatch(JSON.stringify(iqama),/PRIVATE-DOCUMENT/);assert.equal((await section(db,'alislah','flight')).rows[0].status,'confirmed');
      const docs=await section(db,'alislah','documents');assert.equal(docs.rows[0].status,'recorded');
      for(const view of ['passport','visa','medical','bmet','iqama','leads','inquiries','documents','tasks','finance','financeReport']) {
        const d=await section(db,'alislah',view);assert.doesNotMatch(JSON.stringify(d),/UNPUBLISHED_INTERNAL_NOTE|private\.invalid|SYNTHETIC-PASSPORT|Synthetic applicant|987654/);
      }
      const first=await section(db,'alislah','finance','','',0,1),second=await section(db,'alislah','finance','','',1,1);
      assert.match(first.rows[0].detail,/30.00 BDT/);assert.match(second.rows[0].detail,/1200.00 BDT/);
      assert.equal(first.total,2);assert.equal(first.hasMore,true);assert.notEqual(first.rows[0].id,second.rows[0].id);assert.equal(second.hasMore,false);
      assert.equal((await section(db,'alislah','finance','301','approved')).rows[0].id,'301');
      assert.equal((await section(db,'alislah','finance','absent')).state,'empty');
      assert.equal((await section(db,'test-101','finance')).state,'unavailable');
      await assert.rejects(section(db,'mahmuda','finance'),denied);
      const restricted=await section(db,'mahmuda','overview');
      assert.ok(restricted.metrics.filter(m=>['financeReport','finance','pending','outstandingDue'].includes(m.key)).every(m=>m.value===null && m.state==='denied'));
      await assert.rejects(section(db,'alislah','finance','','',0,200),e=>e.code==='22023');
    });
    await t.test('20-row roster pages and search isolate identical local staff IDs across 102 populated agencies', async () => {
      const selected = 'test-101';
      await db.exec('begin');
      try {
        await db.exec('reset role');
        // Each tenant owns local IDs 1–47. Even the unassigned agencies have the same searchable label prefix.
        await db.exec(`insert into lead_routing.staff(agency,id,position,active,suspended,on_leave,membership_verified_until)
          select a.id,n::text,n,true,n%5=0,false,now()+interval '1 year'
          from lead_routing.agency a cross join generate_series(1,47) n where a.id like 'test-%' or a.id='srp';
          insert into lead_routing.phase4_staff_roster(agency,staff,staff_name)
          select s.agency,s.id,'Common member '||s.id||case when s.agency='test-101' then ' · selected' else ' · outside' end
          from lead_routing.staff s where s.agency like 'test-%' or s.agency='srp';`);
        await sign(db, master);
        assert.equal((await assign(db, selected, ['staff.view'])).code, 'OK');
        await sign(db, central);
        const received = [];
        for (const [offset, expectedSize, hasMore] of [[0,20,true], [20,20,true], [40,7,false], [60,0,false]]) {
          const page = await section(db, selected, 'staff', 'Common member', '', offset);
          assert.equal(page.total, 47); assert.equal(page.hasMore, hasMore);
          assert.equal(page.rows.length, expectedSize);
          assert.ok(page.rows.every(row => row.label === `Common member ${row.id} · selected`));
          received.push(...page.rows.map(row => row.id));
        }
        assert.deepEqual(received, Array.from({length:47}, (_, i) => String(47-i)));
        const search = await section(db, selected, 'staff', 'Common member 3');
        assert.equal(search.total, 11); assert.equal(search.hasMore, false);
        const suspended = await section(db, selected, 'staff', 'Common member', 'suspended');
        assert.deepEqual(suspended.rows.map(row => row.id), ['45','40','35','30','25','20','15','10','5']);
        assert.equal(suspended.total, 9); assert.equal(suspended.hasMore, false);
        const hidden = await section(db, selected, 'staff', 'outside');
        assert.equal(hidden.state, 'empty'); assert.equal(hidden.total, 0); assert.deepEqual(hidden.rows, []);
        await assert.rejects(section(db, 'srp', 'staff', 'Common member'), denied);
      } finally { await db.exec('rollback'); }
    });
    await t.test('receipt source proof, malformed ledger, and receipt versus financial report permission',async()=>{
      await sign(db,master);await assign(db,'mahmuda',['finance.report.view']);await sign(db,central);
      const missing=await section(db,'mahmuda','financeReport'); assert.equal(missing.total,null);assert.equal(missing.state,'unavailable');
      await assert.rejects(section(db,'mahmuda','finance'),denied);
      await db.exec('reset role');await db.exec(`insert into app_private.s13_central_sources values('mahmuda','receipts',now()-interval '1 day',now()+interval '1 day','synthetic fixture')`);
      await sign(db,central);const peer=await section(db,'mahmuda','financeReport');assert.equal(peer.metrics[0].value,'987654.00');assert.equal(peer.rows.length,0);
      assert.equal(peer.metrics.find(m=>m.key==='outstandingDue').state,'unavailable');
      await db.exec('reset role');await db.exec("update public.money_receipts set amount=null where id=301");await sign(db,central);
      assert.equal((await section(db,'alislah','financeReport')).metrics[0].state,'unavailable');
      await db.exec('reset role');await db.exec("update public.money_receipts set amount=1200 where id=301; update public.passport_list set paid=201 where id=201");
      await sign(db,central);assert.equal((await section(db,'alislah','financeReport')).metrics.find(m=>m.key==='outstandingDue').value,null);
      await db.exec('reset role');await db.exec("update public.passport_list set paid=200 where id=201; update app_private.s13_central_sources set verified_at=now()-interval '2 days',verified_until=now()-interval '1 day'");
      await sign(db,central);assert.equal((await section(db,'mahmuda','financeReport')).state,'unavailable');
      await db.query("select set_config('request.jwt.claims',(auth.jwt()||jsonb_build_object('iss','https://unrelated.invalid'))::text,false)");
      assert.equal((await section(db,'alislah','finance')).state,'unavailable');await sign(db,central);
    });
    await t.test('task status uses existing current assignee, record, revision, confirmation and journal',async()=>{
      const tasks=await section(db,'alislah','tasks');const own=tasks.rows.find(r=>r.id==='1301');const other=tasks.rows.find(r=>r.id==='1302');
      assert.equal(own.canEdit,true);assert.equal(other.canEdit,false);assert.equal(other.revision,undefined);
      await assert.rejects(save(db,{...own,id:'1303'}),denied);
      await assert.rejects(save(db,{...own,id:other.id}),denied);
      await assert.rejects(save(db,own,'completed','alislah',false),e=>e.code==='22023');
      await assert.rejects(save(db,{...own,revision:'a'.repeat(64)}),e=>e.code==='40001');
      await db.exec('reset role');await db.exec('update lead_routing.marketplace_write_control set enabled=false');await sign(db,central);
      assert.equal((await section(db,'alislah','tasks')).rows.find(r=>r.id===own.id).canEdit,false);await assert.rejects(save(db,own),denied);
      await db.exec('reset role');await db.exec('update lead_routing.marketplace_write_control set enabled=true');await sign(db,central);
      assert.equal((await save(db,own)).status,'completed');assert.equal((await save(db,own)).ok,true);
      assert.equal((await section(db,'alislah','tasks')).total,1);
      assert.equal((await section(db,'alislah','inquiries','1301')).rows[0].status,'completed');
      const after=(await section(db,'alislah','staff')).rows.find(r=>r.id==='1');assert.match(after.detail,/ফলো-আপ 0.*পেরিয়েছে 0.*ইনকোয়ারি 1/);
      const audit=await section(db,'alislah','audit');assert.ok(audit.rows.some(r=>r.label==='inquiry_work_updated'));
      await db.exec('reset role');assert.equal((await db.query("select note from lead_routing.marketplace_inquiry_work where conversation=1301")).rows[0].note,'UNPUBLISHED_INTERNAL_NOTE');
      assert.equal((await db.query("select count(*)::int n from lead_routing.audit where decision='inquiry_work_updated' and conversation=1301")).rows[0].n,1);
    });
    await t.test('permission and session revocation, suspension, expiry and rollback',async()=>{
      await sign(db,master);await assign(db,'alislah',['staff.view']);await sign(db,central);
      await assert.rejects(section(db,'alislah','tasks'),denied);await assert.rejects(section(db,'alislah','financeReport'),denied);
      await sign(db,master);await rpc(db,'s12_set_agency_access','alislah','suspended','0',true);await sign(db,central);
      await assert.rejects(section(db,'alislah','overview'),denied);
      await sign(db,master);await assign(db,'mahmuda',[],'revoked');await sign(db,central);await assert.rejects(section(db,'mahmuda','staff'),denied);
      await db.exec('reset role');await sign(db,master);await assign(db,'test-101',['finance.receipt.view'],'active',new Date(Date.now()+500).toISOString());
      await new Promise(r=>setTimeout(r,600));await sign(db,central);assert.deepEqual((await directory(db)).agencies,[]);
      await db.exec('reset role');await db.query('delete from auth.sessions where user_id=$1',[central]);await sign(db,central);await assert.rejects(directory(db),e=>e.code==='28000');
      await db.exec('reset role');await db.exec(await readFile(new URL('../../supabase/rollbacks/20261123202357_sprint13_central_dashboard.sql',import.meta.url),'utf8'));
      await sign(db,master);assert.equal((await rpc(db,'s12_master_overview')).agencies,106);await assert.rejects(directory(db),denied);
    });
  } finally {await db.close();}
});

const bin=process.env.PROBASH_TEST_PG_BIN, driver=process.env.PROBASH_TEST_PG_CLIENT;
test('concurrent verified assignments remain capped and an in-flight task sees a preceding committed revocation', {
  skip: !bin||!driver ? 'requires disposable native PostgreSQL binaries and pg client' : false,
},async()=>{
  const {execFile}=await import('node:child_process');const {randomBytes}=await import('node:crypto');
  const {mkdtemp,mkdir,rm,writeFile}=await import('node:fs/promises');const {join}=await import('node:path');
  const {promisify}=await import('node:util');const {pathToFileURL}=await import('node:url');
  const {default:{Client}}=await import(pathToFileURL(driver).href);
  const dir=await mkdtemp('/tmp/s13-pg-'), data=join(dir,'data'), socket=join(dir,'s'), pw=join(dir,'pw');
  const password=randomBytes(24).toString('hex'), clients=[];
  const run=(name,args)=>promisify(execFile)(join(bin,name),args,{env:{PATH:'/usr/bin:/bin',LC_ALL:'C',TZ:'UTC'},timeout:60000});
  let running=false;
  try{
    await mkdir(socket,{mode:0o700});await writeFile(pw,password+'\n',{mode:0o600});
    await run('initdb',['-D',data,'-U','fixture','--no-locale','--encoding=UTF8','--auth-host=reject','--auth-local=scram-sha-256','--pwfile='+pw]);await rm(pw);
    await writeFile(join(data,'postgresql.auto.conf'),`listen_addresses=''\nunix_socket_directories='${socket}'\nunix_socket_permissions=0700\nport=34563\nstatement_timeout='10s'\n`);
    await run('pg_ctl',['-D',data,'-l',join(dir,'log'),'-w','start']);running=true;
    for(let i=0;i<6;i++){const c=new Client({host:socket,port:34563,user:'fixture',database:'postgres',password});await c.connect();clients.push(c);}
    const [admin,user,...masters]=clients;
    await seedSprint13({exec:q=>admin.query(q),query:(...args)=>admin.query(...args)});
    await Promise.all(masters.map(c=>sign(c,master)));await sign(user,central);
    await assign(masters[0],'alislah',['staff.task.view','staff.task.edit']);
    const outcomes=await Promise.all(masters.map((c,i)=>assign(c,'test-'+(i+1),['agency.view'])));
    assert.deepEqual(outcomes.map(r=>r.code).sort(),['AGENCY_LIMIT','AGENCY_LIMIT','OK','OK']);
    assert.equal((await directory(user)).agencies.length,3);
    const row=(await section(user,'alislah','tasks')).rows.find(r=>r.id==='1301');assert.ok(row.canEdit);
    const writer=masters[0];await writer.query('begin');await assign(writer,'alislah',[],'revoked');
    const backend=(await user.query('select pg_backend_pid() pid')).rows[0].pid;
    const delayed=assert.rejects(save(user,row),denied);
    try {
      // Wait for PostgreSQL itself to confirm this request is waiting on its authorization lock.
      let waiting=false;
      for(let i=0;i<80&&!waiting;i++){
        waiting=(await admin.query("select wait_event_type='Lock' waiting from pg_stat_activity where pid=$1",[backend])).rows[0]?.waiting;
        if(!waiting)await new Promise(resolve=>setTimeout(resolve,10));
      }
      assert.ok(waiting,'task attempted the protected write before revocation committed');
    } finally {await writer.query('commit');}
    await delayed;assert.equal((await directory(user)).agencies.length,2);
    assert.equal((await admin.query('select status from lead_routing.marketplace_inquiry_work where conversation=1301')).rows[0].status,'in_progress');
  }finally{
    try{await Promise.all(clients.map(c=>c.end()));if(running)await run('pg_ctl',['-D',data,'-w','-m','fast','stop']);}
    finally{await rm(dir,{recursive:true,force:true});}
  }
});
