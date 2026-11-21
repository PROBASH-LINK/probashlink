import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {marketplaceReplyInboxSql} from '../../scripts/lead-routing/build-marketplace-reply-inbox.mjs';
import {earlyNativeDatabase, fixtureHostedPins} from './early-native-database.mjs';
import {liveReportInputs} from './recorded-report-fixture.mjs';

const migration='20261121072711_mahmuda_assigned_chats.sql';
const file=name=>readFile(new URL('../../'+name,import.meta.url),'utf8');

test('MAHMUDA CHATS reads actual isolated Central PG17 ownership/history in the caller session',async t=>{
  const {db,subjects,close}=await earlyNativeDatabase({baseOnly:true});
  t.after(close);
  await liveReportInputs(db);
  await db.exec(await fixtureHostedPins(db,await marketplaceReplyInboxSql('repair')));
  await db.exec(await file('supabase/migrations/'+migration));
  const one=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
  async function actor(subject){
    await db.exec('reset role');
    await db.query("select set_config('test.subject',$1,false)",[subject??'']);
    if(subject) await db.exec('set role authenticated');
  }
  const signedAccount='1316430438228100';
  const mine=subjects.mahmuda, another=randomUUID(), admin=randomUUID();
  await db.exec("insert into ai_private.channels values('1316430438228100','whatsapp',true,now(),now()); update lead_routing.marketplace_agent_control set enabled=true,meta_replies_enabled=true");
  await db.exec("update lead_routing.agency set approved=true,connection_verified_until=now()+interval '1 day' where id in ('mahmuda','srp')");
  for(const [id,subject,role] of [[108,another,'Staff'],[109,admin,'Admin']]){
    await db.query("insert into auth.users values($1,now(),false,null,null)",[subject]);
    await db.query("insert into mahmuda.staff_list(id,role,on_ad) values($1,$2,true)",[id,role]);
    await db.query("insert into mahmuda_private.memberships values($1,$2,$3,true,now(),$1)",[subject,id,role.toLowerCase()]);
  }
  for(const [agency,id,sub] of [['mahmuda','107',mine],['mahmuda','108',another],['srp','107',subjects.srp]]){
    await db.query(`insert into lead_routing.staff(agency,id,position,auth_user_id,staff_role,active,lead_permission,suspended,membership_verified_until)
      values($1,$2,$2::text::integer,$3,'Staff',true,true,false,now()+interval '1 day')`,[agency,id,sub]);
  }
  const list=(scope='staff',q='',unread=false,own=false)=>one('select public.app_mahmuda_assigned_chats($1,$2,$3,$4,null,null)',[scope,q,unread,own]);
  const marker='MG-LOCAL-INBOX';
  let seq=0;
  const stamp=new Date(Date.now()-60000).toISOString();
  async function seed(agency,staff,body){
    const peer='15550102'+String(++seq).padStart(3,'0'),event='wamid.fixture.chats.'+seq;
    assert.equal(await one('select public.app_marketplace_wa_dispatch($1,$2,$3,$4,$5,null)',[signedAccount,event,peer,stamp,{type:'text',text:body}]),'central');
    const id=await one('select conversation::text from lead_routing.event where provider_event=$1',[event]);
    await db.query("update lead_routing.conversation set agency=$1,staff=$2,kind='inquiry',origin_event=$3,inquiry_key='fixture-'||id,campaign='fixture',topic='fixture',pending_reason=null where id=$4",[agency,staff,event,id]);
    await db.query("insert into lead_routing.marketplace_inquiry(conversation,channel) values($1,'whatsapp') on conflict do nothing",[id]);
    return {id,event,version:await one('select version::text from lead_routing.conversation where id=$1',[id]),peer};
  }
  const assigned=await seed('mahmuda','107',marker);
  const other=await seed('mahmuda','108','Confidential other assignment');
  await seed('srp','107','Other agency');
  const mark=(scope,c,event=c.event,time=stamp,version=c.version)=>one("select public.app_mahmuda_mark_chat_seen($1,$2,$3,$4,$5)",[scope,c.id,version,time,event]);
  const denied=e=>e.code==='42501';

  await t.test('assigned Staff search and Inbox detail both show the signed marker exactly once',async()=>{
    await actor(mine);const page=await list('staff',marker.toLowerCase());
    assert.deepEqual([page.actor,page.total,page.unreadChats,page.unreadTotal,page.next],[mine,1,1,1,null]);
    assert.deepEqual(page.rows.map(x=>[x.id,x.version,x.staff,x.preview,x.unread]),[[assigned.id,assigned.version,'107',marker,1]]);
    assert.equal((await list('staff','Inquiry #'+assigned.id,true,true)).rows.length,1);
    const detail=await one("select public.app_marketplace_inbox_detail('mahmuda','staff',$1)",[assigned.id]);
    assert.equal(detail.messages.filter(m=>m.provider_event===assigned.event && m.body===marker).length,1);
  });
  await t.test('another Staff and another agency cannot recover the marker via search, detail or marking',async()=>{
    await actor(another);assert.deepEqual((await list()).rows.map(x=>x.id),[other.id]);
    assert.equal((await list('staff',marker)).total,0);await assert.rejects(mark('staff',assigned),denied);
    await assert.rejects(list('agency'),denied);
    await actor(subjects.srp);await assert.rejects(list(),denied);await assert.rejects(mark('staff',assigned),denied);
  });
  await t.test('supervisor sees only own agency, unread state is personal and read acknowledgements idempotent',async()=>{
    await actor(admin);assert.deepEqual(new Set((await list('agency')).rows.map(x=>x.id)),new Set([assigned.id,other.id]));
    assert.equal((await list('agency','',false,true)).total,0);
    await actor(mine);await assert.rejects(mark('staff',assigned,assigned.event,stamp,'999'),denied);
    await assert.rejects(mark('staff',assigned,other.event),denied);
    assert.equal(await mark('staff',assigned),true);assert.equal(await mark('staff',assigned),true);
    assert.equal((await list('staff','',true)).total,0);assert.equal((await list()).unreadTotal,0);
    await actor(admin);assert.equal((await list('agency',marker)).rows[0].unread,1);
  });
  await t.test('replayed provider ID stays single; only scoped, redacted chat history is searchable',async()=>{
    await actor();
    assert.equal(await one('select public.app_marketplace_wa_dispatch($1,$2,$3,$4,$5,null)',[signedAccount,assigned.event,assigned.peer,stamp,{type:'text',text:marker}]),'central');
    const linkToken='ab'.repeat(32);
    const confidential=await seed('mahmuda','108','PL-CONNECT '+linkToken);
    await actor(mine);assert.equal((await list('staff',marker)).rows.length,1);
    assert.equal((await list()).unreadTotal,0);
    await actor(admin);assert.equal((await list('agency',linkToken)).total,0);
    const only=await one("select public.app_mahmuda_assigned_chats('agency','',false,false,null,null,$1)",[confidential.id]);
    assert.equal(only.total,1);assert.match(only.rows[0].preview,/গোপন/);assert.ok(!only.rows[0].preview.includes(linkToken));
  });
  await t.test('cursor pages agree on authorized totals and preserve tied timestamps',async()=>{
    await actor();
    const ids=[];
    for(let i=0;i<52;i++)ids.push((await seed('mahmuda','108','Paginate check')).id);
    await actor(another);
    const first=await list('staff','Paginate check');
    assert.equal(first.total,52);assert.equal(first.rows.length,50);
    const last=await one("select public.app_mahmuda_assigned_chats('staff','Paginate check',false,false,$1,$2)",[first.next.beforeTime,first.next.beforeId]);
    assert.equal(last.total,52);assert.equal(last.next,null);
    assert.deepEqual([...first.rows,...last.rows].map(row=>row.id),ids.reverse());
  });
  await t.test('late arrivals stay unread and a concurrent closure cannot acknowledge a stale open chat',async()=>{
    await actor();
    const earlier=new Date(Date.parse(stamp)-5000).toISOString();
    await db.query('insert into lead_routing.event(account,provider_event,conversation) values ($1,$2,$3)',[signedAccount,'wamid.fixture.late',assigned.id]);
    await db.query('insert into lead_routing.message(account,provider_event,occurred_at,content) values($1,$2,$3,$4)',[signedAccount,'wamid.fixture.late',earlier,{type:'text',text:'late arrival'}]);
    await actor(mine);assert.equal((await list('staff','late arrival',true)).rows[0].unread,1);
    const otherConnection=await db.connect();
    try {
      await otherConnection.query('begin');
      await otherConnection.query('update lead_routing.conversation set closed_at=now() where id=$1',[assigned.id]);
      const pending=assert.rejects(mark('staff',assigned),denied);
      await otherConnection.query('commit');
      await pending;assert.equal((await list()).total,0);
    } finally {await otherConnection.end();}
    await actor();await db.query("update lead_routing.staff set suspended=true where agency='mahmuda' and id='108'");
    await actor(another);await assert.rejects(list(),denied);await assert.rejects(mark('staff',other),denied);
  });
  await actor();
  await t.test('private acknowledgements and authenticated-only RPC grants; reversible public interface',async()=>{
    const read='public.app_mahmuda_assigned_chats(text,text,boolean,boolean,timestamptz,bigint,bigint)';
    assert.deepEqual(await one("select array[has_function_privilege('anon',$1,'execute'),has_function_privilege('authenticated',$1,'execute'),has_function_privilege('service_role',$1,'execute')]",[read]),[false,true,false]);
    assert.equal(await one("select relrowsecurity from pg_class where oid='lead_routing.mahmuda_chat_seen'::regclass"),true);
    assert.equal(await one("select has_table_privilege('authenticated','lead_routing.mahmuda_chat_seen','select,insert,update,delete')"),false);
    await db.exec(await file('supabase/rollbacks/'+migration));
    assert.equal(await one("select has_function_privilege('authenticated',$1,'execute')",[read]),false);
    assert.equal(await one("select count(*)::int from lead_routing.mahmuda_chat_seen"),1);
  });
});
