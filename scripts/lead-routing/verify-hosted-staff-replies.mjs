// Run against the Supabase Studio export to exercise its actual Deno entry point.
// The only transport in the runtime is this local fixture.
import assert from 'node:assert/strict';
import {randomUUID,webcrypto} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {prepareHostedStaffReplies} from './prepare-hosted-staff-replies.mjs';

const source=prepareHostedStaffReplies(await readFile(process.argv[2],'utf8'));
const central='https://qxuxaymcsrjpzjserwzd.supabase.co';
const sender='1316430438228100', recipient='15550100001';
const user='fixture-staff-session', service='fixture-service-role';
const env={SUPABASE_URL:central,SUPABASE_SERVICE_ROLE_KEY:service,SUPABASE_ANON_KEY:'fixture-publishable'};
for (const route of ['whatsapp','linked_whatsapp']) {
  const linked=route==='linked_whatsapp';
  const owner={id:23,subject:randomUUID(),agency:'thawabet',version:3,staff:'fixture-staff',channel:linked?'website':'whatsapp'};
  const allowedKey=randomUUID(), queuedKey=randomUUID();
  const accepted=new Set(), graph=[], checks=[], finished=[], unexpected=[];
  let activeKey, permission=true, afterReserve, handler;
  const fetch=async (url,init)=>{
    const target=new URL(url), name=target.pathname.split('/').at(-1);
    const args=init.body?JSON.parse(init.body):{};
    if (target.hostname==='graph.facebook.com') {
      assert.equal(target.pathname,'/v22.0/'+sender+'/messages');
      assert.equal(checks.at(-1),activeKey);assert.equal(permission,true);
      assert.equal(args.to,recipient);graph.push(activeKey);
      return Response.json({messaging_product:'whatsapp',contacts:[{wa_id:recipient}],messages:[{id:'wamid.fixture'}]});
    }
    assert.equal(target.origin,central);
    const auth=init.headers.Authorization;
    switch(name) {
      case 'app_marketplace_channel_settings':return Response.json({send_enabled:true});
      case 'app_marketplace_reply_identity':assert.equal(auth,'Bearer '+user);return Response.json(owner);
      case 'app_marketplace_verified_reply':return Response.json('Fixture text');
      case 'app_routing_begin_reply':
      case 'app_marketplace_contact_reply_begin':
        if(afterReserve)afterReserve();
        return Response.json(accepted.has(args.p_key)?{state:'accepted'}:{state:'ready',recipient,text:'Fixture text'});
      case 'app_marketplace_contact_available':return Response.json(true);
      case 'ai_settings':return Response.json([{key:'wa_phone_id',value:sender},{key:'wa_token',value:'fixture-provider'}]);
      case 'app_marketplace_staff_can_dispatch':
        assert.equal(auth,'Bearer '+user);
        assert.deepEqual(args,{p_id:23,p_key:activeKey,p_route:route,p_recipient:recipient});
        checks.push(activeKey);return Response.json(permission);
      case 'app_phase4_finish_staff_reply':
        assert.equal(auth,'Bearer '+service);assert.equal(args.p_route,route);assert.equal(args.p_key,activeKey);
        assert.equal(args.p_provider,'wamid.fixture');assert.equal(new Date(args.p_accepted_at).toISOString(),args.p_accepted_at);
        accepted.add(activeKey);finished.push(activeKey);return Response.json(true);
      case 'app_routing_finish_reply':
      case 'app_marketplace_contact_reply_finish':assert.equal(args.p_provider,null);return Response.json(true);
      default:unexpected.push(name);throw Error('Unsupported mock RPC');
    }
  };
  vm.runInNewContext(source,{fetch,Response,Request,Headers,URL,Uint8Array,TextEncoder,TextDecoder,
    AbortSignal,crypto:webcrypto,Deno:{serve:fn=>{handler=fn;},env:{get:key=>env[key]}},EdgeRuntime:{waitUntil:()=>{}}});
  async function submit(key){
    activeKey=key;
    return handler(new Request('https://fixture.invalid/'+(linked?'staff-contact-send':'staff-wa-send'),{
      method:'POST',headers:{Authorization:'Bearer '+user},body:JSON.stringify({id:23,request_id:key})}));
  }
  assert.equal((await submit(allowedKey)).status,200);assert.equal((await submit(allowedKey)).status,200);
  assert.deepEqual(graph,[allowedKey]);assert.deepEqual(finished,[allowedKey]);
  afterReserve=()=>{permission=false;};
  assert.equal((await submit(queuedKey)).status,409);
  afterReserve=undefined;
  assert.equal((await submit(queuedKey)).status,409);assert.equal((await submit(randomUUID())).status,409);
  assert.deepEqual(graph,[allowedKey]);assert.deepEqual(finished,[allowedKey]);assert.deepEqual(unexpected,[]);
  console.log(route+' verified: accepted once, current-user dispatch check, denied late dispatch, retry and new send suppressed');
}
