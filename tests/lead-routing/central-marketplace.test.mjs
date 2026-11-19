import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { setup } from './central-marketplace-fixture.mjs';
import { PGlite } from '@electric-sql/pglite';
import { holdUnresolvedWhatsAppIdentities, routeBoundWhatsApp, validateBoundEnvelope } from '../../supabase/functions/ai-channel/inbound-dispatch.ts';
import { parseMeta } from '../../supabase/functions/ai-channel/protocol.ts';
import { runQueue } from '../../src/lib/lead-routing/projection-worker.mjs';
import { sendRoutedReply } from '../../supabase/functions/ai-channel/routed-reply.ts';

const acct='1316430438228100', business='1388377416316756';
const hash=value=>createHash('sha256').update(value).digest('hex');
const noNetwork=()=>{throw Error('unrequested I/O');};
const scalar=async(db,sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];

test('the five original Central agency IDs route a preferred inquiry to its verified staff and expose only the assigned inbox', async () => {
 const db = new PGlite();
 const agencies = ['alislah','srp','thawabet','mahmuda','ayman'];
 const subjects = new Map(agencies.map(agency => [agency,randomUUID()]));
 const owners = new Map();
 try {
  await setup(db);
  for (const [agency,subject] of subjects) {
   await db.query('insert into auth.users values($1,now(),false,null,null)',[subject]);
   await db.query("insert into ai_private.test_chat_eligible values($1,'7')",[agency]);
   if (agency === 'alislah') {
    const org = randomUUID();
    await db.exec("insert into public.staff_list values(7,'Staff',true)");
    await db.query('insert into public.app_organizations values($1,true)',[org]);
    await db.query("insert into public.app_memberships values($1,'staff_list','7',$2,true,now(),'management',array['portal.management'])",[org,subject]);
   } else {
    // Model the existing identity lookup at its database boundary. Assignment, its
    // reverse-membership check and authenticated inquiry reads use the real migrations.
    await db.exec(`create schema ${agency}; create schema ${agency}_private;
      create table ${agency}.staff_list(id bigint primary key,role text,on_ad boolean);
      create table ${agency}_private.memberships(auth_user_id uuid,staff_id bigint,access_role text,
        active boolean,verified_at timestamptz,verified_by uuid);
      insert into ${agency}.staff_list values(7,'Staff',true);
      create or replace function public.app_my_${agency}_access() returns jsonb stable language sql as $$
        select jsonb_build_object('company','${agency}','id',staff_id,'role',access_role)
        from ${agency}_private.memberships where auth_user_id=auth.uid() and active and verified_at is not null
      $$;`);
    await db.query(`insert into ${agency}_private.memberships values($1,7,'staff',true,now(),$1)`,[subject]);
   }
   await db.query("update lead_routing.agency set approved=true,receiving=true,connection_verified_until=now()+interval '1 day' where id=$1",[agency]);
   await db.query(`insert into lead_routing.staff (agency,id,position,auth_user_id,staff_role,active,lead_permission,
     suspended,on_leave,available,effective_ads,membership_verified_until,duty_until)
     values ($1,'7',1,$2,'Staff',true,true,false,false,true,true,now()+interval '1 day',now()+interval '1 day')`,[agency,subject]);
   await db.query("insert into lead_routing.campaign_agency values('work',$1,true)",[agency]);
   const session = hash('five-company fixture '+agency), request = randomUUID();
   await db.exec('set role service_role');
   const intake = await scalar(db,"select public.app_marketplace_web_inquiry($1,$2,'saudi','drive','driver',$3,'Test inquiry')",[session,request,agency]);
   assert.equal(intake.state,'assigned',agency);
   await db.exec('reset role');
   const row = (await db.query(`select c.id::text,c.agency,c.staff from lead_routing.marketplace_web_event e
     join lead_routing.conversation c on c.id=e.conversation where request_id=$1`,[request])).rows[0];
   assert.equal(row.agency,agency);
   assert.equal(row.staff,'7');
   owners.set(agency,row.id);
  }
  await db.exec("delete from ai_private.test_chat_eligible where agency='srp'");
  const held = await scalar(db,"select public.app_marketplace_web_inquiry($1,$2,'saudi','drive','driver','srp','New question')",
    [hash('no SRP staff on duty'),randomUUID()]);
  assert.equal(held.state,'consent_required');
  await db.exec('set role authenticated');
  for (const [agency,subject] of subjects) {
   await db.query("select set_config('test.subject',$1,false)",[subject]);
   for (const [inbox,id] of owners) {
    const visible = await scalar(db,'select count(*)::int from public.app_marketplace_staff_messages($1,$2)',[inbox,id]);
    assert.equal(visible,inbox===agency?1:0,agency+' reading '+inbox);
   }
  }
 } finally { await db.close(); }
});

