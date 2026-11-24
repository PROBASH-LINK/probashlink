import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import test from 'node:test';
import {serveWorkspaceWithCentralReport} from '../../supabase/functions/_shared/central-report-route.ts';

const central = 'https://qxuxaymcsrjpzjserwzd.supabase.co';
const workspaces = {thawabet:'company-workspace',srp:'srp-workspace',ayman:'ayman-workspace'};
const subject = '00000000-0000-4000-8000-000000000001';

function edge(t, settings) {
  const previous = globalThis.Deno;
  let dispatch;
  globalThis.Deno = {env:{get:key=>settings[key]},serve:fn=>{dispatch=fn;}};
  t.after(()=>{
    if (previous===undefined) delete globalThis.Deno;
    else globalThis.Deno=previous;
  });
  return request=>dispatch(request);
}

test('only exact report reads on the pinned Central workspace override the two runtime settings',async t=>{
  const settings = {SUPABASE_URL:central,PROBASHLINK_CENTRAL_WRITES_ENABLED:'true',AYMAN_WORKSPACE_ENABLED:'false'};
  const send = edge(t,settings);
  const slug = workspaces.ayman;
  let request;
  serveWorkspaceWithCentralReport(slug,async (seen,read)=>{
    assert.equal(seen,request);
    return Response.json({
      mode:read('PROBASHLINK_DATABASE_MODE')??null,writes:read('PROBASHLINK_CENTRAL_WRITES_ENABLED'),
      agencyEnabled:read('AYMAN_WORKSPACE_ENABLED'),
    });
  });
  const call = (path,method='GET')=>{
    request=new Request(central+path,{method});
    return send(request);
  };
  const historical = {mode:null,writes:'true',agencyEnabled:'false'};
  const report = {...historical,mode:'central',writes:'false'};
  for (const path of ['/'+slug,'/functions/v1/'+slug]) {
    assert.deepEqual(await (await call(path+'?report=1')).json(),report);
    for (const method of ['POST','HEAD','OPTIONS','PATCH','PUT','DELETE']) {
      assert.deepEqual(await (await call(path+'?report=1',method)).json(),historical);
    }
    for (const suffix of ['', '?report=0','?view=operations','?report=1&report=1','?report=1&view=operations',
      '/other?report=1','/?report=1']) {
      assert.deepEqual(await (await call(path+suffix)).json(),historical);
    }
  }
  assert.deepEqual(await (await call('/srp-workspace?report=1')).json(),historical);
  const path='/'+slug+'?report=1';
  settings.SUPABASE_URL='https://agency.invalid';
  assert.deepEqual(await (await call(path)).json(),historical);
  settings.SUPABASE_URL=central;
  for (const [mode,readMode] of [['other',undefined],[undefined,'disabled'],['central','central-read-only']]) {
    Object.assign(settings,{PROBASHLINK_DATABASE_MODE:mode,PROBASHLINK_DASHBOARD_READ_MODE:readMode});
    assert.equal((await call(path)).status,503);
  }
  for (const [mode,readMode] of [['central',undefined],[undefined,'central-read-only']]) {
    Object.assign(settings,{PROBASHLINK_DATABASE_MODE:mode,PROBASHLINK_DASHBOARD_READ_MODE:readMode});
    assert.deepEqual(await (await call(path)).json(),report);
  }
});

