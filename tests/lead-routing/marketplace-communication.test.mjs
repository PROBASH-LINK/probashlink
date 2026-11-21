import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {setup} from './central-marketplace-fixture.mjs';
import {createMarketplaceChannel} from '../../supabase/functions/marketplace-channel/handler.ts';
import {sendRoutedReply} from '../../supabase/functions/ai-channel/routed-reply.ts';
import {officialPage} from '../../supabase/functions/marketplace-channel/marketplace-messenger.ts';
import {classifyInterest} from '../../supabase/functions/marketplace-channel/marketplace-agent.ts';

const scalar=async(db,sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const fixture=async db=>{
 const users=await setup(db);
 await db.exec(`create table ai_private.delivery_jobs(account_id text,channel text,peer text);
 create table ai_private.channels(account_id text,channel text,enabled boolean,verified_at timestamptz,webhook_verified_at timestamptz);
 create table public.ai_settings(key text,value text);`);
 await db.exec(await readFile(new URL('../../supabase/migrations/20261120010000_marketplace_communication.sql',import.meta.url),'utf8'));
 return users;
};
test('official Page and WhatsApp peers stay distinct, selected service assigns once and Page sends are transactional',async()=>{
 const db=new PGlite();
 try{
  const users=await fixture(db),peer='5555500001',at=new Date().toISOString();
  const receive=(id,text,from=peer)=>scalar(db,'select public.app_marketplace_messenger($1,$2,$3,$4,$5)',[officialPage,from,id,at,{type:'text',text}]);
  await assert.rejects(receive('m1','hello'),e=>e.code==='55000');
  await db.exec('update lead_routing.marketplace_page set enabled=true; update lead_routing.marketplace_agent_control set enabled=true,meta_replies_enabled=true;');
  assert.equal(await scalar(db,'select public.app_marketplace_page_verify($1)',[officialPage]),true);
  assert.equal(await receive('m1','hello'),'central');assert.equal(await receive('m1','hello'),'central');
  await assert.rejects(receive('m1','changed'),e=>e.code==='23505');
  assert.equal(await scalar(db,'select count(*)::int from lead_routing.marketplace_triage'),1);
  const job=await scalar(db,'select public.app_marketplace_agent_claim()');
  const begin=()=>scalar(db,"select public.app_marketplace_agent_begin($1,$2,'service','driver',null)",[job.id,job.lease]);
  const target=await begin();assert.equal(target.channel,'messenger');assert.equal(target.recipient,peer);assert.match(target.text,/PL-INQUIRY saudi drive driver -/);
  assert.equal(await begin(),null);
  assert.equal(await scalar(db,'select public.app_marketplace_agent_finish($1,$2,$3)',[job.id,job.lease,'out1']),true);
  await receive('m2','PL-INQUIRY saudi drive driver agency-six');
  const thread=(await db.query('select id,peer_key,agency,staff,version from lead_routing.conversation where kind=\'inquiry\'')).rows[0];
  assert.equal(thread.agency,'agency-six');assert.ok(thread.staff);assert.match(thread.peer_key,/^fb:/);
  assert.equal(await scalar(db,'select count(*)::int from lead_routing.peer_lane'),0);
  const subject=users[thread.agency+thread.staff],staffKey=randomUUID();
  await db.query("select set_config('test.subject',$1,false)",[subject]);
  assert.equal(await scalar(db,'select public.app_marketplace_staff_reply($1,$2,$3,$4)',[thread.agency,thread.id,staffKey,'A fixture reply']),'messenger');
  const reserve=()=>scalar(db,'select public.app_marketplace_page_reply_begin($1,$2,$3,$4,$5)',[staffKey,thread.id,subject,thread.version,thread.agency]);
  assert.equal((await reserve()).state,'ready');assert.equal((await reserve()).state,'review');
  assert.equal(await scalar(db,'select public.app_marketplace_page_reply_finish($1,null)',[staffKey]),true);
  assert.equal((await reserve()).state,'review');
  await receive('stop1','STOP');assert.equal(await reserve(),null);
  await db.query('insert into ai_private.delivery_jobs values($1,$2,$3)',[officialPage,'facebook_1','5555500999']);
  assert.equal(await receive('old','historical','5555500999'),'legacy');
  await scalar(db,"select public.app_marketplace_whatsapp('1316430438228100','wa1',$1,$2,$3)",[peer,at,{type:'text',text:'hello'}]);
  assert.equal(await scalar(db,"select count(distinct peer_key)::int from lead_routing.conversation where kind in ('clarification','inquiry')"),2);
 }finally{await db.close();}
});

test('assistant history stays within website session, human request suppresses future automatic replies and website cannot send to WhatsApp',async()=>{
 const db=new PGlite();
 try{
  await fixture(db);await db.exec('update lead_routing.marketplace_agent_control set enabled=true,meta_replies_enabled=true');
  const session='a'.repeat(64),key=randomUUID();
  const inquire=(id,text,parent)=>scalar(db,'select public.app_marketplace_web_inquiry($1,$2,null,null,null,null,$3,$4,false,false)',[session,id,text,parent]);
  await inquire(key,'I want to speak to a human',null);await inquire(randomUUID(),'One more question',key);
  const rows=await db.query('select * from public.app_marketplace_web_history($1,$2)',[session,key]);
  assert.equal(rows.rows.length,1);assert.equal(rows.rows[0].source,'assistant');assert.match(rows.rows[0].body,/মানব/);
  assert.equal((await db.query('select * from public.app_marketplace_web_history($1,$2)',['b'.repeat(64),key])).rows.length,0);
  assert.equal(await scalar(db,'select public.app_marketplace_agent_claim()'),null);
 }finally{await db.close();}
});

test('dedicated callback verifies exact Page token identity, authenticates signed raw bytes and acknowledges only persisted messages',async()=>{
 const env={SUPABASE_SERVICE_ROLE_KEY:'server-fixture-of-sufficient-length',SUPABASE_ANON_KEY:'public-fixture',SUPABASE_URL:'https://qxuxaymcsrjpzjserwzd.supabase.co',PROBASHLINK_MARKETPLACE_AGENT_MODE:'off',PROBASHLINK_MARKETPLACE_PAGE_ID:officialPage,PROBASHLINK_MARKETPLACE_PAGE_TOKEN:'page-token-fixture',PROBASHLINK_MARKETPLACE_PAGE_APP_SECRET:'test-key',PROBASHLINK_MARKETPLACE_PAGE_VERIFY_TOKEN:'offline-verify-fixture'};
 let page=officialPage,decision='central';const writes=[];
 const handler=createMarketplaceChannel(k=>env[k],()=>{},async(url,init)=>{
  const endpoint=new URL(url);if(endpoint.hostname==='graph.facebook.com'){assert.equal(endpoint.pathname,'/v22.0/me');return Response.json({id:page});}
  assert.equal(endpoint.origin,env.SUPABASE_URL);
  if(endpoint.pathname.endsWith('/app_marketplace_page_verify'))return Response.json(true);
  assert.equal(endpoint.pathname,'/rest/v1/rpc/app_marketplace_accept_signed_event');
  writes.push(JSON.parse(init.body));
  return Response.json(decision);
 });
 const url='https://fixture.invalid/functions/v1/marketplace-channel/page';
 const verify=()=>handler(new Request(url+'?hub.mode=subscribe&hub.challenge=12345&hub.verify_token=offline-verify-fixture'));
 assert.equal(await (await verify()).text(),'12345');page='5555500000';assert.equal((await verify()).status,503);
 const timestamp=Date.now();
 const payload=(pageId=officialPage)=>({object:'page',entry:[{id:pageId,messaging:[{recipient:{id:pageId},sender:{id:'5555500001'},timestamp,message:{mid:'m1',text:'hello'}}]}]});
 const post=(value,secret='test-key')=>{const body=JSON.stringify(value);return handler(new Request(url,{method:'POST',body,headers:{'x-hub-signature-256':'sha256='+createHmac('sha256',secret).update(body).digest('hex')}}));};
 assert.equal((await post(payload(),'invalid')).status,401);assert.equal((await post(payload('5555500000'))).status,403);assert.equal(writes.length,0);
 const mixed=payload();
 mixed.entry[0].messaging.push({...mixed.entry[0].messaging[0],recipient:{id:'5555500000'}});
 assert.equal((await post(mixed)).status,403);
 assert.equal(writes.length,0);
 env.PROBASHLINK_MARKETPLACE_PAGE_APP_ID='5555500000';
 assert.equal((await post(payload())).status,503);
 assert.equal(writes.length,0);
 delete env.PROBASHLINK_MARKETPLACE_PAGE_APP_ID;
 assert.equal((await post(payload())).status,200);
 assert.deepEqual(writes,[{p_channel:'messenger',p_kind:'message',p_args:{
   p_page:officialPage,p_peer:'5555500001',p_event:'m1',p_at:new Date(timestamp).toISOString(),p_content:{type:'text',text:'hello'},
 }}]);
 decision='pending';assert.equal((await post(payload())).status,200);
 decision='legacy';assert.equal((await post(payload())).status,503);
});

test('Page enrollment checks verified Central dependencies before a Meta subscription change',async()=>{
 const db=new PGlite();
 try {
   await fixture(db);
   await db.exec(await readFile(new URL('../../supabase/migrations/20261121008000_marketplace_page_enrollment_readiness.sql',import.meta.url),'utf8'));
   const env={SUPABASE_URL:'https://qxuxaymcsrjpzjserwzd.supabase.co',SUPABASE_SERVICE_ROLE_KEY:randomUUID(),
     PROBASHLINK_MARKETPLACE_PAGE_TOKEN:randomUUID(),PROBASHLINK_MARKETPLACE_PAGE_APP_SECRET:randomUUID(),PROBASHLINK_MARKETPLACE_PAGE_VERIFY_TOKEN:randomUUID()};
   const handler=createMarketplaceChannel(k=>env[k],()=>{},async(url,init)=>{
     assert.equal(url,env.SUPABASE_URL+'/rest/v1/rpc/app_marketplace_page_enrollment_ready');
     return Response.json(await scalar(db,'select public.app_marketplace_page_enrollment_ready($1)',[JSON.parse(init.body).p_require_challenge]));
   });
   const req=()=>new Request('https://fixture.invalid/page-subscription',{method:'POST',headers:{Authorization:'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY}});
   assert.equal((await handler(req())).status,409);
   await db.exec('update lead_routing.marketplace_page set enabled=true,verified_at=now(),webhook_verified_at=now()');
   assert.equal((await handler(req())).status,409);
   assert.equal(await scalar(db,"select has_function_privilege('authenticated','public.app_marketplace_page_enrollment_ready(boolean)','execute')"),false);
 } finally {await db.close();}
});

test('model output cannot create an unapproved service, hand out unrequested agency, or send its own prose',async()=>{
 const job={disposition:'clarification',text:'I want to work in Saudi Arabia',offers:[
   {service:'driver',country:'saudi',work:'drive',agency:'agency-six',name:'Agency Six',bn:'চালক',en:'Driver'},
 ]};
 const predict=proposal=>classifyInterest(job,'sk-'+'f'.repeat(32),async(_url,init)=>{
   const body=JSON.parse(init.body);
   assert.equal(body.model,'gpt-6-luna');
   assert.equal(body.max_output_tokens,256);
   assert.equal(body.text.format.type,'json_object');
   assert.deepEqual(JSON.parse(body.input[0].content[0].text),{response_format:'JSON',catalogue:job.offers,inquiry:job.text});
   return Response.json({status:'completed',model:'gpt-6-luna',output:[{type:'message',role:'assistant',status:'completed',
     content:[{type:'output_text',text:JSON.stringify(proposal)}]}]});
 });
 assert.deepEqual(await predict({choice:'service',service:'fictional',text:'unverified promise'}),
   {p_choice:'clarification',p_service:null,p_agency:null});
 const suggestion={p_choice:'suggestion',p_service:'driver',p_agency:null};
 assert.deepEqual(await predict({choice:'service',service:'driver',agency:'agency-six',text:'unverified promise'}),suggestion);
 assert.deepEqual(await predict({choice:'service',service:'driver'}),suggestion);

 const explicit={...job,text:'I want a driver job in Saudi Arabia with Agency Six'};
 assert.deepEqual(await classifyInterest(explicit,'',async()=>assert.fail('unexpected model request')),
   {p_choice:'service',p_service:'driver',p_agency:'agency-six'});
});

test('explicit Messenger to WhatsApp consent authorizes a separate staff draft, while ownership, secrets and response windows stay scoped',async()=>{
 const db=new PGlite();
 try{
  const users=await fixture(db);
  for(const file of ['20261120032000_marketplace_contact_consent','20261120040000_marketplace_linked_replies'])await db.exec(await readFile(new URL('../../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
  await db.exec(`update lead_routing.marketplace_page set enabled=true,verified_at=now(),webhook_verified_at=now();
  insert into ai_private.channels values('1316430438228100','whatsapp',true,now(),now());update lead_routing.marketplace_agent_control set enabled=true,meta_replies_enabled=true;`);
  const pagePeer='5555510001',waPeer='5555520001',acct='1316430438228100';
  const incoming=(ev,body)=>scalar(db,'select public.app_marketplace_messenger($1,$2,$3,clock_timestamp(),$4)',[officialPage,pagePeer,ev,{text:body,type:'text'}]);
  await incoming('first','PL-INQUIRY saudi drive driver agency-six');
  const thread=(await db.query('select id,agency,staff,version from lead_routing.conversation')).rows[0];
  await db.query("select set_config('test.subject',$1,false)",[users[thread.agency+thread.staff]]);
  assert.equal(await scalar(db,'select public.app_marketplace_contact_available($1,$2)',[thread.agency,thread.id]),false);
  await incoming('explicit','CONNECT WHATSAPP');
  let job=await scalar(db,'select public.app_marketplace_agent_claim()');
  if(job?.suppressed)job=await scalar(db,'select public.app_marketplace_agent_claim()');
  const output=await scalar(db,"select public.app_marketplace_agent_begin($1,$2,'clarification',null,null)",[job.id,job.lease]);
  const token=output?.text.match(/PL-CONNECT%20([a-f0-9]{64})$/)?.[1];assert.ok(token);
  assert.equal(await scalar(db,'select count(*)::int from lead_routing.marketplace_triage where reply like $1',['%'+token+'%']),0);
  assert.equal(await scalar(db,'select public.app_marketplace_connect_whatsapp($1,$2,$3,clock_timestamp(),$4)',[acct,'wamid.consent',waPeer,token]),'central');
  const staffKey=randomUUID(),ask=[thread.agency,thread.id,staffKey,'Contact fixture'];
  assert.equal(await scalar(db,'select public.app_marketplace_contact_available($1,$2)',ask.slice(0,2)),true);
  assert.equal(await scalar(db,'select public.app_marketplace_contact_reply($1,$2,$3,$4)',ask),'linked_whatsapp');
  assert.equal(await scalar(db,'select count(*)::int from lead_routing.marketplace_staff_reply'),0);
  const owner=users[thread.agency+thread.staff];const reserve=()=>scalar(db,'select public.app_marketplace_contact_reply_begin($1,$2,$3,$4,$5)',[staffKey,thread.id,owner,thread.version,thread.agency]);
  const reservation=await reserve();assert.equal(reservation.recipient,waPeer);assert.equal(reservation.text,'Contact fixture');
  const receipt=(peer,mid)=>scalar(db,"select public.app_marketplace_transport_receipt('whatsapp',$1,$2,$3,$4,'delivered',clock_timestamp())",[acct,peer,staffKey,mid]);
  assert.equal(await receipt('5555528888','wamid.confirmed'),false);assert.equal(await receipt(waPeer,'wamid.confirmed'),true);
  await scalar(db,'select public.app_marketplace_contact_reply_finish($1,null)',[staffKey]);
  assert.equal((await reserve()).state,'accepted');assert.equal(await scalar(db,'select delivery from lead_routing.marketplace_transport_attempt where id=$1',[staffKey]),'delivered');
  await db.exec("update lead_routing.marketplace_contact_link set last_inbound=now()-interval '25 hours'");
  assert.equal(await scalar(db,'select public.app_marketplace_contact_available($1,$2)',ask.slice(0,2)),false);
 }finally{await db.close();}
});

test('WA proof only reaches dedicated redemption; quoted or malformed proofs never enter ordinary conversation history',async()=>{
 const {routeBoundWhatsApp}=await import('../../supabase/functions/ai-channel/inbound-dispatch.ts');
 const event={channel:'whatsapp',account_id:'1316430438228100',event_id:'wamid.test',peer:'5555500005',name:'',message_type:'text',text:'PL-CONNECT '+'a'.repeat(64),event_time:new Date().toISOString()};
 const binding={channel:'whatsapp',account_id:event.account_id,enabled:true,verified_at:'ok',webhook_verified_at:'ok'};
 const proof=[];const regular=()=>{throw Error('ordinary intake invoked');};
 for(const input of [event,{...event,routing:{replyTo:'reference'}},{...event,text:'PL-CONNECT incomplete'}]){
   assert.equal(await routeBoundWhatsApp(input,'broker-v1',[binding],regular,async args=>{proof.push(args.p_token);return 'legacy';}),true);
 }
 assert.deepEqual(proof,['a'.repeat(64),'','']);
});

for(const agency of ['srp','mahmuda']) test(agency+' Central WhatsApp reply uses its verified owner and bound sender exactly once',async()=>{
 const config={SUPABASE_URL:'https://qxuxaymcsrjpzjserwzd.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'synthetic-service',SUPABASE_ANON_KEY:'synthetic-publishable'};
 const key=randomUUID(),subject=randomUUID(),recipient='5555590021',owner={subject,agency,staff:'7',version:1,channel:'whatsapp'};
 const deniedKey=randomUUID(),provider='wamid.synthetic',dispatches=[],problems=[],unconfirmed=[];
 let phoneId='1316430438228100',waToken='synthetic-stored-wa-token';
 let saved=false,metaCalls=0,paused=false,wrongChannel=false;
 const handler=createMarketplaceChannel(k=>config[k],()=>{},async(url,init)=>{
  const u=new URL(url),name=u.pathname.split('/').at(-1),args=JSON.parse(init.body||'{}');
  if(u.hostname==='graph.facebook.com'){
   metaCalls++;
   assert.match(u.pathname,/\/1316430438228100\/messages$/);assert.equal(init.headers.Authorization,'Bearer synthetic-stored-wa-token');
   assert.equal(dispatches.at(-1),key);
   assert.equal(args.to,recipient);assert.equal(args.biz_opaque_callback_data,key);assert.match(args.text.body,/Inquiry #1.*Staff #7\nApproved staff draft/);
   return Response.json({messaging_product:'whatsapp',contacts:[{wa_id:recipient}],messages:[{id:provider,message_status:'accepted'}]});
  }
  assert.equal(u.hostname,'qxuxaymcsrjpzjserwzd.supabase.co');
  if(name==='app_marketplace_channel_settings')return Response.json({send_enabled:!paused});
  if(name==='app_marketplace_reply_identity'){assert.equal(init.headers.Authorization,'Bearer synthetic-user');return Response.json({...owner,channel:wrongChannel?'website':'whatsapp'});}
  if(name==='app_marketplace_verified_reply'){
   assert.equal(args.p_subject,subject);assert.equal(args.p_agency,owner.agency);assert.equal(args.p_version,owner.version);
   return Response.json('Approved staff draft');
  }
  if(name==='app_routing_begin_reply'){
   assert.equal(args.p_body,'Approved staff draft');
   return Response.json(saved&&args.p_key===key?{state:'accepted'}:{state:'ready',recipient});
  }
  if(name==='ai_settings')return Response.json([{key:'wa_phone_id',value:phoneId},{key:'wa_token',value:waToken}]);
  if(name==='app_marketplace_staff_can_dispatch'){
   assert.equal(init.headers.Authorization,'Bearer synthetic-user');
   const {p_key,...target}=args;
   assert.deepEqual(target,{p_id:1,p_route:'whatsapp',p_recipient:recipient});
   dispatches.push(p_key);
   return Response.json(p_key===key);
  }
  if(name==='app_phase4_finish_staff_reply'){
   assert.equal(args.p_route,'whatsapp');assert.equal(args.p_key,key);assert.equal(args.p_provider,provider);
   assert.equal(new Date(args.p_accepted_at).toISOString(),args.p_accepted_at);
   saved=true;return Response.json(true);
  }
  if(name==='app_marketplace_unsent_problem'){problems.push(args);return Response.json(true);}
  if(name==='app_routing_finish_reply'){unconfirmed.push(args);return Response.json(true);}
  throw Error('unexpected service');
 });
 const submit=(requestId=key)=>handler(new Request('https://fixture.invalid/functions/v1/marketplace-channel/staff-wa-send',{method:'POST',headers:{Authorization:'Bearer synthetic-user'},body:JSON.stringify({id:1,request_id:requestId})}));
 paused=true;assert.equal((await submit()).status,503);paused=false;
 wrongChannel=true;assert.notEqual((await submit()).status,200);wrongChannel=false;
 const denied=await submit(deniedKey);
 assert.equal(denied.status,409);assert.deepEqual(await denied.json(),{state:'review'});
 assert.deepEqual(problems,[{p_key:deniedKey,p_code:'STAFF_DISPATCH_DENIED'}]);
 assert.deepEqual(unconfirmed,[{p_key:deniedKey,p_provider:null}]);assert.equal(metaCalls,0);
 for(let attempt=0;attempt<2;attempt++){
  const response=await submit();
  assert.equal(response.status,200);assert.deepEqual(await response.json(),{state:'accepted'});
 }
 assert.deepEqual(dispatches,[deniedKey,key]);assert.equal(metaCalls,1);
 for(const [account,token] of [['7002','synthetic-native-token'],['1316430438228100','']]){
  phoneId=account;waToken=token;
  const unavailable=randomUUID();
  assert.equal((await submit(unavailable)).status,409);
  assert.deepEqual(problems.at(-1),{p_key:unavailable,p_code:'WA_UNAVAILABLE'});
  assert.equal(metaCalls,1);
 }
});

test('MAHMUDA legacy Edge entry rejects a missing Central inquiry origin before reserving or sending',async()=>{
 const owner={subject:randomUUID(),agency:'mahmuda',staff:'7',version:1};
 const env={PROBASHLINK_COMMUNICATION_MODE:'central',PROBASHLINK_ROUTED_REPLY_MODE:'enabled'};
 for(const identity of [owner,{...owner,channel:null}]){
  await assert.rejects(sendRoutedReply({id:1,request_id:randomUUID()},{
   env:key=>env[key],identity:async()=>identity,
   rpc:assert.fail,readIntent:assert.fail,send:assert.fail,
  }),{message:'REPLY_DENIED'});
 }
});
