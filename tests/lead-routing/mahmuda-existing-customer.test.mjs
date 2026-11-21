import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {marketplaceReplyInboxSql} from '../../scripts/lead-routing/build-marketplace-reply-inbox.mjs';
import {earlyNativeDatabase,fixtureHostedPins} from './early-native-database.mjs';
import {liveReportInputs} from './recorded-report-fixture.mjs';
import {hostedMahmudaSender} from './hosted-mahmuda-send-fixture.mjs';
import {hostedMahmudaWebhook} from './hosted-mahmuda-webhook-fixture.mjs';

const account='1316430438228100';
const marker='PL-INQUIRY malaysia factory-worker info-malaysia-factory-worker mahmuda';
const source=path=>readFile(new URL('../../'+path,import.meta.url),'utf8');
const packageFile=name=>source('scripts/lead-routing/mahmuda-legacy-inquiry/'+name+'.sql');

async function prepareCentral(db){
  // Reconstruct only the historical CRM projection read by the candidate's opt-out check.
  await db.exec(`alter table ai_private.delivery_jobs add column event_time timestamptz;
    alter table public.whatsapp_messages add column created_at timestamptz default now(),add column content text,add column message_type text default 'text';
    create table public.leads(id bigint primary key,mobile text);
    create table ai_private.lead_work(lead_id bigint,customer_opt_in boolean,opted_out_at timestamptz,closed_at timestamptz);
    create function ai_private.ops_phone(p text) returns text language sql immutable set search_path to '' as $function$
 select case when x~'^01[3-9][0-9]{8}$' then '88'||x when x~'^1[3-9][0-9]{8}$' then '880'||x else x end from (select regexp_replace(coalesce(p,''),'[^0-9]','','g') x) a;
$function$;`);
  assert.equal((await db.query("select md5(pg_get_functiondef('ai_private.ops_phone(text)'::regprocedure)) as digest")).rows[0].digest,'617343d286ebf58623c345c7b109c8ee');
  await liveReportInputs(db);
  await db.exec(await fixtureHostedPins(db,await marketplaceReplyInboxSql('repair')));
  await db.exec(await source('scripts/lead-routing/bootstrap-information-routing.sql'));
  // Apply only the reviewed allocator patch to reproduce Central's active allocator on this schema.
  const handover=await source('supabase/migrations/20261120113058_marketplace_requested_human_assignment.sql');
  const patch=handover.match(/do \$patch\$ declare f regprocedure:=to_regprocedure\('lead_routing\.assign_pending\(bigint,text\)'\);[\s\S]+?end \$patch\$;/i);
  assert.ok(patch,'live allocator patch');
  await db.exec(patch[0]);
  await db.query("insert into ai_private.channels values($1,'whatsapp',true,now(),now())",[account]);
  await db.exec('update lead_routing.marketplace_agent_control set enabled=true,meta_replies_enabled=true');
}

