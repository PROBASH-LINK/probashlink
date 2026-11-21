// Usage: node native-concurrency.mjs <checkout> <native-postgres-bin-dir> <pg-client-module>
// Uses only an owner-private Unix socket. Every SQL object/row exists in a new disposable cluster.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, mkdir, writeFile, rm, chmod } from 'node:fs/promises';
import { join,isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

const [repo,bin,clientPath] = process.argv.slice(2);
assert.ok([repo,bin,clientPath].every(p=>p&&isAbsolute(p)),'Supply absolute checkout, Postgres binary directory and pg client paths');
const {default:{Client}} = await import(pathToFileURL(clientPath).href);
const command = promisify(execFile), env = {PATH:'/usr/bin:/bin',LC_ALL:'C',TZ:'UTC'};
const privateRoot=await mkdtemp('/tmp/probash-inquiry-pg-'),data=join(privateRoot,'data'),socket=join(privateRoot,'s');
const serverLog=join(privateRoot,'server.log'),pw=join(privateRoot,'initial-password');
const password=randomBytes(24).toString('hex'), user='inquiry_fixture', port=34567;
const auth = {user,password,database:'postgres',host:socket,port,ssl:false,connectionTimeoutMillis:10000};
let running=false;
const clients=new Set();
const evidence={};
const binary=(file,args)=>command(join(bin,file),args,{cwd:privateRoot,env,timeout:60000,maxBuffer:512_000});
async function start() {
  await binary('pg_ctl',['-D',data,'-l',serverLog,'-w','start']);running=true;
}
async function closeClients(){
  await Promise.all([...clients].map(async c=>{await c.end();clients.delete(c);}));
}
async function stop(){
  if(running){
    await binary('pg_ctl',['-D',data,'-w','-m','fast','stop']);running=false;
  }
}
async function connect(label){
  const c=new Client({...auth,application_name:label});
  await c.connect();clients.add(c);
  return c;
}
const eventTime='2026-10-01T00:00:00.000Z';
const account='1316430438228100';
const payload=JSON.stringify({type:'text',text:'fixture-offer'});
async function ingest(c,event,recipient) {
  const {rows:[{lane}]}=await c.query('select public.app_route_bound_whatsapp($1,$2,$3,$4,$5::jsonb) lane',
    [account,event,recipient,eventTime,payload]);
  assert.equal(lane,'central');
}
async function snapshot(c){
  const rows=async sql=>(await c.query(sql)).rows;
  return {
    owners:await rows("select id::int, agency, staff, version::int from lead_routing.conversation where kind='inquiry' order by id"),
    cursors:await rows('select id,last_staff from lead_routing.agency order by position'),
    agencyCursor:(await rows('select last_agency from lead_routing.cursor'))[0].last_agency,
    uniqueEvents:(await rows('select count(*)::int n from lead_routing.event'))[0].n,
    messages:(await rows('select count(*)::int n from lead_routing.message'))[0].n,
    decisions:(await rows("select count(*)::int n from lead_routing.audit where decision='assign'"))[0].n,
    outbox:(await rows('select count(*)::int n from lead_routing.outbox'))[0].n
  };
}
async function contested(admin,workers,cases,write=ingest) {
  await admin.query('begin');
  await admin.query('select 1 from lead_routing.cursor where account=$1 for update',[account]);
  // Observe real blocked sessions before unlocking to avoid pseudo-concurrency in the test.
  const inFlight=Promise.allSettled(cases.map((args,i)=>write(workers[i],...args)));
  let observed=0;
  try {
    const deadline=Date.now()+7000;
    while(Date.now()<deadline){
      const {rows:[row]}=await admin.query("select count(*)::int n from pg_stat_activity where application_name like 'inquiry-concurrent-%' and state='active' and wait_event_type='Lock'");
      observed=row.n;
      if(observed===cases.length)break;
      // pg_stat_activity fetches are transaction-snapshot cached unless cleared.
      await admin.query('select pg_stat_clear_snapshot()');await delay(40);
    }
    assert.equal(observed,cases.length,'All independent worker backends must reach a database lock');
    await admin.query('commit');
  } catch(error){await admin.query('rollback');await inFlight;throw error;}
  for(const result of await inFlight)if(result.status==='rejected')throw result.reason;
  return observed;
}
try{
  await chmod(privateRoot,0o700);await mkdir(socket,{mode:0o700});
  await writeFile(pw,password+'\n',{mode:0o600});
  await binary('initdb',['-D',data,'--auth-local=scram-sha-256','--auth-host=reject','--no-locale','--encoding=UTF8','-U',user,'--pwfile='+pw]);
  await rm(pw);
  await writeFile(join(data,'postgresql.auto.conf'),"listen_addresses=''\nunix_socket_directories='"+socket+"'\nunix_socket_permissions=0700\nport="+port+"\nstatement_timeout='15s'\nlog_statement='none'\nidle_in_transaction_session_timeout='30s'\n",{mode:0o600});
  await start();
  let admin=await connect('inquiry-coordinator');
  assert.equal((await admin.query('show listen_addresses')).rows[0].listen_addresses,'');
  assert.equal((await admin.query('show unix_socket_permissions')).rows[0].unix_socket_permissions,'0700');
  evidence.postgres=(await admin.query('show server_version')).rows[0].server_version;
  evidence.transport='private Unix socket, TCP disabled, SCRAM authentication';
  if(process.argv[5]==='--agency-intake'){
    const {verifyAgencyIntakeCutover}=await import(pathToFileURL(join(repo,'tests/lead-routing/agency-intake-cutover.mjs')).href);
    evidence.agencyIntake=await verifyAgencyIntakeCutover(admin,connect);
  }else if(process.argv[5]==='--marketplace'){
    const {setup}=await import(pathToFileURL(join(repo,'tests/lead-routing/central-marketplace-fixture.mjs')).href);
    await setup({exec:q=>admin.query(q),query:(q,args)=>admin.query(q,args)});
    await admin.query('insert into lead_routing.cursor(account) values($1)',[account]);
    const workers=[];
    for(let i=0;i<12;i++){const c=await connect('inquiry-concurrent-'+i);await c.query('set role service_role');workers.push(c);}
    assert.equal(new Set(workers.map(c=>c.processID)).size,12);
    const webSession='a'.repeat(64), sameKey=randomUUID();
    const write=async(c,channel,request,peer)=>{
      if(channel==='website'){
        const {rows}=await c.query("select public.app_marketplace_web_inquiry($1,$2,'saudi','drive','driver',null,'Question') result",[peer,request]);
        assert.equal(rows[0].result.state,'assigned');
      }else{
        const {rows}=await c.query('select public.app_marketplace_whatsapp($1,$2,$3,$4,$5) lane',[account,request,peer,eventTime,
          JSON.stringify({text:'Question\nPL-INQUIRY saudi drive driver -',type:'text'})]);
        assert.equal(rows[0].lane,'central');
      }
    };
    const duplicates=workers.map((_,i)=>i%2===0?['website',sameKey,webSession]:['whatsapp','wamid.shared','00000000123']);
    evidence.dualChannelReplayWaiters=await contested(admin,workers,duplicates,write);
    const first=await snapshot(admin);
    assert.equal(first.owners.length,2);assert.equal(first.messages,2);assert.equal(first.decisions,2);assert.equal(first.outbox,2);
    const independent=workers.map((_,i)=>i%2===0?['website',randomUUID(),createHash('sha256').update('session'+i).digest('hex')]:
      ['whatsapp','wamid.distinct'+i,'00000002'+i]);
    evidence.dualChannelAllocationWaiters=await contested(admin,workers,independent,write);
    const final=await snapshot(admin);
    assert.equal(final.owners.length,14);assert.equal(final.messages,14);assert.equal(final.decisions,14);assert.equal(final.outbox,14);
    assert.deepEqual(final.owners.map((o,i)=>[o.agency,o.staff,o.version]),Array.from({length:14},(_,i)=>
      [i%2===0?'agency-six':'agency-seven',Math.floor(i/2)%2===0?'one':'two',1]));
    await workers[0].query('begin');await write(workers[0],'website',randomUUID(),'b'.repeat(64));await workers[0].query('rollback');
    assert.deepEqual(await snapshot(admin),final);
    await closeClients();await stop();await start();admin=await connect('inquiry-after-restart');
    for(const args of duplicates.slice(0,2))await write(admin,...args);
    assert.deepEqual(await snapshot(admin),final);
    evidence.centralMarketplace={backends:12,duplicateRequests:12,uniqueInquiryAfterReplays:2,distinctNewInquiries:12,
      finalOwners:14,journaledMessages:14,assignmentHistory:14,roundRobin:'two agencies, two staff each',
      rollbackAndRestartPreserved:true};
    await admin.query("create table ai_private.channels(account_id text,channel text,enabled boolean,verified_at timestamptz,webhook_verified_at timestamptz);"+
      "insert into ai_private.channels values('1316430438228100','whatsapp',true,now(),now())");
    for(const name of ['20261120031000_marketplace_transfer_review','20261120032000_marketplace_contact_consent'])
      await admin.query(await readFile(join(repo,'supabase/migrations',name+'.sql'),'utf8'));
    const actors=await Promise.all(Array.from({length:12},(_,i)=>connect('inquiry-concurrent-proof-'+i)));
    await Promise.all(actors.map(c=>c.query('set role service_role')));
    const {rows:[{challenge}]}=await admin.query('select public.app_marketplace_web_contact_token($1,$2,true) challenge',[webSession,sameKey]);
    const issuedAt=new Date();
    await contested(admin,actors,actors.map((_,i)=>[i]),async(c,i)=>{
      await c.query("select public.app_marketplace_connect_whatsapp($1,$2,$3,$4,$5)",
        [account,'wamid.confirm'+i,'000000700'+i,issuedAt,challenge.token]);
    });
    assert.equal((await admin.query('select count(*)::int as n from lead_routing.marketplace_contact_link')).rows[0].n,1);
    assert.equal((await admin.query('select count(*)::int as n from lead_routing.marketplace_contact_event where conversation is not null')).rows[0].n,1);
    const org=randomUUID(),subject=randomUUID(), transfer=randomUUID();
    await admin.query('insert into public.app_organizations values($1,true)',[org]);
    await admin.query('update lead_routing.master_read_control set organization_id=$1',[org]);
    await admin.query("create or replace function app_private.master_identity(uuid,uuid) returns boolean language sql stable as $$select $1=nullif(current_setting('test.master',true),'')::uuid$$");
    const from=(await admin.query('select c.agency from lead_routing.marketplace_web_event w join lead_routing.conversation c on c.id=w.conversation where request_id=$1',[sameKey])).rows[0].agency;
    await admin.query('select public.app_marketplace_web_transfer($1,$2,$3,$4,true)',[webSession,sameKey,transfer,from==='agency-six'?'agency-seven':'agency-six']);
    const transferId=(await admin.query('select id from lead_routing.marketplace_transfer where request_id=$1',[transfer])).rows[0].id;
    for(const c of actors){
      await c.query('reset role;set role authenticated');
      await c.query("select set_config('test.master',$1,false),set_config('test.subject',$1,false)",[subject]);
    }
    const successors=new Set();
    await contested(admin,actors,actors.map(()=>[]),async(c)=>{
      const {rows:[{decision}]}=await c.query('select public.app_master_review_marketplace_transfer($1,$2,true) decision',[org,transferId]);
      successors.add(decision.successor);
    });
    assert.equal(successors.size,1);
    assert.equal((await admin.query('select count(*)::int as n from lead_routing.conversation where closed_at is not null')).rows[0].n,1);
    evidence.customerConsent={proofAttempts:12,verifiedContacts:1,masterApprovalAttempts:12,successors:1};
    const {setupInformationDirectory}=await import(pathToFileURL(join(repo,'tests/lead-routing/information-routing-fixture.mjs')).href);
    await setupInformationDirectory({exec:q=>admin.query(q),query:(q,args)=>admin.query(q,args)});
    for(const file of ['supabase/migrations/20261121000200_marketplace_information_routing.sql','scripts/lead-routing/bootstrap-information-routing.sql'])
      await admin.query(await readFile(join(repo,file),'utf8'));
    const informational=await admin.query("select count(*)::int n from lead_routing.marketplace_service where opportunity_type='information'");
    assert.equal(informational.rows[0].n,13);
    await Promise.all(actors.map(c=>c.query('reset role;set role service_role')));
    const newQuestions=actors.map((_,i)=>[i,randomUUID()]);
    await contested(admin,actors,newQuestions,async(c,i,key)=>{
      const session=createHash('sha256').update('native-verified-information-'+i).digest('hex');
      const {rows:[{r}]}=await c.query("select public.app_marketplace_web_inquiry($1,$2,'malaysia','factory-worker','info-malaysia-factory-worker',null,'Information',null,false,true) r",[session,key]);
      assert.equal(r.state,'assigned');
    });
    const owners=await admin.query("select c.agency,count(*)::int n from lead_routing.conversation c join lead_routing.marketplace_inquiry i on i.conversation=c.id where i.service='info-malaysia-factory-worker' group by c.agency order by c.agency");
    assert.deepEqual(owners.rows.map(r=>[r.agency,r.n]),[['alislah',3],['ayman',3],['mahmuda',3],['thawabet',3]]);
    evidence.informationTopics={topics:13,verifiedFixtureAgencies:4,concurrentQuestions:12,assignmentsPerEligibleAgency:3};
  }else{
  await admin.query('create role authenticated; create role anon; create role service_role; create schema auth;create schema app_private;');
  // Auth-dependent reply routines compile but are intentionally unavailable in this intake-only test.
  await admin.query('create function auth.uid() returns uuid language sql as $$ select null::uuid $$; create function app_private.session_is_active() returns boolean language sql as $$ select false $$');
  for(const file of ['202611180002_lead_routing_authority.sql','202611180003_lead_delivery.sql','202611180004_wa_ingress.sql',
    '202611180005_lead_projection_worker.sql','202611180006_controlled_reply.sql','20261119090100_inquiry_routing.sql','20261119090500_peer_claim_conflict.sql'])
    await admin.query(await readFile(join(repo,'supabase/migrations',file),'utf8'));
  await admin.query("update lead_routing.ingress_control set new_peer_lane='central'");
  await admin.query('insert into lead_routing.cursor(account) values($1)',[account]);
  await admin.query("insert into lead_routing.agency(id,position,approved,receiving,connection_verified_until) select a,i,true,true,now()+interval '1 day' from unnest(array['a','b','c']) with ordinality as t(a,i)");
  await admin.query("insert into lead_routing.staff(agency,id,position,auth_user_id,membership_verified_until,effective_ads,available,duty_until,staff_role,active,lead_permission,suspended,on_leave) select a.id,a.id||i,i,gen_random_uuid(),now()+interval '1 day',true,true,now()+interval '1 day','Staff',true,true,false,false from lead_routing.agency a cross join generate_series(1,2) i");
  await admin.query("insert into lead_routing.campaign_agency select 'fixture',id,true from lead_routing.agency");
  await admin.query("insert into lead_routing.intake_choice(campaign,topic,customer_text,enabled) values('fixture','offer','fixture-offer',true)");
  const workers=[];
  for(let i=0;i<11;i++){const c=await connect('inquiry-concurrent-'+i);await c.query('set role service_role');workers.push(c);}
  evidence.independentBackends=new Set(workers.map(c=>c.processID)).size;
  const samePeer='0000000001',sameCases=Array.from({length:8},(_,i)=>[i<3?'retry-one':'same-inquiry-'+i,samePeer]);
  evidence.sameInquiryBlockedSessions=await contested(admin,workers,sameCases);
  const same=await snapshot(admin);
  assert.deepEqual(same.owners,[{id:1,agency:'a',staff:'a1',version:1}]);
  assert.deepEqual([same.decisions,same.outbox,same.messages,same.uniqueEvents],[1,1,6,6]);
  evidence.sameInquiry={requests:8,providerEvents:same.uniqueEvents,owners:same.owners.length,assignmentNotices:same.outbox,assignmentDecisions:same.decisions};
  const distinctCases=workers.map((_,i)=>['distinct-'+i,'00001000'+i]);
  evidence.distinctInquiryBlockedSessions=await contested(admin,workers,distinctCases);
  const ending=await snapshot(admin);
  assert.equal(ending.owners.length,12);assert.equal(ending.messages,17);assert.equal(ending.outbox,12);assert.equal(ending.decisions,12);
  const expected=['a1','b1','c1','a2','b2','c2','a1','b1','c1','a2','b2','c2'];
  assert.deepEqual(ending.owners.map(x=>x.staff),expected);
  assert.ok(ending.owners.every(x=>x.agency===x.staff[0]&&x.version===1));
  assert.equal(ending.agencyCursor,'c');assert.deepEqual(ending.cursors.map(x=>x.last_staff),['a2','b2','c2']);
  evidence.sequence=expected;
  await assert.rejects(ingest(workers[0],'retry-one','000088880'),err=>err.code==='P0001' && err.message==='Conflicting WhatsApp event identity');
  await admin.query('begin');
  try{
    await admin.query("insert into lead_routing.peer_lane(account,peer_key,recipient,lane) values($1,'fixture-invalid-peer-key','000088881','central')",[account]);
    await assert.rejects(ingest(admin,'broken-map','000088881'),err=>err.code==='P0002');
  }finally{ await admin.query('rollback'); }
  assert.deepEqual(await snapshot(admin),ending);
  evidence.conflictingIdentity='event reused by another peer and inconsistent stored recipient/key both rejected';
  // Failure after the intake RPC but before commit must roll every write back, including the cursors.
  await workers[0].query('begin');await ingest(workers[0],'rolled-back','000077777');
  await workers[0].query('rollback');assert.deepEqual(await snapshot(admin),ending);
  evidence.rollback='owners, both cursor levels, journal, outbox and events preserved';
  await closeClients();await stop();await start();admin=await connect('inquiry-after-restart');
  assert.deepEqual(await snapshot(admin),ending);
  await ingest(admin,'retry-one',samePeer);assert.deepEqual(await snapshot(admin),ending);
  evidence.restart='cluster restarted; 12 owners, 17 events, both cursor levels, audit and notices stable on replay';
  }
} finally {
  await closeClients();await stop();
  // Remove only the directory created by mkdtemp for this run, and only after pg_ctl confirms shutdown.
  if(!running)await rm(privateRoot,{recursive:true,force:true});
}
console.log(JSON.stringify({...evidence,temporaryCluster:'stopped and removed'},null,2));
