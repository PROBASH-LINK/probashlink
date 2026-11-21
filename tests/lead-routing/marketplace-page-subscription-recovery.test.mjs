import test from 'node:test';
import assert from 'node:assert/strict';
import {enrollOfficialPage} from '../../supabase/functions/marketplace-channel/page-subscription.ts';
import {officialPage,officialApp} from '../../supabase/functions/marketplace-channel/marketplace-messenger.ts';

const fields=['messages','messaging_postbacks','message_echoes','message_deliveries','message_reads'];
const graph='https://graph.invalid', callback='https://receiver.invalid/page';
function fixture() {
  const state={installed:['feed'],reads:0,posts:0,enrollments:0,readFailure:0,
    lostPost:false,ignorePost:false,dropFeed:false,central:'accepted'};
  const graphCall=async (address,request)=>{
    const path=new URL(address).pathname;
    if(path==='/me') return {id:officialPage};
    if(path==='/') return [{code:200,body:JSON.stringify({data:{is_valid:true,app_id:officialApp,
      scopes:['pages_messaging','pages_manage_metadata']}})}];
    if(path==='/'+officialApp+'/subscriptions')
      return {data:[{object:'page',active:true,callback_url:callback,fields}]};
    assert.equal(path,'/'+officialPage+'/subscribed_apps');
    if(request.method==='POST') {
      state.posts++;
      const desired=request.body.get('subscribed_fields').split(',');
      if(!state.ignorePost) state.installed=desired.filter(f=>f!=='feed'||!state.dropFeed);
      if(state.lostPost) throw Error('test POST timeout');
      return {success:true};
    }
    assert.equal(request.method,undefined);
    if(++state.reads===state.readFailure) throw Error('test GET timeout');
    return {data:state.installed===null?[]:[{id:officialApp,subscribed_fields:[...state.installed]}]};
  };
  const vars={PROBASHLINK_MARKETPLACE_PAGE_TOKEN:'test-only',PROBASHLINK_MARKETPLACE_PAGE_APP_SECRET:'test-only',
    PROBASHLINK_MARKETPLACE_PAGE_VERIFY_TOKEN:'test-only'};
  const enroll=()=>enrollOfficialPage(key=>vars[key],graph,callback,graphCall,async()=>{
    state.enrollments++;
    if(state.central==='unknown') throw Error('test RPC timeout');
    return state.central==='accepted';
  });
  return {state,enroll};
}

test('an indeterminate POST can finish on positive read-back including all original fields',async()=>{
  const {state,enroll}=fixture();state.lostPost=true;
  const response=await enroll();
  assert.deepEqual(await response.json(),{page:officialPage,subscribed:true});
  assert.deepEqual(state.installed,['feed',...fields]);
  assert.deepEqual([state.posts,state.reads,state.enrollments],[1,2,1]);
});

test('a missing preserved field or unavailable read-back prevents Central enrollment',async()=>{
  for (const unavailable of [false,true]) {
    const {state,enroll}=fixture();state.dropFeed=true;state.readFailure=unavailable?2:0;
    const response=await enroll();const body=await response.json();
    assert.equal(response.status,unavailable?503:409);
    assert.equal(body.error,unavailable?'PAGE_SUBSCRIPTION_READBACK_UNAVAILABLE':'PAGE_SUBSCRIPTION_UNCONFIRMED');
    assert.equal(body.meta_write,'acknowledged');assert.equal(body.central_enrollment,'not_attempted');
    assert.deepEqual(body.prior_fields,['feed']);assert.equal(body.readback_available,!unavailable);
    assert.deepEqual(body.observed_fields,unavailable?null:fields);
    assert.deepEqual([state.posts,state.enrollments],[1,0]);
  }
});

test('the Central result remains distinct from confirmed Meta fields, and retry skips the Meta write',async()=>{
  for (const central of ['declined','unknown']) {
    const {state,enroll}=fixture();state.central=central;state.installed=null;
    const response=await enroll();const body=await response.json();
    assert.equal(response.status,central==='declined'?409:503);
    assert.equal(body.central_enrollment,central==='declined'?'declined':'unconfirmed');
    assert.deepEqual(body.prior_fields,null);assert.deepEqual(body.observed_fields,fields);
    assert.deepEqual([body.app,body.page],[officialApp,officialPage]);
    state.central='accepted';
    assert.equal((await enroll()).status,200);
    assert.deepEqual([state.posts,state.reads,state.enrollments],[1,3,2]);
  }
});

test('inventory failure and an unconfirmed POST do not enroll or perform a second provider write',async()=>{
  const {state,enroll}=fixture();state.readFailure=1;
  const before=await enroll();
  assert.equal((await before.json()).error,'PAGE_SUBSCRIPTION_INVENTORY_UNAVAILABLE');
  assert.deepEqual([state.posts,state.enrollments],[0,0]);
  state.ignorePost=true;state.lostPost=true;
  const after=await enroll();
  const body=await after.json();
  assert.equal(body.meta_write,'unconfirmed');assert.deepEqual(body.observed_fields,['feed']);
  assert.equal(body.central_enrollment,'not_attempted');
  assert.deepEqual([state.posts,state.enrollments],[1,0]);
});
