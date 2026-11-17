import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const retiredRoutes=[
 ['auth/request-code','POST'],['auth/verify-code','POST'],['auth/logout','POST'],
 ['private-documents','GET'],['public/tracking','POST'],
];
for(const [path,method] of retiredRoutes)test(`retired /api/${path} cannot authenticate, send messages, sign files or read records`,async()=>{
 const source=readFileSync(new URL(`../../src/app/api/${path}/route.ts`,import.meta.url),'utf8');
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const testModule={exports:{}};
 vm.runInNewContext(compiled,{
  module:testModule,exports:testModule.exports,Response,
  require(name){assert.fail(`Retired endpoint must not load a provider or legacy identity module: ${name}`);},
  fetch(){assert.fail('Retired endpoint must never contact a provider');},
  process:{env:new Proxy({}, {get(){assert.fail('Retired endpoint must not read provider credentials');}})},
 });
 for(const headers of [{},{cookie:'al_islah_staff_session=fixture-old-session',authorization:'Bearer fixture-auth'}]){
  const request=new Request(`https://probashlink.example/api/${path}?id=1&kind=passport-scan`,{
   method,headers:{...headers,'content-type':'application/json'},...(method==='POST'?{body:JSON.stringify({phone:'fixture-phone',code:'000000',passport:'FIXTURE1'})}:{}),
  });
  const response=await testModule.exports[method](request);
  assert.equal(response.status,410);assert.deepEqual(await response.json(),{error:'ENDPOINT_RETIRED'});
  assert.match(response.headers.get('cache-control'),/no-store/);assert.equal(response.headers.get('set-cookie'),null);
  assert.equal(response.headers.get('location'),null);assert.equal(request.bodyUsed,false);
 }
});
