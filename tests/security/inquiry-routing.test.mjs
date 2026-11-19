// Disposable PostgreSQL (WASM). Only synthetic provider events enter the existing signed ingress contract.
import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { parseMeta, validSignature } from '../../supabase/functions/ai-channel/protocol.ts';
import { routeBoundWhatsApp, validateBoundEnvelope } from '../../supabase/functions/ai-channel/inbound-dispatch.ts';

const db = new PGlite();
const channel = '1316430438228100';
const at = Math.floor(Date.now()/1000);
const binding = {channel:'whatsapp', account_id:channel, enabled:true, verified_at:'fixture', webhook_verified_at:'fixture'};
const key = randomBytes(32).toString('hex');
const peer = n => '1555010' + String(n).padStart(4,'0');
const q = async (sql,args=[]) => (await db.query(sql,args)).rows;
const scalar = async (sql,args=[]) => Object.values((await q(sql,args))[0])[0];
const lead = async event => (await q('select c.* from lead_routing.event e join lead_routing.conversation c on c.id=e.conversation where provider_event=$1',[event]))[0];
const cursor = () => scalar('select last_agency from lead_routing.cursor where account=$1',[channel]);
const count = (table) => scalar('select count(*)::int from lead_routing.'+table);
const source='1010101';
async function inbound(event, from, text, {reply, ad=source, click, type='text', forwarded=false}={}) {
  const msg = {id:event, from, timestamp:String(at), type, [type]:type==='text'?{body:text}:{id:'1234567',filename:'fixture.pdf'},
    ...(reply||forwarded?{context:{id:reply,forwarded}}:{}), ...(ad?{referral:{source_type:'ad',source_id:ad,ctwa_clid:click}}:{})};
  const envelope = {object:'whatsapp_business_account',entry:[{id:'1388377416316756',changes:[{field:'messages',
    value:{messaging_product:'whatsapp',metadata:{phone_number_id:channel},messages:[msg]}}]}]};
  const raw=new TextEncoder().encode(JSON.stringify(envelope));
  assert.equal(await validSignature(raw,'sha256='+createHmac('sha256',key).update(raw).digest('hex'),key),true);
  const parsed=JSON.parse(new TextDecoder().decode(raw));
  assert.equal(validateBoundEnvelope(parsed,'broker-v1'),true);
  const [incoming]=parseMeta(parsed,[binding]);
  assert.equal(await routeBoundWhatsApp(incoming,'broker-v1',[binding],args =>
    scalar('select public.app_route_bound_whatsapp($1,$2,$3,$4,$5::jsonb)',[args.p_account,args.p_event,args.p_recipient,args.p_at,JSON.stringify(args.p_content)])),true);
  return lead(event);
}
async function addChoice(body, topic, preference=null, ad=source) {
  await q('insert into lead_routing.intake_choice(campaign,topic,ad_id,customer_text,preferred_agency,enabled) values($1,$2,$3,$4,$5,true)',
    ['jobs',topic,ad,body,preference]);
}

