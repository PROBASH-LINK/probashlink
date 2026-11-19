import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {isUuid} from '../../src/lib/security/policy.ts';

const userId='10000000-0000-4000-8000-000000000001';
const organizationId='20000000-0000-4000-8000-000000000001';
const companies=['thawabet','srp','mahmuda','ayman'];
const source=ts.transpileModule(readFileSync(new URL('../../src/lib/companies/access.ts',import.meta.url),'utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText;
class AccessError extends Error{constructor(status,code){super(code);this.status=status;this.code=code;}}
class OnboardingReadError extends Error{}
const grant=company=>({company,master:true,role:'owner',identityScope:'management',authUserId:userId,organizationId,staffId:83,name:'Approved Master',username:'approved-master'});

test('native company identities require their own complete staff mapping', async () => {
 for (const company of companies) {
  const member = {company,role:'staff',id:'41',name:'Example Staff',username:'example-staff'};
  for (const invalid of [{id:null},{id:0},{id:company+'-owner'},{username:'  '},{name:null}]) {
   const store = context({membership:{...member,...invalid},master:grant});
   await assert.rejects(store.access(company), error => error.status===403);
   assert.equal(store.calls.length,1);
  }
  const owner = context({membership:{...member,role:'owner',id:company+'-owner'}});
  assert.equal((await owner.access(company)).profile.id,company+'-owner');
 }
});
function context({membership=null,membershipError=null,master,masterError=null,onboarding='ready',userError=null}={}){
 const calls=[];
 const client={auth:{async getUser(){return {data:{user:userError?null:{id:userId}},error:userError};}},async rpc(name,args){
  calls.push({name,args});
  return name==='app_master_company_access'?{data:typeof master==='function'?master(args.p_company):master,error:masterError}:{data:membership,error:membershipError};
 }};
 const testModule={exports:{}};
 const deps={
  'server-only':{},
  './catalog':{companyServices:Object.fromEntries(companies.map(company=>[company,{accessRpc:`app_my_${company}_access`}])),isIsolatedCompanyId:company=>companies.includes(company)},
  '@/utils/supabase/server':{createServerSupabase:async()=>client},
  '@/lib/security/access':{AccessError,authenticationFailureStatus:()=>401},
  '@/lib/security/auth-config':{configuredIdentityAllowed:async()=>true},
  './request-origin':{companySameOrigin:()=>true},
  '@/lib/security/workspace-origin':{workspaceHostMatches:()=>true,workspaceSameOrigin:()=>true},
  '@/lib/security/onboarding':{employeeOnboardingStatus:async()=>onboarding,OnboardingReadError},
  '@/lib/security/policy':{isUuid},
 };
 vm.runInNewContext(source,{module:testModule,exports:testModule.exports,process:{env:{NODE_ENV:'test'}},URL,require(name){if(Object.hasOwn(deps,name))return deps[name];throw Error(`Unexpected access dependency ${name}`);}});
 return {calls,access:testModule.exports.requireCompanyAccess};
}

test('ordinary company and original owner identities keep their existing staff mapping without a Master fallback',async()=>{
 for(const role of ['owner','admin','hr','staff','operations']){
  const store=context({membership:{company:'srp',id:7,name:'Existing Company Identity',username:'company-user',role},master:grant});
  const actor=await store.access('srp');
  assert.equal(actor.profile.id,'7');assert.equal(actor.profile.identityScope,'company');assert.equal(actor.companyRole,role);
  assert.equal(store.calls.length,1);assert.equal(store.calls[0].name,'app_my_srp_access');
 }
});
test('a delegated Master has an exact authenticated identity in all four companies without inventing a company staff ID',async()=>{
 for(const company of companies)for(const membershipError of [null,{code:'42501'}]){
  const store=context({membershipError,master:grant});const actor=await store.access(company);
  assert.equal(actor.company,company);assert.equal(actor.profile.id,userId);assert.notEqual(actor.profile.id,String(grant(company).staffId));
  assert.equal(actor.profile.masterStaffId,'83');assert.equal(actor.profile.organizationId,organizationId);
  assert.equal(actor.profile.identityScope,'management');assert.equal(actor.profile.role,'Admin');assert.equal(actor.companyRole,'owner');
  assert.equal(store.calls.length,2);assert.equal(store.calls[1].name,'app_master_company_access');
  assert.deepEqual(Object.keys(store.calls[1].args),['p_company']);assert.equal(store.calls[1].args.p_company,company);
 }
});
test('cross-company, other-user, aliased or incomplete Master grant responses fail closed',async()=>{
 const valid=grant('srp');
 const invalid=[null,{}, {...valid,company:'thawabet'},{...valid,master:'true'},{...valid,master:false},
  {...valid,role:'admin'},{...valid,identityScope:'company'},{...valid,authUserId:'another-user'},
  {...valid,organizationId:'invalid'},{...valid,staffId:7},{...valid,staffId:0},{...valid,staffId:'83'},
  {...valid,staffId:Number.MAX_SAFE_INTEGER+1},{...valid,name:''},{...valid,username:' '}];
 for(const master of invalid)await assert.rejects(context({master}).access('srp'),error=>error.status===403&&error.code==='COMPANY_ACCESS_DENIED');
});
test('an outage or malformed company membership does not fall through to broader access',async()=>{
 for(const options of [{membershipError:{code:'PGRST000'}},{membershipError:{code:'PGRST202'}},{membership:{}},{membership:{company:'ayman',role:'owner'}},{membership:{company:'srp',role:'unknown'}}]){
  const store=context({...options,master:grant});
  await assert.rejects(store.access('srp'),error=>error.code==='COMPANY_ACCESS_DENIED');assert.equal(store.calls.length,1);
 }
});
test('unavailable or revoked grants never authorize a delegate',async()=>{
 for(const [code,status] of [['42501',403],['PGRST000',503],['PGRST202',503]]){
  await assert.rejects(context({master:grant,masterError:{code}}).access('srp'),error=>error.status===status);
 }
 let active=true;const store=context({master:company=>active?grant(company):{master:false}});
 assert.equal((await store.access('srp')).profile.identityScope,'management');active=false;
 await assert.rejects(store.access('srp'),error=>error.status===403);
 assert.equal(store.calls.filter(call=>call.name==='app_master_company_access').length,2);
});
test('authentication and pending account setup deny before any membership or grant lookup',async()=>{
 const unsigned=context({userError:{status:401},master:grant});
 await assert.rejects(unsigned.access('srp'),error=>error.status===401);assert.equal(unsigned.calls.length,0);
 const pending=context({onboarding:'pending',master:grant});
 await assert.rejects(pending.access('srp'),error=>error.code==='ACCOUNT_SETUP_REQUIRED');assert.equal(pending.calls.length,0);
});
