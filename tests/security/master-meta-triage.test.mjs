import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

const require=createRequire(import.meta.url),ts=require('typescript');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
function localSource(relative){
 const filename=path.resolve(root,relative);
 const source=ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const sandboxModule={exports:{}};
 vm.runInNewContext(source,{module:sandboxModule,exports:sandboxModule.exports,require:()=>{throw Error('no dependencies expected');},console},{filename});
 return sandboxModule.exports;
}
const triage=localSource('src/lib/lead-routing/meta-triage.ts');
// The module runs in its own realm, so compare plain JSON rather than realm-bound prototypes.
const plain=value=>value===null||value===undefined?value:JSON.parse(JSON.stringify(value));
const same=(actual,expected,message)=>assert.deepEqual(plain(actual),expected,message);

const message={id:'8',channel:'whatsapp',account:'1495328603655136',peer:'8801929441286',preview:'Hello',received_at:'2026-11-22T13:01:00+00:00'};
const comment={surface:'comment',provider_id:'122099924691553096_2260265614892449',state:'open',observed_at:'2026-11-22T21:00:34+00:00',
 detail:{id:'122099924691553096_2260265614892449',body:'test comment',post:'1444015505466912_122099924691553096',parent:'29839256072432325_122099924691553096'}};
const call={surface:'call',provider_id:'wacid.HBgMODgwMTkyOTQ0MTI4NhUCABIYFDNBQjY2',state:'ringing',observed_at:'2026-11-22T21:00:34+00:00',detail:{peer:'8801929441286'}};
const inquiry={id:'28',version:'1',agency:'mahmuda',staff:'11',topic:'["saudi","drive","driver"]',peers:'whatsapp 8801929441286'};
const payload={asOf:'2026-11-22T21:05:00+00:00',messages:[message],interactions:[comment,call],inquiries:[inquiry]};

test('triage payload is normalized only when every row matches the agreed shape',()=>{
 const parsed=triage.parseMetaTriage(payload);
 same(parsed.messages,[{id:'8',channel:'whatsapp',account:'1495328603655136',peer:'8801929441286',preview:'Hello',receivedAt:'2026-11-22T13:01:00+00:00'}]);
 same(parsed.interactions[0],{surface:'comment',id:comment.provider_id,state:'open',observedAt:comment.observed_at,body:'test comment',post:comment.detail.post,parent:comment.detail.parent,peer:null});
 same(parsed.interactions[1],{surface:'call',id:call.provider_id,state:'ringing',observedAt:call.observed_at,body:null,post:null,parent:null,peer:'8801929441286'});
 same(parsed.inquiries,[{id:'28',version:'1',agency:'mahmuda',staff:'11',topic:inquiry.topic,peers:inquiry.peers}]);
 assert.equal(triage.parseMetaTriage({...payload,messages:[{...message,preview:null}]}).messages[0].preview,null);
 for(const broken of [
  null,[],{...payload,asOf:'yesterday'},{...payload,messages:undefined},
  {...payload,messages:Array.from({length:51},()=>message)},
  {...payload,inquiries:Array.from({length:201},(_,i)=>({...inquiry,id:String(i+1)}))},
  {...payload,messages:[{...message,id:'0'}]},{...payload,messages:[{...message,id:9}]},{...payload,messages:[{...message,preview:12}]},
  {...payload,interactions:[{...comment,provider_id:'abc'}]},{...payload,interactions:[{...call,provider_id:'122_1'}]},{...payload,interactions:[{...comment,surface:'post'}]},
  {...payload,inquiries:[{...inquiry,version:'x'}]},{...payload,inquiries:[inquiry,inquiry]},{...payload,inquiries:[{...inquiry,agency:''}]},
 ])assert.equal(triage.parseMetaTriage(broken),null,JSON.stringify(broken)?.slice(0,80));
});

test('the browser accepts the route answer (normalized keys) and never the raw RPC rows',()=>{
 const served={...plain(triage.parseMetaTriage(payload)),readOnly:false};
 const accepted=triage.parseTriageResponse(served);
 same(accepted,served);
 assert.equal(triage.parseTriageResponse({...served,readOnly:'yes'}).readOnly,false);
 assert.equal(triage.parseTriageResponse(payload),null,'raw snake_case rows must not pass');
 assert.equal(triage.parseTriageResponse({...served,interactions:[{...served.interactions[0],id:'abc'}]}),null);
 assert.equal(triage.parseTriageResponse({...served,messages:[{...served.messages[0],receivedAt:'later'}]}),null);
 assert.equal(triage.parseTriageResponse({...served,inquiries:[inquiry,inquiry]}),null);
});

