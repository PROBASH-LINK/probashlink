import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {isCompanyId} from '@/lib/companies/catalog';
import {getMedicalPayment,medicalPassportId,medicalPaymentConfiguration,medicalPaymentId,medicalPaymentRpc,requireMedicalPaymentActor,validatePayment} from '@/lib/medical-payments/server';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(request:Request){try{
 const q=new URL(request.url).searchParams,actor=await requireMedicalPaymentActor(q.get('company'),request);
 if(actor.company==='all'){
  const state=q.get('state'),rawCursor=q.get('cursor');let cursor:{createdAt:string;id:string}|null=null;
  if(state&&!['awaiting_proof','pending','completed'].includes(state))throw new AccessError(400,'INVALID_PAYMENT_INPUT');
  if(rawCursor){try{cursor=JSON.parse(rawCursor);if(!cursor||Object.keys(cursor).length!==2||typeof cursor.createdAt!=='string'||cursor.createdAt.length>40||!Number.isFinite(Date.parse(cursor.createdAt)))throw Error();medicalPaymentId(cursor.id);}catch{throw new AccessError(400,'INVALID_PAYMENT_INPUT');}}
  const result=await medicalPaymentRpc(actor,'app_medical_payment_list',{p_state:state,p_cursor:cursor});
  if(!result||!Array.isArray(result.payments))throw new AccessError(503,'INVALID_PAYMENT_RESPONSE');
  for(const p of result.payments){if(!isCompanyId(p.company))throw new AccessError(503,'INVALID_PAYMENT_RESPONSE');validatePayment(p,p.company);}
  return Response.json(result,{headers:privateHeaders});
 }
 if(!isCompanyId(actor.company))throw new AccessError(400,'INVALID_COMPANY');
 const configuration=medicalPaymentConfiguration(actor.company);
 if(q.get('action')==='config')return Response.json({configuration},{headers:privateHeaders});
 const paymentId=q.get('paymentId'),passportId=q.get('passportId');if(!paymentId&&!passportId)throw new AccessError(400,'INVALID_PAYMENT_INPUT');
 const payment=await getMedicalPayment(actor,paymentId?{paymentId:medicalPaymentId(paymentId)}:{passportId:medicalPassportId(passportId)});
 return Response.json({payment,configuration},{headers:privateHeaders});
}catch(error){return accessFailure(error);}}
export async function POST(request:Request){try{
 const v=await readJson(request,4096);const actor=await requireMedicalPaymentActor(v.company,request);if(!isCompanyId(actor.company))throw new AccessError(400,'INVALID_COMPANY');
 const requestId=medicalPaymentId(v.requestId);let payment:unknown;
 if(v.action==='create'){
  if(Object.keys(v).some(k=>!['action','company','requestId','passportId'].includes(k)))throw new AccessError(400,'INVALID_PAYMENT_INPUT');
  if(!medicalPaymentConfiguration(actor.company).enabled)throw new AccessError(409,'MEDICAL_PAYMENT_NOT_CONFIGURED');
  payment=await medicalPaymentRpc(actor,'app_medical_payment_create',{p_company:actor.company,p_passport_id:medicalPassportId(v.passportId),p_request_id:requestId});
 }else if(v.action==='complete'){
  if(!actor.master)throw new AccessError(403,'MASTER_ACCESS_DENIED');
  if(Object.keys(v).some(k=>!['action','company','requestId','paymentId','expectedRevision'].includes(k))||!Number.isSafeInteger(v.expectedRevision)||Number(v.expectedRevision)<1)throw new AccessError(400,'INVALID_PAYMENT_INPUT');
  payment=await medicalPaymentRpc(actor,'app_medical_payment_complete',{p_company:actor.company,p_payment_id:medicalPaymentId(v.paymentId),p_request_id:requestId,p_expected_revision:v.expectedRevision});
 }else throw new AccessError(400,'INVALID_PAYMENT_INPUT');
 return Response.json({payment:validatePayment(payment,actor.company),configuration:medicalPaymentConfiguration(actor.company)},{headers:privateHeaders});
}catch(error){return accessFailure(error);}}
