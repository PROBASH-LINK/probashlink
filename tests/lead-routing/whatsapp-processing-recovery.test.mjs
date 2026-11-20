import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {setup} from './central-marketplace-fixture.mjs';

const migration = name => readFile(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8');
test('official WhatsApp pre-dispatch recovery is bounded and replay requires fresh unsent work', async()=>{
  const db = new PGlite();
  const scalar = async (q,args=[]) => Object.values((await db.query(q,args)).rows[0])[0];
  const recovery = await migration('20261120105117_marketplace_wa_processing_recovery');
  try {
    await setup(db);
    await db.exec(`create table ai_private.delivery_jobs(account_id text,channel text,peer text);
      create table ai_private.channels(account_id text,channel text,enabled boolean,verified_at timestamptz,webhook_verified_at timestamptz);
      create table public.ai_settings(key text,value text);`);
    await db.exec(await migration('20261120010000_marketplace_communication'));
    await db.exec(await migration('20261120023835_official_whatsapp_takeover_and_preferences'));
    await db.exec(recovery);
    await db.exec(`insert into ai_private.channels values('1316430438228100','whatsapp',true,now(),now());
      update lead_routing.marketplace_agent_control set enabled=true,meta_replies_enabled=true;
      insert into public.ai_settings values('assistant_enabled','true'),('send_enabled','true');`);
    assert.equal(await scalar(`select public.app_marketplace_whatsapp('1316430438228100','recovery-fixture','15550101001',now(),'{"type":"text","text":"hello"}')`),'central');
    const pick=()=>scalar('select public.app_marketplace_agent_claim()');
    const job=await scalar("select id from lead_routing.marketplace_triage where provider_event='recovery-fixture'");
    const inspect=async()=> (await db.query('select *,round(extract(epoch from (lease_until-clock_timestamp()))/60) as minutes from lead_routing.marketplace_triage where id=$1',[job])).rows[0];
    for(const [attempt,minutes] of [2,5,15,60,60].entries()) {
      assert.equal((await pick()).id,job);
      const item=await inspect();
      assert.equal(item.state,'working');assert.equal(item.processing_attempts,attempt+1);assert.equal(Number(item.minutes),minutes);
      assert.equal(await pick(),null);
      await db.query("update lead_routing.marketplace_triage set lease_until=now()-interval '1 second' where id=$1",[job]);
    }
    await pick();
    let item=await inspect();assert.equal(item.state,'review');assert.equal(item.processing_exhausted,true);
    assert.equal(await pick(),null);
    await db.exec(recovery);
    item=await inspect();assert.equal(item.processing_attempts,5);
    const replay=()=>scalar('select lead_routing.retry_wa_ai_processing(id,review_at) from lead_routing.marketplace_triage where id=$1',[job]);
    assert.equal(await scalar("select has_function_privilege('authenticated','lead_routing.retry_wa_ai_processing(uuid,timestamptz)','execute')"),false);
    await db.query("insert into lead_routing.marketplace_transport_attempt(id,channel,peer_hash) values($1,'whatsapp',sha256(convert_to('15550101001','UTF8')))",[job]);
    assert.equal(await replay(),false);
    await db.query('delete from lead_routing.marketplace_transport_attempt where id=$1',[job]);
    await db.query("update lead_routing.marketplace_inquiry set channel='messenger' where conversation=$1",[item.conversation]);
    assert.equal(await replay(),false);
    await db.query("update lead_routing.marketplace_inquiry set channel='whatsapp' where conversation=$1",[item.conversation]);
    assert.equal(await replay(),true);assert.equal(await replay(),false);
    assert.equal((await inspect()).processing_attempts,0);
    assert.equal((await pick()).id,job);
  } finally {await db.close();}
});
