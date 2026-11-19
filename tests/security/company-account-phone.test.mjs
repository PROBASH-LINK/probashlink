import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import {PGlite} from '@electric-sql/pglite';

const refs={thawabet:'yuiwevtkskpnadgxshoz',srp:'ubeopzisaiymwguqchvm',mahmuda:'pkvklrqjievifymscozs',ayman:'xwrkcgiqbeksczvwqgux'};
const subject='00000000-0000-4000-8000-000000000001';
const owner='00000000-0000-4000-8000-000000000002';
const source=path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8');
class AccessError extends Error{constructor(status,code){super(code);this.status=status;}}

function handler(company,options={}){
 const calls=[];
 const actor={company,profile:{id:'11',identityScope:'company',name:'Synthetic',username:'fixture'},
  user:{id:subject,email:'fixture@example.invalid',phone_confirmed_at:'date',last_sign_in_at:'date'},companyRole:'staff',...options.actor};
 const mocks={
  '@/lib/companies/server-config':{requireCompanyWorkspaces(){}},
  '@/lib/companies/access':{requireCompanyAccess:async()=>actor},
  '@/lib/companies/catalog':{isIsolatedCompanyId:id=>Object.hasOwn(refs,id)},
  '@/lib/companies/business-project':{companyProjectRefs:refs},
  '@/lib/companies/business-data':{companyBusinessData:async()=>{
   if(options.bindingDenied)throw new AccessError(403,'DENIED');
   return {origin:'https://'+refs[company]+'.supabase.co',client:options.centralClient};
  }},
  '@/lib/security/access':{AccessError,accessFailure:error=>Response.json({error:error.message},{status:error.status||503})},
  '@/lib/security/auth-config':{authConfiguration:async()=>({preview:!!options.preview})},
  '@/lib/security/preview-write-policy':{previewRuntime:()=>false},
  '@/lib/security/http':{readJson:r=>r.json(),privateHeaders:{}},
 };
 const script=ts.transpileModule(source('src/app/api/companies/[company]/account/route.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const current={exports:{}};
 const env={[company.toUpperCase()+'_DATA_SERVICE_ROLE_KEY']:'sb_secret_fixture',...options.env};
 vm.runInNewContext(script,{exports:current.exports,require:key=>mocks[key],Response,AbortSignal,process:{env},fetch:async(url,init)=>{
  const payload=JSON.parse(init.body);calls.push({url,payload});
  return Response.json(options.result||{company,can_edit_phone:true,phone:payload.p_phone??'old'},{status:options.status||200});
 }});
 const ctx={params:Promise.resolve({company})};
 return {calls,get:()=>current.exports.GET(new Request('https://fixture.invalid'),ctx),
  patch:body=>current.exports.PATCH(new Request('https://fixture.invalid',{method:'PATCH',body:JSON.stringify(body)}),ctx)};
}

test('company account separates verified Central identity and destination phone for all four agencies',async()=>{
 for(const company of Object.keys(refs)){
  const current=handler(company);
  const data=await (await current.get()).json();
  assert.deepEqual([data.email,data.identity_verified,data.last_sign_in_at,data.phone],['fixture@example.invalid',true,'date','old']);
  const res=await current.patch({phone:' new ',previousPhone:'old'});assert.equal(res.status,200);
  const {url,payload}=current.calls[1];
  assert.equal(url,'https://'+refs[company]+'.supabase.co/rest/v1/rpc/company_bound_account_phone');
  assert.deepEqual(payload,{p_company:company,p_project:refs[company],p_subject:subject,p_central_staff:'11',p_role:'staff',p_update:true,p_phone:'new',p_previous:'old'});
 }
});
test('only a verified company member can update their own number with a current revision',async()=>{
 const c='thawabet',change={phone:'new',previousPhone:'old'};
 for(const [options,body,status] of [[{actor:{companyRole:'owner'}},change,403],[{actor:{profile:{identityScope:'management'}}},change,403],
  [{bindingDenied:true},change,403],[{preview:true},change,403],[{env:{SRP_DATA_SERVICE_ROLE_KEY:'sb_secret_fixture'}},change,503],
  [{env:{THAWABET_DATA_SERVICE_ROLE_KEY:''}},change,503],[{}, {phone:'new'},428],[{},{...change,id:'12'},400]]){
  const current=handler(c,options);
  assert.equal((await current.patch(body)).status,status);
  assert.equal(current.calls.length,0);
 }
 assert.equal((await handler(c,{status:409}).patch(change)).status,409);
 assert.equal((await handler(c,{result:{company:'ayman',phone:'new',can_edit_phone:true}}).patch(change)).status,503);
});

test('destination SQL locks the bound verified membership, updates its own local staff ID, and denies other roles',async()=>{
 const db=new PGlite();
 try{
  await db.exec(`create role anon; create role authenticated; create role service_role;
   create schema auth; create function auth.uid() returns uuid language sql as $$select null::uuid$$;
   create function auth.jwt() returns jsonb language sql as $$select '{}'::jsonb$$;
   create function public.app_customer_website_staff(text,uuid,uuid,uuid,text) returns jsonb language sql as $$select '{}'::jsonb$$;`);
  await db.exec(source('supabase/destination-migrations/20261118174325_company_business_binding.sql'));
  await db.exec(source('supabase/destination-migrations/20261118184400_company_account_phone.sql'));
  const call=async (params)=>(await db.query('select public.company_bound_account_phone($1,$2,$3,$4,$5,$6,$7,$8) value',params)).rows[0].value;
  for(const [company,ref] of Object.entries(refs)){
   await db.exec('reset role');
   await db.exec(`create schema ${company}; create schema ${company}_private;
    create table ${company}.staff_list(id int primary key,phone text);
    insert into ${company}.staff_list values(19,'own'),(11,'other');
    create table ${company}_private.memberships(auth_user_id uuid primary key,staff_id int,access_role text,active boolean,verified_at timestamptz,verified_by uuid);`);
   await db.query(`insert into ${company}_private.memberships values ($1,19,'staff',true,now(),$1),($2,null,'owner',true,now(),$2)`,[subject,owner]);
   await db.query("insert into company_binding_private.member(company,project_ref,subject,identity_scope,company_role,central_staff,target_staff,enabled) values($1,$2,$3,'company','staff','11','19',true),($1,$2,$4,'company','owner',$5,$5,true)",[company,ref,subject,owner,company+'-owner']);
   const read=[company,ref,subject,'11','staff',false,null,null];
   const own=[company,ref,owner,company+'-owner','owner',false,null,null];
   for(const role of ['anon','authenticated']){
    await db.exec('set role '+role);
    await assert.rejects(call(read),e=>e.code==='42501');
    await db.exec('reset role');
   }
   await db.exec('set role service_role');
   assert.deepEqual(await call(read),{company,phone:'own',can_edit_phone:true});
   assert.deepEqual(await call(own),{company,phone:'',can_edit_phone:false});
   await assert.rejects(call([...own.slice(0,5),true,'x','']),e=>e.code==='42501');
   const mutate=(phone,old)=>call([...read.slice(0,5),true,phone,old]);
   await assert.rejects(mutate('x','stale'),e=>e.code==='PT409');
   await mutate('updated','own');await mutate('updated','own');
   await db.exec('reset role');
   assert.deepEqual((await db.query(`select phone from ${company}.staff_list order by id`)).rows.map(r=>r.phone),['other','updated']);
   await db.query(`update ${company}_private.memberships set active=false where auth_user_id=$1`,[subject]);
   await db.exec('set role service_role');
   await assert.rejects(call(read),e=>e.code==='42501');
   await db.exec('reset role');
   await db.query(`update ${company}_private.memberships set active=true,staff_id=11 where auth_user_id=$1`,[subject]);
   await db.exec('set role service_role');
   await assert.rejects(mutate('wrong','other'),e=>e.code==='42501');
  }
 }finally{await db.close();}
});

test('Central account reads expose phone editing only when both the deployment and account permit it',async()=>{
 const centralClient={rpc:async(name,args)=>{
  assert.equal(name,'probashlink_staff_account');
  assert.equal(args.p_update,false);
  return {data:{company:'srp',phone:'old',can_edit_phone:true},error:null};
 }};
 for(const [flags,canEdit] of [
  [{},false],
  [{PROBASHLINK_CENTRAL_WRITES_ENABLED:'true'},true],
  [{PROBASHLINK_CENTRAL_WRITES_ENABLED:'true',VERCEL_ENV:'preview'},false]
 ]){
  const actor=handler('srp',{centralClient,env:{PROBASHLINK_DATABASE_MODE:'central',...flags}});
  const response=await actor.get();
  assert.equal(response.status,200);
  assert.equal((await response.json()).can_edit_phone,canEdit);
 }
});
