import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,randomUUID} from 'node:crypto';

test('canonical signed handler retains Phase 3 numeric evidence, Phase 5 recovery and existing sender routing',async t=>{
  const origin='https://qxuxaymcsrjpzjserwzd.supabase.co';
  const official='1316430438228100', business='1388377416316756', other='5550100311';
  const secret='fixture_offline_receipt_signature', key=randomUUID(), timestamp=String(Math.floor(Date.now()/1000));
  const bindings=[official,other].map(account_id=>({channel:'whatsapp',account_id,enabled:true,verified_at:'yes',webhook_verified_at:'yes'}));
  const writes=[],background=[],unexpected=[];
  let handler,queueResult='central',evidenceResult=true;
  t.mock.method(globalThis,'fetch',async(address,init={})=>{
    const url=new URL(address);
    assert.equal(url.origin,origin);
    const name=url.pathname.split('/').pop(), input=JSON.parse(init.body||'{}');
    if(url.pathname==='/functions/v1/marketplace-channel/drain')return Response.json({accepted:true});
    if(name==='ai_settings')return Response.json([{key:'wa_app_secret',value:secret},{key:'wa_phone_id',value:official}]);
    if(name==='ai_channel_delivery' && input.p_action==='status')return Response.json({channels:bindings});
    if(name==='app_marketplace_accept_signed_event'){
      writes.push(['queue',input.p_args]);
      if(queueResult==='missing')return Response.json({code:'PGRST202'},{status:404});
      if(queueResult==='error')return Response.json({code:'42501'},{status:403});
      return Response.json(queueResult);
    }
    if(name==='app_wa_cloud_receipt'){writes.push(['evidence',input]);return Response.json(evidenceResult);}
    if(name==='ai_whatsapp_reaction'){writes.push(['reaction',input.p_data]);return Response.json({handled:false});}
    if(name==='ai_channel_delivery' && input.p_action==='receipt'){writes.push(['legacy',input.p_data]);return Response.json(true);}
    if(['app_ultramsg_config','app_operations_tick','ai_channel_delivery','ai_comment_delivery','app_whatsapp_notifications','app_rich_notifications'].includes(name))return Response.json([]);
    unexpected.push(name);throw Error('Unexpected offline RPC');
  });
  globalThis.Deno={env:{get:k=>k==='SUPABASE_URL'?origin:undefined},serve:fn=>{handler=fn;}};
  globalThis.EdgeRuntime={waitUntil:promise=>background.push(promise)};
  t.after(()=>{delete globalThis.Deno;delete globalThis.EdgeRuntime;});
  await import('../../supabase/functions/ai-channel/index.ts');
  const post=async(phone=official,waba=business,status='failed',errorCode=131047)=>{
    writes.length=0;
    const value={messaging_product:'whatsapp',metadata:{phone_number_id:phone},statuses:[{
      recipient_id:'5550100312',id:'wamid.fixture-receipt',biz_opaque_callback_data:key,
      status,timestamp,errors:[{code:errorCode,message:'raw provider error text'}],
    }]};
    const body=JSON.stringify({object:'whatsapp_business_account',entry:[{id:waba,changes:[{field:'messages',value}]}]});
    const response=await handler(new Request('https://fixture.invalid/functions/v1/ai-channel/meta',{method:'POST',body,
      headers:{'x-hub-signature-256':'sha256='+createHmac('sha256',secret).update(body).digest('hex')}}));
    await Promise.all(background.splice(0));
    return response.status;
  };
  assert.equal(await post(official,'wrong-business'),403);
  assert.deepEqual(writes,[]);
  assert.equal(await post(),200);
  assert.deepEqual(writes.map(([kind])=>kind),['queue','evidence']);
  const baseArgs={p_account:official,p_peer:'5550100312',p_provider:'wamid.fixture-receipt',p_key:key,
    p_status:'failed',p_at:new Date(Number(timestamp)*1000).toISOString()};
  assert.deepEqual(writes[0][1],{...baseArgs,p_channel:'whatsapp',error_code:'META_ERROR_131047'});
  assert.deepEqual(writes[1][1],{...baseArgs,p_error:131047});
  queueResult='pending';evidenceResult=false;
  assert.equal(await post(),200);
  assert.deepEqual(writes.map(([kind])=>kind),['queue','evidence']);
  queueResult='error';
  assert.equal(await post(),502);
  assert.deepEqual(writes.map(([kind])=>kind),['queue']);
  queueResult='missing';evidenceResult=true;
  assert.equal(await post(official,business,'delivered'),200);
  assert.deepEqual(writes.map(([kind])=>kind),['queue','evidence']);
  assert.equal(writes[1][1].p_error,null);
  assert.equal(await post(official,business,'failed','sensitive string'),200);
  assert.equal(writes[1][1].p_error,null);
  evidenceResult=false;
  assert.equal(await post(),200);
  assert.deepEqual(writes.map(([kind])=>kind),['queue','evidence','reaction','legacy']);
  evidenceResult=null;
  assert.equal(await post(),503);
  assert.deepEqual(writes.map(([kind])=>kind),['queue','evidence']);
  assert.equal(await post(other,'different-business'),200);
  assert.deepEqual(writes.map(([kind])=>kind),['reaction','legacy']);
  assert.deepEqual(unexpected,[]);
});
