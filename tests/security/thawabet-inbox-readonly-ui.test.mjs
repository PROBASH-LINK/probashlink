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

test('the five historical chat entries open only the current agency or personal inbox',async()=>{
  let central=true,proof={data:false,error:null};
  const env={LEAD_ROUTING_STAFF_INBOX_ENABLED:'true'};
  const calls=[];
  const {default:entry}=moduleUnderTest('src/components/live-chat/AssignedInboxLink.tsx',{
    'react/jsx-runtime':jsx,'next/link':{default:'a'},
    '@/lib/lead-routing/communication-mode':{centralCommunicationEnabled:()=>central},
    '@/utils/supabase/server':{createServerSupabase:async()=>({rpc:async(name,args)=>{
      calls.push([name,args.p_agency]);return proof;
    }})},
  },{process:{env}});
  for(const company of Object.keys(catalog.companies)){
    const base='/management/lead-inbox/'+company;
    const staff=await entry({company,supervisor:false});
    assert.equal(staff.props.href,base);
    assert.equal(staff.props.prefetch,false);
    proof={data:true,error:null};
    assert.equal((await entry({company,supervisor:true})).props.href,base+'?scope=agency');
    assert.deepEqual(calls.at(-1),['app_marketplace_can_supervise',company]);
    proof={data:false,error:null};
    assert.equal(await entry({company,supervisor:true}),null);
  }
  proof={data:null,error:{code:'PGRST202'}};
  assert.equal(await entry({company:'alislah'}),null);
  central=false;
  assert.equal(await entry({company:'thawabet',supervisor:true}),null);
  assert.equal((await entry({company:'thawabet',supervisor:false})).props.href,'/management/lead-inbox/thawabet');
  env.LEAD_ROUTING_STAFF_INBOX_ENABLED='false';
  assert.equal(await entry({company:'thawabet',supervisor:false}),null);
});

