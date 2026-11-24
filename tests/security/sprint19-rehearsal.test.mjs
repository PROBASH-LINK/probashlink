import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {makeAccessSQL,rehearse} from '../../scripts/sprint19/rehearse.mjs';

const base=new URL('../../',import.meta.url);
const document=async file=>JSON.parse(await readFile(new URL('handoff/batch-02-sprint-19/'+file,base),'utf8'));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');

test('Sprint 19 approval manifest pins exact forward and rollback artifacts, dependency order and the reviewed API recovery package',async()=>{
 const [plan,contracts]=await Promise.all([document('manifest-forward.json'),document('rpc-contracts.json')]);
 const seen=new Set();
 for(const file of plan.orderedSprint11To18){
  assert.equal(sha(await readFile(new URL(file.path,base))),file.sha256,file.path);
  assert.equal(sha(await readFile(new URL(file.rollback.path,base))),file.rollback.sha256,file.rollback.path);
  for(const predecessor of file.dependsOn)assert.ok(seen.has(predecessor));
  seen.add(file.path.split('/').pop().split('_')[0]);
 }
 assert.equal(seen.size,15);
 for(const item of plan.separatelyReviewedBatch01Packages)assert.equal(sha(await readFile(new URL(item.path,base))),item.sha256);
 assert.equal(contracts.perRpc.length,39);
 for(const r of contracts.perRpc){
   assert.ok(r.sourceOrders.length&&r.rollbackRefs.length&&r.sourceScope.length>15);
   assert.match(r.definition_sha256,/^[a-f0-9]{64}$/);
   assert.deepEqual([r.anon,r.authenticated,r.service_role,r.public_execute],[false,true,false,false]);
   assert.equal(r.search_path,'search_path=""');
 }
 for(const [file,open] of [['disable-reviewed-api.sql',false],['restore-reviewed-api.sql',true]]){
   assert.equal(await readFile(new URL('scripts/sprint19/'+file,base),'utf8'),makeAccessSQL(contracts.perRpc,open));
 }
});

test('isolated native PostgreSQL installs full candidate, restores all 39 access contracts and preserves history during reverse rehearsal',{
 skip:!(process.env.PROBASH_TEST_PG_BIN&&process.env.PROBASH_TEST_PG_CLIENT)&&'Provide the local native PostgreSQL binaries and client',
},async()=>{
 const result=await rehearse();
 const expectedStages=(await document('manifest-forward.json')).orderedSprint11To18.map(f=>({name:f.path.split('/').pop(),expected:f.postMigrationCatalog,closed:f.quiescedCatalog,rpcCount:f.publicRpcCount}));
 assert.deepEqual(result.stages,expectedStages);
 assert.equal(result.forward.length,15);assert.equal(result.quiesced,39);assert.equal(result.restored,39);
 assert.equal(result.structuralClone.filter(x=>x.status==='applied').length,15);
 assert.equal(result.naiveReplay.sqlstate,'42710');
 assert.ok(result.protectedRows['app_private.s11_audit']>0&&result.protectedRows['app_private.s15_posted_requests']>0&&result.protectedRows['app_private.s18_history']>0);
});

test('Central postgres/public defaults preserve each recognized stage; missing upstream contracts block native work', {
 skip:!(process.env.PROBASH_TEST_PG_BIN&&process.env.PROBASH_TEST_PG_CLIENT)&&'Provide approved native PostgreSQL binaries and driver',
},async()=>{
 const provider=await rehearse({providerDefaults:true});
 const manifest=(await document('manifest-forward.json')).orderedSprint11To18;
 assert.deepEqual(provider.stages.map(s=>[s.rpcCount,s.expected,s.closed]),manifest.map(s=>[s.publicRpcCount,s.postMigrationCatalog,s.quiescedCatalog]));
 const shape=await rehearse({providerDefaults:true,missingNative:true});
 assert.ok(shape.compiled.length===15&&shape.compiled.every(s=>s.compiled));
 for(const name of ['central tasks','agency tasks','operations tasks','marketing inquiries','workflow inquiry picker']){
  assert.equal(shape.runtime.find(r=>r.label===name)?.state,'unavailable');
 }
 assert.equal(shape.runtime.find(r=>r.label==='marketing leads')?.state,'available');
 const write=shape.runtime.find(r=>r.label==='operations task update');
 assert.ok(write.positiveControl&&write.blockedSqlstate==='42P01');
});
