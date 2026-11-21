import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {setup} from './central-marketplace-fixture.mjs';

const migration = name => readFile(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8');

test('Master Meta activity scopes counts, distinguishes missing recovery and protects operational data',async () => {
  const db = new PGlite();
  try {
    await setup(db);
    await db.exec(`create table public.ai_settings(key text,value text);
      create table ai_private.channels(account_id text,channel text,enabled boolean,verified_at timestamptz,webhook_verified_at timestamptz);
      create table ai_private.delivery_jobs(account_id text,channel text,peer text,conversation_id uuid);
      insert into public.ai_settings values ('wa_phone_id','1316430438228100'),('wa_token','fixture');`);
    for (const name of ['20261120010000_marketplace_communication','20261120032000_marketplace_contact_consent',
      '20261120040000_marketplace_linked_replies','20261120023618_whatsapp_cloud_receipt_evidence',
      '20261120024052_whatsapp_delivery_monitoring','20261120105114_meta_channel_activity'])
      await db.exec(await migration(name));
    const {rows: [ids]} = await db.query('select gen_random_uuid() master,gen_random_uuid() org');
    await db.exec("create or replace function app_private.master_identity(uuid,uuid) returns boolean language sql stable as $$select $1='"+ids.master+"'::uuid and $2='"+ids.org+"'::uuid$$");
    await db.query('insert into public.app_organizations(id,active) values ($1,true)',[ids.org]);
    await db.query('update lead_routing.master_read_control set organization_id=$1',[ids.org]);
    const read = async agency => (await db.query('select public.app_master_meta_channel_activity($1,$2) data',[ids.org,agency])).rows[0].data;
    const subject = user => db.query("select set_config('test.subject',$1,false)",[user]);
    const fixtures = [['agency-six','1','messenger'],['agency-seven','2','whatsapp']];
    for (const [agency,key,channel] of fixtures) {
      await db.query("select public.app_marketplace_web_inquiry($1,$2,'saudi','drive','driver',$3,'sample')",[key.repeat(64),randomUUID(),agency]);
      await db.query("update lead_routing.marketplace_inquiry i set channel=$1 from lead_routing.conversation c where c.id=i.conversation and c.agency=$2",[channel,agency]);
    }
    await db.exec(`insert into lead_routing.marketplace_page_peer(peer_key,page_id,psid)
      select peer_key,'1444015505466912','144401' from lead_routing.conversation where agency='agency-six';
      insert into lead_routing.peer_lane(account,peer_key,recipient,lane)
      select account,peer_key,'88001001001','central' from lead_routing.conversation where agency='agency-seven';`);
    const {rows:[{id}]} = await db.query("select id from lead_routing.conversation where agency='agency-six'");
    const request = randomUUID();
    await db.query("insert into lead_routing.marketplace_triage(id,conversation,provider_event,disposition,reply,state,provider_id) values($1,$2,'demo','clarification','sample','accepted','fixture-id')",[request,id]);
    await db.query("insert into lead_routing.marketplace_transport_attempt(id,channel,peer_hash,provider_id,delivery) values($1,'messenger',sha256('fixture'),'fixture-id','read')",[request]);
    await db.exec('set role anon');
    await assert.rejects(read(null), e => e.code === '42501');
    await db.exec('reset role; set role authenticated');
    await subject(randomUUID());
    await assert.rejects(read(null), e => e.code === '42501');
    await subject(ids.master);
    const all = await read(null);
    assert.equal(all.whatsappSenderConfigured,true);
    assert.equal(all.channels.messenger.incoming,1);
    assert.equal(all.channels.whatsapp.incoming,1);
    assert.equal(all.channels.messenger.outgoingAttempts,1);
    assert.equal(all.channels.messenger.aiWithProviderEvidence,1);
    assert.equal(all.channels.messenger.failed,0);
    assert.equal(all.recovery,null);
    assert.equal(all.agentReview,null);
    assert.equal((await read('agency-seven')).channels.messenger.outgoingAttempts,0);
    await assert.rejects(read('unknown-agency'), e=>e.code==='22023');
    await db.exec(`reset role; create table lead_routing.marketplace_signed_event(channel text,received_at timestamptz,next_at timestamptz,failed_at timestamptz,conflict_at timestamptz);
      insert into lead_routing.marketplace_signed_event values ('whatsapp',now(),null,now(),null),('whatsapp',now(),now(),null,null);
      alter table lead_routing.marketplace_triage add column processing_exhausted boolean default false;
      update lead_routing.marketplace_triage set state='review',processing_exhausted=true;
      set role authenticated;`);
    const monitored = await read(null);
    assert.equal(monitored.recovery.whatsapp.failed,1);
    assert.equal(monitored.recovery.whatsapp.pending,1);
    assert.equal(monitored.agentReview.messenger,1);
    assert.equal((await read('agency-six')).recovery,null);
    assert.deepEqual((await read('agency-seven')).agentReview,{});
  } finally { await db.close(); }
});
