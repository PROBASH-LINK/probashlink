import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

// The owner reported on 19 Nov 2026 that https://probashlink.com/ redirected to /admin although the
// public marketplace now lives at the root. These checks pin the intended navigation of the workspace host.
function load(path,deps){
 const source=readFileSync(new URL('../../'+path,import.meta.url),'utf8');
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const mod={exports:{}};
 vm.runInNewContext(js,{module:mod,exports:mod.exports,require:key=>deps[key],URL,URLSearchParams,Headers,Request,Response,process:{env:{}}});
 return mod.exports;
}
const origin=load('src/lib/security/workspace-origin.ts',{'./policy':{sameOrigin:()=>true}});
const {workspaceNavigation}=load('src/lib/security/workspace-routing.ts',{'./workspace-origin':origin});
// Results come from the VM context, so compare them as plain data.
const plain=value=>value===null?null:JSON.parse(JSON.stringify(value));
const navigate=(url,headers={},method='GET')=>plain(workspaceNavigation(new Request(url,{method,headers:{host:new URL(url).host,...headers}})));

test('Founder governance binds changes to the proven session and rejects caller-supplied scope',async()=>{
 class AccessError extends Error {constructor(status,code){super(code);this.status=status;}}
 let founder=false,allowedOrigin=true;
 const calls=[];
 const {GET,PATCH}=load('src/app/api/admin/founder-governance/route.ts',{
  '@/lib/security/access':{AccessError,accessFailure:error=>Response.json({error:error.message},{status:error.status})},
  '@/lib/security/auth-config':{authConfiguration:async()=>({preview:false,url:'verified-central'})},
  '@/lib/security/grand-master':{requireGrandMasterOwner:async()=>{
   if(!founder)throw new AccessError(403,'GRAND_MASTER_ACCESS_DENIED');
   return {organizationId:'bound-org',supabase:{rpc:async(name,args)=>{calls.push([name,plain(args)]);return {data:{saved:true}};}}};
  }},
  '@/lib/security/http':{privateHeaders:{},readJson:request=>request.json(),textField:value=>value},
  '@/lib/security/owner-pilot':{ownerPilotOrigin:'verified-central'},
  '@/lib/security/policy':{isUuid:value=>value==='verified-target'},
  '@/lib/security/workspace-origin':{workspaceReadOrigin:()=>allowedOrigin,workspaceSameOrigin:()=>allowedOrigin},
 });
 const path='http://localhost:3000/api/admin/founder-governance';
 const change={action:'grant_master',subject:'verified-target',reason:'Verified explicitly'};
 const patch=body=>PATCH(new Request(path,{method:'PATCH',body:JSON.stringify(body)}));
 assert.equal((await GET(new Request(path+'?view=people'))).status,403);
 founder=true;
 allowedOrigin=false;
 assert.equal((await patch(change)).status,403);
 allowedOrigin=true;
 assert.equal((await patch({...change,organizationId:'foreign'})).status,400);
 assert.equal((await GET(new Request(path+'?view=people&view=settings'))).status,400);
 assert.deepEqual(calls,[]);
 assert.equal((await patch(change)).status,200);
 assert.deepEqual(calls,[['app_founder_dashboard',{p_org:'bound-org',p_action:'grant_master',p_target:'verified-target',p_reason:'Verified explicitly'}]]);
});

test('the public homepage is served at the root of probashlink.com; only the installed staff app is sent to /admin',()=>{
 const browsers=[{},{'user-agent':'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1'},{'user-agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0'}];
 for(const headers of browsers){
  assert.equal(navigate('https://probashlink.com/',headers),null);
  assert.equal(navigate('https://probashlink.com/?lang=en',headers),null);
 }
 for(const path of ['/countries','/jobs?country=saudi-arabia&work=driving','/agencies/alislah','/agency-join','/contact','/how-it-works'])assert.equal(navigate('https://probashlink.com'+path),null);
 for(const shell of ['ProbashLinkShell/1','ProbashLinkShell/2','Mozilla/5.0 (Linux; Android 14) ProbashLinkShell/3 Chrome/130.0']){
  assert.deepEqual(navigate('https://probashlink.com/?lang=en',{'user-agent':shell}),{location:'https://probashlink.com/admin?lang=en',status:307});
  assert.equal(navigate('https://probashlink.com/countries',{'user-agent':shell}),null);
 }
 assert.equal(navigate('https://probashlink.com/',{},'POST'),null);
});

