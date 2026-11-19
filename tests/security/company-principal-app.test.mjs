import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {signPrincipalRequest,verifyPrincipalRequest} from '../../supabase/functions/_shared/principal-signature.ts';
import {publicAuthConfiguration} from '../../src/lib/security/public-auth-config.ts';
class AccessError extends Error{constructor(status,message){super(message);this.status=status;}}
test('normal app sends the original session exclusively to a matching company Edge gate and uses only the target public key for platform verification',async()=>{
 const ref='pkvklrqjievifymscozs',company='mahmuda',url='https://'+ref+'.supabase.co',org=crypto.randomUUID(),sub=crypto.randomUUID(),token='current.user.session';
 const jwt='eyJhIjoxfQ.'+Buffer.from(JSON.stringify({ref,role:'anon'})).toString('base64url')+'.stub';
 const vars={MAHMUDA_PRIMARY_BUSINESS_MODE:'bound-actions',MAHMUDA_PRIMARY_BUSINESS_HMAC_KEY:'1'.repeat(64),MAHMUDA_PRINCIPAL_GATEWAY_ANON_JWT:jwt};
 const actor={company,companyRole:'owner',profile:{identityScope:'company'},user:{id:sub},supabase:{auth:{getSession:async()=>({data:{session:{user:{id:sub},access_token:token}}})}}};
 const master={user:{id:sub},organizationId:org,masterStaffId:'7'},calls=[];
 const deps={'server-only':{},'@/lib/security/access':{AccessError},'@/lib/security/master-owner':{requireMasterOwner:async()=>master},
  './principal-signature':{signPrincipalRequest},'@/lib/security/public-auth-config':{publicAuthConfiguration},
  './business-project':{companyProjectRefs:{mahmuda:ref,srp:'another'},businessProject:()=>({url,key:'sb_publishable_fixture01234567890123'})}};
 const mod={exports:{}},source=readFileSync(new URL('../../src/lib/companies/primary-business.ts',import.meta.url),'utf8');
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(js,{module:mod,exports:mod.exports,require:key=>deps[key],process:{env:vars},AbortSignal,URL,fetch:async(dest,init)=>{
  assert.equal(dest,url+'/functions/v1/company-principal-business');
  assert.equal(init.redirect,'error');assert.equal(init.headers.Authorization,'Bearer '+jwt);assert.equal(init.headers['x-central-session'],token);
  const b=JSON.parse(init.body);assert.deepEqual(b,{action:'work_categories.list',page:1,search:'',organization:org});
  assert.equal(await verifyPrincipalRequest(vars.MAHMUDA_PRIMARY_BUSINESS_HMAC_KEY,company,ref,init.headers['x-company-timestamp'],token,init.body,init.headers['x-company-signature']),true);
  calls.push(dest);return Response.json({company,module:'categories',page:1,pageSize:30,rows:[],total:0});
 }});
 const req=new Request('https://portal.invalid/api/companies/mahmuda/modules?module=categories');
 assert.equal((await mod.exports.primaryCategoryRows(actor,req,1,'')).company,company);
 master.masterStaffId='55';await assert.rejects(mod.exports.primaryCategoryRows(actor,req,1,''),e=>e.status===403);master.masterStaffId='7';
 vars.SRP_PRIMARY_BUSINESS_HMAC_KEY=vars.MAHMUDA_PRIMARY_BUSINESS_HMAC_KEY;await assert.rejects(mod.exports.primaryCategoryRows(actor,req,1,''),e=>e.status===503);delete vars.SRP_PRIMARY_BUSINESS_HMAC_KEY;
 vars.MAHMUDA_PRINCIPAL_GATEWAY_ANON_JWT='invalid';await assert.rejects(mod.exports.primaryCategoryRows(actor,req,1,''),e=>e.status===503);
 assert.equal(calls.length,1);
});

