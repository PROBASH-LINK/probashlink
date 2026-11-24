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
  const viewer={userId:actor,role:'agency_admin',agencyId:agency,platformMaster:false,permissions:['workflow.approve','finance.payment.verify','staff.task.edit','staff.task.assign','staff.task.view']};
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
  const {GET,POST}=load('app/api/workflow-center/route');
  const f={role:viewer.role,agency};
  const get=(q=new URLSearchParams(f),headers={})=>GET(new Request(origin+'/api/workflow-center?'+q,{headers}));
  const post=(body,headers={})=>POST(new Request(origin+'/api/workflow-center',{method:'POST',headers:{origin,'content-type':'application/json',...headers},body:JSON.stringify(body)}));
  const id=randomUUID(),at='2030-02-17T12:00:00Z',item={id,module:'internal',agencyId:agency,recordId:null,taskCode:'review',status:'assigned',version:1,
    assigneeId:actor,creatorId:actor,assigneeRole:viewer.role,submittedBy:null,verifiedBy:null,decidedBy:null,priority:'high',
    dueAt:null,receipt:null,createdAt:at,updatedAt:at,actions:['start'],sourceState:'internal',escalated:false,privatePayload:'NEVER_RETURN'};
  const row={role:viewer.role,agencyId:agency,userId:actor,asOf:at,view:'tasks',state:'available',total:1,hasMore:false,items:[item],
    summary:{total:1,mine:1,pending:0,overdue:0,completed:0},canAssign:true,createModules:['internal']};s.row=row;
  const body={role:viewer.role,agency,expectedUserId:actor,command:{action:'start',id,version:1,confirmed:true,requestId:randomUUID()}};
  return {s,f,get,post,body,id,row,item};
}
test('workflow reads enforce current agency, minimize output and disable actions during preview',async()=>{
  const {s,f,get,row,item}=fixture();
  for(const q of [{page:'-1'},{view:'arbitrary'},{assignee:'bad'},{agency:'foreign',page:'00'},{staffId:actor}])
    assert.equal((await get(new URLSearchParams({...f,...q}))).status,400);
  assert.equal((await get(new URLSearchParams({...f,agency:'mahmuda'}))).status,403);
  assert.equal((await get(undefined,{'sec-fetch-site':'cross-site'})).status,403);
  assert.equal(s.calls.length,0);
  const result=await get();assert.equal(result.status,200);assert.match(result.headers.get('cache-control'),/no-store/);
  assert.ok(!(await result.text()).includes('NEVER_RETURN'));
  for(const dirty of [{agencyId:'mahmuda'},{userId:randomUUID()},{items:[{...item,agencyId:'mahmuda'}]},{state:'empty'}]){
    s.row={...row,...dirty};assert.equal((await get()).status,503);
  }
  s.row=row;s.preview=true;const preview=await (await get()).json();
  assert.equal(preview.writesEnabled,false);assert.deepEqual(preview.items[0].actions,[]);assert.deepEqual(preview.createModules,[]);
});
test('workflow command requires same origin, binding, active permissions, explicit confirmation and a minimized receipt',async()=>{
  const {s,post,body,id}=fixture();
  const alter=changes=>({...body,command:{...body.command,...changes}});
  for(const changes of [{confirmed:false},{version:0},{actorId:actor},{requestId:'unknown'},{reason:'other'}])assert.equal((await post(alter(changes))).status,400);
  assert.equal((await post({...body,expectedUserId:randomUUID()})).status,409);
  assert.equal((await post(body,{origin:'https://elsewhere.invalid'})).status,403);
  const create={action:'create',requestId:randomUUID(),confirmed:true,assigneeId:actor,assigneeRole:'agency_admin',module:'inquiry',recordId:'1',priority:'normal'};
  assert.equal((await post({...body,command:create})).status,400);
  assert.equal((await post({...body,agency:'mahmuda'})).status,403);
  s.preview=true;assert.equal((await post(body)).status,403);s.preview=false;
  s.viewer.permissions=['staff.task.view','finance.payment.verify'];assert.equal((await post(alter({action:'verify'}))).status,403);
  assert.equal(s.calls.length,0);
  s.viewer.permissions.push('staff.task.edit');s.row={ok:true,id,version:2,status:'in_progress',replayed:false,private:'secret'};
  assert.equal((await post({...body,command:{...create,sourceRevision:'a'.repeat(64)}})).status,200);
  const accepted=await post(body);assert.equal(accepted.status,200);assert.ok(!(await accepted.text()).includes('secret'));
  assert.equal(s.calls.at(-1).name,'s18_workflow_action');assert.equal(s.calls.at(-1).args.p_command.requestId,body.command.requestId);
  s.row={...s.row,id:randomUUID()};assert.equal((await post(body)).status,503);
  for(const [code,status] of [['42501',403],['28000',401],['40001',409],['23505',409],['PGRST202',503]]){
    s.error={code,message:'internal'};const r=await post(body);assert.equal(r.status,status);assert.ok(!(await r.text()).includes('internal'));
  }
});
test('reminder returns the verified unsent template draft and suppresses foreign scope and provider destination',async()=>{
  const {s,f,get,row,id}=fixture(),q=new URLSearchParams({...f,view:'reminders'});
  const draft={state:'draft',purpose:'requested_followup',language:'bn',templateStatus:'provider_confirmation_required'};
  const item={id:'a'.repeat(64),taskId:id,version:2,scope:'self',module:'inquiry',agencyId:agency,delivery:'internal',dueAt:null,
    recipientRole:f.role,status:'assigned',priority:'normal',kind:'overdue',metaBlocker:'template_confirmation_required',metaDraft:{...draft,destination:'OMIT'}};
  s.row={...row,view:'reminders',items:[item]};
  const response=await get(q);assert.equal(response.status,200);
  assert.deepEqual((await response.json()).items[0].metaDraft,draft);
  for(const patch of [{scope:'escalation'},{metaBlocker:'opted_out'},{recipientRole:'master_admin'},{delivery:'delivered'}]){
    s.row={...s.row,items:[{...item,...patch}]};assert.equal((await get(q)).status,503);
  }
});
