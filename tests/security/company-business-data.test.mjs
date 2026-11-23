import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {PGlite} from '@electric-sql/pglite';
import {publicAuthConfiguration} from '../../src/lib/security/public-auth-config.ts';
import {companyServices} from '../../src/lib/companies/catalog.ts';

function load(name, dependencies, globals = {}) {
  const path = new URL('../../src/lib/companies/' + name + '.ts',import.meta.url);
  const code = ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const mod = {exports:{}};
  vm.runInNewContext(code,{module:mod,exports:mod.exports,require:key => {
    assert.ok(Object.hasOwn(dependencies,key),key);return dependencies[key];
  },URL,Request,AbortSignal,crypto,Error,...globals});
  return mod.exports;
}
const route=load('business-project',{'../security/public-auth-config':{publicAuthConfiguration}});
const subject='00000000-0000-4000-8000-000000000001';
const fileId='00000000-0000-4000-8000-000000000010';
const path=subject+'/'+fileId;
const key='sb_publishable_123456789012345678901';

test('Master Finance Summary uses only the configured Central read, owner grant and agency', async()=>{
  const user={id:subject}, organizationId='fixture-organization';
  const baseEnv={PROBASHLINK_DASHBOARD_READ_MODE:'central-read-only',NEXT_PUBLIC_SUPABASE_URL:route.centralBusinessOrigin,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:key};
  const request=(company,view='finance',method='GET')=>
    new Request(`https://fixture.invalid/api/master/company-finance?company=${company}&view=${view}`,{method});
  class AccessError extends Error { constructor(status,code){super(code);this.status=status;} }
  for (const company of Object.keys(companyServices)) {
    const env={...baseEnv};
    const calls=[];
    const grant={company,master:true,role:'owner',identityScope:'management',authUserId:subject,organizationId,staffId:12};
    let result=grant;
    const actor={company,companyRole:'owner',user,profile:{identityScope:'management',organizationId,masterStaffId:'12'},
      supabase:{auth:{getSession:async()=>({data:{session:{user,access_token:'synthetic-session'}}}),getUser:async()=>({data:{user}})}}};
    const {companyBusinessData}=load('business-data',{
      'server-only':{}, './catalog':{companyServices}, './business-project':route, '@/lib/security/access':{AccessError},
      '@/lib/security/auth-config':{authConfiguration:async()=>({url:route.centralBusinessOrigin,key,preview:false})},
      '@/lib/security/owner-pilot':{ownerPilotOrigin:route.centralBusinessOrigin},
      '@/lib/security/preview-write-policy':{previewRuntime:()=>env.UPGRADE_PREVIEW==='true'},
      '@supabase/supabase-js':{createClient(origin,publicKey,options){
        assert.equal(origin,route.centralBusinessOrigin);assert.equal(publicKey,key);
        return {rpc:(name,args)=>options.global.fetch(origin+'/rest/v1/rpc/'+name,{method:'POST',body:JSON.stringify(args)})};
      }},
    },{process:{env},fetch:async(url,init)=>{
      assert.equal(init.redirect,'error');assert.equal(init.cache,'no-store');
      const name=new URL(url).pathname.split('/').at(-1);
      const args=JSON.parse(init.body);
      calls.push(name);
      assert.equal(args.p_company,company);
      return {data:name==='app_master_company_access'?result:{company},error:null};
    }});
    const {client}=await companyBusinessData(actor,request(company));
    assert.equal((await client.rpc('master_company_finance_read',{p_company:company,p_view:'finance'})).data.company,company);
    await assert.rejects(client.rpc('master_company_finance_read',{p_company:'alislah',p_view:'finance'}),/COMPANY_ACCESS_DENIED/);
    await assert.rejects(client.rpc('master_company_finance_save',{p_company:company}),/COMPANY_ACCESS_DENIED/);
    assert.deepEqual(calls.splice(0),['app_master_company_access','master_company_finance_read']);
    result={...grant,organizationId:'wrong'};
    await assert.rejects(companyBusinessData(actor,request(company)),/COMPANY_ACCESS_DENIED/);
    assert.deepEqual(calls.splice(0),['app_master_company_access']);
    result=grant;
    await assert.rejects(companyBusinessData({...actor,companyRole:'staff'},request(company)),/COMPANY_ACCESS_DENIED/);
    for(const [view,method] of [['ksa','GET'],['savings','GET'],['finance','POST']]) {
      await assert.rejects(companyBusinessData(actor,request(company,view,method)),/COMPANY_DATA_NOT_CONFIGURED/);
    }
    await assert.rejects(companyBusinessData(actor,request('alislah')),/COMPANY_DATA_NOT_CONFIGURED/);
    env.VERCEL_ENV='preview';
    await assert.rejects(companyBusinessData(actor,request(company)),/COMPANY_DATA_NOT_CONFIGURED/);
    delete env.VERCEL_ENV;
    env.NEXT_PUBLIC_SUPABASE_URL='https://fixture.invalid';
    await assert.rejects(companyBusinessData(actor,request(company)),/COMPANY_DATA_NOT_CONFIGURED/);
    env.NEXT_PUBLIC_SUPABASE_URL=route.centralBusinessOrigin;
    env.PROBASHLINK_DATABASE_MODE='central';
    await assert.rejects(companyBusinessData(actor,request(company)),/COMPANY_DATA_NOT_CONFIGURED/);
    delete env.PROBASHLINK_DATABASE_MODE;
    env[company.toUpperCase()+'_WORKSPACE_DATA_MODE']='destination';
    await assert.rejects(companyBusinessData(actor,request(company)),/COMPANY_DATA_NOT_CONFIGURED/);
    delete env[company.toUpperCase()+'_WORKSPACE_DATA_MODE'];
    assert.deepEqual(calls,[]);
    delete env.PROBASHLINK_DASHBOARD_READ_MODE;
    await assert.rejects(companyBusinessData(actor,request(company)),/COMPANY_DATA_NOT_CONFIGURED/);
    env[company.toUpperCase()+'_MASTER_OVERVIEW_SOURCE']='central-company-gateway';
    assert.equal((await companyBusinessData(actor,request(company))).origin,route.centralBusinessOrigin);
    assert.deepEqual(calls,['app_master_company_access']);
  }
});

