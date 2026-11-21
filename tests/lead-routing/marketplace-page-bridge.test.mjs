import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,randomUUID} from 'node:crypto';
import {routeMarketplacePage} from '../../supabase/functions/company-messenger/marketplace-page-bridge.ts';
import {createMarketplaceChannel} from '../../supabase/functions/marketplace-channel/handler.ts';
import {enrollOfficialPage} from '../../supabase/functions/marketplace-channel/page-subscription.ts';
import {officialPage,officialApp} from '../../supabase/functions/marketplace-channel/marketplace-messenger.ts';

const central='https://qxuxaymcsrjpzjserwzd.supabase.co';
const shared=central+'/functions/v1/company-messenger',target=central+'/functions/v1/marketplace-channel/page';
const srp='1289416494265325';
const sign=(secret,raw)=>'sha256='+createHmac('sha256',secret).update(raw).digest('hex');
function fixture(){
 const vars={SUPABASE_URL:central,SUPABASE_SERVICE_ROLE_KEY:randomUUID(),PROBASHLINK_MARKETPLACE_PAGE_BRIDGE:'enabled',
   PROBASHLINK_MARKETPLACE_PAGE_TOKEN:randomUUID(),PROBASHLINK_MARKETPLACE_PAGE_APP_SECRET:randomUUID(),
   PROBASHLINK_MARKETPLACE_PAGE_VERIFY_TOKEN:randomUUID(),PROBASHLINK_MARKETPLACE_AGENT_MODE:'disabled'};
 const env=k=>vars[k], secret=vars.PROBASHLINK_MARKETPLACE_PAGE_APP_SECRET;
 const request=(ids,signingKey=secret)=>{
   const raw=JSON.stringify({object:'page',entry:ids.map(id=>({id,messaging:[]}))});
   return new Request(shared,{method:'POST',headers:{'Content-Type':'application/json','x-hub-signature-256':sign(signingKey,raw)},body:raw});
 };
 return {env,vars,secret,request};
}

test('bridge splits authenticated mixed batches and retries failures without leaking authorization headers',async()=>{
 const {env,vars,secret,request}=fixture();const official=[],legacy=[];
 let legacyStatus=200,upStatus=200;
 async function ids(req) {
   const raw=await req.text();assert.equal(req.headers.get('x-hub-signature-256'),sign(secret,raw));
   assert.equal(req.headers.get('authorization'),null);
   return JSON.parse(raw).entry.map(e=>e.id);
 }
 const old=async req=>{legacy.push(await ids(req));return Response.json({received:true},{status:legacyStatus});};
 const transport=async(url,init)=>{
   assert.equal(url,target);assert.equal(init.redirect,'error');
   official.push(await ids(new Request(url,init)));
   return Response.json({received:true},{status:upStatus});
 };
 assert.equal((await routeMarketplacePage(request([srp,officialPage]),env,old,transport)).status,200);
 assert.deepEqual(legacy,[[srp]]);assert.deepEqual(official,[[officialPage]]);
 upStatus=503;assert.equal((await routeMarketplacePage(request([srp,officialPage]),env,old,transport)).status,503);
 upStatus=200;legacyStatus=503;assert.equal((await routeMarketplacePage(request([srp,officialPage]),env,old,transport)).status,503);
 assert.equal((await routeMarketplacePage(request([officialPage],'other'),env,old,transport)).status,401);
 assert.equal(official.length,3);assert.equal(legacy.length,3);
 for(const req of [request([srp]),new Request(shared),new Request(shared+'/send',{method:'POST'})]){
   const response=await routeMarketplacePage(req,env,original=>{assert.equal(original,req);return Promise.resolve(new Response('original'));},()=>assert.fail());
   assert.equal(await response.text(),'original');
 }
 delete vars.PROBASHLINK_MARKETPLACE_PAGE_BRIDGE;
 const req=request([srp,officialPage]);
 await routeMarketplacePage(req,env,original=>{assert.equal(original,req);return Promise.resolve(new Response());},()=>assert.fail());
});

