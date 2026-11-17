import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

const require=createRequire(import.meta.url),ts=require('typescript');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const cache=new Map();
function localSource(relative){
 const filename=path.resolve(root,relative);
 if(cache.has(filename))return cache.get(filename);
 const sandboxModule={exports:{}};cache.set(filename,sandboxModule.exports);
 const source=ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const dependency=name=>{
  const target=name.startsWith('@/')?path.join(root,'src',name.slice(2)):name.startsWith('.')?path.resolve(path.dirname(filename),name):null;
  if(!target)throw Error(`Unexpected external dependency: ${name}`);
  return localSource(path.relative(root,target.endsWith('.ts')?target:target+'.ts'));
 };
 vm.runInNewContext(source,{module:sandboxModule,exports:sandboxModule.exports,require:dependency,AbortController,setTimeout,clearTimeout,console},{filename});
 return sandboxModule.exports;
}
const {createReportScopeGate}=localSource('src/lib/reports/country-report.ts');
const {createWorkReadGate}=localSource('src/lib/work-management/read-data.ts');
const {createCameraSession}=localSource('src/lib/live-chat/camera-capture.ts');
const {createRefreshQueue}=localSource('src/lib/live-chat/refresh-queue.ts');
const {createInboxPagination}=localSource('src/lib/live-chat/inbox-pagination.ts');
const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};};

test('a committed report scope change prevents export of a previous complete snapshot',()=>{
 const gate=createReportScopeGate();gate.setScope('actor-a|Saudi Arabia');
 const read=gate.begin('actor-a|Saudi Arabia');gate.complete(read);const capture=gate.capture();
 assert.equal(gate.canExport(capture),true);
 gate.setScope('actor-b|Malaysia');
 assert.equal(gate.canExport(capture),false);assert.equal(gate.accepts(read),false);
 const replacement=gate.begin('actor-b|Malaysia');gate.complete(replacement);
 assert.equal(gate.canExport(gate.capture()),true);assert.equal(gate.canExport(capture),false);
 gate.invalidate();assert.equal(gate.canExport(replacement),false);
});

test('work-cost confirmation cannot survive a country change or stale read completion',()=>{
 const gate=createWorkReadGate();gate.setScope('Saudi Arabia');const old=gate.begin('Saudi Arabia');gate.complete(old);
 assert.equal(gate.canUse(old,'Saudi Arabia'),true);
 gate.setScope('Malaysia');assert.equal(old.signal.aborted,true);gate.complete(old);
 assert.equal(gate.capture(),null);assert.equal(gate.canUse(old,'Malaysia'),false);
 const current=gate.begin('Malaysia');gate.complete(current);assert.equal(gate.canUse(current,'Malaysia'),true);
 gate.invalidate();assert.equal(gate.canUse(current,'Malaysia'),false);
});

test('camera permission arriving after unmount stops tracks and cannot resurrect capture',async()=>{
 const permission=deferred();let stopped=0;
 const session=createCameraSession({getUserMedia:()=>permission.promise});
 const opened=session.open('environment');session.close();
 permission.resolve({getTracks:()=>[{stop:()=>stopped++}]});
 assert.equal(await opened,null);assert.equal(stopped,1);assert.equal(await session.open('user'),null);
});

test('overlapping inbox refreshes coalesce while preserving one final invalidation read',async()=>{
 const first=deferred();let reads=0;
 const refresh=createRefreshQueue(async()=>{reads++;return reads===1?first.promise:reads;});
 const a=refresh(),b=refresh(),c=refresh();
 await Promise.resolve();assert.equal(reads,1);assert.equal(b,c);
 first.resolve(1);assert.equal(await a,1);assert.equal(await b,2);assert.equal(reads,2);
});

test('an aborted inbox response cannot republish a previous company query even if transport ignores cancellation',async()=>{
 const pending=deferred(),published=[];
 const pager=createInboxPagination({read:()=>pending.promise,changed:state=>published.push(state)});
 const read=pager.refresh(null);
 pager.configure({q:'new company query',channel:'all',inbox:'all',staff:'all',stage:'all'});
 const stateAfterChange=published.at(-1);
 pending.resolve({actor:{username:'test',name:'Test',admin:false},rows:[{id:'old'}],selected:null,page:{hasMore:false,nextCursor:null,total:1,pageSize:100,staffOptions:[],summary:{unread:0,unassigned:0,followup:0},authorizedTotal:1}});
 assert.equal(await read,undefined);assert.equal(published.at(-1),stateAfterChange);assert.equal(pager.snapshot().rows.length,0);
});
