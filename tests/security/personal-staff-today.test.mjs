import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import {createJiti} from 'jiti';
const jiti = createJiti(import.meta.url, {alias:{'@':path.resolve('src')}});
const {loadStaffSnapshot, parseStaffSnapshot, staffIdentity} = await jiti.import('../../src/components/staff-dashboard/data.ts');
const options={filter:'all',query:'',page:0}, today='2026-11-20';
const profile={name:'Shared Display',username:'verified-binding',role:'Staff',id:84};
const fixtures=[
 {id:1,status:'New',next_followup_date:'2026-11-18'},
 {id:2,status:'Contacted',next_followup_date:today},
 {id:3,status:'Verified',next_followup_date:null}
].map(row=>({...row,name:'Synthetic '+row.id,assigned_to:profile.username,created_at:'2026-11-01T12:00:00Z'}));
for (const company of ['alislah','thawabet','srp','mahmuda','ayman']) {
 test(company+' personal Today counts only authorized rows and selects the real Verified filter',async(ctx)=>{
  const endpoint=company==='alislah'?'/api/lead-center':'/api/companies/'+company+'/read-model';
  const calls=[];
  ctx.mock.method(globalThis,'fetch',async(input,init)=>{
   const url=new URL(input,'http://localhost');
   assert.equal(url.pathname,endpoint);assert.equal(init.credentials,'same-origin');assert.equal(init.cache,'no-store');
   assert.equal(url.searchParams.get('view'),company==='alislah'?'inbox':'lead-inbox');
   const verify=url.searchParams.get('lead_status')==='Verified';
   const status=url.searchParams.get('status');
   calls.push(verify?'verified':status);
   const rows=fixtures.filter(row=>verify?row.status==='Verified':status==='overdue'?row.id===1:status==='today'?row.id===2:true);
   return Response.json({...(company==='alislah'?{}:{company}),page:0,total:rows.length,rows,today});
  });
  const result=await loadStaffSnapshot(company,profile,options,new AbortController().signal);
  assert.deepEqual(result.metrics.map(v=>[v.id,v.value]),[['assigned',3],['today',1],['overdue',1],['verified',1]]);
  assert.deepEqual(calls.sort(),['all','overdue','today','verified']);
 });
 test(company+' rechecks owner aliases and discards records from another workspace',()=>{
  const payload={company,today,total:1,page:0,rows:[{...fixtures[0],assigned_to:profile.name}]};
  if(company==='alislah')assert.equal(parseStaffSnapshot(payload,company,profile,options).tasks.length,1);
  else assert.throws(()=>parseStaffSnapshot(payload,company,profile,options),/UNVERIFIED/);
  assert.throws(()=>parseStaffSnapshot({...payload,company:company==='alislah'?'srp':'alislah'},company,profile,options),/UNVERIFIED/);
  assert.notEqual(staffIdentity(company,profile,'one'),staffIdentity(company,profile,'two'));
 });
}
test('upstream returning a different status for the verified-only count fails closed',async(ctx)=>{
 ctx.mock.method(globalThis,'fetch',async input=>{
  const q=new URL(input,'http://localhost').searchParams;
  const rows=q.get('status')==='all'?[fixtures[0]]:[];
  return Response.json({company:'srp',rows,page:0,total:rows.length,today});
 });
 await assert.rejects(loadStaffSnapshot('srp',profile,options,new AbortController().signal),/UNVERIFIED/);
});
test('a recorded office visit keeps its own appointment date and follow-up date',()=>{
 const row={...fixtures[1],status:'Will Visit Office',visit_date:'2026-11-24'};
 const snapshot=parseStaffSnapshot({company:'srp',today,total:1,page:0,rows:[row]},'srp',profile,options);
 assert.equal(snapshot.tasks[0].kind,'appointment');
 assert.equal(snapshot.tasks[0].visitDate,'2026-11-24');
 assert.equal(snapshot.tasks[0].dueDate,today);
});
