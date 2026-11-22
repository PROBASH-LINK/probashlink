import {before,after,test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createThawabetSnapshotFixture} from '../fixtures/thawabet-snapshot-db.mjs';

let f,staff,admin,other,db;
const ids=rows=>rows.map(row=>row.id);
const chats=(actor,data={})=>f.read(actor,'company_chat_inbox_page',{p_data:data});
const leads=(actor,filters={})=>f.read(actor,'company_lead_inbox',{p_filters:filters});
const thread=(actor,id,args={})=>f.read(actor,'company_chat_snapshot',{p_conversation_id:id,...args});
const lookup=(actor,leadId,create=false)=>f.read(actor,'company_lead_conversation',{p_lead_id:leadId,p_create:create});
const deny=promise=>assert.rejects(promise,{code:'42501'});

before(async()=>{f=await createThawabetSnapshotFixture({extraRows:105});({db}=f);({staff,admin,other}=f.actors);});
after(async()=>{await f?.close();});

test('Admin counts exclusively the certified native subjects and same-owner linked chats',async()=>{
  const [cl,ll]=await Promise.all([chats(admin),leads(admin)]);
  assert.equal(cl.page.total,107); assert.equal(ll.total,107);
  assert.equal(cl.page.authorizedTotal,107); assert.equal(cl.actor.admin,true);
  assert.deepEqual(cl.page.staffOptions.sort(),[other.username,staff.username].sort());
  assert.equal(cl.counts.newLeads,107); assert.equal(cl.counts.unread,107);
  const second=await chats(admin,{cursor:JSON.parse(cl.page.nextCursor)});
  const all=new Set([...ids(cl.rows),...ids(second.rows)]);
  assert.equal(all.size,107); assert.ok(all.has(f.conversationIds.other)); assert.ok(all.has(f.conversationIds.staff));
  for(const key of ['unknown','unassigned','conflict','unverifiedParent']) {
    assert.equal(all.has(f.conversationIds[key]),false);
    await deny(thread(admin,f.conversationIds[key]));
    await deny(f.read(admin,'company_chat_context_extras',{p_conversation_id:f.conversationIds[key]}));
  }
  assert.deepEqual((await leads(admin,{id:301})).rows,[]);assert.deepEqual((await leads(admin,{id:302})).rows,[]);
});

test('Staff reads only its original Staff ID, subject and linked parents; parameter changes cannot reveal peers',async()=>{
  assert.equal((await chats(staff)).page.authorizedTotal,106);assert.equal((await chats(other)).page.authorizedTotal,1);
  assert.equal((await chats(staff,{staff:other.username})).rows.length,0);
  assert.equal((await chats(staff,{id:f.conversationIds.other})).selected,null);
  assert.deepEqual((await leads(staff,{id:201})).rows,[]);
  assert.deepEqual((await leads(staff,{view:'history',id:201})).logs,[]);
  assert.deepEqual(ids((await leads(staff,{id:101})).rows),[101]);
  assert.deepEqual(ids((await leads(staff,{view:'history',id:101})).logs),[11]);
  assert.equal((await lookup(staff,101)).conversationId,f.conversationIds.staff);
  await deny(lookup(staff,201)); await deny(thread(staff,f.conversationIds.other));
  await deny(lookup(staff,101,true));
  for(const role of ['owner','master','operations','hr'])await deny(chats({...staff,role}));
  await deny(chats({...staff,role:'admin'}));await deny(chats({...staff,staffId:other.staffId}));
  await deny(chats({...staff,subject:'a0000000-0000-4000-8000-000000000099'}));
  await deny(f.read(staff,'company_chat_inbox_page',{p_auth_user_id:other.subject}));
  await assert.rejects(f.read(staff,'company_workspace_mutate',{}),{code:'22023'});
});

test('Indexed chat cursor, literal search, per-actor totals and lead pages respect filter scope',async()=>{
  const page1=await chats(staff,{q:'SEARCHABLE'}),page2=await chats(staff,{q:'searchable',cursor:JSON.parse(page1.page.nextCursor)});
  const cursor=JSON.parse(page1.page.nextCursor);
  assert.deepEqual(Object.keys(cursor).sort(),['at','ceiling','id','key','v']);assert.match(cursor.key,/^[a-f0-9]{32}$/);
  await assert.rejects(chats(other,{q:'searchable',cursor}),{code:'22023'});
  await assert.rejects(chats(staff,{q:'a different filter',cursor}),{code:'22023'});
  assert.equal(page1.rows.length,100);assert.equal(page1.page.total,105);assert.equal(page1.page.authorizedTotal,106);
  assert.equal(page2.rows.length,5);assert.equal(page2.page.hasMore,false);
  assert.equal(new Set([...ids(page1.rows),...ids(page2.rows)]).size,105);
  assert.equal((await chats(staff,{q:'%'})).rows.length,0);
  assert.equal((await chats(other,{q:'searchable'})).page.total,0);
  assert.equal((await chats(staff,{channel:'messenger'})).page.total,0);
  const lp1=await leads(staff,{page:0,search:'searchable',country:'Malaysia',status:'new'});
  const lp2=await leads(staff,{page:1,search:'searchable',country:'Malaysia',status:'new'});
  assert.equal(lp1.total,105);assert.equal(lp1.rows.length,30);assert.equal(lp2.rows.length,30);
  assert.equal(new Set([...ids(lp1.rows),...ids(lp2.rows)]).size,60);
  assert.equal((await leads(staff,{search:'searchable',country:'Italy'})).total,0);
  await assert.rejects(chats(staff,{cursor:{id:'bad'}}),{code:'22023'});
  await assert.rejects(leads(staff,{page:-1}),{code:'22023'});
});