before(async () => {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth; create schema app_private;
    create function auth.uid() returns uuid language sql as $$select null::uuid$$;
    create function app_private.session_is_active() returns boolean language sql as $$select false$$;`);
  for (const file of ['202611180002_lead_routing_authority','202611180003_lead_delivery','202611180004_wa_ingress',
    '202611180005_lead_projection_worker','202611180006_controlled_reply','20261119090100_inquiry_routing']) {
    await db.exec(await readFile(new URL('../../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
  }
  for(const [i,agency] of ['a','b','c','outside'].entries()){
    await q("insert into lead_routing.agency values($1,$2,true,true,now()+interval '1 day',null)",[agency,i]);
    for(const position of [1,2]) await q(`insert into lead_routing.staff(agency,id,position,auth_user_id,membership_verified_until,effective_ads,
      available,duty_until,staff_role,active,lead_permission,suspended,on_leave)
      values($1,$2,$3,$4,now()+interval '1 day',true,true,now()+interval '1 day','Staff',true,true,false,false)`,
      [agency,agency+position,position,randomUUID()]);
    if(agency!=='outside') await q("insert into lead_routing.campaign_agency values('jobs',$1,true)",[agency]);
  }
  await addChoice('Fixture job A','job-a');
  await addChoice('Fixture job B','job-b','b');
  await addChoice('Fixture job C','job-c','c');
  await db.exec("update lead_routing.ingress_control set new_peer_lane='central'");
});
after(() => db.close());

test('round robin, repeat, explicit preference, same peer with separate inquiry and quote',async()=>{
  const cycle=[];
  for(const n of [1,2,3,4])cycle.push((await inbound('wamid.cycle'+n,peer(n),'Fixture job A')).staff);
  assert.deepEqual(cycle,['a1','b1','c1','a2']);
  const old=await lead('wamid.cycle1'), before=await cursor(), audit=await count('audit'), outbox=await count('outbox');
  assert.equal((await inbound('wamid.cycle1',peer(1),'Fixture job A')).id,old.id);
  assert.equal((await inbound('wamid.repeat',peer(1),'Fixture job A')).id,old.id);
  assert.equal(await count('outbox'),outbox); assert.equal(await count('audit'),audit);
  const chosen=await inbound('wamid.prefer',peer(1),'Fixture job B');
  assert.notEqual(chosen.id,old.id); assert.equal(chosen.staff,'b2'); assert.equal(await cursor(),before);
  const follow=await inbound('wamid.continue',peer(1),'Follow-up',{ad:null,reply:'wamid.cycle1'});
  assert.equal(follow.id,old.id); assert.equal(follow.staff,'a1'); assert.deepEqual(await lead('wamid.cycle1'),old);
  assert.equal((await inbound('wamid.unknown',peer(1),'unscoped file',{ad:null,type:'document'})).kind,'clarification');
  assert.equal((await inbound('wamid.boundfile',peer(1),'file',{ad:null,type:'document',reply:'wamid.prefer'})).id,chosen.id);
  assert.equal((await inbound('wamid.foreignparent',peer(2),'file',{ad:null,type:'document',reply:'wamid.prefer'})).staff,null);
  assert.equal((await inbound('wamid.forwarded',peer(1),'file',{ad:null,type:'document',reply:'wamid.prefer',forwarded:true})).staff,null);
  assert.equal((await inbound('wamid.conflict',peer(1),'Fixture job B',{reply:'wamid.cycle1'})).staff,null);
  assert.equal((await inbound('wamid.by-reference',peer(1),'Inquiry #'+old.id+' Follow-up',{ad:null})).id,old.id);
  assert.equal((await inbound('wamid.foreign-reference',peer(2),'Inquiry #'+old.id+' Follow-up',{ad:null})).staff,null);
  assert.equal((await inbound('wamid.new-click',peer(1),'Fixture job A',{click:'another-click'})).id,old.id);
  await addChoice('Fixture same job alternative','job-a','b');
  assert.equal((await inbound('wamid.maybe-transfer',peer(1),'Fixture same job alternative')).kind,'clarification');
  assert.equal(await cursor(),before);
  await assert.rejects(inbound('wamid.cycle1',peer(9),'Fixture job A'),/Conflicting/);
});
test('receiving, choice consent, campaign, leave, shift, duty, ADS and capacity',async()=>{
  await db.exec("update lead_routing.agency set receiving=false where id='b'");
  const before=await cursor(), blocked=await inbound('wamid.pending',peer(12),'Fixture job B');
  assert.equal(blocked.staff,null); assert.equal(blocked.preferred_agency,'b');
  assert.match(blocked.pending_reason,/consent_required/); assert.equal(await cursor(),before);
  assert.equal((await inbound('wamid.specific',peer(12),'Fixture job C')).agency,'c');
  assert.equal((await inbound('wamid.nocampaign',peer(12),'Fixture job A',{ad:'99999'})).kind,'clarification');
  await db.exec("update lead_routing.staff set effective_ads=false where id='c2'; update lead_routing.staff set on_leave=true where id='c1'");
  assert.equal((await inbound('wamid.skim',peer(13),'Fixture job A')).agency,'a');
  await db.exec("update lead_routing.staff set duty_until=now()-interval '1 hour' where id='a1'; update lead_routing.staff set max_open_inquiries=0 where id='a2'");
  assert.equal((await inbound('wamid.alloff',peer(14),'Fixture job A')).pending_reason,'no_eligible_campaign_staff');
  await db.exec("update lead_routing.staff set max_open_inquiries=null,working_window=tstzrange(now()+interval '1 day',now()+interval '2 days') where id='a2'");
  assert.equal((await inbound('wamid.shift',peer(15),'Fixture job A')).staff,null);
  const owner=await lead('wamid.cycle1');assert.equal(owner.staff,'a1');
});
test('transaction failure rolls back the event, cursor, ownership, audit and outbox',async()=>{
  await db.exec("update lead_routing.agency set receiving=true where id='b'");
  const before=[await count('conversation'),await count('event'),await count('audit'),await count('outbox'),await cursor()];
  await db.exec(`create function public.fail_fixture() returns trigger language plpgsql as $$ begin raise exception 'injected storage failure'; end $$;
    create trigger fixture_failure before insert on lead_routing.message for each row execute function public.fail_fixture();`);
  await assert.rejects(inbound('wamid.fault',peer(16),'Fixture job A'),/injected storage failure/);
  assert.deepEqual([await count('conversation'),await count('event'),await count('audit'),await count('outbox'),await cursor()],before);
  await db.exec('drop trigger fixture_failure on lead_routing.message');
  assert.ok((await inbound('wamid.fault',peer(16),'Fixture job A')).staff);
});
test('delivery outage keeps ownership, clarification cannot be leased and retries use the same event ID',async()=>{
  const [job]=await q('select * from lead_routing.claim_message()');
  const before=await lead(job.event_id);
  assert.equal(await scalar("select lead_routing.finish_message($1,$2,$3,'destination_unavailable')",[channel,job.event_id,job.lease_token]),true);
  assert.deepEqual(await lead(job.event_id),before);
  await q("update lead_routing.message set next_attempt=now()-interval '1 day' where provider_event=$1",[job.event_id]);
  const [retry]=await q('select * from lead_routing.claim_message()');
  assert.equal(retry.event_id,job.event_id);assert.equal(retry.owner_version,job.owner_version);
  assert.equal(await scalar('select lead_routing.finish_message($1,$2,$3,null)',[channel,retry.event_id,retry.lease_token]),true);
  assert.equal(await scalar("select count(*)::int from lead_routing.conversation where kind='clarification' and (staff is not null or agency is not null)"),0);
});
