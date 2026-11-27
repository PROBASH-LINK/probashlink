import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import * as sessions from '../../src/lib/medical/finance-session-store.mjs';

function fixture(t){
  const directory=mkdtempSync(join(tmpdir(),'pl-operations-access-'));
  t.after(()=>rmSync(directory,{recursive:true,force:true}));
  const env={NODE_ENV:'development',APP_ENV:'localqa',PROBASHLINK_LOCAL_READ_ONLY:'true',PL_MEDICAL_LOCAL_PREVIEW:'1'};
  function compile(path,deps={}){
    const source=readFileSync(new URL('../../src/'+path+'.ts',import.meta.url),'utf8');
    const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
    const exports={};
    vm.runInNewContext(outputText,{exports,require:id=>{if(Object.hasOwn(deps,id))return deps[id];throw Error(id);},
      process:{env},URL,Request,Response,Headers,TextDecoder,Uint8Array});
    return exports;
  }
  const preview=compile('lib/medical/operations-preview',{'./marketing-preview':compile('lib/medical/marketing-preview')});
  const types=compile('lib/medical/operations-types'), reportTypes=compile('lib/medical/operations-report-types');
  const accesses={directory:0,store:0};
  const path={customerPreviewDirectory:()=>{accesses.directory++;return directory;}};
  const session=compile('lib/medical/operations-session',{
    'server-only':{},'./finance-session-store.mjs':sessions,'./customer-order-directory':path,'./operations-preview':preview,
  });
  class AccessError extends Error{constructor(status,code){super(code);this.status=status;this.code=code;}}
  const http=compile('lib/security/http',{'./access':{AccessError},'./policy':compile('lib/security/policy')});
  const nominations=new Map(),grants=new Map(),commands=[];
  const store={
    registerBackup(actor){nominations.set(actor.subject,'NOM-fixture');return {nomination:'NOM-fixture'};},
    backupNomination(actor){return nominations.has(actor.subject)?{nomination:nominations.get(actor.subject)}:null;},
    allows(actor,scope){return actor.role!=='backup'||grants.get(actor.subject)===scope;},
    view(actor){return {role:actor.role,exceptionScope:grants.get(actor.subject)??null};},
    command(actor,input,evidence){commands.push({actor,input,evidence});return {role:actor.role};},
  };
  const report={signals:[{sourceRef:'scoped-source'}]};
  const handler=compile('app/api/medical/operations/route',{
    '@/lib/security/access':{AccessError},'@/lib/security/http':http,'@/lib/medical/customer-order-directory':path,
    '@/lib/medical/operations-preview':preview,'@/lib/medical/operations-session':session,'@/lib/medical/operations-types':types,
    '@/lib/medical/operations-report-types':reportTypes,'@/lib/medical/operations-store':{createOperationsStore:()=>{accesses.store++;return store;}},
    '@/lib/medical/operations-reports':{readMedicalOperationsReport:()=>report},
  });
  const call=(method,{query='',body,cookie,host='localhost:3000',origin='http://localhost:3000',site='same-origin'}={})=>{
    const headers=new Headers({host,'sec-fetch-site':site});
    if(origin!==null)headers.set('origin',origin);
    if(cookie)headers.set('cookie',cookie);
    if(body!==undefined)headers.set('content-type','application/json');
    return handler[method](new Request('http://'+host+'/api/medical/operations'+query,{
      method,headers,body:body===undefined?undefined:JSON.stringify(body),
    }));
  };
  const code=role=>sessions.issueFinanceCode(directory,'operations_'+role,Date.now(),'operations');
  const enter=value=>call('POST',{body:{action:'start',code:value}});
  const start=async role=>{
    const r=await enter(code(role));
    assert.equal(r.status,200);
    const cookie=r.headers.get('set-cookie');
    assert.match(cookie,/Path=\/api\/medical\/operations; HttpOnly; SameSite=Strict/);
    return cookie.split(';')[0];
  };
  const get=(view,cookie)=>call('GET',{query:'?view='+view,cookie});
  const post=(view,command,cookie)=>call('POST',{body:{view,command},cookie});
  return {directory,env,call,enter,code,start,get,post,nominations,grants,commands,accesses};
}
test('operations sessions are purpose bound and permit one accountable active local primary',async t=>{
  const f=fixture(t);
  assert.equal((await f.get('executive')).status,401);
  assert.equal((await f.get('session')).status,401);
  assert.deepEqual(f.accesses,{directory:0,store:0});
  const finance=sessions.issueFinanceCode(f.directory,'master');
  assert.equal((await f.enter(finance)).status,403);
  const paid=sessions.redeemFinanceCode(f.directory,'localhost:3000',null,finance);
  assert.equal((await f.get('executive','pl_medical_operations='+paid.token)).status,403);
  assert.equal(f.accesses.store,0);
  const manager=await f.start('manager'), second=f.code('manager');
  assert.equal((await f.enter(second)).status,409);
  assert.equal((await f.get('today',manager)).status,200);
  assert.equal((await f.get('executive',manager)).status,403);
  assert.equal((await f.call('POST',{cookie:manager,body:{action:'end'}})).status,200);
  assert.equal((await f.get('today',manager)).status,401);
  assert.equal((await f.enter(second)).status,200);
  const master=await f.start('master');
  assert.equal((await f.get('executive',master)).status,200);
  assert.throws(()=>sessions.resolveFinanceSession(f.directory,'localhost:3000',master.split('=')[1],'operator',false),e=>e.status===403);
  assert.throws(()=>sessions.resolveFinanceSession(f.directory,'localhost:3000',master.split('=')[1],'marketing_operator',false),e=>e.status===403);
  f.env.NODE_ENV='production';
  assert.equal((await f.get('executive',master)).status,404);
  f.env.NODE_ENV='development';f.env.PL_MEDICAL_LOCAL_PREVIEW='0';
  assert.equal((await f.get('today',master)).status,404);
});
test('authenticated backups expose only nomination until limited grant, and never receive executive or financial report',async t=>{
  const f=fixture(t);
  const backup=await f.start('backup');
  assert.equal(f.nominations.size,1);
  const subject=[...f.nominations.keys()][0];
  const state=await f.get('session',backup);
  assert.match(state.headers.get('cache-control'),/no-store/);
  assert.deepEqual(await state.json(),{role:'backup',nomination:'NOM-fixture',scope:null});
  assert.equal((await f.get('exceptions',backup)).status,403);
  f.grants.set(subject,'exceptions');
  const scoped=await f.get('exceptions',backup);
  assert.equal(scoped.status,200);
  assert.equal((await scoped.json()).report,null);
  assert.equal((await f.get('today',backup)).status,403);
  assert.equal((await f.get('finance',backup)).status,403);
  assert.equal((await f.get('executive',backup)).status,403);
  assert.equal((await f.post('exceptions',{action:'escalate'},backup)).status,403);
  assert.equal((await f.post('exceptions',{action:'claim'},backup)).status,200);
  f.grants.delete(subject);
  assert.equal((await f.post('exceptions',{action:'claim'},backup)).status,403);
});
test('operational actions do not accept proposed clinical or financial overrides, and source resolution is server-bound',async t=>{
  const f=fixture(t), manager=await f.start('manager'), master=await f.start('master');
  assert.equal((await f.post('configuration',{action:'delegate'},manager)).status,403);
  assert.equal((await f.post('configuration',{action:'finance.post'},master)).status,403);
  assert.equal((await f.post('review',{action:'clinical.publish'},master)).status,403);
  assert.equal((await f.call('POST',{cookie:manager,site:'cross-site',body:{view:'exceptions',command:{action:'sync'}}})).status,403);
  assert.equal((await f.call('POST',{cookie:manager,body:{view:'exceptions',signals:[],command:{action:'sync'}}})).status,400);
  assert.equal((await f.post('exceptions',{action:'resolve',id:'fixture',key:'fixture-request'},manager)).status,200);
  assert.equal(f.commands.length,1);
  assert.equal(f.commands[0].actor.organization,'synthetic-medical-portal');
  assert.equal(f.commands[0].evidence.signals[0].sourceRef,'scoped-source');
});
