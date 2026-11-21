import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {setup} from './central-marketplace-fixture.mjs';

const sql = (name,dir='migrations') => readFile(new URL('../../supabase/'+dir+'/'+name+'.sql',import.meta.url),'utf8');
const name = '20261120110500_marketplace_wa_ingress_recovery';
test('signed ordinary WhatsApp Central failures are durably retried, with native consent, history and proof boundaries',async()=>{
  const db = new PGlite();
  const value = async(q,args=[])=>Object.values((await db.query(q,args)).rows[0])[0];
  const account = '1316430438228100';
  const at = new Date(Math.floor(Date.now()/1000)*1000-10000).toISOString();
  const send = (id,peer,text='hello',when=at,proof=null)=>value('select public.app_marketplace_wa_dispatch($1,$2,$3,$4,$5,$6)',
    [account,id,peer,when,JSON.stringify({type:'text',text}),proof]);
  const ledger = 'lead_routing.marketplace_signed_event';
  const due = async()=>{await db.exec('update '+ledger+" set next_at=clock_timestamp()-interval '1 second' where next_at is not null");
    return value('select lead_routing.process_due_wa_messages()');};
  const job = async(id)=> (await db.query('select * from '+ledger+" where event_key=sha256(convert_to(jsonb_build_array('whatsapp',$1::text,'message',$2::text)::text,'UTF8'))",[account,id])).rows[0];
  try {
    await setup(db);
    await db.exec(`create table ai_private.delivery_jobs(account_id text,channel text,peer text,conversation_id uuid);
      create table ai_private.channels(account_id text,channel text,enabled boolean,verified_at timestamptz,webhook_verified_at timestamptz);
      create table public.ai_settings(key text,value text);
      create table public.whatsapp_conversations(id uuid,phone_number text,last_customer_account_id text);
      create schema cron; create table cron.job(jobid bigserial,jobname text,schedule text,command text,username text default current_user,database text default current_database(),active boolean default true);
      create function cron.schedule(text,text,text) returns bigint language sql as $$insert into cron.job(jobname,schedule,command) values($1,$2,$3) returning jobid$$;
      create function cron.unschedule(bigint) returns boolean language sql as $$delete from cron.job where jobid=$1 returning true$$;`);
    for(const part of ['20261120010000_marketplace_communication','20261120032000_marketplace_contact_consent',
      '20261121002000_marketplace_whatsapp_continuity','20261120023835_official_whatsapp_takeover_and_preferences']) await db.exec(await sql(part));
    const install = await sql(name);
    await db.exec(install);await db.exec(install);
    assert.equal(await value('select count(*)::int from cron.job'),1);
    assert.equal(await value("select has_function_privilege('service_role','lead_routing.process_due_wa_messages()','execute')"),false);
    assert.equal(await value("select has_table_privilege('authenticated','lead_routing.marketplace_signed_event','select')"),false);
    await db.exec("insert into ai_private.channels values('1316430438228100','whatsapp',true,now(),now())");
    await db.exec(`create table test_transient_failure(id text primary key);
      create function public.fixture_transient() returns trigger language plpgsql as $$begin
        if exists(select from public.test_transient_failure where id=new.provider_event) then raise exception 'fixture lock' using errcode='55P03'; end if;
        return new; end $$;
      create trigger fixture_transient before insert on lead_routing.message for each row execute function public.fixture_transient();`);
    const fail=(id)=>db.query('insert into test_transient_failure values($1)',[id]);
    const recover=(id)=>db.query('delete from test_transient_failure where id=$1',[id]);
    assert.equal(await send('native','15550109001'),'central');
    assert.equal(await value('select count(*)::int from '+ledger),0);
    await fail('wait');
    assert.equal(await send('wait','15550109002'),'central');
    let item=await job('wait'); assert.equal(item.attempts,1);assert.equal(item.diagnostic,'DB_55P03');
    assert.equal(await value("select count(*)::int from lead_routing.message where provider_event='wait'"),0);
    assert.equal(await send('wait','15550109002'),'central');
    assert.equal(await value('select lead_routing.process_due_wa_messages()'),0);
    assert.equal((await job('wait')).attempts,1);
    await assert.rejects(db.exec(await sql(name,'rollbacks')),e=>e.message.includes('work is pending'));
    await db.exec('rollback');
    assert.equal(await value('select count(*)::int from cron.job'),1);
    await recover('wait');assert.equal(await due(),1);item=await job('wait');
    assert.equal(item.result,'central');assert.equal(item.args,null);
    assert.equal(await send('wait','15550109002'),'central');
    assert.equal(await value("select count(*)::int from lead_routing.message where provider_event='wait'"),1);
    await fail('park');await send('park','15550109003');
    for(const minutes of [5,15,60]) {
      assert.equal(await due(),1);
      assert.equal(await value("select round(extract(epoch from (next_at-clock_timestamp()))/60)::int from "+ledger+" where args->>'p_event'='park'"),minutes);
    }
    assert.equal(await due(),1);item=await job('park');assert.equal(item.attempts,5);assert.ok(item.failed_at);
    assert.equal(await due(),0);
    const replay=(id)=>value("select lead_routing.retry_wa_message(event_key,failed_at) from "+ledger+" where args->>'p_event'=$1",[id]);
    assert.equal(await replay('park'),true);assert.equal(await replay('park'),false);
    await recover('park');await due();assert.equal((await job('park')).total_attempts,6);
    await fail('conflict');await send('conflict','15550109004');await send('conflict','15550109004','different');
    assert.ok((await job('conflict')).conflict_at);assert.equal(await replay('conflict'),false);
    await fail('late');await send('late','15550109005');
    await send('newer','15550109005','STOP',new Date(new Date(at).getTime()+1000).toISOString());
    await recover('late');await due();assert.equal((await job('late')).diagnostic,'WA_CONTEXT_CHANGED');
    assert.equal(await replay('late'),false);
    await fail('pref');
    await assert.rejects(send('pref','15550109006','Please stop messaging me!'),e=>e.code==='55P03');
    assert.equal(await job('pref'),undefined);
    await send('proof','15550109007','[Contact proof withheld]',''+at,'a'.repeat(64));
    assert.equal(await job('proof'),undefined);
    await db.exec("insert into public.whatsapp_conversations values(gen_random_uuid(),'15550109008','1316430438228100')");
    assert.equal(await send('historical','15550109008'),'legacy');assert.equal(await job('historical'),undefined);
    await db.exec("insert into public.whatsapp_conversations values(gen_random_uuid(),'15550109009',null)");
    assert.equal(await send('ambiguous','15550109009'),'central');assert.equal(await job('ambiguous'),undefined);
    assert.equal(await value("select count(*)::int from lead_routing.marketplace_identity_hold where provider_event='ambiguous'"),1);
    await fail('restored');
    await db.exec(await sql(name,'rollbacks'));
    assert.equal(await value('select count(*)::int from cron.job'),0);
    assert.equal(await value("select md5(prosrc) from pg_proc where oid='public.app_marketplace_wa_dispatch(text,text,text,timestamptz,jsonb,text)'::regprocedure"),'498a7b85172b6c1564bfce336eb4d8f2');
    await assert.rejects(send('restored','15550109010'),e=>e.code==='55P03');
    assert.ok((await job('conflict')).conflict_at);
    await db.exec(install);assert.equal(await send('restored','15550109010'),'central');assert.equal((await job('restored')).attempts,1);
  } finally {await db.close();}
});
