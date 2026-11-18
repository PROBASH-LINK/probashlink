import 'server-only';
import {ownerPilotOrigin} from '@/lib/security/owner-pilot';
import {companyBusinessService} from '@/lib/companies/business-service';
import {companyBusinessData} from '@/lib/companies/business-data';
import {companyMerchant} from './company-merchant';
import {requirePermission,AccessError} from '@/lib/security/access';
import {requireCompanyAccess} from '@/lib/companies/access';
import {isCompanyId,isIsolatedCompanyId,type CompanyId} from '@/lib/companies/catalog';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {merchantRequest,paymentUrl,verifiedPayment,PaymentProviderError,checkoutDefinitelyRejected,type CheckoutBinding} from './provider';
import {serviceHref,validRequestId} from './model';

export function requirePaidServicesEnabled(){if(process.env.PAID_SERVICES_ENABLED!=='true'||previewRuntime(process.env)||process.env.VERCEL_ENV==='preview')throw new AccessError(503,'PAID_SERVICES_SETUP_PENDING');}
export async function paidServiceAccess(company:unknown,request:Request){
  if(!isCompanyId(company))throw new AccessError(400,'INVALID_COMPANY');
  // AYMAN has independent finance and no legacy requests or shared merchant.
  if(company==='ayman')throw new AccessError(409,'AYMAN_FINANCE_REQUIRED');
  requirePaidServicesEnabled();
  const actor=isIsolatedCompanyId(company)?await requireCompanyAccess(company,request):await requirePermission('portal.management',request);
  const business='companyRole' in actor?await companyBusinessData(actor,request):{client:actor.supabase,origin:ownerPilotOrigin};
  const {client,origin}=business;
  const {data,error}=await client.rpc('app_paid_service_context',{p_company:company});
  if(error||data?.company!==company||!['Staff','HR','Admin','Operations'].includes(data.role))throw new AccessError(error?.code==='42501'?403:503,'PAID_SERVICE_ACCESS_UNAVAILABLE');
  return {user:actor.user,client,origin,company,request,profile:{role:data.role as 'Staff'|'HR'|'Admin'|'Operations',name:String(data.name),username:String(data.username)}};
}
export type PaidActor=Awaited<ReturnType<typeof paidServiceAccess>>;
export async function paidRpc(actor:PaidActor,name:string,input:Record<string,unknown>={}){
  const {data,error}=await actor.client.rpc(name,{...input,p_company:actor.company});
  if(error)throw new AccessError(error.code==='42501'?403:error.code==='22023'?400:error.code==='PT409'?409:503,error.code==='42501'?'PAID_SERVICE_ACCESS_DENIED':error.code==='PT409'?'SERVICE_REQUEST_CHANGED':error.code==='22023'?'INVALID_SERVICE_INPUT':'PAID_SERVICE_UNAVAILABLE');
  return data;
}
export async function createCheckout(actor:PaidActor,id:string){
  const {key,origin:paymentOrigin}=await companyMerchant(actor.company,'paid_services');
  const settlement=companyBusinessService(actor.company,true);
  if(!actor.user.email)throw new AccessError(400,'PAYMENT_EMAIL_REQUIRED');
  const origin=process.env.APP_ORIGIN;if(!origin)throw new AccessError(503,'APP_ORIGIN_NOT_CONFIGURED');
  const returnUrl=new URL(serviceHref(actor.company),origin);returnUrl.searchParams.set('request_id',id);
  // Persist the claim BEFORE contacting the provider. Unknown results cannot
  // create another checkout on retry; the operator must reconcile them first.
  const claim=await paidRpc(actor,'app_paid_service_checkout_claim',{p_request_id:id});
  if(claim.payment_url)return {payment_url:paymentUrl(claim.payment_url,paymentOrigin),payment_origin:paymentOrigin};
  if(claim.state!=='claimed'||!validRequestId(claim.nonce)||!Number.isSafeInteger(claim.amount)||claim.amount<=0)throw new AccessError(409,'CHECKOUT_RECONCILIATION_REQUIRED');
  let stage:'provider'|'save-link'='provider';
  try{
    const value=await merchantRequest('checkout-v2',key,{full_name:actor.profile.name,email:actor.user.email,amount:String(claim.amount),metadata:{request_id:id,company:actor.company,checkout_nonce:claim.nonce},return_type:'GET',redirect_url:returnUrl.href,cancel_url:returnUrl.href},fetch,paymentOrigin);
    const v=value as {status?:unknown;payment_url?:unknown};if(v?.status!==true)throw new PaymentProviderError(v?.status===false?'PAYMENT_PROVIDER_REJECTED':'INVALID_PROVIDER_RESPONSE');
    const url=paymentUrl(v.payment_url,paymentOrigin);
    stage='save-link';
    const fresh=await paidServiceAccess(actor.company,actor.request);
    if(fresh.user.id!==actor.user.id)throw new AccessError(403,'PAID_SERVICE_ACCESS_DENIED');
    await paidRpc(fresh,actor.company==='alislah'?'app_paid_service_checkout_ready':'app_paid_service_checkout_ready_bound',{p_request_id:id,p_nonce:claim.nonce,p_url:url});return {payment_url:url,payment_origin:paymentOrigin};
  }catch(error){
    const code=error instanceof PaymentProviderError?error.code:stage==='save-link'?'CHECKOUT_LINK_SAVE_FAILED':'CHECKOUT_RESPONSE_UNRECOGNIZED';
    console.error('PAID_SERVICES_CHECKOUT_FAILED',{stage,code,httpStatus:error instanceof PaymentProviderError?error.httpStatus:null});
    if(stage==='provider'&&checkoutDefinitelyRejected(error)){
      try{
        // Recheck session and tenant access before releasing the exact claim.
        const fresh=await paidServiceAccess(actor.company,actor.request);
        if(fresh.user.id!==actor.user.id)throw new AccessError(403,'PAID_SERVICE_ACCESS_DENIED');
        await paidRpc(fresh,'app_paid_service_payment_binding',{p_request_id:id});
        const {data,error:recoveryError}=await settlement.rpc('app_paid_service_checkout_rejected',{p_company:actor.company,p_request_id:id,p_nonce:claim.nonce,p_actor:actor.user.id,p_reason:'confirmed_provider_rejection'});
        if(recoveryError||data!==true)throw Error('REJECTED_CHECKOUT_RECOVERY_FAILED');
      }catch{
        console.error('PAID_SERVICES_REJECTED_CHECKOUT_RECOVERY_FAILED');
        throw new AccessError(503,'CHECKOUT_RECONCILIATION_REQUIRED');
      }
      throw new AccessError(503,code==='PAYMENT_PROVIDER_ACCESS_DENIED'?'PAYMENT_PROVIDER_ACCESS_DENIED':'PAYMENT_CHECKOUT_REJECTED');
    }
    throw new AccessError(503,error instanceof PaymentProviderError&&error.code==='PAYMENT_PROVIDER_ACCESS_DENIED'?'PAYMENT_PROVIDER_ACCESS_DENIED':'CHECKOUT_RECONCILIATION_REQUIRED');
  }
}
export async function verifyCheckout(actor:PaidActor,id:string,invoiceId:string){
  if(!/^[A-Za-z0-9_-]{5,200}$/.test(invoiceId))throw new AccessError(400,'INVALID_PAYMENT_INVOICE');
  const {key,origin:paymentOrigin}=await companyMerchant(actor.company,'paid_services');
  const settlement=companyBusinessService(actor.company,true);
  const record=await paidRpc(actor,'app_paid_service_payment_binding',{p_request_id:id});
  const binding:CheckoutBinding={id,company:actor.company,nonce:record.nonce,amount:Number(record.amount)};
  if(!validRequestId(binding.nonce))throw new AccessError(409,'NO_PAYMENT_CHECKOUT');
  let payment;
  try{payment=verifiedPayment(await merchantRequest('verify-payment',key,{invoice_id:invoiceId},fetch,paymentOrigin),binding,invoiceId);}catch(error){
    console.error('PAID_SERVICES_VERIFY_FAILED',{code:error instanceof PaymentProviderError?error.code:'PAYMENT_PROOF_NOT_VALID',httpStatus:error instanceof PaymentProviderError?error.httpStatus:null});
    throw new AccessError(503,error instanceof PaymentProviderError&&error.code==='PAYMENT_PROVIDER_ACCESS_DENIED'?'PAYMENT_PROVIDER_ACCESS_DENIED':'PAYMENT_VERIFICATION_FAILED');
  }
  // Recheck current membership/session after the provider round-trip.
  const fresh=await paidServiceAccess(actor.company,actor.request);
  if(fresh.user.id!==actor.user.id)throw new AccessError(403,'PAID_SERVICE_ACCESS_DENIED');
  const current=await paidRpc(fresh,'app_paid_service_payment_binding',{p_request_id:id});
  if(current.nonce!==binding.nonce||Number(current.amount)!==binding.amount)throw new AccessError(409,'SERVICE_REQUEST_CHANGED');
  if(!payment.completed){await paidRpc(fresh,'app_paid_service_payment_pending',{p_request_id:id,p_invoice_id:invoiceId});return {completed:false};}
  const {data,error}=await settlement.rpc('app_paid_service_settle',{p_company:actor.company,p_request_id:id,p_nonce:binding.nonce,p_actor:actor.user.id,p_payment:payment});
  if(error)throw new AccessError(error.code==='PT409'?409:503,'PAYMENT_SETTLEMENT_UNAVAILABLE');
  return {completed:true,request:data};
}
export function paidCompany(request:Request):CompanyId {const value=new URL(request.url).searchParams.get('company');if(!isCompanyId(value))throw new AccessError(400,'INVALID_COMPANY');return value;}
