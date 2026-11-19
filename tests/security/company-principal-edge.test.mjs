import test from 'node:test';
import {randomBytes} from 'node:crypto';
const fixtureServiceKey = 'sb_secret_' + randomBytes(18).toString('hex');
import assert from 'node:assert/strict';
import {primaryBusiness,targets} from '../../supabase/functions/company-principal-business/handler.ts';
import {signPrincipalRequest} from '../../supabase/functions/_shared/principal-signature.ts';
const actor='00000000-0000-4000-8000-000000000001',org='00000000-0000-4000-8000-000000000002';
const secret='1'.repeat(64),token='verified.caller.session';
for(const [company,ref] of Object.entries(targets)){
 test(company+' signed Edge handoff requires current Central auth, onboarding, agency ownership and original Master before its single RPC',async()=>{
  const url='https://'+ref+'.supabase.co',central='https://qxuxaymcsrjpzjserwzd.supabase.co',targetCalls=[];
  let allowed=true,active=true;
  const config={company,url,secret,serviceKey:fixtureServiceKey,centralPublic:'sb_publishable_fixture012345678901234567890'};
  const transport=async(uri,init)=>{
   if(uri.startsWith(central+'/')){
    assert.equal(init.headers.Authorization,'Bearer '+token);assert.equal(init.headers.apikey,config.centralPublic);assert.equal(init.redirect,'error');
    if(uri.endsWith('/user'))return Response.json({id:actor},{status:active?200:401});
    if(uri.endsWith('app_employee_onboarding_status'))return Response.json('ready');
    if(uri.endsWith('app_master_access'))return Response.json({master:true,userId:actor,organizationId:org,staffId:7});
    if(uri.endsWith('app_my_'+company+'_access'))return Response.json({company,role:allowed?'owner':'staff'});
    throw Error('unexpected Central call');
   }
   assert.equal(uri,url+'/rest/v1/rpc/company_primary_category_rows');assert.equal(init.headers.apikey,config.serviceKey);
   assert.equal(init.headers.Authorization,undefined);assert.deepEqual(JSON.parse(init.body),{p_actor:actor,p_org:org,p_page:1,p_search:''});
   targetCalls.push(uri);return Response.json({company,module:'categories',total:0,page:1,pageSize:30,rows:[]});
  };
  const input=JSON.stringify({action:'work_categories.list',page:1,search:'',organization:org}),time=String(Date.now());
  const signed=await signPrincipalRequest(secret,company,ref,time,token,input);
  function req(data=input,sig=signed,ts=time){return new Request(url+'/functions/v1/company-principal-business',{method:'POST',body:data,headers:{'x-central-session':token,'x-company-signature':sig,'x-company-timestamp':ts}});}
  assert.equal((await primaryBusiness(req(),config,transport)).status,200);
  allowed=false;assert.equal((await primaryBusiness(req(),config,transport)).status,403);allowed=true;
  active=false;assert.equal((await primaryBusiness(req(),config,transport)).status,401);active=true;
  for(const [message,sig,ts] of [[input,'a'.repeat(64),time],[input,signed,'1000000000000'],[input.replace('list','update'),signed,time],[input,signed.slice(1),time]]){
   assert.equal((await primaryBusiness(req(message,sig,ts),config,transport)).status,403);
  }
  assert.equal((await primaryBusiness(req(),{...config,url:central},transport)).status,503);
  assert.equal(targetCalls.length,1);
 });
}

