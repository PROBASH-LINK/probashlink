import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
const require = createRequire(import.meta.url);
const ts = require('typescript');
const base = 'https://qxuxaymcsrjpzjserwzd.supabase.co';
const userId = '00000000-0000-4000-8000-000000000088';
const orgId = '00000000-0000-4000-8000-000000000001';
const otherId = '00000000-0000-4000-8000-000000000099';
const sourceRoot = new URL('../../supabase/functions/', import.meta.url);
function extract(file, name, bindings={}) {
 const source = readFileSync(new URL(file, sourceRoot),'utf8');
 const parsed = ts.createSourceFile(file,source,ts.ScriptTarget.ES2022,true,ts.ScriptKind.TS);
 const fn = parsed.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text===name);
 assert.ok(fn,`Actual candidate ${name} exists in ${file}`);
 const text=fn.getText(parsed).replace(/^export /,'');
 const code=ts.transpileModule(text+`\nmodule.exports=${name};`,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
 const holder={exports:{}};
 vm.runInNewContext(code,{module:holder,Request,Response,URL,AbortSignal,atob,headers:{'Content-Type':'application/json'},...bindings});
 return holder.exports;
}
const config={centralUrl:base,databaseUrl:base,centralPublicKey:'fixture-public-key',serviceKey:'fixture-service-key'};
const token='fixture.jwt.signature';
const request=company=>new Request(`https://edge.invalid/${company}`,{headers:{Authorization:`Bearer ${token}`}});
function gatewayFixture(company, options={}) {
 const calls=[];
 const auth=options.auth??{id:userId,email_confirmed_at:'2026-11-18T00:00:00Z'};
 const member=Object.hasOwn(options,'member')?options.member:{company,role:'staff',id:12,name:'Company Staff',username:'company-staff'};
 const grant={company,role:'owner',master:true,identityScope:'management',authUserId:userId,organizationId:orgId,staffId:88,name:'Approved Master',username:'approved-master',...(options.grant??{})};
 const transport=async(url,init={})=>{
  calls.push({url,init});
  if(url.endsWith('/auth/v1/user'))return Response.json(auth,{status:options.authStatus??200});
  if(url.endsWith(`/rpc/app_my_${company}_access`))return Response.json(member,{status:options.memberStatus??200});
  if(url.endsWith('/rpc/app_master_company_access'))return Response.json(grant,{status:options.grantStatus??200});
  if(url.endsWith('company_workspace_overview'))return Response.json({company,role:options.overviewRole??(member?.role==='staff'?'staff':'owner'),leads:4,newLeads:1},{status:options.overviewStatus??200});
  throw Error(`Unexpected transport path ${url}`);
 };
 const handler=extract(company==='thawabet'?'company-workspace/handler.ts':`${company}-workspace/index.ts`,'handleCompanyOverview');
 return {calls,handler,transport};
}
for(const company of ['thawabet','srp','mahmuda','ayman']) {
 test(`${company}: ordinary staff and original company owner retain the existing independent membership path`,async()=>{
  for(const role of ['staff','owner']){
   const f=gatewayFixture(company,{member:{company,role,id:12,name:'Company Actor',username:'company-actor'},overviewRole:role});
   const response=await f.handler(request(company),config,f.transport);assert.equal(response.status,200);
   const result=await response.json();assert.equal(result.role,role);assert.equal(result.profile.id,12);
   assert.equal(f.calls.some(call=>call.url.endsWith('app_master_company_access')),false);
   const data=f.calls.find(call=>call.url.endsWith('company_workspace_overview'));
   assert.deepEqual(JSON.parse(data.init.body),{p_auth_user_id:userId});
  }
 });
 test(`${company}: explicit grant uses actual Master identity without fabricating a company staff ID`,async()=>{
  const f=gatewayFixture(company,{member:null});
  const response=await f.handler(request(company),config,f.transport);assert.equal(response.status,200);
  const result=await response.json();assert.equal(result.role,'owner');assert.equal(result.profile.authUserId,userId);assert.equal(result.profile.staffId,88);assert.equal(result.profile.identityScope,'management');assert.equal(Object.hasOwn(result.profile,'id'),false);
  const grantCall=f.calls.find(call=>call.url.endsWith('app_master_company_access'));
  assert.deepEqual(JSON.parse(grantCall.init.body),{p_company:company});
  assert.equal(grantCall.init.headers.Authorization,`Bearer ${token}`);assert.equal(grantCall.init.headers.apikey,config.centralPublicKey);
  const dataCall=f.calls.find(call=>call.url.endsWith('company_workspace_overview'));assert.deepEqual(JSON.parse(dataCall.init.body),{p_auth_user_id:userId});
 });
 test(`${company}: grant absence, wrong actor/company/scope and owner alias fail before service reads`,async()=>{
  const rejected=[{master:false},{master:'true'},{authUserId:otherId},{company:'another-company'},{identityScope:'company'},{role:'admin'},{staffId:7},{staffId:0},{staffId:'88'},{organizationId:'invalid'},{name:''},{username:''}];
  for(const grant of rejected){
   const f=gatewayFixture(company,{member:null,grant});
   const response=await f.handler(request(company),config,f.transport);assert.equal(response.status,403,JSON.stringify(grant));
   assert.equal(f.calls.some(call=>call.url.endsWith('company_workspace_overview')),false);
  }
 });
 test(`${company}: denied membership may use a valid explicit grant; malformed/failed membership cannot`,async()=>{
  const denied=gatewayFixture(company,{member:{error:'ACCESS_DENIED'},memberStatus:403});
  assert.equal((await denied.handler(request(company),config,denied.transport)).status,200);
  for(const options of [{member:null,memberStatus:401},{member:null,memberStatus:500},{member:{}},{member:{company:'wrong',role:'owner'}},{member:false}]){
   const f=gatewayFixture(company,options);assert.equal((await f.handler(request(company),config,f.transport)).status,403);
   assert.equal(f.calls.some(call=>call.url.endsWith('app_master_company_access')),false);
   assert.equal(f.calls.some(call=>call.url.endsWith('company_workspace_overview')),false);
  }
 });
 test(`${company}: failed Auth or session grant never reaches privileged data, and DB role must agree`,async()=>{
  for(const options of [{authStatus:401},{auth:{id:userId,email_confirmed_at:null}},{auth:{id:'fake',email_confirmed_at:'fixture'}},{member:null,grantStatus:403}]){
   const f=gatewayFixture(company,options);assert.ok([401,403].includes((await f.handler(request(company),config,f.transport)).status));assert.equal(f.calls.some(call=>call.url.endsWith('company_workspace_overview')),false);
  }
  const f=gatewayFixture(company,{member:null,overviewRole:'staff'});assert.equal((await f.handler(request(company),config,f.transport)).status,403);
 });
 test(`${company}: Operations keeps scoped view restrictions and never invokes Master fallback`,async()=>{
  const member={company,role:'operations',id:12,name:'Operations',username:'operator'};
  const f=gatewayFixture(company,{member});
  assert.equal((await f.handler(request(company),config,f.transport)).status,403);
  const scoped=new Request(`https://edge.invalid/${company}?view=lead-inbox`,{headers:{Authorization:`Bearer ${token}`}});
  const response=await f.handler(scoped,config,f.transport);assert.equal(response.status,200);assert.equal((await response.json()).role,'operations');
  assert.equal(f.calls.some(call=>call.url.endsWith('app_master_company_access')||call.url.endsWith('company_workspace_overview')),false);
 });
}
class Failure extends Error { constructor(code,status=503){super(code);this.code=code;this.status=status;} }
const aiToken='header.'+Buffer.from(JSON.stringify({aal:'aal1'})).toString('base64url')+'.signature';
function aiFixture(options={}){
 const calls=[];
 const user=options.user??{id:userId,email:'approved@example.invalid',email_confirmed_at:'fixture-confirmed'};
 const mapped=options.mapped??[{organization_id:orgId,legacy_id:'88'}];
 const grant=options.grant??{master:true,userId,organizationId:orgId,staffId:88};
 const staff=options.staff??[{id:88,role:'Admin',name:'Approved Master'}];
 const read=async(url,init={})=>{
  calls.push({kind:'request',url,init});
  if(url.endsWith('/auth/v1/user')){if(options.authFails)throw Error('fixture denied');return user;}
  if(url.endsWith('/rpc/app_master_access')){if(options.grantFails)throw Error('fixture denied');return grant;}
  throw Error('Unexpected request');
 };
 const db=async(path)=>{
  calls.push({kind:'db',path});
  if(path.startsWith('app_memberships?select=organization_id&'))return options.ownerMapping??[];
  if(path.startsWith('app_memberships?select=organization_id,legacy_id&'))return mapped;
  if(path.startsWith('app_organizations?'))return options.ownerOrganizations??[{id:orgId}];
  if(path==='staff_list?select=id,role,name&id=eq.7')return options.ownerStaff??[{id:7,role:'Admin',name:'Original Owner'}];
  if(path.startsWith('staff_list?select=id,role,name&id=eq.'))return staff;
  throw Error('Unexpected database read');
 };
 const owner=extract('ai-channel/index.ts','owner',{Failure,base,service:config.serviceKey,publicKey:config.centralPublicKey,request:read,db});
 const req=new Request('https://edge.invalid/ai-channel',{headers:{Authorization:`Bearer ${options.token??aiToken}`}});
 return {calls,owner,req};
}
test('AI owner guard preserves original verified owner path and UUID',async()=>{
 const f=aiFixture({user:{id:userId,email:'alwafint@gmail.com',email_confirmed_at:'fixture'},ownerMapping:[{organization_id:orgId}]});
 const actor=await f.owner(f.req);assert.equal(actor.id,userId);assert.equal(actor.name,'Original Owner');assert.equal(f.calls.some(call=>call.url?.endsWith('/rpc/app_master_access')),false);
});
test('AI additional Master uses caller JWT, exact organization and real staff identity',async()=>{
 const f=aiFixture();const actor=await f.owner(f.req);assert.equal(actor.id,userId);assert.equal(actor.name,'Approved Master');
 const grant=f.calls.find(call=>call.url?.endsWith('/rpc/app_master_access'));assert.equal(grant.init.headers.Authorization,`Bearer ${aiToken}`);assert.equal(grant.init.headers.apikey,config.centralPublicKey);assert.deepEqual(JSON.parse(grant.init.body),{p_organization_id:orgId});
 assert.equal(f.calls.some(call=>call.path==='staff_list?select=id,role,name&id=eq.7'),false);
});
test('AI rejects ungranted Admin, wrong actor/org/staff, missing migration, duplicate mapping and disabled staff',async()=>{
 const bad=[{grant:{master:false}},{grant:{master:true,userId:otherId,organizationId:orgId,staffId:88}},{grant:{master:true,userId,organizationId:otherId,staffId:88}},{grant:{master:true,userId,organizationId:orgId,staffId:7}},{grantFails:true},{mapped:[]},{mapped:[{organization_id:orgId,legacy_id:'88'},{organization_id:orgId,legacy_id:'89'}]},{mapped:[{organization_id:orgId,legacy_id:'7'}]},{mapped:[{organization_id:'invalid',legacy_id:'88'}]},{staff:[{id:88,role:'Staff'}]},{staff:[{id:99,role:'Admin'}]}];
 for(const options of bad){const f=aiFixture(options);await assert.rejects(f.owner(f.req),error=>error.code==='AI_OWNER_REQUIRED'&&error.status===403);}
});
test('AI service credentials, invalid/unconfirmed identity, and invalid assurance never grant human authority',async()=>{
 for(const options of [{token:config.serviceKey},{authFails:true},{token:'not-a-jwt'},{user:{id:userId,email:'alwafint@gmail.com',email_confirmed_at:null}},{token:'header.'+Buffer.from(JSON.stringify({aal:'unknown'})).toString('base64url')+'.signature'}]){
  const f=aiFixture(options);await assert.rejects(f.owner(f.req),error=>[401,403].includes(error.status));assert.equal(f.calls.some(call=>call.url?.endsWith('/rpc/app_master_access')),false);
 }
});
