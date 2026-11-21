// The installed Central sender, run without a network. Only provider acceptance and credentials are simulated.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {homedir} from 'node:os';
import {join} from 'node:path';
import vm from 'node:vm';

const central='https://qxuxaymcsrjpzjserwzd.supabase.co';
const procedures=new Set(['app_marketplace_channel_settings','app_marketplace_reply_identity','app_marketplace_verified_reply',
  'app_routing_begin_reply','app_marketplace_staff_can_dispatch','app_marketplace_unsent_problem','app_phase4_finish_staff_reply','app_routing_finish_reply']);

export function hostedMahmudaSender(db,archive=process.env.PROBASH_TEST_MARKETPLACE_EDGE_ARCHIVE ||
  join(homedir(),'.local/share/probashlink/rollback/mahmuda-central-origin-20261121/marketplace-channel-v18.zip')){
  let handler,beforeDispatch;
  const graph=[],errors=[];
  const env={SUPABASE_URL:central,SUPABASE_ANON_KEY:'fixture-public',SUPABASE_SERVICE_ROLE_KEY:'fixture-service'};
  const source=execFileSync('unzip',['-p',archive,'index.ts'],{encoding:'utf8'});
  assert.equal(createHash('sha256').update(source).digest('hex'),'3a084bd1135ddb9bf76bb433744acba80fe3136dd601b78c970f89178b1a7b61','marketplace-channel v18');
  async function transport(url,init){
    const path=new URL(url),rpc=path.pathname.split('/').at(-1),args=JSON.parse(init.body??'{}');
    if(path.hostname==='graph.facebook.com'){
      assert.match(path.pathname,/^\/v\d+\.\d+\/1316430438228100\/messages$/);
      assert.equal(init.headers.Authorization,'Bearer fixture-wa');
      const provider='wamid.fixture.'+args.biz_opaque_callback_data;
      graph.push({peer:args.to,key:args.biz_opaque_callback_data,provider,sender:'1316430438228100'});
      return Response.json({messaging_product:'whatsapp',contacts:[{wa_id:args.to}],messages:[{id:provider,message_status:'accepted'}]});
    }
    assert.equal(path.origin,central);
    if(path.pathname==='/rest/v1/ai_settings')return Response.json([{key:'wa_token',value:'fixture-wa'},{key:'wa_phone_id',value:'1316430438228100'}]);
    assert.ok(procedures.has(rpc),rpc);
    const fields=Object.keys(args);
    assert.ok(fields.every(f=>/^p_[a-z_]+$/.test(f)));
    const token=init.headers.Authorization?.slice(7),service=token===env.SUPABASE_SERVICE_ROLE_KEY;
    assert.equal(service,!['app_marketplace_reply_identity','app_marketplace_staff_can_dispatch'].includes(rpc),rpc+' caller');
    if(!service)assert.match(token,/^[a-f0-9-]{36}$/);
    if(rpc==='app_marketplace_staff_can_dispatch'&&beforeDispatch){
      const action=beforeDispatch;beforeDispatch=null;await action();
    }
    const bindings=fields.map((f,i)=>f+' => $'+(i+1)).join(',');
    await db.exec('reset role');
    await db.query("select set_config('test.subject',$1,false)",[service?'':token]);
    await db.exec(service?'set role service_role':'set role authenticated');
    try{
      const {rows}=await db.query('select public.'+rpc+'('+bindings+') as result',Object.values(args));
      return Response.json(rows[0].result);
    }catch(error){
      errors.push([rpc,error.code]);return Response.json({code:error.code},403);
    }finally{await db.exec('reset role');}
  }
  vm.runInNewContext(source,{Deno:{env:{get:k=>env[k]},serve:entry=>{handler=entry;}},fetch:transport,
    crypto:globalThis.crypto,Request,Response,Headers,URL,URLSearchParams,TextDecoder,TextEncoder,Uint8Array,AbortSignal,console,atob,btoa},{filename:'marketplace-channel-v18.ts'});
  assert.equal(typeof handler,'function');
  return {graph,errors,atDispatch(action){beforeDispatch=action;},post(id,key,subject){
    return handler(new Request(central+'/functions/v1/marketplace-channel/staff-wa-send',{method:'POST',
      headers:{Authorization:'Bearer '+subject},body:JSON.stringify({id:Number(id),request_id:key})}));
  }};
}
