import assert from 'node:assert/strict';
import test from 'node:test';
import {createHmac,randomUUID} from 'node:crypto';
import {createMarketplaceChannel} from '../../supabase/functions/marketplace-channel/handler.ts';

const ref = 'qxuxaymcsrjpzjserwzd';
const origin = 'https://' + ref + '.supabase.co';
const runtimeKey = 'fixture-internal-edge-worker-credential';
const projectKey = 'sb_secret_' + randomUUID();
const foreignKey = 'sb_secret_' + randomUUID();
const bearer = key => ({Authorization:'Bearer ' + key});
const publicKey = 'sb_publishable_fixture_only';
const jwtFixture = (role, project = ref, signer = 'fixture-primary') => {
  const json = data => Buffer.from(JSON.stringify(data)).toString('base64url');
  const payload = json({alg:'HS256',typ:'JWT'}) + '.' + json({ref:project,role});
  return payload + '.' + createHmac('sha256',signer).update(payload).digest('base64url');
};

test('drain authorizes an exact internal key or an independently verified Central service credential', async () => {
  const settings = '/rest/v1/rpc/app_marketplace_channel_settings';
  const worker = '/rest/v1/rpc/app_marketplace_agent_claim';
  const serviceJwt = jwtFixture('service_role');
  const cases = [
    ['ai-channel runtime bearer', bearer(runtimeKey), 200, 0],
    ['Vercel opaque bearer', bearer(projectKey), 200, 1],
    ['opaque apikey', {apikey:projectKey}, 200, 1],
    ['separately approved Central service JWT', bearer(serviceJwt), 200, 1],
    ['unrecognized service key', bearer(foreignKey), 403, 1],
    ['service JWT disallowed by gateway', bearer(jwtFixture('service_role', ref, 'fixture-secondary')), 403, 1],
    ['foreign project', bearer(jwtFixture('service_role','other-project')), 403, 0],
    ['authenticated staff', bearer(jwtFixture('authenticated')), 403, 0],
    ['anonymous JWT', bearer(jwtFixture('anon')), 403, 0],
    ['public key', {apikey:publicKey}, 403, 0],
    ['missing', {}, 403, 0],
    ['unavailable project gateway', bearer(projectKey), 403, 1, 'unavailable'],
    ['incomplete settings', bearer(projectKey), 403, 1, 'shape'],
  ];
  const env = name => ({SUPABASE_URL:origin,SUPABASE_SERVICE_ROLE_KEY:runtimeKey,OPENAI_API_KEY:'fixture-only'})[name];
  for (const [label,headers,status,expectedChecks,proofCase] of cases) {
    let checks = 0, claims = 0;
    const send = async (address, options) => {
      const url = new URL(address);
      assert.equal(url.origin,origin);
      const h = new Headers(options.headers);
      assert.equal(options.method,'POST');
      assert.equal(options.redirect,'error');
      const key = h.get('apikey');
      if (key === runtimeKey) {
        assert.equal(h.get('authorization'),'Bearer ' + runtimeKey);
        if (url.pathname === worker) {
          claims++;
          return Response.json(null);
        }
        assert.equal(url.pathname,settings);
        return Response.json({assistant_enabled:true,send_enabled:false});
      }
      checks++;
      assert.equal(url.pathname,settings);
      assert.equal(options.body,'{}');
      assert.equal(options.credentials,'omit');
      assert.equal(h.get('authorization'),key.startsWith('sb_secret_') ? null : 'Bearer ' + key);
      if (proofCase === 'unavailable') return Response.json({}, {status:503});
      if (proofCase === 'shape') return Response.json({assistant_enabled:true});
      if (key !== projectKey && key !== serviceJwt) return Response.json({}, {status:401});
      return Response.json({assistant_enabled:true,send_enabled:false});
    };
    const handler = createMarketplaceChannel(env, () => assert.fail('unexpected background worker'), send);
    const res = await handler(new Request(origin+'/functions/v1/marketplace-channel/drain',{method:'POST',headers}));
    assert.equal(res.status,status,label);
    assert.equal(checks,expectedChecks,label);
    assert.equal(claims,status === 200 ? 1 : 0,label);
    assert.deepEqual(await res.json(),status === 200 ? {processed:true} : {error:'DENIED'},label);
  }
});
