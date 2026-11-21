import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { PGlite } from '@electric-sql/pglite';
import { projectPublicContact } from '../../src/components/market/contact-settings.ts';
import { setup } from '../lead-routing/central-marketplace-fixture.mjs';
import { setupInformationDirectory } from '../lead-routing/information-routing-fixture.mjs';

const load = path => readFile(new URL('../../'+path,import.meta.url),'utf8');
const rpc = 'select public.app_marketplace_catalog() as result';

test('catalog keeps its existing anonymous projection and follows live WhatsApp readiness',async()=>{
  const db=new PGlite();
  try{
    await setup(db);
    await setupInformationDirectory(db);
    await db.exec(`create table ai_private.channels(account_id text,channel text,enabled boolean,verified_at timestamptz,webhook_verified_at timestamptz);
      create table ai_private.delivery_jobs(account_id text,channel text,peer text);
      create table public.ai_settings(key text,value text);`);
    for(const file of ['supabase/migrations/20261120010000_marketplace_communication.sql',
      'supabase/migrations/20261121000200_marketplace_information_routing.sql','scripts/lead-routing/bootstrap-information-routing.sql'])
      await db.exec(await load(file));
    const catalog=async()=> (await db.query(rpc)).rows[0].result;
    const previous=await catalog();
    await db.exec(await load('supabase/migrations/20261121002100_marketplace_whatsapp_entry_readiness.sql'));
    assert.deepEqual(await catalog(),{...previous,whatsappReady:false});
    await db.exec("insert into ai_private.channels values('1316430438228100','whatsapp',true,now(),now());"+
       "update lead_routing.marketplace_agent_control set meta_replies_enabled=true");
    await db.exec('set role anon');
    assert.deepEqual(await catalog(),{...previous,whatsappReady:true});
    await assert.rejects(db.query('select * from ai_private.channels'),e=>e.code==='42501');
    await db.exec('reset role');
    for(const change of [
      "update lead_routing.ingress_control set new_peer_lane='legacy'",
      "update lead_routing.ingress_control set allocation_paused=true",
      "update ai_private.channels set webhook_verified_at=null",
      "update ai_private.channels set enabled=false",
      "update ai_private.channels set account_id='11111'",
      "update lead_routing.marketplace_agent_control set meta_replies_enabled=false",
      "update lead_routing.marketplace_write_control set enabled=false",
      "insert into public.ai_settings values('training_mode','true')",
      "update lead_routing.staff set available=false",
      "delete from ai_private.test_chat_eligible",
      "update lead_routing.campaign_agency set enabled=false",
    ]){
      await db.exec('begin');
      await db.exec(change);
      assert.equal((await catalog()).whatsappReady,false,change);
      await db.exec('rollback');
    }
  }finally{await db.close();}
});

test('server-side link requires affirmative catalog and release switches for central contact',async()=>{
  const config=await load('src/components/market/MarketContactConfig.tsx');
  const parser=await load('src/components/market/central-catalog.server.ts');
  const dependencies={
    'server-only':{},react:{cache:f=>f},'react/jsx-runtime':{jsx:(type,props)=>props},
    './MarketContactContext':{},'./contact-settings':{projectPublicContact},
    '@/lib/lead-routing/communication-mode':{centralCommunicationEnabled:()=>true},
    '@/lib/security/owner-pilot':{},'@/lib/security/public-auth-config':{},'./catalog':{},'./public-catalog.server':{},
  };
  function compile(source,env){
    const js=ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
    const exports={};
    runInNewContext(js,{exports,process:{env},require:key=>{assert.ok(key in dependencies,key);return dependencies[key]}});
    return exports;
  }
  const env={PROBASHLINK_MARKETPLACE_WHATSAPP_ENTRY:'enabled'};
  const {centralDirectory}=compile(parser,env);
  const component=compile(config,env).default;
  for(const value of [undefined,null,'true',false,true]){
    const {whatsappReady}=centralDirectory({offerings:[],agencies:[],whatsappReady:value});
    const contact=component({whatsappReady}).value;
    if(value===true) assert.equal(contact?.number,'8801321586501');
    else assert.equal(contact,null);
  }
  env.PROBASHLINK_WA_ROUTING_PHONE_ID='5550100';
  assert.equal(component({whatsappReady:true}).value,null);
  env.PROBASHLINK_WA_ROUTING_PHONE_ID='1316430438228100';
  assert.equal(component({whatsappReady:true}).value?.number,'8801321586501');
  env.NEXT_PUBLIC_PROBASHLINK_WA_NUMBER='15550100123';
  assert.equal(component({whatsappReady:true}).value,null);
  delete env.NEXT_PUBLIC_PROBASHLINK_WA_NUMBER;
  delete env.PROBASHLINK_MARKETPLACE_WHATSAPP_ENTRY;
  assert.equal(component({whatsappReady:true}).value,null);
  dependencies['@/lib/lead-routing/communication-mode'].centralCommunicationEnabled=()=>false;
  env.NEXT_PUBLIC_PROBASHLINK_WA_NUMBER='15550100123';
  assert.equal(component({}).value?.number,'15550100123');
});
