import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {earlyNativeDatabase,fixtureHostedPins} from './early-native-database.mjs';
import {recordedStaffInboxSql} from '../../scripts/lead-routing/build-recorded-staff-inbox.mjs';
import {drainMarketplaceAgent} from '../../supabase/functions/marketplace-channel/marketplace-agent.ts';
import {createMarketplaceChannel} from '../../supabase/functions/marketplace-channel/handler.ts';

test('earlier five-agency recorded inbox, STOP and queue preservation on PostgreSQL 17',async t=>{
  const {db,subjects,close}=await earlyNativeDatabase();t.after(close);
  const value=async(q,args)=>Object.values((await db.query(q,args)).rows[0])[0];
  const actor=async(role='postgres',subject='')=>{
    assert.ok(['postgres','authenticated','service_role','anon'].includes(role));
    await db.exec('reset role');await db.query("select set_config('test.subject',$1,false)",[subject]);await db.exec('set role '+role);
  };
  const account='1316430438228100';
  const times=new Map();
  const inbound=(peer,id,body)=>{
    if(!times.has(id))times.set(id,new Date(Date.now()-1500).toISOString());
    return value("select public.app_marketplace_wa_dispatch($1,$2,$3,$4,$5,null)",[account,id,peer,times.get(id),{type:'text',text:body}]);
  };
  await db.exec(`insert into ai_private.channels values('1316430438228100','whatsapp',true,now(),now());
    update lead_routing.marketplace_agent_control set enabled=true,meta_replies_enabled=true;
    create function public.fixture_lock_error() returns trigger language plpgsql as $$begin if new.provider_event like 'blockedfixture%' then
      raise exception 'fixture lock' using errcode='55P03'; end if;return new;end$$;
    create trigger fixture_lock_error before insert on lead_routing.message for each row execute function public.fixture_lock_error();`);
  const cron=()=>value("select jsonb_agg(to_jsonb(j) order by jobid) from cron.job j");
  const previousQueue=()=>value("select to_jsonb(e) from lead_routing.marketplace_signed_event e where args::text like '%blockedfixturebefore%'");
  assert.equal(await inbound('15550100000','blockedfixturebefore','fixture previous'),'central');
  const before=await previousQueue(),schedule=await cron();assert.ok(before);assert.equal(schedule.length,1);
  const snapshot=()=>value("select jsonb_object_agg(p.oid::regprocedure::text,md5(pg_get_functiondef(p.oid))) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','lead_routing') and (p.proname like '%wa_message%' or p.proname in ('app_marketplace_wa_dispatch','marketplace_agent_retry_budget'))");
  const writers=await snapshot(),raw=await recordedStaffInboxSql('repair'),down=await recordedStaffInboxSql('rollback');
  await assert.rejects(db.exec(raw),e=>e.code==='55000'&&e.message.includes('hosted authority'));await db.exec('rollback');
  const repair=await fixtureHostedPins(db,raw);
  await db.exec(await fixtureHostedPins(db,await recordedStaffInboxSql('check')));await db.exec(repair);await db.exec(repair);
  await t.test('preflight rejects changed history or a disabled STOP producer without installing a partial repair',async()=>{
    for(const drift of ["alter table lead_routing.message disable trigger official_whatsapp_preference",
      "create or replace view lead_routing.communication_history with (security_invoker=true) as select null::bigint conversation,null::text provider_event,null::timestamptz occurred_at,null::text body,null::text kind,null::text agency"]){
      await db.exec('begin');await db.exec(drift);
      // Running inside a rollback-only outer transaction exercises the operator's input checks.
      await assert.rejects(db.exec(repair.replace(/^begin;/,'')),e=>e.code==='55000');await db.exec('rollback');
    }
  });
  const cases={};let serial=0;
  const signed=async(agency,staff,admin)=>{
    await actor();const peer='15550107'+String(++serial).padStart(3,'0'),event='fixturein'+serial;
    assert.equal(await inbound(peer,event,'fixture '+agency),'central');
    const lead=(await db.query(`select c.id::text,c.version::text from lead_routing.event e join lead_routing.conversation c on c.id=e.conversation
      where e.provider_event=$1`,[event])).rows[0];assert.ok(lead);
    await db.query("update lead_routing.conversation set agency=$1,staff=$2,kind='inquiry',inquiry_key='fixture-'||id,campaign='fixture',topic='fixture',pending_reason=null where id=$3",[agency,staff,lead.id]);
    await db.query("insert into lead_routing.marketplace_inquiry(conversation,channel) values($1,'whatsapp') on conflict do nothing",[lead.id]);
    return {...lead,version:await value('select version::text from lead_routing.conversation where id=$1',[lead.id]),agency,peer,staff,admin,event};
  };
  for(const [agency,subject] of Object.entries(subjects)){
    const admin=randomUUID(),other=randomUUID();
    await db.query("update lead_routing.agency set approved=true,connection_verified_until=now()+interval '1 day' where id=$1",[agency]);
    await db.query("insert into auth.users values($1,now(),false,null,null)",[admin]);
    await db.query("insert into auth.users values($1,now(),false,null,null)",[other]);
    if(agency==='alislah'){
      await db.exec("insert into public.staff_list(id,role,on_ad) values(109,'Staff',true)");
      await db.query("insert into public.app_memberships select organization_id,legacy_table,'109',$1,true,now(),portal,permissions from public.app_memberships where user_id=$2",[other,subject]);
    }else{
      await db.exec("insert into "+agency+".staff_list(id,role,on_ad) values(109,'Staff',true)");
      await db.query("insert into "+agency+"_private.memberships values($1,109,'staff',true,now(),$1)",[other]);
    }
    for(const [id,person,position] of [['107',subject,1],['108',admin,2],['109',other,3]]){
      await db.query(`insert into lead_routing.staff(agency,id,position,auth_user_id,staff_role,active,lead_permission,suspended,membership_verified_until)
        values($1,$2,$3,$4,'Staff',true,true,false,now()+interval '1 day')`,[agency,id,position,person]);
    }
    if(agency==='alislah'){
      await db.exec("insert into public.staff_list(id,role,on_ad) values(108,'Admin',true)");
      await db.query("insert into public.app_memberships select organization_id,'staff_list','108',$1,true,now(),'management',array['portal.management'] from lead_routing.master_read_control",[admin]);
    }else{
      await db.exec("insert into "+agency+".staff_list(id,role,on_ad) values(108,'Admin',true)");
      await db.query("insert into "+agency+"_private.memberships values($1,108,'admin',true,now(),$1)",[admin]);
    }
    cases[agency]={...(await signed(agency,'107',admin)),other};
  }
  const read=(agency,scope,id=null)=>value('select public.app_marketplace_recorded_inbox($1,$2,$3,null,null,null)',[agency,scope,id]);
  const draft=(c,key)=>value("select public.app_marketplace_staff_reply($1,$2,$3,'Fixture draft')",[c.agency,c.id,key]);
  const denied=e=>e.code==='42501';
  for(const [agency,c] of Object.entries(cases)){
    await t.test(agency+' admin sees agency, current individual sees assignment, foreign and unassigned denied',async()=>{
      await actor();const neighbor=agency==='srp'?cases.mahmuda:cases.srp;
      const token='PL-CONNECT '+('a'.repeat(64));
      await db.query("update lead_routing.message set content=jsonb_set(content,'{text}',to_jsonb($1::text)) where provider_event=$2",[token,c.event]);
      await db.query(`insert into lead_routing.marketplace_staff_reply(request_id,conversation,agency,staff,subject,version,body)
        values($1,$2,$3,'107',$4,$5,'Prior agency draft')`,[randomUUID(),c.id,neighbor.agency,subjects[neighbor.agency],c.version]);
      await actor('authenticated',subjects[agency]);
      const personal=await read(agency,'staff',c.id);
      assert.equal(personal.lead.staff,'107');assert.equal(personal.lead.version,c.version);assert.ok(personal.messages.some(m=>m.provider_event===c.event));
      assert.ok(!JSON.stringify(personal.messages).includes('Prior agency draft'));assert.ok(!JSON.stringify(personal.messages).includes(token));
      assert.ok((await read(agency,'staff')).assignments.some(x=>x.id===c.id));
      await assert.rejects(read(neighbor.agency,'staff',neighbor.id),denied);await assert.rejects(read(agency,'agency',c.id),denied);
      await actor('authenticated',c.admin);assert.equal((await read(agency,'agency',c.id)).lead.id,c.id);
      await assert.rejects(read(agency,'staff',c.id),denied);await assert.rejects(read(neighbor.agency,'agency',neighbor.id),denied);
      await assert.rejects(read(agency,'agency',neighbor.id),denied);
      await actor('authenticated',c.other);assert.deepEqual((await read(agency,'staff')).assignments,[]);
      await assert.rejects(read(agency,'staff',c.id),denied);
      await actor();await db.query("update lead_routing.staff set suspended=true where agency=$1 and id='107'",[agency]);
      await actor('authenticated',subjects[agency]);await assert.rejects(read(agency,'staff',c.id),denied);
      await actor('authenticated',c.admin);assert.equal((await read(agency,'agency',c.id)).lead.staff,'107');
      await actor();await db.query("update lead_routing.staff set suspended=false where agency=$1 and id='107'",[agency]);
    });
  }
  await t.test('direct owner scope is unavailable to anonymous, service-only and unrelated signed-in actors',async()=>{
    const c=cases.srp;
    for(const role of ['anon','service_role','authenticated']){
      await actor(role,randomUUID());await assert.rejects(read(c.agency,'staff',c.id),denied);await assert.rejects(read(c.agency,'agency',c.id),denied);
    }
  });
  const rpc=(name,args)=>value('select public.'+name+'('+Object.keys(args).map((key,i)=>key+'=>$'+(i+1)).join(',')+')',Object.values(args));
  const allowedRpcs=new Set(['app_marketplace_channel_settings','app_marketplace_reply_identity','app_marketplace_verified_reply','app_routing_begin_reply',
    'app_marketplace_staff_can_dispatch','app_phase4_finish_staff_reply','app_routing_finish_reply','app_marketplace_unsent_problem']);
  let sent=0;let last=0;let justBeforeGraph=null;const authChecks=[];
  const config={SUPABASE_URL:'https://qxuxaymcsrjpzjserwzd.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'fixture-service',SUPABASE_ANON_KEY:'fixture-anon',WHATSAPP_ACCESS_TOKEN:'fixture-wa'};
  const handler=createMarketplaceChannel(k=>config[k],()=>{},async(url,init)=>{
    const u=new URL(url),name=u.pathname.split('/').at(-1),args=JSON.parse(init.body||'{}');
    if(u.hostname==='graph.facebook.com'){
      assert.match(u.pathname,/\/1316430438228100\/messages$/);sent++;last=args.to;
      return Response.json({messaging_product:'whatsapp',contacts:[{wa_id:args.to}],messages:[{id:'wamid.fixture.'+sent,message_status:'accepted'}]});
    }
    assert.equal(u.origin,config.SUPABASE_URL);
    if(name==='ai_settings'){
      if(justBeforeGraph){const fn=justBeforeGraph;justBeforeGraph=null;await fn();}
      return Response.json([{key:'wa_phone_id',value:account}]);
    }
    assert.ok(allowedRpcs.has(name));assert.ok(Object.keys(args).every(k=>/^p_[a-z_]+$/.test(k)));
    const token=init.headers.Authorization.slice(7),personal=['app_marketplace_reply_identity','app_marketplace_staff_can_dispatch'].includes(name);
    assert.equal(token==='fixture-service',!personal);
    await actor(personal?'authenticated':'service_role',personal?token:'');
    try{
      const result=await rpc(name,args);
      if(name==='app_marketplace_staff_can_dispatch')authChecks.push({key:args.p_key,result});
      return Response.json(result);
    }catch(e){return Response.json({code:e.code},{status:403});}
  });
  const dispatch=(c,key)=>handler(new Request('https://fixture.invalid/staff-wa-send',{method:'POST',
    headers:{Authorization:'Bearer '+subjects[c.agency]},body:JSON.stringify({id:Number(c.id),request_id:key})}));
  await t.test('STOP rejects a new Staff draft, blocks two deliberate submissions of an earlier queued Staff draft, and preserves neighboring dispatch',async()=>{
    const stopped=cases.thawabet,neighbor=cases.srp;const before=randomUUID(),queued=randomUUID(),fresh=randomUUID();
    await actor('authenticated',subjects[stopped.agency]);assert.equal(await draft(stopped,before),'queued');
    assert.equal((await dispatch(stopped,before)).status,200);assert.equal(sent,1);assert.equal(last,stopped.peer);
    await actor('authenticated',subjects[stopped.agency]);assert.equal(await draft(stopped,queued),'queued');
    await actor();assert.equal(await inbound(stopped.peer,'fixturestopnow','STOP'),'central');
    assert.equal(await value("select opted_out from lead_routing.marketplace_consent s join lead_routing.conversation c using(account,peer_key) where c.id=$1",[stopped.id]),true);
    await actor('authenticated',subjects[stopped.agency]);await assert.rejects(draft(stopped,fresh),e=>e.code==='55000'&&e.message==='CUSTOMER_CONTACT_STOPPED');
    assert.ok((await dispatch(stopped,fresh)).status>=400);
    assert.ok((await dispatch(stopped,queued)).status>=400);assert.ok((await dispatch(stopped,queued)).status>=400);assert.equal(sent,1);
    await actor();assert.equal(await value('select count(*)::int from lead_routing.marketplace_staff_reply where request_id=$1',[fresh]),0);
    const adjacent=randomUUID();await actor('authenticated',subjects[neighbor.agency]);assert.equal(await draft(neighbor,adjacent),'queued');
    assert.equal((await dispatch(neighbor,adjacent)).status,200);assert.equal(sent,2);assert.equal(last,neighbor.peer);
  });
  await t.test('STOP received after reservation also blocks the authenticated last check immediately before Graph',async()=>{
    const c=cases.ayman,key=randomUUID(),before=sent;
    await actor('authenticated',subjects[c.agency]);assert.equal(await draft(c,key),'queued');
    justBeforeGraph=async()=>{await actor();assert.equal(await inbound(c.peer,'fixturestoprace','বন্ধ করুন'),'central');};
    assert.equal((await dispatch(c,key)).status,409);assert.equal(justBeforeGraph,null);
    assert.ok(authChecks.some(a=>a.key===key&&a.result===false));assert.equal(sent,before);
  });
  await t.test('a persisted exhausted processing job requeued before STOP is suppressed by the actual worker entry point',async()=>{
    await actor();
    await db.exec("update lead_routing.marketplace_triage set state='suppressed' where state in ('queued','working')");
    const c=await signed('mahmuda','107',cases.mahmuda.admin);
    const job=(await db.query("update lead_routing.marketplace_triage set state='review',processing_attempts=5,processing_exhausted=true,review_at=date_trunc('milliseconds',clock_timestamp()) where conversation=$1 and provider_event=$2 returning id,review_at",[c.id,c.event])).rows[0];assert.ok(job);
    assert.equal(await value('select lead_routing.retry_wa_ai_processing($1,$2)',[job.id,job.review_at]),true);
    const state=()=>value('select state from lead_routing.marketplace_triage where id=$1',[job.id]);
    assert.equal(await state(),'queued');assert.equal(await inbound(c.peer,'fixturestoprequeued','STOP'),'central');
    let senderCalls=0,modelCalls=0,claims=0;
    await actor('service_role');
    await drainMarketplaceAgent(async(name,args)=>{
      assert.equal(name,'app_marketplace_agent_claim');claims++;return rpc(name,args);
    },'',async()=>{senderCalls++;throw Error('Unexpected sender');},async()=>{modelCalls++;throw Error('Unexpected model');});
    await actor();assert.ok(claims>=2);assert.equal(await state(),'suppressed');assert.equal(senderCalls,0);assert.equal(modelCalls,0);
  });
  await t.test('additive stage can be rolled back and reinstalled with WA queue, cron, and one retry intact',async()=>{
    await actor();assert.deepEqual(await previousQueue(),before);assert.deepEqual(await cron(),schedule);assert.deepEqual(await snapshot(),writers);
    const q='select to_regprocedure(\'public.app_marketplace_recorded_inbox(text,text,bigint,bigint,timestamptz,text)\')::text';
    await db.exec(down);assert.equal(await value(q),null);await db.exec(repair);assert.ok(await value(q));
    // An identically shaped final gate that predates this repair remains owned by its original installer.
    await db.exec("comment on function public.app_marketplace_staff_can_dispatch(bigint,uuid,text,text) is 'prior accepted gate'");
    const gate=()=>value("select to_regprocedure('public.app_marketplace_staff_can_dispatch(bigint,uuid,text,text)')::oid");
    const oid=await gate();await db.exec(repair);await db.exec(down);assert.equal(await gate(),oid);await db.exec(repair);
    assert.deepEqual(await previousQueue(),before);assert.deepEqual(await cron(),schedule);assert.deepEqual(await snapshot(),writers);
    assert.equal(await inbound('15550100001','blockedfixtureafter','fixture after'),'central');
    assert.equal(await inbound('15550100001','blockedfixtureafter','fixture after'),'central');
    assert.equal(await value("select count(*)::int from lead_routing.marketplace_signed_event where args::text like '%blockedfixtureafter%'"),1);
  });
});
