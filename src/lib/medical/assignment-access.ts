import 'server-only';
import {isUuid} from '../security/policy';
import {validRequestKey} from './customer-order';
import {assignmentStore} from './assignment-store';
import {AssignmentError,type PartnerAssignment} from './assignment-types';
import {requireAssignmentActor} from './partner-session';
import {requiredDocumentKinds,type DocumentKind} from './task';

function fields(body:Record<string,unknown>,expected:string[]) {
  if(Object.keys(body).length!==expected.length || expected.some(k=>!Object.hasOwn(body,k))) throw new AssignmentError('invalid_input');
}

function reference(value:unknown,prefix:'MED-'|'OFFER-'|'PARTNER-') {
  if(typeof value!=='string' || !value.startsWith(prefix) || !isUuid(value.slice(prefix.length))) throw new AssignmentError('invalid_input');
  return value;
}

// Allowlisted partner fields keep candidate rankings, internal history, financial
// records and clinical data out of the response. The store verifies the current
// assignment, partner identity and eligibility before returning contact details.
function partnerProjection(row:PartnerAssignment):PartnerAssignment {
  const {orderId,offerId,state,service,district,offeredAt,confirmBy,confirmedAt,taskDueAt,documents,payableRef}=row;
  const activeTask=Boolean(confirmedAt) && (state==='confirmed'||state==='in_progress');
  const contact=activeTask && row.contact ? {name:row.contact.name,mobile:row.contact.mobile} : null;
  return {orderId,offerId,state,service,district,offeredAt,confirmBy,confirmedAt,taskDueAt,contact,documents,payableRef};
}

export function assignmentView(request:Request,view:string|null) {
  if(view==='manager') {
    const actor=requireAssignmentActor(request,'manager');
    return assignmentStore().managerView(actor);
  }
  if(view==='partner') {
    const actor=requireAssignmentActor(request,'partner');
    return assignmentStore().partnerView(actor).map(partnerProjection);
  }
  throw new AssignmentError('invalid_input');
}

export function changeAssignment(request:Request,body:Record<string,unknown>) {
  const key=body.idempotencyKey;
  if(!validRequestKey(key)) throw new AssignmentError('invalid_input');
  if(body.action==='run'||body.action==='manual'||body.action==='retry') {
    const actor=requireAssignmentActor(request,'manager'),store=assignmentStore();
    switch(body.action) {
      case 'run':
        fields(body,['action','idempotencyKey']);
        return store.runWorker(actor,key);
      case 'manual':
        fields(body,['action','idempotencyKey','orderId','partnerId','reason']);
        if(body.reason!=='reviewed_eligible_partner') throw new AssignmentError('invalid_input');
        store.manualOffer(actor,reference(body.orderId,'MED-'),reference(body.partnerId,'PARTNER-'),body.reason,key); break;
      case 'retry':
        fields(body,['action','idempotencyKey','orderId','reason']);
        if(body.reason!=='verified_conditions_changed') throw new AssignmentError('invalid_input');
        store.retryException(actor,reference(body.orderId,'MED-'),body.reason,key); break;
    }
    return store.managerView(actor);
  }
  if(body.action!=='respond' && body.action!=='collect') throw new AssignmentError('invalid_input');
  const actor=requireAssignmentActor(request,'partner'),store=assignmentStore(),offerId=reference(body.offerId,'OFFER-');
  if(body.action==='respond'){
    fields(body,['action','idempotencyKey','offerId','decision','reason']);
    const {decision,reason}=body;
    if((decision==='confirm' && reason==='partner_confirmed') ||
       (decision==='decline' && (reason==='unavailable'||reason==='cannot_deliver'||reason==='capacity_changed')))
      return store.respond(actor,offerId,decision,reason,key).map(partnerProjection);
    throw new AssignmentError('invalid_input');
  }
  fields(body,['action','idempotencyKey','offerId','kind']);
  if(!requiredDocumentKinds.includes(body.kind as DocumentKind)) throw new AssignmentError('invalid_input');
  return store.collect(actor,offerId,body.kind as DocumentKind,key).map(partnerProjection);
}