test('www, the retired customer portal and legacy workspace links keep their existing navigation',()=>{
 assert.deepEqual(navigate('https://www.probashlink.com/?lang=en'),{location:'https://probashlink.com/?lang=en',status:307});
 assert.deepEqual(navigate('https://probashlink.com/account/orders'),{customerUnavailable:true});
 assert.deepEqual(navigate('https://alislahint.com/admin?view=companies'),{location:'https://probashlink.com/admin?view=companies',status:307});
 assert.equal(navigate('https://alislahint.com/admin',{'user-agent':'ProbashLinkShell/1'}),null);
 assert.equal(navigate('https://alislahint.com/'),null);
});

test('Management role resolution uses the authenticated user and active organization mapping',async()=>{
 const policy=load('src/lib/security/management-access.ts',{});
 class AccessError extends Error{constructor(status,code){super(code);this.status=status;}}
 let role='HR',mapping={legacy_table:'staff_list',legacy_id:'7'};
 const filters=[];
 const db={from(table){const query={select:()=>query,eq:(key,value)=>{filters.push([table,key,value]);return query;},
  maybeSingle:async()=>({data:table==='app_memberships'?mapping:{role}})};return query;}};
 const {requireManagementWorkspaceRole}=load('src/lib/security/management-workspace.ts',{
  'server-only':{},'./access':{AccessError,requirePermission:async permission=>{
   assert.equal(permission,'portal.management');return {supabase:db,user:{id:'signed-in'},organizationId:'granted-org'};
  }},'./management-access':policy,
 });
 assert.equal(await requireManagementWorkspaceRole(),'HR');
 assert.deepEqual(filters,[
  ['app_memberships','user_id','signed-in'],['app_memberships','organization_id','granted-org'],
  ['app_memberships','portal','management'],['app_memberships','active',true],['staff_list','id','7'],
 ]);
 for(const unsupported of ['Marketing Manager','Computer Operator','Owner','master','']){
  role=unsupported;
  await assert.rejects(requireManagementWorkspaceRole(),error=>error.status===403);
 }
 mapping={legacy_table:'agent_list',legacy_id:'7'};
 role='Admin';
 await assert.rejects(requireManagementWorkspaceRole(),error=>error.status===403);
 assert.equal(policy.canOpenManagementPath('HR','/management/dashboard/profile'),true);
 assert.equal(policy.canOpenManagementPath('Staff','/management/dashboard/finance-center'),false);
 assert.equal(policy.canOpenManagementPath('Operations','/management/dashboard/staff-list'),false);
 assert.equal(policy.canOpenManagementPath('Admin','/management/dashboard/finance-center'),true);
 assert.equal(policy.canOpenManagementPath('HR','/management/dashboard/specialists/finance'),true);
 assert.equal(policy.canOpenManagementPath('Staff','/management/dashboard/specialists/finance'),false);
 for(const [desk,role] of [['marketing','Staff'],['finance','HR'],['it','Operations']]){
  assert.equal(policy.canUseSpecialistDesk(desk,role,[]),false);
  assert.equal(policy.canUseSpecialistDesk(desk,role,['portal.management']),false);
  assert.equal(policy.canUseSpecialistDesk(desk,role,['workspace.'+desk]),true);
  assert.equal(policy.canUseSpecialistDesk(desk,'Admin',['workspace.'+desk]),false);
 }
});

test('Management path forwarding replaces a caller-supplied path before and after Auth refresh',async()=>{
 const policy=load('src/lib/security/management-access.ts',{});
 const forwarded=[];
 const {proxy}=load('src/proxy.ts',{
  '@/lib/security/preview-write-policy':{previewRuntime:()=>false,previewRequestAllowed:async()=>true},
  '@supabase/ssr':{createServerClient:(_url,_key,{cookies})=>({auth:{getClaims:async()=>cookies.setAll([{name:'fixture',value:'fresh',options:{}}])}})},
  'next/server':{NextResponse:{next:({request})=>{
   forwarded.push(request.headers.get(policy.managementPathHeader));
   return {headers:new Headers(),cookies:{set(){}}};
  }}},
  '@/lib/security/policy':{isPrivatePath:()=>true},
  '@/lib/security/auth-config':{authConfiguration:async()=>({})},
  '@/lib/security/owner-pilot':{},
  '@/lib/security/workspace-routing':{workspaceNavigation:()=>null},
  '@/lib/companies/ayman-host-routing':{aymanHostRouting:()=>null},
  '@/lib/security/management-access':policy,
 });
 const pathname='/management/dashboard/finance-center';
 await proxy({method:'GET',nextUrl:{pathname},headers:new Headers([[policy.managementPathHeader,'/management/dashboard']]),
  cookies:{getAll:()=>[],set(){}}});
 assert.deepEqual(forwarded,[pathname,pathname]);
});

