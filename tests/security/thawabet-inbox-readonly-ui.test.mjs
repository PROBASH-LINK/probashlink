import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import {createJiti} from 'jiti';
import * as React from 'react';
import * as jsx from 'react/jsx-runtime';
import {renderToStaticMarkup} from 'react-dom/server';

const root=new URL('../../',import.meta.url);
const load=createJiti(import.meta.url);
const chatHelpers=load(new URL('src/lib/companies/chat-inbox.ts',root).pathname);
const catalog=load(new URL('src/lib/companies/catalog.ts',root).pathname);

function moduleUnderTest(path,dependencies,globals={}) {
  const source=readFileSync(new URL(path,root),'utf8');
  const options={module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX};
  const script=ts.transpileModule(source,{compilerOptions:options}).outputText;
  const exports={};
  vm.runInNewContext(script,{exports,require:id=>dependencies[id]??{},URL,URLSearchParams,AbortSignal,...globals});
  return exports;
}

test('the four Central and legacy THAWABET inboxes receive the server-side read-only flag',()=>{
  const compare=(env,expected)=>{
    const {isCompanyInboxReadOnly}=moduleUnderTest('src/lib/companies/inbox-readonly-mode.ts',{}, {process:{env}});
    for(const company of Object.keys(catalog.companies))assert.equal(isCompanyInboxReadOnly(company),expected(company));
  };
  compare({},()=>false);
  // Any explicit legacy override fails closed, including blank or unsupported destination modes.
  for(const value of ['', 'destination','destination-read-only','verified-snapshot-read-only']){
    compare({THAWABET_INBOX_DATA_MODE:value},company=>company==='thawabet');
  }
  const liveWrites={PROBASHLINK_DATABASE_MODE:'central',PROBASHLINK_CENTRAL_WRITES_ENABLED:'true'};
  compare(liveWrites,()=>false);
  for(const mode of [{PROBASHLINK_DATABASE_MODE:'central'},{...liveWrites,PROBASHLINK_CENTRAL_WRITES_ENABLED:'false'},
    {...liveWrites,VERCEL_ENV:'preview'}, {...liveWrites,APP_ENV:'isolated'}, {...liveWrites,UPGRADE_PREVIEW:'true'},
    {PROBASHLINK_DASHBOARD_READ_MODE:'central-read-only'}, {...liveWrites,PROBASHLINK_DASHBOARD_READ_MODE:'central-read-only'},
    {...liveWrites,PROBASHLINK_DATABASE_MODE:'invalid'}]){
    compare(mode,company=>company!=='alislah');
  }
  for(const [path,argument] of [
    ['src/app/management/companies/thawabet/page.tsx',"'thawabet'"],
    ['src/app/management/companies/[company]/page.tsx','company'],
    ['src/app/admin/companies/[company]/[module]/page.tsx','company'],
  ])assert.ok(readFileSync(new URL(path,root),'utf8').includes('inboxReadOnly={isCompanyInboxReadOnly('+argument+')}'));
});

test('the persistent calling host mounts only supported company transports',()=>{
  let path;
  const {StaffCallingHost:Host}=moduleUnderTest('src/components/live-chat/StaffCallingHost.tsx',{
    react:React,'react/jsx-runtime':jsx,'next/navigation':{usePathname:()=>path},
    'next/dynamic':{default:()=>({company})=>React.createElement('span',null,company)},
    '@/lib/live-chat/human-calling':load(new URL('src/lib/live-chat/human-calling.ts',root).pathname),
    '@/lib/live-chat/calling-company':load(new URL('src/lib/live-chat/calling-company.ts',root).pathname),
  },{process:{env:{}}});
  const render=(allowThawabetCalling,children=null)=>renderToStaticMarkup(React.createElement(Host,{allowThawabetCalling},children));
  path='/management/companies/thawabet';
  assert.equal(render(false),'');
  assert.equal(render(false,React.createElement(Host,{allowThawabetCalling:true})),'');
  assert.equal(render(true),'<span>thawabet</span>');
  for(const [url,company] of [['/management/dashboard','alislah'],['/management/companies/ayman','ayman'],['/management/companies/mahmuda','mahmuda']]){
    path=url;
    assert.equal(render(false),'<span>'+company+'</span>');
  }
});

test('read-only chat adapter preserves company reads, removes messaging writes and never creates a missing lead chat',async()=>{
  const requests=[];
  const fakeFetch=async(path,options={})=>{
    requests.push([path,options.method??'GET']);
    return Response.json({company:'thawabet',conversationId:null});
  };
  const leads=moduleUnderTest('src/components/companies/ThawabetLeadInbox.tsx',{
    '@/lib/supabase':{isReadOnlyPreview:false},
    '@/lib/companies/chat-inbox':{
      ...chatHelpers,openCompanyLeadConversation:(company,id,readOnly)=>chatHelpers.openCompanyLeadConversation(company,id,readOnly,fakeFetch),
    },
  });
  const {createCompanyChatAdapter}=moduleUnderTest('src/components/companies/ThawabetChats.tsx',{
    'react/jsx-runtime':{jsx:()=>null},
    'next/dynamic':{default:()=>null},
    './ThawabetLeadInbox':leads,
    './ThawabetFollowUps':{createCompanyFollowUps:()=>({})},
    '@/lib/companies/catalog':catalog,
    '@/lib/companies/preview-reader':{createCompanyReaders:()=>({})},
    '@/lib/companies/chat-delivery-fetch':{createCompanyDeliveryFetch:()=>fakeFetch},
  },{fetch:fakeFetch});
  const scoped=createCompanyChatAdapter('thawabet',true);
  assert.equal(scoped.inboxReadOnly,true);
  assert.equal(scoped.leads.readOnly,true);
  assert.equal(scoped.leads.saveCallOutcome,undefined);
  await assert.rejects(scoped.leads.updateStatus({id:1,status:'New'},'Interested'),/unavailable/);
  await assert.rejects(scoped.leads.openConversation(1),/write access/);
  assert.deepEqual(requests,[['/api/companies/thawabet/lead-chat?id=1','GET']]);
  for(const operation of ['action','send','markRead','reactions','internalReactions','deliveryFetch','customerPanel']){
    assert.equal(scoped[operation],undefined);
    assert.ok(createCompanyChatAdapter('thawabet')[operation]);
    assert.equal(createCompanyChatAdapter('srp',true)[operation],undefined);
  }
  for(const read of ['messages','readInboxPage','groupRead'])assert.equal(typeof scoped[read],'function');
});
