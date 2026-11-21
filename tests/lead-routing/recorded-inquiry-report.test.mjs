import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {recordedReportSql} from '../../scripts/lead-routing/build-recorded-inquiry-report.mjs';
import {recordedStaffInboxSql} from '../../scripts/lead-routing/build-recorded-staff-inbox.mjs';
import {earlyNativeDatabase,fixtureHostedPins} from './early-native-database.mjs';

const scalar=async(db,sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const fn='public.app_master_recorded_inquiry_report';
const account='1316430438228100';

// Only the four hosted identity implementations are simulated. Never substitute
// tenant policy, report input views, business logic or role checks.
async function isolatedPins(db,sql){
  for(const sig of ['app_private.master_identity(uuid,uuid)','app_private.session_is_active()','auth.uid()','auth.jwt()']){
    const at=sql.indexOf("to_regprocedure('"+sig+"')");
    assert.ok(at>=0);
    const end=sql.indexOf(') then raise exception',at);
    const [r]=(await db.query(`select md5(pg_get_functiondef(p.oid)) hash,pg_get_userbyid(p.proowner) owner,prosecdef definer,
      array[has_function_privilege('anon',p.oid,'EXECUTE'),has_function_privilege('authenticated',p.oid,'EXECUTE'),has_function_privilege('service_role',p.oid,'EXECUTE')] grants
      from pg_proc p where oid=$1::regprocedure`,[sig])).rows;
    sql=sql.slice(0,at)+sql.slice(at,end)
      .replace(/md5\(pg_get_functiondef\(p.oid\)\)='[0-9a-f]{32}'/,"md5(pg_get_functiondef(p.oid))='"+r.hash+"'")
      .replace(/pg_get_userbyid\(p.proowner\)='\w+'/,"pg_get_userbyid(p.proowner)='"+r.owner+"'")
      .replace(/prosecdef=(true|false)/,'prosecdef='+r.definer)
      .replace(/\]=array\[(true|false),(true|false),(true|false)\]/,']=array['+r.grants.join(',')+']')+sql.slice(end);
  }
  return sql;
}

