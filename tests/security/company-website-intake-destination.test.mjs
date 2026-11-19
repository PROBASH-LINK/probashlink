import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {PGlite} from '@electric-sql/pglite';
import {publicAuthConfiguration} from '../../src/lib/security/public-auth-config.ts';
const make=(path,deps,globals={})=>{
 const text=readFileSync(new URL('../../'+path,import.meta.url),'utf8');
 const code=ts.transpileModule(text,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mod={exports:{}};vm.runInNewContext(code,{module:mod,exports:mod.exports,require:key=>deps[key]||{},process:{env:{}},URL,Response,Request,AbortSignal,...globals});return mod.exports;
};
const project=make('src/lib/companies/business-project.ts',{'../security/public-auth-config':{publicAuthConfiguration}});
class AccessError extends Error{constructor(status,code){super(code);this.status=status;}}
const {websiteIntakeDestination}=make('src/lib/companies/website-intake-destination.ts',{'./business-project':project,'@/lib/security/access':{AccessError}});
const central='https://qxuxaymcsrjpzjserwzd.supabase.co';
for(const company of ['mahmuda','ayman']){
 const prefix=company.toUpperCase(),ref=project.companyProjectRefs[company],url=project.companyDataOrigin(company);
 const other=company==='mahmuda'?'AYMAN':'MAHMUDA';
 test(company+' normal web intake uses only that target, preserves pending/assigned semantics and never resends to Central',async()=>{
  const key='sb_secret_'+prefix+'012345678901234567890123',env={
   [prefix+'_DATA_URL']:url,[prefix+'_DATA_PUBLIC_KEY']:'sb_publishable_fixture012345678901234567890',[prefix+'_DATA_SERVICE_ROLE_KEY']:key,
   [prefix+'_DATA_WRITES_ENABLED']:'true',[prefix+'_WORKSPACE_DATA_MODE']:'destination',[prefix+'_WEBSITE_INTAKE_MODE']:'destination',SUPABASE_SERVICE_ROLE_KEY:'legacy'
  };
  assert.equal(websiteIntakeDestination(company,{}),null);
  for(const changed of [{[prefix+'_DATA_URL']:central},{[prefix+'_DATA_WRITES_ENABLED']:'false'},{[other+'_DATA_SERVICE_ROLE_KEY']:key},{[prefix+'_WEBSITE_INTAKE_MODE']:'unexpected'}])assert.throws(()=>websiteIntakeDestination(company,{...env,...changed}));
  let legacy=0,centralCalls=0,responseStatus=200,assigned='pending',hasOwner=false;const calls=[];
  const route=make('src/app/api/website-chat/route.ts',{
   '@/lib/companies/website-intake-destination':{websiteIntakeDestination:id=>websiteIntakeDestination(id,env)},
   '@/lib/companies/public-chat-company':{publicRequestCompany:()=>company,publicChatOrigin:()=>true},
   '@/lib/companies/catalog':{companyServices:{[company]:{functionPrefix:company}}},
   '@/lib/security/preview-write-policy':{previewRuntime:()=>false},'@/lib/security/http':{readJson:r=>r.json()},
   '@/lib/companies/server-config':{requireLegacyWebsiteChannel:()=>{legacy++;throw Error('Unexpected legacy call')}},
   '@/lib/security/auth-config':{authConfiguration:()=>{centralCalls++;throw Error('Unexpected Auth call')}},
   'next/headers':{cookies:async()=>({get:()=>({value:'ab'.repeat(32)})})},'@/lib/live-chat/website-voice-server':{websiteVoiceTokenHash:()=> 'cd'.repeat(32)}
  },{process:{env},fetch:async(dest,init)=>{
    assert.equal(dest,url+'/rest/v1/rpc/company_owned_website_intake');assert.equal(init.headers.apikey,key);assert.equal(init.headers.Authorization,undefined);assert.equal(init.redirect,'error');
    const body=JSON.parse(init.body);assert.equal(body.p_company,company);assert.equal(body.p_project,ref);calls.push(body);
    return Response.json(responseStatus===200?{success:true,company,receipt_id:body.p_request_id,routing_state:assigned,has_lead:hasOwner,has_assignee:hasOwner}:{code:'55000'},{status:responseStatus});
  }}).POST;
  const id=crypto.randomUUID();const request=()=>new Request('https://example.invalid/api/website-chat',{method:'POST',body:JSON.stringify({company,action:'intake',request_id:id,consent:true,kind:'inquiry',name:'Fixture',mobile:'fixture',text:'Synthetic test'})});
  assert.equal((await route(request())).status,200);assigned='assigned';assert.equal((await route(request())).status,503);hasOwner=true;assert.equal((await route(request())).status,200);
  responseStatus=503;assert.equal((await route(request())).status,503);assert.equal(legacy,0);assert.equal(centralCalls,0);assert.equal(calls.length,4);assert.deepEqual(calls[0],calls[3]);
 });
 test(company+' closed ingress requires its recognized native intake and one-owner ingestion implementation',async()=>{
  const db=new PGlite();try{
   await db.exec('create role anon;create role authenticated;create role service_role;create schema lead_inbox;create table lead_inbox.installation(singleton boolean,agency text,project_ref text)');
   const sql=readFileSync(new URL('../../supabase/destination-migrations/'+company+'/20261119020000_owned_website_intake.sql',import.meta.url),'utf8');await assert.rejects(db.exec(sql),/UNVERIFIED_DESTINATION/);await db.exec('rollback');
   await db.query('insert into lead_inbox.installation values(true,$1,$2)',[company,ref]);await db.exec(sql);
   const args=[ref,company,crypto.randomUUID(),'a'.repeat(64),'fixture','fixture','fixture',true,'inquiry'];
   const call=(values=args)=>db.query('select public.company_owned_website_intake($1,$2,$3,$4,$5,$6,$7,$8,$9)',values);
   for(const r of ['anon','authenticated']){await db.exec('set role '+r);await assert.rejects(call(),e=>e.code==='42501');await db.exec('reset role');}
   await db.exec('set role service_role');await assert.rejects(call(),/WEBSITE_NATIVE_INTAKE_NOT_READY/);
   await assert.rejects(call(['another',...args.slice(1)]),/UNVERIFIED_DESTINATION/);await db.exec('reset role');
   await db.exec(`create function public.app_${company}_website_intake(uuid,text,text,text,text,boolean,text) returns jsonb language sql as $$select '{"success":true}'::jsonb$$;create schema ai_private;create function ai_private.customer_chat_ingest(text,uuid,uuid,boolean,text) returns void language sql as $$select$$;set role service_role;`);
   await assert.rejects(call(),/WEBSITE_NATIVE_INTAKE_NOT_READY/);
  }finally{await db.close();}
 });
}
