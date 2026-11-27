import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import test from 'node:test';
import {createOfficialMetaInbox} from '../../supabase/functions/official-meta-inbox/handler.ts';

const config={SUPABASE_URL:'https://database.test',SUPABASE_SERVICE_ROLE_KEY:'fixture-service-key',OFFICIAL_META_ENABLED_CHANNELS:'whatsapp,messenger',OFFICIAL_META_INGRESS_ENABLED:'true',OFFICIAL_META_APP_SECRET:'fixture-app-secret',OFFICIAL_META_VERIFY_TOKEN:'fixture-verify-token'};
const phone='1495328603655136',waba='1124770890155238',page='1444015505466912',peer='123456789';
const message=(id='wamid.fixture')=>({id,from:peer,type:'text',text:{body:'Synthetic test'},referral:{source_type:'ad',source_id:'1234567890',ctwa_clid:'fixture-click'}});
const receipt=status=>({id:'wamid.reply',recipient_id:peer,status});
const packet=value=>({object:'whatsapp_business_account',entry:[{id:waba,changes:[{field:'messages',value:{messaging_product:'whatsapp',metadata:{phone_number_id:phone},...value}}]}]});
const signed=payload=>{const body=JSON.stringify(payload);return new Request('https://edge.test/official-meta-inbox',{method:'POST',body,headers:{'x-hub-signature-256':'sha256='+createHmac('sha256',config.OFFICIAL_META_APP_SECRET).update(body).digest('hex')}});};
const handler=(transport,overrides={})=>createOfficialMetaInbox(name=>({...config,...overrides})[name],transport);
const never=()=>assert.fail('Unexpected storage/provider request');
function captureWarnings(ctx){const rows=[];ctx.mock.method(console,'warn',(...args)=>rows.push(args));return rows;}
function accepted(response){assert.equal(response.status,200);assert.equal(response.headers.get('x-official-meta-durable'),'accepted');}

test('valid WhatsApp referral payload and provider key pass unchanged to the existing RPC',async()=>{
 const payload=message();let calls=0;
 const receive=handler(async(url,init)=>{calls++;assert.equal(String(url),'https://database.test/rest/v1/rpc/official_meta_accept');assert.equal(init.redirect,'error');assert.deepEqual(JSON.parse(init.body),{events:[{channel:'whatsapp',account:phone,key:payload.id,peer,kind:'message',payload}]});return new Response(null,{status:204});});
 accepted(await receive(signed(packet({messages:[payload]}))));assert.equal(calls,1);
});

test('all supported delivery states are persisted under the existing stable receipt keys',async()=>{
 const statuses=['sent','delivered','read','failed'].map(receipt);let rows;
 accepted(await handler(async(_url,init)=>{rows=JSON.parse(init.body).events;return Response.json(null);})(signed(packet({statuses}))));
 assert.deepEqual(rows.map(row=>row.key),statuses.map(s=>'wamid.reply:'+s.status));assert.deepEqual(rows.map(row=>row.payload),statuses);
});

test('permanently invalid/unsupported messages are terminally ignored, logged only as counts, and never marked durable',async ctx=>{
 const warnings=captureWarnings(ctx);
 const response=await handler(never)(signed(packet({messages:[{...message(),from:'bsuid.unsupported'},{from:peer},{...message(),id:'bad?identifier'},null]})));
 assert.equal(response.status,200);assert.equal(response.headers.get('x-official-meta-durable'),null);
 assert.deepEqual(warnings,[['OFFICIAL_META_PERMANENTLY_IGNORED',{invalidMessages:4,invalidReceipts:0,invalidCollections:0}]]);
 const log=JSON.stringify(warnings);for(const privateValue of [peer,'bsuid.unsupported',config.OFFICIAL_META_APP_SECRET,config.SUPABASE_SERVICE_ROLE_KEY,'Synthetic test'])assert.equal(log.includes(privateValue),false);
});

test('permanently unsupported receipts/collections do not cause endless provider retries',async ctx=>{
 const warnings=captureWarnings(ctx);
 const r=await handler(never)(signed(packet({messages:{invalid:'collection'},statuses:[receipt('future-unsupported'),{...receipt('read'),recipient_id:'bsuid.unsupported'},null]})));
 assert.equal(r.status,200);assert.equal(r.headers.get('x-official-meta-durable'),null);
 assert.deepEqual(warnings[0][1],{invalidMessages:0,invalidReceipts:3,invalidCollections:1});
});