test('existing App callback can enroll just the official Page after a no-write probe reaches its dedicated receiver',async()=>{
 const {env}=fixture();const fields=['messages','messaging_postbacks','message_echoes','message_deliveries','message_reads'];
 let confirmed=false,enabled=false,persisted=0,subscribed=['feed'],posts=0;
 const receiver=createMarketplaceChannel(env,()=>assert.fail('probe scheduled AI'),async()=>{persisted++;assert.fail('probe wrote data');});
 async function call(url,init){
   const u=new URL(url);
   if(url===shared)return (await routeMarketplacePage(new Request(url,init),env,()=>assert.fail('probe reached agency'),
     (down,options)=>receiver(new Request(down,options)))).json();
   assert.equal(u.origin,'https://graph.invalid');
   if(u.pathname==='/me')return {id:officialPage};
   if(u.pathname==='/')return [{code:200,body:JSON.stringify({data:{is_valid:true,app_id:officialApp,scopes:['pages_manage_metadata','pages_messaging']}})}];
   if(u.pathname==='/'+officialApp+'/subscriptions')return {data:[{object:'page',active:true,callback_url:shared,fields}]};
   assert.equal(u.pathname,'/'+officialPage+'/subscribed_apps');
   if(init.method==='POST'){assert.equal(confirmed,true);posts++;subscribed=init.body.get('subscribed_fields').split(',');return {success:true};}
   return {data:[{id:officialApp,subscribed_fields:subscribed}]};
 }
 const response=await enrollOfficialPage(env,'https://graph.invalid',target,call,async()=>enabled=true,{
    dependencies:async required=>!required,provenBridge:async()=>confirmed=true});
 assert.equal(response.status,200);assert.equal(enabled,true);assert.equal(posts,1);assert.deepEqual(subscribed,['feed',...fields]);
 assert.equal(persisted,0);
});

test('disabled bridge passes normal traffic untouched and proves only the signed empty official Page probe',async()=>{
 const {env,vars,secret,request}=fixture();
 delete vars.PROBASHLINK_MARKETPLACE_PAGE_BRIDGE;
 vars.PROBASHLINK_MARKETPLACE_AGENT_MODE='enabled';
 let agency=0,forwarded=0,upstream=0,jobs=0;
 const receiver=createMarketplaceChannel(env,()=>{jobs++;},async()=>{upstream++;throw Error('Unexpected side effect');});
 const legacy=async()=>{agency++;return new Response('legacy');};
 const transport=(url,init)=>{forwarded++;assert.equal(url,target);return receiver(new Request(url,init));};
 const origin=async(req)=>routeMarketplacePage(req,env,legacy,transport);
 const nonce=randomUUID();
 const valid={object:'page',entry:[{id:officialPage,messaging:[]}],probashlink_bridge_probe:nonce};
 function signed(url,body,{key=secret,header='v1'}={}){
   const raw=typeof body==='string'?body:JSON.stringify(body);
   const headers={'Content-Type':'application/json','x-hub-signature-256':sign(key,raw)};
   if(header!==null) headers['x-probashlink-messenger-probe']=header;
   return new Request(url,{method:'POST',headers,body:raw});
 }
 const normal=request([srp,officialPage]);
 normal.clone=()=>assert.fail('normal traffic inspected while disabled');
 const passthrough=await routeMarketplacePage(normal,env,async req=>{
   assert.equal(req,normal);assert.equal(req.bodyUsed,false);return legacy();
 },transport);
 assert.equal(await passthrough.text(),'legacy');
 const result=await origin(signed(shared,valid));
 assert.equal(result.status,200);assert.deepEqual(await result.json(),{page:officialPage,bridge_probe:nonce});
 assert.equal((await origin(signed(shared,valid,{key:randomUUID()}))).status,401);
 assert.equal((await receiver(signed(target,valid,{key:randomUUID()}))).status,401);
 for(const invalid of [
   {...valid,entry:[{id:srp,messaging:[]}]},
   {...valid,entry:[...valid.entry,{id:srp,messaging:[]}]},
   {...valid,entry:[{id:officialPage,messaging:[{message:{text:'fixture'}}]}]},
   {...valid,entry:[{...valid.entry[0],changes:[]}]},
   {...valid,changes:[]},{...valid,probashlink_bridge_probe:'invalid'},
   {object:'page',entry:valid.entry}
 ]){
   assert.ok((await origin(signed(shared,invalid))).status>=400);
   assert.ok((await receiver(signed(target,invalid))).status>=400);
 }
 assert.equal((await origin(signed(shared,'{'))).status,400);
 assert.equal((await origin(signed(shared,valid,{header:'unknown'}))).status,400);
 assert.equal((await receiver(signed(target,valid,{header:null}))).status,400);
 assert.equal((await origin(signed(shared,' '.repeat(1025)))).status,413);
 assert.deepEqual({agency,forwarded,upstream,jobs},{agency:1,forwarded:1,upstream:0,jobs:0});
});