const jsx=(_element,props)=>props;
const reactRuntime={jsx,jsxs:jsx,Fragment:Symbol()};
const navigation={notFound(){throw Error('NOT_FOUND');},redirect(path){throw Error(path);}};

test('Management layout keeps specialist routes and withholds the desk until the existing role and delegation match',async()=>{
 const policy=load('src/lib/security/management-access.ts',{});
 const actor={role:'Admin',membership:{permissions:['portal.management']}};
 let path='/management/dashboard';
 const {default:layout}=load('src/app/management/dashboard/layout.tsx',{
  'react/jsx-runtime':reactRuntime,'next/navigation':navigation,'next/headers':{headers:async()=>new Headers([[policy.managementPathHeader,path]])},
  '@/lib/security/access':{},'@/lib/security/management-access':policy,
  '@/lib/security/management-workspace':{requireManagementWorkspace:async()=>actor},'@/lib/security/auth-config':{authConfiguration:async()=>({preview:false})},
  './LegacyWorkspace':{},'@/components/auth/PreviewDataStatus':{},'@/components/auth/AccessUnavailable':{},'@/components/auth/WorkspaceAccessDenied':{},
 });
 for(const [desk,role] of [['marketing','Staff'],['finance','HR'],['it','Operations']]){
  path='/management/dashboard/specialists/'+desk;
  actor.role='Admin';
  actor.membership.permissions=['portal.management','workspace.'+desk];
  assert.equal((await layout({children:'protected'})).workspace,policy.specialistDesks[desk].en);
  actor.role=role;
  actor.membership.permissions=['portal.management'];
  assert.equal((await layout({children:'protected'})).children,undefined);
  actor.membership.permissions.push('workspace.'+desk);
  assert.equal((await layout({children:'protected'})).children[1],'protected');
 }
 path='/management/dashboard/finance-center';
 actor.role='Staff';
 await assert.rejects(layout({children:'protected'}),/\/management\/dashboard/);
});

test('HR and Staff home render separately using the existing verified runtime',()=>{
 let role='HR';
 const ProfileHome=Symbol('HR'),StaffHome=Symbol('Staff'),CompanyHome=Symbol('Company');
 const react={jsx:(type,props)=>({type,props})};
 const {default:home}=load('src/components/company-admin/CompanyAdminHome.tsx',{
  'react/jsx-runtime':react,'next/navigation':{usePathname:()=>'/management/dashboard',useSearchParams:()=>new URLSearchParams()},
  '@/components/accounts/AccountsRuntime':{useAccountsRuntime:()=>role==='HR'?{profile:{role}}:null},
  '@/components/it-operations/OperationsRuntime':{useOperationsRuntime:()=>null},
  '@/components/staff-dashboard/StaffRuntime':{useStaffRuntime:()=>role==='Staff'?{profile:{role}}:null},
  './CompanyAdminRuntime':{useCompanyAdminRuntime:()=>null},'@/components/it-operations/navigation':{},
  '@/components/command-center/CommandCenter':{default:CompanyHome},'@/components/accounts/AccountsHome':{default:ProfileHome},
  '@/components/it-operations/OperationsHome':{},'@/components/staff-dashboard/StaffHome':{default:StaffHome},
 });
 assert.equal(home().type,ProfileHome);
 assert.equal(home().props.hrHome,true);
 role='Staff';
 assert.equal(home().type,StaffHome);
});

