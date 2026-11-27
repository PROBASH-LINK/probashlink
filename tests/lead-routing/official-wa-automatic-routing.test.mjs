import assert from 'node:assert/strict';
import {createHmac,randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';
import {referenceDatabase} from '../../scripts/lead-routing/build-database-readiness.mjs';
import {createOfficialMetaInbox} from '../../supabase/functions/official-meta-inbox/handler.ts';

test('verified WhatsApp campaign intake through the real allocator and scoped Al Islah inbox',async t=>{
  const db=new PGlite(), staff=randomUUID(), org=randomUUID();
  const q=(sql,args=[])=>db.query(sql,args);
  const one=async(sql,args=[])=>(await q(sql,args)).rows[0];
  const source=file=>readFile(new URL('../../supabase/'+file,import.meta.url),'utf8');
  const config={SUPABASE_URL:'https://database.invalid',SUPABASE_SERVICE_ROLE_KEY:'fixture',
    OFFICIAL_META_ENABLED_CHANNELS:'whatsapp',OFFICIAL_META_INGRESS_ENABLED:'true',OFFICIAL_META_AUTOMATIC_ROUTING_ENABLED:'true',
    OFFICIAL_META_APP_SECRET:'fixture-only',OFFICIAL_META_VERIFY_TOKEN:'offline-test-verify-token'};
  const receive=createOfficialMetaInbox(k=>config[k],async(url,options)=>{
    assert.equal(String(url),'https://database.invalid/rest/v1/rpc/official_meta_accept_routed');
    await db.transaction(async tx=>{
      await tx.exec('set local role service_role');
      await tx.query('select public.official_meta_accept_routed($1)',[JSON.stringify(JSON.parse(options.body).events)]);
    });
    return new Response(null,{status:204});
  });
  const msg=(id,from,ad,body='হাই')=>({id,from,timestamp:String(Math.floor(Date.now()/1000)),type:'text',text:{body},
    ...(ad?{referral:{source_type:'ad',source_id:ad}}:{})});
  const send=async(message)=>{
    const body=JSON.stringify({object:'whatsapp_business_account',entry:[{id:'1124770890155238',changes:[{field:'messages',
      value:{messaging_product:'whatsapp',metadata:{phone_number_id:'1495328603655136'},messages:[message]}}]}]});
    const response=await receive(new Request('https://fixture.invalid',{method:'POST',body,headers:{
      'x-hub-signature-256':'sha256='+createHmac('sha256',config.OFFICIAL_META_APP_SECRET).update(body).digest('hex')}}));
    assert.equal(response.status,200);assert.equal(response.headers.get('x-official-meta-durable'),'accepted');
    return one(`select q.classification,q.reason,q.duplicate_deliveries::int as duplicates,q.inquiry,e.thread,c.agency,c.staff
      from lead_routing.official_meta_event e join lead_routing.official_wa_quality q on q.event_id=e.id
      left join lead_routing.conversation c on c.id=q.inquiry where e.event_key=$1`,[message.id]);
  };
  try{
    const {members:users}=await referenceDatabase({db});
    await db.exec(await source('migrations/20261121204909_official_meta_inbox.sql'));
    await db.exec(await source('migrations/20261121205756_official_meta_triage.sql'));
    await db.exec(await source('proposed/official-whatsapp-automatic-routing.sql'));
    await db.exec(`insert into lead_routing.agency values('alislah',3,true,true,now()+interval '1 day',null)
      on conflict(id) do update set approved=true,receiving=true,connection_verified_until=excluded.connection_verified_until;
      update lead_routing.marketplace_profile set published=true where agency='alislah';
      insert into lead_routing.campaign_agency values('work','alislah',true) on conflict(campaign,agency) do update set enabled=true;
      insert into lead_routing.official_wa_ad_route values('123','777','driver','alislah',true),('124','778','driver',null,true);
      insert into lead_routing.intake_choice(campaign,topic,ad_id,customer_text,preferred_agency,enabled)
        values('work','drive','123','Saudi driver inquiry','alislah',true);
      insert into public.staff_list values(81,'Staff',true);
      insert into ai_private.test_chat_eligible values('alislah','81');`);
    await q('insert into auth.users values($1,now(),false,null,null)',[staff]);
    await q('insert into public.app_organizations values($1,true)',[org]);
    await q("insert into public.app_memberships values($1,'staff_list','81',$2,true,now(),'management',array['portal.management'])",[org,staff]);
    await q(`insert into lead_routing.staff(agency,id,position,auth_user_id,membership_verified_until,effective_ads,available,duty_until,staff_role,active,lead_permission,suspended,on_leave)
      values('alislah','81',1,$1,now()+interval '1 day',true,true,now()+interval '1 day','Staff',true,true,false,false)`,[staff]);
    const read=subject=>db.transaction(async tx=>{
      await tx.exec('set local role authenticated');await tx.query("select set_config('test.subject',$1,true)",[subject]);
      return (await tx.query("select * from public.official_meta_staff_messages('alislah')")).rows;
    });
    await t.test('dedicated ad reaches only the authorized assignee; replay and a short follow-up retain ownership',async()=>{
      const first=msg('wamid.1','15550110001','123','Saudi driver inquiry'), a=await send(first);
      assert.equal(a.agency,'alislah');assert.equal(a.staff,'81');assert.equal(a.classification,'Qualified');
      assert.equal((await send(first)).duplicates,1);
      const follow=await send(msg('wamid.2',first.from,null));assert.equal(follow.inquiry,a.inquiry);
      assert.equal((await read(staff)).length,2);assert.equal((await read(users['agency-sixone'])).length,0);
    });
    await t.test('receiving OFF preserves a dedicated inquiry and existing owners; Central rotates among enabled organizations',async()=>{
      await db.exec("update lead_routing.agency set receiving=false where id='alislah'");
      const waiting=await send(msg('wamid.3','15550110002','123'));assert.ok(waiting.inquiry);assert.equal(waiting.staff,null);
      assert.equal((await send(msg('wamid.wait','15550110002',null))).inquiry,waiting.inquiry);
      const a=await send(msg('wamid.4','15550110003','124')),b=await send(msg('wamid.5','15550110004','124'));
      assert.ok(a.staff&&b.staff);assert.notEqual(a.agency,b.agency);assert.equal((await read(staff)).length,2);
      await db.exec("update lead_routing.agency set receiving=true where id='alislah'");
      await q('update lead_routing.conversation set marketplace_retry_at=now() where id=$1',[waiting.inquiry]);
      await q('select public.app_marketplace_refresh_roster()');
      assert.equal((await one('select agency from lead_routing.conversation where id=$1',[waiting.inquiry])).agency,'alislah');
    });
    await t.test('unknown or conflicting referral stays private; new short inquiries survive and flooding is reviewable',async()=>{
      const wrong=await send(msg('wamid.conflict','15550110001','124'));
      assert.equal(wrong.thread,null);assert.equal(wrong.reason,'conflicting_attribution');
      assert.equal((await send(msg('wamid.uncertain','15550110001',null))).thread,null);
      const unknown=await send(msg('wamid.unknown','15550110005','987'));assert.equal(unknown.thread,null);
      const organic=await send(msg('wamid.short','15550110006',null));assert.ok(organic.staff);assert.equal(organic.classification,'Needs Qualification');
      const media=await send({...msg('wamid.media','15550110008',null),type:'image',image:{id:'100111'}});assert.ok(media.staff);assert.equal(media.classification,'Incomplete');
      let burst;for(let i=0;i<6;i++)burst=await send(msg('wamid.burst'+i,'15550110007',null));
      assert.equal(burst.classification,'Suspected Spam');assert.ok(burst.inquiry);assert.equal(burst.thread,null);
      const stop=await send(msg('wamid.stop','15550110006','123','STOP'));assert.equal(stop.reason,'contact_preference');
      assert.equal((await send(msg('wamid.afterstop','15550110006','123'))).staff,null);
    });
    await t.test('quality reporting and receiver privileges cannot be used by ordinary Staff',async()=>{
      await assert.rejects(db.transaction(async tx=>{await tx.exec('set local role authenticated');
        await tx.query('select public.official_meta_accept_routed($1)',['[]']);}),/permission denied/);
      await assert.rejects(db.transaction(async tx=>{await tx.exec('set local role authenticated');
        await tx.query('select public.app_master_wa_campaign_quality($1,null)',[org]);}),/MASTER_ACCESS_DENIED/);
      const master=randomUUID();
      await q('update lead_routing.master_read_control set organization_id=$1',[org]);
      await db.exec("create or replace function app_private.master_identity(uuid,uuid) returns boolean language sql stable as $$select $1=nullif(current_setting('test.master',true),'')::uuid$$");
      const report=await db.transaction(async tx=>{
        await tx.exec('set local role authenticated');
        await tx.query("select set_config('test.master',$1,true),set_config('test.subject',$1,true)",[master]);
        return (await tx.query("select public.app_master_wa_campaign_quality($1,'alislah') as rows",[org])).rows[0].rows;
      });
      assert.deepEqual(report,[{campaign:'777',leads:2,qualified:1,events:2,duplicates:1,suspected:0}]);
    });
    await t.test('an ordinary message waits when every organization is OFF and the roster worker assigns it once after ON',async()=>{
      await db.exec('update lead_routing.agency set receiving=false');
      const lead=await send(msg('wamid.off','15550110009',null));assert.ok(lead.inquiry);assert.equal(lead.staff,null);
      await db.exec("update lead_routing.agency set receiving=true where id='alislah'");
      await q('update lead_routing.conversation set marketplace_retry_at=now() where id=$1',[lead.inquiry]);
      await q('select public.app_marketplace_refresh_roster()');
      const owner=await one('select agency,staff from lead_routing.conversation where id=$1',[lead.inquiry]);
      assert.equal(owner.agency,'alislah');assert.ok(owner.staff);
      assert.equal((await one('select count(*)::int as n from lead_routing.outbox where conversation=$1',[lead.inquiry])).n,1);
    });
  }finally{await db.close();}
});
