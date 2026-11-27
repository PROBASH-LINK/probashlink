import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import {jsx,jsxs,Fragment} from 'react/jsx-runtime';
import * as catalog from '../../src/lib/companies/catalog.ts';
import {masterDestination,masterModules} from '../../src/lib/master-dashboard/menu-routes.ts';

const agencies=['thawabet','srp','mahmuda','ayman'];
function load(path,dependencies,globals={}){
 const filename=new URL('../../'+path,import.meta.url);
 const code=ts.transpileModule(readFileSync(filename,'utf8'),{fileName:path,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const compiled={exports:{}};
 const require=name=>name==='react/jsx-runtime'?{jsx,jsxs,Fragment}:Object.hasOwn(dependencies,name)?dependencies[name]:{};
 vm.runInNewContext(code,{exports:compiled.exports,module:compiled,require,URL,URLSearchParams,process:{env:{}},...globals});
 return compiled.exports;
}

test('company module links and search targets preserve company, filters and AL Visa semantics',()=>{
 for(const company of agencies){
  for(const [section,id] of [['workflow','workflow'],['tools','tools'],['account','profile'],['fit-card','fit-card']]){
   assert.equal(masterDestination(`/management/agencies/${company}?module=${section}&tab=active#list`,company),`/admin/companies/${company}/${id}?tab=active#list`);
   assert.equal(masterDestination(`/management/companies/${company}?module=${section}&tab=active#list`,company),`/admin/companies/${company}/${id}?tab=active#list`);
   assert.equal(masterModules.find(item=>item.id===id)[company],section);
  }
  assert.equal(masterModules.find(item=>item.id==='visa')[company],null);
  const foreign='/management/agencies/alislah?module=workflow';
  assert.equal(masterDestination(foreign,company),foreign);
 }
 assert.equal(masterDestination('/management/dashboard/visa-apply','alislah'),'/admin/companies/alislah/visa');
});

test('each new embedded module and existing Visa bookmark checks the Master and company before rendering',async()=>{
 for(const company of agencies)for(const [routeId,section] of [['workflow','workflow'],['visa','workflow'],['tools','tools'],['profile','account'],['fit-card','fit-card']]){
  const calls=[];
  const {default:page}=load('src/app/admin/companies/[company]/[module]/page.tsx',{
   '@/lib/security/grand-master':{isConfiguredGrandMaster:()=>false},
   '@/lib/companies/inbox-readonly-mode':load('src/lib/companies/inbox-readonly-mode.ts',{}),
   '@/lib/companies/catalog':catalog,
   '@/lib/master-dashboard/menu-routes':{masterModules},
   '@/lib/security/master-owner':{requireMasterOwner:async()=>{calls.push('master');return {user:{id:'master'},organizationId:'org'};}},
   '@/lib/companies/access':{requireCompanyAccess:async id=>{calls.push(id);return {company:id,profile:{id:'company-staff',role:'Admin'},user:{id:'master'}};}},
   '@/lib/companies/server-config':{requireCompanyWorkspaces:()=>calls.push('enabled')},
   '@/components/master-dashboard/MasterDashboard':{default:'dashboard'},
   '@/components/companies/CompanyWorkspace':{default:'company-workspace'},
   '@/components/master-dashboard/MasterWorkflowWorkspace':{default:'master-workflow'},
   '@/components/company-finance/FinanceQueryProvider':{default:'finance-scope'},
  });
  const rendered=await page({params:Promise.resolve({company,module:routeId}),searchParams:Promise.resolve({})});
  assert.deepEqual(calls,['master','enabled',company]);
  assert.equal(rendered.props.moduleCompany,company);
  assert.equal(rendered.props.moduleId,routeId==='visa'?'workflow':routeId);
  const [workspace]=elements(rendered,node=>node.type==='company-workspace');
  assert.equal(workspace.props.company,company);
  assert.equal(workspace.props.initialSection,section);
  assert.equal(workspace.props.profile.authUserId,'master');
  if(section==='workflow'){
   const [provider]=elements(rendered,node=>node.type==='finance-scope');
   assert.equal(provider.key,['master','org',company,'workflow'].join(':'));
   assert.equal(elements(rendered,node=>node.type==='master-workflow')[0].props.company,company);
  }
 }
});

test('company tools describe the available passport, workflow and receipt controls for the actor',()=>{
 const {companyTools}=load('src/lib/companies/module-access.ts',{'@/lib/companies/catalog':catalog});
 for(const company of agencies){
  const tools=role=>Object.fromEntries(companyTools(company,role).map(row=>[row.section,row.capability]));
  assert.equal(tools('Operations').passports,'Registration and scans');
  assert.equal(tools('Operations').workflow,'Read only');
  assert.equal(tools('Staff').passports,'Read only');
  assert.equal(tools('Staff').followups,'Role based actions');
  assert.equal(tools('Operations')['work-center'],['mahmuda','ayman'].includes(company)?'Role based actions':'Read only');
  assert.equal(tools('Staff').receipts,undefined);
  for(const role of ['owner','Admin']){
   assert.equal(tools(role).receipts,'Role based actions');
   assert.equal(tools(role).workflow,company==='thawabet'?'Police clearance updates':'Manage permitted stages');
  }
  assert.equal(tools('HR').receipts,['mahmuda','ayman'].includes(company)?'Role based actions':undefined);
 }
});

function elements(node,predicate){
 if(node===null||typeof node!=='object')return [];
 if(Array.isArray(node))return node.flatMap(child=>elements(child,predicate));
 return [...(predicate(node)?[node]:[]),...elements(node.props?.children,predicate)];
}
test('passport details keep an explicit company when the workspace has no write adapter',()=>{
 const {default:view}=load('src/components/passports/PassportListView.tsx',{
  react:{useState:()=>[null,()=>{}]},
  './passport-types':{passportRecord:value=>value},
  '@/components/staff-dashboard/StaffRuntime':{useStaffPageLanguage:fallback=>fallback},
  '@/components/staff-dashboard/staff.module.css':{default:{}},
  '@/app/management/dashboard/passports/PassportTable':{default:'passport-table'},
  '@/components/PassportFormModal':{default:'passport-form'}
 });
 const props={passports:[],staffList:[],currentUser:{role:'Admin'}};
 const isolated=view({...props,company:'thawabet'});
 const [table]=elements(isolated,e=>e.type==='passport-table');
 assert.equal(table.props.handleViewDetails,undefined);
 assert.equal(elements(isolated,e=>e.type==='passport-form').length,0);
 const al=view({...props,company:'alislah'});
 assert.equal(typeof elements(al,e=>e.type==='passport-table')[0].props.handleViewDetails,'function');
 assert.equal(elements(al,e=>e.type==='passport-form').length,1);
 assert.throws(()=>view({...props,company:'thawabet',workspace:{company:'srp'}}),/agency mismatch/);
});
test('receipt rendering rejects absent or mismatched adapters before starting any business query',()=>{
 const {default:view}=load('src/components/finance-center/MoneyReceiptWorkspace.tsx',{
  '@/lib/companies/catalog':catalog,
  '@/context/CountryContext':{useCountry:()=>({selectedCountry:'Saudi Arabia'})},
 });
 for(const company of agencies){
  assert.equal(view({company}).props.role,'alert');
  assert.equal(view({company,workspace:{company:'alislah'}}).props.role,'alert');
  assert.equal(view({company,workspace:{company,operations:{company:'alislah'}}}).props.role,'alert');
  assert.equal(view({company,workspace:{company,readOnly:true}}).props.company,company);
 }
 assert.equal(view({company:'alislah'}).props.company,'alislah');
 assert.equal(view({company:'alislah',workspace:{company:'thawabet'}}).props.role,'alert');
});

test('office and work screens require the selected company reader before mounting a panel',()=>{
 const readers=load('src/lib/companies/preview-reader.ts',{'@/lib/companies/catalog':catalog});
 for(const [path,key,tab] of [['office-categories/OfficeCategories','officeReader','offices'],['work-center/WorkCenter','workReader','medical']]){
  const view=load('src/components/'+path+'.tsx',{
   'next/dynamic':{default:()=>()=>null},'@/lib/companies/preview-reader':readers
  }).default;
  for(const company of agencies){
   const reader=readers.createCompanyReaders(company)[key];
   assert.equal(view({company,activeTab:tab}).props.role,'alert');
   assert.equal(view({company,activeTab:tab,workspace:{...reader,company:'alislah'}}).props.role,'alert');
   assert.equal(view({company,activeTab:tab,workspace:{...reader,readOnly:false}}).props.role,'alert');
   assert.equal(view({company:'alislah',activeTab:tab,workspace:reader}).props.role,'alert');
   const panel=view({company,activeTab:tab,workspace:reader});
   assert.equal(panel.key,company);
   assert.equal(panel.props.workspace.company,company);
   assert.ok(reader.href(tab).startsWith('/management/agencies/'+company+'?'));
  }
  assert.equal(view({company:'alislah',activeTab:tab}).key,'alislah');
 }
});

const publicBrand=load('src/lib/companies/public-chat-company.ts',{
 './catalog':catalog,
 '../security/workspace-origin':load('src/lib/security/workspace-origin.ts',{}),
});
const alOrigin='https://qxuxaymcsrjpzjserwzd.supabase.co';
const isolatedHosts={thawabet:'thawabetra.com',srp:'srprl33.com',mahmuda:'mahmudaglobal.com',ayman:'flyayman.com'};
function browserRequest(host,path='/api/apply',body={name:'Synthetic',mobile:'fixture'}){
 return new Request('https://'+host+path,{method:'POST',headers:{Origin:'https://'+host,'Content-Type':'application/json'},body:JSON.stringify(body)});
}
test('public company sites bind to their own brand and the shared site preserves company selection',()=>{
 for(const [company,host] of Object.entries(isolatedHosts)){
  for(const name of [host,'www.'+host]){
   const req=browserRequest(name);
   assert.equal(publicBrand.publicRequestCompany(req),company);
   assert.equal(publicBrand.publicRequestCompany(req,company),company);
   assert.equal(publicBrand.publicChatOrigin(req),true);
  }
 }
 for(const selected of agencies)assert.equal(publicBrand.publicRequestCompany(browserRequest('probashlink.com'),selected),selected);
 for(const host of ['probashlink.com','www.probashlink.com','alislahint.com','www.alislahint.com'])assert.equal(publicBrand.publicRequestCompany(browserRequest(host)),'alislah');
 assert.equal(publicBrand.publicRequestCompany(browserRequest('unconfigured.invalid')),null);
});

test('the legacy regular-application service only receives the AL form on its verified project',async()=>{
 class AccessError extends Error{constructor(status,code){super(code);this.status=status;this.code=code;}}
 function route(configured){
  const calls=[];
  const handler=load('src/app/api/apply/route.ts',{
   '@/lib/companies/public-chat-company':publicBrand,
   '@/lib/security/access':{AccessError},
   '@/lib/security/owner-pilot':{ownerPilotOrigin:alOrigin},
   '@/lib/security/http':{readJson:r=>r.json()},
  },{Response,AbortSignal,process:{env:{NEXT_PUBLIC_SUPABASE_URL:configured}},fetch:async url=>{calls.push(url);return Response.json({success:true,id:1});}});
  return {calls,post:handler.POST};
 }
 const current=route(alOrigin);
 for(const host of Object.values(isolatedHosts))assert.equal((await current.post(browserRequest(host))).status,503);
 assert.equal((await current.post(browserRequest('unconfigured.invalid'))).status,403);
 assert.equal(current.calls.length,0);
 for(const host of ['probashlink.com','alislahint.com'])assert.equal((await current.post(browserRequest(host))).status,200);
 assert.deepEqual(current.calls,Array(2).fill(alOrigin+'/functions/v1/ai-channel/apply'));
 for(const configured of [undefined,'https://other-project.supabase.co']){
  const missing=route(configured);
  assert.equal((await missing.post(browserRequest('probashlink.com'))).status,503);
  assert.equal(missing.calls.length,0);
 }
});

test('existing Mahmuda and Ayman public form adapters dispatch only to their own named RPC',async()=>{
 const calls=[];
 const options={Response,AbortSignal,process:{env:{SUPABASE_SERVICE_ROLE_KEY:'synthetic-key'}},fetch:async(url,init)=>{
  calls.push(url);const id=JSON.parse(init.body).p_request_id;
  return Response.json({success:true,company:url.includes('mahmuda')?'mahmuda':'ayman',receipt_id:id,routing_state:'pending'});
 }};
 function route(url,env={}){
  class AccessError extends Error {}
  const channelConfig=load('src/lib/companies/server-config.ts',{'@/lib/security/access':{AccessError}},{process:{env}});
  return load('src/app/api/website-chat/route.ts',{
   '@/lib/companies/public-chat-company':publicBrand,
   '@/lib/companies/website-intake-destination':{websiteIntakeDestination:()=>null},
   '@/lib/companies/catalog':catalog,
   '@/lib/security/preview-write-policy':{previewRuntime:()=>false},
   '@/lib/companies/server-config':channelConfig,
   '@/lib/security/owner-pilot':{ownerPilotOrigin:alOrigin},
   '@/lib/security/http':{readJson:r=>r.json()},
   '@/lib/security/auth-config':{authConfiguration:async()=>({url})},
   'next/headers':{cookies:async()=>({get:()=>({value:'a'.repeat(64)})})},
   '@/lib/live-chat/website-voice-server':{websiteVoiceTokenHash:()=> 'fixture-session'},
  },options).POST;
 }
 for(const company of ['mahmuda','ayman']){
  const req=()=>browserRequest(isolatedHosts[company],'/api/website-chat',{company,action:'intake',request_id:'fixture'});
  assert.equal((await route(alOrigin)(req())).status,200);
  assert.equal((await route('https://unconfigured.invalid')(req())).status,503);
  for(const settings of [{WORKSPACE_DATA_MODE:'destination'},{DATA_URL:'https://pending.invalid'}]){
   const env=Object.fromEntries(Object.entries(settings).map(([key,value])=>[company.toUpperCase()+'_'+key,value]));
   assert.equal((await route(alOrigin,env)(req())).status,503);
  }
 }
 assert.deepEqual(calls,['mahmuda','ayman'].map(company=>alOrigin+'/rest/v1/rpc/app_'+company+'_website_intake'));
});

test('website voice binds its legacy service and private object to the same verified company',async()=>{
 class AccessError extends Error{constructor(status,code){super(code);this.status=status;}}
 const calls=[];
 function server(url,settings={}){
  const env={SUPABASE_SERVICE_ROLE_KEY:'synthetic',...settings};
  const channelConfig=load('src/lib/companies/server-config.ts',{'@/lib/security/access':{AccessError}},{process:{env}});
  return load('src/lib/live-chat/website-voice-server.ts',{
   '@/lib/security/access':{AccessError},
   '@/lib/security/auth-config':{authConfiguration:async()=>({url,preview:false})},
   '@/lib/security/owner-pilot':{ownerPilotOrigin:alOrigin},
   '@/lib/companies/server-config':channelConfig,
  },{process:{env},AbortSignal,fetch:async (url,init)=>{calls.push({url,init});return Response.json({state:'reserved'});}}).websiteVoiceServer;
 }
 const company='mahmuda',id='00000000-0000-4000-8000-000000000001',object=id+'/'+id+'.ogg';
 await assert.rejects(server('https://unconfigured.invalid')(company),/WEBSITE_VOICE_UNAVAILABLE/);
 await assert.rejects(server(alOrigin,{MAHMUDA_DATA_URL:'https://pending.invalid'})(company),/COMPANY_WEBSITE_CHANNEL_NOT_CONFIGURED/);
 const voice=await server(alOrigin)(company);
 await assert.rejects(voice.read('ayman/'+object),/MEDIA_UNAVAILABLE/);
 assert.equal(calls.length,0);
 await voice.rpc('history',{});
 await voice.store(company+'/'+object,new Uint8Array(1),'fixture');
 assert.equal(JSON.parse(calls[0].init.body).p_company,company);
 assert.equal(calls[1].url,alOrigin+'/storage/v1/object/customer-website-voice/'+company+'/'+object);
});

test('the Master page rejects mismatched account, agency or management organization before mounting a module',async()=>{
 class AccessError extends Error {constructor(status,code){super(code);this.status=status;}}
 const member={company:'srp',user:{id:'master'},profile:{identityScope:'management',organizationId:'org'}};
 for(const change of [{company:'ayman'},{user:{id:'different'}},{profile:{identityScope:'management',organizationId:'other'}}]){
  const {default:page}=load('src/app/admin/companies/[company]/[module]/page.tsx',{
   '@/lib/security/access':{AccessError},'@/lib/companies/catalog':catalog,'@/lib/master-dashboard/menu-routes':{masterModules},
   '@/lib/security/master-owner':{requireMasterOwner:async()=>({user:{id:'master'},organizationId:'org'})},
   '@/lib/companies/access':{requireCompanyAccess:async()=>({...member,...change})},
   '@/lib/companies/server-config':{requireCompanyWorkspaces:()=>{}},
  });
  await assert.rejects(page({params:Promise.resolve({company:'srp',module:'finance'}),searchParams:Promise.resolve({})}),e=>e.status===403);
 }
});

test('embedded CRM enforces the selected organization, session identity and its native section permission',async()=>{
 const {canOpenManagementPath}=load('src/lib/security/management-access.ts',{});
 async function open(company,{memberOrg='org',sessionId='actor',allowed=true}={}){
  const principal={user:{id:'actor'},organizationId:'org'};
  const deps={
   'next/navigation':{notFound:()=>{throw Error('not found');}},
   '@/lib/security/grand-master':{isConfiguredGrandMaster:()=>false},
   '@/lib/security/master-owner':{requireMasterOwner:async()=>principal},
   '@/lib/security/management-workspace':{requireManagementWorkspace:async()=>({...principal,organizationId:memberOrg,role:allowed?'Admin':'unknown'})},
   '@/lib/security/management-access':{canOpenManagementPath},
   '@/lib/companies/catalog':catalog,'@/lib/master-dashboard/menu-routes':{masterModules},
   '@/lib/companies/module-access':{canOpenCompanySection:(agency,role,section)=>allowed&&agency===company&&role==='owner'&&section==='leads'},
   '@/lib/companies/server-config':{requireCompanyWorkspaces:()=>{}},
   '@/lib/companies/access':{requireCompanyAccess:async()=>({...principal,company,companyRole:'owner',profile:{identityScope:'management',organizationId:memberOrg},supabase:{auth:{getSession:async()=>({data:{session:{user:{id:sessionId}}}})}}})},
   '@/lib/companies/inbox-readonly-mode':{companyWhatsAppTextMode:()=>false,isCompanyInboxReadOnly:()=>true},
   '@/components/master-dashboard/MasterDashboard':{default:'dashboard'},
  };
  const render=load('src/app/admin/companies/[company]/[module]/page.tsx',deps).default;
  return render({params:Promise.resolve({company,module:'crm'}),searchParams:Promise.resolve({})});
 }
 for(const company of ['alislah','srp']){
  assert.equal((await open(company)).props.initialView,'inbox');
  await assert.rejects(open(company,{allowed:false}),/not found/);
 }
 await assert.rejects(open('alislah',{memberOrg:'other'}),/not found/);
 await assert.rejects(open('srp',{sessionId:'different'}),/not found/);
});
