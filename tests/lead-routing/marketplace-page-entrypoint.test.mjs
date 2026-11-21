import assert from 'node:assert/strict';
import {createHmac, randomUUID} from 'node:crypto';
import test from 'node:test';
import {officialPage} from '../../supabase/functions/marketplace-channel/marketplace-messenger.ts';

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

test('canonical Edge entrypoint preserves setup, reviewer isolation and independent WhatsApp routing', async t => {
  let handler;
  const background = [];
  const Deno = {env:{get:key=>config[key]},serve:callback=>{handler=callback;}};
  Object.assign(globalThis,{Deno,EdgeRuntime:{waitUntil:job=>background.push(job)}});
  t.after(()=>{delete globalThis.Deno;delete globalThis.EdgeRuntime;});
  const calls = [];
  const fetch = t.mock.method(globalThis,'fetch',async (url,init) => {
    const name = new URL(url).pathname.split('/').at(-1);
    calls.push(name);
    assert.equal(name,'app_marketplace_official_page_ingest');
    assert.equal(JSON.parse(init.body).p_peer,peer);
    return Response.json('central');
  });
  await import('../../supabase/functions/marketplace-channel/index.ts');
  assert.deepEqual(await (await handler(inbound())).json(),{received:true,mode:'setup_only',customer_intake:false,outbound_messaging:false});
  for (const path of ['staff-page-send','page-takeover','page-drain']) {
    assert.equal((await handler(new Request(root+path,{method:'POST'}))).status,403);
  }
  assert.equal((await (await handler(new Request(root+'staff-wa-template',{method:'POST'}))).json()).error,'TEMPLATE_PATH_PAUSED');
  assert.equal(background.length,0);
  assert.equal(fetch.mock.callCount(),0);

  config.PROBASHLINK_MARKETPLACE_PAGE_AUDIENCE='reviewers';
  config.PROBASHLINK_MARKETPLACE_PAGE_TESTERS='555010999';
  assert.deepEqual(await (await handler(inbound())).json(),{received:true});
  assert.equal(background.length,0);
  assert.equal(fetch.mock.callCount(),0);
  config.PROBASHLINK_MARKETPLACE_PAGE_TESTERS=peer;
  config.PROBASHLINK_MARKETPLACE_AGENT_MODE='disabled';
  assert.deepEqual(await (await handler(inbound())).json(),{received:true});
  assert.equal(background.length,1);
  await Promise.all(background);
  assert.deepEqual(calls,['app_marketplace_official_page_ingest']);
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