test('bind requests carry only documented fields and the right identifier for each kind',()=>{
 same(triage.parseBindRequest({kind:'message',id:'8',inquiry:'28',version:'1',evidence:' same number as #28 '}),
  {kind:'message',id:'8',inquiry:'28',version:'1',evidence:'same number as #28'});
 same(triage.parseBindRequest({kind:'comment',id:comment.provider_id,inquiry:'28',version:'1',evidence:'owner test'}),
  {kind:'comment',id:comment.provider_id,inquiry:'28',version:'1',evidence:'owner test'});
 same(triage.parseBindRequest({kind:'call',id:call.provider_id,inquiry:'28',version:'1',evidence:'caller matches'}),
  {kind:'call',id:call.provider_id,inquiry:'28',version:'1',evidence:'caller matches'});
 same(triage.parseBindRequest({kind:'dismiss',id:'8',evidence:'spam!'}),{kind:'dismiss',id:'8',inquiry:null,version:null,evidence:'spam!'});
 same(triage.parseBindRequest({kind:'dismiss',id:'8',inquiry:null,version:null,evidence:'spam!'}),{kind:'dismiss',id:'8',inquiry:null,version:null,evidence:'spam!'});
 for(const rejected of [
  null,'message',{kind:'message',id:'8',inquiry:'28',version:'1',evidence:'ok',requestId:'x'},
  {kind:'bind',id:'8',inquiry:'28',version:'1',evidence:'ok'},
  {kind:'message',id:'8',inquiry:'28',evidence:'ok'},{kind:'message',id:'8',inquiry:'28',version:'0',evidence:'ok'},
  {kind:'message',id:comment.provider_id,inquiry:'28',version:'1',evidence:'ok'},
  {kind:'comment',id:'8',inquiry:'28',version:'1',evidence:'ok'},{kind:'call',id:'wacid.',inquiry:'28',version:'1',evidence:'ok'},
  {kind:'dismiss',id:'8',evidence:' spam '},
  {kind:'dismiss',id:'8',inquiry:'28',version:'1',evidence:'spam!'},{kind:'dismiss',id:comment.provider_id,evidence:'spam!'},
  {kind:'message',id:'8',inquiry:'28',version:'1',evidence:''},{kind:'message',id:'8',inquiry:'28',version:'1',evidence:'   '},
  {kind:'message',id:'8',inquiry:'28',version:'1',evidence:'x'.repeat(501)},{kind:'message',id:'8',inquiry:'28',version:'1',evidence:42},
  {kind:'message',id:'8',inquiry:28,version:'1',evidence:'ok'},{kind:'message',id:'99999999999999999999',inquiry:'28',version:'1',evidence:'ok'},
 ])assert.equal(triage.parseBindRequest(rejected),null,JSON.stringify(rejected)?.slice(0,80));
});

test('bind results are accepted only when they echo the decision that was requested',()=>{
 const bind={kind:'message',id:'8',inquiry:'28',version:'1',evidence:'ok'};
 same(triage.parseBindResult({kind:'message',id:'8',inquiry:'28',thread:'00000000-0000-4000-8000-000000000001',state:'bound'},bind),
  {kind:'message',id:'8',state:'bound',inquiry:'28'});
 assert.equal(triage.parseBindResult({kind:'message',id:'8',inquiry:'29',state:'bound'},bind),null);
 assert.equal(triage.parseBindResult({kind:'message',id:'9',inquiry:'28',state:'bound'},bind),null);
 assert.equal(triage.parseBindResult({kind:'message',id:'8',inquiry:'28',state:'dismissed'},bind),null);
 const dismiss={kind:'dismiss',id:'8',inquiry:null,version:null,evidence:'spam!'};
 same(triage.parseBindResult({kind:'dismiss',id:'8',state:'dismissed'},dismiss),{kind:'dismiss',id:'8',state:'dismissed',inquiry:null});
 assert.equal(triage.parseBindResult({kind:'dismiss',id:'8',state:'bound'},dismiss),null);
});

