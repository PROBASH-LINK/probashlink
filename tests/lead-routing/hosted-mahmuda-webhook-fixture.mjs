// Execute the exported v88 Deno.serve callback with an isolated Postgres connection and no network.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash,createHmac,randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {homedir} from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';

const archiveDigest='9ab452163298a05b17f54eb8a38fd9c8b44dc58903e5883fa94acbabb8bf5eed';
const account='1316430438228100',business='1388377416316756';
const base='https://fixture.invalid';
const secret=randomBytes(32).toString('hex');
const incorrectSecret=randomBytes(32).toString('hex');
const service='isolated-service',binding={channel:'whatsapp',account_id:account,enabled:true,verified_at:'verified',webhook_verified_at:'verified'};
const procedures={
  app_marketplace_wa_dispatch:['p_account','p_event','p_recipient','p_at','p_content','p_proof'],
  app_marketplace_identity_hold:['p_business','p_account','p_event','p_kind','p_payload'],
  app_wa_cloud_receipt:['p_account','p_peer','p_provider','p_key','p_status','p_at','p_error'],
};

export function hostedMahmudaWebhook(db, archive=process.env.PROBASH_TEST_AI_CHANNEL_V88 ||
  path.join(homedir(),'.local/share/probashlink/rollback/mahmuda-central-origin-20261121/ai-channel-v88.zip')) {
  assert.equal(createHash('sha256').update(readFileSync(archive)).digest('hex'),archiveDigest,'expected exported ai-channel v88');
  const legacyEvents=[],legacyReceipts=[],drains=[],calls=[],errors=[],unexpected=[],background=[];
  let handler;
  const environment={SUPABASE_URL:base,SUPABASE_SERVICE_ROLE_KEY:service,META_WHATSAPP_APP_SECRET:secret};
  async function fetchOffline(url,init={}) {
    const target=new URL(url), name=target.pathname.split('/').at(-1);
    if(target.origin!==base){unexpected.push(target.origin);throw Error('Offline webhook fixture prohibits network');}
    const p=JSON.parse(init.body||'{}');
    assert.equal(init.headers.Authorization,'Bearer '+service);
    if(target.pathname==='/functions/v1/marketplace-channel/drain'){drains.push(name);return Response.json({});}
    if(target.pathname==='/rest/v1/ai_settings')return Response.json([{key:'wa_phone_id',value:account}]);
    if(target.pathname.startsWith('/rest/v1/rpc/')){
      if(Object.hasOwn(procedures,name)){
        const fields=procedures[name];
        assert.deepEqual(Object.keys(p).sort(),[...fields].sort());
        // Independent service connection leaves any Staff session in the test runner unchanged.
        const pg=await db.connect();
        try{
          await pg.query('set role service_role');
          calls.push(name);
          const placeholders=fields.map((_,i)=>'$'+(i+1)).join(',');
          const {rows}=await pg.query('select public.'+name+'('+placeholders+') as result',fields.map(field=>p[field]));
          return Response.json(rows[0].result);
        }catch(error){
          errors.push({name,code:error.code});
          return Response.json({code:error.code||'DB_ERROR'},{status:503});
        }finally{await pg.end();}
      }
      if(name==='ai_channel_delivery'){
        if(p.p_action==='status')return Response.json({channels:[binding]});
        if(p.p_action==='ingest'){legacyEvents.push(p.p_data.event_id);return Response.json({});}
        if(p.p_action==='receipt'){legacyReceipts.push(p.p_data.provider_id);return Response.json({});}
        if(p.p_action==='pending')return Response.json([]);
      }
      if(name==='alislah_ksa_notice_delivery')return Response.json(false);
      if(name==='ai_whatsapp_reaction'&&p.p_action==='receipt')return Response.json({handled:false});
      if(['ai_comment_delivery','app_rich_notifications','app_whatsapp_notifications'].includes(name)&&p.p_action==='pending')return Response.json([]);
      if(['app_ultramsg_config','app_operations_tick'].includes(name))return Response.json({});
    }
    unexpected.push(target.pathname);throw Error('Unexpected webhook dependency');
  }
  const context=vm.createContext({
    Deno:{env:{get:key=>environment[key]},serve:entry=>{handler=entry;}},
    EdgeRuntime:{waitUntil:work=>background.push(work)},fetch:fetchOffline,
    Request,Response,Headers,URL,URLSearchParams,AbortSignal,TextEncoder,TextDecoder,Uint8Array,ArrayBuffer,
    crypto:globalThis.crypto,atob,btoa,Blob,FormData,console,
  });
  const modules=new Map();
  function load(member){
    if(modules.has(member))return modules.get(member);
    assert.match(member,/^source\/[\w./-]+\.ts$/);
    const source=execFileSync('unzip',['-p',archive,member],{encoding:'utf8'});
    const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
    const exports={};modules.set(member,exports);
    const run=vm.runInContext('(function(exports,require){'+js+'\n})',context,{filename:member});
    run(exports,relative=>load(path.posix.join(path.posix.dirname(member),relative)));
    return exports;
  }
  load('source/index.ts');assert.equal(typeof handler,'function');
  const stamp=value=>String(Math.floor((value instanceof Date?Number(value)/1000:value??Date.now()/1000)));
  async function post(value,{waba=business,phoneId=account,signature=true}={}){
    const raw=JSON.stringify({object:'whatsapp_business_account',entry:[{id:waba,changes:[{field:'messages',value:{
      messaging_product:'whatsapp',metadata:{phone_number_id:phoneId},...value,
    }}]}]});
    const digest=createHmac('sha256',signature===true?secret:incorrectSecret).update(raw).digest('hex');
    const result=await handler(new Request(base+'/functions/v1/ai-channel/meta',{method:'POST',
      headers:{'x-hub-signature-256':'sha256='+digest},body:raw}));
    await Promise.all(background.splice(0));
    assert.deepEqual(unexpected,[],'unexpected background or external request');
    return result;
  }
  return {legacyEvents,legacyReceipts,drains,calls,errors,
    postMessage(peer,id,text,options={}){
      return post({messages:[{from:peer,id,timestamp:stamp(options.timestamp),type:'text',text:{body:text},
        ...(options.replyTo||options.forwarded?{context:{
          ...(options.replyTo?{id:options.replyTo,from:peer}:{}),...(options.forwarded?{forwarded:true}:{})
        }}:{}),...(options.message||{})}]},options);
    },
    postReceipt(peer,provider,status,options={}){
      return post({statuses:[{recipient_id:peer,id:provider,status,timestamp:stamp(options.timestamp),
        ...(options.key?{biz_opaque_callback_data:options.key}:{})}]},options);
    },
  };
}