test('Tied timestamps preserve all message IDs on pages; receipts, sender and history are scoped',async()=>{
  const chat=f.conversationIds.staff,top=await thread(staff,chat),cursor=top.messages.at(-1);
  const lower=await thread(staff,chat,{p_before:cursor.created_at,p_before_id:cursor.id});
  assert.equal(top.messages.length,100);assert.equal(lower.messages.length,7);
  const all=[...top.messages,...lower.messages];assert.equal(new Set(ids(all)).size,107);
  const withheld=all.find(row=>row.content==='[Content withheld]');assert.ok(withheld);
  assert.equal(all.some(m=>JSON.stringify(m).includes('https://')),false);
  assert.equal(all.some(m=>'media_url' in m||'meta_message_id' in m),false);
  const otherThread=await thread(other,f.conversationIds.other);
  const receipts=await f.read(staff,'company_chat_receipts',{p_conversation_id:chat,p_ids:[withheld.id,otherThread.messages[0].id]});
  assert.deepEqual(ids(receipts.messages),[withheld.id]);await deny(f.read(staff,'company_chat_receipts',{p_conversation_id:f.conversationIds.other,p_ids:[withheld.id]}));
  const ctx=await f.read(staff,'company_chat_context_extras',{p_conversation_id:chat});assert.deepEqual(ctx.previousLeads,[]);
  assert.deepEqual((await leads(admin,{id:301,view:'history'})).logs,[]);
});

test('The private stage stays sealed, service caller enters NOBYPASSRLS and browser roles cannot execute the reader',async()=>{
  await db.query('select thawabet_inbox_copy.assert_private()');
  const acl=await db.query(`select rolname,rolcanlogin,rolsuper,rolbypassrls,has_schema_privilege(rolname,'thawabet_inbox_copy','usage') as stage,
    has_function_privilege(rolname,'public.thawabet_snapshot_readonly(uuid,text,text,text,jsonb)','execute') as rpc,
    has_table_privilege(rolname,'thawabet_snapshot.item','select') as direct
    from pg_roles where rolname in ('anon','authenticated','service_role','thawabet_snapshot_reader')`);
  for(const role of acl.rows){assert.equal(role.stage,false);assert.equal(role.rpc,['service_role','thawabet_snapshot_reader'].includes(role.rolname));
    assert.equal(role.direct,role.rolname==='thawabet_snapshot_reader');}
  const reader=acl.rows.find(row=>row.rolname==='thawabet_snapshot_reader');
  assert.equal(reader.rolbypassrls,false);assert.equal(reader.rolcanlogin,false);assert.equal(reader.rolsuper,false);
  for(const role of ['anon','authenticated']){
    await db.exec('begin read only; set local role '+role);
    try{await deny(db.query('select public.thawabet_snapshot_readonly($1,$2,$3,$4,$5)',[staff.subject,'staff','2','company_lead_inbox',{}]));}
    finally{await db.exec('rollback');}
  }
  await db.exec('begin; set local role service_role');
  try{await assert.rejects(db.query('select public.thawabet_snapshot_readonly($1,$2,$3,$4,$5)',[staff.subject,'staff','2','company_lead_inbox',{}]),{code:'25006'});}
  finally{await db.exec('rollback');}
  await db.exec("begin read only; set local role thawabet_snapshot_reader");
  try{assert.equal((await db.query('select count(*)::int n from thawabet_snapshot.item')).rows[0].n,0);}
  finally{await db.exec('rollback');}
});

