import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';
import {seedHybridEngine,seedRates,signInWorkflow,signInLegacyHr,signOut,setRegistryWrites,masterId,agencyAdminId,opsId,leaderId,firstMemberId,legacyHrId} from '../fixtures/hybrid-workflow-engine.mjs';

// Hybrid Workflow Engine, step 1 (owner, 28 Nov 2026): agencies from one registry row, a stage catalog as data,
// one current state per (agency, passport, stage) with an append-only history, and a Master-only provisioning RPC
// under the existing registry governance. Prepared migration exercised in an in-memory Postgres; nothing hosted.

const rpc=async(db,name,args)=>{
 const placeholders=args.map((_,i)=>'$'+(i+1)).join(',');
 return (await db.query(`select public.${name}(${placeholders}) value`,args)).rows[0].value;
};
const registry=db=>rpc(db,'app_workflow_registry',[]);
const board=(db,company)=>rpc(db,'app_workflow_board_read',[company,'{}']);
const queue=(db,company,stage,payload={})=>rpc(db,'app_workflow_queue_read',[company,stage,JSON.stringify(payload)]);
const passport=(db,company,id)=>rpc(db,'app_workflow_passport_read',[company,id]);
const intake=(db,company,payload,request=randomUUID())=>rpc(db,'app_workflow_passport_intake',[company,JSON.stringify(payload),request]);
const update=(db,company,id,stage,revision,status,more={},request=randomUUID())=>
 rpc(db,'app_workflow_stage_update',[company,id,stage,revision,status,more.scheduledFor??null,more.note??null,request]);
const provision=(db,slug,name,more={})=>rpc(db,'app_provision_agency',[slug,name,more.license??null,more.logoUrl??null,more.brandColor??null,more.request??randomUUID(),more.kind??null]);
const backfill=(db,dryRun)=>rpc(db,'app_workflow_backfill_alislah',[dryRun]);

async function refused(db,call,code='42501',message){
 await db.exec('savepoint expected_refusal');
 try{await assert.rejects(call(),e=>e.code===code&&(message===undefined||e.message===message),message??code);}
 finally{await db.exec('rollback to expected_refusal;release expected_refusal');}
}
async function clean(db,fn){await db.exec('reset role;begin');try{await fn();}finally{await db.exec('rollback;reset role');}}
const owner=async(db,sql,args=[])=>{await db.exec('reset role');const r=await db.query(sql,args);return r.rows;};
const stateOf=async(db,legacy,stage)=>(await owner(db,"select s.status,s.scheduled_for::text as scheduled_for,s.note,s.revision,s.order_id from central_services_private.stage_states s join central_services_private.passports p on p.id=s.passport_id where p.legacy_passport_id=$1 and s.stage=$2",[legacy,stage]))[0];
const eventsOf=async(db,legacy,stage)=>owner(db,"select previous_status,status,source from central_services_private.stage_events e join central_services_private.passports p on p.id=e.passport_id where p.legacy_passport_id=$1 and e.stage=$2 order by e.id",[legacy,stage]);

