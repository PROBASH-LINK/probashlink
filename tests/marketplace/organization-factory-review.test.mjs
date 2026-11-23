import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import * as catalog from '../../src/lib/companies/catalog.ts';

const root=new URL('../../',import.meta.url);
function load(file,modules,env={}){
  const source=readFileSync(new URL(file,root),'utf8');
  const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
  const sandboxModule={exports:{}};
  vm.runInNewContext(js,{exports:sandboxModule.exports,module:sandboxModule,Request,Response,URL,process:{env},
    require(name){assert.ok(Object.hasOwn(modules,name),'Unexpected dependency '+name);return modules[name];}});
  return sandboxModule.exports;
}
const model=load('src/lib/marketplace/organization-review.ts',{'../companies/catalog':catalog});
const draft={id:'sixth-agency',name:'Example agency',registration:'',kind:'travel',publish:false};
const row=(id='sixth-agency',approved=false)=>({id,name:'Example agency',published:false,approved,receiving:false});
class AccessError extends Error{constructor(status,code){super(code);this.status=status;}}
const access={AccessError,accessFailure:error=>Response.json({error:error.message},{status:error.status||503})};

test('registration uses only the existing five fields, rejects privilege injection and canonicalises IDs',()=>{
  assert.equal(model.parseAgencyRegistration({...draft,id:' sixth-agency '}).id,'sixth-agency');
  for(const change of [{approved:true},{receiving:true},{role:'owner'},{organizationId:'other'},{id:'../escape'},{id:'all'},{id:'demo'},{name:' '},{kind:'other'},{publish:'true'},{name:'x'.repeat(121)},{name:'bad\nname'}]){
    assert.equal(model.parseAgencyRegistration({...draft,...change}),null,JSON.stringify(change));
  }
});
test('review stages use actual approval flags and never infer access from publication or receiving',()=>{
  const data=model.readAgencyReviews([row(),row('seventh-agency',true),{...row('srp',true),receiving:true},{...row('ayman',true),approved:null}]);
  assert.deepEqual(Array.from(data,x=>x.stage),['approval-pending','setup-required','access-review','unconfirmed']);
  assert.equal(model.reviewStaffHref(data[0]),null);
  assert.equal(model.reviewStaffHref(data[1]),null);
  assert.equal(model.reviewStaffHref(data[2]),'/admin/staff?company=srp');
  assert.equal(model.reviewStaffHref(data[3]),null);
  assert.deepEqual(Object.keys(data[0]).sort(),['approved','id','name','published','receiving','stage','workspaceCompany'].sort());
});
test('malformed or duplicate registry records fail closed instead of becoming empty or approved',()=>{
  for(const data of [null,{},[row(),row()],[{...row(),approved:'true'}],[{...row(),receiving:undefined}],[{...row(),id:'../x'}]]){
    assert.throws(()=>model.readAgencyReviews(data),/REGISTRY_UNAVAILABLE/);
  }
});
function reviewFixture(){
  const state={allowed:true,preview:false,origin:true,enabled:true,error:null,data:[row()],calls:[]};
  const route=load('src/app/api/admin/organization-factory/route.ts',{
    '@/lib/lead-routing/communication-mode':{centralCommunicationEnabled:()=>state.enabled},
    '@/lib/security/master-owner':{requireMasterOwner:async()=>{if(!state.allowed)throw new AccessError(403,'MASTER_ACCESS_DENIED');return{organizationId:'verified-org',supabase:{rpc:async(name,args)=>{state.calls.push({name,args});return{data:state.data,error:state.error};}}};}},
    '@/lib/security/access':access,'@/lib/security/http':{privateHeaders:{'Cache-Control':'private, no-store'}},
    '@/lib/security/auth-config':{authConfiguration:async()=>({url:'https://fixture.invalid',preview:state.preview})},
    '@/lib/security/owner-pilot':{ownerPilotOrigin:'https://fixture.invalid'},
    '@/lib/security/workspace-origin':{workspaceReadOrigin:()=>state.origin},
    '@/lib/marketplace/organization-review':model,
  });
  return {state,route,request:()=>new Request('https://probashlink.com/api/admin/organization-factory')};
}
test('Master review executes only the existing session-scoped read RPC and returns non-cacheable pending data',async()=>{
  const {state,route,request}=reviewFixture();
  const response=await route.GET(request());
  assert.equal(response.status,200);assert.match(response.headers.get('cache-control'),/no-store/);
  assert.equal((await response.json()).agencies[0].stage,'approval-pending');
  assert.equal(state.calls.length,1);assert.equal(state.calls[0].name,'app_master_marketplace_agencies');
  assert.equal(state.calls[0].args.p_org,'verified-org');
  assert.deepEqual(Object.keys(state.calls[0].args),['p_org']);
  assert.equal(route.POST,undefined);assert.equal(route.PATCH,undefined);
});
test('foreign-origin, non-Master, pilot Auth and caller-selected organization are denied before data reads',async()=>{
  for(const [field,value,status] of [['allowed',false,403],['origin',false,403],['preview',true,503],['enabled',false,404]]){
    const {state,route,request}=reviewFixture();state[field]=value;
    assert.equal((await route.GET(request())).status,status);assert.equal(state.calls.length,0);
  }
  const {state,route}=reviewFixture();
  assert.equal((await route.GET(new Request('https://probashlink.com/api/admin/organization-factory?organization=other'))).status,400);
  assert.equal(state.calls.length,0);
});
test('RLS denial, outages and malformed RPC results never turn into a successful review queue',async()=>{
  const {state,route,request}=reviewFixture();state.error={code:'42501'};
  assert.equal((await route.GET(request())).status,403);
  state.error={code:'PGRST202'};assert.equal((await route.GET(request())).status,503);
  state.error=null;state.data=[{id:'incomplete'}];assert.equal((await route.GET(request())).status,503);
});
test('existing registration handler keeps preview denial and never accepts approval or role fields',async()=>{
  const state={preview:false,calls:0};
  const route=load('src/app/api/admin/marketplace-agencies/route.ts',{
    '@/lib/marketplace/organization-review':model,
    '@/lib/lead-routing/communication-mode':{centralCommunicationEnabled:()=>true},
    '@/lib/lead-routing/agency-intake-policy':{masterManagementReadOnly:()=>state.preview,agencyIntakeWritesEnabled:()=>false},
    '@/lib/security/master-owner':{requireMasterOwner:async()=>({organizationId:'verified-org',supabase:{rpc:async(name,args)=>{
      state.calls++;assert.equal(name,'app_register_marketplace_agency');assert.equal(args.p_org,'verified-org');
      assert.equal(args.p_publish,false);assert.equal('approved' in args,false);return{data:args.p_id};
    }}})},
    '@/lib/security/access':access,'@/lib/security/http':{privateHeaders:{},readJson:req=>req.json()},
    '@/lib/security/auth-config':{authConfiguration:async()=>({url:'https://fixture.invalid'})},
    '@/lib/security/owner-pilot':{ownerPilotOrigin:'https://fixture.invalid'},
    '@/lib/security/workspace-origin':{workspaceSameOrigin:()=>true,workspaceReadOrigin:()=>true},
  },{PROBASHLINK_CENTRAL_WRITES_ENABLED:'true'});
  const request=body=>new Request('https://probashlink.com/api/admin/marketplace-agencies',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  assert.equal((await route.POST(request({...draft,approved:true}))).status,400);assert.equal(state.calls,0);
  state.preview=true;assert.equal((await route.POST(request(draft))).status,403);assert.equal(state.calls,0);
  state.preview=false;const response=await route.POST(request(draft));assert.equal(response.status,200);assert.equal((await response.json()).id,draft.id);assert.equal(state.calls,1);
});
test('real review cards escape agency input, retain pending flags and offer Staff Access only for approved known workspaces',()=>{
  const View=load('src/components/organization-factory/AgencyReviewList.tsx',{
    'react/jsx-runtime':awaitJsxRuntime,
    'next/link':({href,children})=>React.createElement('a',{href},children),
    '@/lib/marketplace/organization-review':model,
    './organization-factory.module.css':{list:'list',card:'card'},
  }).default;
  const pending=model.readAgencyReviews([{...row(),name:'<script>bad()</script>'}]);
  const html=renderToStaticMarkup(React.createElement(View,{rows:pending}));
  assert.ok(html.includes('Approval pending'));assert.ok(html.includes('&lt;script&gt;'));assert.ok(!html.includes('<script>'));
  assert.ok(!html.includes('/admin/staff'));assert.ok(!html.includes('<button'));
  const approved=renderToStaticMarkup(React.createElement(View,{rows:model.readAgencyReviews([row('srp',true)])}));
  assert.ok(approved.includes('/admin/staff?company=srp'));
});
const awaitJsxRuntime = await import('react/jsx-runtime');
