import assert from 'node:assert/strict';
import {createHmac,randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';
import {setup} from './central-marketplace-fixture.mjs';
import {createOfficialMetaInbox} from '../../supabase/functions/official-meta-inbox/handler.ts';
import {createOfficialMetaSender} from '../../supabase/functions/official-meta-inbox/send.ts';

const fixtures={
  SUPABASE_URL:'https://database.test', SUPABASE_SERVICE_ROLE_KEY:'fixture-key',
  OFFICIAL_META_ENABLED_CHANNELS:'whatsapp,messenger,comment,call',
  OFFICIAL_META_INGRESS_ENABLED:'true', OFFICIAL_META_APP_SECRET:'fixture-secret',
  OFFICIAL_META_VERIFY_TOKEN:'fixture-verify-token', OFFICIAL_META_SEND_ENABLED:'true',
  OFFICIAL_META_WORKER_TOKEN:'fixture-dispatch-token-long', OFFICIAL_META_GRAPH_VERSION:'v27.0',
  OFFICIAL_META_WHATSAPP_TOKEN:'fixture-wa',
};
const env=name=>fixtures[name];
const peer='123456789';
const account='1495328603655136';
const post=(payload)=>{
 const body=JSON.stringify(payload);
 return new Request('https://edge.test/official-meta-inbox',{method:'POST',body,headers:{
  'x-hub-signature-256':'sha256='+createHmac('sha256',fixtures.OFFICIAL_META_APP_SECRET).update(body).digest('hex'),
 }});
};
const whatsapp=(id,text='Mock')=>({channel:'whatsapp',account,peer,key:id,kind:'message',
 payload:{id,from:peer,type:'text',text:{body:text},timestamp:String(Math.floor(Date.now()/1000))}});
test('Edge retries storage failures and only acknowledges persisted batches',async()=>{
 let stored=false;
 const packet=whatsapp('wamid.fixture');
 const request=()=>post({object:'whatsapp_business_account',entry:[{id:'1124770890155238',changes:[
  {field:'messages',value:{messaging_product:'whatsapp',metadata:{phone_number_id:account},messages:[packet.payload]}},
 ]}]});
 const handler=createOfficialMetaInbox(env,async(url,init)=>{
  assert.equal(url.pathname,'/rest/v1/rpc/official_meta_accept');
  assert.deepEqual(JSON.parse(init.body),{events:[packet]});
  return new Response(null,{status:stored?204:503});
 });
 assert.equal((await handler(request())).status,503);
 stored=true;
 const complete=await handler(request());
 assert.equal(complete.status,200);
 assert.equal(complete.headers.get('X-Official-Meta-Durable'),'accepted');
 const disabled=createOfficialMetaInbox(
  name=>name==='OFFICIAL_META_ENABLED_CHANNELS'?'messenger':env(name),
  async()=>assert.fail('Disabled WhatsApp ingress must not reach storage'),
 );
 const ignored=await disabled(request());
 assert.equal(ignored.status,200);
 assert.equal(ignored.headers.get('X-Official-Meta-Durable'),null);
});

test('a signed WhatsApp callback marks only a completed storage response as durable',async()=>{
 const packet=whatsapp('wamid.ack-test');
 const request=()=>post({object:'whatsapp_business_account',entry:[{id:'1124770890155238',
  changes:[{field:'messages',value:{messaging_product:'whatsapp',metadata:{phone_number_id:account},messages:[packet.payload]}}]}]});
 const interrupted=new ReadableStream({start(controller){controller.error(new Error('fixture interrupted response'));}});
 for(const storage of [new Response(null,{status:202}),new Response(null,{status:206}),new Response(interrupted,{status:200})]){
  const handler=createOfficialMetaInbox(env,async()=>storage);
  const response=await handler(request());
  assert.equal(response.status,503);
  assert.equal(response.headers.get('X-Official-Meta-Durable'),null);
 }
 const committed=createOfficialMetaInbox(env,async()=>new Response('[]',{status:200}));
 const response=await committed(request());
 assert.equal(response.status,200);
 assert.equal(response.headers.get('X-Official-Meta-Durable'),'accepted');
});

test('ignored signed WhatsApp records log only counts and valid records in a mixed batch persist',async t=>{
 const warn=t.mock.method(console,'warn',()=>{});
 const packet=whatsapp('wamid.valid-mixed');
 const accepted=[];
 const handler=createOfficialMetaInbox(env,async(_url,init)=>{
  accepted.push(JSON.parse(init.body).events);
  return new Response(null,{status:204});
 });
 const request=entries=>post({object:'whatsapp_business_account',entry:[{id:'1124770890155238',
  changes:entries.map(value=>({field:'messages',value:{messaging_product:'whatsapp',metadata:{phone_number_id:account},...value}}))}]});
 const invalidMessage={id:'wamid.fixture-ignored',type:'text',text:{body:'fixture must not appear in logs'}};
 const invalidStatus={id:'wamid.fixture-status',recipient_id:peer,status:'unknown'};
 const ignored=await handler(request([{messages:[invalidMessage],statuses:[invalidStatus]},{messages:{unexpected:true}}]));
 assert.equal(ignored.status,200);
 assert.equal(ignored.headers.get('X-Official-Meta-Durable'),null);
 assert.deepEqual(accepted,[]);
 assert.deepEqual(warn.mock.calls[0].arguments,['OFFICIAL_META_PERMANENTLY_IGNORED',{invalidMessages:1,invalidReceipts:1,invalidCollections:1}]);
 const mixed=await handler(request([{messages:[invalidMessage,packet.payload]}]));
 assert.equal(mixed.status,200);
 assert.equal(mixed.headers.get('X-Official-Meta-Durable'),'accepted');
 assert.deepEqual(accepted,[[packet]]);
 assert.deepEqual(warn.mock.calls[1].arguments,['OFFICIAL_META_PERMANENTLY_IGNORED',{invalidMessages:1,invalidReceipts:0,invalidCollections:0}]);
 assert.equal(warn.mock.callCount(),2);
});

test('Messenger delivery batches sharing a watermark retain each message and deduplicate retries',async()=>{
 const persisted=new Map();
 const handler=createOfficialMetaInbox(env,async(url,init)=>{
  assert.equal(url.pathname,'/rest/v1/rpc/official_meta_accept');
  for(const event of JSON.parse(init.body).events)persisted.set(event.key,event);
  return new Response(null,{status:204});
 });
 const page='1444015505466912';
 const watermark=Date.now();
 const event={sender:{id:peer},recipient:{id:page}};
 const pack=(mids,read=false)=>post({object:'page',entry:[{id:page,messaging:[
  {...event,delivery:{mids,watermark},...(read?{read:{watermark}}:{})},
 ]}]});
 assert.equal((await handler(pack(['mid.first','mid.first']))).status,200);
 assert.equal((await handler(pack(['mid.second'],true))).status,200);
 assert.equal((await handler(pack(['mid.first']))).status,200);
 assert.deepEqual(Array.from(persisted.keys()),['delivery:mid.first','delivery:mid.second','read:'+peer+':'+watermark]);
 assert.deepEqual(persisted.get('delivery:mid.second').payload.delivery.mids,['mid.second']);
 assert.equal(persisted.get('delivery:mid.second').payload.read,undefined);
 assert.equal(persisted.get('read:'+peer+':'+watermark).payload.delivery,undefined);
});

test('sender requires worker access and distinguishes explicit throttling from ambiguous failures',async()=>{
 let result;
 let graphCode=429;
 let graphBody={error:{code:130429}};
 let claimChecks=0, allowFinalClaim=true, posts=0;
 const handler=createOfficialMetaSender(env,async(url,init)=>{
  const destination=String(url);
  if(destination.endsWith('/official_meta_recover_replies'))return Response.json(0);
  if(destination.endsWith('/official_meta_catalog_for_claim'))return Response.json({allowed:++claimChecks%2===1||allowFinalClaim});
  if(destination.endsWith('/official_meta_claim_reply'))return Response.json({key:'fixture',channel:'whatsapp',account,peer,body:'Reply',attempt:1});
  if(destination.endsWith('/official_meta_finish_reply')){result=JSON.parse(init.body);return Response.json(null);}
  assert.equal(destination,'https://graph.facebook.com/v27.0/'+account+'/messages');
  assert.equal(JSON.parse(init.body).to,peer);
  posts++;
  return graphBody===null?new Response(null,{status:graphCode}):Response.json(graphBody,{status:graphCode});
 });
 const request=token=>new Request('https://edge.test/official-meta-inbox/dispatch',{method:'POST',headers:{Authorization:'Bearer '+token}});
 assert.equal((await handler(request('bad'))).status,403);
 assert.equal((await handler(request(fixtures.OFFICIAL_META_WORKER_TOKEN))).status,204);
 assert.equal(result.p_status,'queued');
 graphBody=null;
 await handler(request(fixtures.OFFICIAL_META_WORKER_TOKEN));
 assert.equal(result.p_status,'uncertain');
 graphCode=502;
 await handler(request(fixtures.OFFICIAL_META_WORKER_TOKEN));
 assert.equal(result.p_status,'uncertain');
 allowFinalClaim=false;
 await handler(request(fixtures.OFFICIAL_META_WORKER_TOKEN));
 assert.equal(result.p_status,'failed');
 assert.equal(posts,3);
});

test('database deduplicates batches, quarantines ambiguous inquiries and restricts replies and reads', async()=>{
 const db=new PGlite();
 const migration=await readFile(new URL('../../supabase/migrations/20261121204909_official_meta_inbox.sql',import.meta.url),'utf8');
 try{
  const users=await setup(db);
  for(const [index,agency] of ['agency-six','agency-seven'].entries()){
   await db.query("select public.app_marketplace_web_inquiry($1,$2,'saudi','drive','driver',$3,'Fixture')",
    [String(index+1).repeat(64),randomUUID(),agency]);
  }
  const owners=(await db.query("select id,agency,staff from lead_routing.conversation where kind='inquiry' order by id")).rows;
  assert.deepEqual(owners.map(row=>row.agency),['agency-six','agency-seven']);
  await db.query("select set_config('test.subject',$1,false)",[users[owners[0].agency+owners[0].staff]]);
  await db.exec(migration);
  await db.exec(await readFile(new URL('../../supabase/migrations/20261121205756_official_meta_triage.sql',import.meta.url),'utf8'));
  const bind=i=>db.query("insert into lead_routing.official_meta_thread(channel,account,peer,inquiry) values ('whatsapp',$1,$2,$3) returning id",[account,peer,i]);
  const thread=(await bind(owners[0].id)).rows[0].id;
  const accept=(...events)=>db.query('select public.official_meta_accept($1::jsonb)',[JSON.stringify(events)]);
  await accept(whatsapp('wamid.1'),whatsapp('wamid.1'));
  await bind(owners[1].id);
  await accept(whatsapp('wamid.2'));
  assert.deepEqual((await db.query('select thread from lead_routing.official_meta_event order by id')).rows,[{thread},{thread:null}]);
  const triage=(await db.query('select * from public.official_meta_triage()')).rows;
  assert.equal(triage.length,1);
  const resolveTriage="select public.official_meta_resolve_triage($1,$2,$3,$4,$5,$6,$7,$8,'Verified inquiry reference')";
  const binding=[triage[0].id,account,peer,owners[1].id,owners[1].agency,owners[1].staff,1,users[owners[0].agency+owners[0].staff]];
  await assert.rejects(db.query(resolveTriage,[...binding.slice(0,6),999,binding[7]]),/INQUIRY_ASSIGNMENT_CHANGED/);
  await db.query(resolveTriage,binding);
  await assert.rejects(db.query(resolveTriage,binding),/EVENT_ALREADY_RESOLVED/);
  assert.equal((await db.query('select * from public.official_meta_triage()')).rows.length,0);
  const media=(await db.query("insert into lead_routing.official_meta_catalog (agency,channel,label,kind,provider_key,enabled) values ('agency-six','whatsapp','Fixture image','image','123456789',true) returning id")).rows[0].id;
  const photo=whatsapp('wamid.photo');
  photo.payload={...photo.payload,type:'image',text:undefined,image:{id:'123456789'}};
  photo.payload.context={id:'wamid.1'};
  await accept(photo);
  const photoId=(await db.query("select id from lead_routing.official_meta_event where event_key='wamid.photo'")).rows[0].id;
  await db.exec('set role authenticated');
  await assert.rejects(db.query('select public.official_meta_queue_reply($1,$2,$3,$4)',
    ['agency-six',thread,randomUUID(),'This must not queue']),/permission denied/);
  await assert.rejects(db.query('select public.official_meta_queue_catalog($1,$2,$3,$4)',
    ['agency-six',thread,randomUUID(),media]),/permission denied/);
  const replyControl=name=>readFile(new URL('../../supabase/reviewed-auth/official-meta-inbox/replies-'+name+'.sql',import.meta.url),'utf8');
  await db.exec('reset role');
  await db.exec(await replyControl('enable'));
  await db.exec('set role authenticated');
  assert.equal((await db.query("select * from public.official_meta_staff_messages('agency-six')")).rows.length,2);
  assert.deepEqual((await db.query("select public.official_meta_staff_attachment('agency-six',$1) attachment",[photoId])).rows,
   [{attachment:{channel:'whatsapp',key:'123456789'}}]);
  assert.deepEqual((await db.query("select public.official_meta_staff_attachment('agency-seven',$1) attachment",[photoId])).rows,
   [{attachment:null}]);
  assert.equal((await db.query("select * from public.official_meta_staff_messages('agency-seven')")).rows.length,0);
  await assert.rejects(db.query('select public.official_meta_accept($1::jsonb)',['[]']),/permission denied/);
  const reply="select public.official_meta_queue_reply($1,$2,'bbbbbbbb-0000-0000-0000-000000000001','Reply')";
  await assert.rejects(db.query(reply,['agency-seven',thread]),/INQUIRY_ACCESS_REQUIRED/);
  await db.query(reply,['agency-six',thread]);
  await db.query(reply,['agency-six',thread]);
  assert.equal((await db.query("select * from public.official_meta_staff_messages('agency-six')")).rows.length,3);
  await assert.rejects(db.query('select * from public.official_meta_triage()'),/permission denied/);
  const queueCatalog="select public.official_meta_queue_catalog($1,$2,$3,$4)";
  const mediaJob=randomUUID();
  await assert.rejects(db.query(queueCatalog,['agency-seven',thread,mediaJob,media]),/CATALOG_ITEM_UNAVAILABLE/);
  await db.query(queueCatalog,['agency-six',thread,mediaJob,media]);
  await db.query(queueCatalog,['agency-six',thread,mediaJob,media]);
  await db.exec('reset role');
  const claim=(await db.query('select public.official_meta_claim_reply() job')).rows[0].job;
  assert.equal(claim.account,account);
  assert.equal(claim.peer,peer);
  assert.equal(claim.attempt,1);
  await db.query("select public.official_meta_finish_reply($1,1,'accepted','wamid.sent')",[claim.key]);
  await accept({channel:'whatsapp',account,peer,key:'wamid.sent:delivered',kind:'receipt',
   payload:{id:'wamid.sent',status:'delivered'}});
  const history=(await db.query("select * from public.official_meta_staff_messages('agency-six')")).rows;
  assert.equal(history.find(row=>row.id===claim.key).delivery_status,'delivered');
  const claimedMedia=(await db.query('select public.official_meta_claim_reply() job')).rows[0].job;
  assert.equal(claimedMedia.key,mediaJob);
  const mediaPayload=(await db.query('select public.official_meta_catalog_for_claim($1,1) item',[mediaJob])).rows[0].item;
  assert.deepEqual(mediaPayload,{allowed:true,key:'123456789',kind:'image',locale:null});
  await db.query("update lead_routing.official_meta_reply set next_attempt=now()-interval '6 minutes' where request_id=$1",[mediaJob]);
  assert.equal((await db.query('select public.official_meta_recover_replies() n')).rows[0].n,1);
  assert.equal((await db.query('select public.official_meta_claim_reply() job')).rows[0].job,null);
  await accept({channel:'whatsapp',account,peer,key:'wamid.media:delivered',kind:'receipt',
    payload:{id:'wamid.media',status:'delivered',biz_opaque_callback_data:mediaJob}});
  assert.equal((await db.query('select public.official_meta_recover_replies() n')).rows[0].n,1);
  assert.equal((await db.query('select provider_id from lead_routing.official_meta_reply where request_id=$1',[mediaJob])).rows[0].provider_id,'wamid.media');
  const audit=(await db.query('select status from lead_routing.official_meta_reply_audit where request_id=$1 order by id',[claim.key])).rows;
  assert.deepEqual(audit.map(row=>row.status),['queued','sending','accepted']);
  await db.exec(await replyControl('pause'));
  await db.exec('set role authenticated');
  await assert.rejects(db.query(reply,['agency-six',thread]),/permission denied/);
  await assert.rejects(db.query(queueCatalog,['agency-six',thread,mediaJob,media]),/permission denied/);
  assert.ok((await db.query("select * from public.official_meta_staff_messages('agency-six')")).rows.length>0);
  await db.exec('reset role');
  const rollback=await readFile(new URL('../../supabase/rollbacks/20261121204909_official_meta_inbox.sql',import.meta.url),'utf8');
  await db.exec(rollback);
  assert.equal((await db.query('select count(*)::int n from lead_routing.official_meta_event')).rows[0].n,5);
 }finally{await db.close();}
});

test('structured dispatch uses scoped provider IDs and rechecks template approval',async()=>{
 let item={allowed:true,kind:'template',key:'inquiry_update',locale:'en_US'};
 let approval='REJECTED';
 let finish, sent;
 const handler=createOfficialMetaSender(name=>name==='OFFICIAL_META_WABA_MANAGEMENT_TOKEN'?'fixture-management':env(name),
 async(url,init)=>{
  const path=String(url);
  if(path.endsWith('/official_meta_recover_replies'))return Response.json(0);
  if(path.endsWith('/official_meta_claim_reply'))return Response.json({key:'fixture',channel:'whatsapp',account,peer,body:'Fixture label',attempt:1});
  if(path.endsWith('/official_meta_catalog_for_claim'))return Response.json(item);
  if(path.endsWith('/official_meta_finish_reply')){finish=JSON.parse(init.body);return new Response(null,{status:204});}
  if(path.includes('/1124770890155238/message_templates?')){
   assert.equal(init.headers.Authorization,'Bearer fixture-management');
   return Response.json({data:[{name:'inquiry_update',language:'en_US',status:approval,
    category:'UTILITY',components:[{type:'BODY',text:'Your inquiry has an update.'}]}]});
  }
  assert.equal(path,'https://graph.facebook.com/v27.0/'+account+'/messages');
  sent=JSON.parse(init.body);
  return Response.json({contacts:[{wa_id:peer}],messages:[{id:'wamid.mock'}]});
 });
 const request=()=>new Request('https://edge.test/dispatch',{method:'POST',headers:{
  Authorization:'Bearer '+fixtures.OFFICIAL_META_WORKER_TOKEN,
 }});
 assert.equal((await handler(request())).status,204);
 assert.equal(finish.p_status,'failed');
 assert.equal(sent,undefined);
 approval='APPROVED';
 await handler(request());
 assert.deepEqual(sent.template,{name:'inquiry_update',language:{code:'en_US'}});
 assert.equal(finish.p_status,'accepted');
 sent=undefined;
 item={allowed:true,kind:'template',key:'pl_medical_receipt_bn_v1',locale:'bn'};
 await handler(request());
 assert.equal(finish.p_status,'failed');
 assert.equal(sent,undefined);
 item={allowed:true,kind:'image',key:'123456789',locale:null};
 await handler(request());
 assert.deepEqual(sent.image,{id:'123456789'});
});
