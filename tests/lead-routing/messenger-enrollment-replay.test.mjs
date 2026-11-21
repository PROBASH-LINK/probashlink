import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';

const load = name=>readFile(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8');
const definition=(source,signature)=>{
  const start=source.indexOf('create function '+signature);
  assert.notEqual(start,-1);
  return source.slice(start,source.indexOf('$$;',start)+3);
};

test('setup-only and earlier enrollment deliveries cannot enter or replay into the signed ledger',async()=>{
  const db=new PGlite();
  const value=async(q,args=[])=>Object.values((await db.query(q,args)).rows[0])[0];
  try {
    const intake=await load('20261121007200_phase5_signed_event_recovery');
    const review=await load('20261121007300_phase5_channel_failure_review');
    await db.exec(`create role anon;create role authenticated;create role service_role;create schema lead_routing;set search_path=lead_routing,pg_catalog;
      create table marketplace_page(singleton boolean,page_id text,enabled boolean,verified_at timestamptz,webhook_verified_at timestamptz,enrolled_at timestamptz);
      insert into marketplace_page values(true,'1444015505466912',false,now(),now(),null);
      create table fixture_applied(channel text,event text primary key);
      create function marketplace_apply_signed_event(p_channel text,p_kind text,a jsonb) returns text language plpgsql as $$
      begin
        if a->>'p_event'='fixture-pending' then raise exception 'fixture transient'; end if;
        insert into fixture_applied values(p_channel,a->>'p_event'); return 'central';
      end $$;
      create function phase5_contact_command(text) returns boolean language sql as $$select null::boolean$$;
      create function require_marketplace_writes() returns void language plpgsql as $$begin end $$;
      create function require_marketplace_master(uuid) returns void language plpgsql as $$begin end $$;`);
    await db.exec(intake.slice(intake.indexOf('create table if not exists lead_routing.marketplace_signed_event'),intake.indexOf('-- Only a signed')));
    for(const sig of ['lead_routing.marketplace_page_event_current(','lead_routing.marketplace_process_signed_event(','public.app_marketplace_accept_signed_event(']) await db.exec(definition(intake,sig));
    await db.exec(definition(review,'public.app_master_marketplace_retry_event('));
    const old=new Date(Date.now()-30000).toISOString();
    const send=(id,time,channel='messenger')=>value('select public.app_marketplace_accept_signed_event($1,$2,$3)',
      [channel,'message',{p_page:'1444015505466912',p_account:'1316430438228100',p_peer:'5555500001',p_recipient:'5555500001',p_at:time,p_event:id,p_content:{type:'text',text:'hello'}}]);
    assert.equal(await send('fixture-setup',old),'review');
    assert.equal(await value('select count(*)::int from marketplace_signed_event'),0);
    await db.exec("update marketplace_page set enabled=true,enrolled_at=clock_timestamp()-interval '5 seconds'");
    assert.equal(await send('fixture-setup',old),'review');
    const current=new Date().toISOString();
    assert.equal(await send('fixture-allowed',current),'central');
    assert.equal(await send('fixture-allowed',current),'central');
    assert.equal(await send('fixture-pending',current),'pending');
    await db.exec("update marketplace_page set enrolled_at=clock_timestamp()+interval '1 second'");
    assert.equal(await value("select marketplace_process_signed_event(event_key) from marketplace_signed_event where args->>'p_event'='fixture-pending'"),'review');
    assert.equal(await value("select diagnostic from marketplace_signed_event where args->>'p_event'='fixture-pending'"),'PAGE_ENROLLMENT_CHANGED');
    assert.equal(await value("select public.app_master_marketplace_retry_event(gen_random_uuid(),'event:'||encode(event_key,'hex')) from marketplace_signed_event where failed_at is not null"),false);
    assert.equal(await send('fixture-wa',old,'whatsapp'),'central');
    assert.deepEqual((await db.query('select event from fixture_applied order by event')).rows,[{event:'fixture-allowed'},{event:'fixture-wa'}]);
  } finally {await db.close();}
});
