import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import * as sessions from '../../src/lib/medical/finance-session-store.mjs';

function fixture(t){
  const directory=mkdtempSync(join(tmpdir(),'pl-marketing-route-'));
  t.after(()=>rmSync(directory,{recursive:true,force:true}));
  const env={NODE_ENV:'development',APP_ENV:'localqa',PROBASHLINK_LOCAL_READ_ONLY:'true',PL_MEDICAL_LOCAL_PREVIEW:'1'};
  const load=(path,deps={})=>{
    const src=readFileSync(new URL('../../src/'+path+'.ts',import.meta.url),'utf8');
    const {outputText}=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
    const exports={};
    vm.runInNewContext(outputText,{
      exports,require:id=>{if(Object.hasOwn(deps,id))return deps[id];throw Error('Unexpected import: '+id);},
      process:{env},Request,Response,Headers,URL,TextDecoder,Uint8Array,
    },{filename:path+'.ts'});
    return exports;
  };
  const preview=load('lib/medical/marketing-preview');
  const types=load('lib/medical/marketing-types');
  const policy=load('lib/medical/communication-policy');
  const sysDirectory={customerPreviewDirectory:()=>directory};
  const authority=load('lib/medical/marketing-session',{
    'server-only':{},'./customer-order-directory':sysDirectory,'./finance-session-store.mjs':sessions,'./marketing-preview':preview,
  });
  class AccessError extends Error{constructor(status,code){super(code);this.status=status;this.code=code;}}
  const http=load('lib/security/http',{'./access':{AccessError},'./policy':load('lib/security/policy')});
  const calls=[];
  const projection={
    view(actor,section){calls.push(['view',actor,section]);return {section};},
    command(actor,command){calls.push(['command',actor,{...command}]);return {id:'TEST'};},
  };
  const handler=load('app/api/medical/marketing/route',{
    '@/lib/security/access':{AccessError},'@/lib/security/http':http,'@/lib/medical/customer-order-directory':sysDirectory,
    '@/lib/medical/communication-policy':policy,'@/lib/medical/marketing-preview':preview,'@/lib/medical/marketing-session':authority,
    '@/lib/medical/marketing-types':types,'@/lib/medical/communication-store':{createMedicalCommunicationStore:()=>projection},
    '@/lib/medical/marketing-store':{createMedicalMarketingStore:()=>projection},
  });
  const call=(method,{query='',data,token,origin='http://localhost:3000',host='localhost:3000',site='same-origin'}={})=>{
    const headers=new Headers({host,'sec-fetch-site':site});
    if(origin!==null)headers.set('origin',origin);
    if(token)headers.set('cookie',token);
    if(data!==undefined)headers.set('content-type','application/json');
    const req=new Request('http://'+host+'/api/medical/marketing'+query,{method,headers,body:data===undefined?undefined:JSON.stringify(data)});
    return handler[method](req);
  };
  const code=role=>sessions.issueFinanceCode(directory,'marketing_'+role,Date.now(),'marketing');
  const start=async role=>{
    const response=await call('POST',{data:{action:'start',code:code(role)}});
    assert.equal(response.status,200);
    const value=response.headers.get('set-cookie');
    assert.match(value,/HttpOnly; SameSite=Strict/);
    assert.match(value,/Path=\/api\/medical\/marketing/);
    return value.split(';')[0];
  };
  return {env,directory,calls,call,code,start};
}

test('Medical Marketing requires local configuration and a distinct live purpose-bound session',async t=>{
  const f=fixture(t), view='?view=overview';
  assert.equal((await f.call('GET',{query:view})).status,401);
  const normalFinanceCode=sessions.issueFinanceCode(f.directory,'manager');
  assert.equal((await f.call('POST',{data:{action:'start',code:normalFinanceCode}})).status,403);
  const finance=sessions.redeemFinanceCode(f.directory,'localhost:3000',null,normalFinanceCode);
  assert.equal((await f.call('GET',{query:view,token:'pl_medical_marketing='+finance.token})).status,403);
  const marketingCode=f.code('writer');
  assert.throws(()=>sessions.redeemFinanceCode(f.directory,'localhost:3000',null,marketingCode),e=>e.status===403);
  const response=await f.call('POST',{data:{action:'start',code:marketingCode}});
  assert.equal(response.status,200);
  const token=response.headers.get('set-cookie').split(';')[0];
  assert.throws(()=>sessions.resolveFinanceSession(f.directory,'localhost:3000',token.split('=')[1],'operator',false),e=>e.status===403);
  assert.equal((await f.call('POST',{data:{action:'start',code:marketingCode}})).status,403);
  const result=await f.call('GET',{query:view,token});
  assert.equal(result.status,200);
  assert.match(result.headers.get('cache-control'),/no-store/);
  assert.equal((await result.json()).role,'marketing');
  assert.equal(f.calls[0][1].sector,'medical');
  assert.equal(f.calls[0][1].organization,'synthetic-medical-portal');
  assert.equal((await f.call('GET',{query:view,token,host:'127.0.0.1:3000',origin:'http://127.0.0.1:3000'})).status,401);
  assert.equal((await f.call('POST',{token,data:{action:'end'}})).status,200);
  assert.equal((await f.call('GET',{query:view,token})).status,401);
  f.env.NODE_ENV='production';
  assert.equal((await f.call('GET',{query:view,token})).status,404);
  f.env.NODE_ENV='development';f.env.PL_MEDICAL_LOCAL_PREVIEW='0';
  assert.equal((await f.call('GET',{query:view,token})).status,404);
});

test('route rejects untrusted origins, unknown commands, cross-channel controls and incorrect campaign streams',async t=>{
  const f=fixture(t), staff=await f.start('writer'), manager=await f.start('manager');
  const submit=(token,section,command,override={})=>f.call('POST',{token,data:{section,command},...override});
  assert.equal((await submit(staff,'routing',{action:'route',text:'order'},{origin:'https://example.invalid'})).status,403);
  assert.equal((await submit(staff,'routing',{action:'route',text:'order'},{site:'same-site'})).status,403);
  assert.equal((await submit(staff,'automation',{action:'simulate_inbound',scenario:'inquiry'})).status,403);
  assert.equal((await submit(manager,'automation',{action:'send_real_whatsapp'})).status,403);
  assert.equal((await submit(manager,'campaigns',{action:'campaign.publish'})).status,403);
  assert.equal((await submit(manager,'customer-campaigns',{action:'campaign.create',stream:'partner'})).status,403);
  assert.equal((await submit(manager,'routing',{action:'queue_notice'})).status,403);
  assert.equal((await f.call('GET',{token:manager,query:'?view=overview&agency=another'})).status,400);
  assert.equal((await f.call('POST',{token:manager,data:{section:'overview',organization:'foreign',command:{action:'unknown'}}})).status,400);
  assert.deepEqual(f.calls,[]);
  assert.equal((await submit(staff,'routing',{action:'route',text:'order'})).status,200);
  assert.equal((await submit(manager,'automation',{action:'simulate_inbound',scenario:'inquiry'})).status,200);
  assert.equal(f.calls[0][1].role,'marketing');
  assert.equal(f.calls[1][1].role,'manager');
});
