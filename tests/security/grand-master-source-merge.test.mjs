import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
import ts from 'typescript';
import {createJiti} from 'jiti';
import {isUuid,isPrivatePath} from '../../src/lib/security/policy.ts';
import {publicThemePreference} from '../../src/components/market/theme.ts';
function compile(file,dependencies,globals={}){const source=readFileSync(new URL('../../'+file,import.meta.url),'utf8');const exports={};vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports,require(name){assert.ok(Object.hasOwn(dependencies,name),'Unexpected import '+name);return dependencies[name];},...globals});return exports;}
class AccessError extends Error{constructor(status,code){super(code);this.status=status;this.code=code;}}
const founder='10000000-0000-4000-8000-000000000001',other='10000000-0000-4000-8000-000000000002';
test('the default Master landing keeps operational and delegated workspaces distinct',async()=>{
 let legacy=true,platform=true;
 const blank=()=>null;
 const {default:page}=compile('src/app/admin/page.tsx',{
  'react/jsx-runtime':{jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})},
  'next/link':blank,'next/headers':{},'next/navigation':{redirect:path=>{throw Error(path);}},
  '@/lib/companies/catalog':{isCompanyId:()=>false},'@/lib/master-dashboard/control-center':{isControlView:()=>false},
  '@/lib/security/access':{AccessError},'@/lib/medical/foundation':{},
  '@/lib/access-control/master-dashboard':{requireDashboardMaster:()=>{if(!platform)throw new AccessError(403,'DENIED');}},
  '@/lib/security/master-owner':{requireMasterOwner:()=>{if(!legacy)throw new AccessError(403,'DENIED');return {user:{id:founder,email:'master@fixture.invalid'}};}},
  '@/lib/security/grand-master':{isConfiguredGrandMaster:id=>id===founder},
  '@/lib/master-dashboard/platform-sections':{isPlatformSection:x=>x==='overview',platformSections:{overview:{en:'Platform overview'}}},
  '@/components/master-dashboard/MasterPlatformWorkspace':blank,'@/components/master-dashboard/MasterDashboard':blank,
  '@/lib/marketplace/agency-application-reviewer':{},'@/lib/marketplace/local-partner-intake.mjs':{isLocalIntakeEnvironment:()=>false},
  './lead-routing/CentralAgencyRegistry':blank,'./lead-routing/MasterRoutingRead':blank,
  '@/lib/lead-routing/communication-mode':{centralCommunicationEnabled:()=>false},
  '@/lib/lead-routing/agency-intake-policy':{agencyRegistrationEnabled:()=>false},
 },{process:{env:{PROBASHLINK_GRAND_MASTER_USER_ID:founder}}});
 const open=(query={})=>page({searchParams:Promise.resolve(query)});
 assert.equal((await open()).props.initialView,'overview');
 assert.equal((await open()).props.grandMasterEligible,true);
 assert.equal((await open({section:'overview'})).props.verifiedAccount,'master@fixture.invalid');
 legacy=false;
 assert.equal((await open()).props.platformWorkspace,true);
 assert.equal((await open()).props.grandMasterEligible,false);
 platform=false;
 await assert.rejects(open(),/\/login/);
});
const {grandMasterHref,isCompanyScope,isFounderView}=await createJiti(import.meta.url,{alias:{'@':fileURLToPath(new URL('../../src',import.meta.url))}}).import('../../src/lib/master-dashboard/control-center.ts');
test('Founder sign-in intent uses its protected session and profile without rerouting ordinary Masters',async()=>{
 const {resumeVerifiedSession}=compile('src/lib/security/session-persistence.ts',{'@/lib/companies/catalog':{isIsolatedCompanyId:()=>false}},
  {URLSearchParams,AbortSignal,AbortController,clearTimeout,setTimeout});
 const verify=async founderDashboard=>{
  const calls=[];
  const run=await resumeVerifiedSession(new AbortController().signal,async url=>{
   calls.push(url);
   return Response.json(url.startsWith('/api/auth/session')?
    {portal:'management',organizationId:founder,masterDashboard:true,founderDashboard}:{});
  },false,{founderLaunch:true});
  return {run,calls};
 };
 assert.deepEqual(await verify(true),{run:'/grand-master',calls:['/api/auth/session?workspace=grand-master','/api/auth/profile?view=grand-master-scope']});
 assert.deepEqual(await verify(false),{run:'/admin',calls:['/api/auth/session?workspace=grand-master','/api/auth/profile?portal=management&view=workspace']});
});
function guard(setting,user=founder,master=true,grant=true){return compile('src/lib/security/grand-master.ts',{'server-only':{},'./access':{AccessError},'./policy':{isUuid},'./master-owner':{requireMasterOwner:async()=>{if(!master)throw new AccessError(403,'MASTER_ACCESS_DENIED');return {user:{id:user},organizationId:'fixture-org',supabase:{rpc:async(name,args)=>{assert.equal(name,'app_dashboard_founder_access');assert.equal(args.p_org,'fixture-org');return {data:grant,error:null};}}};}}},{process:{env:{PROBASHLINK_GRAND_MASTER_USER_ID:setting}}});}
for(const setting of [undefined,'','true','Founder','Admin','7','not-a-uuid'])test('Founder fails closed for '+String(setting),async()=>{const g=guard(setting);assert.equal(g.isConfiguredGrandMaster(founder),false);await assert.rejects(g.requireGrandMasterOwner(),e=>e.status===403);});
test('A matching server UUID requires a verified Master first; a different Master is denied',async()=>{await assert.rejects(guard(founder,founder,false).requireGrandMasterOwner(),/MASTER_ACCESS_DENIED/);await assert.rejects(guard(founder,other).requireGrandMasterOwner(),/GRAND_MASTER_ACCESS_DENIED/);assert.equal((await guard(founder).requireGrandMasterOwner()).user.id,founder);});
test('An individually revoked Founder remains denied with a matching UUID and verified Master role',async()=>{await assert.rejects(guard(founder,founder,true,false).requireGrandMasterOwner(),e=>e.status===403);});
test('Two distinct configured Grand Masters each need verified Master authority',async()=>{
 const third='10000000-0000-4000-8000-000000000003';
 const pair=` ${founder}, ${other} `;
 for(const id of [founder,other]){
  assert.equal((await guard(pair,id).requireGrandMasterOwner()).user.id,id);
  await assert.rejects(guard(pair,id,false).requireGrandMasterOwner(),/MASTER_ACCESS_DENIED/);
 }
 await assert.rejects(guard(pair,third).requireGrandMasterOwner(),/GRAND_MASTER_ACCESS_DENIED/);
 for(const malformed of [`${pair},${third}`,`${founder},*`,`${founder},`,`${founder},${founder}`]){
  await assert.rejects(guard(malformed).requireGrandMasterOwner(),/GRAND_MASTER_ACCESS_DENIED/);
 }
});
test('Grand Master private classification has route boundaries',()=>{assert.equal(isPrivatePath('/grand-master'),true);assert.equal(isPrivatePath('/grand-master/subpage'),true);assert.equal(isPrivatePath('/grand-master-public'),false);});
test('Founder workspace directory limits shortcuts to the selected tenant and verified session',async()=>{
 const active={user:{id:founder},organizationId:'central-fixture'};
 let allowedFounder=true,tenantReads=0,sessionUser=other,officeTenant='wrong-tenant',officeRole='Admin';
 let representativeUser=other,representativeTenant='wrong-tenant';
 const jsx=(_type,props)=>props;
 const {operationsHref}=compile('src/components/it-operations/navigation.ts',{'@/lib/companies/catalog':{isCompanyId:id=>['alislah','srp'].includes(id)}});
 const directory=compile('src/components/master-dashboard/OrganizationWorkspaceDirectory.tsx',{
  'react/jsx-runtime':{jsx,jsxs:jsx},'next/link':{},'lucide-react':{},
  'next/navigation':{notFound:()=>{throw Error('notFound');}},
  '@/components/master-dashboard/GrandMasterDashboard':{},'@/components/auth/AccessUnavailable':{},
  '@/components/it-operations/navigation':{operationsHref},
  '@/components/master-dashboard/grand-master-dashboard.module.css':{default:{}},
  './MasterDashboard':{},'@/lib/security/master-owner':{requireMasterOwner:async()=>active},
  '@/lib/security/grand-master':{isConfiguredGrandMaster:()=>false,requireGrandMasterOwner:async()=>{if(!allowedFounder)throw new AccessError(403,'DENIED');return active;}},
  '@/lib/security/management-workspace':{requireManagementWorkspace:async()=>({...active,organizationId:officeTenant,role:officeRole,membership:{permissions:[]}})},
  '@/lib/security/access':{AccessError},
  '@/lib/security/ksa-workspace':{requireKsaWorkspace:async()=>({...active,user:{id:representativeUser},organizationId:representativeTenant})},
  '@/lib/security/management-access':{availableSpecialistDesks:()=>[],canOpenManagementPath:()=>false,specialistDesks:{}},
  '@/lib/companies/catalog':{companyLabels:{alislah:'Office',srp:'Agency'},isIsolatedCompanyId:value=>value==='srp'},
  '@/lib/companies/server-config':{requireCompanyWorkspaces:()=>{}},
  '@/lib/companies/access':{requireCompanyAccess:async company=>{
   assert.equal(company,'srp');
   tenantReads++;
   return {...active,company,profile:{role:'Staff',identityScope:'company'},companyRole:'staff',supabase:{auth:{getSession:async()=>({data:{session:{user:{id:sessionUser}}}})}}};
  }},
  '@/lib/companies/module-access':{canOpenCompanySection:(company,role,section)=>company==='srp'&&role==='staff'&&section==='leads'},
  '@/lib/companies/marketplace-membership':{myMarketplaceAgencies:async()=>[{id:'central-member',name:'Central fixture'}]},
  '@/lib/lead-routing/communication-mode':{centralCommunicationEnabled:()=>true},
 },{URLSearchParams});
 const pages={'@/components/master-dashboard/OrganizationWorkspaceDirectory':directory};
 const render=compile('src/app/grand-master/workspaces/page.tsx',pages).default;
 const masterPage=compile('src/app/admin/workspaces/page.tsx',pages).default;
 const open=agency=>render({searchParams:Promise.resolve({agency})});
 const links=element=>[element.href,...[element.children].flat(Infinity).filter(child=>child&&typeof child==='object').flatMap(links)].filter(Boolean);
 allowedFounder=false;
 await assert.rejects(open('srp'),/notFound/);
 allowedFounder=true;
 await assert.rejects(open('unknown-tenant'),/notFound/);
 assert.equal(tenantReads,0);
 assert.ok(!links(await masterPage({searchParams:Promise.resolve({agency:'srp'})})).some(href=>href.startsWith('/management/')));
 assert.ok(!links(await open('srp')).some(href=>href.startsWith('/management/')));
 sessionUser=founder;
 assert.ok(links(await masterPage({searchParams:Promise.resolve({agency:'srp'})})).includes('/management/agencies/srp'));
 assert.deepEqual(links(await open('srp')).filter(href=>href.startsWith('/management/')),
  ['/management/agencies/srp','/management/agencies/srp?module=leads']);
 assert.ok(!links(await open('alislah')).some(href=>/^\/(management|ksa)\//.test(href)));
 officeTenant=active.organizationId;
 assert.ok(links(await open('alislah')).includes('/management/dashboard?view=operations'));
 officeRole='HR';
 assert.ok(!links(await open('alislah')).includes('/management/dashboard?view=operations'));
 representativeTenant=active.organizationId;
 assert.ok(!links(await open('alislah')).includes('/ksa/dashboard'));
 representativeUser=founder;
 assert.ok(links(await open('alislah')).includes('/ksa/dashboard'));
 assert.ok(links(await open('central-member')).includes('/management/marketplace?agency=central-member&lang=en'));
});
const RetryScreen=()=>null;
const DisplayWrapper=Symbol("enterprise display");
function page(requireGrandMasterOwner,{central=false,writes=false,routing=false}={}){return compile('src/app/grand-master/page.tsx',{
 '@/components/enterprise-ui/EnterpriseDisplay':{default:DisplayWrapper},
 'react/jsx-runtime':{jsx:(component,props)=>component===RetryScreen?'retry':component===DisplayWrapper?props.children:props},'next/navigation':{redirect:p=>{throw Error('redirect:'+p);},notFound:()=>{throw Error('notFound');}},
 '@/lib/security/access':{AccessError},'@/lib/security/grand-master':{requireGrandMasterOwner},
 '@/lib/master-dashboard/control-center':{isCompanyScope,isFounderView},'@/components/master-dashboard/GrandMasterDashboard':{default:()=>null},
 '@/components/auth/AccessUnavailable':{default:RetryScreen},
 '../admin/lead-routing/CentralAgencyRegistry':{default:()=>null},
 '../admin/lead-routing/MasterRoutingRead':{default:()=>null},
 '@/lib/lead-routing/communication-mode':{centralCommunicationEnabled:()=>central,centralRoutingReadEnabled:()=>routing},
 '@/lib/lead-routing/agency-intake-policy':{agencyRegistrationEnabled:()=>writes,centralRoutingDecisionsEnabled:()=>writes},
}).default;}
test('Protected Grand Master page redirects unauthenticated users and hides denied access',async()=>{
 for(const status of [401,403])await assert.rejects(page(async()=>{throw new AccessError(status,'DENIED');})({searchParams:Promise.resolve({view:'reports',scope:'srp'})}),
  new RegExp(status===401?'redirect:/login\\?workspace=grand-master':'notFound'));
 await assert.rejects(page(async()=>{throw new AccessError(403,'ORGANIZATION_REQUIRED');})({searchParams:Promise.resolve({})}),
  /redirect:\/login\?workspace=grand-master/);
});
test('Grand Master renders only the retry screen when Central Auth is unavailable',async()=>{
 const searchParams={get then(){assert.fail('Protected dashboard setup must not run without verified access');}};
 const render=page(async()=>{throw new AccessError(503,'AUTH_UNAVAILABLE');});
 assert.equal(await render({searchParams}),'retry');
});
test('Founder navigation keeps the selected view and agency with validated defaults',async()=>{
 const render=page(async()=>({user:{id:founder}}));
 const link=new URL(grandMasterHref('reports','srp'),'https://fixture.invalid');
 assert.equal(link.pathname,'/grand-master');
 const result=await render({searchParams:Promise.resolve(Object.fromEntries(link.searchParams))});
 assert.deepEqual({...result},{view:'reports',scope:'srp',centralRegistry:false,agencyRegistry:undefined,hasCentralRouting:false,leadRouting:undefined});
 const invalid=await render({searchParams:Promise.resolve({view:['settings','finance'],scope:'unverified-tenant'})});
 assert.equal(invalid.view,'overview');assert.equal(invalid.scope,'all');
 for(const view of ['delegation','security','audit','permissions','marketing','representatives','automation']){
  assert.equal((await render({searchParams:Promise.resolve({view})})).view,view);
 }
});
test('Founder registry navigation offers read access in Central and registration only when enabled',async()=>{
 const render = options=>page(async()=>({user:{id:founder}}),options)({searchParams:Promise.resolve({view:'companies'})});
 const readOnly=await render({central:true});
 assert.equal(readOnly.centralRegistry,true);
 assert.equal(readOnly.agencyRegistry,undefined);
 const writable=await render({central:true,writes:true});
 assert.equal(writable.centralRegistry,true);
 assert.ok(writable.agencyRegistry);
});
test('Founder CRM mounts the Central monitor in the selected scope and organizations only show directory controls',async()=>{
 const render=(options,view='inbox')=>page(async()=>({user:{id:founder}}),options)({searchParams:Promise.resolve({view,scope:'srp'})});
 assert.equal((await render({central:true})).leadRouting,undefined);
 assert.equal((await render({central:true,routing:true},'companies')).leadRouting,undefined);
 assert.deepEqual({...((await render({central:true,routing:true})).leadRouting)},{scope:'srp',central:true,canEdit:false});
 assert.equal((await render({central:true,routing:true,writes:true})).leadRouting.canEdit,true);
});
test('Operational Master cannot request Founder portfolio JSON or export through the shared handler',async()=>{
 const actor={user:{id:other},supabase:{auth:{getSession:async()=>({data:{session:{user:{id:other}}}})}}};
 let founderAuthorized=false,reads=0;
 const route=compile('src/app/api/admin/overview/route.ts',{
  '@/lib/security/access':{AccessError,accessFailure:error=>Response.json({error:error.code},{status:error.status})},
  '@/lib/security/master-owner':{requireMasterOwner:async()=>actor},
  '@/lib/security/grand-master':{requireGrandMasterOwner:async()=>{if(!founderAuthorized)throw new AccessError(403,'GRAND_MASTER_ACCESS_DENIED');return actor;}},
  '@/lib/companies/server-config':{requireCompanyWorkspaces:()=>{}},
  '@/lib/master-dashboard/export':{portfolioCsv:()=> 'fixture'},
  '@/lib/master-dashboard/load':{loadMasterSnapshot:async()=>{reads++;return {checkedAt:'2026-11-26T00:00:00Z',companies:[]};}},
 },{URL,Response});
 const request=query=>route.GET(new Request('https://fixture.invalid/api/admin/overview'+query));
 assert.equal((await request('')).status,200);
 assert.equal((await request('?workspace=grand-master')).status,403);
 assert.equal((await request('?workspace=grand-master&format=csv')).status,403);
 assert.equal(reads,1);
 founderAuthorized=true;
 assert.equal((await request('?workspace=grand-master&format=csv')).status,200);
 assert.equal(reads,2);
});
test('Founder session recheck does not accept a general Master grant or cached founder access',async()=>{
 const actor={user:{id:founder},organizationId:'fixture-org',masterStaffId:'7'};
 let granted=false;
 const profile=compile('src/app/api/auth/profile/route.ts',{
  '@/lib/access-control/master-dashboard':{requireDashboardMaster:()=>assert.fail('Founder must use its own guard')},
  '@/lib/security/ksa-workspace':{},
  '@/lib/security/management-access':{},'@/lib/companies/catalog':{},'@/lib/companies/access':{},'@/lib/security/profile':{},'@/lib/security/auth-config':{},
  '@/lib/security/access':{accessFailure:e=>Response.json({error:e.message},{status:e.status})},
  '@/lib/security/http':{privateHeaders:{'Cache-Control':'private, no-store'}},
  '@/lib/security/master-owner':{requireMasterOwner:async()=>actor},
  '@/lib/security/grand-master':{requireGrandMasterOwner:async()=>{if(!granted)throw new AccessError(403,'GRAND_MASTER_ACCESS_DENIED');return actor;}},
 },{URL,Response});
 const get=view=>profile.GET(new Request('https://fixture.invalid/api/auth/profile?view='+view));
 assert.equal((await get('master-scope')).status,200);
 assert.equal((await get('grand-master-scope')).status,403);
 granted=true;
 const response=await get('grand-master-scope');
 assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'private, no-store');
 assert.deepEqual(JSON.parse((await response.json()).binding),['grand-master','fixture-org','7']);
 granted=false;
 assert.equal((await get('grand-master-scope')).status,403);
});
test('Public theme uses Aurora for current and legacy preferences',()=>{for(const value of ['light',undefined,'system','dark','forged'])assert.equal(publicThemePreference(value),'dark');});
test('Current Staff embedding and Master loading fixes were retained in the archive merge',()=>{const read=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');assert.match(read('src/components/master-dashboard/MasterDashboard.tsx'),/const loading=result.key!==requestKey/);assert.match(read('src/components/companies/CompanyWorkspace.tsx'),/profile.role==='Staff'&&!embedded\?<Shell/);assert.match(read('src/components/live-chat/ChatWorkspace.tsx'),/data-staff-embedded=\{staffRuntime\?\.profile.role==='Staff'\|\|undefined\}/);});
