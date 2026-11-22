import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {account,addMahmudaStaff,centralDefaultDatabase,hostedDefinitions,hostedDigests,packageFile} from './central-default-fixture.mjs';
import {hostedMahmudaSender} from './hosted-mahmuda-send-fixture.mjs';
import {hostedMahmudaWebhook} from './hosted-mahmuda-webhook-fixture.mjs';

const catalogue='PL-INQUIRY malaysia factory-worker info-malaysia-factory-worker ';
const roster=['107','108','109','110','111','112','113','114'];

test('Central WhatsApp inquiries without an agency reach exactly one MAHMUDA Staff owner',async t=>{
  const {db,subjects,close}=await centralDefaultDatabase();
  t.after(close);
  const rows=async(sql,args=[])=>(await db.query(sql,args)).rows;
  const scalar=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
  async function actor(role='postgres',subject=''){
    assert.ok(['postgres','service_role','authenticated'].includes(role));
    await db.exec('reset role');await db.query("select set_config('test.subject',$1,false)",[subject]);
    await db.exec('set role '+role);
  }
  let sequence=0;
  const peer=()=>'1555020'+String(++sequence).padStart(4,'0');
  // Distinct millisecond timestamps a few seconds in the past, as the signed webhook supplies them.
  const at=(secondsAgo=20)=>new Date(Date.now()-secondsAgo*1000+(++sequence));
  const body=content=>typeof content==='string'?{type:'text',text:content}:content;
  const dispatch=(from,event,content,when)=>scalar('select public.app_marketplace_wa_dispatch($1,$2,$3,$4,$5,null)',
    [account,event,from,when??at(),body(content)]);
  const owner=async event=>(await rows(`select c.id::text,c.kind,c.agency,c.staff,c.version::text,c.campaign,c.preferred_agency,
      c.pending_reason,c.closed_at is null as open from lead_routing.event e join lead_routing.conversation c on c.id=e.conversation
    where (e.account,e.provider_event)=($1,$2)`,[account,event]))[0];
  const claim=id=>scalar('select (select d.source from lead_routing.central_default_inquiry d where d.conversation=$1)',[id]);
  const holds=from=>scalar(`select count(*)::int from lead_routing.conversation c join lead_routing.peer_lane l using(account,peer_key)
    where l.recipient=$1 and c.closed_at is null and c.kind='clarification' and c.pending_reason<>'customer_contact_preference'`,[from]);
  const schedules=()=>scalar("select coalesce(jsonb_agg(to_jsonb(j)-'jobid' order by jobname),'[]') from cron.job j");
  const jobs=await schedules();

  await t.test('installs inert: the hosted behaviour is unchanged until activation',async()=>{
    for(const name of ['01-preflight','02-install','03-postcheck'])await db.exec(await packageFile(name));
    assert.equal(await scalar('select lead_routing.central_default_agency($1)',[account]),null);
    const from=peer();
    assert.equal(await dispatch(from,'wamid.fixture.inert','Hello'),'central');
    const held=await owner('wamid.fixture.inert');
    assert.deepEqual([held.kind,held.agency,held.staff,held.pending_reason],['clarification',null,null,'inquiry_context_required']);
    assert.equal(await scalar('select count(*)::int from lead_routing.central_default_inquiry'),0);
    assert.deepEqual(await scalar('select lead_routing.central_default_recover()'),{assigned:0,waiting:0,failed:0,adopted:0,merged:0});
    assert.equal((await owner('wamid.fixture.inert')).kind,'clarification');
  });
  await t.test('unused removal restores the exact hosted definitions and schedule',async()=>{
    await db.exec(await packageFile('05-rollback'));
    assert.deepEqual(await hostedDigests(db),hostedDefinitions);
    assert.deepEqual(await schedules(),jobs);
    // The helpers stay for a message that is still in flight, so a new installation is refused until they are removed.
    assert.equal(await scalar("select count(*)::int from pg_proc where proname like 'app_central_default%'"),0);
    assert.ok(await scalar("select count(*)::int from pg_proc where proname like 'central_default%'")>0);
    await assert.rejects(packageFile('01-preflight').then(sql=>db.exec(sql)),/Package already present/);
    await db.exec('rollback');
    await db.exec(await packageFile('07-remove'));
    assert.equal(await scalar("select to_regclass('lead_routing.central_default_route') is null"),true);
    assert.equal(await scalar("select count(*)::int from pg_proc where proname like '%central_default%'"),0);
    for(const name of ['01-preflight','02-install','03-postcheck'])await db.exec(await packageFile(name));
  });

  const staffSubjects={107:subjects.mahmuda,...await addMahmudaStaff(db,roster.slice(1))};
  await db.exec(await packageFile('04-activate'));
  await db.exec(await packageFile('03-postcheck'));
  assert.equal(await scalar('select lead_routing.central_default_agency($1)',[account]),'mahmuda');

  const first=[];
  await t.test('every new customer gets one MAHMUDA inquiry and the Staff rotate in roster order',async()=>{
    for(let i=0;i<16;i++){
      const from=peer(),event='wamid.fixture.rr.'+i;
      assert.equal(await dispatch(from,event,'Customer question '+i),'central');
      first.push({from,event,...await owner(event)});
    }
    assert.deepEqual(first.map(c=>c.staff),[...roster,...roster]);
    assert.ok(first.every(c=>c.kind==='inquiry'&&c.agency==='mahmuda'&&c.version==='1'&&c.campaign==='central-default'&&c.pending_reason===null));
    // The customer chose no agency, and the record keeps saying so.
    assert.ok(first.every(c=>c.preferred_agency===null));
    assert.equal(await scalar(`select count(*)::int from lead_routing.marketplace_inquiry where conversation=any($1::bigint[])
      and channel='whatsapp' and requested_agency is null and country is null and work is null`,[first.map(c=>c.id)]),16);
    assert.equal(new Set(first.map(c=>c.id)).size,16);
    for(const c of first)assert.equal(await claim(c.id),'new_contact');
    assert.equal(await scalar(`select count(*)::int from lead_routing.audit where conversation=any($1::bigint[]) and decision='assign'
      and agency='mahmuda' and staff is not null`,[first.map(c=>c.id)]),16);
    assert.equal(await scalar('select count(*)::int from lead_routing.outbox where conversation=any($1::bigint[])',[first.map(c=>c.id)]),16);
    // Other agencies are receiving with eligible Staff in this fixture. None of them received a default inquiry.
    assert.equal(await scalar("select count(*)::int from lead_routing.conversation where agency is not null and agency<>'mahmuda'"),0);
    assert.equal(await scalar('select last_agency from lead_routing.cursor where account=$1',[account]),null);
  });

  let thawabet;
  await t.test('an explicit agency selection goes to that agency; an unspecified catalogue selection goes to MAHMUDA',async()=>{
    const chosen=peer();
    assert.equal(await dispatch(chosen,'wamid.fixture.explicit.thawabet',catalogue+'thawabet'),'central');
    thawabet={from:chosen,...await owner('wamid.fixture.explicit.thawabet')};
    assert.deepEqual([thawabet.kind,thawabet.agency,thawabet.staff,thawabet.preferred_agency],['inquiry','thawabet','107','thawabet']);
    assert.equal(await claim(thawabet.id),null);
    const open=peer();
    assert.equal(await dispatch(open,'wamid.fixture.catalogue.open',catalogue+'-'),'central');
    const routed=await owner('wamid.fixture.catalogue.open');
    // AL ISLAH is first in the hosted rotation and offers the same job; the default agency still owns it.
    assert.deepEqual([routed.kind,routed.agency,routed.campaign,routed.preferred_agency],['inquiry','mahmuda','marketplace',null]);
    assert.equal(await claim(routed.id),'allocator');
    assert.equal(await dispatch(open,'wamid.fixture.catalogue.repeat',catalogue+'-'),'central');
    assert.equal((await owner('wamid.fixture.catalogue.repeat')).id,routed.id);
    // Neither a chosen agency nor the default agency advances the hosted cross-agency rotation.
    assert.equal(await scalar('select last_agency from lead_routing.cursor where account=$1',[account]),null);
  });

  await t.test('a customer who names another agency in their own words is never defaulted to MAHMUDA',async()=>{
    // The hosted intake keeps this customer: nothing is claimed and the scheduled recovery leaves it alone.
    assert.equal(await dispatch(peer(),'wamid.fixture.named.plain','I prefer Thawabet for Malaysia'),'central');
    const held=await owner('wamid.fixture.named.plain');
    assert.deepEqual([held.kind,held.agency,held.staff],['clarification',null,null]);
    assert.equal(await claim(held.id),null);
    assert.deepEqual(await scalar('select lead_routing.central_default_recover()'),{assigned:0,waiting:0,failed:0,adopted:0,merged:0});
    assert.equal((await owner('wamid.fixture.named.plain')).kind,'clarification');
    // Asking for that agency's Staff reaches that agency through the hosted handover, as before this package.
    assert.equal(await dispatch(peer(),'wamid.fixture.named.staff','I want to talk to Thawabet staff'),'central');
    const routed=await owner('wamid.fixture.named.staff');
    assert.deepEqual([routed.kind,routed.agency,routed.preferred_agency,routed.staff,routed.campaign],['inquiry','thawabet','thawabet','107','marketplace-human']);
    assert.equal(await claim(routed.id),null);
    // Naming the default agency itself is an ordinary first contact.
    assert.equal(await dispatch(peer(),'wamid.fixture.named.default','আমি মাহমুদা গ্লোবাল এর সাথে কথা বলতে চাই'),'central');
    const own=await owner('wamid.fixture.named.default');
    assert.deepEqual([own.kind,own.agency,own.campaign,own.staff!==null],['inquiry','mahmuda','central-default',true]);
  });

  await t.test('voice notes, photos, forwarded text and unmapped ad clicks from a new customer are routed, not held',async()=>{
    const cases=[
      ['image',{type:'image',text:'[image]',media:{id:'fixture-media-1',mime_type:'image/jpeg'}}],
      ['voice',{type:'audio',text:'[audio]',media:{id:'fixture-media-2',mime_type:'audio/ogg',voice:true}}],
      ['forwarded',{type:'text',text:'Is this job real?',routing:{uncertain:true}}],
      ['ad',{type:'text',text:'I want details',routing:{source:'120200000000001',click:'fixture-click'}}],
    ];
    for(const [name,content] of cases){
      const event='wamid.fixture.first.'+name;
      assert.equal(await dispatch(peer(),event,content),'central');
      const c=await owner(event);
      assert.deepEqual([c.kind,c.agency,c.campaign,c.staff!==null],['inquiry','mahmuda','central-default',true],name);
    }
    // The ad click stays on the stored message as attribution.
    assert.equal(await scalar("select content#>>'{routing,source}' from lead_routing.message where provider_event='wamid.fixture.first.ad'"),'120200000000001');
    await db.exec("update lead_routing.central_default_route set unmapped_ads=false");
    assert.equal(await dispatch(peer(),'wamid.fixture.first.ad-held',{type:'text',text:'Another ad',routing:{source:'120200000000002'}}),'central');
    assert.deepEqual((({kind,agency,pending_reason})=>[kind,agency,pending_reason])(await owner('wamid.fixture.first.ad-held')),
      ['clarification',null,'unconfirmed_campaign_or_preference']);
    await db.exec("update lead_routing.central_default_route set unmapped_ads=true");
    // Once unmapped ad clicks are allowed again, the scheduled recovery gives the held contact its owner.
    assert.deepEqual(await scalar('select lead_routing.central_default_recover()'),{assigned:0,waiting:0,failed:0,adopted:1,merged:0});
    assert.deepEqual((({kind,agency,staff})=>[kind,agency,staff!==null])(await owner('wamid.fixture.first.ad-held')),['inquiry','mahmuda',true]);
  });

  await t.test('a quote of an unknown message, an unknown typed reference and a lone STOP request stay out of default routing',async()=>{
    assert.equal(await dispatch(peer(),'wamid.fixture.review.quote',{type:'text',text:'About this',routing:{replyTo:'wamid.fixture.never-seen'}}),'central');
    assert.deepEqual((({kind,agency,pending_reason})=>[kind,agency,pending_reason])(await owner('wamid.fixture.review.quote')),
      ['clarification',null,'unconfirmed_reply_context']);
    assert.equal(await dispatch(peer(),'wamid.fixture.review.reference','Inquiry #99999999 status'),'central');
    assert.deepEqual((({kind,agency})=>[kind,agency])(await owner('wamid.fixture.review.reference')),['clarification',null]);
    const stopped=peer();
    assert.equal(await dispatch(stopped,'wamid.fixture.review.stop','Please stop messaging me'),'central');
    assert.deepEqual((({kind,agency})=>[kind,agency])(await owner('wamid.fixture.review.stop')),['clarification',null]);
    assert.equal(await scalar(`select s.opted_out from lead_routing.marketplace_consent s join lead_routing.peer_lane l using(account,peer_key)
      where l.recipient=$1`,[stopped]),true);
  });

  await t.test('every later message of an owned inquiry stays with the same agency and Staff',async()=>{
    const mine=first[0];
    const followups=[
      ['text','More details please'],
      ['voice',{type:'audio',text:'[audio]',media:{id:'fixture-media-3',mime_type:'audio/ogg',voice:true}}],
      ['document',{type:'document',text:'passport.pdf',media:{id:'fixture-media-4',mime_type:'application/pdf',filename:'passport.pdf'}}],
      ['forwarded',{type:'text',text:'A forwarded notice',routing:{uncertain:true}}],
      ['reaction',{type:'reaction',text:'👍',routing:{replyTo:'wamid.fixture.not-recorded'}}],
      ['own-quote',{type:'text',text:'About my first message',routing:{replyTo:mine.event}}],
      ['ad',{type:'text',text:'I also saw this ad',routing:{source:'120200000000003'}}],
    ];
    for(const [name,content] of followups){
      const event='wamid.fixture.follow.'+name;
      assert.equal(await dispatch(mine.from,event,content),'central');
      const c=await owner(event);
      assert.deepEqual([c.id,c.agency,c.staff,c.version],[mine.id,'mahmuda',mine.staff,'1'],name);
    }
    assert.equal(await holds(mine.from),0);
    assert.deepEqual(await scalar('select lead_routing.reply_inbox_routes($1)',[mine.id]),['whatsapp']);
    assert.equal(await scalar("select count(*)::int from lead_routing.audit where conversation=$1 and decision='assign'",[mine.id]),1);
    // A quote that points outside this inquiry is still reviewed by a person and never guessed.
    assert.equal(await dispatch(mine.from,'wamid.fixture.follow.foreign-quote',{type:'text',text:'And this one?',routing:{replyTo:first[1].event}}),'central');
    const review=await owner('wamid.fixture.follow.foreign-quote');
    assert.deepEqual([review.kind,review.agency,review.pending_reason],['clarification',null,'unconfirmed_reply_context']);
    assert.notEqual(review.id,mine.id);
  });

  await t.test('another agency keeps its inquiry: nothing is moved to MAHMUDA',async()=>{
    assert.equal(await dispatch(thawabet.from,'wamid.fixture.other.text','A question for my agency'),'central');
    assert.deepEqual((({id,agency,staff})=>[id,agency,staff])(await owner('wamid.fixture.other.text')),[thawabet.id,'thawabet','107']);
    // The hosted rule for another agency's media is untouched: it is held, and it is not adopted by the default route.
    assert.equal(await dispatch(thawabet.from,'wamid.fixture.other.voice',{type:'audio',text:'[audio]',media:{id:'fixture-media-5'}}),'central');
    const held=await owner('wamid.fixture.other.voice');
    assert.deepEqual([held.kind,held.agency],['clarification',null]);
    assert.deepEqual(await scalar('select lead_routing.central_default_recover()'),{assigned:0,waiting:0,failed:0,adopted:0,merged:0});
    assert.equal((await owner('wamid.fixture.other.voice')).kind,'clarification');
    assert.equal(await scalar(`select count(*)::int from lead_routing.central_default_inquiry d join lead_routing.conversation c on c.id=d.conversation
      where c.agency is distinct from 'mahmuda'`),0);
    assert.deepEqual((({agency,staff,version})=>[agency,staff,version])((await rows('select agency,staff,version::text from lead_routing.conversation where id=$1',[thawabet.id]))[0]),
      ['thawabet','107','1']);
  });

  await t.test('a second inquiry is a separate lead; two open inquiries are never guessed between',async()=>{
    const mine=first[2];
    // The first catalogue selection names the job of the lead the customer already has. It is the same lead.
    assert.equal(await dispatch(mine.from,'wamid.fixture.second.same',catalogue+'mahmuda'),'central');
    const same=await owner('wamid.fixture.second.same');
    assert.deepEqual([same.id,same.staff,same.version,same.preferred_agency],[mine.id,mine.staff,'1','mahmuda']);
    // A different job is a new inquiry with its own owner.
    const other=(await rows(`select s.country,s.work,s.id from lead_routing.published_services s
      where (s.country,s.work)<>('malaysia','factory-worker') order by s.id limit 1`))[0];
    assert.ok(other,'fixture offers a second job');
    assert.equal(await dispatch(mine.from,'wamid.fixture.second.catalogue',`PL-INQUIRY ${other.country} ${other.work} ${other.id} -`),'central');
    const second=await owner('wamid.fixture.second.catalogue');
    assert.notEqual(second.id,mine.id);
    assert.deepEqual([second.kind,second.agency,second.preferred_agency,second.staff!==null],['inquiry','mahmuda',null,true]);
    assert.equal(await dispatch(mine.from,'wamid.fixture.second.ambiguous','Which one did you mean?'),'central');
    const review=await owner('wamid.fixture.second.ambiguous');
    assert.deepEqual([review.kind,review.agency],['clarification',null]);
    // After an inquiry is closed, the same customer's next message opens a new lead with the next Staff in rotation.
    const closed=first[3];
    await db.query('update lead_routing.conversation set closed_at=clock_timestamp() where id=$1',[closed.id]);
    assert.equal(await dispatch(closed.from,'wamid.fixture.second.after-close','I have a new question'),'central');
    const reopened=await owner('wamid.fixture.second.after-close');
    assert.notEqual(reopened.id,closed.id);
    assert.deepEqual([reopened.kind,reopened.agency,reopened.staff!==null],['inquiry','mahmuda',true]);
    assert.deepEqual((await rows('select agency,staff,closed_at is not null as closed from lead_routing.conversation where id=$1',[closed.id]))[0],
      {agency:'mahmuda',staff:closed.staff,closed:true});
  });

  await t.test('a redelivered or concurrent duplicate webhook never creates a second lead or owner',async()=>{
    const from=peer(),event='wamid.fixture.duplicate',when=at(),text='Duplicate delivery';
    assert.equal(await dispatch(from,event,text,when),'central');
    const original=await owner(event);
    for(let i=0;i<3;i++)assert.equal(await dispatch(from,event,text,when),'central');
    assert.deepEqual(await owner(event),original);
    assert.equal(await scalar('select count(*)::int from lead_routing.conversation where origin_event=$1',[event]),1);
    assert.equal(await scalar('select count(*)::int from lead_routing.message where provider_event=$1',[event]),1);
    await assert.rejects(dispatch(from,event,'Changed text',when),e=>e.code==='23505');
    assert.deepEqual(await owner(event),original);
    // Two backend sessions receive the same signed message for a brand-new customer at once.
    const racing=peer(),raced='wamid.fixture.duplicate.race',stamp=at(),second=await db.connect();
    try{
      const sql='select public.app_marketplace_wa_dispatch($1,$2,$3,$4,$5,null) as lane',args=[account,raced,racing,stamp,{type:'text',text:'Racing delivery'}];
      const arrivals=await Promise.all([db.query(sql,args),second.query(sql,args)]);
      assert.deepEqual(arrivals.map(r=>r.rows[0].lane),['central','central']);
    }finally{await second.end();}
    assert.equal(await scalar('select count(*)::int from lead_routing.conversation where origin_event=$1',[raced]),1);
    assert.equal(await scalar("select count(*)::int from lead_routing.audit a join lead_routing.event e on e.conversation=a.conversation where e.provider_event=$1 and a.decision='assign'",[raced]),1);
  });

  await t.test('24 customers arriving at the same moment are shared evenly, one owner each',async()=>{
    const sessions=await Promise.all(Array.from({length:24},()=>db.connect()));
    const before=await scalar("select coalesce(jsonb_object_agg(staff,n),'{}') from (select staff,count(*) n from lead_routing.conversation where agency='mahmuda' group by 1) x");
    try{
      const arrivals=sessions.map((session,i)=>session.query('select public.app_marketplace_wa_dispatch($1,$2,$3,$4,$5,null) as lane',
        [account,'wamid.fixture.parallel.'+i,peer(),at(),{type:'text',text:'Parallel customer '+i}]));
      assert.ok((await Promise.all(arrivals)).every(r=>r.rows[0].lane==='central'));
    }finally{await Promise.all(sessions.map(s=>s.end()));}
    const made=await rows(`select c.id,c.agency,c.staff,c.version::text from lead_routing.conversation c where c.origin_event like 'wamid.fixture.parallel.%'`);
    assert.equal(made.length,24);
    assert.ok(made.every(c=>c.agency==='mahmuda'&&c.staff!==null&&c.version==='1'));
    const after=await scalar("select jsonb_object_agg(staff,n) from (select staff,count(*) n from lead_routing.conversation where agency='mahmuda' group by 1) x");
    for(const id of roster)assert.equal(after[id]-(before[id]??0),3,'Staff '+id);
    assert.equal(await scalar(`select count(*)::int from (select conversation from lead_routing.audit where decision='assign' group by 1 having count(*)>1) x`),0);
  });

  const sender=hostedMahmudaSender(db);
  const text='Synthetic Staff answer';
  const prepare=(c,key)=>scalar('select public.app_marketplace_prepare_inbox_reply($1,$2,$3,$4,$5,false)',['mahmuda',c.id,c.version,key,text]);
  const chats=(scope='staff',q='')=>scalar('select public.app_mahmuda_assigned_chats($1,$2,false,false,null,null)',[scope,q]);
  const detail=id=>scalar("select public.app_marketplace_inbox_detail('mahmuda','staff',$1)",[id]);
  const denied=e=>e.code==='42501';

  await t.test('the assigned Staff sees the inquiry in main CHATS with history, unread count and a live revision signal',async()=>{
    const mine=first[4],ownerSubject=staffSubjects[mine.staff],otherSubject=staffSubjects[first[5].staff];
    const revision=()=>scalar("select revision from public.communication_inbox_revision where (agency,staff)=('mahmuda',$1)",[mine.staff]);
    const seen=await revision();assert.ok(seen>=1);
    assert.equal(await dispatch(mine.from,'wamid.fixture.inbox.next','A second message'),'central');
    assert.ok(await revision()>seen);
    await actor('authenticated',ownerSubject);
    const page=await chats('staff','Customer question 4');
    assert.deepEqual(page.rows.map(r=>[r.id,r.staff,r.unread]),[[mine.id,mine.staff,2]]);
    const opened=await detail(mine.id);
    assert.equal(opened.messages.filter(m=>m.provider_event===mine.event&&m.body==='Customer question 4').length,1);
    assert.deepEqual(opened.replyRoutes,['whatsapp']);
    // Another MAHMUDA Staff member and another agency cannot find it.
    await actor('authenticated',otherSubject);
    assert.equal((await chats('staff','Customer question 4')).total,0);
    await assert.rejects(detail(mine.id),denied);
    await actor('authenticated',subjects.thawabet);
    await assert.rejects(chats(),denied);await assert.rejects(detail(mine.id),denied);
    await actor();
    assert.deepEqual((({receive,persist,deduplicate,route,assign,inbox,agency,staff})=>({receive,persist,deduplicate,route,assign,inbox,agency,staff}))
      (await scalar('select lead_routing.central_default_trace($1)',[mine.event])),
      {receive:'received',persist:'stored',deduplicate:'single_record',route:'default_agency',assign:'assigned',inbox:'visible_to_owner',agency:'mahmuda',staff:mine.staff});
  });

  await t.test('the Staff reply leaves from the Central number once, inside the 24-hour window only',async()=>{
    const mine=first[5],ownerSubject=staffSubjects[mine.staff],key=randomUUID();
    await actor('authenticated',ownerSubject);assert.equal(await prepare(mine,key),'queued');
    await actor();
    assert.notEqual((await sender.post(mine.id,key,staffSubjects[first[6].staff])).status,200);
    assert.equal(sender.graph.length,0);
    for(let i=0;i<2;i++){
      const response=await sender.post(mine.id,key,ownerSubject);
      assert.deepEqual([response.status,await response.json(),sender.errors],[200,{state:'accepted'},[]]);
    }
    assert.deepEqual(sender.graph,[{peer:mine.from,key,provider:'wamid.fixture.'+key,sender:account}]);
    await actor();
    // A customer quote of that Staff reply stays in the same inquiry.
    assert.equal(await dispatch(mine.from,'wamid.fixture.reply.quote',{type:'text',text:'Thanks',routing:{replyTo:'wamid.fixture.'+key}}),'central');
    assert.equal((await owner('wamid.fixture.reply.quote')).id,mine.id);
    // 25 hours after the customer's last message a free-text reply is refused.
    const old=peer(),aged='wamid.fixture.reply.aged';
    assert.equal(await dispatch(old,aged,'An old question',new Date(Date.now()-25*60*60*1000)),'central');
    const late=await owner(aged);
    assert.deepEqual([late.agency,late.staff!==null],['mahmuda',true]);
    await actor('authenticated',staffSubjects[late.staff]);
    assert.deepEqual((await detail(late.id)).replyRoutes,[]);
    await assert.rejects(prepare(late,randomUUID()),e=>e.message==='REPLY_ROUTE_UNAVAILABLE');
    await actor();
    assert.equal(sender.graph.length,1);
  });

  await t.test('STOP blocks the reply, START reopens it, and the inquiry keeps its owner throughout',async()=>{
    const mine=first[6],ownerSubject=staffSubjects[mine.staff];
    assert.equal(await dispatch(mine.from,'wamid.fixture.stop','STOP'),'central');
    await actor('authenticated',ownerSubject);
    await assert.rejects(prepare(mine,randomUUID()),e=>e.message==='CUSTOMER_CONTACT_STOPPED');
    assert.deepEqual((await detail(mine.id)).replyRoutes,[]);
    await actor();
    assert.equal(await dispatch(mine.from,'wamid.fixture.start','START',new Date(Date.now()-2000)),'central');
    assert.equal(await dispatch(mine.from,'wamid.fixture.after-start','Please continue',new Date(Date.now()-1000)),'central');
    assert.deepEqual((({id,staff})=>[id,staff])(await owner('wamid.fixture.after-start')),[mine.id,mine.staff]);
    await actor('authenticated',ownerSubject);
    assert.equal(await prepare(mine,randomUUID()),'queued');
    await actor();
  });

  await t.test('access ends when the owner loses Staff membership, and the trace reports it',async()=>{
    const mine=first[7],ownerSubject=staffSubjects[mine.staff];
    await actor('authenticated',ownerSubject);assert.ok((await chats()).rows.some(r=>r.id===mine.id));
    await actor();await db.query('update mahmuda_private.memberships set active=false where auth_user_id=$1',[ownerSubject]);
    await actor('authenticated',ownerSubject);
    await assert.rejects(chats(),denied);await assert.rejects(detail(mine.id),denied);
    await actor();
    assert.equal((await scalar('select lead_routing.central_default_trace($1)',[mine.event])).inbox,'owner_access_unavailable');
    // The next new customer is not given to a member who can no longer open the Inbox.
    for(let i=0;i<8;i++){
      const event='wamid.fixture.revoked.'+i;
      assert.equal(await dispatch(peer(),event,'Customer after revocation '+i),'central');
      assert.notEqual((await owner(event)).staff,mine.staff);
    }
    await db.query('update mahmuda_private.memberships set active=true where auth_user_id=$1',[ownerSubject]);
  });

  await t.test('the signed Central webhook delivers the same result end to end',async()=>{
    const webhook=hostedMahmudaWebhook(db);
    const from=peer(),event='wamid.fixture.webhook.text';
    assert.equal((await webhook.postMessage(from,'wamid.fixture.webhook.unsigned','Unsigned',{signature:false})).status,401);
    assert.equal(await owner('wamid.fixture.webhook.unsigned'),undefined);
    assert.equal((await webhook.postMessage(from,event,'Hello from the webhook')).status,200);
    await actor();
    const routed=await owner(event);
    assert.deepEqual([routed.kind,routed.agency,routed.staff!==null,routed.campaign],['inquiry','mahmuda',true,'central-default']);
    assert.equal((await webhook.postMessage(from,event,'Hello from the webhook')).status,200);
    await actor();assert.deepEqual(await owner(event),routed);
    const photo='wamid.fixture.webhook.photo';
    assert.equal((await webhook.postMessage(from,photo,'',{message:{type:'image',image:{id:'fixture-media-6',mime_type:'image/jpeg'}}})).status,200);
    await actor();assert.equal((await owner(photo)).id,routed.id);
    const ad=peer(),clicked='wamid.fixture.webhook.ad';
    assert.equal((await webhook.postMessage(ad,clicked,'I saw the advert',{message:{referral:{source_type:'ad',source_id:'120200000000009',ctwa_clid:'fixture-click-9'}}})).status,200);
    await actor();
    assert.deepEqual((({kind,agency,campaign})=>[kind,agency,campaign])(await owner(clicked)),['inquiry','mahmuda','central-default']);
    // A customer with an earlier Central CRM chat keeps that route: the hosted legacy handler receives the message.
    const legacy=peer(),old='wamid.fixture.webhook.legacy';
    await db.query('insert into public.whatsapp_conversations(id,phone_number,last_customer_account_id) values($1,$2,$3)',[randomUUID(),legacy,account]);
    assert.equal((await webhook.postMessage(legacy,old,'An earlier CRM customer')).status,200);
    await actor();
    assert.ok(webhook.legacyEvents.includes(old));assert.equal(await owner(old),undefined);
    assert.deepEqual(webhook.errors,[]);
  });

  await t.test('a customer with an earlier Central CRM chat keeps the hosted legacy routes',async()=>{
    const legacy=peer();
    await db.query('insert into public.whatsapp_conversations(id,phone_number,last_customer_account_id) values($1,$2,$3)',[randomUUID(),legacy,account]);
    // Ordinary text stays with the historical CRM. It is not stored, claimed or assigned by Central routing.
    assert.equal(await dispatch(legacy,'wamid.fixture.legacy.plain','A question in my old chat'),'legacy');
    assert.equal(await owner('wamid.fixture.legacy.plain'),undefined);
    assert.equal(await scalar('select lane from lead_routing.peer_lane where account=$1 and recipient=$2',[account,legacy]),'legacy');
    // The reviewed explicit MAHMUDA selection still opens its own inquiry, owned through the chosen agency and not the default claim.
    assert.equal(await dispatch(legacy,'wamid.fixture.legacy.marker',catalogue+'mahmuda'),'central');
    const chosen=await owner('wamid.fixture.legacy.marker');
    assert.deepEqual([chosen.kind,chosen.agency,chosen.preferred_agency,chosen.campaign,chosen.staff!==null],['inquiry','mahmuda','mahmuda','marketplace',true]);
    assert.equal(await claim(chosen.id),null);
    assert.equal(await scalar('select count(*)::int from lead_routing.mahmuda_legacy_inquiry where conversation=$1',[chosen.id]),1);
    // An unspecified catalogue selection from this customer is not taken out of the historical CRM either.
    assert.equal(await dispatch(legacy,'wamid.fixture.legacy.open',catalogue+'-'),'legacy');
    assert.equal(await owner('wamid.fixture.legacy.open'),undefined);
    assert.deepEqual(await scalar('select lead_routing.central_default_recover()'),{assigned:0,waiting:0,failed:0,adopted:0,merged:0});
  });

  await t.test('the site’s own WhatsApp message without an agency is an ordinary first contact',async()=>{
    const site=await readFile(new URL('../../src/components/market/SupportContact.tsx',import.meta.url),'utf8');
    const en=agency=>['Hello PROBASH LINK, I would like information about working abroad.','Country: Not selected','Work: Not selected',
      'Preferred agency: '+agency,'Please let me know the next steps.'].join('\n');
    const bn=['PROBASH LINK, বিদেশে কাজের বিষয়ে তথ্য জানতে চাই।','দেশ: নির্বাচন করা হয়নি','কাজের ধরন: নির্বাচন করা হয়নি',
      'পছন্দের এজেন্সি: পছন্দ নির্দিষ্ট করিনি','অনুগ্রহ করে পরবর্তী ধাপ জানাবেন।'].join('\n');
    for(const line of [...en('No preference').split('\n'),...bn.split('\n')])
      for(const part of line.split(': '))assert.ok(site.normalize('NFC').includes("'"+part.normalize('NFC')+"'"),'site text: '+part);
    for(const [name,text] of [['en',en('No preference')],['bn',bn],['default',en('MAHMUDA GLOBAL')]]){
      const event='wamid.fixture.site.'+name;
      assert.equal(await dispatch(peer(),event,text),'central');
      const c=await owner(event);
      assert.deepEqual([c.kind,c.agency,c.campaign,c.staff!==null],['inquiry','mahmuda','central-default',true],name);
    }
    // The same message from a customer MAHMUDA already serves stays in that lead.
    assert.equal(await dispatch(first[10].from,'wamid.fixture.site.existing',en('No preference')),'central');
    assert.equal((await owner('wamid.fixture.site.existing')).id,first[10].id);
    // Another agency on that line, or one the catalogue does not list, is the customer's own choice: a person reviews it.
    for(const [name,agency] of [['other','Thawabet International'],['unlisted','Unavailable in the catalogue']]){
      const event='wamid.fixture.site.'+name;
      assert.equal(await dispatch(peer(),event,en(agency)),'central');
      const c=await owner(event);
      assert.deepEqual([c.kind,c.agency,await claim(c.id)],['clarification',null,null],name);
    }
    assert.deepEqual(await scalar('select lead_routing.central_default_recover()'),{assigned:0,waiting:0,failed:0,adopted:0,merged:0});
  });

  await t.test('another agency named in a short, inflected or refused form is never defaulted',async()=>{
    // "S R P" is a form the hosted intake does not recognise: its own allocation stays as it was, without the default claim.
    for(const [name,text] of [['inflected','আমি থাওয়াবেতের মাধ্যমে যেতে চাই'],['bare','Ayman e jete chai'],['spaced','S R P er visa lagbe'],
      ['licence','RL 1628 এর মাধ্যমে সৌদি যেতে চাই'],['refused','I do not want Mahmuda, change it']]){
      const event='wamid.fixture.name.'+name;
      assert.equal(await dispatch(peer(),event,text),'central');
      const c=await owner(event);
      assert.equal(await claim(c.id),null,name);
      assert.notEqual(c.campaign,'central-default',name);
    }
    assert.equal(await scalar("select lead_routing.central_default_names_other('আমি মাহমুদার সাথে কথা বলতে চাই','mahmuda')"),false);
    // After a greeting, naming another agency releases an unanswered first-contact lead to the hosted path.
    const greets=peer();
    assert.equal(await dispatch(greets,'wamid.fixture.name.greet','আসসালামু আলাইকুম'),'central');
    const greeted=await owner('wamid.fixture.name.greet');
    assert.deepEqual([greeted.kind,greeted.agency],['inquiry','mahmuda']);
    assert.equal(await dispatch(greets,'wamid.fixture.name.then','আমি আল ইসলাহ এর মাধ্যমে সৌদি যেতে চাই'),'central');
    const then=await owner('wamid.fixture.name.then');
    assert.deepEqual([then.kind,then.agency,(await owner('wamid.fixture.name.greet')).open],['clarification',null,false]);
    assert.equal(await scalar("select count(*)::int from lead_routing.audit where conversation=$1 and decision='central_default_superseded_by_selection'",[greeted.id]),1);
    // An answered lead keeps the message and only records that another agency was named.
    const answered=first[11];
    await db.query(`insert into lead_routing.marketplace_staff_reply(request_id,conversation,agency,staff,subject,version,body)
      values(gen_random_uuid(),$1,'mahmuda',$2,$3,1,'Synthetic Staff answer')`,[answered.id,answered.staff,staffSubjects[answered.staff]]);
    assert.equal(await dispatch(answered.from,'wamid.fixture.name.answered','Thawabet er khobor ki?'),'central');
    assert.equal((await owner('wamid.fixture.name.answered')).id,answered.id);
    assert.equal(await scalar("select count(*)::int from lead_routing.audit where conversation=$1 and decision='central_default_other_agency_named'",[answered.id]),1);
    assert.equal(await scalar("select lead_routing.central_default_names_other('থাওয়াবেটে যাব','mahmuda')"),true);
  });

  await t.test('a click on a mapped advert and an agency the assistant recorded keep their reviewed path',async()=>{
    await db.query(`insert into lead_routing.intake_choice(id,campaign,topic,ad_id,customer_text,preferred_agency,consent_only,enabled)
      values(gen_random_uuid(),'fixture-campaign','Fixture campaign','120200000000777','Approved advert text','thawabet',false,true)`);
    assert.equal(await dispatch(peer(),'wamid.fixture.mapped.ad',{type:'text',text:'I changed the advert text',routing:{source:'120200000000777'}}),'central');
    const mapped=await owner('wamid.fixture.mapped.ad');
    assert.equal(await claim(mapped.id),null);
    assert.notEqual(mapped.campaign,'central-default');
    // A first contact held during a pause, in which the assistant then recorded another agency.
    await db.exec("update lead_routing.central_default_route set enabled=false");
    const from=peer();
    assert.equal(await dispatch(from,'wamid.fixture.recorded','Hello there'),'central');
    const held=await owner('wamid.fixture.recorded');
    assert.equal(held.kind,'clarification');
    assert.equal(await scalar("update lead_routing.marketplace_triage set intake_agency='thawabet' where conversation=$1 returning 1",[held.id]),1);
    await db.exec("update lead_routing.central_default_route set enabled=true");
    assert.deepEqual(await scalar('select lead_routing.central_default_recover()'),{assigned:0,waiting:0,failed:0,adopted:0,merged:0});
    assert.equal(await dispatch(from,'wamid.fixture.recorded.again','Anyone?'),'central');
    assert.deepEqual([(await owner('wamid.fixture.recorded')).kind,(await owner('wamid.fixture.recorded.again')).agency],['clarification',null]);
    await db.query("update lead_routing.conversation c set closed_at=clock_timestamp() from lead_routing.peer_lane l where (l.account,l.peer_key)=(c.account,c.peer_key) and l.recipient=$1 and c.closed_at is null",[from]);
  });

  await t.test('a message held while another agency served the customer never becomes a MAHMUDA lead',async()=>{
    assert.equal(await dispatch(thawabet.from,'wamid.fixture.history.photo',{type:'image',text:'[image]',media:{id:'fixture-media-7',mime_type:'image/jpeg'}}),'central');
    const held=await owner('wamid.fixture.history.photo');
    assert.equal(held.kind,'clarification');
    await db.query('update lead_routing.conversation set closed_at=clock_timestamp() where id=$1',[thawabet.id]);
    assert.deepEqual(await scalar('select lead_routing.central_default_recover()'),{assigned:0,waiting:0,failed:0,adopted:0,merged:0});
    assert.equal(await dispatch(thawabet.from,'wamid.fixture.history.next','Any other work?'),'central');
    const next=await owner('wamid.fixture.history.next');
    // The old photo stays in review; the new question is held with it until a person decides.
    assert.deepEqual([(await owner('wamid.fixture.history.photo')).kind,next.kind,next.agency],['clarification','clarification',null]);
    assert.equal(await scalar("select lead_routing.central_default_adoptable($1,true,true)",[held.id]),false);
    // A typed reference to the closed THAWABET lead is theirs too.
    assert.equal(await dispatch(peer(),'wamid.fixture.history.typed','Inquiry #'+thawabet.id+' update please'),'central');
    assert.equal(await scalar("select lead_routing.central_default_references_other($1,'mahmuda')",[(await owner('wamid.fixture.history.typed')).id]),false);
    assert.equal(await scalar("select lead_routing.central_default_references_other($1,'mahmuda')",[held.id]),false);
    await db.query('update lead_routing.conversation set closed_at=clock_timestamp() where id=any($1::bigint[])',[[held.id,next.id]]);
  });

  await t.test('a catalogue selection after a first plain message keeps one lead, or follows the customer’s other agency',async()=>{
    const from=peer();
    assert.equal(await dispatch(from,'wamid.fixture.cat.hello','Hello'),'central');
    const lead=await owner('wamid.fixture.cat.hello');
    assert.equal(await dispatch(from,'wamid.fixture.cat.pick',catalogue+'-'),'central');
    const picked=await owner('wamid.fixture.cat.pick');
    assert.deepEqual([picked.id,picked.staff,picked.version,picked.preferred_agency],[lead.id,lead.staff,'1',null]);
    assert.deepEqual((await rows('select country,work,service,requested_agency from lead_routing.marketplace_inquiry where conversation=$1',[lead.id]))[0],
      {country:'malaysia',work:'factory-worker',service:'info-malaysia-factory-worker',requested_agency:null});
    assert.equal(await dispatch(from,'wamid.fixture.cat.repeat',catalogue+'-'),'central');
    assert.equal((await owner('wamid.fixture.cat.repeat')).id,lead.id);
    assert.equal(await dispatch(from,'wamid.fixture.cat.text','Thank you'),'central');
    assert.equal((await owner('wamid.fixture.cat.text')).id,lead.id);
    assert.equal(await scalar('select topic from lead_routing.conversation where id=$1',[lead.id]),'["malaysia", "factory-worker", "info-malaysia-factory-worker"]');
    // The same job for another agency is a change of preference: the hosted rule asks the customer to confirm.
    assert.equal(await dispatch(from,'wamid.fixture.cat.switch',catalogue+'thawabet'),'central');
    const confirm=await owner('wamid.fixture.cat.switch');
    assert.deepEqual([confirm.kind,confirm.pending_reason],['clarification','confirm_new_inquiry_or_change_of_preference']);
    await db.query('update lead_routing.conversation set closed_at=clock_timestamp() where id=$1',[confirm.id]);
    assert.equal(await holds(from),0);
    assert.equal(await scalar(`select count(*)::int from lead_routing.conversation c join lead_routing.peer_lane l using(account,peer_key)
      where l.recipient=$1 and c.closed_at is null`,[from]),1);
    // The customer picks another agency before any Staff member answered: the first-contact lead gives way.
    const moves=peer();
    assert.equal(await dispatch(moves,'wamid.fixture.cat.first','Hi'),'central');
    const untouched=await owner('wamid.fixture.cat.first');
    assert.equal(await dispatch(moves,'wamid.fixture.cat.other',catalogue+'thawabet'),'central');
    const theirs=await owner('wamid.fixture.cat.other');
    assert.deepEqual([theirs.kind,theirs.agency,theirs.preferred_agency],['inquiry','thawabet','thawabet']);
    assert.deepEqual([(await owner('wamid.fixture.cat.first')).open,(await owner('wamid.fixture.cat.first')).agency],[false,'mahmuda']);
    assert.equal(await scalar("select count(*)::int from lead_routing.audit where conversation=$1 and decision='central_default_superseded_by_selection'",[untouched.id]),1);
    assert.equal(await dispatch(moves,'wamid.fixture.cat.other.text','When can I travel?'),'central');
    assert.equal((await owner('wamid.fixture.cat.other.text')).id,theirs.id);
    // A lead a Staff member has already answered is never closed by a later selection.
    const answered=first[5];
    assert.equal(await dispatch(answered.from,'wamid.fixture.cat.answered',catalogue+'thawabet'),'central');
    const kept=(await rows('select agency,staff,closed_at is null as open from lead_routing.conversation where id=$1',[answered.id]))[0];
    assert.deepEqual(kept,{agency:'mahmuda',staff:answered.staff,open:true});
    assert.equal((await owner('wamid.fixture.cat.answered')).agency,'thawabet');
  });

  await t.test('pausing the route returns new customers to the hosted behaviour at once',async()=>{
    await db.exec("update lead_routing.central_default_route set enabled=false");
    assert.equal(await dispatch(peer(),'wamid.fixture.paused','Hello while paused'),'central');
    assert.deepEqual((({kind,agency,pending_reason})=>[kind,agency,pending_reason])(await owner('wamid.fixture.paused')),
      ['clarification',null,'inquiry_context_required']);
    // An owned inquiry keeps receiving its ordinary text through the hosted rule.
    assert.equal(await dispatch(first[8].from,'wamid.fixture.paused.follow','Still here'),'central');
    assert.equal((await owner('wamid.fixture.paused.follow')).id,first[8].id);
    await db.exec("update lead_routing.central_default_route set enabled=true");
  });

  await t.test('removal after use keeps every owner, returns waiting claims to the hosted rules and restores the hosted definitions',async()=>{
    await db.exec("update lead_routing.staff set available=false where agency='mahmuda'");
    const waitingPeer=peer(),chosePeer=peer(),voicePeer=peer();
    assert.equal(await dispatch(waitingPeer,'wamid.fixture.waiting','Nobody is on duty'),'central');
    assert.equal(await dispatch(chosePeer,'wamid.fixture.waiting.hello','Hello'),'central');
    assert.equal(await dispatch(chosePeer,'wamid.fixture.waiting.pick',catalogue+'-'),'central');
    assert.equal(await dispatch(voicePeer,'wamid.fixture.waiting.voice',{type:'audio',text:'[audio]',media:{id:'fixture-media-9',mime_type:'audio/ogg',voice:true}}),'central');
    const waiting=await owner('wamid.fixture.waiting');
    assert.deepEqual([waiting.kind,waiting.agency,waiting.staff,waiting.pending_reason],['inquiry',null,null,'no_eligible_campaign_staff']);
    assert.equal((await owner('wamid.fixture.waiting.pick')).id,(await owner('wamid.fixture.waiting.hello')).id);
    assert.equal(await scalar("select count(*)::int from lead_routing.marketplace_triage where conversation=$1 and disposition='handover'",[(await owner('wamid.fixture.waiting.voice')).id]),1);
    await db.exec("update lead_routing.staff set available=true where agency='mahmuda'");
    const owned=await scalar("select jsonb_agg(jsonb_build_array(c.id,c.agency,c.staff,c.version) order by c.id) from lead_routing.conversation c where c.staff is not null");
    const claimed=await scalar('select count(*)::int from lead_routing.central_default_inquiry d join lead_routing.conversation c on c.id=d.conversation where c.staff is not null');
    await db.exec(await packageFile('05-rollback'));
    assert.deepEqual(await hostedDigests(db),hostedDefinitions);
    assert.deepEqual(await schedules(),jobs);
    assert.equal(await scalar("select count(*)::int from pg_proc where proname like 'app_central_default%'"),0);
    // Every earlier owner is unchanged; the waiting claims are gone from the ledger.
    assert.deepEqual(await scalar(`select jsonb_agg(jsonb_build_array(c.id,c.agency,c.staff,c.version) order by c.id) from lead_routing.conversation c
      where c.staff is not null and c.id=any(select (x->>0)::bigint from jsonb_array_elements($1::jsonb) x)`,[JSON.stringify(owned)]),owned);
    assert.equal(await scalar('select count(*)::int from lead_routing.central_default_inquiry'),claimed);
    // A plain first contact returns to the reviewed hold.
    assert.deepEqual((({kind,agency,campaign,pending_reason})=>[kind,agency,campaign,pending_reason])(await owner('wamid.fixture.waiting')),
      ['clarification',null,null,'inquiry_context_required']);
    // A catalogue selection and a request passed to a person become the hosted inquiries, allocated by the hosted rules.
    const chose=await owner('wamid.fixture.waiting.pick'),voice=await owner('wamid.fixture.waiting.voice');
    assert.deepEqual([chose.kind,chose.campaign,chose.staff!==null],['inquiry','marketplace',true]);
    // The hosted intake holds a voice note; it is not handed to the cross-agency rotation.
    assert.deepEqual([voice.kind,voice.agency,voice.pending_reason],['clarification',null,'inquiry_context_required']);
    assert.equal(await scalar("select count(*)::int from lead_routing.audit where conversation=$1 and decision='customer_requested_human_routing'",[voice.id]),0);
    // The owner still reads and answers an inquiry that was assigned before the removal.
    const mine=first[9];
    await actor('authenticated',staffSubjects[mine.staff]);
    assert.ok((await chats()).rows.some(r=>r.id===mine.id));
    assert.equal(await prepare(mine,randomUUID()),'queued');
    await actor();
    assert.equal(await dispatch(peer(),'wamid.fixture.after-removal','Hello after removal'),'central');
    assert.deepEqual((({kind,agency})=>[kind,agency])(await owner('wamid.fixture.after-removal')),['clarification',null]);
    // The helpers are removed separately; the ledgers of owned inquiries stay and do not block a later reviewed installation.
    await db.exec(await packageFile('07-remove'));
    assert.equal(await scalar("select count(*)::int from pg_proc where proname like '%central_default%'"),0);
    assert.equal(await scalar('select count(*)::int from lead_routing.central_default_inquiry'),claimed);
    for(const name of ['01-preflight','02-install','03-postcheck'])await db.exec(await packageFile(name));
    assert.equal(await scalar('select lead_routing.central_default_agency($1)',[account]),null);
    // Activating again opens a new window: nothing held while the package was removed is swept in.
    const gap=await scalar("select count(*)::int from lead_routing.conversation where closed_at is null and kind='clarification' and pending_reason='inquiry_context_required'");
    assert.ok(gap>0);
    await db.exec(await packageFile('04-activate'));
    assert.deepEqual(await scalar('select lead_routing.central_default_recover()'),{assigned:0,waiting:0,failed:0,adopted:0,merged:0});
    assert.equal(await scalar("select count(*)::int from lead_routing.conversation where closed_at is null and kind='clarification' and pending_reason='inquiry_context_required'"),gap);
  });
});