test('recorded Master report on the earlier Central authority: safe install, scoped evidence, replay, rollback',async t=>{
  const {db,subjects,close}=await earlyNativeDatabase();t.after(close);
  const master=randomUUID(),org=await scalar(db,'select id from public.app_organizations limit 1');
  await db.exec(`create or replace function app_private.master_identity(uuid,uuid) returns boolean language sql stable as $$
    select $1='${master}'::uuid and $2='${org}'::uuid$$`);
  const upstream=await readFile(new URL('../../supabase/migrations/20261120113451_marketplace_resolution_reply_revision.sql',import.meta.url),'utf8');
  const handover=upstream.match(/create or replace function lead_routing\.marketplace_communication_facts\(p_id bigint\)[\s\S]*?\$\$;/i)[0];
  await db.exec('alter table lead_routing.audit add column communication_event_count bigint;'+handover+
    'revoke all on function lead_routing.marketplace_communication_facts(bigint) from public,anon,authenticated,service_role;');
  const original=await recordedReportSql('repair');
  const rollback=await recordedReportSql('rollback');
  async function refuses(sql,code,message){
    await assert.rejects(db.exec(sql),e=>e.code===code&&message.test(e.message));await db.exec('rollback');
  }
  await refuses(original,'55000',/authority prerequisite: (app_private|auth)\./);
  const repair=await isolatedPins(db,original);
  await db.exec(await isolatedPins(db,await recordedReportSql('check')));
  const sourceSnapshot=()=>scalar(db,`select jsonb_build_array(
    (select md5(pg_get_functiondef('lead_routing.apply_or_hold_wa_message(text,text,text,timestamptz,jsonb)'::regprocedure))),
    (select md5(pg_get_functiondef('lead_routing.marketplace_communication_facts(bigint)'::regprocedure))),
    (select jsonb_agg(to_jsonb(j) order by jobid) from cron.job j),
    (select jsonb_agg(to_jsonb(s) order by event_key) from lead_routing.marketplace_signed_event s),
    (select jsonb_agg(to_jsonb(c) order by id) from lead_routing.conversation c),
    (select jsonb_agg(to_jsonb(t) order by id) from lead_routing.marketplace_transfer t))`);
  const before=await sourceSnapshot();
  await db.exec(repair);
  const objectIds=()=>scalar(db,`select array_agg(oid order by oid) from (
    select oid from pg_catalog.pg_proc where proname like 'recorded_report_%' or proname='app_master_recorded_inquiry_report'
    union all select oid from pg_catalog.pg_class where relname like 'recorded_report_%') x`);
  const firstIds=await objectIds();
  await db.exec(repair);assert.deepEqual(await objectIds(),firstIds);assert.deepEqual(await sourceSnapshot(),before);
  const actor=async(id,role='authenticated')=>{
    await db.exec('reset role');await db.query("select set_config('test.subject',$1,false)",[id]);await db.exec('set role '+role);
  };
  const summary=(agency=null)=>scalar(db,'select '+fn+'($1,p_agency=>$2)',[org,agency]);
  const drill=(base,agency)=>scalar(db,'select '+fn+"($1,p_agency=>$2,p_metric=>'inquiries',p_drill_agency=>$2,p_as_of=>$3,p_revision=>$4)",[org,agency,base.asOf,base.revision]);
  await actor(subjects.thawabet);await assert.rejects(summary(),{code:'42501'});
  await actor(master,'anon');await assert.rejects(summary(),{code:'42501'});
  await actor(master,'service_role');await assert.rejects(summary(),{code:'42501'});
  await actor(master);await assert.rejects(db.query('select '+fn+'($1)',[randomUUID()]),{code:'42501'});
  assert.equal((await summary()).totals.inquiries,0);
  await db.exec('reset role');

  // Two independent business inquiries can share an identical customer peer:
  // the earlier official event belongs to only one of the two.
  async function inquiry(agency,peer,channel,key){
    const id=await scalar(db,`insert into lead_routing.conversation(account,peer_key,kind,preferred_agency,inquiry_key,campaign,topic)
      values($1,$2,'inquiry',$3,$4,'marketplace','Synthetic topic') returning id::text`,[account,peer,agency,key]);
    await db.query('insert into lead_routing.marketplace_inquiry(conversation,channel,requested_agency) values($1,$2,$3)',[id,channel,agency]);
    return id;
  }
  const peer='fixture-peer-never-return',wa=await inquiry('thawabet',peer,'whatsapp','A'),
    other=await inquiry('mahmuda',peer,'whatsapp','B'),webPeer='web:'+'f'.repeat(64),
    web=await inquiry('alislah',webPeer,'website','C'),receipt=randomUUID();
  await db.query(`insert into lead_routing.marketplace_triage(conversation,provider_event,disposition,reply,state)
    values($1,'fixture-handover','handover','private-synthetic-reply','suppressed')`,[wa]);
  await db.query(`insert into lead_routing.marketplace_web_event(peer_key,request_id,conversation,request_digest) values($1,$2,$3,sha256('f'))`,[webPeer,receipt,web]);
  await db.query(`insert into lead_routing.marketplace_transfer(request_id,source,source_receipt,peer_key,from_agency,to_agency)
    values($1,$2,$3,$4,'alislah','srp')`,[randomUUID(),web,receipt,webPeer]);
  await db.query(`insert into lead_routing.audit(conversation,version,agency,decision,actor) values($1,0,'alislah','customer_consented_preference_change','website_customer')`,[web]);
  await db.query(`insert into lead_routing.marketplace_consent(account,peer_key,opted_out,occurred_at,event_id) values($1,$2,true,now(),'private-optout-id')`,[account,peer]);
  const event='private-retry-fixture';
  async function signed(eventId,{conversation=wa,count=1,storedEvent=eventId,storedAccount=account,done=false,minutes=10,fail=false,conflict=false}={}){
    if(conversation)await db.query('insert into lead_routing.event(account,provider_event,conversation) values($1,$2,$3)',[account,eventId,conversation]);
    await db.query(`with payload as (select jsonb_build_object('p_account',$3::text,'p_event',$4::text,
      'p_recipient','15550101111','p_content',jsonb_build_object('text','private-test-body')) args)
      insert into lead_routing.marketplace_signed_event(event_key,fingerprint,channel,kind,args,result,attempts,total_attempts,received_at,next_at,failed_at,conflict_at)
      select sha256(convert_to(jsonb_build_array('whatsapp',$1::text,'message',$2::text)::text,'UTF8')),sha256(convert_to(args::text,'UTF8')),
      'whatsapp','message',case when not $6 then args end,case when $6 then 'central' end,$5,$5,now()-$7*interval '1 minute',
      case when not $6 and not $8 then now()+interval '1 minute' end,case when $8 then now() end,case when $9 then now() end from payload`,
      [account,eventId,storedAccount,storedEvent,count,done,minutes,fail,conflict]);
  }
  await signed(event,{});
  await signed('clean-later',{done:true,minutes:1});
  await signed('new-queue-later',{count:0,minutes:1});
  await signed('unbound-another',{conversation:null,count:4,minutes:1});
  await signed('bad-event-identity',{storedEvent:'a-different-event',count:4,minutes:1});
  await signed('bad-account-identity',{storedAccount:'fixture-other-account',count:4,minutes:1});
  await actor(master);
  assert.equal((await summary()).totals.inquiries,3);
  const waSummary=await summary('thawabet'),first=(await drill(waSummary,'thawabet')).items;
  assert.equal(waSummary.coverage,'recorded');assert.equal(waSummary.totals.inquiries,1);assert.equal(first.length,1);
  const snapshot=first[0];assert.equal(snapshot.id,wa);assert.equal(snapshot.handover,'awaiting_staff');assert.ok(snapshot.requestedAt);assert.equal(snapshot.customerRequestedAt,null);
  assert.equal(snapshot.contactPreference,'opted_out');assert.ok(snapshot.contactPreferenceAt);
  assert.equal(snapshot.fallbackConsent,'unknown');assert.equal(snapshot.fallbackConsentAt,null);assert.equal(snapshot.transfer,null);assert.equal(snapshot.priorTakenAt,null);
  assert.equal(snapshot.ingressRetry.state,'scheduled');assert.equal(snapshot.ingressRetry.totalAttempts,1);assert.ok(snapshot.ingressRetry.nextAt);
  assert.equal(snapshot.retryAt,null);assert.equal(snapshot.retryState,'unknown');
  const neighbor=(await drill(await summary('mahmuda'),'mahmuda')).items[0];
  assert.equal(neighbor.id,other);assert.equal(neighbor.ingressRetry,null);assert.equal(neighbor.requestedAt,null);
  const website=(await drill(await summary('alislah'),'alislah')).items[0];
  assert.equal(website.fallbackConsent,'recorded_change');assert.ok(website.fallbackConsentAt);
  assert.equal(website.transfer.state,'pending');assert.equal(website.transfer.fromAgency,'alislah');assert.equal(website.transfer.toAgency,'srp');
  assert.ok(website.transfer.requestedAt);assert.equal(website.transfer.reviewedAt,null);
  assert.doesNotMatch(JSON.stringify([waSummary,first,neighbor,website]),/15550101111|private-test-body|private-retry-fixture|private-optout-id|fixture-peer-never-return|private-synthetic-reply/);
  await db.exec('reset role');
  const duplicateCounts=()=>scalar(db,`select jsonb_build_array((select count(*) from lead_routing.marketplace_inquiry),
    (select count(*) from lead_routing.event),(select count(*) from lead_routing.marketplace_signed_event))`);
  const priorCounts=await duplicateCounts();
  // Simulate a successful idempotent replay of the same recorded event. The
  // original recovery worker clears retained args and increments both counters.
  const mockReplay=()=>db.query(`update lead_routing.marketplace_signed_event set result='central',args=null,next_at=null,
    attempts=attempts+1,total_attempts=total_attempts+1 where result is null and event_key=
    sha256(convert_to(jsonb_build_array('whatsapp',$1::text,'message',$2::text)::text,'UTF8'))`,[account,event]);
  assert.equal((await mockReplay()).rowCount,1);assert.equal((await mockReplay()).rowCount,0);
  assert.deepEqual(await duplicateCounts(),priorCounts);
  await actor(master);await assert.rejects(drill(waSummary,'thawabet'),{code:'40001'});
  const refreshed=await summary('thawabet'),replay=(await drill(refreshed,'thawabet')).items[0];
  assert.equal(refreshed.totals.inquiries,1);assert.equal(replay.id,wa);assert.equal(replay.ingressRetry.state,'recovered');
  assert.equal(replay.ingressRetry.totalAttempts,2);assert.equal(replay.ingressRetry.nextAt,null);assert.equal(replay.ingressRetry.failedAt,null);
  assert.equal(replay.ingressRetry.receivedAt,snapshot.ingressRetry.receivedAt);
  await db.exec('reset role');
  await signed('recent-conflict',{minutes:0,count:3,fail:true,conflict:true});
  await actor(master);const conflict=(await drill(await summary('thawabet'),'thawabet')).items[0];
  assert.equal(conflict.ingressRetry.state,'conflict');assert.ok(conflict.ingressRetry.conflictAt);assert.ok(conflict.ingressRetry.failedAt);
  await db.exec('reset role');
  // This audit marker is created by the native intake trigger before owner
  // assignment. Repetition and later model dispositions are independent.
  const requestTime='2025-03-12T09:15:27.123456+00:00';
  await db.query(`insert into lead_routing.audit(conversation,version,decision,actor,created_at) values
    ($1,0,'customer_requested_human_routing','marketplace_intake',$2::timestamptz),
    ($1,0,'customer_requested_human_routing','marketplace_intake',$2::timestamptz+interval '1 second'),
    ($1,0,'customer_requested_human_routing','other_actor',$2::timestamptz-interval '3 hours'),
    ($1,8,'customer_requested_human_routing','marketplace_intake',$2::timestamptz-interval '4 hours'),
    ($3,0,'customer_requested_human_routing','other_actor',$2::timestamptz)`,[web,requestTime,other]);
  await actor(master);const webScope=await summary('alislah'), fromIntake=(await drill(webScope,'alislah')).items[0];
  assert.equal(fromIntake.customerRequestedAt,requestTime);assert.equal(fromIntake.handover,'awaiting_staff');
  assert.equal(fromIntake.requestedAt,null);assert.equal(fromIntake.takenAt,null);
  assert.equal(webScope.totals.inquiries,1);assert.equal(webScope.totals.requested,1);assert.equal(webScope.totals.ai,0);
  const unrelated=(await drill(await summary('mahmuda'),'mahmuda')).items[0];assert.equal(unrelated.customerRequestedAt,null);
  await db.exec('reset role');
  await db.query(`insert into lead_routing.staff(agency,id,position,auth_user_id)
    values('thawabet','107',1,$1) on conflict(agency,id) do nothing`,[subjects.thawabet]);
  await db.query(`update lead_routing.conversation set agency='thawabet',staff='107',version=1 where id=$1`,[wa]);
  await db.query(`insert into lead_routing.official_whatsapp_takeover(conversation,agency,staff,subject,owner_version)
    values($1,'thawabet','107',$2,1)`,[wa,subjects.thawabet]);
  await actor(master);const accepted=(await drill(await summary('thawabet'),'thawabet')).items[0];
  assert.equal(accepted.handover,'staff_active');assert.ok(accepted.takenAt);assert.equal(accepted.priorTakenAt,null);assert.equal(accepted.workStatus,'in_progress');
  await db.exec('reset role');
  await db.query(`insert into lead_routing.audit(conversation,version,agency,staff,decision,actor,communication_event_count)
      values($1,1,'thawabet','107','communication_resolved',$2,0)`,[wa,subjects.thawabet]);
  await actor(master);const resolved=(await drill(await summary('thawabet'),'thawabet')).items[0];
  assert.equal(resolved.handover,'resolved');assert.ok(resolved.resolvedAt);assert.equal(resolved.completedAt,null);
  await db.exec('reset role');await db.query('update lead_routing.conversation set version=2 where id=$1',[wa]);
  await actor(master);const changedOwner=(await drill(await summary('thawabet'),'thawabet')).items[0];
  assert.equal(changedOwner.handover,'awaiting_staff');assert.equal(changedOwner.takenAt,null);assert.equal(changedOwner.resolvedAt,null);
  assert.equal(changedOwner.priorTakenAt,accepted.takenAt);
  await db.exec('reset role');
  // Same conversation, different current agency cannot borrow the former
  // agency's acceptance. A website prior takeover is independently journaled.
  await db.query(`insert into lead_routing.staff(agency,id,position,auth_user_id) values
    ('srp','107',1,$1),('alislah','107',1,$2) on conflict(agency,id) do nothing`,[subjects.srp,subjects.alislah]);
  await db.query("update lead_routing.conversation set agency='srp',staff='107',version=3 where id=$1",[other]);
  await db.query('update lead_routing.conversation set version=3 where id=$1',[other]);
  await db.query(`insert into lead_routing.official_whatsapp_takeover(conversation,agency,staff,subject,owner_version)
    values($1,'thawabet','107',$2,1)`,[other,subjects.thawabet]);
  await actor(master);const otherOwner=(await drill(await summary('srp'),'srp')).items[0];
  assert.equal(otherOwner.id,other);assert.equal(otherOwner.priorTakenAt,null);assert.equal(otherOwner.takenAt,null);
  await db.exec('reset role');
  await db.query("update lead_routing.conversation set agency='alislah',staff='107',version=2 where id=$1",[web]);
  await db.query('update lead_routing.conversation set version=2 where id=$1',[web]);
  const previousWebsite=await scalar(db,`insert into lead_routing.audit(conversation,version,agency,staff,decision,actor)
    values($1,1,'alislah','107','website_staff_takeover',$2) returning to_jsonb(created_at)`,[web,subjects.alislah]);
  await db.query(`insert into lead_routing.audit(conversation,version,agency,staff,decision,actor) values
    ($1,1,'srp','107','website_staff_takeover',$2),($1,4,'alislah','107','website_staff_takeover',$3)`,[web,subjects.srp,subjects.alislah]);
  await actor(master);const websitePrior=(await drill(await summary('alislah'),'alislah')).items[0];
  assert.equal(websitePrior.customerRequestedAt,requestTime);assert.equal(websitePrior.priorTakenAt,previousWebsite);assert.equal(websitePrior.takenAt,null);
  await db.exec('reset role');
  // Exercise the original official dispatcher and recovery worker themselves.
  // Only the synthetic provider event fails, and the fixture has no transport
  // client or scheduler. A receipt without a mapped event has no report row.
  const staffStage=await recordedStaffInboxSql('repair');
  await refuses(staffStage,'55000',/Staff inbox hosted authority/);
  await db.exec(await fixtureHostedPins(db,staffStage));
  const realEvent='native-recovery-fixture';
  await db.exec(`insert into ai_private.channels(account_id,channel,enabled,verified_at,webhook_verified_at)
    values('1316430438228100','whatsapp',true,now(),now());
    create function public.fixture_report_transient() returns trigger language plpgsql as $$
      begin if new.provider_event='native-recovery-fixture' then raise exception 'synthetic lock' using errcode='55P03';end if;return new;end$$;
    create trigger fixture_report_transient before insert on lead_routing.message
      for each row execute function public.fixture_report_transient();`);
  const sentAt=new Date(Math.floor(Date.now()/1000)*1000-5000).toISOString();
  const dispatch=()=>scalar(db,`select public.app_marketplace_wa_dispatch($1,$2,'15550109999',$3,'{"type":"text","text":"Synthetic inquiry"}',null)`,[account,realEvent,sentAt]);
  const nativeLedger=()=>db.query(`select received_at::text, next_at::text, failed_at::text,conflict_at::text,
      total_attempts, result,diagnostic from lead_routing.marketplace_signed_event where
      event_key=sha256(convert_to(jsonb_build_array('whatsapp',$1::text,'message',$2::text)::text,'UTF8'))`,[account,realEvent]);
  const nativeMessage=()=>db.query('select conversation from lead_routing.event where account=$1 and provider_event=$2',[account,realEvent]);
  await actor(master);const previousTotals=(await summary()).totals.inquiries;await db.exec('reset role');
  assert.equal(await dispatch(),'central');assert.equal(await dispatch(),'central');
  const held=await nativeLedger();assert.equal(held.rowCount,1);assert.equal(held.rows[0].total_attempts,1);
  assert.equal(held.rows[0].diagnostic,'DB_55P03');assert.ok(held.rows[0].received_at);assert.ok(held.rows[0].next_at);
  assert.equal((await nativeMessage()).rowCount,0);
  await actor(master);assert.equal((await summary()).totals.inquiries,previousTotals);await db.exec('reset role');
  await db.exec('drop trigger fixture_report_transient on lead_routing.message;drop function public.fixture_report_transient();');
  await db.query(`update lead_routing.marketplace_signed_event set next_at=clock_timestamp()-interval '1 second'
      where args->>'p_event'=$1 and args->>'p_account'=$2`,[realEvent,account]);
  assert.equal(await scalar(db,'select lead_routing.process_due_wa_messages()'),1);
  assert.equal(await scalar(db,'select lead_routing.process_due_wa_messages()'),0);
  assert.equal(await dispatch(),'central');
  const recovered=await nativeLedger(),owned=await nativeMessage();assert.equal(recovered.rowCount,1);
  assert.equal(recovered.rows[0].total_attempts,2);assert.equal(recovered.rows[0].result,'central');
  assert.equal(recovered.rows[0].next_at,null);assert.equal(recovered.rows[0].received_at,held.rows[0].received_at);
  assert.equal(owned.rowCount,1);
  assert.equal(await scalar(db,'select count(*)::int from lead_routing.message where account=$1 and provider_event=$2',[account,realEvent]),1);
  await actor(master);assert.equal((await summary()).totals.inquiries,previousTotals+1);
  const evidence=(await drill(await summary('__central'),'__central')).items.find(x=>x.id===owned.rows[0].conversation);
  assert.ok(evidence);assert.equal(evidence.ingressRetry.state,'recovered');assert.equal(evidence.ingressRetry.totalAttempts,2);
  assert.equal(Date.parse(evidence.ingressRetry.receivedAt),Date.parse(held.rows[0].received_at));
  for(const key of ['nextAt','failedAt','conflictAt'])assert.equal(evidence.ingressRetry[key],null);
  await db.exec('reset role');
  const after=await sourceSnapshot();
  await db.exec(await recordedStaffInboxSql('rollback'));
  assert.deepEqual(await sourceSnapshot(),after);
  await db.exec('grant select on lead_routing.recorded_report_human_replies to anon');
  await refuses(repair,'55000',/Reviewed object differs/);await refuses(rollback,'55000',/Reviewed object differs/);
  assert.deepEqual(await objectIds(),firstIds);
  await db.exec('revoke select on lead_routing.recorded_report_human_replies from anon');
  await db.exec(rollback);await db.exec(rollback);assert.equal(await objectIds(),null);
  await db.exec(repair);
  // Leave a byte-identical independently provisioned helper unmarked. A rerun
  // must neither adopt it nor remove it on rollback.
  await db.exec("comment on view lead_routing.recorded_report_human_replies is 'Other reviewed operator'");
  await db.exec(repair);await db.exec(rollback);
  assert.equal(await scalar(db,"select obj_description(to_regclass('lead_routing.recorded_report_human_replies'),'pg_class')"),'Other reviewed operator');
  assert.equal((await objectIds()).length,1);
  assert.deepEqual(await sourceSnapshot(),after);
});