test('inbox-only settings authorize destination reads independently of the workspace, report and website', async()=>{
  const env = Object.freeze({
    THAWABET_INBOX_DATA_MODE:'destination-read-only', THAWABET_INBOX_DATA_PUBLIC_KEY:key,
    THAWABET_INBOX_VERIFIED_CENTRAL_ISSUER:'https://qxuxaymcsrjpzjserwzd.supabase.co/auth/v1',
    THAWABET_MASTER_OVERVIEW_SOURCE:'central-company-gateway',
  });
  const req = (path,method='GET')=>new Request('http://localhost/api/companies/'+path,{method});
  const {requireLegacyWebsiteChannel}=load('server-config',{'server-only':{},'@/lib/security/access':{}});
  const {masterOverviewSource}=load('../master-dashboard/company-report',{
    'server-only':{}, '@/lib/companies/catalog':{}, '@/lib/companies/report-gateway':{},
    '@/lib/security/access':{}, '@/lib/security/auth-config':{}, '@/lib/security/owner-pilot':{},
    '@/lib/security/preview-write-policy':{},
  });
  const reads = ['chat-inbox','chat','lead-inbox','chat-receipts','chat-context'].map(v=>req('thawabet/read-model?view='+v));
  reads.push(req('thawabet/lead-chat?id=1'));
  const calls=[];
  const user={id:subject}, origin=route.companyDataOrigin('thawabet');
  const bound={subject,company:'thawabet',project_ref:route.companyProjectRefs.thawabet,identity_scope:'company',
    company_role:'staff',central_staff:'7',target_staff:'11'};
  let binding=bound;
  const actor={company:'thawabet',companyRole:'staff',user,profile:{identityScope:'company',id:'7'},
    supabase:{auth:{getSession:async()=>({data:{session:{user,access_token:'test-bearer'}}}),getUser:async()=>({data:{user}})}}};
  class AccessError extends Error { constructor(status,code){super(code);this.status=status;} }
  const {companyBusinessData}=load('business-data',{
    'server-only':{}, './catalog':{companyServices}, './business-project':route, '@/lib/security/access':{AccessError},
    '@/lib/security/auth-config':{authConfiguration:async()=>({url:route.centralBusinessOrigin,key:'fixture-central-publishable',preview:false})},
    '@/lib/security/owner-pilot':{ownerPilotOrigin:route.centralBusinessOrigin},
    '@/lib/security/preview-write-policy':{previewRuntime:()=>false},
    '@supabase/supabase-js':{createClient(url,publicKey){assert.equal(url,origin);assert.equal(publicKey,key);return {
      rpc:async name=>{calls.push(name);return {data:name==='company_business_binding'?binding:{id:11,company:'thawabet',role:'staff'}};},
    };}},
  },{process:{env}});
  for(const request of reads){
    const adapter=await companyBusinessData(actor,request);
    assert.equal(adapter.edgeUrl('workspace'),origin+'/functions/v1/company-inbox-readonly');
    assert.throws(()=>adapter.edgeUrl('whatsapp'),/COMPANY_ACCESS_DENIED/);
    assert.deepEqual(calls.splice(0),['company_business_binding','app_my_thawabet_access']);
  }
  binding=null;
  await assert.rejects(companyBusinessData(actor,reads[0]),/COMPANY_ACCESS_DENIED/);
  assert.deepEqual(calls.splice(0),['company_business_binding']);
  await assert.rejects(companyBusinessData(actor,req('thawabet/lead-chat','POST')),/COMPANY_DATA_WRITES_DISABLED/);
  // Today uses its own verified Central report, independently of the destination inbox.
  const report=await companyBusinessData(actor,req('thawabet/report'));
  assert.equal(report.origin,route.centralBusinessOrigin);
  assert.equal(report.edgeUrl('workspace'),route.centralBusinessOrigin+'/functions/v1/company-workspace');
  assert.throws(()=>report.client,/COMPANY_ACCESS_DENIED/);
  for(const request of [req('thawabet/read-model?view=passports'),
      req('thawabet/send','POST'),req('srp/lead-chat?id=1')]){
    await assert.rejects(companyBusinessData(actor,request),/COMPANY_DATA_NOT_CONFIGURED/);
  }
  assert.equal(route.businessRequestEnvironment('srp',reads[0],env).inboxOnly,false);
  assert.deepEqual(calls,[]);
  assert.equal(masterOverviewSource('thawabet',env),'central-company-gateway');
  assert.doesNotThrow(()=>requireLegacyWebsiteChannel('thawabet',env));
});
const fixtureUrl=(co,mode)=>route.companyDataOrigin(co)+'/storage/v1/object/'+mode+'/'+(co==='thawabet'?'thawabet-receipts':co+'-operations')+'/'+path+'?token=fixture';
for (const [company,ref] of Object.entries(route.companyProjectRefs)) {
  test(company+' requires pinned company configuration and an independently bound Central subject', async()=>{
    const prefix=company.toUpperCase();
    const origin=route.companyDataOrigin(company);
    const env={[prefix+'_VERIFIED_CENTRAL_ISSUER']:'https://qxuxaymcsrjpzjserwzd.supabase.co/auth/v1',[prefix+'_WORKSPACE_DATA_MODE']:'destination',[prefix+'_DATA_URL']:origin,[prefix+'_DATA_PUBLIC_KEY']:key,[prefix+'_DATA_WRITES_ENABLED']:'true'};
    assert.throws(()=>route.businessProject(company,true,{}));
    assert.throws(()=>route.businessProject(company,true,{...env,[prefix+'_DATA_URL']:'https://qxuxaymcsrjpzjserwzd.supabase.co'}));
    assert.throws(()=>route.businessProject(company,true,{...env,[prefix+'_DATA_WRITES_ENABLED']:undefined}));
    assert.throws(()=>route.businessProject(company,true,{...env,[prefix+'_DATA_PUBLIC_KEY']:'sb_secret_fixture'}));
    for (const centralKey of ['NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY','NEXT_PUBLIC_SUPABASE_ANON_KEY']) {
      assert.throws(()=>route.businessProject(company,false,{...env,[centralKey]:' '+key+' '}),/COMPANY_DATA_NOT_CONFIGURED/);
    }
    const user={id:subject},log=[];
    const binding={subject,project_ref:ref,company,identity_scope:'company',company_role:'staff',central_staff:'7',target_staff:'11'};
    let currentBinding=binding,role='staff';
    const target={rpc:async(name)=>{log.push(name);return {data:name==='company_business_binding'?currentBinding:{id:11,role,company},error:null}}};
    const actor={company,user,companyRole:'staff',profile:{id:'7',identityScope:'company'},supabase:{auth:{getSession:async()=>({data:{session:{user,access_token:'customer-fixture'}}}),getUser:async token=>({data:{user:token==='customer-fixture'?user:null}})}}};
    class AccessError extends Error { constructor(status,code){super(code);this.status=status} }
    const {companyBusinessData}=load('business-data',{
      'server-only':{},'./catalog':{companyServices},'./business-project':route,'@/lib/security/access':{AccessError},
      '@supabase/supabase-js':{createClient:(url,k)=>{assert.equal(url,origin);assert.equal(k,key);return target}},
    },{process:{env}});
    const req=new Request('http://localhost/fixture',{method:'POST'});
    delete env[prefix+'_VERIFIED_CENTRAL_ISSUER'];
    await assert.rejects(companyBusinessData(actor,req),/COMPANY_DESTINATION_ISSUER_NOT_VERIFIED/);
    assert.deepEqual(log,[]);
    env[prefix+'_VERIFIED_CENTRAL_ISSUER']='https://qxuxaymcsrjpzjserwzd.supabase.co/auth/v1';
    assert.equal((await companyBusinessData(actor,req)).client,target);
    assert.deepEqual(log,['company_business_binding',companyServices[company].accessRpc]);
    for(const value of [null,{...binding,subject:fileId},{...binding,company_role:'admin'},{...binding,central_staff:'8'},{...binding,project_ref:'wrong'}]){
      currentBinding=value;log.length=0;await assert.rejects(companyBusinessData(actor,req),/COMPANY_ACCESS_DENIED/);assert.deepEqual(log,['company_business_binding']);
    }
    currentBinding=binding;role='admin';await assert.rejects(companyBusinessData(actor,req),/COMPANY_ACCESS_DENIED/);
  });
  test(company+' document PUT validates the signed reserved path; a lost acknowledgement reuses that object',async()=>{
    let puts=0,tickets=0,finishes=0;
    const reservations=new Set();
    const {companyDocumentUploader,companyDocumentUrl}=load('document-ticket',{'./business-project':route},{
      fetch:async(url,opts)=>{assert.equal(url,fixtureUrl(company,'upload/sign'));assert.equal(opts.redirect,'error');puts++;throw Error('connection interrupted after upload');}
    });
    const real=fixtureUrl(company,'upload/sign');
    assert.equal(companyDocumentUrl(company,real,path,true),real);
    for(const bad of [real.replace(route.companyDataOrigin(company),'https://qxuxaymcsrjpzjserwzd.supabase.co'),real.replace(fileId,'different'),real+'&extra=1',real.replace('/upload/sign/','/sign/')]) {
      assert.throws(()=>companyDocumentUrl(company,bad,path,true));
    }
    const upload=companyDocumentUploader(company,async(action,input,requestId)=>{
      if(action==='document-ticket'){reservations.add(requestId);tickets++;return {id:fileId,path,uploadUrl:real};}
      assert.equal(action,'document-finish');assert.equal(input.fileId,fileId);finishes++;return {ref:'verified-file'};
    });
    const file=new File(['fixture'],'receipt.pdf',{type:'application/pdf'});
    await assert.rejects(upload(file,'receipt',19),/interrupted/);
    assert.deepEqual(await Promise.all([upload(file,'receipt',19),upload(file,'receipt',19)]),['verified-file','verified-file']);
    assert.deepEqual([tickets,puts,finishes],[1,1,1]);
    await assert.rejects(upload(new File(['changed'],'receipt.pdf',{type:'application/pdf'}),'receipt',19),/interrupted/);
    assert.equal(reservations.size,2,'equal-sized files must have distinct reservation IDs');
  });
}
test('destination binding uses invoker rights and exposes only an enabled mapping for the exact issuer and subject',async()=>{
  const db=new PGlite();
  try {
    await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;
      create function auth.uid() returns uuid language sql stable as $$select (current_setting('request.jwt.claims')::jsonb->>'sub')::uuid$$;
      create function auth.jwt() returns jsonb language sql stable as $$select current_setting('request.jwt.claims')::jsonb$$;
      grant usage on schema auth to authenticated;`);
    const sql=readFileSync(new URL('../../supabase/destination-migrations/20261118174325_company_business_binding.sql',import.meta.url),'utf8');
    await db.exec(sql);
    await db.query(`insert into company_binding_private.member(company,project_ref,subject,identity_scope,company_role,central_staff,target_staff,enabled)
        values ('srp','ubeopzisaiymwguqchvm',$1,'company','staff','7','11',true)`,[subject]);
    await db.exec(`create function public.app_customer_website_staff(text,uuid,uuid,uuid,text) returns jsonb language sql as $$select jsonb_build_object('company',$1,'state','sent')$$;
      revoke all on function public.app_customer_website_staff(text,uuid,uuid,uuid,text) from public;
      grant execute on function public.app_customer_website_staff(text,uuid,uuid,uuid,text) to service_role; set role service_role;`);
    const reply=async actor=>db.query("select public.company_bound_website_reply('srp','ubeopzisaiymwguqchvm',$1,'staff','company','7',null,$2,$2,'fixture') as reply",[actor,fileId]);
    assert.equal((await reply(subject)).rows[0].reply.state,'sent');
    await assert.rejects(reply(fileId),/COMPANY_ACCESS_DENIED/);
    await db.exec('reset role;set role authenticated');
    await assert.rejects(reply(subject),/permission denied/);
    await db.exec('reset role');
    const claims=async(sub,iss)=>db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub,iss})]);
    const read=async()=> (await db.query("select public.company_business_binding('srp') as binding")).rows[0].binding;
    const issuer='https://qxuxaymcsrjpzjserwzd.supabase.co/auth/v1';
    await db.exec('set role authenticated');await claims(subject,issuer);assert.equal((await read()).target_staff,'11');
    await claims(fileId,issuer);assert.equal(await read(),null);
    await claims(subject,'https://other.invalid/auth/v1');assert.equal(await read(),null);
    await db.exec('reset role; update company_binding_private.member set enabled=false;set role authenticated');
    await claims(subject,issuer);assert.equal(await read(),null);
    const acl=(await db.query("select has_table_privilege(current_user,'company_binding_private.member','UPDATE') as writable, has_function_privilege('anon','public.company_business_binding(text)','EXECUTE') as anonymous")).rows[0];
    assert.deepEqual(acl,{writable:false,anonymous:false});
  } finally {await db.close();}
});

test('inbox write controls follow the selected Central or legacy read mode',()=>{
  const writes={PROBASHLINK_DATABASE_MODE:'central',PROBASHLINK_CENTRAL_WRITES_ENABLED:'true'};
  for(const [env,expected] of [
    [{},false], [writes,false], [{PROBASHLINK_DATABASE_MODE:'central'},true],
    [{...writes,VERCEL_ENV:'preview'},true], [{...writes,APP_ENV:'isolated'},true],
    [{...writes,UPGRADE_PREVIEW:'true'},true], [{...writes,PROBASHLINK_DASHBOARD_READ_MODE:'central-read-only'},true],
    [{PROBASHLINK_DASHBOARD_READ_MODE:'central-read-only'},true], [{PROBASHLINK_DATABASE_MODE:'unknown'},true]
  ]){
    const {isCompanyInboxReadOnly}=load('inbox-readonly-mode',{'server-only':{}},{process:{env}});
    for(const company of Object.keys(companyServices))assert.equal(isCompanyInboxReadOnly(company),expected);
    assert.equal(isCompanyInboxReadOnly('alislah'),false);
  }
  for(const mode of ['destination-read-only','verified-snapshot-read-only','unknown']){
    const env={THAWABET_INBOX_DATA_MODE:mode};
    const {isCompanyInboxReadOnly}=load('inbox-readonly-mode',{'server-only':{}},{process:{env}});
    assert.equal(isCompanyInboxReadOnly('thawabet'),true);
    assert.equal(isCompanyInboxReadOnly('srp'),false);
  }
});