test('three unprefixed entries keep JWT identity, explicit agency grants, native schema and AYMAN disable',async t=>{
  const publicKey = 'sb_publishable_' + randomBytes(16).toString('hex');
  const privateKey = 'sb_secret_' + randomBytes(16).toString('hex');
  const userBearer = 'Bearer ' + randomBytes(16).toString('hex');
  const settings = {SUPABASE_URL:central,SUPABASE_PUBLISHABLE_KEYS:JSON.stringify({default:publicKey}),
    SUPABASE_SECRET_KEYS:JSON.stringify({default:privateKey}),PROBASHLINK_CENTRAL_WRITES_ENABLED:'true'};
  const send=edge(t,settings);
  const transport=t.mock.method(globalThis,'fetch');
  for (const [company,slug] of Object.entries(workspaces)) {
    const prefix=company==='thawabet'?'company':company+'_company';
    settings[company.toUpperCase()+'_WORKSPACE_DATA_MODE']='destination';
    settings[company.toUpperCase()+'_DATA_URL']='https://stale.invalid';
    const calls=[];
    let scenario='delegated';
    transport.mock.mockImplementation(async(input,init)=>{
      const url=new URL(input);
      const name=url.pathname.split('/').at(-1);
      const headers=new Headers(init.headers);
      assert.equal(url.origin,central);
      assert.equal(init.redirect,'error');
      calls.push(name);
      if (['user','app_my_'+company+'_access','app_master_company_access'].includes(name)) {
        assert.equal(headers.get('authorization'),userBearer);
        assert.equal(headers.get('apikey'),publicKey);
        if (name==='user') return Response.json({id:subject,email_confirmed_at:'2026-01-01'});
        if (name==='app_my_'+company+'_access') {
          if(scenario==='wrong membership')return Response.json({company:'other',role:'owner'});
          if(scenario==='operations')return Response.json({company,role:'operations',name:'Sample',username:'sample'});
          if(scenario==='native')return Response.json({company,role:'admin',name:'Sample',username:'sample'});
          return Response.json(null);
        }
        assert.deepEqual(JSON.parse(init.body),{p_company:company});
        return Response.json({company,role:'owner',master:true,identityScope:'management',
          organizationId:'00000000-0000-4000-8000-000000000002',staffId:8,name:'Sample',username:'sample',
          authUserId:scenario==='wrong subject'?'00000000-0000-4000-8000-000000000003':subject});
      }
      assert.equal(headers.get('apikey'),privateKey);
      assert.equal(headers.has('authorization'),false);
      assert.deepEqual(JSON.parse(init.body),{p_auth_user_id:subject});
      if(name===prefix+'_workspace_overview')return Response.json({company,role:scenario==='native'?'admin':'owner',leads:2,newLeads:1});
      if(name===prefix+'_workspace_report')return Response.json({company:scenario==='wrong source'?'other':company,passports:6});
      if(name===prefix+'_messaging_readiness')return Response.json({company,conversations:2});
      assert.fail('Unexpected native RPC '+name);
    });
    await import('../../supabase/functions/'+slug+'/index.ts');
    const call=(authorized=true)=>send(new Request(central+'/functions/v1/'+slug+'?report=1',
      {headers:authorized?{authorization:userBearer}:{}}));
    const nativeCalls=[prefix+'_workspace_overview','user',prefix+'_workspace_report',prefix+'_messaging_readiness'];
    for(scenario of ['delegated','native']) {
      calls.length=0;
      const response=await call();
      assert.equal(response.status,200,company+' '+scenario);
      assert.deepEqual(await response.json(),{company,passports:6,conversations:2,messaging:{company,conversations:2}});
      assert.deepEqual(calls,['user','app_my_'+company+'_access',...(scenario==='delegated'?['app_master_company_access']:[]),...nativeCalls]);
    }
    for(scenario of ['wrong membership','wrong subject','operations']) {
      calls.length=0;
      assert.equal((await call()).status,403,company+' '+scenario);
      assert.ok(!calls.some(name=>name.startsWith(prefix+'_')));
    }
    scenario='wrong source';
    calls.length=0;
    assert.equal((await call()).status,503);
    assert.ok(!calls.includes(prefix+'_messaging_readiness'));
    calls.length=0;
    assert.equal((await call(false)).status,401);
    assert.deepEqual(calls,[]);
    if(company==='ayman') {
      settings.AYMAN_WORKSPACE_ENABLED='false';
      const off=await call();
      assert.equal(off.status,503);
      assert.equal((await off.json()).error,'AYMAN_WORKER_DISABLED');
      assert.deepEqual(calls,[]);
    }
  }
});