test('mixed batches persist supported records before acknowledging or logging terminal discards',async ctx=>{
 const warnings=captureWarnings(ctx);let persisted=false;
 const receive=handler(async(_url,init)=>{assert.equal(warnings.length,0);const rows=JSON.parse(init.body).events;assert.equal(rows.length,1);assert.equal(rows[0].key,'wamid.valid');persisted=true;return new Response(null,{status:204});});
 accepted(await receive(signed(packet({messages:[message('wamid.valid'),{...message('wamid.invalid'),from:'unsupported'}]}))));
 assert.equal(persisted,true);assert.equal(warnings[0][1].invalidMessages,1);
});

test('RPC errors, throttling, asynchronous acceptance and partial responses remain retryable',async ctx=>{
 const warnings=captureWarnings(ctx);
 for(const status of [202,206,400,401,403,409,429,500,503]){
  const r=await handler(async()=>new Response(null,{status}))(signed(packet({messages:[message(),{from:'unsupported'}]})));
  assert.equal(r.status,503,'storage status '+status);assert.equal(r.headers.get('x-official-meta-durable'),null);
 }
 assert.equal(warnings.length,0,'no successful-discard acknowledgement before supported records persist');
});

test('network and timeout exceptions are retryable and reveal no upstream error detail',async()=>{
 for(const error of [new TypeError('transport failed'),new DOMException('timed out','TimeoutError')]){
  const response=await handler(async()=>{throw error;})(signed(packet({messages:[message()]})));
  assert.equal(response.status,503);assert.equal(response.headers.get('x-official-meta-durable'),null);assert.equal(await response.text(),'');
 }
});

test('200 headers followed by an interrupted body do not establish durable persistence',async()=>{
 const broken=new ReadableStream({start(controller){controller.error(new Error('broken transport'));}});
 const r=await handler(async()=>new Response(broken,{status:200}))(signed(packet({messages:[message()]})));
 assert.equal(r.status,503);assert.equal(r.headers.get('x-official-meta-durable'),null);
});

test('a retry after an uncertain commit preserves the existing deduplication key',async()=>{
 const stored=new Set();let calls=0;
 const receive=handler(async(_url,init)=>{calls++;for(const row of JSON.parse(init.body).events)stored.add(JSON.stringify([row.channel,row.account,row.kind,row.key]));if(calls===1)throw new TypeError('response lost after commit');return new Response(null,{status:204});});
 const payload=packet({messages:[message()]});assert.equal((await receive(signed(payload))).status,503);accepted(await receive(signed(payload)));assert.equal(calls,2);assert.equal(stored.size,1);
});

test('signature validation still precedes classification, storage and logging',async ctx=>{
 const warnings=captureWarnings(ctx),request=signed(packet({messages:[{from:'unsupported'}]}));request.headers.set('x-hub-signature-256','sha256='+'0'.repeat(64));
 assert.equal((await handler(never)(request)).status,401);assert.equal(warnings.length,0);
});

test('foreign accounts, disabled channels and paused ingress retain their existing gates',async ctx=>{
 const warnings=captureWarnings(ctx),foreign=packet({messages:[message()]});foreign.entry[0].id='999999';
 const r=await handler(never)(signed(foreign));assert.equal(r.status,200);assert.equal(r.headers.get('x-official-meta-durable'),null);
 assert.equal((await handler(never,{OFFICIAL_META_ENABLED_CHANNELS:'messenger'})(signed(packet({messages:[{from:'unsupported'}]})))).status,200);
 assert.equal((await handler(never,{OFFICIAL_META_INGRESS_ENABLED:'false'})(signed(packet({messages:[message()]})))).status,503);assert.equal(warnings.length,0);
});

test('Messenger delivery fan-out still uses the same receiver and stable provider IDs',async()=>{
 let stored;
 const receive=handler(async(_url,init)=>{stored=JSON.parse(init.body).events;return new Response(null,{status:204});});
 accepted(await receive(signed({object:'page',entry:[{id:page,messaging:[{sender:{id:peer},recipient:{id:page},delivery:{mids:['mid.first','mid.second'],watermark:1234}}]}]})));
 assert.deepEqual(stored.map(row=>row.key),['delivery:mid.first','delivery:mid.second']);assert.equal(stored.every(row=>row.channel==='messenger'&&row.account===page),true);
});
