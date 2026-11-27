import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const companies=['alislah','thawabet','srp','mahmuda','ayman'];
const source=readFileSync(new URL('../../src/components/staff-dashboard/AssignedInquiryFrame.tsx',import.meta.url),'utf8');
function harness(request){let stored,effect,cleanup;const Shell=()=>null;const exports={};const jsx=(type,props)=>({type,props});const dependencies={'react':{useState:()=>[stored,value=>{stored=value;}],useEffect:fn=>{effect=fn;}},'react/jsx-runtime':{jsx,jsxs:jsx},'@/lib/companies/catalog':{isCompanyId:value=>companies.includes(value)},'@/lib/security/browser-session':{signOut:async()=>{}},'./StaffShell':{default:Shell,__esModule:true}};
 vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports,require:name=>{assert.ok(Object.hasOwn(dependencies,name),name);return dependencies[name];},fetch:request,AbortController,URLSearchParams});
 return {...exports,Shell,render:props=>exports.default(props),start:()=>{cleanup=effect();},cleanup:()=>cleanup?.(),settle:()=>new Promise(resolve=>setImmediate(resolve))};
}
for(const company of companies)test(company+' assigned inbox mounts once inside the existing verified Staff shell',async()=>{let calls=0;const child={inboxState:'existing-child'};const h=harness(async(url,options)=>{calls++;const query=new URL(url,'http://localhost').searchParams;assert.equal(query.get('portal'),'management');assert.equal(query.get('view'),'workspace');assert.equal(query.get('company'),company==='alislah'?null:company);assert.equal(options.cache,'no-store');assert.equal(options.credentials,'same-origin');return Response.json({id:84,name:'Synthetic Staff',username:'synthetic-staff',role:'Staff',...(company==='alislah'?{}:{company})});});const props={company,agencyView:false,children:child};const pending=h.render(props);assert.equal(pending.props.role,'status');assert.notEqual(pending.props.children,child);h.start();await h.settle();const frame=h.render(props);assert.equal(frame.type,h.Shell);assert.equal(frame.props.company,company);assert.equal(frame.props.children.props.children,child);assert.equal(calls,1);h.cleanup();});
test('other roles, wrong company and unverified profile fields never become Staff',()=>{const h=harness(()=>assert.fail('No fetch'));for(const row of [null,[],{id:84,name:'S',role:'Admin'},{id:84,name:'S',role:'Founder'},{id:84,name:'S',role:'Staff',company:'srp'},{id:' ',name:'S',role:'Staff'},{id:84,name:'S',role:'Staff',company:'thawabet',username:7}])assert.equal(h.inquiryStaffProfile(row,'thawabet'),null);assert.equal(h.inquiryStaffProfile({id:84,name:'S',role:'Staff',company:'srp'},'alislah'),null);});
test('agency oversight and marketplace-only contexts keep their existing authorized page',()=>{const child={inbox:'existing'};for(const props of [{company:'alislah',agencyView:true,children:child},{company:'approved-new-agency',agencyView:false,children:child}]){const h=harness(()=>assert.fail('No ERP identity guessed'));const page=h.render(props);assert.equal(page.type,'main');assert.equal(page.props.children,child);h.start();h.cleanup();}});
test('denied display-profile read cannot manufacture a Staff shell or new membership',async()=>{const child={inbox:'existing-authorized-api'};const h=harness(async()=>new Response(null,{status:403}));const props={company:'alislah',agencyView:false,children:child};h.render(props);h.start();await h.settle();const frame=h.render(props);assert.equal(frame.type,'main');assert.equal(frame.props.children,child);h.cleanup();});
test('company switch never reuses the previous organization identity while verifying the next',async()=>{const h=harness(async()=>Response.json({id:84,name:'S',username:'s',role:'Staff'}));h.render({company:'alislah',agencyView:false,children:'A'});h.start();await h.settle();h.cleanup();const next=h.render({company:'thawabet',agencyView:false,children:'B'});assert.equal(next.type,'main');assert.equal(next.props.role,'status');assert.notEqual(next.props.children,'B');});
test('server page retains feature/write/send gates and original single inbox instance',()=>{const page=readFileSync(new URL('../../src/app/management/lead-inbox/[company]/page.tsx',import.meta.url),'utf8');assert.match(page,/LEAD_ROUTING_STAFF_INBOX_ENABLED/);assert.match(page,/canSend=\{staffSendEnabled\(process.env\)\}/);assert.match(page,/canReply=\{!central \|\| communicationWritesEnabled\(\)\}/);assert.equal((page.match(/<AssignedInbox\s/g)||[]).length,1);assert.match(page,/<AssignedInquiryFrame company=\{company\} agencyView=\{agencyView\}/);});

test('the Central agency page requires a session and an exact supervisor grant before rendering',async()=>{
 const page=readFileSync(new URL('../../src/app/management/lead-inbox/[company]/page.tsx',import.meta.url),'utf8');
 let user=null;
 const db={auth:{getUser:async()=>({data:{user},error:null})},rpc:async(name,args)=>{
  assert.equal(name,'app_marketplace_can_supervise');
  return {data:user.supervises===args.p_agency};
 }};
 const exports={},event=(name)=>()=>{throw Error(name);};
 const dependencies={
  'next/navigation':{notFound:event('404'),redirect:event('sign-in')},
  'react/jsx-runtime':{jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})},
  '@/lib/security/access':{authenticationFailureStatus:()=>401},
  '@/lib/security/auth-config':{authConfiguration:async()=>({url:'central-fixture'})},
  '@/lib/security/owner-pilot':{ownerPilotOrigin:'central-fixture'},
  '@/utils/supabase/server':{createServerSupabase:async()=>db},
  '@/lib/lead-routing/communication-mode':{centralCommunicationEnabled:()=>true,communicationWritesEnabled:()=>false},
  '@/lib/lead-routing/staff-send-gate':{staffSendEnabled:()=>false},
  '@/lib/companies/catalog':{isCompanyId:value=>companies.includes(value),companyLabels:{alislah:'AL ISLAH'}},
  '@/lib/companies/marketplace-membership':{myMarketplaceAgencies:async()=>[{id:'new-agency',name:'New agency'}]},
 };
 vm.runInNewContext(ts.transpileModule(page,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{
  exports,require:name=>dependencies[name]??{},URLSearchParams,process:{env:{LEAD_ROUTING_STAFF_INBOX_ENABLED:'true'}},
 });
 const open=(company,scope='agency')=>exports.default({params:Promise.resolve({company}),searchParams:Promise.resolve({scope})});
 await assert.rejects(open('alislah'),/sign-in/);
 user={supervises:'alislah'};
 await assert.rejects(open('new-agency'),/404/);
 assert.equal((await open('alislah')).props.agencyView,true);
 user={supervises:null};
 await assert.rejects(open('alislah'),/404/);
 assert.equal((await open('new-agency','staff')).props.company,'new-agency');
 await assert.rejects(open('other-agency','staff'),/404/);
});
