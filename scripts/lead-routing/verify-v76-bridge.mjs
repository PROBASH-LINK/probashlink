// Exercises the actual exported v76 Deno.serve handler, using a disposable Postgres and an offline provider transport.
import assert from 'node:assert/strict';
import {createHmac,randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {PGlite} from '@electric-sql/pglite';
import {setup} from '../../tests/lead-routing/central-marketplace-fixture.mjs';
const route=process.argv[2];if(!route)throw Error('Provide the prepared v76 bundle directory');
const account='1316430438228100',business='1388377416316756',oldPeer='8801700000101',newPeer='8801700000102',ambiguous='8801700000103';
const grant={channel:'whatsapp',account_id:account,enabled:true,verified_at:'verified',webhook_verified_at:'verified'};
const db=new PGlite(),records=[],background=[],network=[];let handler,failNext=false;
const env={SUPABASE_URL:'https://fixture.invalid',SUPABASE_SERVICE_ROLE_KEY:'offline-service',META_WHATSAPP_APP_SECRET:'demo-meta-secret'};
globalThis.Deno={env:{get:k=>env[k]},serve:fn=>{handler=fn;}};globalThis.EdgeRuntime={waitUntil:v=>background.push(v)};
const scalar=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const payload=(peer,id,text,extra={})=>({object:'whatsapp_business_account',entry:[{id:business,changes:[{field:'messages',value:{messaging_product:'whatsapp',metadata:{phone_number_id:account},messages:[{id,from:peer,type:'text',timestamp:String(Math.floor(Date.now()/1000)),text:{body:text},...extra}]}}]}]});
const post=async(data,valid=true)=>{const body=JSON.stringify(data);const signature=createHmac('sha256',valid?env.META_WHATSAPP_APP_SECRET:'incorrect').update(body).digest('hex');return handler(new Request('https://fixture.invalid/functions/v1/ai-channel/meta',{method:'POST',headers:{'x-hub-signature-256':'sha256='+signature},body}));};
const rpcParams={app_wa_cloud_receipt:['p_account','p_peer','p_provider','p_key','p_status','p_at','p_error'],app_marketplace_channel_settings:[],app_marketplace_reply_identity:['p_id'],app_marketplace_verified_reply:['p_agency','p_id','p_version','p_subject','p_key'],app_routing_begin_reply:['p_id','p_subject','p_version','p_key','p_body','p_smoke_recipient'],app_routing_finish_reply:['p_key','p_provider'],app_routing_reply_receipt:['p_account','p_recipient','p_provider','p_key','p_status','p_at'],app_marketplace_transport_receipt:['p_channel','p_account','p_peer','p_key','p_provider','p_status','p_at'],app_marketplace_wa_dispatch:['p_account','p_event','p_recipient','p_at','p_content','p_proof'],app_marketplace_identity_hold:['p_business','p_account','p_event','p_kind','p_payload']};
try{
 const users=await setup(db);
 await db.exec(`create table public.ai_settings(key text,value text);create table public.whatsapp_conversations(id uuid primary key,phone_number text,last_customer_account_id text);
 create table ai_private.delivery_jobs(account_id text,channel text,peer text,conversation_id uuid);create table ai_private.channels(account_id text,channel text,enabled boolean,verified_at timestamptz,webhook_verified_at timestamptz);`);
 for(const name of ['20261120010000_marketplace_communication','20261120032000_marketplace_contact_consent','20261121002000_marketplace_whatsapp_continuity'])await db.exec(await readFile(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8'));
 if(process.argv.includes('--phase3-receipts'))await db.exec(await readFile(new URL('../../output/meta-whatsapp-cloud-api-phase3/release/install-whatsapp-receipts.sql',import.meta.url),'utf8'));
 await db.query('insert into public.whatsapp_conversations values(gen_random_uuid(),$1,$2),(gen_random_uuid(),$3,null)',[oldPeer,account,'+'+ambiguous]);
 globalThis.fetch=async(url,init={})=>{
  const u=new URL(url);if(u.hostname!=='fixture.invalid'){network.push(u.hostname);throw Error('No outbound network');}
  const name=u.pathname.split('/').at(-1),args=JSON.parse(init.body||'{}');
  if(name==='ai_settings')return Response.json([{key:'wa_phone_id',value:account},{key:'wa_token',value:'offline-provider-fixture'}]);
  if(name==='ai_channel_delivery'){
   if(args.p_action==='status')return Response.json({channels:[grant]});
   if(args.p_action==='pending')return Response.json([]);
   if(args.p_action==='ingest'){records.push(args.p_data.event_id);return Response.json({});}
  }
  if(name in rpcParams){
   if(name==='app_marketplace_wa_dispatch' && failNext){failNext=false;return Response.json({code:'upstream'},{status:503});}
   const params=rpcParams[name].map(k=>args[k]);const val=await scalar('select public.'+name+'('+params.map((_,i)=>'$'+(i+1)).join(',')+')',params);return Response.json(val);
  }
  if(name==='ai_comment_delivery'||name==='app_rich_notifications'||name==='app_whatsapp_notifications')return Response.json([]);
  if(['app_ultramsg_config','app_operations_tick','drain'].includes(name))return Response.json({});
  throw Error('Unexpected provider RPC: '+name);
 };
 await db.query('insert into ai_private.channels values($1,$2,true,now(),now())',[account,'whatsapp']);
 await db.exec('update lead_routing.marketplace_agent_control set enabled=true,meta_replies_enabled=true');
 await import(pathToFileURL(resolve(route,'index.ts')).href);
 assert.equal(typeof handler,'function');
 assert.equal((await post(payload(newPeer,'bad','hello'),false)).status,401);
 if(process.argv.includes('--phase3-receipts')){
  const wrong=payload(newPeer,'wamid.wrong-waba','fixture');wrong.entry[0].id='different-fixture-waba';
  const mixed=payload(oldPeer,'wamid.mixed-good','fixture');mixed.entry.push(wrong.entry[0]);
  assert.equal((await post(wrong)).status,403);assert.equal((await post(mixed)).status,403);assert.equal(records.length,0);
  const different=payload(oldPeer,'wamid.unbound','fixture');different.entry[0].id='separate-fixture';
  different.entry[0].changes[0].value.metadata.phone_number_id='123456789';
  const allowed=payload(oldPeer,'wamid.mixed-allowed','fixture');allowed.entry.push(different.entry[0]);
  assert.equal((await post(allowed)).status,200);assert.deepEqual(records.splice(0),['wamid.mixed-allowed']);
  const wrongProduct=payload(newPeer,'wamid.wrong-product','fixture');
  wrongProduct.entry[0].changes[0].value.messaging_product='foreign';assert.equal((await post(wrongProduct)).status,403);
  const unknown=payload('5550100198','wamid.fixture-unsupported','',{type:'future_provider_type'});
  assert.equal((await post(unknown)).status,200);assert.equal((await post(unknown)).status,200);
  assert.equal(await scalar("select count(*)::int from lead_routing.marketplace_identity_hold where provider_event='wamid.fixture-unsupported'"),1);
  assert.equal(await scalar("select count(*)::int from lead_routing.message where provider_event='wamid.fixture-unsupported'"),0);
  for(const type of ['image','audio']){
   const id='wamid.fixture-'+type;
   const media=type==='image'?{id:'demo-image',mime_type:'image/jpeg',sha256:'demo-hash',caption:'Fixture caption'}:
     {id:'demo-voice',mime_type:'audio/ogg',sha256:'demo-hash',voice:true};
   const data=payload('5550100199',id,'',{type,[type]:media});
   assert.equal((await post(data)).status,200);
   const item=await scalar('select content from lead_routing.message where provider_event=$1',[id]);
   assert.equal(item.type,type);assert.equal(item.media.id,media.id);assert.equal(item.media.mime_type,media.mime_type);
   if(type==='image')assert.equal(item.text,media.caption);else assert.equal(item.media.voice,true);
  }
 }
 const old=payload(oldPeer,'wamid.historical','hello');assert.equal((await post(old)).status,200);
 assert.deepEqual(records,['wamid.historical']);
 const fresh=payload(newPeer,'wamid.first','PL-INQUIRY saudi drive driver agency-six');assert.equal((await post(fresh)).status,200);assert.equal((await post(fresh)).status,200);
 assert.equal(await scalar("select count(*)::int from lead_routing.conversation where agency='agency-six' and staff is not null"),1);
 assert.equal((await post(payload(ambiguous,'wamid.ambiguous','hello'))).status,200);
 assert.equal(await scalar("select count(*)::int from lead_routing.marketplace_identity_hold where provider_event='wamid.ambiguous'"),1);
 const unresolved=payload('5555000001','wamid.scoped','private',{user_id:'opaque'});assert.equal((await post(unresolved)).status,200);
 const forwarded=payload('8801700000104','wamid.forward','hello',{context:{id:'wamid.unknown',forwarded:true}});assert.equal((await post(forwarded)).status,200);
 assert.equal(await scalar("select content->'routing'->>'uncertain' from lead_routing.message where provider_event='wamid.forward'"),'true');
 const flight=payload(oldPeer,'wamid.flight','unused',{type:'button',button:{payload:'ksa-received:invalid',text:'রিসিভ করেছি'}});assert.equal((await post(flight)).status,200);
 assert.deepEqual(records,['wamid.historical']);
 const hello=payload('8801700000105','wamid.human','I would like to speak to a human');failNext=true;
 assert.equal((await post(hello)).status,502);assert.equal((await post(hello)).status,200);
 assert.equal(await scalar("select disposition from lead_routing.marketplace_triage where provider_event='wamid.human'"),'handover');
 const assigned=(await db.query("select id,version,agency,staff from lead_routing.conversation where agency='agency-six' and staff is not null")).rows[0];
 const key=randomUUID(),subject=users[assigned.agency+assigned.staff];await db.query("select set_config('test.subject',$1,false)",[subject]);
 assert.equal(await scalar('select public.app_marketplace_staff_reply($1,$2,$3,$4)',[assigned.agency,assigned.id,key,'Fixture follow-up']),'queued');
 const {createMarketplaceChannel}=await import(process.argv[3]?pathToFileURL(resolve(process.argv[3],'marketplace-channel/handler.ts')).href:new URL('../../supabase/functions/marketplace-channel/handler.ts',import.meta.url));
 let simulatedGraph=0;const dedicated=createMarketplaceChannel(k=>k==='SUPABASE_URL'?'https://qxuxaymcsrjpzjserwzd.supabase.co':env[k],v=>background.push(v),async(url,init)=>{
   const u=new URL(url);if(u.hostname==='graph.facebook.com'){
    simulatedGraph++;const packet=JSON.parse(init.body);assert.equal(packet.to,newPeer);assert.equal(packet.biz_opaque_callback_data,key);return Response.json({messages:[{id:'wamid.fixtureout'}]});
   }
   assert.equal(u.hostname,'qxuxaymcsrjpzjserwzd.supabase.co');u.hostname='fixture.invalid';return globalThis.fetch(u,init);
 });
 const send=(idempotencyKey)=>dedicated(new Request('https://fixture.invalid/functions/v1/marketplace-channel/staff-wa-send',{method:'POST',headers:{authorization:'Bearer offline-verified-staff'},body:JSON.stringify({id:Number(assigned.id),request_id:idempotencyKey})}));
 assert.equal((await send(key)).status,200);assert.equal((await send(key)).status,200);assert.equal(simulatedGraph,1);
 const receipt=payload(newPeer,'unused','');const v=receipt.entry[0].changes[0].value;delete v.messages;v.statuses=[{id:'wamid.fixtureout',timestamp:String(Math.floor(Date.now()/1000)),recipient_id:newPeer,status:'delivered',biz_opaque_callback_data:key}];
 assert.equal((await post(receipt)).status,200);assert.equal(await scalar('select delivery from lead_routing.send_attempt where request_id=$1',[key]),'delivered');
 if(process.argv.includes('--phase3-receipts')){
  // A later failed callback must preserve delivered while retaining its numeric diagnostic.
  v.statuses[0]={...v.statuses[0],status:'failed',errors:[{code:131047}]};
  assert.equal((await post(receipt)).status,200);
  assert.equal(await scalar('select error_code from lead_routing.wa_cloud_receipt'),131047);
  assert.equal(await scalar('select delivery from lead_routing.send_attempt where request_id=$1',[key]),'delivered');
 }
 assert.equal((await post(payload(newPeer,'wamid.optout','STOP'))).status,200);
 const secondKey=randomUUID();await scalar('select public.app_marketplace_staff_reply($1,$2,$3,$4)',[assigned.agency,assigned.id,secondKey,'Withheld follow-up']);assert.notEqual((await send(secondKey)).status,200);assert.equal(simulatedGraph,1);
 await db.exec("update lead_routing.ingress_control set new_peer_lane='legacy'");
 assert.equal((await post(payload(newPeer,'wamid.postpause','hello'))).status,200);assert.equal((await post(payload('8801700000106','wamid.newafterpause','hello'))).status,200);
 assert.deepEqual(records,['wamid.historical','wamid.newafterpause']);
 await Promise.allSettled(background);assert.equal(network.length,0);
 console.log('PASS: actual v76 HMAC rejection, exact legacy continuity, new owned inquiry, durable replay, ambiguous identity hold, scoped ID hold, uncertain reply context, reserved flight button, retry recovery, human handover, scoped native staff reply, provider receipt, opt-out denial, post-pause lane continuity and zero external calls.');
}finally{await db.close();}
