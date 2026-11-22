import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';

export async function runReadiness({db,agency,owner,users,asStaff,seed,tick,read,webhook,workerToken,templateDraft,provider}){
  const {thread}= (await read()).find(row=>row.channel==='whatsapp');
  const scalar=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
  const revision=async(actor)=>asStaff(async tx=>(await tx.query(
    'select inquiry,revision from public.official_meta_revision order by inquiry')).rows,actor);
  const ownerActor=users[agency+owner.staff];
  const sameAgencyActor=users[agency+(owner.staff==='one'?'two':'one')];
  const foreignActor=users['agency-sevenone'];
  const attachment=(actor,id)=>asStaff(async tx=>(await tx.query(
    'select public.official_meta_staff_attachment($1,$2) v',[agency,id])).rows[0].v,actor);
  const image=(await read()).find(row=>row.attachment_type==='image');
  assert.equal((await attachment(ownerActor,image.id)).channel,'whatsapp');
  assert.equal(await attachment(sameAgencyActor,image.id),null);
  assert.equal(await attachment(foreignActor,image.id),null);
  const before=await revision(ownerActor);
  let notices=0;
  const stop=await db.listen('mock_inbox_revision',()=>{notices++;});
  await seed('readiness');
  assert.equal(notices,2);
  assert.notDeepEqual(await revision(ownerActor),before);
  assert.deepEqual(await revision(sameAgencyActor),[]);
  assert.deepEqual(await revision(foreignActor),[]);
  assert.equal((await read()).length,4);
  await db.query("select public.app_marketplace_web_inquiry($1,$2,'saudi','drive','driver','agency-seven','Second isolated Staff fixture')",
    ['2'.repeat(64),randomUUID()]);
  const second=(await db.query("select id,staff from lead_routing.conversation where agency='agency-seven' and kind='inquiry'")).rows[0];
  const secondActor=users['agency-seven'+second.staff];
  const secondPeer='15550000003', page='1444015505466912';
  await db.query("insert into lead_routing.official_meta_thread(channel,account,peer,inquiry) values ('messenger',$1,$2,$3)",
    [page,secondPeer,second.id]);
  await webhook({object:'page',entry:[{id:page,messaging:[{sender:{id:secondPeer},recipient:{id:page},timestamp:Date.now(),
    message:{mid:'mid.readiness.second',text:'Second Staff mock inquiry'}}]}]});
  assert.equal(notices,3);
  assert.deepEqual((await revision(secondActor)).map(r=>String(r.inquiry)),[String(second.id)]);
  assert.deepEqual((await revision(ownerActor)).map(r=>String(r.inquiry)),[String(owner.id)]);
  const secondRows=await asStaff(async tx=>(await tx.query("select * from public.official_meta_staff_messages('agency-seven')")).rows,secondActor);
  assert.equal(secondRows[0].body,'Second Staff mock inquiry');
  assert.equal(secondRows.length,1);
  await stop();

  // The real install and pause SQL run against isolated extension facsimiles.
  // http_post records a request; the test invokes the worker without networking.
  await db.exec(`
    create schema cron; create schema net; create schema vault;
    create table cron.job(jobid bigint generated always as identity,jobname text unique,schedule text,command text);
    create function cron.schedule(text,text,text) returns bigint language sql as $$
      insert into cron.job(jobname,schedule,command) values($1,$2,$3)
      on conflict(jobname) do update set schedule=excluded.schedule,command=excluded.command returning jobid
    $$;
    create function cron.unschedule(bigint) returns boolean language sql as $$
      with deleted as (delete from cron.job where jobid=$1 returning 1) select exists(select from deleted)
    $$;
    create table vault.decrypted_secrets(name text primary key,decrypted_secret text);
    create table net.mock_http(id bigint generated always as identity,url text,headers jsonb,body jsonb,timeout_ms int);
    create function net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds integer)
    returns bigint language sql as $$
      insert into net.mock_http(url,headers,body,timeout_ms) values($1,$2,$3,$4) returning id
    $$;
  `);
  await db.query("insert into vault.decrypted_secrets values ('official_meta_dispatch_origin','https://fixture.supabase.co'),('official_meta_dispatch_token',$1)",[workerToken]);
  const schedule=await readFile(new URL('../../supabase/reviewed-auth/official-meta-inbox/dispatch-schedule.sql',import.meta.url),'utf8');
  const pause=await readFile(new URL('../../supabase/reviewed-auth/official-meta-inbox/dispatch-unschedule.sql',import.meta.url),'utf8');
  await db.exec(schedule);
  assert.equal(await scalar("select schedule from cron.job"),'* * * * *');
  const trigger=async()=>{
    const cmd=(await db.query('select command from cron.job')).rows[0]?.command;
    if(!cmd)return false;
    const requests=await db.query(cmd);
    if(!requests.rows.length)return false;
    const {url,headers}= (await db.query('select url,headers from net.mock_http order by id desc limit 1')).rows[0];
    assert.equal(url,'https://fixture.supabase.co/functions/v1/official-meta-inbox/dispatch');
    assert.equal(headers.Authorization,'Bearer '+workerToken);
    await tick();
    return true;
  };
  assert.equal(await trigger(),false);
  assert.equal(templateDraft.category,'UTILITY');
  assert.equal(templateDraft.components.length,1);
  assert.equal(templateDraft.components[0].type,'BODY');
  assert.doesNotMatch(templateDraft.components[0].text,/\{\{/);
  const item=await scalar(`insert into lead_routing.official_meta_catalog(agency,channel,label,kind,provider_key,locale,enabled)
    values ($1,'whatsapp','Mock utility update','template',$2,$3,true) returning id`,[agency,templateDraft.name,templateDraft.language]);
  const catalog=async(actor)=>asStaff(async tx=>(await tx.query('select id from public.official_meta_staff_catalog($1,$2)',[agency,thread])).rows,actor);
  assert.deepEqual(await catalog(ownerActor),[{id:item}]);
  assert.deepEqual(await catalog(sameAgencyActor),[]);
  assert.deepEqual(await catalog(foreignActor),[]);
  const queue=(key,actor)=>asStaff(tx=>tx.query('select public.official_meta_queue_catalog($1,$2,$3,$4)',[agency,thread,key,item]),actor);
  const key=randomUUID();
  await assert.rejects(queue(key,sameAgencyActor),/CATALOG_ITEM_UNAVAILABLE/);
  await queue(key);
  await queue(key);
  assert.equal((await read()).find(row=>row.id===key).delivery_status,'queued');
  provider.setResponses([429]);
  assert.equal(await trigger(),true);
  assert.equal(provider.attempts(),1);
  assert.equal(await trigger(),false);
  await db.query("update lead_routing.official_meta_reply set next_attempt=now()-interval '1 second' where request_id=$1",[key]);
  assert.equal(await trigger(),true);
  assert.equal(provider.attempts(),2);
  assert.equal((await read()).find(row=>row.id===key).delivery_status,'delivered');
  assert.equal(await trigger(),false);
  const audit=async(key)=>(await db.query('select status from lead_routing.official_meta_reply_audit where request_id=$1 order by id',[key])).rows.map(row=>row.status);
  assert.deepEqual(await audit(key),['queued','sending','queued','queued','sending','accepted']);

  const rejected=randomUUID();
  await queue(rejected);
  provider.setStatus('REJECTED');
  await trigger();
  assert.equal((await read()).find(row=>row.id===rejected).delivery_status,'failed');
  assert.equal(provider.attempts(),2);
  provider.setStatus('APPROVED');
  const ambiguous=randomUUID();
  await queue(ambiguous);
  provider.setResponses([502]);
  await trigger();
  assert.equal((await read()).find(row=>row.id===ambiguous).delivery_status,'uncertain');
  assert.equal(provider.attempts(),3);
  assert.equal(await trigger(),false);
  assert.equal(provider.attempts(),3);
  await webhook({object:'whatsapp_business_account',entry:[{id:'1124770890155238',changes:[{
    field:'messages',value:{messaging_product:'whatsapp',metadata:{phone_number_id:'1495328603655136'},
      statuses:[{id:'wamid.mock.recovered',recipient_id:'15550000001',status:'delivered',
        timestamp:String(Math.floor(Date.now()/1000)),biz_opaque_callback_data:ambiguous}]},
  }]}]});
  assert.equal(await trigger(),true);
  assert.equal((await read()).find(row=>row.id===ambiguous).delivery_status,'delivered');
  assert.equal(provider.attempts(),3);
  await db.exec(pause);
  assert.equal(await scalar('select count(*)::int from cron.job'),0);
  await queue(randomUUID());
  assert.equal(await trigger(),false);
  assert.equal(provider.attempts(),3);
  const eventCount=await scalar('select count(*)::int from lead_routing.official_meta_event');
  for(const filename of ['20261121205756_official_meta_triage.sql','20261121204909_official_meta_inbox.sql']){
    await db.exec(await readFile(new URL('../../supabase/rollbacks/'+filename,import.meta.url),'utf8'));
  }
  assert.equal(await scalar('select count(*)::int from lead_routing.official_meta_event'),eventCount);
  assert.equal(await scalar("select has_function_privilege('service_role','public.official_meta_claim_reply()','execute')"),false);
  console.log('PASS: committed database notifications, assigned and non-assigned staff scopes, attachment authorization, scheduler SQL install/trigger/pause, template approval, 429 retry, duplicate and ambiguous-send protection, audit');
}
