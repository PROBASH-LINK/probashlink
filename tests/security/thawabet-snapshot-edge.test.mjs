import assert from 'node:assert/strict';
import test from 'node:test';
import {readThawabetSnapshot} from '../../supabase/functions/thawabet-inbox-snapshot/handler.ts';

const central='https://qxuxaymcsrjpzjserwzd.supabase.co',target='https://yuiwevtkskpnadgxshoz.supabase.co';
const env={SUPABASE_URL:target, THAWABET_CENTRAL_PUBLIC_KEY:'central-public-fixture',SUPABASE_PUBLISHABLE_KEYS:'{"default":"sb_publishable_fixture"}',SUPABASE_SECRET_KEYS:'{"default":"sb_secret_fixture"}'};
const member={company:'thawabet',role:'staff',id:'4'};
const subject='10000000-0000-4000-8000-000000000001';
const water={company:'thawabet',role:'staff',staff_id:'4',sha256:'a'.repeat(64)};
const query='view=lead-inbox&status=all';
async function check(options={}){
  const events=[];let digests=0;
  const request=new Request(target+'/functions/v1/thawabet-inbox-snapshot?'+(options.query??query),{method:options.method??'GET',headers:{Authorization:options.authorization??'Bearer synthetic-user'}});
  const response=await readThawabetSnapshot(request,k=>env[k],async(url,init)=>{
    const path=new URL(url).pathname,h=new Headers(init.headers);
    events.push(path);assert.equal(init.redirect,'error');
    if(path==='/rest/v1/rpc/thawabet_snapshot_readonly'){
      assert.equal(new URL(url).origin,target);assert.equal(h.get('authorization'),null);
      assert.equal(h.get('apikey'),'sb_secret_fixture');
      const args=JSON.parse(init.body);
      assert.equal(args.p_auth_user_id,subject);assert.equal(args.p_central_role,'staff');assert.equal(args.p_central_staff,'4');
      assert.equal(args.p_arguments.p_ownership_sha256,water.sha256);
      return Response.json(options.result??{company:'thawabet',asOf:'2026-11-19T10:00Z',rows:[]},{status:options.readStatus??200});
    }
    assert.equal(new URL(url).origin,central);assert.equal(h.get('authorization'),'Bearer synthetic-user');assert.equal(h.get('apikey'),env.THAWABET_CENTRAL_PUBLIC_KEY);
    if(path==='/auth/v1/user')return Response.json({id:subject,email_confirmed_at:'verified'},{status:options.authStatus??200});
    if(path.endsWith('/app_my_thawabet_access'))return Response.json(options.member===undefined?member:options.member);
    if(path.endsWith('/app_employee_onboarding_status'))return Response.json(options.onboarding??'ready');
    if(path.endsWith('/app_thawabet_snapshot_ownership'))return Response.json(options.digests?.[digests++]??water);
    throw Error('Unexpected identity path');
  });
  return {response, events};
}

test('bounded reader verifies Central identity, active member, onboarding and two ownership attestations on every successful read',async()=>{
  const {response,events}=await check();assert.equal(response.status,200);
  assert.deepEqual(events.map(s=>s.split('/').at(-1)),['user','app_my_thawabet_access','app_employee_onboarding_status','app_thawabet_snapshot_ownership','thawabet_snapshot_readonly','app_thawabet_snapshot_ownership']);
  assert.equal(response.headers.get('cache-control'),'private, no-store');
});
test('unsigned, wrong company, inactive onboarding and delegated or unbound identities cannot select records',async()=>{
  for(const [options,status] of [[{authorization:''},401],[{authStatus:401},401],[{authStatus:503},503],[{member:null},403],[{member:{...member,company:'srp'}},403],[{member:{...member,role:'owner'}},403],[{member:{...member,id:'4x'}},403],[{onboarding:'pending'},403],[{method:'POST'},405],[{query:query+'&p_auth_user_id='+subject},400],[{query:query+'&view=chat'},400]]){
    const res=await check(options);assert.equal(res.response.status,status);assert.ok(!res.events.includes('/rest/v1/rpc/thawabet_snapshot_readonly'));
  }
});
test('retains no response when Central owner set or actor role changes, or destination rejects the principal',async()=>{
  for(const [settings,status] of [[{digests:[{},water]},503],[{digests:[water,{...water,sha256:'b'.repeat(64)}]},503],[{digests:[water,{...water,role:'admin'}]},503],[{digests:[water,{...water,staff_id:'5'}]},503],[{result:{code:'42501'},readStatus:403},403],[{result:{company:'srp',rows:['forbidden']}},503]]){
    const {response}=await check(settings);assert.equal(response.status,status);assert.deepEqual(Object.keys(await response.json()),['error']);
  }
});

test('a mismatched subject in the destination inbox page is rejected before the Next profile is applied',async()=>{
  const {response}=await check({query:'view=chat-inbox',result:{company:'thawabet',asOf:'2026-11-19T10:00Z',
    draftScope:{company:'thawabet',userId:'20000000-0000-4000-8000-000000000002'},actor:{admin:false},rows:[]}});
  assert.equal(response.status,503);assert.deepEqual(await response.json(),{error:'COMPANY_DATA_AUTHORIZATION_UNAVAILABLE'});
});
