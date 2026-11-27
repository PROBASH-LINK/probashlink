import assert from 'node:assert/strict';
import {createHmac, randomUUID} from 'node:crypto';
import test from 'node:test';
import {officialPage,pageAudience} from '../../supabase/functions/marketplace-channel/marketplace-messenger.ts';

const central = 'https://qxuxaymcsrjpzjserwzd.supabase.co';
const root = central + '/functions/v1/marketplace-channel/';
const peer = '555010001';
const config = {
  SUPABASE_URL: central,
  SUPABASE_SERVICE_ROLE_KEY: 'local-fixture-staff-service-only',
  PROBASHLINK_MARKETPLACE_PAGE_TOKEN: 'local-fixture',
  PROBASHLINK_MARKETPLACE_PAGE_APP_SECRET: 'local-signing-fixture',
  PROBASHLINK_MARKETPLACE_PAGE_BRIDGE: 'enabled',
  PROBASHLINK_MARKETPLACE_PAGE_AUDIENCE: 'setup_only',
};
function inbound() {
  const body = JSON.stringify({object:'page',entry:[{id:officialPage,messaging:[{
    sender:{id:peer},recipient:{id:officialPage},timestamp:Date.now(),message:{mid:'fixture-mid',text:'Reviewer inquiry'}
  }]}]});
  const hash = createHmac('sha256',config.PROBASHLINK_MARKETPLACE_PAGE_APP_SECRET).update(body).digest('hex');
  return new Request(root+'page',{method:'POST',body,headers:{'x-hub-signature-256':'sha256='+hash}});
}

test('the deployed legacy Marketplace endpoint rejects retries without starting network or background work', async t => {
  let handler;
  const env = {...config};
  const fetch = t.mock.method(globalThis,'fetch',()=>assert.fail('Retired endpoint made an external call'));
  Object.assign(globalThis,{
    Deno:{env:{get:key=>env[key]},serve:callback=>{handler=callback;}},
    EdgeRuntime:{waitUntil:()=>assert.fail('Retired endpoint queued work')},
  });
  t.after(()=>{delete globalThis.Deno;delete globalThis.EdgeRuntime;});
  await import('../../supabase/functions/marketplace-channel/index.ts');
  for (const audience of ['setup_only','reviewers']) {
    env.PROBASHLINK_MARKETPLACE_PAGE_AUDIENCE=audience;
    env.PROBASHLINK_MARKETPLACE_PAGE_TESTERS=peer;
    for (const request of [inbound(),new Request(root+'page'),...['staff-page-send','page-takeover','page-drain','staff-wa-template'].map(
      path=>new Request(root+path,{method:'POST'}))]) {
      const response=await handler(request);
      assert.equal(response.status,410);
      assert.equal(response.headers.get('cache-control'),'no-store');
      assert.deepEqual(await response.json(),{error:'LEGACY_CUSTOMER_COMMUNICATION_RETIRED'});
    }
  }
  assert.equal(fetch.mock.callCount(),0);
});

test('the isolated historical handler records a signed Page event and retains its outbound reviewer allowlist', async () => {
  const {createMarketplaceChannel} = await import('../../supabase/functions/marketplace-channel/handler.ts');
  const env = {...config,PROBASHLINK_MARKETPLACE_AGENT_MODE:'disabled'};
  const setting=key=>env[key];
  assert.equal(pageAudience(setting),null);
  env.PROBASHLINK_MARKETPLACE_PAGE_AUDIENCE='reviewers';
  env.PROBASHLINK_MARKETPLACE_PAGE_TESTERS=peer;
  assert.equal(pageAudience(setting)(peer),true);
  assert.equal(pageAudience(setting)('555010999'),false);
  const calls=[],background=[];
  const handler=createMarketplaceChannel(setting,job=>background.push(job),async (url,init)=>{
    calls.push(new URL(url).pathname);
    const args=JSON.parse(init.body);
    assert.equal(args.p_channel,'messenger');assert.equal(args.p_kind,'message');
    assert.equal(args.p_args.p_peer,peer);
    return Response.json('central');
  });
  const unsigned=inbound();
  unsigned.headers.delete('x-hub-signature-256');
  assert.equal((await handler(unsigned)).status,401);
  assert.equal(calls.length,0);
  assert.deepEqual(await (await handler(inbound())).json(),{received:true});
  assert.equal(background.length,1);
  await Promise.all(background);
  assert.deepEqual(calls,['/rest/v1/rpc/app_marketplace_accept_signed_event']);
});

