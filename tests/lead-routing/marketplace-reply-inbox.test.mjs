import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {earlyNativeDatabase,fixtureHostedPins} from './early-native-database.mjs';
import {marketplaceReplyInboxSql} from '../../scripts/lead-routing/build-marketplace-reply-inbox.mjs';
import {routine} from '../../scripts/lead-routing/build-recorded-staff-inbox.mjs';

const migration=name=>readFile(new URL('../../supabase/migrations/'+name,import.meta.url),'utf8');
const src=name=>readFile(new URL('../../scripts/lead-routing/'+name,import.meta.url),'utf8');
function statement(sql,prefix){
  const index=sql.toLowerCase().indexOf(prefix);
  assert.ok(index>=0,prefix);
  return sql.slice(index,sql.indexOf(';',index)+1);
}
// Reconstruct only the approved live report inputs on native, disposable PG17.
async function liveReportInputs(db){
  const work=await migration('20261121005000_phase3_assigned_inquiry_work.sql');
  const facts=await migration('20261121006000_phase4_inquiry_facts.sql');
  const dashboard=await migration('20261121004200_phase2_routing_dashboard.sql');
  const lifecycle=await migration('20261120113451_marketplace_resolution_reply_revision.sql');
  await db.exec(statement(work,'create table lead_routing.marketplace_inquiry_work')+
    'alter table lead_routing.marketplace_inquiry_work enable row level security;'+
    'alter table lead_routing.conversation add column marketplace_wait_reason text;'+
    'alter table lead_routing.audit add column communication_event_count bigint;'+
    'alter table lead_routing.marketplace_transport_attempt add column if not exists known_by timestamptz;'+
    statement(facts,'alter table lead_routing.send_attempt add column graph_accepted_at')+
    statement(facts,'alter table lead_routing.marketplace_transport_attempt add column graph_accepted_at'));
  const old=(await db.query("select pg_get_viewdef('lead_routing.staff_duty_setup'::regclass) as sql")).rows[0].sql;
  await db.exec('create view lead_routing.staff_identity_duty_setup with(security_invoker=true) as '+old+
    statement(dashboard,'create view lead_routing.marketplace_assignment_details')+
    routine(lifecycle,'lead_routing.marketplace_communication_facts').ddl+
    ';revoke all on function lead_routing.marketplace_communication_facts(bigint) from public,anon,authenticated,service_role;'+
    statement(facts,'create view lead_routing.phase4_human_replies').replace('phase4_human_replies','recorded_report_human_replies')+
    routine(work,'lead_routing.marketplace_followup_flags').ddl.replace('marketplace_followup_flags','recorded_report_followup_flags').replace("p_status<>'completed'","p_status is distinct from 'completed'")+
    'revoke all on function lead_routing.recorded_report_followup_flags(boolean,text,timestamptz,timestamptz) from public,anon,authenticated,service_role;'+await src('recorded-report-inputs.sql'));
}
test('assigned WhatsApp release on the earlier live schema with approved report views, native PG17',async t=>{
  const {db,subjects,close}=await earlyNativeDatabase({baseOnly:true});t.after(close);
  await liveReportInputs(db);
  const value=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
  const actor=async(role='postgres',sub='')=>{
    await db.exec('reset role');await db.query("select set_config('test.subject',$1,false)",[sub]);
    assert.ok(['postgres','service_role','anon','authenticated'].includes(role));await db.exec('set role '+role);
  };
  const sql=async mode=>fixtureHostedPins(db,await marketplaceReplyInboxSql(mode));
  const install=await sql('repair'),rollback=await sql('rollback'),post=await sql('postcheck');
  const sig='public.app_marketplace_prepare_inbox_reply(text,bigint,bigint,uuid,text,boolean)';
  const snapshot=()=>value(`select jsonb_build_array((select jsonb_agg(to_jsonb(j) order by j.jobid) from cron.job j),
    (select jsonb_agg(to_jsonb(e) order by e.event_key) from lead_routing.marketplace_signed_event e),
    md5(pg_get_functiondef('public.app_marketplace_wa_dispatch(text,text,text,timestamptz,jsonb,text)'::regprocedure)),
    md5(pg_get_functiondef('public.app_official_wa_template(text,bigint,uuid,text,bigint,text,text,uuid,text,jsonb,text)'::regprocedure)))`);
  const baseline=await snapshot();
  await assert.rejects(db.exec(await marketplaceReplyInboxSql('check')),e=>e.code==='55000'&&e.message.includes('hosted authority'));
  await db.exec('rollback');
  await db.exec(await sql('check'));await db.exec(install);await db.exec(install);await db.exec(post);
  assert.deepEqual(await snapshot(),baseline);
  assert.deepEqual(await value(`select array[has_function_privilege('anon',$1,'execute'),has_function_privilege('authenticated',$1,'execute'),
    has_function_privilege('service_role',$1,'execute'),has_function_privilege('service_role','public.app_phase4_finish_staff_reply(text,uuid,text,timestamptz)','execute'),
    has_function_privilege('authenticated','public.app_phase4_finish_staff_reply(text,uuid,text,timestamptz)','execute')]`,[sig]),[false,true,false,true,false]);
  await db.exec("insert into ai_private.channels values('1316430438228100','whatsapp',true,now(),now()); update lead_routing.marketplace_agent_control set enabled=true,meta_replies_enabled=true;");
  const account='1316430438228100',cases={};let seq=0;
  const inbound=(peer,event,body)=>value('select public.app_marketplace_wa_dispatch($1,$2,$3,$4,$5,null)',[account,event,peer,new Date(Date.now()-1000).toISOString(),{type:'text',text:body}]);
  for(const [agency,subject] of Object.entries(subjects)){
    const peer='15550108'+String(++seq).padStart(3,'0'),evt='fixture-assigned-inbox-'+seq;
    await db.query("update lead_routing.agency set approved=true,connection_verified_until=now()+interval '1 day' where id=$1",[agency]);
    await db.query(`insert into lead_routing.staff(agency,id,position,auth_user_id,staff_role,active,lead_permission,suspended,membership_verified_until)
      values($1,'107',1,$2,'Staff',true,true,false,now()+interval '1 day')`,[agency,subject]);
    assert.equal(await inbound(peer,evt,'Fixture question'),'central');
    const id=await value('select conversation::text from lead_routing.event where provider_event=$1',[evt]);
    await db.query("update lead_routing.conversation set agency=$1,staff='107',kind='inquiry',inquiry_key='fixture-'||id,campaign='fixture',topic='fixture',pending_reason=null where id=$2",[agency,id]);
    await db.query("insert into lead_routing.marketplace_inquiry(conversation,channel) values($1,'whatsapp') on conflict do nothing",[id]);
    const version=await value('select version::text from lead_routing.conversation where id=$1',[id]);
    cases[agency]={id,peer,version,subject,agency};
  }
  const list=(c,scope='staff')=>value("select public.app_marketplace_work_inbox($1,$2)",[c.agency,scope]);
  const detail=(c,scope='staff')=>value('select public.app_marketplace_inbox_detail($1,$2,$3)',[c.agency,scope,c.id]);
  const prepare=(c,key,version=c.version,linked=false,body='Fixture answer')=>value('select public.app_marketplace_prepare_inbox_reply($1,$2,$3,$4,$5,$6)',[c.agency,c.id,version,key,body,linked]);
  const final=(c,key,route='whatsapp',recipient=c.peer)=>value('select public.app_marketplace_staff_can_dispatch($1,$2,$3,$4)',[c.id,key,route,recipient]);
  const denied=e=>e.code==='42501';
  for(const c of Object.values(cases)){
    await actor('authenticated',c.subject);
    const page=await list(c),d=await detail(c);
    assert.equal(page.counts.all,1);assert.equal(page.assignments[0].id,c.id);
    assert.deepEqual(d.replyRoutes,['whatsapp']);assert.equal(d.linkedWhatsapp,false);
    assert.equal(d.messages.length,1);assert.equal(d.lead.version,c.version);
    const other=c.agency==='srp'?cases.ayman:cases.srp;
    await assert.rejects(detail(other),denied);await assert.rejects(prepare(other,randomUUID()),denied);
    await assert.rejects(list(c,'agency'),denied);
    await assert.rejects(prepare(c,randomUUID(),String(Number(c.version)+1)),denied);
    if(c.agency==='srp'){
      const okKey=randomUUID();assert.equal(await prepare(c,okKey),'queued');
      await actor('service_role');assert.equal((await value('select public.app_routing_begin_reply($1,$2,$3,$4,$5,$6)',[c.id,c.subject,c.version,okKey,'Fixture answer',c.peer])).state,'ready');
      await actor('authenticated',c.subject);assert.equal(await final(c,okKey),true);
      await actor('service_role');assert.equal(await value("select public.app_phase4_finish_staff_reply('whatsapp',$1,'wamid.fixture.off',clock_timestamp())",[okKey]),true);
      await actor();assert.deepEqual(await value('select jsonb_build_array(state,had_positive_send,graph_accepted_at is not null,delivery) from lead_routing.send_attempt where request_id=$1',[okKey]),['accepted',true,true,null]);
      await actor('authenticated',c.subject);
    }
    if(c.agency==='ayman'){
      await actor();const proof=await value("select lead_routing.official_wa_template_consent_text($1,'inquiry_ack','en_US',true)",[c.id]);
      await db.query("insert into lead_routing.official_whatsapp_takeover values($1,$2,'107',$3,$4,now()-interval '3 days')",[c.id,c.agency,c.subject,c.version]);
      await db.query("insert into lead_routing.ingress_identity select account,'wamid.fixture.persisted-consent',peer_key from lead_routing.conversation where id=$1",[c.id]);
      await db.query("insert into lead_routing.event select account,'wamid.fixture.persisted-consent',id from lead_routing.conversation where id=$1",[c.id]);
      await db.query("insert into lead_routing.message(account,provider_event,occurred_at,content) values($1,'wamid.fixture.persisted-consent',now()-interval '2 days',jsonb_build_object('type','text','text',$2::text))",[account,proof]);
      await db.query("update lead_routing.message m set occurred_at=now()-interval '2 days' from lead_routing.event e where (e.account,e.provider_event)=(m.account,m.provider_event) and e.conversation=$1",[c.id]);
      await actor('authenticated',c.subject);assert.deepEqual((await detail(c)).replyRoutes,[]);
      await assert.rejects(prepare(c,randomUUID()),e=>e.message==='REPLY_ROUTE_UNAVAILABLE');
      const templateKey=randomUUID(),args=[c.id,c.subject,c.agency,c.version,templateKey,JSON.stringify(['PL-'+c.id])];
      await actor('service_role');
      const template=(action)=>value("select public.app_official_wa_template($1,$2,$3,$4,$5,'inquiry_ack','en_US',$6,'12345',$7,'Fixture template')",[action,...args]);
      assert.equal((await template('reserve')).state,'reserved');assert.equal((await template('authorize')).state,'authorized');
      assert.equal(await value("select public.app_routing_finish_reply($1,'wamid.fixture.template')",[templateKey]),true);
      await actor();await inbound(c.peer,'open-window-after-template','Fixture follow-up');await actor('authenticated',c.subject);
    }
    const key=randomUUID();c.usedKey=key;assert.equal(await prepare(c,key),'queued');assert.equal(await prepare(c,key),'queued');
    await assert.rejects(prepare(c,key,c.version,false,'Mismatch'),e=>e.code==='23505');
    assert.equal(await final(c,key),false);
    await actor();assert.equal(await value('select count(*)::int from lead_routing.marketplace_staff_reply where request_id=$1',[key]),1);
    await actor('service_role');
    const reserved=await value('select public.app_routing_begin_reply($1,$2,$3,$4,$5,$6)',[c.id,c.subject,c.version,key,'Fixture answer',c.peer]);
    assert.equal(reserved.state,'ready');
    await actor('authenticated',c.subject);assert.equal(await final(c,key),true);assert.equal(await final(c,key,'whatsapp','15550000099'),false);
    await actor('authenticated',other.subject);assert.equal(await final(c,key),false);
    await actor();assert.equal(await inbound(c.peer,'stop-after-reservation-'+c.agency,'STOP'),'central');
    await actor('authenticated',c.subject);assert.deepEqual((await detail(c)).replyRoutes,[]);assert.equal(await final(c,key),false);
    await assert.rejects(prepare(c,randomUUID()),e=>e.code==='55000'&&e.message==='CUSTOMER_CONTACT_STOPPED');
    await actor('service_role');assert.equal(await value("select public.app_phase4_finish_staff_reply('whatsapp',$1,null,null)",[key]),true);
    await actor();
  }
  for(const c of Object.values(cases)){
    const admin=randomUUID();await actor();
    await db.query('insert into auth.users values($1,now(),false,null,null)',[admin]);
    if(c.agency==='alislah'){
      await db.exec("insert into public.staff_list(id,role,on_ad) values(108,'Admin',true)");
      await db.query("insert into public.app_memberships select organization_id,'staff_list','108',$1,true,now(),'management',array['portal.management'] from lead_routing.master_read_control",[admin]);
    }else{
      await db.exec("insert into "+c.agency+".staff_list(id,role,on_ad) values(108,'Admin',true)");
      await db.query("insert into "+c.agency+"_private.memberships values($1,108,'admin',true,now(),$1)",[admin]);
    }
    await actor('authenticated',admin);assert.equal((await detail(c,'agency')).lead.id,c.id);
    assert.deepEqual((await detail(c,'agency')).replyRoutes,[]);
    await assert.rejects(prepare(c,randomUUID()),denied);
    await assert.rejects(detail(c.agency==='srp'?cases.ayman:cases.srp,'agency'),denied);
  }
  await actor();
  const c=cases.thawabet;
  const session='e'.repeat(64),receipt=randomUUID(),linkPeer='15550009300';
  const web={...c,peer:linkPeer,id:await value(`insert into lead_routing.conversation(account,peer_key,kind,agency,staff,inquiry_key,campaign,topic)
    values($1,$2,'inquiry',$3,'107','fixture-website','fixture','Fixture') returning id::text`,[account,'web:'+session,c.agency])};
  web.version=await value('select version::text from lead_routing.conversation where id=$1',[web.id]);
  await db.query("insert into lead_routing.marketplace_inquiry(conversation,channel) values($1,'website')",[web.id]);
  await db.query("insert into lead_routing.marketplace_web_event(peer_key,request_id,conversation,request_digest) values($1,$2,$3,sha256('fixture'))",['web:'+session,receipt,web.id]);
  await actor('authenticated',web.subject);
  assert.deepEqual((await detail(web)).replyRoutes,[]);
  await assert.rejects(prepare(web,randomUUID()),e=>e.message==='CHANNEL_REPLY_NOT_READY');
  await assert.rejects(prepare(web,randomUUID(),web.version,true),e=>e.message==='REPLY_ROUTE_UNAVAILABLE');
  await actor('service_role');
  const proof=await value('select public.app_marketplace_web_contact_token($1,$2,true)',[session,receipt]);
  assert.equal(await value("select public.app_marketplace_connect_whatsapp($1,'fixture-consent',$2,statement_timestamp(),$3)",[account,linkPeer,proof.token]),'central');
  await actor('authenticated',web.subject);const linkedDetail=await detail(web);assert.deepEqual(linkedDetail.replyRoutes,['linked_whatsapp']);assert.equal(linkedDetail.linkedWhatsapp,true);
  for(const clock of ["now()-interval '25 hours'","now()+interval '1 minute'"]){
    await actor();await db.exec('update lead_routing.marketplace_contact_link set last_inbound='+clock);
    await actor('authenticated',web.subject);assert.deepEqual((await detail(web)).replyRoutes,[]);
    await assert.rejects(prepare(web,randomUUID(),web.version,true),e=>e.code==='55000');
  }
  await actor();await db.exec('update lead_routing.marketplace_contact_link set last_inbound=now()');
  await actor('authenticated',web.subject);
  await assert.rejects(prepare(web,c.usedKey,web.version,true),e=>e.code==='23505');
  const accepted=randomUUID();
  assert.equal(await prepare(web,accepted,web.version,true),'linked_whatsapp');
  assert.equal(await prepare(web,accepted,web.version,true),'linked_whatsapp');
  const reserveLinked=key=>value('select public.app_marketplace_contact_reply_begin($1,$2,$3,$4,$5)',[key,web.id,web.subject,web.version,web.agency]);
  const finishLinked=key=>value("select public.app_phase4_finish_staff_reply('linked_whatsapp',$1,'wamid.fixture.link',clock_timestamp())",[key]);
  await actor('service_role');assert.equal((await reserveLinked(accepted)).state,'ready');
  await actor('authenticated',web.subject);assert.equal(await final(web,accepted,'linked_whatsapp'),true);
  assert.equal(await final(web,accepted,'linked_whatsapp','15550009301'),false);
  await assert.rejects(finishLinked(accepted),denied);
  await actor('service_role');assert.equal(await finishLinked(accepted),true);assert.equal(await finishLinked(accepted),false);
  await actor();assert.equal(await value('select had_positive_send and graph_accepted_at is not null from lead_routing.marketplace_transport_attempt where id=$1',[accepted]),true);
  await actor('authenticated',web.subject);const held=randomUUID();assert.equal(await prepare(web,held,web.version,true),'linked_whatsapp');
  await actor('service_role');assert.equal((await reserveLinked(held)).state,'ready');await actor();assert.equal(await inbound(linkPeer,'fixture-linked-stop','STOP'),'central');
  await actor('authenticated',web.subject);assert.equal(await final(web,held,'linked_whatsapp'),false);await assert.rejects(prepare(web,randomUUID(),web.version,true),e=>e.message==='CUSTOMER_CONTACT_STOPPED');
  await actor();
  const responses=()=>value(`select jsonb_build_array(
    (select jsonb_agg(to_jsonb(r) order by request_id) from lead_routing.marketplace_staff_reply r),
    (select jsonb_agg(to_jsonb(r) order by request_id) from lead_routing.marketplace_contact_staff_reply r),
    (select jsonb_agg(to_jsonb(r) order by request_id) from lead_routing.send_attempt r),
    (select jsonb_agg(to_jsonb(r) order by request_id) from lead_routing.official_wa_template_attempt r))`);
  const savedResponses=await responses();
  const queueAfter=await snapshot();await db.exec(rollback);assert.equal(await value('select to_regprocedure($1)',[sig]),null);
  assert.deepEqual(await snapshot(),queueAfter);assert.deepEqual(await responses(),savedResponses);
  await db.exec(install);await db.exec(post);
  await db.exec("comment on function public.app_phase4_finish_staff_reply(text,uuid,text,timestamptz) is 'preexisting reconciled owner'");
  await db.exec(rollback);
  assert.ok(await value("select to_regprocedure('public.app_phase4_finish_staff_reply(text,uuid,text,timestamptz)')::oid"));
  await db.exec(install);await db.exec(post);
  await db.exec(`alter function ${sig} security invoker;`);await assert.rejects(db.exec(install),e=>e.code==='55000');
  await db.exec('rollback');assert.equal(await value('select prosecdef from pg_proc where oid=$1::regprocedure',[sig]),false);
});
