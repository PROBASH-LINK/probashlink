import assert from 'node:assert/strict';
import test from 'node:test';
import {createHmac} from 'node:crypto';
import * as crypto from 'node:crypto';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
const root=process.cwd();
const files={relay:'src/lib/lead-routing/official-whatsapp-webhook.ts',http:'src/lib/security/http.ts',secrets:'src/lib/security/secrets.ts',access:'src/lib/security/access.ts'};
const cache={};
function load(name){
 if(cache[name])return cache[name];
 const sandboxModule={exports:{}};cache[name]=sandboxModule.exports;
 const code=ts.transpileModule(readFileSync(path.join(root,files[name]),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(code,{module:sandboxModule,exports:sandboxModule.exports,Request,Response,URL,URLSearchParams,TextDecoder,Uint8Array,Buffer,AbortSignal,console,require:id=>{
  if(id==='node:crypto')return crypto;
  const dependency=Object.keys(files).find(k=>id.endsWith('/'+k)||id==='./'+k);
  if(dependency)return load(dependency);
  // Unused Auth integrations are not exercised by this webhook harness.
  return {};
 }});return sandboxModule.exports;
}
const {createOfficialWhatsAppRelay,officialWhatsAppReceiver}=load('relay');
const secret=crypto.randomBytes(32).toString('hex'),token=crypto.randomBytes(32).toString('hex');
const defaults={OFFICIAL_META_NEXT_WEBHOOK_ENABLED:'true',OFFICIAL_META_INGRESS_ENABLED:'true',OFFICIAL_META_ENABLED_CHANNELS:'whatsapp',OFFICIAL_META_APP_SECRET:secret,OFFICIAL_META_VERIFY_TOKEN:token};
const packet=()=>({object:'whatsapp_business_account',entry:[{id:'1124770890155238',changes:[{field:'messages',value:{messaging_product:'whatsapp',metadata:{phone_number_id:'1495328603655136'},messages:[{id:'wamid.synthetic',from:'8801000000000',type:'text',text:{body:'synthetic test'}}]}}]}]});
const signed=(payload=packet(),alter=false)=>{const raw=JSON.stringify(payload);return new Request('http://localhost/api/whatsapp-official',{method:'POST',body:raw+(alter?' ':''),headers:{'x-hub-signature-256':'sha256='+createHmac('sha256',secret).update(raw).digest('hex')}});};
const handler=(transport,overrides={})=>createOfficialWhatsAppRelay(k=>({...defaults,...overrides})[k],transport);
const never=()=>assert.fail('Unapproved network access');
test('off by default, missing config and Preview gates never forward',async()=>{
 for(const flags of [{OFFICIAL_META_NEXT_WEBHOOK_ENABLED:undefined},{OFFICIAL_META_INGRESS_ENABLED:'false'},{OFFICIAL_META_ENABLED_CHANNELS:'messenger'},{OFFICIAL_META_APP_SECRET:undefined},{VERCEL_ENV:'preview'},{UPGRADE_PREVIEW:'true'},{APP_ENV:'isolated'}])assert.equal((await handler(never,flags)(signed())).status,503);
});
test('challenge requires exact token and confirmation from the existing receiver',async()=>{
 const url='http://localhost/api/whatsapp-official?hub.mode=subscribe&hub.challenge=01234&hub.verify_token=';
 const receive=handler(async(target,init)=>{assert.equal(target.origin+target.pathname,officialWhatsAppReceiver);assert.equal(target.searchParams.get('hub.verify_token'),token);assert.equal(init.redirect,'error');return new Response('01234');});
 const response=await receive(new Request(url+token));assert.equal(response.status,200);assert.equal(await response.text(),'01234');
 assert.equal((await handler(never)(new Request(url+'wrong'))).status,403);
 assert.equal((await handler(async()=>new Response('wrong'))(new Request(url+token))).status,503);
});
test('exact raw bytes and signature survive relay; no bearer or service secret is forwarded',async()=>{
 const request=signed();const expected=await request.clone().text();
 const response=await handler(async(target,init)=>{assert.equal(String(target),officialWhatsAppReceiver);assert.equal(new TextDecoder().decode(init.body),expected);assert.equal(init.headers['x-hub-signature-256'],request.headers.get('x-hub-signature-256'));assert.equal(init.headers.Authorization,undefined);assert.equal(init.headers.apikey,undefined);assert.equal(init.redirect,'error');return new Response(null,{status:200,headers:{'X-Official-Meta-Durable':'accepted'}});})(request);
 assert.equal(response.status,200);
 assert.equal((await handler(never)(signed(packet(),true))).status,401);
});
test('foreign WABA, phone and mixed batches are denied before forwarding',async()=>{
 for(const change of [p=>p.entry[0].id='foreign',p=>p.entry[0].changes[0].value.metadata.phone_number_id='foreign',p=>p.entry.push({id:'foreign',changes:p.entry[0].changes})]){const p=packet();change(p);assert.equal((await handler(never)(signed(p))).status,403);}
});
test('storage rejection, redirects and uncertain timeout return retryable 503 without leaking body',async()=>{
 for(const transport of [async()=>new Response(null,{status:200}),async()=>new Response('sensitive-upstream-error',{status:500}),async()=>new Response(null,{status:302}),async()=>{throw Error('sensitive-token');}]){const r=await handler(transport)(signed());assert.equal(r.status,503);assert.doesNotMatch(await r.text(),/sensitive/);}
});
test('unsupported identity is not silently ACKed; valid delivery receipts reach durable receiver',async()=>{
 const p=packet();delete p.entry[0].changes[0].value.messages[0].from;p.entry[0].changes[0].value.messages[0].from_user_id='BSUID.synthetic';
 assert.equal((await handler(never)(signed(p))).status,503);
 for(const status of ['sent','delivered','read','failed']){const p=packet();const value=p.entry[0].changes[0].value;delete value.messages;value.statuses=[{id:'wamid.synthetic',recipient_id:'8801000000000',status}];assert.equal((await handler(async()=>new Response(null,{status:200,headers:{'X-Official-Meta-Durable':'accepted'}}))(signed(p))).status,200);}
});
test('oversized signed body is rejected without network calls',async()=>{const p=packet();p.entry[0].changes[0].value.messages[0].text.body='x'.repeat(262145);assert.equal((await handler(never)(signed(p))).status,413);});

test('Next relay and existing Edge processor compose without changing bytes or retry identity',async()=>{
 const {createOfficialMetaInbox}=await import('../../supabase/functions/official-meta-inbox/handler.ts');
 const events=new Map();let available=true;
 const edge=createOfficialMetaInbox(k=>({...defaults,SUPABASE_URL:'https://fixture.invalid',SUPABASE_SERVICE_ROLE_KEY:'synthetic-service-key'})[k],async(url,init)=>{
  assert.equal(url.pathname,'/rest/v1/rpc/official_meta_accept');
  if(!available)return new Response(null,{status:503});
  for(const event of JSON.parse(init.body).events)events.set(event.key,event);
  return new Response(null,{status:204});
 });
 const relay=handler((url,init)=>edge(new Request(url,init)));
 assert.equal((await relay(signed())).status,200);
 assert.equal((await relay(signed())).status,200);
 assert.equal(events.size,1);
 assert.equal(events.get('wamid.synthetic').account,'1495328603655136');
 available=false;assert.equal((await relay(signed())).status,503);
});