test('Management session scope changes on specialist grant revocation without changing identity',async()=>{
 const policy=load('src/lib/security/management-access.ts',{});
 const permissions=['portal.management','workspace.finance'];
 const actor={user:{id:'authorized-hr'},organizationId:'tenant-one',membership:{permissions},
  supabase:{from(table){
   const query={select:()=>query,eq:()=>query,single:async()=>({data:{legacy_table:'staff_list',legacy_id:17,portal:'management'}}),
    maybeSingle:async()=>({data:{id:17,name:'Fixture HR',role:'HR',username:'hr'}})};
   assert.ok(['app_memberships','staff_list'].includes(table));
   return query;
  }}};
 const {GET}=load('src/app/api/auth/profile/route.ts',{
  '@/lib/security/management-access':policy,'@/lib/security/ksa-workspace':{},'@/lib/companies/catalog':{isIsolatedCompanyId:()=>false},
  '@/lib/companies/access':{},'@/lib/security/access':{requirePermission:async()=>actor},'@/lib/security/http':{privateHeaders:{'Cache-Control':'private, no-store'}},
  '@/lib/security/profile':{},'@/lib/security/master-owner':{},'@/lib/security/grand-master':{},'@/lib/security/auth-config':{authConfiguration:async()=>({preview:false})},
 });
 const read=async()=> (await GET(new Request('http://localhost:3000/api/auth/profile?portal=management&view=workspace-scope'))).json();
 const granted=await read();
 permissions.pop();
 const revoked=await read();
 assert.equal(granted.userId,revoked.userId);
 assert.deepEqual(JSON.parse(granted.binding).at(-1),['finance']);
 assert.deepEqual(JSON.parse(revoked.binding).at(-1),[]);
});

test('International Representative verifies the current tenant, active binding and status before rendering',async()=>{
 class AccessError extends Error{constructor(status,code){super(code);this.status=status;this.code=code;}}
 let signedIn=true,portal='ksa',profileStatus='Active',mappingTable='ksa_branch_staff_list',dbFailure=false;
 let filters=[];
 const {requireKsaWorkspace}=load('src/lib/security/ksa-workspace.ts',{
  'server-only':{},'./auth-config':{authConfiguration:async()=>({preview:false})},
  './access':{AccessError,requirePermission:async permission=>{
   assert.equal(permission,'portal.ksa');
   if(!signedIn)throw new AccessError(401,'SIGN_IN_REQUIRED');
   return {user:{id:'signed-in-representative'},organizationId:'authorized-tenant',membership:{portal},supabase:{from(table){
    const query={select:()=>query,eq:(key,value)=>{filters.push([table,key,value]);return query;},maybeSingle:async()=>table==='app_memberships'?
     {data:{legacy_table:mappingTable,legacy_id:41},error:dbFailure}: {data:{id:41,name:'Fixture Representative',role:'Representative',status:profileStatus}}};
    return query;
   }}};
  }},
 });
 const denied=Symbol('denied'),retry=Symbol('retry');
 const {default:layout}=load('src/app/ksa/dashboard/layout.tsx',{
  'react/jsx-runtime':{jsx:(type,props)=>type===denied||type===retry?type:props},'next/navigation':navigation,
  '@/lib/security/access':{AccessError},'@/lib/security/ksa-workspace':{requireKsaWorkspace},
  '@/components/auth/WorkspaceAccessDenied':{default:denied},'@/components/auth/AccessUnavailable':{default:retry},
  '@/components/auth/WorkspaceSessionBoundary':{},'./LegacyWorkspace':{},
 });
 const open=()=>layout({children:'protected'});
 const result=await open();
 assert.equal(result.scope,'ksa');
 assert.equal(result.children.profile.id,41);
 assert.equal(result.children.children,'protected');
 assert.deepEqual(filters,[
  ['app_memberships','user_id','signed-in-representative'],['app_memberships','organization_id','authorized-tenant'],
  ['app_memberships','portal','ksa'],['app_memberships','active',true],['ksa_branch_staff_list','id',41],
 ]);
 profileStatus='Disabled';
 assert.equal(await open(),denied);
 profileStatus='Active';
 mappingTable='staff_list';
 assert.equal(await open(),denied);
 portal='management';
 filters=[];
 assert.equal(await open(),denied);
 assert.deepEqual(filters,[]);
 portal='ksa';
 dbFailure=true;
 assert.equal(await open(),retry);
 signedIn=false;
 await assert.rejects(open(),/\/login/);
});