test('Central failures map to stable statuses without leaking database text',()=>{
 same(triage.triageFailure({code:'42501',message:'MASTER_TRIAGE_DENIED'}),{status:403,error:'META_TRIAGE_DENIED'});
 same(triage.triageFailure({code:'42501',message:'INQUIRY_ASSIGNMENT_CHANGED'}),{status:409,error:'META_TRIAGE_STATE_CHANGED'});
 same(triage.triageFailure({code:'55000',message:'EVENT_ALREADY_RESOLVED'}),{status:409,error:'META_TRIAGE_STATE_CHANGED'});
 same(triage.triageFailure({code:'22023',message:'EVENT_SCOPE_MISMATCH'}),{status:400,error:'META_TRIAGE_RECORD_NOT_FOUND'});
 same(triage.triageFailure({code:'22023',message:'INVALID_TRIAGE'}),{status:400,error:'INVALID_TRIAGE'});
 same(triage.triageFailure({code:'PGRST202',message:'function not found'}),{status:503,error:'META_TRIAGE_UNAVAILABLE'});
 same(triage.triageFailure({}),{status:503,error:'META_TRIAGE_UNAVAILABLE'});
});

test('triage writes stay off in restricted runtimes and need the production opt-in under central-read-only',()=>{
 const cache=new Map();
 function localModule(relative){
  const filename=path.resolve(root,relative);
  if(cache.has(filename))return cache.get(filename);
  const sandboxModule={exports:{}};cache.set(filename,sandboxModule.exports);
  const source=ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const dependency=name=>{
   const target=name.startsWith('@/')?path.join(root,'src',name.slice(2)):name.startsWith('.')?path.resolve(path.dirname(filename),name):null;
   if(!target)throw Error(`Unexpected external dependency: ${name}`);
   return localModule(path.relative(root,target.endsWith('.ts')?target:target+'.ts'));
  };
  vm.runInNewContext(source,{module:sandboxModule,exports:sandboxModule.exports,require:dependency,process:{env:{}},console},{filename});
  return sandboxModule.exports;
 }
 const {metaTriageWritesEnabled}=localModule('src/lib/lead-routing/agency-intake-policy.ts');
 const production={VERCEL_ENV:'production',NODE_ENV:'production',APP_ENV:'production'};
 assert.equal(metaTriageWritesEnabled(production),true,'plain production without the read-only mode');
 assert.equal(metaTriageWritesEnabled({...production,PROBASHLINK_DASHBOARD_READ_MODE:'central-read-only'}),false,'read-only mode without opt-in');
 assert.equal(metaTriageWritesEnabled({...production,PROBASHLINK_DASHBOARD_READ_MODE:'central-read-only',PROBASHLINK_META_TRIAGE_WRITES_ENABLED:'true'}),true,'read-only mode with the production opt-in');
 for(const restricted of [
  {...production,PROBASHLINK_META_TRIAGE_WRITES_ENABLED:'true',VERCEL_ENV:'preview'},
  {...production,PROBASHLINK_META_TRIAGE_WRITES_ENABLED:'true',APP_ENV:'localqa'},
  {...production,PROBASHLINK_META_TRIAGE_WRITES_ENABLED:'true',PROBASHLINK_COMMUNICATION_DEMO:'true'},
  {...production,PROBASHLINK_DASHBOARD_READ_MODE:'central-read-only',PROBASHLINK_META_TRIAGE_WRITES_ENABLED:'true',ROUTING_FIXTURE_DATABASE:'x'},
  {...production,PROBASHLINK_DASHBOARD_READ_MODE:'central-read-only',PROBASHLINK_META_TRIAGE_WRITES_ENABLED:'true',NODE_ENV:'development'},
  {...production,PROBASHLINK_DASHBOARD_READ_MODE:'central-read-only',PROBASHLINK_META_TRIAGE_WRITES_ENABLED:'yes'},
 ])assert.equal(metaTriageWritesEnabled(restricted),false,JSON.stringify(restricted));
});

test('inquiry labels read as words for operators',()=>{
 assert.equal(triage.topicLabel('["saudi","drive","driver"]'),'Saudi · Drive · Driver');
 assert.equal(triage.topicLabel('plain topic'),'plain topic');
 assert.equal(triage.topicLabel(null),null);
 assert.equal(triage.inquiryLabel(inquiry),'#28 · mahmuda · staff 11 · Saudi · Drive · Driver');
 assert.equal(triage.inquiryLabel({...inquiry,topic:null}),'#28 · mahmuda · staff 11');
});

 test('duplicate saved events fail closed in RPC and browser queues',()=>{
 assert.equal(triage.parseMetaTriage({...payload,messages:[message,message]}),null);
 assert.equal(triage.parseMetaTriage({...payload,interactions:[comment,comment]}),null);
 const served={...plain(triage.parseMetaTriage(payload)),readOnly:false};
 assert.equal(triage.parseTriageResponse({...served,messages:[served.messages[0],served.messages[0]]}),null);
 assert.equal(triage.parseTriageResponse({...served,interactions:[served.interactions[0],served.interactions[0]]}),null);
 });