test('Central webhook routes new MAHMUDA requests for old CRM customers through the assigned Staff Inbox',async t=>{
  const {db,subjects,close}=await earlyNativeDatabase({baseOnly:true});
  t.after(close);
  await prepareCentral(db);
  const scalar=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
  async function actor(role='postgres',subject=''){
    assert.ok(['postgres','service_role','authenticated'].includes(role));
    await db.exec('reset role');await db.query("select set_config('test.subject',$1,false)",[subject]);
    await db.exec('set role '+role);
  }
  const legacyPeer='15550100001',newPeer='15550100002',thirdPeer='15550100003';
  const inbound=(peer,event,body,at)=>scalar('select public.app_marketplace_wa_dispatch($1,$2,$3,$4,$5,null)',
    [account,event,peer,at??new Date(Date.now()-2000),{type:'text',text:body}]);
  const eventOwner=event=>db.query(`select c.id,c.agency,c.staff,c.version from lead_routing.event e
    join lead_routing.conversation c on c.id=e.conversation where (e.account,e.provider_event)=($1,$2)`,[account,event]).then(r=>r.rows);
  const lane=peer=>scalar('select lane from lead_routing.peer_lane where account=$1 and recipient=$2',[account,peer]);
  const crmId=randomUUID(),historicalAt=new Date(Date.now()-18000);
  await db.query("insert into public.whatsapp_conversations(id,phone_number,last_customer_account_id) values($1,$2,$3)",[crmId,legacyPeer,account]);
  await db.query("insert into public.whatsapp_messages(id,conversation_id,sender_type,meta_message_id) values($1,$2,'customer','wamid.fixture.private.crm')",[randomUUID(),crmId]);
  const originalRpc=()=>scalar("select md5(pg_get_functiondef('public.app_marketplace_wa_dispatch(text,text,text,timestamptz,jsonb,text)'::regprocedure))");
  const schedules=()=>scalar("select coalesce(jsonb_agg(to_jsonb(j) order by jobid),'[]') from cron.job j");
  const original=await originalRpc(),jobs=await schedules();
  await t.test('reproduces historical CRM continuity on the prior Central function',async()=>{
    assert.equal(await inbound(legacyPeer,'wamid.fixture.old-marker',marker,historicalAt),'legacy');
    assert.deepEqual(await eventOwner('wamid.fixture.old-marker'),[]);
    assert.equal(await lane(legacyPeer),'legacy');
    await db.query("insert into public.whatsapp_messages(id,conversation_id,sender_type,meta_message_id) values($1,$2,'customer','wamid.fixture.old-marker')",[randomUUID(),crmId]);
  });
  await db.exec(await packageFile('01-preflight'));
  await db.exec(await packageFile('02-install'));
  await db.exec(await packageFile('03-postcheck'));
  assert.notEqual(await originalRpc(),original);
  await t.test('empty-install rollback restores the exact original routing authority',async()=>{
    await db.exec(await packageFile('04-rollback'));assert.equal(await originalRpc(),original);assert.deepEqual(await schedules(),jobs);
    await db.exec(await packageFile('01-preflight'));await db.exec(await packageFile('02-install'));await db.exec(await packageFile('03-postcheck'));
  });
  await t.test('pre-cutover legacy delivery retains its existing route on a provider replay',async()=>{
    assert.equal(await inbound(legacyPeer,'wamid.fixture.old-marker',marker,historicalAt),'legacy');
    assert.deepEqual(await eventOwner('wamid.fixture.old-marker'),[]);
  });
  const sender=hostedMahmudaSender(db);
  const webhook=hostedMahmudaWebhook(db);
  await t.test('inbound candidate requires an authentic Central WABA envelope',async()=>{
    assert.equal((await webhook.postMessage(newPeer,'wamid.fixture.bad-signature',marker,{signature:false})).status,401);
    assert.equal((await webhook.postMessage(newPeer,'wamid.fixture.wrong-waba',marker,{waba:'999999999999999'})).status,403);
    assert.deepEqual(await eventOwner('wamid.fixture.bad-signature'),[]);
    assert.deepEqual(await eventOwner('wamid.fixture.wrong-waba'),[]);
  });
  let owned;
  const oldEvent='wamid.fixture.old.new-inquiry',formerlyNew='wamid.fixture.fresh';
  const stamp=new Date(Math.floor((Date.now()-8000)/1000)*1000);
  const testMarker='MG-QASTAGE1';
  const ownerSubject=subjects.mahmuda;
  const detail=(id,agency='mahmuda')=>scalar("select public.app_marketplace_inbox_detail($1,'staff',$2)",[agency,id]);
  const body='Synthetic acknowledgement';
  const prepare=(key)=>scalar('select public.app_marketplace_prepare_inbox_reply($1,$2,$3,$4,$5,false)',
    ['mahmuda',owned.id,owned.version,key,body]);
  await t.test('fresh and historical customers receive independent real allocator assignments',async()=>{
    for(const [peer,event] of [[legacyPeer,oldEvent],[newPeer,formerlyNew]]){
      const text=peer===legacyPeer?testMarker+'\n'+marker:marker;
      assert.equal((await webhook.postMessage(peer,event,text,{timestamp:stamp})).status,200);
      await actor();
      assert.ok(!webhook.legacyEvents.includes(event));
      const rows=await eventOwner(event);assert.equal(rows.length,1);
      assert.deepEqual([rows[0].agency,rows[0].staff],['mahmuda','107']);
      if(peer===legacyPeer)owned=rows[0];
    }
    assert.equal(await lane(legacyPeer),'legacy');assert.equal(await lane(newPeer),'central');
    assert.equal(await inbound(legacyPeer,'wamid.fixture.ordinary','Prior CRM conversation'),'legacy');
    assert.deepEqual(await eventOwner('wamid.fixture.ordinary'),[]);
    assert.equal(await scalar("select count(*)::int from lead_routing.marketplace_triage where provider_event=$1 and state in ('queued','working','sending')",[oldEvent]),0);
    for(const [id,text,options] of [
      ['wamid.fixture.unknown-topic','PL-INQUIRY malaysia unknown-work unknown-topic mahmuda',{}],
      ['wamid.fixture.forwarded',marker,{forwarded:true}],
    ]){
      assert.equal((await webhook.postMessage(legacyPeer,id,text,options)).status,200);
      assert.deepEqual(await eventOwner(id),[]);assert.ok(!webhook.legacyEvents.includes(id));
    }
    const oldRef='wamid.fixture.unrelated-inquiry';
    assert.equal((await webhook.postMessage(legacyPeer,oldRef,'Inquiry #99999999 CRM request')).status,200);
    assert.ok(webhook.legacyEvents.includes(oldRef));assert.deepEqual(await eventOwner(oldRef),[]);

  });
  await t.test('same provider event cannot create or overwrite another inquiry',async()=>{
    assert.equal((await webhook.postMessage(legacyPeer,oldEvent,testMarker+'\n'+marker,{timestamp:stamp})).status,200);
    assert.deepEqual(await eventOwner(oldEvent),[owned]);
    await assert.rejects(inbound(legacyPeer,oldEvent,'Changed\n'+marker,stamp),e=>e.code==='23505');
    assert.deepEqual(await eventOwner(oldEvent),[owned]);
    // Two independent backend sessions receive the same synthetic signed message concurrently.
    const other='wamid.fixture.new.second',second=await db.connect();
    try{
      const args=[account,other,legacyPeer,stamp,{type:'text',text:marker}];
      const sql='select public.app_marketplace_wa_dispatch($1,$2,$3,$4,$5,null) as lane';
      const arrivals=await Promise.all([db.query(sql,args),second.query(sql,args)]);
      assert.deepEqual(arrivals.map(r=>r.rows[0].lane),['central','central']);
    }finally{await second.end();}
    assert.equal((await eventOwner(other)).length,1);
    assert.equal(await scalar("select count(*)::int from lead_routing.conversation where origin_event=$1",[other]),1);
    const [next]=await eventOwner(other);assert.notEqual(next.id,owned.id);assert.equal(next.agency,'mahmuda');
  });
  await t.test('references resolve only within the same account, peer and inquiry',async()=>{
    const event='wamid.fixture.reference';
    assert.equal((await webhook.postMessage(legacyPeer,event,'Inquiry #'+owned.id+' continuation')).status,200);
    await actor();assert.deepEqual(await eventOwner(event),[owned]);
    const quoted='wamid.fixture.quote';
    assert.equal((await webhook.postMessage(legacyPeer,quoted,'Follow up',{replyTo:oldEvent})).status,200);
    await actor();assert.deepEqual(await eventOwner(quoted),[owned]);
    // A quote originating at the same Central number still cannot bind a different customer.
    await db.query("insert into public.whatsapp_conversations(id,phone_number,last_customer_account_id) values($1,$2,$3)",[randomUUID(),thirdPeer,account]);
    const unmarked='wamid.fixture.legacy-reference-untouched';
    assert.equal((await webhook.postMessage(thirdPeer,unmarked,'Inquiry #99999999 another CRM question')).status,200);
    assert.ok(webhook.legacyEvents.includes(unmarked));assert.deepEqual(await eventOwner(unmarked),[]);
    const foreignQuote='wamid.fixture.quote.foreign';
    await webhook.postMessage(thirdPeer,foreignQuote,'Follow up',{replyTo:oldEvent});
    await actor();assert.ok((await eventOwner(foreignQuote)).every(row=>row.id!==owned.id));
    const old='wamid.fixture.closed-inquiry';
    assert.equal((await webhook.postMessage(legacyPeer,old,marker)).status,200);
    await actor();const [closed]=await eventOwner(old);assert.notEqual(closed.id,owned.id);
    await db.query('update lead_routing.conversation set closed_at=clock_timestamp() where id=$1',[closed.id]);
    const stale='wamid.fixture.stale-quote';
    await webhook.postMessage(legacyPeer,stale,'Follow-up on closed Inquiry',{replyTo:old});
    await actor();const staleOwners=await eventOwner(stale);
    assert.ok(staleOwners.every(item=>item.id!==closed.id&&item.id!==owned.id));
    await inbound(thirdPeer,'wamid.fixture.not-mine','Inquiry #'+owned.id+' unrelated');
    const others=await eventOwner('wamid.fixture.not-mine');
    assert.ok(others.every(row=>row.id!==owned.id));
  });
  await t.test('role-scoped Inbox exposes only the assigned inquiry; old CRM history remains private',async()=>{
    await actor('authenticated',ownerSubject);
    const list=await scalar("select public.app_marketplace_work_inbox('mahmuda','staff')");
    assert.ok(list.assignments.some(a=>a.id===owned.id));
    const d=await detail(owned.id);
    assert.deepEqual(d.replyRoutes,['whatsapp']);assert.ok(d.messages.some(m=>m.provider_event===oldEvent));
    assert.ok(d.messages.every(m=>!['wamid.fixture.private.crm','wamid.fixture.ordinary','wamid.fixture.not-mine'].includes(m.provider_event)));
    await actor('authenticated',subjects.srp);
    await assert.rejects(detail(owned.id),e=>e.code==='42501');
    await assert.rejects(prepare(randomUUID()),e=>e.code==='42501');
    await actor();
  });
  await t.test('Central reserves once and records correlated provider acceptance, delivered and read evidence',async()=>{
    const key=randomUUID();
    await actor('authenticated',ownerSubject);assert.equal(await prepare(key),'queued');
    await actor();
    const denied=await sender.post(owned.id,key,subjects.srp);
    assert.notEqual(denied.status,200);assert.equal(sender.graph.length,0);
    for(let i=0;i<2;i++){
      const response=await sender.post(owned.id,key,ownerSubject);
      assert.deepEqual([response.status,await response.json(),sender.errors],[200,{state:'accepted'},[]]);
    }
    const provider='wamid.fixture.'+key;
    assert.deepEqual(sender.graph,[{peer:legacyPeer,key,provider,sender:account}]);
    const attempt=()=>scalar("select jsonb_build_array(state,delivery,graph_accepted_at is not null) from lead_routing.send_attempt where request_id=$1",[key]);
    assert.deepEqual(await attempt(),['accepted',null,true]);
    await webhook.postReceipt(newPeer,provider,'read',{key});await actor();
    assert.deepEqual(await attempt(),['accepted',null,true]);
    for(const [event,stored] of [['sent','sent'],['delivered','delivered'],['read','read'],['sent','read']]){
      assert.equal((await webhook.postReceipt(legacyPeer,provider,event,{key})).status,200);
      await actor();assert.deepEqual(await attempt(),['accepted',stored,true]);
    }
    const staffQuote='wamid.fixture.staff-follow-up';
    assert.equal((await webhook.postMessage(legacyPeer,staffQuote,'Question about that answer',{replyTo:provider})).status,200);
    await actor();assert.deepEqual(await eventOwner(staffQuote),[owned]);
    const verifier=(await packageFile('verify-owner-test')).replace('null::text','$1::text').replace('null::uuid','$2::uuid');
    const proof=(await db.query(verifier,[testMarker,key])).rows[0];
    assert.deepEqual([proof.routed_messages,proof.inquiries,proof.assigned_to_mahmuda,proof.other_agency,proof.legacy_copies,proof.reply_state,proof.provider_receipt],
      ['1','1','1','0','0','accepted','read']);
    assert.ok(proof.accepted_at&&proof.receipt_at);

  });
  await t.test('membership revocation and STOP during a reserved send result in zero additional Graph calls',async()=>{
    const count=sender.graph.length,revokedKey=randomUUID();
    await actor('authenticated',ownerSubject);assert.equal(await prepare(revokedKey),'queued');await actor();
    sender.atDispatch(()=>db.query('update mahmuda_private.memberships set active=false where auth_user_id=$1',[ownerSubject]));
    assert.notEqual((await sender.post(owned.id,revokedKey,ownerSubject)).status,200);
    assert.equal(sender.graph.length,count);
    await actor('authenticated',ownerSubject);await assert.rejects(detail(owned.id),e=>e.code==='42501');
    await actor();await db.query('update mahmuda_private.memberships set active=true where auth_user_id=$1',[ownerSubject]);
    // A separately owned inquiry on the same peer lets us exercise STOP without resetting the held reservation.
    const [another]=await eventOwner('wamid.fixture.new.second');
    const key=randomUUID();await actor('authenticated',ownerSubject);
    assert.equal(await scalar("select public.app_marketplace_prepare_inbox_reply('mahmuda',$1,$2,$3,$4,false)",[another.id,another.version,key,body]),'queued');
    await actor();sender.atDispatch(async()=>{
      assert.equal((await webhook.postMessage(legacyPeer,'wamid.fixture.stop','STOP')).status,200);await actor();
    });
    assert.notEqual((await sender.post(another.id,key,ownerSubject)).status,200);
    assert.notEqual((await sender.post(another.id,key,ownerSubject)).status,200);
    await actor('authenticated',ownerSubject);await assert.rejects(prepare(randomUUID()),e=>e.message==='CUSTOMER_CONTACT_STOPPED');
    assert.equal(sender.graph.length,count);await actor('service_role');
    assert.equal(await scalar('select public.app_routing_legacy_send_allowed($1)',[legacyPeer]),false);
    assert.equal(await scalar('select public.app_routing_legacy_send_allowed($1)',[thirdPeer]),true);
    await actor();
    assert.equal((await webhook.postMessage(legacyPeer,'wamid.fixture.start','START',{timestamp:new Date(Date.now()+1500)})).status,200);
    await actor('authenticated',ownerSubject);
    assert.equal(await scalar("select public.app_marketplace_staff_can_dispatch($1,$2,'whatsapp',$3)",[another.id,key,legacyPeer]),false);
    assert.equal(await prepare(randomUUID()),'queued');
    await actor();assert.notEqual((await sender.post(another.id,key,ownerSubject)).status,200);assert.equal(sender.graph.length,count);
    await actor();
  });
  await t.test('a contact opted out in the old operational CRM can enter the Inbox, but staff cannot contact them',async()=>{
    const peer='15550100004',chat=randomUUID(),message=randomUUID();
    await actor();
    await db.query('insert into public.whatsapp_conversations(id,phone_number,last_customer_account_id) values($1,$2,$3)',[chat,peer,account]);
    await db.query(`insert into public.whatsapp_messages(id,conversation_id,sender_type,meta_message_id,content,created_at)
      values($1,$2,'customer','wamid.fixture.legacy-stop','STOP',now()-interval '1 hour')`,[message,chat]);
    await db.query(`insert into ai_private.delivery_jobs(channel,account_id,peer,conversation_id,incoming_id,event_id,event_time)
      values('whatsapp',$1,$2,$3,$4,'wamid.fixture.legacy-stop',now()-interval '1 hour')`,[account,peer,chat,message]);
    // This older, CRM-bound WAMID predates the ingress identity ledger.
    assert.equal((await webhook.postMessage(peer,'wamid.fixture.legacy-stop',marker)).status,200);
    assert.ok(webhook.legacyEvents.includes('wamid.fixture.legacy-stop'));
    assert.deepEqual(await eventOwner('wamid.fixture.legacy-stop'),[]);
    const event='wamid.fixture.opted-out-request';assert.equal((await webhook.postMessage(peer,event,marker)).status,200);
    const [c]=await eventOwner(event);assert.equal(c.agency,'mahmuda');assert.equal(c.staff,'107');
    await actor('authenticated',ownerSubject);
    assert.deepEqual((await detail(c.id)).replyRoutes,[]);
    await assert.rejects(scalar("select public.app_marketplace_prepare_inbox_reply('mahmuda',$1,$2,$3,$4,false)",
      [c.id,c.version,randomUUID(),body]),e=>e.message==='CUSTOMER_CONTACT_STOPPED');
    await actor('service_role');assert.equal(await scalar('select public.app_routing_legacy_send_allowed($1)',[peer]),false);
    await actor();
  });
  await t.test('historical STOP survives an unbound START in an older Central chat',async()=>{
    const peer='15550100005',chat=randomUUID();
    await db.query('insert into public.whatsapp_conversations(id,phone_number,last_customer_account_id) values($1,$2,$3)',[chat,peer,account]);
    await db.query(`insert into public.whatsapp_messages(id,conversation_id,sender_type,meta_message_id,content,created_at)
      values($1,$3,'customer','wamid.fixture.stop.no-job','STOP',now()-interval '1 hour'),
            ($2,$3,'customer','wamid.fixture.start.unbound','START',now()-interval '30 minutes')`,[randomUUID(),randomUUID(),chat]);
    const event='wamid.fixture.old-stop-request';
    assert.equal((await webhook.postMessage(peer,event,marker)).status,200);
    const [c]=await eventOwner(event);
    await actor('authenticated',ownerSubject);
    await assert.rejects(scalar("select public.app_marketplace_prepare_inbox_reply('mahmuda',$1,$2,$3,$4,false)",
      [c.id,c.version,randomUUID(),body]),e=>e.message==='CUSTOMER_CONTACT_STOPPED');
    await actor();
  });
  await t.test('a 25-hour-old Central message from a legacy customer permits Inbox reads and blocks free-text sends',async()=>{
    const peer='15550100006',event='wamid.fixture.aged',key=randomUUID(),sentBefore=sender.graph.length;
    await db.query('insert into public.whatsapp_conversations(id,phone_number,last_customer_account_id) values($1,$2,$3)',[randomUUID(),peer,account]);
    const timestamp=new Date(Date.now()-25*60*60*1000);
    assert.equal((await webhook.postMessage(peer,event,marker,{timestamp})).status,200);
    const [c]=await eventOwner(event);
    assert.equal(await lane(peer),'legacy');
    assert.deepEqual([c.agency,c.staff],['mahmuda','107']);
    await actor('authenticated',ownerSubject);
    const inbox=await detail(c.id);
    assert.ok(inbox.messages.some(m=>m.provider_event===event));
    assert.deepEqual(inbox.replyRoutes,[]);
    await assert.rejects(scalar("select public.app_marketplace_prepare_inbox_reply('mahmuda',$1,$2,$3,$4,false)",
      [c.id,c.version,key,body]),e=>e.message==='REPLY_ROUTE_UNAVAILABLE');
    await actor();assert.notEqual((await sender.post(c.id,key,ownerSubject)).status,200);
    assert.equal(sender.graph.length,sentBefore);
    assert.equal(await scalar("select count(*)::int from lead_routing.send_attempt where request_id=$1",[key]),0);
  });
  await t.test('populated rollback freezes routing and preserves signed history, ownership and recovery schedule',async()=>{
    await db.exec(await packageFile('04-rollback'));
    assert.equal(await scalar('select lead_routing.mahmuda_legacy_enabled()'),false);
    assert.deepEqual(await schedules(),jobs);
    assert.deepEqual(await eventOwner(oldEvent),[owned]);
    await inbound(legacyPeer,'wamid.fixture.rolled-back',marker);assert.deepEqual(await eventOwner('wamid.fixture.rolled-back'),[]);
    assert.equal(await scalar("select count(*)::int from lead_routing.marketplace_transport_target($1)",[owned.id]),0);
  });
});
