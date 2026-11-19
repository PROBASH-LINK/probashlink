import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { setup } from './central-marketplace-fixture.mjs';
import { setupInformationDirectory } from './information-routing-fixture.mjs';
const load=path=>readFile(new URL('../../'+path,import.meta.url),'utf8');
const migration='supabase/migrations/20261121000200_marketplace_information_routing.sql';
const bootstrap='scripts/lead-routing/bootstrap-information-routing.sql';

test('information coverage and real CRM availability are editable without changing prior grants, duties or owners',async()=>{
  const db=new PGlite();
  try{
    await setup(db);
    const subjects=await setupInformationDirectory(db);
    await db.exec(await load(migration));
    const scalar=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
    await db.exec(await load(bootstrap));
    assert.equal(await scalar("select count(*)::int from lead_routing.marketplace_service where opportunity_type='information'"),13);
    assert.equal(await scalar("select count(*)::int from lead_routing.campaign_agency where campaign like 'info-%' and enabled"),65);
    assert.equal(await scalar("select count(*)::int from lead_routing.staff where central_directory_member and duty_until is null and availability_source='live_crm'"),4);
    assert.equal(await scalar("select count(*)::int from lead_routing.staff where central_directory_member and (agency='srp' or id='901')"),0);
    const catalog=await scalar('select public.app_marketplace_catalog()');
    const info=catalog.offerings.filter(s=>s.opportunityType==='information');
    assert.equal(info.length,65);assert.equal(info.some(s=>JSON.stringify(s).includes('VISA')),false);
    const foodSource=await scalar("select publication_source from lead_routing.marketplace_service where id='info-saudi-arabia-food-delivery-bike'");
    assert.match(foodSource,/FOOD DELIVERY BIKE \/ FOOD DELIVERY BIKE RIDER/);
    const intake=async agency=>scalar(`select public.app_marketplace_web_inquiry($1,$2,'malaysia','factory-worker',
      'info-malaysia-factory-worker',$3,'General information',null,false,true)`,['a'.repeat(64),randomUUID(),agency]);
    assert.equal((await intake('srp')).state,'consent_required');
    for(const a of ['alislah','thawabet','mahmuda','ayman'])assert.equal((await intake(a)).state,'assigned');
    const old=await scalar("select id::text from lead_routing.conversation where agency='mahmuda' limit 1");
    await db.exec("update lead_routing.staff set availability_source='declared_duty' where agency='mahmuda';"+
       "update lead_routing.staff set available=false where agency='thawabet';"+
       "update lead_routing.campaign_agency set enabled=false where agency='alislah' and campaign='info-malaysia-factory-worker';"+
       "delete from ai_private.test_chat_eligible where agency='ayman'");
    await db.exec(await load(bootstrap));
    for(const a of ['mahmuda','thawabet','alislah','ayman']) assert.equal((await intake(a)).state,'consent_required');
    await db.exec("update lead_routing.staff set duty_until=now()+interval '1 hour' where agency='mahmuda'");
    assert.equal((await intake('mahmuda')).state,'assigned');
    assert.equal(await scalar('select agency from lead_routing.conversation where id=$1',[old]),'mahmuda');
    await db.query("select set_config('test.subject',$1,false)",[subjects.mahmuda]);
    assert.equal(await scalar("select count(*)::int from public.app_marketplace_staff_scope('mahmuda',$1,null)",[old]),1);
    await db.exec("update mahmuda_private.memberships set active=false;");
    assert.equal((await intake('mahmuda')).state,'consent_required');
    assert.equal(await scalar("select count(*)::int from public.app_marketplace_staff_scope('mahmuda',$1,null)",[old]),0);
    await db.exec("insert into ai_private.test_chat_eligible values('srp','107');"+
      "update lead_routing.marketplace_directory_control set checked_at=now()-interval '5 hours'");
    assert.equal(await scalar('select public.app_marketplace_refresh_roster()'),true);
    assert.equal(await scalar('select public.app_marketplace_refresh_roster()'),false);
    assert.equal(await scalar("select membership_verified_until>now() from lead_routing.staff where agency='mahmuda'"),false);
    assert.equal(await scalar("select available from lead_routing.staff where agency='srp' and id='107' and central_directory_member"),false);
    assert.equal((await intake('srp')).state,'consent_required');
    await db.exec("update lead_routing.staff set available=true where agency='srp' and id='107'");
    assert.equal((await intake('srp')).state,'assigned');
    await db.exec('set role authenticated');
    await assert.rejects(db.query('select public.app_marketplace_refresh_roster()'),e=>e.code==='42501');
    await assert.rejects(db.query('select * from lead_routing.marketplace_directory_staff()'),e=>e.code==='42501');
  }finally{await db.close();}
});