test('setup-only prevents a previously queued Messenger job from using the shared sender', async () => {
  const {createMarketplaceChannel} = await import('../../supabase/functions/marketplace-channel/handler.ts');
  const env = {...config,PROBASHLINK_MARKETPLACE_PAGE_AUDIENCE:'setup_only',PROBASHLINK_MARKETPLACE_AGENT_MODE:'enabled'};
  const job = {id:randomUUID(),lease:randomUUID(),disposition:'handover',text:'Fixture',offers:[]};
  const calls = [];
  const upstream = new Set();
  let claimed = false;
  const transport = async (url,init) => {
    upstream.add(new URL(url).origin);
    assert.equal(new URL(url).origin,central);
    const name = new URL(url).pathname.split('/').at(-1);
    const args = JSON.parse(init.body);
    calls.push(name);
    switch (name) {
      case 'app_marketplace_channel_settings': return Response.json({assistant_enabled:true});
      case 'ai_openai_config': return Response.json({});
      case 'app_marketplace_agent_claim': {
        const result = claimed ? null : job;
        claimed = true;
        return Response.json(result);
      }
      case 'app_marketplace_agent_decide': return Response.json({channel:'messenger',recipient:peer,text:'Fixture reply'});
      case 'app_marketplace_unsent_problem': assert.equal(args.p_code,'PAGE_UNAVAILABLE'); return Response.json(true);
      case 'app_marketplace_agent_finish': assert.equal(args.p_provider,null); return Response.json(true);
      default: assert.fail(name);
    }
  };
  const handler = createMarketplaceChannel(key=>env[key],()=>assert.fail(),transport);
  const result = await handler(new Request(root+'drain',{method:'POST',headers:{Authorization:'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY}}));
  assert.equal(result.status,200);
  assert.ok(calls.includes('app_marketplace_unsent_problem'));
  assert.ok(calls.includes('app_marketplace_agent_finish'));
  assert.deepEqual([...upstream],[central]);
});


test('retained Marketplace handler preserves setup, reviewer isolation and independent WhatsApp routing', async t => {
  const {createMarketplaceChannel} = await import('../../supabase/functions/marketplace-channel/handler.ts');
  const {routeCentralPage} = await import('../../supabase/functions/marketplace-channel/official-page/reviewers.ts');
  const {routeSetupOnly} = await import('../../supabase/functions/marketplace-channel/official-page/setup-only.ts');
  const {withInquiryTemplates} = await import('../../supabase/functions/marketplace-channel/wa-inquiry-template.ts');
  const env = {...config};
  const background = [];
  const calls = [];
  const transport = t.mock.fn(async (url,init) => {
    const name = new URL(url).pathname.split('/').at(-1);
    calls.push(name);
    assert.equal(name,'app_marketplace_official_page_ingest');
    assert.equal(JSON.parse(init.body).p_peer,peer);
    return Response.json('central');
  });
  // Exercise the pre-retirement composition without mounting it on the Edge entrypoint.
  const getEnv = key=>env[key];
  const wait = job=>background.push(job);
  const channel = createMarketplaceChannel(getEnv,wait,transport);
  const page = routeCentralPage(getEnv,channel,wait,transport);
  const handler = withInquiryTemplates(getEnv,routeSetupOnly(getEnv,page,transport),transport);
  assert.deepEqual(await (await handler(inbound())).json(),{received:true,mode:'setup_only',customer_intake:false,outbound_messaging:false});
  for (const path of ['staff-page-send','page-takeover','page-drain']) {
    assert.equal((await handler(new Request(root+path,{method:'POST'}))).status,403);
  }
  assert.equal((await (await handler(new Request(root+'staff-wa-template',{method:'POST'}))).json()).error,'TEMPLATE_PATH_PAUSED');
  assert.equal(background.length,0);
  assert.equal(transport.mock.callCount(),0);

  env.PROBASHLINK_MARKETPLACE_PAGE_AUDIENCE='reviewers';
  env.PROBASHLINK_MARKETPLACE_PAGE_TESTERS='555010999';
  assert.deepEqual(await (await handler(inbound())).json(),{received:true});
  assert.equal(background.length,0);
  assert.equal(transport.mock.callCount(),0);
  env.PROBASHLINK_MARKETPLACE_PAGE_TESTERS=peer;
  env.PROBASHLINK_MARKETPLACE_AGENT_MODE='disabled';
  assert.deepEqual(await (await handler(inbound())).json(),{received:true});
  assert.equal(background.length,1);
  await Promise.all(background);
  assert.deepEqual(calls,['app_marketplace_official_page_ingest']);
});