test('catalogue write forwards a verified original actor and exact typed payload; company scope, caller assertions and failure classification are enforced', async()=>{
 const company='mahmuda',ref=targets[company],url='https://'+ref+'.supabase.co',central='https://qxuxaymcsrjpzjserwzd.supabase.co';
 const config={company,url,secret,serviceKey:fixtureServiceKey,centralPublic:'sb_publishable_fixture012345678901234567890'};
 const id=crypto.randomUUID(),category={trade:'Fixture',type:'Normal',rate:'125',destination:'Saudi Arabia'},stamp=String(Date.now());
 const make=async(payload,co=company)=>new Request(url+'/functions/v1/company-principal-business',{method:'POST',body:JSON.stringify(payload),headers:{'x-central-session':token,'x-company-signature':await signPrincipalRequest(secret,co,targets[co],stamp,token,JSON.stringify(payload)),'x-company-timestamp':stamp}});
 let masterStaff=7,masterOrg=org,masterUser=actor,localFailure='',setup='ready',writes=0;
 const transport=async(uri,init)=>{
  if(uri.startsWith(central+'/')){
   if(uri.endsWith('/user'))return Response.json({id:actor});
   if(uri.endsWith('app_employee_onboarding_status'))return Response.json(setup);
   if(uri.endsWith('app_master_access'))return Response.json({master:true,userId:masterUser,organizationId:masterOrg,staffId:masterStaff});
   if(uri.endsWith('app_my_mahmuda_access'))return Response.json({company,role:'owner'});
   throw Error('unexpected Central route');
  }
  assert.equal(uri,url+'/rest/v1/rpc/company_primary_category_save');
  assert.deepEqual(JSON.parse(init.body),{p_actor:actor,p_org:org,p_action:'create',p_request_id:id,p_category:category});
  writes++;
  return localFailure?Response.json({code:localFailure==='STALE_CATEGORY'?'40001':'42501',message:localFailure},{status:400}):Response.json({company,saved:true});
 };
 const payload={action:'work_categories.create',organization:org,requestId:id,category};
 const send=async(input=payload,co=company)=>primaryBusiness(await make(input,co),config,transport);
 assert.equal((await send()).status,200);
 localFailure='STALE_CATEGORY';assert.equal((await send()).status,409);
 localFailure='COMPANY_ACCESS_DENIED';assert.equal((await send()).status,403);
 masterStaff=8;assert.equal((await send()).status,403);masterStaff=7;
 masterOrg=actor;assert.equal((await send()).status,403);masterOrg=org;
 masterUser=org;assert.equal((await send()).status,403);masterUser=actor;
 setup='pending';assert.equal((await send()).status,403);setup='ready';
 assert.equal((await send({...payload,actor})).status,400);
 assert.equal((await send(payload,'srp')).status,403);
 assert.equal(writes,3);
});

for(const company of ['mahmuda','ayman']) {
 test(company+' finance dispatch revalidates session and membership on every request',async()=>{
  const ref=targets[company],url='https://'+ref+'.supabase.co';
  const config={company,url,secret,serviceKey:fixtureServiceKey,centralPublic:'sb_publishable_fixture012345678901234567890'};
  let active=true,allowed=true,targetCount=0;
  const transport=async(uri,init)=>{
   if(uri.endsWith('/auth/v1/user'))return Response.json({id:actor},{status:active?200:401});
   if(uri.endsWith('/rpc/company_finance_caller')){
    assert.equal(init.headers.Authorization,'Bearer '+token);assert.deepEqual(JSON.parse(init.body),{p_company:company});
    return Response.json({company,subject:actor,role:'staff',central_staff:3,master_org:null,issued_at:new Date().toISOString()},{status:allowed?200:403});
   }
   assert.equal(uri,url+'/rest/v1/rpc/company_finance_dispatch');assert.equal(init.headers.apikey,config.serviceKey);
   const args=JSON.parse(init.body);assert.equal(args.p_authority.subject,actor);assert.equal(args.p_authority.role,'staff');assert.equal(args.p_operation,'read');
   targetCount++;return Response.json({context:{company,userId:actor}});
  };
  async function call(input={}){
   const body=JSON.stringify({action:'finance',operation:'read',input}),ts=String(Date.now());
   const signature=await signPrincipalRequest(secret,company,ref,ts,token,body);
   return primaryBusiness(new Request(url,{method:'POST',body,headers:{'x-central-session':token,'x-company-timestamp':ts,'x-company-signature':signature}}),config,transport);
  }
  assert.equal((await call()).status,200); allowed=false; assert.equal((await call()).status,403);
  allowed=true;active=false;assert.equal((await call()).status,401);active=true;
  assert.equal((await call({p_actor:org})).status,400);assert.equal(targetCount,1);
 });
}
