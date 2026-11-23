import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import test from 'node:test';
import ts from 'typescript';
const src=fileURLToPath(new URL('../../src/',import.meta.url));
const origin='https://probashlink.com',actor='10000000-0000-4000-8000-000000000001',agency='alislah';
class AccessError extends Error{constructor(status,code){super(code);this.code=code;this.status=status;}}
function fixture(){
  const viewer={userId:actor,role:'agency_admin',agencyId:agency,platformMaster:false,permissions:['audit.view','audit.export','inquiry.view']};
  const s={viewer,choices:[viewer],calls:[],preview:false,row:null,error:null};
  const deps={'server-only':{},'@/lib/security/access':{AccessError,accessFailure:e=>Response.json({error:e.code},{status:e.status??503})},
    '@/lib/security/preview-write-policy':{previewRuntime:()=>s.preview},
    '@/lib/access-control/server':{currentAccess:async()=>({choices:s.choices,client:{rpc:async(name,args)=>{s.calls.push({name,args});return {data:s.row,error:s.error};}}}),
      selectAuthority:(choices,role,scope)=>{const a=choices.find(o=>o.role===role&&(scope===null||scope===o.agencyId));if(!a)throw new AccessError(403,'ACCESS_DENIED');return a;}}};
  const cache=new Map();
  function load(file){
    const f=resolve(src,file);if(cache.has(f))return cache.get(f);
    const js=ts.transpileModule(readFileSync(f+'.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
    const m={exports:{}};Function('module','exports','require',js)(m,m.exports,id=>{
      const abs=id.startsWith('@/')?resolve(src,id.slice(2)):resolve(dirname(f),id);
      const alias='@/'+abs.slice(src.length);if(Object.hasOwn(deps,id))return deps[id];if(Object.hasOwn(deps,alias))return deps[alias];
      assert.ok(abs.startsWith(src));return load(abs);
    });cache.set(f,m.exports);return m.exports;
  }
  const {GET}=load('app/api/audit-center/route'),{POST}=load('app/api/audit-center/export/route');
  const f={role:'agency_admin',agency,from:'2030-02-01',to:'2030-02-28'};
  const query=(q=new URLSearchParams(f),headers={})=>GET(new Request(origin+'/api/audit-center?'+q,{headers}));
  const send=(body,headers={})=>POST(new Request(origin+'/api/audit-center/export',{method:'POST',headers:{origin,'content-type':'application/json',...headers},body:JSON.stringify(body)}));
  const item={id:'journal:1',at:'2030-02-17T12:00:00Z',agencyId:agency,actorId:actor,actorKind:'human',actorRole:null,module:'inquiries',action:'inquiry.updated',
    outcome:'success',source:'routing_history',recordKind:'inquiry',recordId:'1602',summary:null,correlation:null,recordHref:'https://private.invalid/signed',privateContent:'PRIVATE'};
  const summary=Object.fromEntries(load('lib/audit-center/contract').metricKeys.map(k=>[k,k==='total'?1:null]));
  const row={role:f.role,userId:actor,agencyId:agency,from:f.from,to:f.to,asOf:item.at,state:'partial',canExport:true,items:[item],coverage:[{source:'document_access',module:'documents',state:'unavailable'}],
    summary:{...summary,byAgency:[{key:agency,count:1}],byStaff:[],byModule:[]},hasMore:false,next:null};s.row=row;
  return {s,load,row,f,query,send,item};
}
test('audit GET rejects malformed/duplicate filters and foreign authority before querying and validates returned tenant',async()=>{
  const {s,query,f,row}=fixture();
  for(const overrides of [{limit:'101'},{to:'2030-02-30'},{cursorId:'access:1'},{from:'2029-03-01'},{staff:'bad'},{actorRole:'admin'},{unexpected:'true'}]){
    assert.equal((await query(new URLSearchParams({...f,...overrides}))).status,400);
  }
  const dup=new URLSearchParams(f);dup.append('agency',agency);assert.equal((await query(dup)).status,400);
  assert.equal((await query(new URLSearchParams({...f,agency:'mahmuda'}))).status,403);assert.equal((await query(undefined,{'sec-fetch-site':'cross-site'})).status,403);
  assert.equal(s.calls.length,0);
  const ok=await query();assert.equal(ok.status,200);assert.match(ok.headers.get('cache-control'),/no-store/);const data=await ok.json();
  assert.match(data.items[0].recordHref,/^\/api\/access-control\/assigned-inquiries\/1602\?/);assert.ok(!JSON.stringify(data).includes('PRIVATE'));assert.ok(!JSON.stringify(data).includes('private.invalid'));
  for(const wrong of [{userId:randomUUID()},{agencyId:'mahmuda'},{items:[{...row.items[0],agencyId:'mahmuda'}]},{summary:{...row.summary,byAgency:[{key:'mahmuda',count:5}]}},{hasMore:true,next:null}]){
    s.row={...row,...wrong};assert.equal((await query()).status,503);
  }
  s.error={code:'PGRST202',message:'private-internal'};const missing=await query();assert.equal(missing.status,503);assert.ok(!(await missing.text()).includes('private-internal'));
});
test('export verifies origin, body, authority, preview, scope, immutable proof and minimized CSV',async()=>{
  const {s,row,send,f,query}=fixture();const requestId=randomUUID(),body={filters:f,confirmed:true,requestId};
  for(const invalid of [{...body,confirmed:false},{...body,actor:'untrusted'},{...body,filters:{...f,limit:'500'}},{...body,requestId:'bad'}])assert.equal((await send(invalid)).status,400);
  assert.equal((await send(body,{origin:'https://different.invalid'})).status,403);
  s.preview=true;assert.equal((await send(body)).status,403);assert.equal((await (await query()).json()).canExport,false);s.preview=false;
  s.viewer.permissions=['audit.view'];assert.equal((await send(body)).status,403);s.viewer.permissions.push('audit.export');
  s.row={...row,requestId,exportId:'access:15'};const result=await send(body);assert.equal(result.status,200);assert.match(result.headers.get('content-type'),/text\/csv/);assert.equal(result.headers.get('x-audit-export-id'),'access:15');
  const csv=await result.text();assert.ok(csv.includes('inquiry.updated'));assert.ok(!/PRIVATE|1602|private.invalid/.test(csv));assert.equal(s.calls.at(-1).args.p_request,requestId);
  s.row={...s.row,requestId:randomUUID()};assert.equal((await send(body)).status,503);
  for(const [code,status] of [['40001',409],['54000',413],['28000',401],['42501',403],['55000',503]]){s.error={code};assert.equal((await send(body)).status,status);}
});
test('Dhaka date boundary, CSV formula neutralization and permission-aware navigation',async()=>{
  const {load,item,f,s}=fixture();const q=load('lib/audit-center/filters').auditFilters(new URLSearchParams({role:'master_admin'}),false,new Date('2026-11-23T18:01:00Z'));
  assert.equal(q.to,'2026-11-24');assert.equal(q.from,'2026-10-26');
  const opaque='ঢাকা Agency';const filter=load('lib/audit-center/filters').auditFilters(new URLSearchParams({...f,agency:opaque}));assert.equal(filter.agency,opaque);
  const data=load('lib/audit-center/csv').auditCsv([{...item,source:' =1+1',action:'a,"b"'}]);assert.ok(data.includes('"\' =1+1"'));assert.ok(data.includes('"a,""b"""'));
  s.viewer.permissions=['audit.view'];const event=load('lib/audit-center/presentation').auditEvent(item,f,s.viewer);assert.equal(event.recordHref,null);
});
