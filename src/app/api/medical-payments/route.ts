import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {isCompanyId} from '@/lib/companies/catalog';
import {masterMedicalList,medicalListCursor} from '@/lib/medical-payments/master-list';
import {getMedicalPayment,medicalPassportId,medicalPaymentConfiguration,medicalPaymentId,medicalPaymentRpc,requireMedicalPaymentActor,validatePayment} from '@/lib/medical-payments/server';
import {passportReaderLocalPreview} from '@/lib/passport-reader/local-preview';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(request:Request){try{
 const q=new URL(request.url).searchParams,company=q.get('company');
 if(company==='all'){
  const state=q.get('state');
  if(state!==null&&!['awaiting_proof','pending','completed'].includes(state))throw new AccessError(400,'INVALID_PAYMENT_INPUT');
  const page=await masterMedicalList(request,state,medicalListCursor(q.get('cursor')));
  return Response.json(page,{headers:privateHeaders});
 }
 // Local preview of the passport wizard (owner, 27 Nov 2026): payments stay off, so a saved registration ends at "saved".
 if(q.get('action')==='config'&&isCompanyId(company)&&passportReaderLocalPreview(request.headers.get('host')))return Response.json({configuration:{...medicalPaymentConfiguration(company),enabled:false}},{headers:privateHeaders});
 const actor=await requireMedicalPaymentActor(company,request);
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