test('Specialist page requires the matching active role and grant before loading a report',async()=>{
 const policy=load('src/lib/security/management-access.ts',{});
 const actor={role:'Staff',membership:{permissions:['portal.management']},organizationId:'tenant-one'};
 let reads=0;
 const {default:page}=load('src/app/management/dashboard/specialists/[desk]/page.tsx',{
  'react/jsx-runtime':reactRuntime,'next/navigation':navigation,'next/link':{default:()=>null},
  'lucide-react':{},'./workspace.module.css':{default:{}},
  '@/components/accounts/AccountsHome':{default:()=>null},'@/lib/security/access':{},
  '@/lib/security/management-access':policy,'@/lib/security/management-workspace':{requireManagementWorkspace:async()=>actor},
  '@/lib/reports/lead-performance':{leadReportDates:()=>({from:'2026-11-20',to:'2026-11-26'}),parseLeadReportRequest:input=>Object.fromEntries(input)},
  '@/lib/reports/read-lead-performance':{readLeadPerformance:async (context,filters)=>{
   assert.equal(context.organizationId,'tenant-one');assert.equal(filters.from,'2026-11-20');
   reads++;return {sources:[{source:'Website',leads:2,contacted:1}]};
  }},
 });
 const enter=desk=>page({params:Promise.resolve({desk})});
 await assert.rejects(enter('marketing'),/NOT_FOUND/);
 actor.membership.permissions.push('workspace.marketing','workspace.finance');
 await assert.rejects(enter('finance'),/NOT_FOUND/);
 await assert.rejects(enter('admin'),/NOT_FOUND/);
 assert.equal(reads,0);
 assert.match(JSON.stringify(await enter('marketing')),/Website/);
 assert.equal(reads,1);
 actor.role='HR';
 assert.match(JSON.stringify(await enter('finance')),/অর্থ ও হিসাব/);
 actor.role='Operations';
 actor.membership.permissions.push('workspace.it');
 assert.match(JSON.stringify(await enter('it')),/ডকুমেন্ট টুলস/);
 assert.equal(reads,1);
});

test('Marketplace directory lists 100 verified memberships without fan-out and fetches only the selected tenant',async()=>{
 const members=Array.from({length:100},(_,index)=>({id:'fixture-'+(index+1),name:'Fixture '+(index+1),role:'admin'}));
 const rpc=[];
 let nativeAuthorized=false;
 const {default:page}=load('src/app/management/marketplace/page.tsx',{
  'react/jsx-runtime':reactRuntime,'next/navigation':navigation,'next/link':{default:()=>null},
  '@/lib/lead-routing/communication-mode':{centralCommunicationEnabled:()=>true},
  '@/components/notifications/InquiryNotifications':{},'@/components/company-admin/AgencyInquiryQueues':{},
  '@/components/company-admin/today.module.css':{default:{today:'today'}},
  '@/lib/companies/marketplace-membership':{myMarketplaceAgencies:async()=>members},
  '@/utils/supabase/server':{createServerSupabase:async()=>({rpc:async(name,args)=>{
   rpc.push([name,args.p_agency]);return {data:name==='app_organization_lifecycle'?{agency:args.p_agency,registration:'TEST-100'}:[]};
  }})},
  '@/lib/security/access':{},'@/lib/companies/catalog':{isCompanyId:id=>id==='srp',isIsolatedCompanyId:id=>id==='srp'},
  '@/lib/companies/server-config':{requireCompanyWorkspaces:()=>undefined},
  '@/lib/companies/access':{requireCompanyAccess:async id=>{
   assert.equal(id,'srp');
   if(!nativeAuthorized)throw Error('COMPANY_ACCESS_DENIED');
   return {user:{email:'native@fixture.invalid'}};
  }},
  '@/lib/lead-routing/agency-intake-policy':{agencyRegistrationEnabled:()=>false},
  '@/components/master-dashboard/OrganizationLifecycle':{default:()=>null},
  '@/lib/security/workspace-desks':{isWorkspaceDesk:()=>false,workspaceDesks:{}},
 });
 const open=params=>page({searchParams:Promise.resolve(params)});
 const ninth=JSON.stringify(await open({page:'9'}));
 assert.match(ninth,/Fixture 100/);
 assert.doesNotMatch(ninth,/"children":"Fixture 1"/);
 assert.deepEqual(rpc,[]);
 await assert.rejects(open({agency:'unlisted'}),/NOT_FOUND/);
 assert.match(JSON.stringify(await open({agency:'fixture-100'})),/TEST-100/);
 assert.deepEqual(rpc,[['app_marketplace_agency_team','fixture-100'],['app_organization_lifecycle','fixture-100'],['app_dashboard_workspace_role','fixture-100']]);
 members.push({id:'srp',name:'SRP fixture',role:'staff'});
 assert.doesNotMatch(JSON.stringify(await open({agency:'srp'})),/management\/agencies\/srp/);
 nativeAuthorized=true;
 const native=JSON.stringify(await open({agency:'srp'}));
 assert.match(native,/management\/agencies\/srp/);
 assert.match(native,/native@fixture\.invalid/);
});