test('Central website and signed-channel SQL allocate one tenant and staff, isolate histories, preserve choices and hold uncertain contact',async()=>{
 const db=new PGlite();
 try{
  const users=await setup(db);
  const web=(peer,request,args={})=>scalar(db,'select public.app_marketplace_web_inquiry($1,$2,$3,$4,$5,$6,$7,$8,$9)',
    [hash(peer),request,args.country||'saudi','drive',args.service===undefined?'driver':args.service,args.agency??null,args.text||'Question',args.parent??null,args.change??false]);
  const wa=(peer,event,text,args={})=>scalar(db,'select public.app_marketplace_whatsapp($1,$2,$3,$4,$5)',
    [acct,event,peer,args.at||new Date(),JSON.stringify({text,type:'text',...args.content})]);
  const owner=async(e)=>(await db.query('select c.id::text,c.agency,c.staff,c.version from lead_routing.event e join lead_routing.conversation c on c.id=e.conversation where e.provider_event=$1',[e])).rows[0];
  const webOwner=(peer,key)=>owner('web:'+hash(peer)+':'+key);
  const k=randomUUID(), repeated=await Promise.all(Array.from({length:8},()=>web('repeat',k)));
  assert.ok(repeated.every(r=>r.state==='assigned'&&r.receipt===k));
  const first=await webOwner('repeat',k);
  assert.equal(first.agency,'agency-six');assert.equal(first.staff,'one');
  assert.equal(await scalar(db,"select count(*)::int from lead_routing.audit where decision='assign'"),1);
  await assert.rejects(web('repeat',k,{text:'Changed replay'}),e=>e.code==='23505');
  const next=await web('repeat',randomUUID(),{text:'Follow-up',parent:k});
  assert.equal(next.state,'assigned');
  const ids=[];
  for(let i=0;i<4;i++){const key=randomUUID(),peer='peer'+i;await web(peer,key);ids.push(await webOwner(peer,key));}
  assert.deepEqual(ids.map(r=>r.agency+':'+r.staff),['agency-seven:one','agency-six:two','agency-seven:two','agency-six:one']);
  assert.equal(await scalar(db,"select count(*)::int from lead_routing.message where next_attempt<='now' and status='pending'"),0);
  const k2=randomUUID();await web('repeat',k2,{agency:'agency-seven',country:'uae',service:'driver-uae'});
  const second=await webOwner('repeat',k2);
  assert.notEqual(second.id,first.id);assert.equal(second.agency,'agency-seven');
  await assert.rejects(web('foreign',randomUUID(),{parent:k}),e=>e.code==='22023');
  const setSubject=subject=>scalar(db,"select set_config('test.subject',$1,false)",[subject]);
  await setSubject(users['agency-sixone']);
  assert.equal(await scalar(db,'select count(*)::int from public.app_marketplace_staff_scope($1,$2,null)',['agency-six',first.id]),1);
  assert.equal(await scalar(db,'select count(*)::int from public.app_marketplace_staff_messages($1,$2)',['agency-seven',second.id]),0);
  assert.equal(await scalar(db,'select public.app_marketplace_staff_reply($1,$2,$3,$4)',['agency-six',first.id,randomUUID(),'Website response']),'website');
  assert.equal(await scalar(db,'select count(*)::int from public.app_marketplace_web_replies($1,$2)',[hash('repeat'),k]),1);
  assert.equal(await scalar(db,'select count(*)::int from public.app_marketplace_web_replies($1,$2)',[hash('foreign'),k]),0);
  assert.equal((await scalar(db,'select public.app_marketplace_ai_context($1,$2)',['agency-six',first.id])).state,'assist');
  await db.exec("update lead_routing.agency set receiving=false where id='agency-six'");
  const pending=randomUUID();assert.equal((await web('selected',pending,{agency:'agency-six'})).state,'consent_required');
  assert.equal((await web('selected',randomUUID(),{agency:'agency-six',parent:pending,text:'status?'})).state,'consent_required');
  assert.equal((await web('selected',randomUUID(),{parent:pending,change:true,text:'I consent to another eligible agency'})).state,'assigned');
  assert.equal((await webOwner('selected',pending)).agency,'agency-seven');
  assert.equal(await scalar(db,"select count(*)::int from lead_routing.audit where decision='customer_consented_preference_change'"),1);
  await db.exec("update lead_routing.agency set receiving=false where id='agency-seven'");
  assert.equal((await web('nobody',randomUUID())).state,'pending');
  await db.exec("update lead_routing.agency set receiving=true where id in ('agency-six','agency-seven')");
  const peer='00000100123', time=new Date(Date.now()-6000), marker='Question\nPL-INQUIRY saudi drive driver agency-six';
  assert.equal(await wa(peer,'wamid.start',marker,{at:time}),'central');
  assert.equal(await wa(peer,'wamid.start',marker,{at:time}),'central');
  const w=await owner('wamid.start');assert.equal(w.agency,'agency-six');
  await wa(peer,'wamid.follow','Thank you');
  assert.equal((await owner('wamid.follow')).id,w.id);
  await wa(peer,'wamid.new','Question\nPL-INQUIRY uae drive driver-uae agency-seven');
  const unrelated=await owner('wamid.new');assert.equal(unrelated.agency,'agency-seven');assert.notEqual(unrelated.id,w.id);
  const staff=users[w.agency+w.staff], replyKey=randomUUID();
  await setSubject(staff);
  assert.equal(await scalar(db,'select public.app_marketplace_staff_reply($1,$2,$3,$4)',[w.agency,w.id,replyKey,'Reply']),'queued');
  const verified=()=>scalar(db,'select public.app_marketplace_verified_reply($1,$2,$3,$4,$5)',[w.agency,w.id,w.version,staff,replyKey]);
  assert.equal(await verified(),'Reply');
  await wa(peer,'wamid.optout','STOP',{at:new Date(Date.now()-3000)});assert.equal(await verified(),null);
  await wa(peer,'wamid.oldoptin','START',{at:new Date(Date.now()-5000)});assert.equal(await verified(),null);
  await wa(peer,'wamid.optin','START',{at:new Date(Date.now()-2000)});assert.equal(await verified(),'Reply');
  await wa(peer,'wamid.file','[document]',{content:{type:'document',media:{id:'12345'}}});
  const held=await owner('wamid.file');assert.equal(held.staff,null);
  assert.equal(await verified(),null);
  assert.equal((await scalar(db,'select public.app_marketplace_ai_context($1,$2)',[w.agency,w.id])).state,'handoff');
  await wa(peer,'wamid.quote','For this job',{content:{routing:{replyTo:'wamid.start'}}});
  assert.equal((await owner('wamid.quote')).id,w.id);
  assert.equal(await scalar(db,"select count(*)::int from public.routing_worker_claim()"),0);
  await db.query('update lead_routing.marketplace_member set active=false where subject=$1',[staff]);
  assert.equal(await scalar(db,'select count(*)::int from public.app_marketplace_staff_scope($1,$2,null)',[w.agency,w.id]),0);
  await db.exec('set role anon');
  await assert.rejects(wa('000000101010','forbidden',marker),e=>e.code==='42501');
  await assert.rejects(db.query('select * from lead_routing.marketplace_web_event'),e=>e.code==='42501');
 }finally{await db.close();}
});

