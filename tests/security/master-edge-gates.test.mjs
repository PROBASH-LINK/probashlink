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
const agencyOrigin = 'https://xwrkcgiqbeksczvwqgux.supabase.co';
const aymanFile = 'ayman-workspace/workspace.ts';
const aymanBindings = {operationObjectPath:extract(aymanFile,'operationObjectPath'),isAymanDatabase:extract(aymanFile,'isAymanDatabase',{centralOrigin:base,agencyOrigin})};
const destinations={srp:'https://ubeopzisaiymwguqchvm.supabase.co',mahmuda:'https://pkvklrqjievifymscozs.supabase.co',thawabet:'https://yuiwevtkskpnadgxshoz.supabase.co'};
const destinationRuntimeKey=extract('_shared/agency-gateway.ts','destinationRuntimeKey',{});
const sharedDestination=extract('_shared/agency-gateway.ts','validDestination',{central:base,destinations});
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
 const handler=extract(company==='thawabet'?'company-workspace/handler.ts':`${company}-workspace/workspace.ts`,'handleCompanyOverview', company==='ayman'?aymanBindings:{validDestination: sharedDestination});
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

test('AYMAN destination requires an independent central key and preserves the original deployment', () => {
 const values = {SUPABASE_URL:base,SUPABASE_ANON_KEY:'public-a',SUPABASE_SERVICE_ROLE_KEY:'service-b'};
 const load = extract(aymanFile,'loadAymanConfig',{destinationRuntimeKey,
  ...aymanBindings,centralOrigin:base,agencyOrigin,Deno:{env:{get:name=>values[name]}}
 });
 assert.equal(load().centralPublicKey,'public-a');
 values.SUPABASE_URL=agencyOrigin;
 assert.equal(load(),null);
 values.AYMAN_CENTRAL_PUBLIC_KEY='public-central';
 assert.equal(load().centralUrl,base);
 assert.equal(load().allowWrites,false);
 values.AYMAN_CENTRAL_AUTH_URL='https://wrong.invalid';
 assert.equal(load(),null);
 delete values.AYMAN_CENTRAL_AUTH_URL;
 values.SUPABASE_URL='https://wrong.invalid';
 assert.equal(load(),null);
});

test('AYMAN document signs only the same caller-authorized path on both backends',async()=>{
 const handler=extract(aymanFile,'handleOperationsDocument',aymanBindings);
 const settings={...config,databaseUrl:agencyOrigin,destinationPublicKey:'destination-public'};
 const req=new Request('https://edge.invalid/?view=operations-document&id=123&field=passport_scan',{headers:{Authorization:'Bearer '+token}});
 const path=userId+'/'+orgId, bucket='ayman-operations';
 for(const mode of ['authorized','invalid-jwt','other-agency','path-conflict','bad-signature-path','offline']){
  const calls=[];
  const transport=async(url,init)=>{
   calls.push(url);
   if(url.startsWith(base+'/rest/')){
    assert.equal(init.headers.apikey,settings.centralPublicKey);
    assert.equal(init.headers.Authorization,'Bearer '+token);
    return Response.json({path,bucket},{status:mode==='invalid-jwt'?401:200});
   }
   if(url.startsWith(agencyOrigin+'/rest/')){
    assert.equal(init.headers.apikey,settings.destinationPublicKey);
    assert.equal(init.headers.Authorization,'Bearer '+token);
    if(mode==='offline')throw Error('offline');
    return Response.json({path:mode==='path-conflict'?orgId+'/'+userId:path,bucket},{status:mode==='other-agency'?403:200});
   }
   assert.equal(url,agencyOrigin+'/storage/v1/object/sign/'+bucket+'/'+path);
   assert.equal(init.headers.apikey,settings.serviceKey);
   return Response.json({signedURL:'/object/sign/'+bucket+'/'+(mode==='bad-signature-path'?'wrong':path)+'?token=fixture'});
  };
  const result=await handler(req,settings,transport);
  assert.equal(result.status,{'authorized':200,'invalid-jwt':401,'other-agency':403,'path-conflict':403,'bad-signature-path':503,'offline':503}[mode]);
  assert.equal(calls.length,mode==='invalid-jwt'?1:['authorized','bad-signature-path'].includes(mode)?3:2);
 }
});

test('AYMAN Storage requires a safe object path and an exact signed upload reservation',()=>{
 const path=aymanBindings.operationObjectPath;
 const sign=extract(aymanFile,'signedOperationUrl');
 const target='/object/upload/sign/ayman-operations/'+userId+'/'+orgId;
 assert.equal(path(userId+'/'+orgId),userId+'/'+orgId);
 for(const unsafe of ['../receipt','a/%2F/b','a//b','a?name=b'])assert.throws(()=>path(unsafe));
 assert.equal(sign(agencyOrigin,target+'?token=test',target),agencyOrigin+'/storage/v1'+target+'?token=test');
 for(const wrong of [target+'2?token=test',target+'?token=a&token=b',target+'?token=',target+'?token=t#fragment'])assert.throws(()=>sign(agencyOrigin,wrong,target));
});

test('each workspace accepts only its assigned destination and central issuer',()=>{
 const load=extract('_shared/agency-gateway.ts','gatewayConfig',{destinationRuntimeKey,central:base,validDestination:sharedDestination});
 for(const [agency,url] of Object.entries(destinations)){
  const env={SUPABASE_URL:url,SUPABASE_ANON_KEY:'target-public',SUPABASE_SERVICE_ROLE_KEY:'target-service'};
  const get=()=>load(agency,k=>env[k],'legacy-public');
  assert.equal(get(),null);
  env[agency.toUpperCase()+'_CENTRAL_PUBLIC_KEY']='issuer-public';
  assert.equal(get().databaseUrl,url);
  assert.equal(get().allowWrites,false);
  env.SUPABASE_URL=agencyOrigin;
  assert.equal(get(),null);
  env.SUPABASE_URL=base;
  delete env[agency.toUpperCase()+'_CENTRAL_PUBLIC_KEY'];
  assert.equal(get().centralPublicKey,'legacy-public');
 }
});
