import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import test from 'node:test';
import {account,addMahmudaStaff,centralDefaultDatabase,packageFile} from './central-default-fixture.mjs';

const roster=['107','108','109','110'];
const idle={assigned:0,waiting:0,failed:0,adopted:0,merged:0};

test('Waiting, held and failed Central inquiries are recovered safely and never lost',async t=>{
  const {db,subjects,close}=await centralDefaultDatabase();
  t.after(close);
  const rows=async(sql,args=[])=>(await db.query(sql,args)).rows;
  const scalar=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
  async function actor(role='postgres',subject=''){
    await db.exec('reset role');await db.query("select set_config('test.subject',$1,false)",[subject]);
    await db.exec('set role '+role);
  }
  let sequence=0;
  const peer=()=>'1555030'+String(++sequence).padStart(4,'0');
  const at=(secondsAgo=20)=>new Date(Date.now()-secondsAgo*1000+(++sequence));
  const body=content=>typeof content==='string'?{type:'text',text:content}:content;
  const dispatch=(from,event,content,when)=>scalar('select public.app_marketplace_wa_dispatch($1,$2,$3,$4,$5,null)',
    [account,event,from,when??at(),body(content)]);
  const owner=async event=>(await rows(`select c.id::text,c.kind,c.agency,c.staff,c.version::text,c.campaign,c.pending_reason,
      c.closed_at is null as open from lead_routing.event e join lead_routing.conversation c on c.id=e.conversation
    where (e.account,e.provider_event)=($1,$2)`,[account,event]))[0];
  const recover=()=>scalar('select lead_routing.central_default_recover()');
  const due=()=>db.exec("update lead_routing.central_default_recovery set next_at=clock_timestamp()-interval '1 second' where next_at is not null");
  const queue=id=>rows('select attempts,errors,state,next_at,last_error from lead_routing.central_default_recovery where conversation=$1',[id]).then(r=>r[0]);
  const history=id=>rows('select action,outcome from lead_routing.central_default_log where conversation=$1 order by id',[id]).then(r=>r.map(x=>x.action+':'+x.outcome));
  const offDuty=on=>db.query("update lead_routing.staff set available=$1 where agency='mahmuda'",[!on]);

  for(const name of ['01-preflight','02-install','03-postcheck'])await db.exec(await packageFile(name));
  // Customers held by the hosted behaviour before activation.
  const early={first:peer(),ad:peer(),quote:peer(),writesAgain:peer()};
  const before=new Date(Date.now()-60000);
  await dispatch(early.first,'wamid.fixture.early.one','Hello');
  await dispatch(early.first,'wamid.fixture.early.two','Is anyone there?');
  await dispatch(early.ad,'wamid.fixture.early.ad',{type:'text',text:'I clicked your advert',routing:{source:'120200000000011'}});
  await dispatch(early.ad,'wamid.fixture.early.ad.two','Please reply');
  await dispatch(early.ad,'wamid.fixture.early.ad.three','I need a visa');
  await dispatch(early.quote,'wamid.fixture.early.quote',{type:'text',text:'About that',routing:{replyTo:'wamid.fixture.unknown'}});
  await dispatch(early.writesAgain,'wamid.fixture.early.again','Good morning');
  assert.equal(await scalar("select count(*)::int from lead_routing.conversation where kind='clarification' and closed_at is null"),6);
  assert.equal(await scalar("select count(*)::int from lead_routing.marketplace_triage where state='queued' and disposition='clarification'"),3);

  const staffSubjects={107:subjects.mahmuda,...await addMahmudaStaff(db,roster.slice(1))};
  const master=randomUUID(),admin=randomUUID(),org=await scalar('select id from public.app_organizations limit 1');
  await db.exec(`create or replace function app_private.master_identity(uuid,uuid) returns boolean language sql stable as $$
    select $1='${master}'::uuid and exists(select from public.app_organizations where id=$2 and active)$$`);
  for(const subject of [master,admin])await db.query('insert into auth.users values($1,now(),false,null,null)',[subject]);
  await db.query("insert into mahmuda.staff_list(id,role,on_ad) values(120,'Admin',true)");
  await db.query("insert into mahmuda_private.memberships values($1,120,'admin',true,now(),$1)",[admin]);
  await db.exec(await packageFile('04-activate'));
  // The reviewer grant table is empty on Central. The override must work with the Master identity alone.
  assert.equal(await scalar('select count(*)::int from lead_routing.inquiry_reviewer'),0);
  const override=(action,id,event,note,request=randomUUID(),subject=master,target=null)=>actor('authenticated',subject)
    .then(()=>scalar('select public.app_central_default_override($1,$2,$3,$4,$5,$6,$7)',[org,request,action,id,target,event,note]))
    .finally(()=>actor());
  // The monitor names a stored inbound event by this key, never by the provider id that embeds the customer's number.
  const eventKey=event=>scalar("select encode(sha256(convert_to(jsonb_build_array('whatsapp',$1::text,'message',$2::text)::text,'UTF8')),'hex')",[account,event]);

  await t.test('a customer held before activation is adopted the moment they write again',async()=>{
    const held=await owner('wamid.fixture.early.again');
    assert.equal(held.kind,'clarification');
    assert.equal(await dispatch(early.writesAgain,'wamid.fixture.again.now','Are you open today?'),'central');
    const adopted=await owner('wamid.fixture.again.now');
    assert.deepEqual([adopted.id,adopted.kind,adopted.agency,adopted.staff,adopted.campaign],[held.id,'inquiry','mahmuda','107','central-default']);
    assert.equal(await scalar('select count(*)::int from lead_routing.event where conversation=$1',[held.id]),2);
    assert.equal(await scalar('select source from lead_routing.central_default_inquiry where conversation=$1',[held.id]),'adopted_hold');
    // The assistant question that was still queued for this customer is withdrawn; nothing else is queued.
    assert.deepEqual(await scalar("select coalesce(jsonb_agg(state order by created_at),'[]') from lead_routing.marketplace_triage where conversation=$1",[held.id]),['suppressed']);
    assert.equal(await scalar("select count(*)::int from lead_routing.message m join lead_routing.event e using(account,provider_event) where e.conversation=$1 and m.status='applied'",[held.id]),2);
  });

  await t.test('older holds wait for a separately approved window, then each customer becomes one owned inquiry',async()=>{
    assert.deepEqual(await recover(),idle);
    assert.equal((await owner('wamid.fixture.early.one')).kind,'clarification');
    const script=await packageFile('06-adopt-earlier-holds'),literal="timestamptz '2026-11-21 00:00:00+00'";
    assert.ok(script.includes(literal));
    await db.exec(script.replace(literal,"timestamptz '"+before.toISOString()+"'"));
    assert.deepEqual(await recover(),{...idle,adopted:2});
    const one=await owner('wamid.fixture.early.one'),two=await owner('wamid.fixture.early.two');
    assert.deepEqual([one.kind,one.agency,one.staff,two.id],['inquiry','mahmuda','108',one.id]);
    // The advert customer wrote three times and was held three times. All three messages now sit in one inquiry.
    const ad=await owner('wamid.fixture.early.ad');
    assert.deepEqual([ad.kind,ad.agency,ad.staff],['inquiry','mahmuda','109']);
    assert.deepEqual([(await owner('wamid.fixture.early.ad.two')).id,(await owner('wamid.fixture.early.ad.three')).id],[ad.id,ad.id]);
    assert.equal(await scalar(`select count(*)::int from lead_routing.conversation c join lead_routing.peer_lane l using(account,peer_key)
      where l.recipient=$1 and c.closed_at is null`,[early.ad]),1);
    assert.equal(await scalar(`select count(*)::int from lead_routing.conversation c join lead_routing.peer_lane l using(account,peer_key)
      where l.recipient=$1 and c.closed_at is not null and c.pending_reason='central_default_merged'`,[early.ad]),2);
    assert.equal(await scalar("select count(*)::int from lead_routing.marketplace_triage where state in ('queued','working')"),0);
    await actor('authenticated',staffSubjects[109]);
    const opened=await scalar("select public.app_marketplace_inbox_detail('mahmuda','staff',$1)",[ad.id]);
    assert.deepEqual(opened.messages.map(m=>m.provider_event).filter(e=>e.startsWith('wamid.')).sort(),
      ['wamid.fixture.early.ad','wamid.fixture.early.ad.three','wamid.fixture.early.ad.two']);
    assert.deepEqual(opened.replyRoutes,['whatsapp']);
    await actor();
    // A quote of an unknown message is not an unspecified first contact. It stays for a person to review.
    assert.equal((await owner('wamid.fixture.early.quote')).kind,'clarification');
    assert.deepEqual(await recover(),idle);
    assert.deepEqual(await history(ad.id),['adopt_hold:assigned']);
  });

  let waiting;
  await t.test('with no Staff available the inquiry waits for MAHMUDA only and the supervisor is alerted',async()=>{
    await offDuty(true);
    assert.equal(await dispatch(peer(),'wamid.fixture.wait','Nobody is available'),'central');
    waiting=await owner('wamid.fixture.wait');
    // Other agencies have eligible Staff in this fixture. The inquiry is not given to them.
    assert.deepEqual([waiting.kind,waiting.agency,waiting.staff,waiting.pending_reason],['inquiry',null,null,'no_eligible_campaign_staff']);
    assert.equal(await scalar('select agency from lead_routing.central_default_inquiry where conversation=$1',[waiting.id]),'mahmuda');
    assert.deepEqual(await scalar("select jsonb_agg(kind order by kind) from lead_routing.marketplace_operating_conditions('mahmuda',$1)",[waiting.id]),
      ['no_eligible_staff','unanswered','unassigned']);
    assert.equal(await scalar("select count(*)::int from lead_routing.marketplace_operating_conditions('thawabet',$1)",[waiting.id]),0);
    // The Master sets the alert threshold in the existing SLA rules. One minute here.
    await db.query(`insert into lead_routing.marketplace_sla_policy(agency,kind,version,staff_minutes,manager_minutes,changed_by)
      values('mahmuda','no_eligible_staff',1,null,1,$1)`,[master]);
    await db.query("update lead_routing.marketplace_inquiry set created_at=now()-interval '3 minutes' where conversation=$1",[waiting.id]);
    assert.equal((await scalar('select public.app_marketplace_operations_tick()')).opened,1);
    await actor('authenticated',admin);
    const escalations=await scalar("select public.app_marketplace_agency_escalations('mahmuda')");
    assert.deepEqual(escalations.rows.map(r=>[r.conversation,r.kind]),[[waiting.id,'no_eligible_staff']]);
    await actor();
  });

  await t.test('the queue is retried with a growing delay and is assigned as soon as Staff return',async()=>{
    assert.deepEqual(await recover(),{...idle,waiting:1});
    const firstTry=await queue(waiting.id);
    assert.deepEqual([firstTry.attempts,firstTry.errors,firstTry.state],[1,0,'retry']);
    // Not due again yet: a second run in the same minute does nothing.
    assert.deepEqual(await recover(),idle);
    for(let attempt=2;attempt<=7;attempt++){
      await due();assert.deepEqual(await recover(),{...idle,waiting:1});
      const q=await queue(waiting.id),minutes=Math.round((q.next_at-Date.now())/60000);
      assert.deepEqual([q.attempts,minutes],[attempt,attempt<=3?1:attempt<=6?5:15]);
    }
    assert.deepEqual(await history(waiting.id),['allocate:waiting_for_staff','allocate:waiting_for_staff','allocate:waiting_for_staff']);
    assert.equal((await owner('wamid.fixture.wait')).staff,null);
    await offDuty(false);await due();
    // Two schedulers at once: exactly one of them assigns.
    const second=await db.connect();
    try{
      const runs=await Promise.all([db.query('select lead_routing.central_default_recover() as r'),second.query('select lead_routing.central_default_recover() as r')]);
      const results=runs.map(r=>r.rows[0].r);
      assert.equal(results.reduce((sum,r)=>sum+(r.assigned??0),0),1);
      assert.ok(results.every(r=>r.busy===true||typeof r.assigned==='number'));
    }finally{await second.end();}
    const assigned=await owner('wamid.fixture.wait');
    assert.deepEqual([assigned.id,assigned.agency,assigned.staff,assigned.version,assigned.pending_reason],[waiting.id,'mahmuda','110','1',null]);
    assert.equal((await queue(waiting.id)).state,'assigned');
    assert.equal(await scalar("select count(*)::int from lead_routing.audit where conversation=$1 and decision='assign'",[waiting.id]),1);
    assert.deepEqual((await history(waiting.id)).at(-1),'allocate:assigned');
    assert.deepEqual(await recover(),idle);
    // The supervisor alert closes itself once the inquiry has an owner.
    assert.equal((await scalar('select public.app_marketplace_operations_tick()')).closed,1);
    assert.equal((await scalar('select lead_routing.central_default_trace($1)',['wamid.fixture.wait'])).assign,'assigned');
  });

  let parked;
  await t.test('five failed allocations park the inquiry; only the Master can release it, once',async()=>{
    await offDuty(true);
    assert.equal(await dispatch(peer(),'wamid.fixture.fault','Allocation will fail'),'central');
    parked=await owner('wamid.fixture.fault');
    await offDuty(false);
    await db.exec(`create function public.fixture_allocation_fault() returns trigger language plpgsql as $$
      begin raise exception 'fixture allocation fault' using errcode='XX001'; end $$;
      create trigger fixture_allocation_fault before update of staff on lead_routing.conversation for each row
        when (new.id=${Number(parked.id)} and new.staff is not null) execute function public.fixture_allocation_fault()`);
    for(let fault=1;fault<=5;fault++){
      await due();
      assert.deepEqual(await recover(),{...idle,failed:fault===5?1:0});
      const q=await queue(parked.id);
      assert.deepEqual([q.errors,q.state,q.last_error],[fault,fault===5?'failed':'retry','XX001']);
    }
    await due();assert.deepEqual(await recover(),idle);
    assert.equal((await owner('wamid.fixture.fault')).staff,null);
    assert.deepEqual((await history(parked.id)).slice(-2),['allocate:error','allocate:failed']);
    await db.exec('drop trigger fixture_allocation_fault on lead_routing.conversation');
    await assert.rejects(override('retry',parked.id,null,'Fault cleared',randomUUID(),staffSubjects[107]),e=>e.code==='42501');
    await assert.rejects(override('retry',parked.id,null,'x'),e=>e.code==='22023');
    const request=randomUUID();
    const result=await override('retry',parked.id,null,'Fault cleared by the Master',request);
    assert.deepEqual([result.lead,result.state],[parked.id,'assigned']);
    // The recorded request replays its result and cannot be reused for something else.
    assert.deepEqual(await override('retry',parked.id,null,'Fault cleared by the Master',request),result);
    await assert.rejects(override('dismiss',parked.id,null,'Different action',request),e=>e.code==='23505');
    assert.equal(await scalar("select count(*)::int from lead_routing.audit where conversation=$1 and decision='assign'",[parked.id]),1);
    assert.equal(await scalar("select count(*)::int from lead_routing.audit where conversation=$1 and decision='central_default_override_retry'",[parked.id]),1);
  });

  await t.test('the Master can dismiss or adopt a held message; another agency’s choice is never adopted',async()=>{
    // Dismissing the unknown quote releases that customer: the next message is routed normally.
    const quote=await owner('wamid.fixture.early.quote');
    assert.equal(await dispatch(early.quote,'wamid.fixture.quote.blocked','Hello again'),'central');
    assert.equal((await owner('wamid.fixture.quote.blocked')).kind,'clarification');
    const blocked=await owner('wamid.fixture.quote.blocked');
    assert.deepEqual((await override('dismiss',quote.id,null,'Quote of an unrelated old message')).state,'closed');
    assert.deepEqual(await recover(),{...idle,adopted:1});
    const released=await owner('wamid.fixture.quote.blocked');
    assert.deepEqual([released.id,released.kind,released.agency,released.staff!==null],[blocked.id,'inquiry','mahmuda',true]);
    assert.equal((await owner('wamid.fixture.early.quote')).open,false);
    // A hold in which the customer named another agency cannot be dismissed or adopted by the Master.
    const names=peer();
    assert.equal(await dispatch(names,'wamid.fixture.names','Preferred agency: Thawabet\nCountry: Oman'),'central');
    const namesHeld=await owner('wamid.fixture.names');
    assert.equal(namesHeld.kind,'clarification');
    await assert.rejects(override('dismiss',namesHeld.id,null,'Trying to drop it'),e=>e.message==='OVERRIDE_NOT_ALLOWED');
    await assert.rejects(override('adopt',namesHeld.id,null,'Trying to take it'),e=>e.message==='OVERRIDE_NOT_ALLOWED');
    // A quote of another agency's closed lead is that agency's context.
    const quoter=peer();
    assert.equal(await dispatch(quoter,'wamid.fixture.quoter.pick','PL-INQUIRY malaysia factory-worker info-malaysia-factory-worker thawabet'),'central');
    const theirs=await owner('wamid.fixture.quoter.pick');
    assert.equal(theirs.agency,'thawabet');
    await db.query('update lead_routing.conversation set closed_at=clock_timestamp() where id=$1',[theirs.id]);
    assert.equal(await dispatch(quoter,'wamid.fixture.quoter.quote',{type:'text',text:'About this one',routing:{replyTo:'wamid.fixture.quoter.pick'}}),'central');
    const quoted=await owner('wamid.fixture.quoter.quote');
    assert.equal(quoted.kind,'clarification');
    await assert.rejects(override('adopt',quoted.id,null,'Taking the quote'),e=>e.message==='OVERRIDE_NOT_ALLOWED');
    // A typed reference the automatic rule refuses can be accepted by the Master.
    const typed=peer();
    assert.equal(await dispatch(typed,'wamid.fixture.typed','Inquiry #99999999 where is my file'),'central');
    const held=await owner('wamid.fixture.typed');
    assert.equal(held.kind,'clarification');
    const adopted=await override('adopt',held.id,null,'New customer, wrong number typed');
    assert.deepEqual([adopted.lead,adopted.state],[held.id,'assigned']);
    assert.equal(await scalar('select source from lead_routing.central_default_inquiry where conversation=$1',[held.id]),'override');
    // The customer who named THAWABET for an unlisted job is not MAHMUDA's to take.
    const chose=peer();
    assert.equal(await dispatch(chose,'wamid.fixture.chose','PL-INQUIRY oman welder - thawabet'),'central');
    const named=await owner('wamid.fixture.chose');
    assert.equal(named.kind,'clarification');
    assert.equal(await scalar('select requested_agency from lead_routing.marketplace_inquiry where conversation=$1',[named.id]),'thawabet');
    await assert.rejects(override('adopt',named.id,null,'Trying to take it'),e=>e.message==='OVERRIDE_NOT_ALLOWED');
    assert.deepEqual(await recover(),idle);
    assert.deepEqual((({kind,agency})=>[kind,agency])(await owner('wamid.fixture.chose')),['clarification',null]);
    // An owned inquiry cannot be overridden at all.
    await assert.rejects(override('retry',adopted.lead,null,'Already owned'),e=>e.message==='OVERRIDE_STATE_CHANGED');
  });

  await t.test('a stored inbound event that failed its retries can be replayed once by the Master',async()=>{
    const from=peer();
    assert.equal(await dispatch(from,'wamid.fixture.replay.first','First message'),'central');
    const mine=await owner('wamid.fixture.replay.first');
    const event='wamid.fixture.replay.lost',stamp=new Date(Date.now()-5000).toISOString();
    await db.query(`with a as (select jsonb_build_object('p_account',$1::text,'p_event',$2::text,'p_recipient',$3::text,'p_at',$4::text,
        'p_content',jsonb_build_object('type','text','text','A message that failed to store')) as args)
      insert into lead_routing.marketplace_signed_event(event_key,fingerprint,channel,kind,args,attempts,total_attempts,next_at,failed_at,diagnostic)
      select sha256(convert_to(jsonb_build_array('whatsapp',$1::text,'message',$2::text)::text,'UTF8')),sha256(convert_to(a.args::text,'UTF8')),
        'whatsapp','message',a.args,5,5,null,clock_timestamp(),'WA_CONTEXT_CHANGED' from a`,[account,event,from,stamp]);
    assert.deepEqual((({persist,route})=>[persist,route??null])(await scalar('select lead_routing.central_default_trace($1)',[event])),['failed',null]);
    const request=randomUUID(),key=await eventKey(event);
    await assert.rejects(override('replay',null,event,'The provider id is not accepted'),e=>e.code==='22023');
    // While the recovery worker holds the stored event the override does not wait and changes nothing.
    const worker=await db.connect();
    try{
      await worker.query('begin');
      await worker.query("select from lead_routing.marketplace_signed_event where event_key=decode($1,'hex') for update",[key]);
      await assert.rejects(override('replay',null,key,'Replay while busy'),e=>e.code==='55P03'&&e.message==='OVERRIDE_BUSY');
      await worker.query('rollback');
    }finally{await worker.end();}
    const result=await override('replay',null,key,'Replay after the outage',request);
    assert.deepEqual([result.lead,result.state],[mine.id,'assigned']);
    assert.equal((await owner(event)).id,mine.id);
    assert.deepEqual((await rows("select result,args is null as cleared,failed_at is null as open from lead_routing.marketplace_signed_event where diagnostic is null and result='central'"))[0],
      {result:'central',cleared:true,open:true});
    assert.deepEqual(await override('replay',null,key,'Replay after the outage',request),result);
    await assert.rejects(override('replay',null,key,'A second replay'),e=>e.message==='OVERRIDE_STATE_CHANGED');
    // An event older than a message the customer sent later is never replayed behind it.
    const late='wamid.fixture.replay.late',lateStamp=new Date(Date.now()-120000).toISOString();
    await db.query(`with a as (select jsonb_build_object('p_account',$1::text,'p_event',$2::text,'p_recipient',$3::text,'p_at',$4::text,
        'p_content',jsonb_build_object('type','text','text','Arrived before the first')) as args)
      insert into lead_routing.marketplace_signed_event(event_key,fingerprint,channel,kind,args,attempts,total_attempts,next_at,failed_at,diagnostic)
      select sha256(convert_to(jsonb_build_array('whatsapp',$1::text,'message',$2::text)::text,'UTF8')),sha256(convert_to(a.args::text,'UTF8')),
        'whatsapp','message',a.args,5,5,null,clock_timestamp(),'DB_TIMEOUT' from a`,[account,late,from,lateStamp]);
    await assert.rejects(override('replay',null,await eventKey(late),'Out of order'),e=>e.message==='OVERRIDE_STATE_CHANGED');
    assert.equal(await scalar('select count(*)::int from lead_routing.message where provider_event=$1',[event]),1);
    assert.equal((await scalar('select lead_routing.central_default_trace($1)',[event])).persist,'stored');
  });

  await t.test('an allocation fault at first contact never loses the message; the scheduled recovery finishes the assignment',async()=>{
    await db.exec(`create function public.fixture_first_contact_fault() returns trigger language plpgsql as $$
      begin raise exception 'fixture first contact fault' using errcode='XX002'; end $$;
      create trigger fixture_first_contact_fault before update of staff on lead_routing.conversation for each row
        when (new.origin_event='wamid.fixture.firstfault' and new.staff is not null) execute function public.fixture_first_contact_fault()`);
    assert.equal(await dispatch(peer(),'wamid.fixture.firstfault','Stored despite the fault'),'central');
    const stored=await owner('wamid.fixture.firstfault');
    assert.deepEqual([stored.kind,stored.campaign,stored.staff],['inquiry','central-default',null]);
    assert.equal(await scalar('select count(*)::int from lead_routing.message where provider_event=$1',['wamid.fixture.firstfault']),1);
    const q=await queue(stored.id);
    assert.deepEqual([q.attempts,q.errors,q.state,q.last_error],[1,1,'retry','XX002']);
    assert.deepEqual(await history(stored.id),['allocate:error']);
    await db.exec('drop trigger fixture_first_contact_fault on lead_routing.conversation');
    await due();assert.deepEqual(await recover(),{...idle,assigned:1});
    assert.deepEqual((({agency,staff})=>[agency,staff!==null])(await owner('wamid.fixture.firstfault')),['mahmuda',true]);
  });

  await t.test('a hold parked after faults is retried once it becomes an inquiry',async()=>{
    const from=peer();
    assert.equal(await dispatch(from,'wamid.fixture.parkedhold',{type:'text',text:'About that',routing:{replyTo:'wamid.fixture.unknown.parked'}}),'central');
    const held=await owner('wamid.fixture.parkedhold');
    await db.query(`insert into lead_routing.central_default_recovery(conversation,attempts,errors,state,next_at,last_error) values($1,5,5,'failed',null,'XX009')`,[held.id]);
    await offDuty(true);
    const adopted=await override('adopt',held.id,null,'Harmless quote of an old message');
    assert.deepEqual([adopted.lead,adopted.state],[held.id,'no_eligible_campaign_staff']);
    await offDuty(false);
    assert.deepEqual(await recover(),{...idle,assigned:1});
    assert.equal((await owner('wamid.fixture.parkedhold')).staff!==null,true);
  });

  await t.test('with two open inquiries a held message is attached by the Master to the one it belongs to',async()=>{
    const from=peer();
    assert.equal(await dispatch(from,'wamid.fixture.attach.hello','Hello'),'central');
    const lead=await owner('wamid.fixture.attach.hello');
    assert.equal(await dispatch(from,'wamid.fixture.attach.pick','PL-INQUIRY malaysia factory-worker info-malaysia-factory-worker thawabet'),'central');
    // The first-contact lead has no Staff answer yet, so the customer's own choice replaces it. Engage the next one first.
    assert.equal((await owner('wamid.fixture.attach.hello')).open,false);
    const second=peer();
    assert.equal(await dispatch(second,'wamid.fixture.attach.two','Hello'),'central');
    const mine=await owner('wamid.fixture.attach.two');
    await db.query(`insert into lead_routing.marketplace_staff_reply(request_id,conversation,agency,staff,subject,version,body)
      values(gen_random_uuid(),$1,'mahmuda',$2,$3,1,'Synthetic Staff answer')`,[mine.id,mine.staff,staffSubjects[mine.staff]]);
    assert.equal(await dispatch(second,'wamid.fixture.attach.other','PL-INQUIRY malaysia factory-worker info-malaysia-factory-worker thawabet'),'central');
    const theirs=await owner('wamid.fixture.attach.other');
    assert.deepEqual([theirs.agency,(await owner('wamid.fixture.attach.two')).open],['thawabet',true]);
    assert.equal(await dispatch(second,'wamid.fixture.attach.ambiguous','Is my file ready?'),'central');
    const held=await owner('wamid.fixture.attach.ambiguous');
    assert.deepEqual([held.kind,held.agency],['clarification',null]);
    // Adopting is refused while the owner cannot be known; attaching needs the Master to name the inquiry.
    await assert.rejects(override('adopt',held.id,null,'Which one?'),e=>e.message==='OVERRIDE_NOT_ALLOWED');
    await assert.rejects(override('attach',held.id,null,'Wrong customer',randomUUID(),master,lead.id),e=>e.message==='OVERRIDE_NOT_ALLOWED');
    await assert.rejects(override('attach',held.id,null,'No target named'),e=>e.code==='22023');
    const attached=await override('attach',held.id,null,'The customer means the THAWABET file',randomUUID(),master,theirs.id);
    assert.deepEqual([attached.lead,attached.state],[theirs.id,'assigned']);
    assert.deepEqual((({id,agency})=>[id,agency])(await owner('wamid.fixture.attach.ambiguous')),[theirs.id,'thawabet']);
    assert.equal(await scalar("select count(*)::int from lead_routing.conversation where id=$1 and closed_at is not null and pending_reason='central_default_merged'",[held.id]),1);
    assert.equal((await scalar('select lead_routing.central_default_trace($1)',['wamid.fixture.attach.ambiguous'])).agency,'thawabet');
    await db.query('update lead_routing.conversation set closed_at=clock_timestamp() where id=any($1::bigint[])',[[mine.id,theirs.id]]);
  });

  await t.test('a customer who chose MAHMUDA explicitly also leaves the queue when Staff return; other agencies are not retried',async()=>{
    await offDuty(true);
    await db.exec("update lead_routing.staff set available=false where agency='thawabet'");
    const marker='PL-INQUIRY malaysia factory-worker info-malaysia-factory-worker ';
    assert.equal(await dispatch(peer(),'wamid.fixture.chosen.mahmuda',marker+'mahmuda'),'central');
    assert.equal(await dispatch(peer(),'wamid.fixture.chosen.thawabet',marker+'thawabet'),'central');
    const mine=await owner('wamid.fixture.chosen.mahmuda'),theirs=await owner('wamid.fixture.chosen.thawabet');
    assert.deepEqual([mine.staff,mine.pending_reason,theirs.staff,theirs.pending_reason],
      [null,'preferred_agency_unavailable_consent_required',null,'preferred_agency_unavailable_consent_required']);
    await offDuty(false);
    await db.exec("update lead_routing.staff set available=true where agency='thawabet'");
    assert.deepEqual(await recover(),{...idle,assigned:1});
    assert.deepEqual((({agency,staff})=>[agency,staff!==null])(await owner('wamid.fixture.chosen.mahmuda')),['mahmuda',true]);
    assert.equal(await scalar('select count(*)::int from lead_routing.central_default_inquiry where conversation=$1',[mine.id]),0);
    // THAWABET's waiting inquiry is neither assigned nor counted by this job. Its own reviewed process still owns it.
    assert.deepEqual((({agency,staff})=>[agency,staff])(await owner('wamid.fixture.chosen.thawabet')),[null,null]);
    assert.equal(await scalar('select count(*)::int from lead_routing.central_default_recovery where conversation=$1',[theirs.id]),0);
    await db.query("update lead_routing.conversation set closed_at=clock_timestamp() where id=$1",[theirs.id]);
  });

  await t.test('a waiting legacy-lane selection of MAHMUDA is left to the hosted allocator',async()=>{
    await offDuty(true);
    const legacy=peer();
    await db.query('insert into public.whatsapp_conversations(id,phone_number,last_customer_account_id) values($1,$2,$3)',[randomUUID(),legacy,account]);
    assert.equal(await dispatch(legacy,'wamid.fixture.legacy.wait','PL-INQUIRY malaysia factory-worker info-malaysia-factory-worker mahmuda'),'central');
    const waiting=await owner('wamid.fixture.legacy.wait');
    assert.equal(waiting.staff,null);
    await offDuty(false);
    assert.deepEqual(await recover(),idle);
    assert.equal(await scalar('select count(*)::int from lead_routing.central_default_recovery where conversation=$1',[waiting.id]),0);
    await db.query('update lead_routing.conversation set closed_at=clock_timestamp() where id=$1',[waiting.id]);
  });

  await t.test('pausing stops new adoption but still serves inquiries already claimed for MAHMUDA',async()=>{
    await offDuty(true);
    assert.equal(await dispatch(peer(),'wamid.fixture.pause.claimed','Claimed before the pause'),'central');
    const claimed=await owner('wamid.fixture.pause.claimed');
    assert.equal(claimed.staff,null);
    const window=await scalar('select adopt_holds_since from lead_routing.central_default_route');
    await db.exec("update lead_routing.central_default_route set enabled=false");
    // Two customers the recovery cannot help arrive first, then one it can.
    for(const n of [1,2])assert.equal(await dispatch(peer(),'wamid.fixture.pause.quote.'+n,{type:'text',text:'About that',routing:{replyTo:'wamid.fixture.unknown.'+n}}),'central');
    assert.equal(await dispatch(peer(),'wamid.fixture.pause.new','Arrived during the pause'),'central');
    await offDuty(false);
    assert.deepEqual(await recover(),{...idle,assigned:1});
    assert.deepEqual((({agency,staff})=>[agency,staff!==null])(await owner('wamid.fixture.pause.claimed')),['mahmuda',true]);
    assert.equal((await owner('wamid.fixture.pause.new')).kind,'clarification');
    // Activating again keeps the first window, so the contact held during the pause is still adopted,
    // even by a batch of one that has two unhelpable customers ahead of it.
    await db.exec(await packageFile('04-activate'));
    assert.deepEqual(await scalar('select adopt_holds_since from lead_routing.central_default_route'),window);
    assert.deepEqual(await scalar('select lead_routing.central_default_recover(1)'),{...idle,adopted:1});
    assert.deepEqual((({kind,agency})=>[kind,agency])(await owner('wamid.fixture.pause.new')),['inquiry','mahmuda']);
    assert.deepEqual(await recover(),idle);
  });

  await t.test('the Master monitor reports the pipeline without message text and only to the Master',async()=>{
    await actor('authenticated',staffSubjects[107]);
    await assert.rejects(scalar('select public.app_central_default_monitor($1)',[org]),e=>e.code==='42501');
    await actor('authenticated',master);
    const monitor=await scalar('select public.app_central_default_monitor($1)',[org]);
    await actor();
    assert.deepEqual([monitor.route.agency,monitor.route.enabled,monitor.route.effectiveAgency,monitor.route.receivingStaff],['mahmuda',true,'mahmuda',4]);
    assert.equal(monitor.inquiries.claimed,monitor.inquiries.assigned);
    assert.deepEqual([monitor.inquiries.waiting,monitor.inquiries.ownerAccessUnavailable,monitor.recovery.failed],[0,0,0]);
    assert.deepEqual(monitor.review,{holds:5,adoptable:0});
    assert.equal(monitor.attention.holds.length,5);
    assert.ok(monitor.attention.holds.every(h=>/^[0-9]+$/.test(h.hold)&&h.adoptable===false));
    assert.deepEqual(monitor.attention.waiting,[]);
    assert.ok(monitor.recent.length>0&&monitor.recent.every(r=>r.receive==='received'&&r.persist==='stored'));
    assert.ok(monitor.history.some(h=>h.action==='override_replay')&&monitor.history.every(h=>!('note' in h.detail)));
    const text=JSON.stringify(monitor);
    for(const secret of ['First message','Hello again','I clicked your advert',early.first,early.ad,'wamid.'])assert.ok(!text.includes(secret),secret);
    assert.ok(monitor.recent.every(r=>/^[0-9a-f]{64}$/.test(r.event)));
    // Every claimed inquiry is owned by the default agency or still waiting for it.
    assert.equal(await scalar(`select count(*)::int from lead_routing.central_default_inquiry d join lead_routing.conversation c on c.id=d.conversation
      where c.agency is not null and c.agency<>d.agency`),0);
    await db.exec(await packageFile('03-postcheck'));
  });
});