test('an agency detail links only the proven personal WhatsApp reply and keeps its own composer hidden',()=>{
  let detail;
  function useFixtureState(initial){
    const seed=initial===null&&detail?detail:initial;
    if(initial===null&&detail)detail=null;
    return React.useState(seed);
  }
  const {default:AssignedInbox}=moduleUnderTest('src/app/management/lead-inbox/[company]/AssignedInbox.tsx',{
    react:{...React,useState:useFixtureState},
    'react/jsx-runtime':jsx,'next/link':{default:({href,children})=>React.createElement('a',{href},children)},
    'next/navigation':{useRouter:()=>({})},
    './InquiryQueue':{AssignmentSummary:()=>null,inquiryTitle:()=>''},
    './CommunicationWorkflow':{CommunicationWorkflow:()=>null},
    './InquiryDocuments':{default:()=>null},
    './messenger.module.css':{default:{conversationLayout:'conversationLayout'}},
  });
  function render(company,overrides={},props={}){
    detail={lead:{id:'17',channel:'whatsapp'},canOpenAssignedReply:true,...overrides};
    return renderToStaticMarkup(React.createElement(AssignedInbox,{
      company,pageQuery:'scope=agency&id=17&staff=other&view=active',central:true,agencyView:true,canReply:true,canSend:true,...props,
    }));
  }
  for(const company of Object.keys(catalog.companies)){
    const markup=render(company);
    assert.ok(markup.includes('href="/management/lead-inbox/'+company+'?id=17"'));
    assert.ok(!markup.includes('<textarea'));
  }
  for(const [data,props] of [[{canOpenAssignedReply:false},{}],[{canOpenAssignedReply:undefined},{}],
    [{lead:{id:'18',channel:'whatsapp'}},{}],[{}, {canReply:false}],[{}, {canSend:false}]]){
    assert.ok(!render('srp',data,props).includes('href="/management/lead-inbox/srp?id=17"'));
  }
  const personal={agencyView:false,canSend:false};
  const stopped=render('srp',{replyRoutes:[]},personal);
  assert.ok(!stopped.includes('<textarea'));
  assert.ok(render('srp',{replyRoutes:['whatsapp']},personal).includes('<textarea'));
  const linked=render('thawabet',{
    lead:{id:'17',channel:'website'},replyRoutes:['linked_whatsapp'],linkedWhatsapp:true,
  },personal);
  assert.ok(linked.includes('<textarea'));
  assert.ok(!linked.includes('<select'));
  assert.ok(!linked.includes('ওয়েবসাইটে উত্তর দিন'));
});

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
    ['src/app/management/agencies/thawabet/page.tsx',"'thawabet'"],
    ['src/app/management/agencies/[company]/page.tsx','company'],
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
  path='/management/agencies/thawabet';
  assert.equal(render(false),'');
  assert.equal(render(false,React.createElement(Host,{allowThawabetCalling:true})),'');
  assert.equal(render(true),'<span>thawabet</span>');
  for(const [url,company] of [['/management/dashboard','alislah'],['/management/agencies/ayman','ayman'],['/management/agencies/mahmuda','mahmuda']]){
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
  const {default:ChatWorkspace}=moduleUnderTest('src/components/live-chat/ChatWorkspace.tsx',{
    react:React,'react/jsx-runtime':jsx,'next/dynamic':{default:()=>null},
  });
  const {createCompanyChatAdapter,default:Chats}=moduleUnderTest('src/components/companies/ThawabetChats.tsx',{
    'react/jsx-runtime':jsx,react:{useMemo:factory=>factory()},
    './CompanyRuntime':{useWorkspaceCompany:()=>'thawabet'},
    '@/components/live-chat/ChatWorkspace':{default:ChatWorkspace},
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
  const profile={role:'Staff',identityScope:'company',authUserId:'f0000000-0000-4000-8000-000000000001'};
  const slot=React.createElement('a',{href:'/management/lead-inbox/thawabet'});
  for(const [mode,identityScope,role,expected] of [
    ['native','company','Staff',profile.authUserId],['native','company','Admin',profile.authUserId],
    ['native','management','Admin',undefined],['native','company','HR',undefined],['read-only','company','Staff',undefined],
    [undefined,'company','Staff',undefined],
  ]){
    const wrapper=Chats({profile:{...profile,identityScope,role},inboxReadOnly:true,assignedInboxLink:slot,nativeWhatsAppMode:mode});
    const chat=wrapper.props.children.props.children;
    assert.equal(chat.type,ChatWorkspace);
    const live=ChatWorkspace(chat.props).props.children.props;
    assert.equal(live.assignedInboxLink,slot);
    assert.equal(live.nativeWhatsApp?.company,mode?'thawabet':undefined);
    assert.equal(live.nativeWhatsApp?.actorId,expected);
    assert.equal(live.workspace.send,undefined);
  }
});

test('CRM customer details show authorized notes and expose saving only when the existing adapter allows it',()=>{
  const {CustomerPanel}=moduleUnderTest('src/components/live-chat/CustomerPanel.tsx',{
    react:React,'react/jsx-runtime':jsx,'next/link':{default:'a'},'lucide-react':new Proxy({},{get:()=>()=>null}),
    '@/lib/live-chat/customer-summary':load(new URL('src/lib/live-chat/customer-summary.ts',root).pathname),
    '@/lib/live-chat/workspace':load(new URL('src/lib/live-chat/workspace.ts',root).pathname),
    '@/lib/leads/navigation':{leadInboxHref:id=>'/fake?lead='+id},
  });
  const render=enabled=>renderToStaticMarkup(React.createElement(CustomerPanel,{
    contact:{id:'00000000-0000-4000-8000-000000000001',contact_name:'Synthetic customer',phone_number:'12025550123',last_message_at:null},
    cached:{work:{stage:'Active',followup_at:null,tags:[],version:1},lead:null,events:[{
      id:'note-1',kind:'customer_note',body:'Synthetic staff note',actor:'Fixture operator',created_at:'2026-11-27T00:00:00Z',
    }],enabled},organization:'Fixture organization',onAttachments:()=>{},onClose:()=>{},onContext:()=>{},preview:false,
  }));
  const protectedView=render(false);
  assert.match(protectedView,/Fixture organization|Synthetic customer/);
  assert.match(protectedView,/Synthetic staff note/);
  assert.match(protectedView,/Attachments &amp; links/);
  assert.doesNotMatch(protectedView,/New customer note|Save note/);
  assert.match(render(true),/aria-label="New customer note"/);
});
