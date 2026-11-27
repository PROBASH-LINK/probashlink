import assert from 'node:assert/strict';
import test from 'node:test';
import {parseBoard,parseMatrix,parsePassport,parseProvision,parseQueue,parseRegistry,parseStageUpdate,primaryStageAction,secondaryStageActions,WorkflowContractError} from '../../src/lib/workflow-engine/contracts.ts';
import {sampleBoard,sampleMatrix,samplePassport,sampleProvisionedAgency,sampleQueue,sampleRegistry,sampleUserId} from '../../src/lib/workflow-engine/sample-data.ts';

// The board trusts nothing it did not verify: every RPC answer passes a parser that fails closed, and the labelled
// sample preview must satisfy the same parsers as the live engine so the two can never drift apart.

test('the sample preview satisfies the live contracts',()=>{
 const registry=parseRegistry(sampleRegistry());
 assert.equal(registry.master,true);assert.equal(registry.userId,sampleUserId);
 assert.deepEqual(registry.catalog.map(c=>c.key),['medical','takamul','police','mofa','okala','visa','manpower','ticket']);
 assert.deepEqual(registry.agencies.map(a=>a.id),['alislah','srp','thawabet','mahmuda','ayman']);
 const matrix=parseMatrix(sampleMatrix());
 assert.equal(matrix.context.company,'all');
 const alislah=matrix.agencies.find(a=>a.id==='alislah');
 assert.equal(alislah.counts.mofa.open,alislah.counts.mofa.pending+alislah.counts.mofa.scheduled+alislah.counts.mofa.inProgress);
 assert.deepEqual(alislah.legacyFeeStages,['medical','takamul','manpower']);
 assert.equal(parseBoard(sampleBoard('thawabet'),'thawabet').agency.passports,0,'the other agencies start from zero');
 assert.equal(sampleBoard('ghost'),null);
 const queue=parseQueue(sampleQueue('alislah','mofa'),'alislah','mofa');
 assert.ok(queue.items.every(i=>['pending','scheduled','in_progress'].includes(i.status)),'the default queue is the open work');
 assert.ok(queue.items.some(i=>i.overdue),'a passed appointment is marked');
 assert.equal(parseQueue(sampleQueue('alislah','mofa',{status:'done'}),'alislah','mofa').items.length,1);
 assert.equal(parseQueue(sampleQueue('alislah','mofa',{search:'SAMPLE-0005'}),'alislah','mofa').items.length,1);
 assert.equal(parseQueue(sampleQueue('srp','mofa'),'srp','mofa').items.length,0);
 const detail=parsePassport(samplePassport('alislah',queue.items[0].passportId),'alislah');
 assert.equal(detail.stages.length,8);assert.ok(detail.events.length>=8);
 assert.equal(samplePassport('srp',queue.items[0].passportId),null,'a sample passport belongs to one agency');
 const added=sampleProvisionedAgency(registry.agencies,{slug:'demo-agency',name:'Demo Agency'});
 assert.equal(added.position,6);assert.deepEqual(added.ratesMissing,['medical','takamul','manpower']);
 parseRegistry({...sampleRegistry(),agencies:[...registry.agencies,added]});
});

test('tampered or foreign answers are refused',()=>{
 const registry=sampleRegistry();
 const broken=(mutate)=>{const copy=JSON.parse(JSON.stringify(registry));mutate(copy);return copy;};
 assert.throws(()=>parseRegistry(broken(r=>{r.agencies[0].id='All Agencies';})),WorkflowContractError);
 assert.throws(()=>parseRegistry(broken(r=>{r.agencies[0].accessState='open';})),WorkflowContractError);
 assert.throws(()=>parseRegistry(broken(r=>{r.agencies[0].counts.mofa.open=-1;})),WorkflowContractError);
 assert.throws(()=>parseRegistry(broken(r=>{r.agencies[0].brandColor='red';})),WorkflowContractError);
 assert.throws(()=>parseRegistry(broken(r=>{r.catalog[0].kind='free';})),WorkflowContractError);
 assert.throws(()=>parseRegistry(broken(r=>{r.userId='not-a-uuid';})),WorkflowContractError);
 assert.throws(()=>parseBoard(sampleBoard('alislah'),'thawabet'),WorkflowContractError,'a board for another agency is not accepted');
 assert.throws(()=>parseQueue(sampleQueue('alislah','mofa'),'alislah','visa'),WorkflowContractError,'a queue for another stage is not accepted');
 assert.throws(()=>parseMatrix({...sampleMatrix(),context:{...sampleMatrix().context,master:false}}),WorkflowContractError);
 assert.throws(()=>parseStageUpdate({ok:false}),WorkflowContractError);
 assert.throws(()=>parseProvision({ok:true,created:true,agency:{id:'x'}}),WorkflowContractError);
 assert.throws(()=>parseQueue({...sampleQueue('alislah','mofa'),items:[{stateId:1}]},'alislah','mofa'),WorkflowContractError);
});

test('one accent action per status, and only for processing stages',()=>{
 assert.deepEqual(primaryStageAction('pending','processing').next,'in_progress');
 assert.deepEqual(primaryStageAction('scheduled','processing').next,'done');
 assert.deepEqual(primaryStageAction('in_progress','processing').next,'done');
 assert.deepEqual(primaryStageAction('failed','processing').next,'in_progress');
 assert.deepEqual(primaryStageAction('not_applicable','processing').next,'pending');
 assert.equal(primaryStageAction('done','processing'),null,'done has no accent action; reopening needs a note from the menu');
 assert.equal(primaryStageAction('pending','paid_service'),null,'paid stages move from the service page or the legacy page');
 assert.deepEqual(secondaryStageActions('pending','paid_service'),[]);
 assert.ok(secondaryStageActions('done','processing').every(a=>a.needsNote),'every move away from done says why');
 assert.ok(secondaryStageActions('scheduled','processing').some(a=>a.next==='pending'&&a.needsNote),'cancelling a date says why');
 // Every secondary action is a transition the database allows (central_services_private.stage_transition_allowed).
 const allowed={pending:['scheduled','in_progress','done','failed','not_applicable'],scheduled:['pending','scheduled','in_progress','done','failed','not_applicable'],in_progress:['scheduled','done','failed','not_applicable'],done:['in_progress','failed'],failed:['pending','scheduled','in_progress','not_applicable'],not_applicable:['pending']};
 for(const [from,targets] of Object.entries(allowed)){
  for(const action of [primaryStageAction(from,'processing'),...secondaryStageActions(from,'processing')].filter(Boolean))assert.ok(targets.includes(action.next),`${from} → ${action.next}`);
 }
});
