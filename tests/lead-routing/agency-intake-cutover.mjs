import assert from 'node:assert/strict';
import {createHash, randomUUID} from 'node:crypto';
import {readFile, readdir} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {classifyInterest} from '../../supabase/functions/marketplace-channel/marketplace-agent.ts';
import {setup} from './central-marketplace-fixture.mjs';
import {setupInformationDirectory} from './information-routing-fixture.mjs';

const migrationDirectory=new URL('../../supabase/migrations/',import.meta.url);
const account='1316430438228100';
const value=async (client,query,args=[])=>Object.values((await client.query(query,args)).rows[0])[0];

async function install(db) {
  const fixture={exec:q=>db.query(q),query:(q,p)=>db.query(q,p)};
  await setup(fixture);
  await setupInformationDirectory(fixture);
  await db.query(`alter table public.staff_list add column name text,add column username text;
    create table ai_private.channels(account_id text,channel text,enabled boolean,verified_at timestamptz,webhook_verified_at timestamptz);
    create table ai_private.delivery_jobs(account_id text,channel text,peer text,conversation_id uuid,incoming_id uuid,event_id text);
    create table public.ai_settings(key text,value text);
    create table public.whatsapp_conversations(id uuid primary key,phone_number text,last_customer_account_id text,assigned_staff text);
    create table public.whatsapp_messages(id uuid primary key,conversation_id uuid,sender_type text,meta_message_id text);
    insert into ai_private.channels values ('1316430438228100','whatsapp',true,now(),now())`);
  for(const agency of ['srp','thawabet','mahmuda','ayman']) await db.query('alter table '+agency+'.staff_list add column name text');
  const base=new Set(['20261120010000','20261120031000','20261120032000','20261120040000','20261120235900']);
  const files=(await readdir(migrationDirectory)).filter(name=>name.endsWith('.sql')).sort();
  for(const name of files) {
    const id=name.split('_')[0];
    if(!base.has(id) && !(id>='20261121000000' && id<='20261121006200')) continue;
    await db.query(await readFile(new URL(name,migrationDirectory),'utf8'));
    if(id==='20261121000200') await db.query(await readFile(new URL('../../scripts/lead-routing/bootstrap-information-routing.sql',import.meta.url),'utf8'));
  }
}

// Assert the contested operation has reached a PostgreSQL lock, then commit its blocker.
async function blockedCommit(observer,blocker,waiter,operation) {
  const work=operation().then(value=>({value}),error=>({error}));
  let waited=false;
  try {
    for(let n=0;n<150;n++) {
      waited=await value(observer,'select $1::int=any(pg_blocking_pids($2::int))',[blocker.processID,waiter.processID]);
      if(waited) break;
      await delay(20);
    }
    assert.ok(waited,'the intake switch and ownership assignment must serialize');
  } finally { await blocker.query('commit'); }
  const result=await work;
  if(result.error)throw result.error;
  return result.value;
}

