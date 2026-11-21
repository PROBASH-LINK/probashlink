import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {setup} from './central-marketplace-fixture.mjs';
import {setupInformationDirectory} from './information-routing-fixture.mjs';
import {classifyInterest} from '../../supabase/functions/marketplace-channel/marketplace-agent.ts';
import {intakeEvidence} from '../../supabase/functions/marketplace-channel/marketplace-interest.ts';

const file = f=>readFile(new URL('../../'+f,import.meta.url),'utf8');
const directory='supabase/migrations/';
const install=await file(directory+'20261120112246_marketplace_grounded_intake.sql');
const country='malaysia',work='factory-worker',acct='1316430438228100';
test('unverified employment details require staff even with an exact published topic and an untrusted model',async()=>{
 const offers=[{service:'topic',country,work,bn:'কারখানা',en:'Factory',name:'Thawabet',agency:'thawabet'}];
 for(const text of ['Malaysia factory positions available?','How long does Malaysia factory processing take?',
   'Is this Malaysia factory hiring for 1,000 MYR?','মালয়েশিয়া কারখানা কতদিন লাগবে?','মালয়েশিয়া কারখানা এখন শূন্যপদ আছে?',
   'What is the licence status for this Malaysia factory?']){
   const proposal=await classifyInterest({offers,text,disposition:'clarification'},'fixture',()=>assert.fail('sensitive text must not go to the model'));
   assert.equal(proposal.p_choice,'handover',text);
 }
});