test('Missing or drifted verified Central ownership control denies every data surface; no re-attestation of prepared records',async()=>{
  for(const digest of [null,'f'.repeat(64),'invalid']) {
    for(const operation of ['company_workspace_overview','company_lead_inbox','company_chat_inbox_page','company_chat_snapshot','company_lead_conversation','company_chat_receipts','company_chat_context_extras'])
      await deny(f.read(staff,operation,{p_ownership_sha256:digest}));
  }
  await assert.rejects(db.query("update thawabet_snapshot.release set ownership_sha256=repeat('f',64)"),/PREPARED_SNAPSHOT_IMMUTABLE/);
  await assert.rejects(db.query("update thawabet_snapshot.owner_identity set historical_username='edited' where staff_id=2"),/PREPARED_OWNER_EVIDENCE_IMMUTABLE/);
  const count=async()=>(await db.query('select count(*)::int n from thawabet_snapshot.item')).rows[0].n;
  const n=await count();await db.query('select thawabet_snapshot.prepare($1)',[f.batchId]);assert.equal(await count(),n);
});

test('Expiry/revocation, including owner-proof expiry, takes effect on the next read; rollback keeps records and independent writes',async()=>{
  await db.query("update thawabet_snapshot.actor_grant set valid_until=now()-interval '1 second' where subject=$1",[other.subject]);
  await deny(chats(other));
  await db.query("update thawabet_snapshot.owner_identity set valid_until=now()-interval '1 second' where subject=$1",[other.subject]);
  assert.equal((await chats(admin)).page.authorizedTotal,106);
  await deny(thread(admin,f.conversationIds.other));assert.deepEqual((await leads(admin,{id:201})).rows,[]);
  await db.exec("create table public.unrelated_write(id int);insert into public.unrelated_write values(42)");
  const before=(await db.query('select count(*)::int n from thawabet_inbox_copy.record')).rows[0].n;
  await db.exec(await readFile(new URL('../../supabase/rollbacks/destination/20261119191000_thawabet_snapshot_reader_pause.sql',import.meta.url),'utf8'));
  await deny(chats(admin));await deny(chats(staff));await db.query('select thawabet_inbox_copy.assert_private()');
  assert.equal((await db.query('select count(*)::int n from thawabet_inbox_copy.record')).rows[0].n,before);
  assert.equal((await db.query('select id from public.unrelated_write')).rows[0].id,42);
});

test('held historical chat and all child/context paths stay inaccessible without reassigning the separately certified lead',async()=>{
  const held=await createThawabetSnapshotFixture({withHeldChat:true});
  try{
    const id=held.conversationIds.held;
    const raw=await held.db.query("select count(*)::int as n from thawabet_inbox_copy.record where record_id=$1 or payload->>'conversation_id'=$1",[id]);
    assert.equal(raw.rows[0].n,2);
    const projected=await held.db.query("select count(*)::int as n from thawabet_snapshot.item where record_id=$1 or parent_id=$1",[id]);
    assert.equal(projected.rows[0].n,0);
    for(const actor of [held.actors.admin,held.actors.staff]) {
      const lists=await held.read(actor,'company_chat_inbox_page',{p_data:{q:'Synthetic held',id}});
      assert.deepEqual(lists.rows,[]);assert.equal(lists.selected,null);
      await deny(held.read(actor,'company_chat_snapshot',{p_conversation_id:id}));
      await deny(held.read(actor,'company_chat_context_extras',{p_conversation_id:id}));
      await deny(held.read(actor,'company_chat_receipts',{p_conversation_id:id,p_ids:['d0000000-0000-4000-8000-000000000008']}));
      assert.deepEqual(ids((await held.read(actor,'company_lead_inbox',{p_filters:{id:held.leadIds.heldParent}})).rows),[401]);
      assert.equal((await held.read(actor,'company_lead_conversation',{p_lead_id:401,p_create:false})).conversationId,null);
    }
    await held.db.query('select thawabet_inbox_copy.assert_private()');
  }finally{await held.close();}
});

test('private prepare compares current owner proofs to the independently registered Central control before exposing any projection',async()=>{
  const forged=createThawabetSnapshotFixture({beforePrepare:async({db,batchId,ownershipSha256})=>{
    await db.query("update thawabet_snapshot.owner_identity set subject='a0000000-0000-4000-8000-000000000098' where staff_id=2");
    const revised=(await db.query('select thawabet_snapshot.reviewed_digest($1) as digest',[batchId])).rows[0].digest;
    assert.notEqual(revised,ownershipSha256);
    await assert.rejects(db.query('select thawabet_snapshot.prepare($1)',[batchId]),/CENTRAL_AND_DESTINATION_OWNERSHIP_DIFFER/);
    assert.equal((await db.query('select count(*)::int as n from thawabet_snapshot.item')).rows[0].n,0);
    assert.equal((await db.query('select prepared_at from thawabet_snapshot.release')).rows[0].prepared_at,null);
  }});
  await assert.rejects(forged,/CENTRAL_AND_DESTINATION_OWNERSHIP_DIFFER/);
});