test('signed-envelope branch holds scoped identities without fallback and never contacts a secondary project in central mode',async()=>{
 const binding={channel:'whatsapp',account_id:acct,enabled:true,verified_at:'ok',webhook_verified_at:'ok'};
 const messages=[{id:'wamid.held',from_user_id:'business-scoped-only',timestamp:'1780000000',type:'text',text:{body:'sensitive'}},
   {id:'wamid.valid',from:'00000100000',timestamp:'1780000000',type:'text',text:{body:'ordinary'}}];
 const body={object:'whatsapp_business_account',entry:[{id:business,changes:[{field:'messages',value:{messaging_product:'whatsapp',metadata:{phone_number_id:acct},messages}}]}]};
 assert.equal(validateBoundEnvelope(body,'broker-v1'),true);
 const held=[];
 const filtered=await holdUnresolvedWhatsAppIdentities(body,async args=>{held.push(args);return true;});
 assert.deepEqual(held.map(i=>[i.p_event,i.p_kind]),[['wamid.held','message']]);
 const inbound=parseMeta(filtered,[binding],1780000000000);assert.equal(inbound.length,1);
 assert.equal(await routeBoundWhatsApp(inbound[0],'broker-v1',[binding],async args=>{assert.equal(args.p_event,'wamid.valid');return 'central';}),true);
 await assert.rejects(holdUnresolvedWhatsAppIdentities(body,async()=>false),/NOT_SAVED/);
 await assert.rejects(runQueue({PROBASHLINK_DATABASE_MODE:'central',LEAD_ROUTING_WORKER_ENABLED:'true'},noNetwork),/WORKER_DISABLED/);
 const request=randomUUID(),uid=randomUUID(),calls=[];
 await assert.rejects(sendRoutedReply({id:2,request_id:request},{env:n=>n==='PROBASHLINK_DATABASE_MODE'?'central':n==='PROBASHLINK_ROUTED_REPLY_MODE'?'enabled':undefined,
   identity:async()=>({agency:'agency-six',subject:uid,version:1}),readIntent:noNetwork,send:noNetwork,rpc:async(name)=>{calls.push(name);return null;}}),/REPLY_DENIED/);
 assert.deepEqual(calls,['app_marketplace_verified_reply']);
});
