import assert from 'node:assert/strict';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';
import {seedSprint15} from '../fixtures/sprint15-staff.mjs';
import {seedSprint16,applySprint16,rollbackSprint16,signInMarketing as sign,marketingId as actor,masterId as master,opsId as other,orgId as org,marketingKeys as keys} from '../fixtures/sprint16-marketing.mjs';
const rpc=async(db,fn,...args)=>(await db.query('select public.'+fn+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') value',args)).rows[0].value;
const page=(db,section,agency='alislah',q='',status='',offset=0,limit=20)=>rpc(db,'s16_marketing_workspace',agency,section,q,status,offset,limit);
const detail=(db,section,id=section==='leads'?1601:1602,agency='alislah')=>rpc(db,'s16_marketing_detail',agency,section,id);
const edit=(db,section,id,action,value,revision,confirm=true)=>rpc(db,'s16_marketing_update','alislah',section,id,action,value,revision,confirm);
const grant=(db,k=keys,state='active',agency='alislah')=>rpc(db,'s11_set_agency_grant',actor,'marketing_staff',agency,state,k,null,true);
const ctx=db=>rpc(db,'s16_marketing_context');
const deny=e=>e.code==='42501',stale=e=>e.code==='40001';
const metric=(p,key)=>p.metrics.find(m=>m.key===key);
const scoped=async(db,work)=>{await db.exec('reset role; begin');try{await work();}finally{await db.exec('rollback');}};
test('Sprint 16 migration preserves Sprint 15 when optional marketing sources are absent',async()=>{
 const db=new PGlite();try{
  await seedSprint15(db);await db.exec('reset role');await applySprint16(db);
  await sign(db,master);await assert.rejects(ctx(db),deny);
  await rpc(db,'s11_set_agency_grant',other,'marketing_staff','alislah','active',keys,null,true);
  await sign(db,other);const p=await page(db,'overview');
  for(const k of ['leads','adLeads','tasks','campaigns'])assert.deepEqual([metric(p,k).state,metric(p,k).value],['unavailable',null]);
 }finally{await db.close();}
});
test('Marketing source, permission and personal assignment contracts',async t=>{
 const db=new PGlite();try{await seedSprint16(db);
  await t.test('verified identity, explicit dashboard key, independently permitted agency selection',async()=>{
   for(const id of [master,other]){await sign(db,id);await assert.rejects(ctx(db),deny);}
   await sign(db);assert.deepEqual((await ctx(db)).assignments.map(g=>[g.role,g.agencyId]),[['marketing_staff','alislah']]);
   for(const fn of ['s14_agency_context','s15_staff_context','s13_central_agencies','s12_master_overview'])await assert.rejects(rpc(db,fn),deny);
   for(const q of ['select * from app_private.s16_marketing_events','select * from app_private.s16_lead_intents',"select * from app_private.s16_lead_rows('alislah',null)"])await assert.rejects(db.query(q),deny);
   await assert.rejects(page(db,'leads','test-101'),deny);await assert.rejects(detail(db,'leads',1604),deny);
   await scoped(db,async()=>{
    await sign(db,master);await grant(db,keys.filter(k=>k!=='marketing.dashboard.view'));await sign(db);await assert.rejects(ctx(db),deny);
   });
   await scoped(db,async()=>{
    await sign(db,master);await grant(db,['marketing.dashboard.view','lead.view']);await sign(db);
    assert.equal((await page(db,'leads')).total,1);
    const lead=await detail(db,'leads');assert.deepEqual(lead.actions,[]);assert.equal(lead.historyState,'denied');
    assert.deepEqual([metric(await page(db,'overview'),'tasks').state,metric(await page(db,'overview'),'tasks').value],['denied',null]);
    await assert.rejects(page(db,'analytics'),deny);
   });
  });
  await t.test('authenticated CRM table permissions, eligible source and record projections retain private fields',async()=>{
   await sign(db);
   const d=await detail(db,'leads');assert.equal(d.record.status,'new');assert.equal(d.record.source,'website');assert.equal(d.record.owner,'self');
   assert.doesNotMatch(JSON.stringify(d),/PRIVATE_|Synthetic Marketing|phone|@|s16-marketing/);
   assert.deepEqual((await page(db,'adLeads')).rows.map(r=>[r.id,r.status,r.source]),[['1603','submitted','lead_ads']]);
   assert.deepEqual((await detail(db,'adLeads',1603)).actions,[]);await assert.rejects(edit(db,'adLeads',1603,'status','New','0'.repeat(64)),deny);
   await assert.rejects(detail(db,'inquiries',1302),deny);
   const p=await page(db,'analytics');assert.equal(metric(p,'responseMinutes').value,5);assert.equal(metric(p,'leadSource_website').value,1);
   assert.equal(metric(p,'convertedLeads').value,0);assert.equal(metric(p,'overdue').value,0);assert.equal(metric(p,'campaigns').state,'unavailable');
   await scoped(db,async()=>{await db.exec('create policy s16_extra_native_restriction on public.leads as restrictive for select to authenticated using(false)');
    await sign(db);assert.deepEqual([(await page(db,'leads')).state,(await page(db,'leads')).total],['unavailable',null]);});
   await scoped(db,async()=>{await db.query("update public.app_record_ownership set assigned_user_id=$1 where table_name='leads' and record_id='1601'",[other]);
    await sign(db);assert.equal((await page(db,'leads')).state,'empty');await assert.rejects(detail(db,'leads'),deny);});
   await scoped(db,async()=>{await db.exec("update lead_routing.staff set suspended=true where agency='alislah' and id='160'");await sign(db);
    assert.equal((await page(db,'tasks')).state,'unavailable');assert.equal(metric(await page(db,'overview'),'adLeads').value,null);});
  });
  await t.test('native RLS, immutable confirmed lead changes, stale/duplicate status, calendar date, forged marker and watched-column pairing',async()=>{
   await sign(db);const d=await detail(db,'leads');
   await assert.rejects(edit(db,'leads',1601,'status','Interested',d.revision,false),e=>e.code==='22023');
   await assert.rejects(edit(db,'leads',1601,'assign','fake',d.revision),deny);
   await assert.rejects(edit(db,'leads',1601,'status','Unverified',d.revision),e=>e.code==='22023');
   await scoped(db,async()=>{await db.exec('create policy s16_restrict_update on public.leads as restrictive for update to authenticated using(false)');
    await sign(db);await assert.rejects(edit(db,'leads',1601,'status','Interested',d.revision),deny);});
   await scoped(db,async()=>{await sign(db);await db.query("select set_config('probashlink.s16_lead_intent','00000000-0000-4000-8000-000000000001',true)");
    await assert.rejects(db.query("update public.leads set status='Interested' where id=1601"),deny);});
   await scoped(db,async()=>{await sign(db);await db.query("select s16_marketing_gateway.prepare('alislah','leads',1601,'status','Interested',$1,true)",[d.revision]);
    await assert.rejects(db.query("update public.leads set status='Interested',next_followup_date=current_date+3 where id=1601"),e=>e.code==='22023');});
   await sign(db);assert.equal((await edit(db,'leads',1601,'status','Interested',d.revision)).ok,true);
   assert.equal((await edit(db,'leads',1601,'status','Interested',d.revision)).ok,true);
   await assert.rejects(edit(db,'leads',1601,'status','Lost',d.revision),stale);
   let fresh=await detail(db,'leads');assert.equal(fresh.record.status,'interested');assert.equal(fresh.history.length,1);
   const date=new Date(Date.now()+5*86400000).toISOString().slice(0,10);await edit(db,'leads',1601,'followup',date,fresh.revision);
   fresh=await detail(db,'leads');assert.equal(fresh.record.followUpAt,date);await edit(db,'leads',1601,'followup',null,fresh.revision);
   assert.equal((await detail(db,'leads')).record.followUpAt,null);assert.equal((await page(db,'activity')).total,3);
   await db.exec('reset role');assert.equal((await db.query('select count(*)::int n from app_private.s16_lead_intents')).rows[0].n,0);
   await assert.rejects(db.query("update app_private.s16_marketing_events set action='status'"),deny);
  });
  await t.test('inquiry notes and work task CAS preserve one existing native record; every exposed action checks its own permission',async()=>{
   await sign(db);const d=await detail(db,'inquiries');assert.equal(d.note,'Synthetic inquiry note');
   const task=await detail(db,'tasks');assert.equal(task.note,null);assert.ok(!task.actions.includes('note'));
   const due=new Date(Date.now()+86400000).toISOString();await edit(db,'tasks',1602,'followup',due,task.revision);
   await assert.rejects(edit(db,'inquiries',1602,'note','Private new note',d.revision),stale);
   let fresh=await detail(db,'inquiries');await edit(db,'inquiries',1602,'note','Private new note',fresh.revision);
   fresh=await detail(db,'inquiries');assert.equal(fresh.note,'Private new note');assert.doesNotMatch(JSON.stringify(await page(db,'inquiries')),/Private new note/);
   await edit(db,'inquiries',1602,'status','completed',fresh.revision);assert.equal((await detail(db,'inquiries')).record.followUpAt,null);
   await scoped(db,async()=>{await db.query("update public.app_record_ownership set assigned_user_id=$1 where table_name='leads' and record_id='1601'",[other]);await sign(db);
    const visible=await page(db,'activity');assert.equal(metric(visible,'crmActivity').value,0);assert.ok(visible.rows.every(r=>!r.id.startsWith('marketing-')));
    await db.exec("reset role;update lead_routing.conversation set staff='remote-exact',version=version+1 where id=1602");await sign(db);
    assert.equal((await page(db,'activity')).rows.length,0);
   });
   await sign(db);
   const a=await page(db,'activity');assert.ok(a.rows.some(r=>r.label==='inquiry_work_updated'));assert.doesNotMatch(JSON.stringify(a),/Private new note/);
   await scoped(db,async()=>{await sign(db,master);await grant(db,['marketing.dashboard.view','inquiry.view','staff.task.view','staff.task.edit']);await sign(db);
    assert.deepEqual((await detail(db,'inquiries')).actions,[]);assert.equal((await detail(db,'inquiries')).note,null);await assert.rejects(edit(db,'inquiries',1602,'note','No','0'.repeat(64)),deny);
   });
  });
  await t.test('106 agencies, independent agency-specific Lead Ads, disjoint 20/20/3 searchable CRM pages with foreign lookalikes',async()=>{
   await scoped(db,async()=>{
    assert.equal((await db.query('select count(*)::int n from lead_routing.agency')).rows[0].n,106);
    await db.exec("insert into public.leads(id,status,assigned_to,source,created_at) select 16100+n,'Qualified','s16-marketing','referral',now() from generate_series(1,43)n");
    await db.query("insert into public.app_record_ownership select 'leads',id::text,$1,now(),$2 from public.leads where id>16100",[org,actor]);
    await db.exec("insert into public.leads(id,status,assigned_to,source,created_at) select 18000+n,'Qualified','s16-marketing','referral',now() from generate_series(1,1111)n");
    await db.query("insert into public.app_record_ownership select 'leads',id::text,md5((id%101)::text)::uuid,now(),$1 from public.leads where id>18000",[actor]);
    await db.exec("update lead_routing.agency set approved=true,connection_verified_until=now()+interval '1 year' where id='test-101'");
    await db.query("insert into lead_routing.staff(agency,id,position,active,suspended,membership_verified_until,auth_user_id) values('test-101','x',1,true,false,now()+interval '1 year',$1)",[actor]);
    await db.exec("insert into lead_routing.conversation(id,agency,staff,version) values(1609,'test-101','x',1);insert into lead_routing.marketplace_ad_lead values('11111','22222','55555',1609,now(),'{}')");
    await sign(db,master);await grant(db,keys,'active','test-101');await sign(db);
    assert.equal((await ctx(db)).assignments.length,2);const seen=new Set();for(const [offset,count] of [[0,20],[20,20],[40,3]]){
      const p=await page(db,'leads','alislah','referral','qualified',offset);assert.equal(p.total,43);assert.equal(p.rows.length,count);assert.equal(p.hasMore,offset<40);
      for(const r of p.rows){assert.ok(!seen.has(r.id));assert.ok(+r.id<18000);seen.add(r.id);}
    }
    assert.equal((await page(db,'leads','alislah','18001')).total,0);assert.equal((await page(db,'leads','test-101')).state,'unavailable');
    assert.deepEqual((await page(db,'adLeads','test-101')).rows.map(r=>r.id),['1609']);await assert.rejects(detail(db,'adLeads',1609,'alislah'),deny);
   });
  });
  await t.test('rollback retains immutable history, revocation and expired session stop fresh queries',async()=>{
   await db.exec('reset role');await assert.rejects(rollbackSprint16(db),/REVIEW_ACTIVE_MARKETING_GRANTS/);await db.exec('rollback');
   await sign(db,master);await grant(db,[],'revoked');await sign(db);await assert.rejects(ctx(db),deny);await assert.rejects(page(db,'tasks'),deny);
   await sign(db,master);await grant(db,keys);await db.exec('reset role');await db.query('update auth.sessions set not_after=now() where user_id=$1',[actor]);await sign(db);
   await assert.rejects(ctx(db),e=>e.code==='28000');await sign(db,master);await grant(db,[],'revoked');await db.exec('reset role');
   // A downgrade moves the existing relation. Verify the same objects and immutable history across two cycles.
   const snapshot=async schema=>(await db.query(`select c.oid::text table_id,t.oid::text trigger_id,
     (select array_agg(i.indexrelid::text order by i.indexrelid) from pg_index i where i.indrelid=c.oid) indexes,
     pg_get_serial_sequence($1,'id')::regclass::oid::text sequence_id,
     (select jsonb_agg(to_jsonb(e) order by e.id) from ${schema}.s16_marketing_events e) events
     from pg_class c join pg_trigger t on t.tgrelid=c.oid and t.tgname='s16_marketing_events_append_only'
     where c.oid=to_regclass($1)`,[schema+'.s16_marketing_events'])).rows[0];
   const before=await snapshot('app_private');assert.ok(before.events.length>=3);
   await rollbackSprint16(db);assert.deepEqual(await snapshot('sprint16_downgrade_archive'),before);
   await applySprint16(db);assert.deepEqual(await snapshot('app_private'),before);
   await assert.rejects(db.query('delete from app_private.s16_marketing_events'),deny);
   await rollbackSprint16(db);assert.deepEqual(await snapshot('sprint16_downgrade_archive'),before);
  });
 }finally{await db.close();}
});
const pgBin=process.env.PROBASH_TEST_PG_BIN,pgDriver=process.env.PROBASH_TEST_PG_CLIENT;
test('native PostgreSQL serializes concurrent lead edits, exact replay and an already pending grant revocation', {
 skip:!pgBin||!pgDriver?'requires private native PostgreSQL and pg client':false,
},async()=>{
 const {execFile}=await import('node:child_process');const {promisify}=await import('node:util');
 const {randomBytes}=await import('node:crypto');const {mkdtemp,mkdir,writeFile,rm}=await import('node:fs/promises');
 const {join}=await import('node:path');const {pathToFileURL}=await import('node:url');const {default:{Client}}=await import(pathToFileURL(pgDriver).href);
 const dir=await mkdtemp('/tmp/s16-pg-'),data=join(dir,'data'),socket=join(dir,'socket'),pw=join(dir,'pw'),password=randomBytes(24).toString('hex');
 const run=(bin,args)=>promisify(execFile)(join(pgBin,bin),args,{env:{PATH:'/usr/bin:/bin',LC_ALL:'C',TZ:'UTC'},timeout:60000});
 let running=false;const clients=[];
 try{
   await mkdir(socket,{mode:0o700});await writeFile(pw,password+'\n',{mode:0o600});
   await run('initdb',['-D',data,'-U','fixture','--no-locale','--encoding=UTF8','--auth-host=reject','--auth-local=scram-sha-256','--pwfile='+pw]);await rm(pw);
   await writeFile(join(data,'postgresql.auto.conf'),`listen_addresses=''\nunix_socket_directories='${socket}'\nunix_socket_permissions=0700\nport=34566\nstatement_timeout='12s'\n`);
   await run('pg_ctl',['-D',data,'-l',join(dir,'log'),'-w','start']);running=true;
   for(let n=0;n<4;n++){const c=new Client({host:socket,port:34566,user:'fixture',database:'postgres',password});await c.connect();clients.push(c);}
   const [sql,left,right,owner]=clients;
   await seedSprint16({exec:q=>sql.query(q),query:(...args)=>sql.query(...args)});
   await Promise.all([sign(left),sign(right),sign(owner,master)]);
   const d=await detail(left,'leads');
   const racers=await Promise.allSettled([edit(left,'leads',1601,'status','Interested',d.revision),edit(right,'leads',1601,'status','Qualified',d.revision)]);
   assert.deepEqual(racers.map(r=>r.status).sort(),['fulfilled','rejected']);assert.equal(racers.find(r=>r.status==='rejected').reason.code,'40001');
   let fresh=await detail(left,'leads');const once=await Promise.all([edit(left,'leads',1601,'status','Converted',fresh.revision),edit(right,'leads',1601,'status','Converted',fresh.revision)]);
   assert.ok(once.every(r=>r.ok));assert.equal((await sql.query("select count(*)::int n from app_private.s16_marketing_events where section='leads'")).rows[0].n,2);
   fresh=await detail(left,'leads');await owner.query('begin');await grant(owner,[],'revoked');
   const {pid}=(await left.query('select pg_backend_pid() pid')).rows[0];const delayed=assert.rejects(edit(left,'leads',1601,'status','Lost',fresh.revision),deny);
   try{let blocked=false;for(let i=0;i<100&&!blocked;i++){
     blocked=(await sql.query("select wait_event_type='Lock' blocked from pg_stat_activity where pid=$1",[pid])).rows[0]?.blocked;
     if(!blocked)await new Promise(resolve=>setTimeout(resolve,10));
   }assert.ok(blocked,'Marketing mutation should wait for the grant change');}finally{await owner.query('commit');}
   await delayed;assert.equal((await sql.query('select status from public.leads where id=1601')).rows[0].status,'Converted');
 } finally {
   try {await Promise.all(clients.map(c=>c.end()));if(running)await run('pg_ctl',['-D',data,'-m','fast','-w','stop']);}
   finally {await rm(dir,{recursive:true,force:true});}
 }
});
