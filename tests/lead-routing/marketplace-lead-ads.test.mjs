import assert from 'node:assert/strict';
import {createHmac, randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';
import {createMarketplaceChannel} from '../../supabase/functions/marketplace-channel/handler.ts';
import {officialPage} from '../../supabase/functions/marketplace-channel/marketplace-messenger.ts';
import {setup} from './central-marketplace-fixture.mjs';

const form='90100000001', lead='90200000001';
const created = new Date().toISOString();
const apply=(db,name)=>readFile(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8').then(s=>db.exec(s));
const scalar=async(db,sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
const fixtureToken='offline-fixture-page';
const entry=(value={})=>({object:'page',entry:[{id:officialPage,changes:[{field:'leadgen',value:{
  page_id:officialPage,leadgen_id:lead,form_id:form,...value,
}}]}]});
test('signed official Page leadgen checks the authorized form before Graph and preserves checkbox responses and approved answers',async()=>{
  const env={SUPABASE_URL:'https://qxuxaymcsrjpzjserwzd.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'local-fixture',
    PROBASHLINK_MARKETPLACE_PAGE_APP_SECRET:'test-signature',PROBASHLINK_MARKETPLACE_PAGE_TOKEN:fixtureToken,
    PROBASHLINK_MARKETPLACE_AGENT_MODE:'off'};
  let policy=null, returnedForm=form, writes=[], lookups=0;
  const handler=createMarketplaceChannel(k=>env[k],()=>{},async(url,init)=>{
    if(new URL(url).hostname==='graph.facebook.com'){
      lookups++;assert.equal(new URL(url).pathname,'/v26.0/'+lead);
      assert.equal(init.headers.Authorization,'Bearer '+fixtureToken);
      return Response.json({id:lead,form_id:returnedForm,created_time:created,field_data:[
        {name:'full_name',values:['Test Submitter']},{name:'unapproved_field',values:['omitted']}],
        custom_disclaimer_responses:[{checkbox_key:'required_1',is_checked:'1'},{checkbox_key:'optional_1',is_checked:''}]});
    }
    if(new URL(url).pathname.endsWith('app_marketplace_lead_ads_form'))return Response.json(policy);
    assert.ok(new URL(url).pathname.endsWith('app_marketplace_accept_lead_ad'));writes.push(JSON.parse(init.body));
    return Response.json(true);
  });
  const post=(payload,key=env.PROBASHLINK_MARKETPLACE_PAGE_APP_SECRET)=>{
    const body=JSON.stringify(payload);
    return handler(new Request('https://fixture.invalid/page',{method:'POST',body,
      headers:{'x-hub-signature-256':'sha256='+createHmac('sha256',key).update(body).digest('hex')}}));
  };
  assert.equal((await post(entry(),'intentionally-wrong')).status,401);
  const wrong=entry();wrong.entry[0].id='999999';assert.equal((await post(wrong)).status,403);
  assert.equal((await post(entry())).status,200);assert.equal(lookups,0);
  policy={fields:['full_name'],version:'configured-version'};
  assert.equal((await post(entry({page_id:'999999'}))).status,503);assert.equal(lookups,0);
  returnedForm='999999';assert.equal((await post(entry())).status,503);assert.equal(writes.length,0);
  returnedForm=form;assert.equal((await post(entry())).status,200);
  assert.deepEqual(writes,[{p_page:officialPage,p_form:form,p_lead:lead,p_version:policy.version,p_time:created,
    p_answers:{full_name:['Test Submitter']},p_checks:{required_1:true,optional_1:false}}]);
});

test('Central imports a form exactly once, routes through the allocator, scopes monitoring and prevents cross-channel sends',async()=>{
  const db=new PGlite(), org=randomUUID(), master=randomUUID();
  try{
    await setup(db);
    await db.exec('create table ai_private.delivery_jobs(account_id text,channel text,peer text);create table ai_private.channels(account_id text,channel text,enabled boolean,verified_at timestamptz,webhook_verified_at timestamptz);create table public.ai_settings(key text,value text);');
    for(const m of ['20261120010000_marketplace_communication','20261120032000_marketplace_contact_consent','20261120040000_marketplace_linked_replies','20261121008100_marketplace_lead_ads'])await apply(db,m);
    const policy=()=>scalar(db,'select public.app_marketplace_lead_ads_form($1,$2,$3)',[officialPage,form,lead]);
    assert.equal(await policy(),null);
    await db.query(`insert into lead_routing.marketplace_lead_form(page_id,form_id,enabled,service,allowed_fields,agency_field,disclosure)
      values($1,$2,true,'driver',array['full_name','agency'],'agency',$3)`,[officialPage,form,{terms:'Fixture privacy statement',checkboxes:{a:'Optional follow-up'}}]);
    await assert.rejects(policy(),e=>e.code==='55000');
    await db.exec('update lead_routing.marketplace_page set enabled=true,verified_at=now(),webhook_verified_at=now();update lead_routing.marketplace_agent_control set enabled=true,meta_replies_enabled=true;');
    const version=(await policy()).version;
    const accept=(id=lead,answers={full_name:['Test'],agency:['agency-six']})=>scalar(db,
      'select public.app_marketplace_accept_lead_ad($1,$2,$3,$4,$5,$6,$7)',[officialPage,form,id,created,version,answers,{a:false}]);
    await assert.rejects(accept(lead,{unknown:['omit']}),e=>e.code==='22023');
    assert.equal(await accept(),true);assert.equal(await accept(),true);assert.equal(await policy(),null);
    assert.equal(await accept('90200000002',{full_name:['Test'],agency:['unrecognized preference']}),true);
    const rows=(await db.query(`select c.id,c.agency,c.staff,c.kind,t.consent_snapshot,t.lead_id,c.peer_key from lead_routing.conversation c
      join lead_routing.marketplace_ad_lead t on t.conversation=c.id order by id`)).rows;
    assert.equal(rows.length,2);assert.equal(rows[0].agency,'agency-six');assert.ok(rows[0].staff);
    assert.equal(rows[0].consent_snapshot.responses.a,false);assert.notEqual(rows[0].peer_key,rows[1].peer_key);
    assert.equal(rows[1].kind,'clarification');assert.equal(rows[1].staff,null);
    for(const table of ['marketplace_triage','marketplace_page_peer','peer_lane','marketplace_contact_link']){
      assert.equal(await scalar(db,'select count(*)::int from lead_routing.'+table),0);
    }
    await assert.rejects(db.query(`insert into lead_routing.marketplace_staff_reply(request_id,conversation,agency,staff,subject,version,body)
      values($1,$2,'agency-six',$3,$4,1,'test')`,[randomUUID(),rows[0].id,rows[0].staff,randomUUID()]),e=>e.code==='42501');
    await db.query('insert into public.app_organizations values($1,true)',[org]);
    await db.query('update lead_routing.master_read_control set organization_id=$1',[org]);
    await db.exec("create or replace function app_private.master_identity(uuid,uuid) returns boolean language sql stable as $$select $1=nullif(current_setting('test.master',true),'')::uuid$$");
    await db.query("select set_config('test.master',$1,false)",[master]);
    await db.exec('set role authenticated');
    await assert.rejects(policy(),e=>e.code==='42501');
    const report=()=>scalar(db,'select public.app_master_lead_ads($1,$2)',[org,'agency-six']);
    await assert.rejects(report(),e=>e.code==='42501');
    await db.query("select set_config('test.subject',$1,false)",[master]);
    const result=await report();assert.equal(result.enabledForms,1);assert.equal(result.total,1);
    assert.equal(result.inquiries[0].id,String(rows[0].id));assert.ok(!JSON.stringify(result).includes('Test Submitter'));
  }finally{await db.close();}
});