test('actual leased Central jobs produce bounded bilingual replies, keep partial context, route exactly once and preserve receipt ownership',async()=>{
 const db=new PGlite();const first=(sql,args=[])=>db.query(sql,args).then(r=>Object.values(r.rows[0])[0]);
 try{
  await setup(db);await setupInformationDirectory(db);
  await db.exec(`create table ai_private.delivery_jobs(account_id text,channel text,peer text);
     create table ai_private.channels(account_id text,channel text,enabled boolean,verified_at timestamptz,webhook_verified_at timestamptz);
     create table public.ai_settings(key text,value text);`);
  for(const sql of ['20261120010000_marketplace_communication','20261120031000_marketplace_transfer_review','20261120032000_marketplace_contact_consent',
     '20261120040000_marketplace_linked_replies','20261121000200_marketplace_information_routing','20261120023835_official_whatsapp_takeover_and_preferences'])
     await db.exec(await file(directory+sql+'.sql'));
  await db.exec(await file('scripts/lead-routing/bootstrap-information-routing.sql'));
  await db.exec(install);
  await db.exec(`insert into ai_private.channels values ('1316430438228100','whatsapp',true,now(),now());
     update lead_routing.marketplace_agent_control set enabled=true,meta_replies_enabled=true;`);
  const call=(name,args)=>first('select public.'+name+'('+args.map((_,i)=>'$'+(i+1)).join(',')+')',args);
  const decide=async(job)=>{
   const e=intakeEvidence(job);const p=await classifyInterest(job,'');
   return call('app_marketplace_agent_decide',[job.id,job.lease,p.p_choice,p.p_service,p.p_agency,e.language,e.conflict?null:e.country,
    e.conflict?null:e.work,e.conflict?null:e.agency,e.conflict?'conflicting_preference':e.sensitive?'customer_request':'missing_information']);
  };
  const wa=async(peer,text,id=randomUUID())=>{
   const args=[acct,id,peer,new Date(Date.now()-600).toISOString(),{type:'text',text}];
   assert.equal(await call('app_marketplace_whatsapp',args),'central');assert.equal(await call('app_marketplace_whatsapp',args),'central');
   const j=await call('app_marketplace_agent_claim',[]);assert.ok(j?.id);
   const packet=await decide(j);assert.ok(packet);assert.equal(packet.recipient,peer);
   assert.equal(await decide(j),null);assert.equal(await call('app_marketplace_agent_finish',[j.id,j.lease,'id.'+id]),true);
   return packet.text;
  };
  const web=async(session,text,parent=null)=>{
   const id=randomUUID();await call('app_marketplace_web_inquiry',[session,id,null,null,null,null,text,parent,false,false]);
   const job=await call('app_marketplace_agent_claim',[]);
   if(job)assert.equal(await decide(job),null);
   const rows=await db.query('select body from public.app_marketplace_web_history($1,$2)',[session,id]);
   return {reply:rows.rows[0].body,id};
  };
  assert.match(await wa('5555501011','Which countries do you have information about?'),/information directory/);
  assert.match(await wa('5555501012','মালয়েশিয়া কারখানা এখন শূন্যপদ আছে?'),/নিশ্চিত করতে পারছি না/);
  assert.match(await wa('5555501013','Malaysia factory Thawabet'),/assigned/);
  const owners=peer=>db.query('select c.agency,c.preferred_agency as preference,c.staff is not null as owned from lead_routing.conversation c join lead_routing.peer_lane p using(account,peer_key) where p.recipient=$1',[peer]).then(r=>r.rows);
  assert.deepEqual(await owners('5555501013'),[{agency:'thawabet',preference:'thawabet',owned:true}]);
  await db.exec("update lead_routing.staff set available=false where agency='srp'");
  assert.match(await wa('5555501014','SRP Malaysia factory'),/waiting for eligible/);
  assert.deepEqual(await owners('5555501014'),[{agency:null,preference:'srp',owned:false}]);
  const page=await web('a'.repeat(64),'Malaysia');assert.match(page.reply,/type of work/);
  const next=await web('a'.repeat(64),'factory',page.id);assert.match(next.reply,/Confirm.*form/);
  const unavailable=await web('b'.repeat(64),'Is the processing time guaranteed?');assert.match(unavailable.reply,/cannot confirm.*staff review/);
  assert.deepEqual((await db.query('select * from public.app_marketplace_web_history($1,$2)', ['c'.repeat(64),page.id])).rows,[]);
  assert.equal(await first("select has_function_privilege('authenticated','public.app_marketplace_agent_decide(uuid,uuid,text,text,text,text,text,text,text,text)','execute')"),false);
  const referral='20261120113058_marketplace_requested_human_assignment.sql';
  const oldOwners=await owners('5555501012');
  await db.exec(await file(directory+referral));
  await db.exec(await file('supabase/rollbacks/'+referral));
  await db.exec(await file(directory+referral));
  assert.deepEqual(await owners('5555501012'),oldOwners);
  assert.match(await wa('5555501015','I need human staff at Thawabet about Malaysia factory'),/staff review/);
  assert.deepEqual(await owners('5555501015'),[{agency:'thawabet',preference:'thawabet',owned:true}]);
  assert.match(await wa('5555501016','এসআরপি স্টাফের সহায়তা চাই'),/স্টাফ/);
  assert.deepEqual(await owners('5555501016'),[{agency:null,preference:'srp',owned:false}]);
  const hr=await web('e'.repeat(64),'Please connect me with Mahmuda Global staff about the cost');
  const referralOwner=await db.query("select c.id,agency,staff,i.work,i.country from lead_routing.conversation c join lead_routing.marketplace_inquiry i on i.conversation=c.id where c.peer_key=$1",['web:'+'e'.repeat(64)]);
  assert.equal(referralOwner.rows[0].agency,'mahmuda');assert.ok(referralOwner.rows[0].staff);
  assert.equal(referralOwner.rows[0].work,null);assert.equal(referralOwner.rows[0].country,null);
  const continuation=randomUUID();
  const follow=['e'.repeat(64),continuation,null,null,null,null,'Thank you',hr.id,false,false];
  await call('app_marketplace_web_inquiry',follow);await call('app_marketplace_web_inquiry',follow);
  assert.equal(await first("select count(*)::int from lead_routing.audit where decision='customer_requested_human_routing' and conversation=$1",[referralOwner.rows[0].id]),1);
  await assert.rejects(call('app_marketplace_web_inquiry',['f'.repeat(64),randomUUID(),...follow.slice(2)]),e=>e.code==='22023');
  await assert.rejects(call('app_marketplace_web_inquiry',['e'.repeat(64),randomUUID(),null,null,null,'thawabet','change',hr.id,false,false]),e=>e.code==='55000');
  await wa('5555501017','I want staff, not Thawabet');
  assert.deepEqual(await owners('5555501017'),[{agency:null,preference:null,owned:false}]);
  await wa('5555501018','I want a staff member from Unlisted Agency');
  assert.deepEqual(await owners('5555501018'),[{agency:null,preference:null,owned:false}]);
  await call('app_marketplace_whatsapp',[acct,'prior-pick','5555501019',new Date(Date.now()-12000).toISOString(),{type:'text',text:'My preference is SRP'}]);
  await call('app_marketplace_whatsapp',[acct,'need-staff','5555501019',new Date(Date.now()-10000).toISOString(),{type:'text',text:'I want human support'}]);
  assert.deepEqual(await owners('5555501019'),[{agency:null,preference:'srp',owned:false}]);
  // Isolate fixture jobs from the following drain test.
  await db.exec("update lead_routing.marketplace_triage set state='suppressed' where state='queued'");
  await assert.rejects(db.exec(await file('supabase/rollbacks/'+referral)),/Open human referrals/);
  await db.exec('rollback');
  await db.exec("insert into ai_private.test_chat_eligible values('srp','107');select lead_routing.refresh_marketplace_directory(true);update lead_routing.staff set available=true where agency='srp'");
  await db.exec("select lead_routing.assign_pending(c.id,c.account) from lead_routing.conversation c join lead_routing.peer_lane l using(account,peer_key) where l.recipient='5555501016'");
  assert.deepEqual(await owners('5555501016'),[{agency:'srp',preference:'srp',owned:true}]);
  if(process.env.PHASE6_RELEASE_BUNDLE){
    const source=await readFile(process.env.PHASE6_RELEASE_BUNDLE,'utf8');
    const origin='https://qxuxaymcsrjpzjserwzd.supabase.co',peer='5555501020',trace=[];
    const env={SUPABASE_URL:origin,SUPABASE_SERVICE_ROLE_KEY:'fixture-internal-edge-worker-credential',OPENAI_API_KEY:'fixture-classifier'};
    let entry;
    const transport=async(url,options)=>{
      const u=new URL(url),n=u.pathname.split('/').at(-1);trace.push(n);
      if(u.hostname==='graph.facebook.com'){
        assert.equal(n,'messages');const body=JSON.parse(options.body);
        assert.equal(body.to,peer);assert.match(body.text.body,/assigned/);
        return Response.json({messaging_product:'whatsapp',contacts:[{wa_id:peer}],messages:[{id:'wamid.phase6-fixture'}]});
      }
      assert.equal(u.origin,origin);
      if(n==='ai_settings')return Response.json([{key:'wa_phone_id',value:acct},{key:'wa_token',value:'fixture-token'}]);
      const params=JSON.parse(options.body||'{}');
      assert.match(n,/^app_(marketplace_(channel_settings|agent_claim|agent_decide|agent_finish)|official_whatsapp_ai_dispatch_allowed)$/);
      const names=Object.keys(params);
      assert.ok(names.every(key=>/^p_[a-z_]+$/.test(key)));
      const result=await first('select public.'+n+'('+names.map((k,ix)=>k+' => $'+(ix+1)).join(',')+')',Object.values(params));
      return Response.json(result);
    };
    await db.exec(await file(directory+'20261120023546_official_whatsapp_ai_dispatch_guard.sql'));
    await call('app_marketplace_whatsapp',[acct,'wamid.phase6-input',peer,new Date(Date.now()-1000).toISOString(),{type:'text',text:'Malaysia factory Thawabet'}]);
    Function('Deno','EdgeRuntime','fetch',source)({env:{get:k=>env[k]},serve:handler=>{entry=handler}},{waitUntil:()=>assert.fail('unexpected background work')},transport);
    const req=()=>new Request(origin+'/functions/v1/marketplace-channel/drain',{method:'POST',headers:{Authorization:'Bearer fixture-internal-edge-worker-credential'}});
    assert.equal((await entry(req())).status,200,trace.join(','));
    assert.equal((await entry(req())).status,200);
    assert.equal(trace.filter(n=>n==='messages').length,1);assert.equal(trace[trace.indexOf('messages')-1],'app_official_whatsapp_ai_dispatch_allowed');
    assert.equal(await first("select count(*)::int from lead_routing.marketplace_triage where provider_id='wamid.phase6-fixture' and state='accepted'"),1);
  }
  await db.exec(await file('supabase/rollbacks/20261120112246_marketplace_grounded_intake.sql'));
  await db.exec(install);
  assert.equal(await first("select count(*)::int from lead_routing.marketplace_triage where intake_country='malaysia' and intake_work='factory-worker'")>0,true);
 }finally{await db.close();}
});
