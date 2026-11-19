import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {setup} from './central-marketplace-fixture.mjs';
import {createMarketplaceChannel} from '../../supabase/functions/marketplace-channel/handler.ts';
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
  if(endpoint.pathname.endsWith('/app_marketplace_page_verify'))return Response.json(true);
  assert.ok(endpoint.pathname.endsWith('/app_marketplace_messenger'));writes.push(JSON.parse(init.body));return Response.json(decision);
 });
 const url='https://fixture.invalid/functions/v1/marketplace-channel/page';
 const verify=()=>handler(new Request(url+'?hub.mode=subscribe&hub.challenge=12345&hub.verify_token=offline-verify-fixture'));
 assert.equal(await (await verify()).text(),'12345');page='5555500000';assert.equal((await verify()).status,503);
 const payload=(pageId=officialPage)=>({object:'page',entry:[{id:pageId,messaging:[{recipient:{id:pageId},sender:{id:'5555500001'},timestamp:Date.now(),message:{mid:'m1',text:'hello'}}]}]});
 const post=(value,secret='test-key')=>{const body=JSON.stringify(value);return handler(new Request(url,{method:'POST',body,headers:{'x-hub-signature-256':'sha256='+createHmac('sha256',secret).update(body).digest('hex')}}));};
 assert.equal((await post(payload(),'invalid')).status,401);assert.equal((await post(payload('5555500000'))).status,403);assert.equal(writes.length,0);
 assert.equal((await post(payload())).status,200);assert.equal(writes.length,1);assert.equal(writes[0].p_page,officialPage);
 decision='legacy';assert.equal((await post(payload())).status,503);
});

test('model output cannot create an unapproved service, hand out unrequested agency, or send its own prose',async()=>{
 const job={disposition:'clarification',text:'I want a driving job in Saudi Arabia',offers:[{service:'driver',country:'saudi',work:'drive',agency:'agency-six',name:'Agency Six',bn:'চালক',en:'Driver'}]};
 const predict=async proposal=>classifyInterest(job,'sk-'+'f'.repeat(32),async()=>Response.json({status:'completed',model:'gpt-6.1-sol',output:[{type:'message',role:'assistant',status:'completed',content:[{type:'output_text',text:JSON.stringify(proposal)}]}]}));
 assert.equal((await predict({choice:'service',service:'fictional',agency:null,text:'unverified promise'})).p_choice,'clarification');
 assert.equal((await predict({choice:'service',service:'driver',agency:'agency-six'})).p_choice,'clarification');
 assert.deepEqual(await predict({choice:'service',service:'driver'}),{p_choice:'service',p_service:'driver',p_agency:null});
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

test('native WhatsApp reply uses its verified owner, immutable draft and existing bound sender without a second provider secret',async()=>{
 const config={SUPABASE_URL:'https://qxuxaymcsrjpzjserwzd.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'synthetic-service',SUPABASE_ANON_KEY:'synthetic-publishable'};
 const key=randomUUID(),subject=randomUUID(),recipient='5555590021',owner={subject,agency:'srp',staff:'7',version:1,channel:'whatsapp'};
 let saved=false,metaCalls=0,paused=false,wrongChannel=false;
 const handler=createMarketplaceChannel(k=>config[k],()=>{},async(url,init)=>{
  const u=new URL(url),name=u.pathname.split('/').at(-1),args=JSON.parse(init.body||'{}');
  if(u.hostname==='graph.facebook.com'){
   assert.match(u.pathname,/\/1316430438228100\/messages$/);assert.equal(init.headers.Authorization,'Bearer synthetic-stored-wa-token');
   assert.equal(args.to,recipient);assert.equal(args.biz_opaque_callback_data,key);assert.match(args.text.body,/Inquiry #1.*Staff #7\nApproved staff draft/);metaCalls++;
   return Response.json({messages:[{id:'wamid.synthetic'}]});
  }
  assert.equal(u.hostname,'qxuxaymcsrjpzjserwzd.supabase.co');
  if(name==='app_marketplace_channel_settings')return Response.json({send_enabled:!paused});
  if(name==='app_marketplace_reply_identity'){assert.equal(init.headers.Authorization,'Bearer synthetic-user');return Response.json({...owner,channel:wrongChannel?'website':'whatsapp'});}
  if(name==='app_marketplace_verified_reply')return Response.json('Approved staff draft');
  if(name==='app_routing_begin_reply')return Response.json(saved?{state:'accepted'}:{state:'ready',recipient});
  if(name==='ai_settings')return Response.json([{key:'wa_phone_id',value:'1316430438228100'},{key:'wa_token',value:'synthetic-stored-wa-token'}]);
  if(name==='app_routing_finish_reply'){assert.equal(args.p_provider,'wamid.synthetic');saved=true;return Response.json(true);}
  throw Error('unexpected service');
 });
 const submit=()=>handler(new Request('https://fixture.invalid/functions/v1/marketplace-channel/staff-wa-send',{method:'POST',headers:{Authorization:'Bearer synthetic-user'},body:JSON.stringify({id:1,request_id:key})}));
 paused=true;assert.equal((await submit()).status,503);paused=false;
 wrongChannel=true;assert.notEqual((await submit()).status,200);wrongChannel=false;
 assert.equal((await submit()).status,200);assert.equal((await submit()).status,200);assert.equal(metaCalls,1);
});
