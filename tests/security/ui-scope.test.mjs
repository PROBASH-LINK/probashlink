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

test('company chat pages bind the returned page size and row count to the requested limit',()=>{
 const {verifyCompanyInboxPage}=localSource('src/lib/companies/chat-inbox.ts');
 const row={id:'00000000-0000-4000-8000-000000000001',phone_number:'fixture',is_ai_active:false};
 const payload={company:'ayman',actor:{name:'Staff',username:'staff',admin:false},
  draftScope:{company:'ayman',userId:row.id},rows:[row],selected:null,eligible:[],controlsAvailable:false,
  counts:{unread:0,newLeads:0,overdue:0,groupUnread:0,total:0},
  page:{hasMore:false,nextCursor:null,total:1,authorizedTotal:1,staffOptions:[],summary:{unread:0,unassigned:0,followup:0}}};
 const page=(pageSize,rows=payload.rows)=>({...payload,rows,page:{...payload.page,pageSize}});
 for(const size of [1,37,100])assert.equal(verifyCompanyInboxPage(page(size),'ayman',size).page.pageSize,size);
 assert.equal(verifyCompanyInboxPage(page(100),'ayman').page.pageSize,100);
 assert.throws(()=>verifyCompanyInboxPage(page(1),'ayman'));
 assert.throws(()=>verifyCompanyInboxPage(page(100),'ayman',1));
 assert.throws(()=>verifyCompanyInboxPage(page(1,[row,{...row,id:'second'}]),'ayman',1));
 for(const size of [0,101,2.5,'1'])assert.throws(()=>verifyCompanyInboxPage(page(size),'ayman',size));
});

test('the Master CSV download requires a fresh complete snapshot for all five distinct companies',()=>{
 const {portfolioCsv}=localSource('src/lib/master-dashboard/export.ts');
 const checkedAt='2026-11-18T03:00:00Z';
 const metrics={leads:0,newLeads:0,passports:0,staff:0,conversations:0,followupsToday:0,followupsOverdue:0};
 const rows=['alislah','thawabet','srp','mahmuda','ayman'].map(id=>({id,status:'available',checkedAt,metrics}));
 const csv=companies=>portfolioCsv({checkedAt,companies});
 assert.equal(csv(rows).split('\r\n').length,6);
 for(const row of rows){
  const others=rows.filter(other=>other!==row);
  assert.equal(csv(others),null);
  assert.equal(csv([...others,others[0]]),null);
  assert.equal(csv([...others,{...row,status:'unavailable',metrics:null}]),null);
  assert.equal(csv([...others,{...row,metrics:{...metrics,leads:-1}}]),null);
 }
});

test('company accounts keep exact poisha and withhold totals when any recorded value is unknown',()=>{
 const {reportAmountMinor,reportBalanceMatches,reportColumnTotal,reportTaka}=localSource('src/lib/company-finance/report-amounts.ts');
 assert.equal(reportBalanceMatches({amount:0.3,paid:0.1,due:0.2}),true);
 assert.equal(reportBalanceMatches({amount:'0.30',paid:'0.10',due:'0.21'}),false);
 assert.equal(reportBalanceMatches({amount:'0.30',paid:'0.40',due:'0'}),true);
 assert.equal(reportBalanceMatches({amount:'0.30',paid:'0.40',due:'-0.10'}),false);
 assert.equal(reportBalanceMatches({amount:null,paid:'0',due:'0'}),false);
 const total=values=>reportColumnTotal(values.map(amount=>({amount})),'amount');
 assert.equal(total([]),0n);
 assert.equal(total(['0.10',0.2,'-0.01']),29n);
 for(const invalid of [null,undefined,false,'',' ',NaN,Infinity,'1.001',0.001]){
  assert.equal(total(['21.35',invalid]),null);
 }
 assert.equal(reportTaka(reportAmountMinor('0'),'en','—'),'৳0');
 assert.equal(reportTaka(null,'bn','—'),'—');
 assert.equal(reportTaka(10000000000000000001n,'en','—'),'৳100,000,000,000,000,000.01');
 assert.equal(reportTaka(-1n,'bn','—'),'৳-০.০১');
});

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

test('company read errors distinguish missing session, denied membership and unavailable destination from an empty inbox',async()=>{
 const {requireCompanyRead}=localSource('src/lib/companies/chat-inbox.ts');
 const {InboxAccessError}=localSource('src/lib/live-chat/inbox-pagination.ts');
 const reply=(status,error)=>Response.json({error},{status});
 await requireCompanyRead(Response.json({rows:[]}));
 await assert.rejects(requireCompanyRead(reply(401,'SIGN_IN_REQUIRED')),error=>error instanceof InboxAccessError&&/Sign in again/.test(error.message));
 await assert.rejects(requireCompanyRead(reply(403,'COMPANY_ACCESS_DENIED'),'leads'),error=>error instanceof InboxAccessError&&/agency leads/.test(error.message));
 await assert.rejects(requireCompanyRead(reply(503,'COMPANY_DATA_NOT_CONFIGURED')),/connection is not configured/);
 await assert.rejects(requireCompanyRead(reply(503,'COMPANY_DATA_AUTHORIZATION_UNAVAILABLE')),InboxAccessError);
 await assert.rejects(requireCompanyRead(reply(500,'do-not-display-raw-server-details')),/^Error: Could not load agency chats \(500\)/);
});

test('a retried company inbox starts an empty page after the authenticated subject changes under the same username',async()=>{
 const draftScope={company:'thawabet',userId:'00000000-0000-4000-8000-000000000001'};
 const page={hasMore:true,nextCursor:'first',total:2,pageSize:100,staffOptions:[],summary:{unread:0,unassigned:0,followup:0},authorizedTotal:2};
 let data={actor:{username:'staff',name:'Staff',admin:false},draftScope,rows:[{id:'previous'}],selected:null,page};
 const pager=createInboxPagination({read:async()=>data,changed:()=>{}});
 await pager.refresh();
 data={...data,rows:[{id:'current'}],draftScope:{...draftScope,userId:'00000000-0000-4000-8000-000000000002'},page:{...page,hasMore:false,nextCursor:null}};
 await pager.more();
 assert.equal(pager.snapshot().accessReset,true);
 assert.equal(pager.snapshot().rows.length,0);
 assert.equal(pager.snapshot().payload,null);
 await pager.refresh();
 assert.equal(pager.snapshot().rows.length,1);
 assert.equal(pager.snapshot().rows[0].id,'current');
});
