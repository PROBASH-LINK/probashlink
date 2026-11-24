import {AccessError} from '@/lib/security/access';
import {privateHeaders, readBody, readJson} from '@/lib/security/http';
import {isUuid} from '@/lib/security/policy';
import {validRequestKey} from '@/lib/medical/customer-order';
import {medicalFinanceStore} from '@/lib/medical/finance-store';
import {FinanceError, financeKinds, type FinanceKind, type FinanceProposal, type FinanceRole} from '@/lib/medical/finance-types';
import {activeFinanceOperator, financeActor, financeRequestHost, FinanceSessionError, fixturePaymentEvidence,
  operatorSession, startFinanceOperator, stopFinanceOperator, verifySandboxEvidence} from '@/lib/medical/finance-session';

export const dynamic='force-dynamic';
export const runtime='nodejs';

function json(value:unknown,status=200,setCookie?:string) {
  const headers=new Headers(privateHeaders);
  if(setCookie)headers.set('Set-Cookie',setCookie);
  if(status===429)headers.set('Retry-After','60');
  return Response.json(value,{status,headers});
}
function failure(error:unknown) {
  if(error instanceof FinanceError || error instanceof FinanceSessionError || error instanceof AccessError)
    return json({error:error.code.toLowerCase()},error.status);
  return json({error:'preview_unavailable'},503);
}
function invalid():never{throw new FinanceSessionError(400,'invalid_input');}
function fields(obj:Record<string,unknown>,...allowed:string[]) {
  if(Object.keys(obj).length!==allowed.length || !allowed.every(k=>Object.hasOwn(obj,k)))invalid();
}
function ref(value:unknown,prefix:string){
  if(typeof value!=='string'||!value.startsWith(prefix)||!isUuid(value.slice(prefix.length)))invalid();
  return value;
}
function key(value:unknown){if(!validRequestKey(value))invalid();return value;}
function proposal(value:unknown):FinanceProposal{
  if(!value||typeof value!=='object'||Array.isArray(value))invalid();
  const input=value as Record<string,unknown>;
  fields(input,'orderId','kind','amountMinor','reason',...(Object.hasOwn(input,'reference')?['reference']:[]));
  if(!financeKinds.includes(input.kind as FinanceKind)||typeof input.amountMinor!=='number'||!Number.isSafeInteger(input.amountMinor)||
    typeof input.reason!=='string'||!/^[a-z][a-z0-9_]{2,63}$/.test(input.reason)||
    (Object.hasOwn(input,'reference')&&(typeof input.reference!=='string'||input.reference.length>96)))invalid();
  return {orderId:ref(input.orderId,'MED-'),kind:input.kind as FinanceKind,amountMinor:input.amountMinor,reason:input.reason,
    ...(typeof input.reference==='string'?{reference:input.reference}:{})};
}
const roles:readonly FinanceRole[]=['customer','partner','manager','master','maker','checker','poster'];
export async function GET(request:Request){
  try{
    financeRequestHost(request);
    const query=new URL(request.url).searchParams;
    if(query.size!==1||!query.has('view'))invalid();
    const view=query.get('view');
    if(view==='session')return json({role:operatorSession(request)});
    if(!roles.includes(view as FinanceRole))invalid();
    const actor=financeActor(request,view as FinanceRole);
    return json(medicalFinanceStore().view(actor));
  }catch(error){return failure(error);}
}
export async function POST(request:Request){
  try{
    financeRequestHost(request);
    if(new URL(request.url).search)invalid();
    const signed=request.headers.has('x-pl-sandbox-signature')||request.headers.has('x-pl-sandbox-timestamp');
    if(signed){
      if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')
        throw new FinanceSessionError(415,'json_required');
      const evidence=verifySandboxEvidence(await readBody(request,4096),request.headers.get('x-pl-sandbox-timestamp'),request.headers.get('x-pl-sandbox-signature'));
      return json({receipt:medicalFinanceStore().capturePayment(evidence)});
    }
    const body=await readJson(request,4096);
    switch(body.action){
      case 'operator':{
        fields(body,'action','code');
        const grant=startFinanceOperator(request,body.code);
        return json({role:grant.role},200,grant.setCookie);
      }
      case 'end':{
        fields(body,'action');
        return json({role:null},200,stopFinanceOperator(request));
      }
      case 'open_payment':{
        fields(body,'action','orderId','idempotencyKey');
        const customer=financeActor(request,'customer');
        const intent=medicalFinanceStore().openPayment(customer,ref(body.orderId,'MED-'),key(body.idempotencyKey));
        return json({intent:{id:intent.id,orderId:intent.orderId,amountMinor:intent.amountMinor,currency:intent.currency}});
      }
      case 'simulate_payment':{
        fields(body,'action','intentId');
        const customer=financeActor(request,'customer'),store=medicalFinanceStore();
        const current=store.getPaymentIntent(customer,ref(body.intentId,'INTENT-'));
        return json({receipt:store.capturePayment(fixturePaymentEvidence(current))});
      }
      case 'propose':{
        fields(body,'action','input','idempotencyKey');
        const maker=financeActor(request,'maker');
        return json({request:medicalFinanceStore().propose(maker,proposal(body.input),key(body.idempotencyKey))});
      }
      case 'decide':{
        fields(body,'action','requestId','decision','idempotencyKey');
        const decision=body.decision;
        if(decision!=='approve'&&decision!=='reject'&&decision!=='post')invalid();
        const actor=financeActor(request,decision==='post'?'poster':'checker');
        return json({request:medicalFinanceStore().decide(actor,ref(body.requestId,'FIN-'),decision,key(body.idempotencyKey),activeFinanceOperator)});
      }
      default:invalid();
    }
  }catch(error){return failure(error);}
}
