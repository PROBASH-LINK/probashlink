import assert from 'node:assert/strict';
import test from 'node:test';

const central = 'https://qxuxaymcsrjpzjserwzd.supabase.co';
const functions = {thawabet:'company', srp:'srp', mahmuda:'mahmuda', ayman:'ayman'};
const subject = '00000000-0000-4000-8000-000000000001';

test('each Central Edge alias starts independently in dashboard-read mode, with opaque runtime keys and no write requests', async () => {
  const originalDeno = globalThis.Deno, originalFetch = globalThis.fetch;
  const publicKey = 'sb_publishable_fixture', secretKey = 'sb_secret_fixture';
  const settings = {
    SUPABASE_URL:central, PROBASHLINK_CENTRAL_WRITES_ENABLED:'true',
    SUPABASE_PUBLISHABLE_KEYS:JSON.stringify({default:publicKey}),
    SUPABASE_SECRET_KEYS:JSON.stringify({default:secretKey}),
  };
  let handler, boot = 0;
  globalThis.Deno = {env:{get:name => settings[name]}, serve:callback => {handler=callback;}};
  const register = async (prefix) => {
    handler = undefined;
    await import(`../../supabase/functions/central-${prefix}-workspace/index.ts?boot=${++boot}`);
    assert.equal(typeof handler,'function');
    return handler;
  };
  try {
    for (const [company,prefix] of Object.entries(functions)) {
      // Stale dedicated-project variables cannot select the staged database.
      settings[company.toUpperCase()+'_WORKSPACE_DATA_MODE'] = 'destination';
      settings[company.toUpperCase()+'_DATA_URL'] = 'https://unrelated.invalid';
      const serve = await register(prefix), calls = [];
      const url = central+'/functions/v1/central-'+prefix+'-workspace';
      const request = (query, method='GET') => new Request(url+query, {
        method, headers:{Authorization:'Bearer local-user-session','x-database-mode':'central'},
      });
      globalThis.fetch = async (input, init) => {
        const endpoint = new URL(input), headers = new Headers(init.headers);
        assert.equal(endpoint.origin,central);
        assert.equal(init.redirect,'error');
        const name = endpoint.pathname.split('/').at(-1);
        calls.push(name);
        if (name==='user' || name==='app_my_'+company+'_access') {
          assert.equal(headers.get('apikey'),publicKey);
          assert.equal(headers.get('authorization'),'Bearer local-user-session');
          return Response.json(name==='user' ? {id:subject,email_confirmed_at:'2026-01-01'} :
            {company,id:7,role:'staff',name:'Fixture',username:'fixture'});
        }
        assert.equal(headers.get('apikey'),secretKey);
        assert.equal(headers.has('authorization'),false);
        const args=JSON.parse(init.body);
        assert.equal(args.p_auth_user_id,subject);
        if (name.endsWith('company_workspace_overview')) return Response.json({company,role:'staff',leads:1,newLeads:0});
        if (name.endsWith('company_lead_conversation')) {
          assert.equal(args.p_create,false);
          return Response.json({company});
        }
        assert.fail('Unexpected business RPC '+name);
      };
      assert.equal((await serve(request(''))).status,200);
      assert.equal((await serve(request('?view=lead-chat&id=1'))).status,200);
      assert.ok(calls.some(name => name.endsWith('company_lead_conversation')));
      calls.length=0;
      for (const [query, method] of [
        ['?view=lead-chat&id=1','POST'], ['?view=chat-inbox','PATCH'], ['','HEAD'],
        ['?view=operations'], ['?module=staff'], ['?report=1&module=staff'], ['?report=1&report=1'],
        ['?view=chat&view=lead-chat'], ['?view=lead-chat&id=1&create=true'], ['?view=lead-chat&id=invalid'],
      ]) {
        assert.equal((await serve(request(query,method))).status,403,company+' '+query);
      }
      assert.deepEqual(calls,[]);
      assert.equal(settings.PROBASHLINK_DATABASE_MODE,undefined);
    }
    settings.SUPABASE_URL='https://yuiwevtkskpnadgxshoz.supabase.co';
    await assert.rejects(register('company'),/CENTRAL_WORKSPACE_NOT_CONFIGURED/);
    assert.equal(handler,undefined);
    settings.SUPABASE_URL=central;
    settings.PROBASHLINK_DATABASE_MODE='other';
    await assert.rejects(register('company'),/CENTRAL_WORKSPACE_NOT_CONFIGURED/);
    settings.PROBASHLINK_DATABASE_MODE='central';
    settings.PROBASHLINK_DASHBOARD_READ_MODE='central-read-only';
    await assert.rejects(register('company'),/CENTRAL_WORKSPACE_NOT_CONFIGURED/);
    assert.equal(handler,undefined);
  } finally {
    globalThis.fetch=originalFetch;
    if (originalDeno===undefined) delete globalThis.Deno;
    else globalThis.Deno=originalDeno;
  }
});