test('only isolated preview same-site reads accept the internally normalized localhost URL at the actual configured numeric HTTP Host',()=>{
 const env={NODE_ENV:'development',APP_ENV:'isolated',APP_ORIGIN:'http://127.0.0.1:39841'},mod={exports:{}};
 const src=readFileSync(new URL('../../src/lib/security/workspace-origin.ts',import.meta.url),'utf8');
 vm.runInNewContext(ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,
  {module:mod,exports:mod.exports,require:()=>({sameOrigin:()=>false}),process:{env},URL});
 const {workspaceReadOrigin,workspaceSameOrigin}=mod.exports,internal='http://localhost:39841/api/companies/srp/modules';
 const request=(extra={},method='GET')=>new Request(internal,{method,headers:{host:'127.0.0.1:39841','sec-fetch-site':'same-origin',...extra}});
 assert.ok(workspaceReadOrigin(request(),env.APP_ORIGIN));assert.ok(workspaceSameOrigin(request(),env.APP_ORIGIN));
 for(const extra of [{host:'external.invalid'},{host:'127.0.0.1:8080'},{Origin:'http://localhost:39841'},{'sec-fetch-site':'cross-site'}])assert.equal(workspaceReadOrigin(request(extra),env.APP_ORIGIN),false);
 assert.equal(workspaceSameOrigin(request({},'POST'),env.APP_ORIGIN),false);
 env.VERCEL_ENV='preview';assert.equal(workspaceSameOrigin(request(),env.APP_ORIGIN),false);delete env.VERCEL_ENV;
 env.NODE_ENV='production';assert.equal(workspaceSameOrigin(request(),env.APP_ORIGIN),false);
});

test('finance handoff uses the verified Central clock and stops before dispatch when the caller binding changes',async()=>{
 const company='ayman',ref='xwrkcgiqbeksczvwqgux',url='https://'+ref+'.supabase.co';
 const user=crypto.randomUUID(),token='test.user.token',issuerTime=Date.now()-48000,secret='e'.repeat(64);
 const gateway='eyJhIjoxfQ.'+Buffer.from(JSON.stringify({ref,role:'anon'})).toString('base64url')+'.stub';
 const vars={AYMAN_PRIMARY_BUSINESS_HMAC_KEY:secret,AYMAN_PRINCIPAL_GATEWAY_ANON_JWT:gateway,AYMAN_FINANCE_WRITES_ENABLED:'false'};
 const payload=JSON.stringify({action:'finance',operation:'read',input:{}});
 let authority={company,subject:user,role:'staff',issued_at:new Date(issuerTime).toISOString()};
 const actor={company,companyRole:'staff',user:{id:user},supabase:{
   auth:{getSession:async()=>({data:{session:{user:{id:user},access_token:token}}})},
   rpc:async(name,args)=>{assert.equal(name,'company_finance_caller');assert.equal(args.p_company,company);return {data:authority,error:null};},
 }};
 const deps={'server-only':{},'@/lib/security/access':{AccessError},'@/lib/security/master-owner':{},
  './principal-signature':{signPrincipalRequest},'@/lib/security/public-auth-config':{publicAuthConfiguration},
  './business-project':{companyProjectRefs:{ayman:ref},businessProject:(agency,write,env)=>{
    assert.equal(agency,company);assert.equal(write,false);assert.equal(env.AYMAN_DATA_WRITES_ENABLED,'false');
    return {url,key:'sb_publishable_synthetic012345678901'};
  }}};
 let sent=0;
 const mod={exports:{}},src=readFileSync(new URL('../../src/lib/companies/primary-business.ts',import.meta.url),'utf8');
 vm.runInNewContext(ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,
  {module:mod,exports:mod.exports,require:k=>deps[k],process:{env:vars},AbortSignal,performance,Date,fetch:async(dest,init)=>{
    assert.equal(dest,url+'/functions/v1/company-principal-business');
    const ts=init.headers['x-company-timestamp'];assert.equal(Number(ts),issuerTime);
    assert.equal(await verifyPrincipalRequest(secret,company,ref,ts,token,payload,init.headers['x-company-signature'],issuerTime),true);
    sent++;return Response.json({ok:true});
  }});
 assert.equal((await mod.exports.signedCompanyRequest(actor,false,payload,true)).status,200);
 for(const override of [{subject:crypto.randomUUID()},{company:'mahmuda'},{role:'owner'},{issued_at:'invalid'}]){
   const original=authority;authority={...original,...override};
   await assert.rejects(mod.exports.signedCompanyRequest(actor,false,payload,true),e=>[403,503].includes(e.status));
   authority=original;
 }
 assert.equal(sent,1);
});

test('the application signer stays a byte-identical copy of the Edge function signer',()=>{
 // Vercel uploads exclude /supabase (.vercelignore), so the app imports its own copy of the shared signer.
 const app=readFileSync(new URL('../../src/lib/companies/principal-signature.ts',import.meta.url),'utf8');
 const edge=readFileSync(new URL('../../supabase/functions/_shared/principal-signature.ts',import.meta.url),'utf8');
 assert.equal(app,edge);
});