export async function verifyAgencyIntakeCutover(observer,connect) {
  await install(observer);
  const master=await connect('synthetic-intake-master'),worker=await connect('synthetic-intake-worker');
  const org=await value(observer,'select id from public.app_organizations limit 1'),actor=randomUUID();
  await observer.query(`create or replace function app_private.master_identity(uuid,uuid) returns boolean language sql stable as
    $$select $1='${actor}'::uuid and $2='${org}'::uuid$$`);
  await observer.query('update lead_routing.master_read_control set organization_id=$1',[org]);
  await master.query("select set_config('test.subject',$1,false)",[actor]);
  await master.query('set role authenticated');
  await worker.query('set role service_role');
  const toggle=(expected,enabled)=>value(master,"select public.app_master_distribution_rule($1,'alislah',null,$2,$3)",[org,expected,enabled]);
  const web=()=>value(worker,"select public.app_marketplace_web_inquiry($1,$2,'malaysia','factory-worker','info-malaysia-factory-worker','alislah','Fixture',null,false,true)",
    [createHash('sha256').update(randomUUID()).digest('hex'),randomUUID()]);
  const wa=async (peer,agency)=> {
    const event='wamid.'+randomUUID();
    const input={type:'text',text:'Fixture\nPL-INQUIRY malaysia factory-worker info-malaysia-factory-worker '+agency};
    assert.equal(await value(worker,'select public.app_marketplace_whatsapp($1,$2,$3,now(),$4)',[account,event,peer,input]),'central');
    return (await observer.query('select c.id,c.agency,c.staff from lead_routing.event e join lead_routing.conversation c on c.id=e.conversation where e.provider_event=$1',[event])).rows[0];
  };
  await master.query('begin');
  assert.equal(await toggle(true,false),false);
  const named=await blockedCommit(observer,master,worker,web);
  assert.equal(named.state,'consent_required');
  const pending=await wa('15550009101','alislah');
  assert.equal(pending.staff,null);
  const other=await wa('15550009102','-');
  assert.ok(other.staff && other.agency!=='alislah');
  const ownerOf=async id=>(await observer.query('select agency,staff from lead_routing.conversation where id=$1',[id])).rows[0];
  await value(worker,'select public.app_marketplace_refresh_roster()');
  assert.deepEqual(await ownerOf(pending.id),{agency:null,staff:null});

  // A model-only suggestion may start a clarification, but cannot grant an agency ownership.
  await observer.query("update lead_routing.marketplace_agent_control set enabled=true,meta_replies_enabled=true");
  const aiEvent='wamid.'+randomUUID();
  const incoming={type:'text',text:'I would like to work in Malaysia. I choose AL ISLAH.'};
  assert.equal(await value(worker,'select public.app_marketplace_whatsapp($1,$2,$3,now(),$4)',[account,aiEvent,'15550009104',incoming]),'central');
  const job=await value(worker,'select public.app_marketplace_agent_claim()');
  assert.equal(job.text,incoming.text);
  const service='info-malaysia-factory-worker';
  let modelRequests=0;
  const proposal=await classifyInterest(job,'sk-'+'x'.repeat(32),async (_url,options)=>{
    modelRequests++;
    const request=JSON.parse(options.body);
    return Response.json({status:'completed',model:request.model,output:[{type:'message',role:'assistant',status:'completed',
      content:[{type:'output_text',text:JSON.stringify({choice:'service',service,agency:'alislah'})}]}]});
  });
  assert.equal(modelRequests,1);assert.deepEqual(proposal,{p_choice:'suggestion',p_service:service,p_agency:'alislah'});
  await value(worker,'select public.app_marketplace_agent_decide($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
    [job.id,job.lease,proposal.p_choice,service,'alislah','en','malaysia',null,'alislah','missing_information']);
  const aiLead=await value(observer,'select conversation from lead_routing.event where provider_event=$1',[aiEvent]);
  assert.deepEqual(await ownerOf(aiLead),{agency:null,staff:null});

  assert.equal(await toggle(false,true),true);
  // Advance only this fixture's retry deadline to avoid sleeping for the worker's one-minute cadence.
  await observer.query("update lead_routing.conversation set marketplace_retry_at=statement_timestamp() where id=$1",[pending.id]);
  await value(worker,'select public.app_marketplace_refresh_roster()');
  assert.deepEqual(await ownerOf(pending.id),{agency:'alislah',staff:'107'});
  await worker.query('begin');
  const assigned=await web();assert.equal(assigned.state,'assigned');
  assert.equal(await blockedCommit(observer,worker,master,()=>toggle(true,false)),false);
  assert.equal(await value(observer,"select count(*)::int from lead_routing.conversation where staff is not null and agency='alislah' and id=(select conversation from lead_routing.marketplace_web_event where request_id=$1)",[assigned.receipt]),1);
  assert.equal((await web()).state,'consent_required');

  // A paid campaign uses the older allocator. Exercise its actual inquiry input and independent lock order.
  await observer.query("update lead_routing.staff set duty_until=now()+interval '1 hour' where agency='alislah' and id='107'");
  assert.equal(await value(observer,"select count(*)::int from lead_routing.eligible_staff where agency='alislah' and id='107'"),1);
  await observer.query("insert into lead_routing.campaign_agency values('fixture-ad','alislah',true)");
  await observer.query("insert into lead_routing.intake_choice(campaign,topic,ad_id,customer_text,enabled) values('fixture-ad','paid','fixture-ad-id','Synthetic campaign option',true)");
  assert.equal(await toggle(false,true),true);
  await master.query('begin');assert.equal(await toggle(true,false),false);
  const event='fixture-ad-'+randomUUID();
  const ad=()=>value(worker,'select public.app_route_bound_whatsapp($1,$2,$3,now(),$4)',[account,event,'15550009103',{type:'text',text:'Synthetic campaign option',routing:{source:'fixture-ad-id'}}]);
  assert.equal(await blockedCommit(observer,master,worker,ad),'central');
  const campaign=await observer.query('select c.agency,c.staff,c.pending_reason,c.campaign from lead_routing.event e join lead_routing.conversation c on c.id=e.conversation where e.provider_event=$1',[event]);
  assert.deepEqual(campaign.rows,[{agency:null,staff:null,pending_reason:'no_eligible_campaign_staff',campaign:'fixture-ad'}]);
  return {postgresBackends:3,observedLockWaits:3,website:'named pause, resume and prior owner',whatsapp:'named pause and eligible fallback',campaign:'paused-only mapping held',pending:'remained unowned while OFF, retried to original agency after ON',ai:'model suggestion did not assign a paused agency'};
}