test('Hybrid Workflow Engine step 1',async t=>{
 const db=new PGlite();try{
  await seedHybridEngine(db);

  await t.test('the registry is the existing agency table, seeded from the marketplace profile, and the engine CHECK became a foreign key',()=>clean(db,async()=>{
   const rows=await owner(db,"select id,name,active,position from lead_routing.agency where id in ('alislah','ayman','mahmuda','srp','thawabet') order by id");
   assert.deepEqual(rows.map(r=>[r.id,r.name,r.active]),[['alislah','Fixture ALISLAH',true],['ayman','Fixture AYMAN',true],['mahmuda','Fixture MAHMUDA',true],['srp','Fixture SRP',true],['thawabet','Fixture THAWABET',true]],'names come from marketplace_profile.display_name');
   assert.equal((await owner(db,'select count(*)::int n from lead_routing.agency where position is null'))[0].n,0);
   const checks=await owner(db,"select conname from pg_constraint where conrelid='central_services_private.company_config'::regclass and conname in ('company_config_company_check','company_config_company_fkey')");
   assert.deepEqual(checks.map(c=>c.conname),['company_config_company_fkey']);
   await refused(db,()=>db.query("insert into central_services_private.company_config(company,office_name) values('ghost','Ghost')"),'23503');
   // The live marketplace registration RPC inserts (id, position) only: the registry must still accept that.
   await db.query("insert into lead_routing.agency(id,position) select 'live-registered',max(position)+1 from lead_routing.agency");
   assert.deepEqual(await owner(db,"select name,active from lead_routing.agency where id='live-registered'"),[{name:null,active:true}]);
   assert.deepEqual(await owner(db,"select legacy_fee_stages from central_services_private.company_config where company='alislah'"),[{legacy_fee_stages:['medical','takamul','manpower']}]);
  }));

  await t.test('the catalog carries the eight Saudi stages in order; orders and rates only accept paid stages',()=>clean(db,async()=>{
   const catalog=await owner(db,'select key,kind,position from central_services_private.stage_catalog order by position');
   assert.deepEqual(catalog.map(c=>c.key),['medical','takamul','police','mofa','okala','visa','manpower','ticket']);
   assert.deepEqual(catalog.filter(c=>c.kind==='paid_service').map(c=>c.key),['medical','takamul','manpower']);
   const rate=(service)=>db.query('insert into central_services_private.rates(company,service,amount_minor,reason,created_by) values($1,$2,100000,$3,$4)',['alislah',service,'Fixture rate for the engine tests',masterId]);
   await rate('medical');
   await refused(db,()=>rate('mofa'),'22023','SERVICE_NOT_PAID_STAGE');
   await refused(db,()=>rate('visa2'),'22023','SERVICE_NOT_PAID_STAGE'); // the paid-stage trigger answers before the foreign key
  }));

  await t.test('only the Master provisions an agency, under the registry kill switch; it is idempotent, inert for lead routing and visible to the Master at once',()=>clean(db,async()=>{
   await signInWorkflow(db,agencyAdminId);
   await refused(db,()=>provision(db,'demo-agency','Demo Agency'),'42501','MASTER_ONLY');
   await signInWorkflow(db,masterId);
   await refused(db,()=>provision(db,'demo-agency','Demo Agency'),'42501','REGISTRY_WRITES_DISABLED');
   await setRegistryWrites(db,true);
   await signInWorkflow(db,masterId);
   await refused(db,()=>provision(db,'Demo Agency!','Demo Agency'),'22023','INVALID_AGENCY_SLUG');
   await refused(db,()=>provision(db,'all','All agencies'),'22023','INVALID_AGENCY_SLUG');
   await refused(db,()=>provision(db,'demo-agency',' '),'22023','AGENCY_NAME_REQUIRED');
   await refused(db,()=>provision(db,'demo-agency','Demo Agency',{kind:'airline'}),'22023','INVALID_AGENCY_KIND');
   const first=await provision(db,'demo-agency','Demo Agency',{license:'RL-DEMO',brandColor:'#00C8E8'});
   assert.equal(first.ok,true);assert.equal(first.created,true);
   assert.equal(first.agency.id,'demo-agency');assert.equal(first.agency.name,'Demo Agency');assert.equal(first.agency.license,'RL-DEMO');
   assert.equal(first.agency.configured,true);assert.equal(first.agency.accessState,'active');
   assert.deepEqual(first.agency.ratesMissing,['medical','takamul','manpower'],'no fee is assumed');
   assert.deepEqual(first.agency.legacyFeeStages,[]);
   const again=await provision(db,'demo-agency','Another Name');
   assert.equal(again.created,false);assert.equal(again.agency.name,'Demo Agency','a repeat never overwrites');
   const [row]=await owner(db,"select approved,receiving,connection_verified_until,position,active from lead_routing.agency where id='demo-agency'");
   assert.deepEqual([row.approved,row.receiving,row.connection_verified_until,row.active],[false,false,null,true]);
   const [{next}]=await owner(db,"select max(position)+1 as next from lead_routing.agency where id<>'demo-agency'");
   assert.equal(row.position,next,'takes the next round-robin slot without touching the others');
   assert.deepEqual(await owner(db,"select state,revision from app_private.s12_agency_access where agency_id='demo-agency'"),[{state:'active',revision:0}],'inherited access row, activation stays with s12_set_agency_access');
   assert.equal((await owner(db,"select count(*)::int n from lead_routing.marketplace_profile where agency='demo-agency'"))[0].n,0,'no marketplace kind is guessed');
   assert.equal((await owner(db,"select count(*)::int n from lead_routing.marketplace_registry_audit where agency='demo-agency' and registered_by=$1",[masterId]))[0].n,1);
   assert.deepEqual(await owner(db,"select feature_enabled,enforcement_enabled,dispatch_enabled,office_name from central_services_private.company_config where company='demo-agency'"),[{feature_enabled:true,enforcement_enabled:false,dispatch_enabled:false,office_name:'Demo Agency'}]);
   await signInWorkflow(db,masterId);
   const travel=await provision(db,'demo-travel','Demo Travel',{kind:'travel'});
   assert.equal(travel.created,true);
   assert.deepEqual(await owner(db,"select kind,published,display_name from lead_routing.marketplace_profile where agency='demo-travel'"),[{kind:'travel',published:false,display_name:'Demo Travel'}]);
   await signInWorkflow(db,masterId);
   const listed=await registry(db);
   assert.equal(listed.master,true);
   assert.ok(listed.agencies.some(a=>a.id==='demo-agency'&&a.counts.medical.open===0),'the Master sees the new agency without any code change');
   assert.equal(listed.catalog.length,8);
   const matrix=await board(db,'all');
   assert.ok(matrix.agencies.some(a=>a.id==='demo-agency'));
   assert.equal(matrix.context.master,true);
   const added=await intake(db,'demo-agency',{passportNo:'dm1234567',candidateName:'Demo Candidate'});
   assert.equal(added.ok,true);assert.equal(added.passport.passportNo,'DM1234567');
   assert.equal((await board(db,'demo-agency')).agency.counts.medical.pending,1);
   await signInWorkflow(db,agencyAdminId);
   await refused(db,()=>board(db,'demo-agency'),'42501','COMPANY_ACCESS_DENIED');
   assert.ok(!(await registry(db)).agencies.some(a=>a.id==='demo-agency'));
  }));

  await t.test('intake creates every stage pending; processing stages move with a revision check, a note when going back, and a full history',()=>clean(db,async()=>{
   await signInWorkflow(db,agencyAdminId);
   const request=randomUUID();
   const made=await intake(db,'alislah',{passportNo:'ab1234567',candidateName:'Fixture Candidate',staffName:'Fixture Staff'},request);
   assert.equal(made.ok,true);
   assert.deepEqual(await intake(db,'alislah',{passportNo:'ab1234567',candidateName:'Fixture Candidate',staffName:'Fixture Staff'},request),made,'same request, same answer');
   await refused(db,()=>intake(db,'alislah',{passportNo:'ab1234567',candidateName:'Other'},request),'22023','REQUEST_CONFLICT');
   const id=made.passport.id;
   const detail=await passport(db,'alislah',id);
   assert.deepEqual(detail.stages.map(s=>[s.stage,s.status]),[['medical','pending'],['takamul','pending'],['police','pending'],['mofa','pending'],['okala','pending'],['visa','pending'],['manpower','pending'],['ticket','pending']]);
   assert.equal(detail.events.length,8);assert.ok(detail.events.every(e=>e.source==='intake'&&e.previousStatus===null&&e.status==='pending'));
   const mofa=detail.stages.find(s=>s.stage==='mofa');
   await refused(db,()=>update(db,'alislah',id,'mofa',mofa.revision,'scheduled'),'22023','SCHEDULE_DATE_REQUIRED');
   const scheduled=await update(db,'alislah',id,'mofa',mofa.revision,'scheduled',{scheduledFor:'2026-12-20'});
   assert.equal(scheduled.state.status,'scheduled');assert.equal(scheduled.state.scheduledFor,'2026-12-20');assert.equal(scheduled.state.revision,mofa.revision+1);
   assert.equal(scheduled.legacySynced,false,'a board-only candidate has no legacy row');
   await refused(db,()=>update(db,'alislah',id,'mofa',mofa.revision,'done'),'PT409','STAGE_CHANGED');
   await refused(db,()=>update(db,'alislah',id,'mofa',scheduled.state.revision,'not_applicable'),'22023','NOTE_REQUIRED');
   const done=await update(db,'alislah',id,'mofa',scheduled.state.revision,'done');
   assert.equal(done.state.status,'done');
   await refused(db,()=>update(db,'alislah',id,'mofa',done.state.revision,'pending',{note:'reopen'}),'22023','INVALID_STAGE_TRANSITION');
   await refused(db,()=>update(db,'alislah',id,'medical',1,'done'),'PT409','PAID_STAGE_USES_SERVICE_COMMAND');
   const skipped=await update(db,'alislah',id,'okala',1,'not_applicable',{note:'Direct visa, no OKALA'});
   assert.equal(skipped.state.status,'not_applicable');
   const after=await passport(db,'alislah',id);
   assert.deepEqual(after.events.filter(e=>e.stage==='mofa').map(e=>[e.previousStatus,e.status,e.scheduledFor,e.source]).reverse(),
    [[null,'pending',null,'intake'],['pending','scheduled','2026-12-20','board'],['scheduled','done',null,'board']]);
   const open=await queue(db,'alislah','mofa');
   assert.equal(open.items.length,0,'done rows leave the open queue');
   const all=await queue(db,'alislah','mofa',{status:'all',search:'ab12'});
   assert.equal(all.items.length,1);assert.equal(all.items[0].status,'done');assert.equal(all.canEdit,true);
   const counts=(await board(db,'alislah')).agency.counts;
   assert.equal(counts.mofa.done,1);assert.equal(counts.okala.notApplicable,1);assert.equal(counts.visa.pending,1);
  }));

  await t.test('a paid stage follows its central order for an engine-only candidate; the board never writes it',()=>clean(db,async()=>{
   await seedRates(db,'alislah');
   await signInWorkflow(db,agencyAdminId);
   const made=await intake(db,'alislah',{passportNo:'cd7654321',candidateName:'Order Candidate'});
   await db.exec('reset role');
   const orderId=randomUUID();
   const [{id:rateId}]=await owner(db,"select id from central_services_private.rates where company='alislah' and service='medical' and active");
   await db.query("insert into central_services_private.orders(id,company,service,passport_no,candidate_name,created_by,rate_id,amount_minor) values($1,'alislah','medical','CD7654321','Order Candidate',$2,$3,100000)",[orderId,masterId,rateId]);
   const state=async()=>(await owner(db,"select s.status,s.order_id,s.revision from central_services_private.stage_states s join central_services_private.passports p on p.id=s.passport_id where p.passport_no='CD7654321' and s.stage='medical'"))[0];
   assert.equal((await state()).status,'pending');
   assert.deepEqual(await owner(db,"select engine_passport_id=$1 as linked from central_services_private.orders where id=$2",[made.passport.id,orderId]),[{linked:true}],'the order learns the engine passport');
   await db.query("update central_services_private.orders set work_state='in_progress' where id=$1",[orderId]);
   assert.deepEqual([(await state()).status,(await state()).order_id],['in_progress',orderId]);
   await db.query("update central_services_private.orders set work_state='completed',completion_proof='fixture proof' where id=$1",[orderId]);
   assert.equal((await state()).status,'done');
   const events=await owner(db,"select previous_status,status,source from central_services_private.stage_events e join central_services_private.passports p on p.id=e.passport_id where p.passport_no='CD7654321' and e.stage='medical' order by e.id");
   assert.deepEqual(events,[{previous_status:null,status:'pending',source:'intake'},{previous_status:'pending',status:'in_progress',source:'order'},{previous_status:'in_progress',status:'done',source:'order'}]);
   // A takamul order for an engine passport needs no legacy bigint any more, and a failed result marks the stage failed.
   const takamulId=randomUUID();
   const [{id:takamulRate}]=await owner(db,"select id from central_services_private.rates where company='alislah' and service='takamul' and active");
   await db.query("insert into central_services_private.orders(id,company,service,passport_no,candidate_name,created_by,rate_id,amount_minor,engine_passport_id) values($1,'alislah','takamul','CD7654321','Order Candidate',$2,$3,100000,$4)",[takamulId,masterId,takamulRate,made.passport.id]);
   await db.query("update central_services_private.orders set takamul_result='failed' where id=$1",[takamulId]);
   assert.equal((await owner(db,"select s.status from central_services_private.stage_states s join central_services_private.passports p on p.id=s.passport_id where p.passport_no='CD7654321' and s.stage='takamul'"))[0].status,'failed');
   const {revision}=await state();
   await signInWorkflow(db,masterId);
   await refused(db,()=>update(db,'alislah',made.passport.id,'medical',revision,'in_progress'),'PT409','PAID_STAGE_USES_SERVICE_COMMAND');
  }));

  await t.test('passport.view reads, passport.edit writes, legacy memberships still work, nobody crosses agencies, and suspension closes an agency to its staff',()=>clean(db,async()=>{
   await signInWorkflow(db,opsId);
   const made=await intake(db,'alislah',{passportNo:'ef1122334',candidateName:'Isolation Candidate'});
   assert.equal((await queue(db,'alislah','medical')).items.length>=1,true);
   assert.equal((await board(db,'alislah')).context.source,'grant');
   await refused(db,()=>board(db,'mahmuda'),'42501','COMPANY_ACCESS_DENIED');
   await refused(db,()=>queue(db,'mahmuda','medical'),'42501','COMPANY_ACCESS_DENIED');
   await refused(db,()=>intake(db,'mahmuda',{passportNo:'ef1122334',candidateName:'Isolation Candidate'}),'42501');
   await refused(db,()=>update(db,'mahmuda',made.passport.id,'police',1,'done'),'42501');
   await refused(db,()=>passport(db,'mahmuda',made.passport.id),'42501');
   await refused(db,()=>board(db,'nobody'),'22023','INVALID_COMPANY');
   await signInWorkflow(db,firstMemberId); // passport.view only
   assert.equal((await board(db,'alislah')).context.canEdit,false);
   await refused(db,()=>intake(db,'alislah',{passportNo:'gh5566778',candidateName:'View Only'}),'42501','WORKFLOW_WRITE_DENIED');
   await refused(db,()=>update(db,'alislah',made.passport.id,'police',1,'done'),'42501','WORKFLOW_WRITE_DENIED');
   await signInWorkflow(db,leaderId); // team_leader: passport.view
   assert.equal((await registry(db)).agencies.map(a=>a.id).join(),'alislah');
   // The legacy AL ISLAH membership (no Sprint 11 grant) reaches the board through the production company_actor path.
   await signInLegacyHr(db);
   const legacy=await board(db,'alislah');
   assert.deepEqual([legacy.context.source,legacy.context.role,legacy.context.canEdit],['legacy','HR',true]);
   await refused(db,()=>board(db,'mahmuda'),'42501','COMPANY_ACCESS_DENIED');
   await refused(db,()=>board(db,'thawabet'),'42501','COMPANY_ACCESS_DENIED');
   // The engine's own actor helper is private; evaluate it as the database owner with the member's claims still set.
   await db.exec('reset role');
   assert.deepEqual((await db.query("select central_services_private.company_actor('alislah')->>'role' as role")).rows,[{role:'HR'}],'the service RPC actor keeps its legacy answer');
   await refused(db,()=>db.query("select central_services_private.company_actor('mahmuda')"),'42501','COMPANY_ACCESS_DENIED');
   // A grant-only editor becomes a service-RPC Admin only where no legacy membership answers.
   await signInWorkflow(db,agencyAdminId);
   await db.exec('reset role');
   assert.deepEqual((await db.query("select central_services_private.company_actor('alislah') a")).rows[0].a.source,'grant');
   await refused(db,()=>db.query("select central_services_private.company_actor('mahmuda')"),'42501','COMPANY_ACCESS_DENIED');
   await signOut(db); // no signed-in person
   await refused(db,()=>registry(db),'42501','SIGN_IN_REQUIRED');
   await refused(db,()=>board(db,'alislah'),'42501','SIGN_IN_REQUIRED');
   await owner(db,"insert into app_private.s12_agency_access(agency_id,state,revision,updated_by,updated_at) values('alislah','suspended',1,$1,now()) on conflict (agency_id) do update set state='suspended',revision=1,updated_by=$1,updated_at=now()",[masterId]);
   await signInWorkflow(db,opsId);
   await refused(db,()=>board(db,'alislah'),'42501','COMPANY_SUSPENDED');
   await signInLegacyHr(db);
   await refused(db,()=>board(db,'alislah'),'42501','COMPANY_SUSPENDED');
   await signInWorkflow(db,masterId);
   assert.equal((await board(db,'alislah')).context.master,true,'the Master still sees a suspended agency');
   await owner(db,"update app_private.s12_agency_access set state='active' where agency_id='alislah'");
   await owner(db,"update lead_routing.agency set active=false where id='alislah'");
   await signInWorkflow(db,opsId);
   await refused(db,()=>board(db,'alislah'),'42501','COMPANY_SUSPENDED');
   await db.exec('reset role');
   await refused(db,()=>db.query('update central_services_private.stage_events set status=$1 where id=(select min(id) from central_services_private.stage_events)',['done']),'42501','AUDIT_APPEND_ONLY');
  }));

  await t.test('the AL ISLAH bridge: backfill reads the legacy columns, legacy edits and the accordion ledger become events, board edits land in the legacy row once and only from a legacy authority',()=>clean(db,async()=>{
   await owner(db,`insert into public.passport_list(id,status,name,passport_no,staff,medical_status,mofa_status,takamol_status,police_status,visa_status,bmet_status,ticket_status,tasheer_status,visa_submission_status,amount,paid,due)
     values (901,'Active','Legacy Candidate','LG9012345','Fixture Staff','FIT','SCHEDULED|2026-01-05T12:00:00','WAREHOUSE WORKER','YES','Pending','Pending','Pending','SCHEDULED|2026-01-05T12:00:00','SEND TO OFFICE',0,0,0),
            (902,'Active','Second Legacy','LG9023456','Fixture Staff','Pending','SCHEDULED|202266-07-12T12:00:00','FAILED (RETRY REQUIRED)','Pending','Pending','Pending','Pending','Pending','ISSUE VISA',0,0,0),
            (903,'Delivered','Done Legacy','LG9034567','Fixture Staff','FIT','DONE','PASSED','YES','DONE','COMPLETE','ISSUE','DONE','ISSUE VISA',0,0,0)`);
   await signInWorkflow(db,agencyAdminId);
   await refused(db,()=>backfill(db,true),'42501','MASTER_ONLY');
   const active=(await owner(db,"select count(*)::int n from public.passport_list where status='Active'"))[0].n;
   await signInWorkflow(db,masterId);
   const dry=await backfill(db,true);
   assert.equal(dry.dryRun,true);assert.equal(dry.passports,active,'only Active passports are counted');
   for(const key of ['medical.done','mofa.scheduled','takamul.in_progress','takamul.failed','police.done','visa.in_progress'])assert.ok(dry.byStageStatus[key]>=1,key);
   const ours=a=>a.passportId===901||a.passportId===902;
   assert.deepEqual(dry.anomalies.filter(ours).map(a=>[a.passportId,a.stage,a.note.split(':')[0]]),[[901,'mofa','Scheduled date passed'],[902,'mofa','Unreadable schedule']]);
   assert.equal((await owner(db,"select count(*)::int n from central_services_private.passports where company='alislah' and legacy_passport_id is not null"))[0].n,0,'a dry run writes nothing');
   await signInWorkflow(db,masterId);
   const applied=await backfill(db,false);
   assert.equal(applied.dryRun,false);assert.equal(applied.passports,active);
   const linked=await owner(db,"select id,passport_no,legacy_passport_id from central_services_private.passports where company='alislah' and legacy_passport_id in (901,902) order by legacy_passport_id");
   assert.deepEqual(linked.map(l=>[l.passport_no,l.legacy_passport_id]),[['LG9012345',901],['LG9023456',902]]);
   assert.equal((await stateOf(db,901,'medical')).status,'done');
   assert.deepEqual([(await stateOf(db,901,'takamul')).status,(await stateOf(db,901,'takamul')).note],['in_progress','Trade: WAREHOUSE WORKER']);
   assert.equal((await stateOf(db,901,'police')).status,'done');
   assert.deepEqual([(await stateOf(db,901,'mofa')).status,(await stateOf(db,901,'mofa')).scheduled_for],['scheduled','2026-01-05'],'one appointment, one scheduled stage');
   assert.equal((await stateOf(db,901,'visa')).status,'pending','tasheer never schedules the visa stage');
   assert.equal((await stateOf(db,902,'takamul')).status,'failed');
   assert.equal((await stateOf(db,902,'visa')).status,'in_progress');
   assert.deepEqual([(await stateOf(db,902,'mofa')).status,(await stateOf(db,902,'mofa')).note?.startsWith('Unreadable schedule')],['in_progress',true]);
   const backfilled=async()=>(await owner(db,"select count(*)::int n from central_services_private.stage_events where source='backfill'"))[0].n;
   const before=await backfilled();
   await signInWorkflow(db,masterId);
   assert.equal((await backfill(db,false)).passports,active);
   assert.equal(await backfilled(),before,'a second apply records nothing new');
   // A legacy page moves MOFA on: the trigger records it once. A writer that leaves a workflow_grants row
   // (apply_workflow) is still synced, because the bridge marker, not the grant table, is the skip signal.
   await owner(db,"insert into central_services_private.workflow_grants(transaction_id,company,passport_id,actor,patch) values (txid_current(),'alislah',901,$1,'{\"mofa_status\":\"DONE\"}')",[masterId]);
   await owner(db,"update public.passport_list set mofa_status='DONE' where id=901");
   assert.equal((await stateOf(db,901,'mofa')).status,'done');
   assert.deepEqual(await eventsOf(db,901,'mofa'),[{previous_status:null,status:'pending',source:'backfill'},{previous_status:'pending',status:'scheduled',source:'backfill'},{previous_status:'scheduled',status:'done',source:'legacy'}]);
   // The accordion ledger drives OKALA, and may only move another stage forward to done.
   await owner(db,"insert into workflow_private.records(company,stage,passport_id,status,candidate_name,passport_no) values ('alislah','okala',901,'Processing','Legacy Candidate','LG9012345')");
   assert.equal((await stateOf(db,901,'okala')).status,'in_progress');
   await owner(db,"update workflow_private.records set status='Done' where passport_id=901 and stage='okala'");
   assert.equal((await stateOf(db,901,'okala')).status,'done');
   await owner(db,"insert into workflow_private.records(company,stage,passport_id,status) values ('alislah','visa',901,'Processing')");
   assert.equal((await stateOf(db,901,'visa')).status,'pending','a ledger row that is not Done leaves a passport_list-backed stage alone');
   await owner(db,"update workflow_private.records set status='Done' where passport_id=901 and stage='visa'");
   assert.equal((await stateOf(db,901,'visa')).status,'done');
   // A bad legacy value never blocks the old page: the row commits and the engine audit keeps the trace.
   await owner(db,"update public.passport_list set police_status='YES', mofa_status='SCHEDULED|not-a-date' where id=902");
   assert.deepEqual(await owner(db,"select police_status from public.passport_list where id=902"),[{police_status:'YES'}]);
   assert.equal((await stateOf(db,902,'police')).status,'done');
   // Board write-through: the legacy Master writes the old columns in the old format, once, with the guard's audit row.
   await signInWorkflow(db,masterId);
   const detail=await passport(db,'alislah',linked[0].id);
   const police=detail.stages.find(s=>s.stage==='police');
   const ticket=detail.stages.find(s=>s.stage==='ticket');
   const reopened=await update(db,'alislah',linked[0].id,'police',police.revision,'in_progress',{note:'Police clearance reopened for re-verification'});
   assert.equal(reopened.legacySynced,false,'an in_progress police stage has no legacy spelling, so nothing is written');
   const issued=await update(db,'alislah',linked[0].id,'ticket',ticket.revision,'done');
   assert.equal(issued.state.status,'done');assert.equal(issued.legacySynced,true);
   assert.deepEqual(await owner(db,"select ticket_status,flight_date from public.passport_list where id=901"),[{ticket_status:'ISSUE',flight_date:null}],'flight_date stays with the KSA module');
   assert.deepEqual(await eventsOf(db,901,'ticket'),[{previous_status:null,status:'pending',source:'backfill'},{previous_status:'pending','status':'done',source:'board'}],'the board write did not echo back as a legacy event');
   assert.equal((await owner(db,"select count(*)::int n from central_services_private.audit where operation='protected_passport_update' and detail->>'passportId'='901'"))[0].n,1);
   const mofaBooked=await update(db,'alislah',linked[1].id,'mofa',(await stateOf(db,902,'mofa')).revision,'scheduled',{scheduledFor:'2026-12-24'});
   assert.equal(mofaBooked.legacySynced,true);
   assert.deepEqual(await owner(db,"select mofa_status,tasheer_status from public.passport_list where id=902"),[{mofa_status:'SCHEDULED|2026-12-24T12:00:00',tasheer_status:'SCHEDULED|2026-12-24T12:00:00'}],'the legacy page writes both columns, so does the bridge');
   // A grant-only editor changes the engine, never the legacy row.
   await signInWorkflow(db,agencyAdminId);
   const visa=(await passport(db,'alislah',linked[1].id)).stages.find(s=>s.stage==='visa');
   const grantWrite=await update(db,'alislah',linked[1].id,'visa',visa.revision,'done');
   assert.deepEqual([grantWrite.state.status,grantWrite.legacySynced],['done',false]);
   assert.deepEqual(await owner(db,"select visa_status from public.passport_list where id=902"),[{visa_status:'Pending'}]);
   // The legacy HR membership writes through like the old page would let it.
   await signInLegacyHr(db);
   const policeNow=(await passport(db,'alislah',linked[1].id)).stages.find(s=>s.stage==='police');
   const hrWrite=await update(db,'alislah',linked[1].id,'police',policeNow.revision,'in_progress',{note:'Re-verification by HR'});
   assert.equal(hrWrite.legacySynced,false);
   const ticketNow=(await passport(db,'alislah',linked[1].id)).stages.find(s=>s.stage==='ticket');
   const hrTicket=await update(db,'alislah',linked[1].id,'ticket',ticketNow.revision,'done');
   assert.equal(hrTicket.legacySynced,true);
   assert.deepEqual(await owner(db,"select ticket_status from public.passport_list where id=902"),[{ticket_status:'ISSUE'}]);
   // A linked passport's paid stage ignores engine orders: the legacy columns stay authoritative.
   await seedRates(db,'alislah');
   const [{id:rateId}]=await owner(db,"select id from central_services_private.rates where company='alislah' and service='medical' and active");
   const orderId=randomUUID();
   await db.query("insert into central_services_private.orders(id,company,service,passport_no,candidate_name,passport_id,created_by,rate_id,amount_minor,work_state) values($1,'alislah','medical','LG9023456','Second Legacy',902,$2,$3,100000,'in_progress')",[orderId,masterId,rateId]);
   assert.deepEqual([(await stateOf(db,902,'medical')).status,(await stateOf(db,902,'medical')).order_id],['pending',orderId],'attached, not advanced');
  }));
 }finally{await db.close();}
});
