import 'server-only';
import {validRequestId} from '@/lib/paid-services/model';
import type {CompanyId} from '@/lib/companies/catalog';

// Server configuration only; no browser input and no other-company merchant fallback.
export function merchantOrigin():string {
 const raw=process.env.AYMAN_PAYMENT_ORIGIN;
 if(process.env.AYMAN_ONLINE_PAYMENTS_ENABLED!=='true'||!raw)throw new PaymentProviderError('PAYMENT_SETUP_PENDING');
 let url:URL;try{url=new URL(raw);}catch{throw new PaymentProviderError('PAYMENT_SETUP_PENDING');}
 if(url.protocol!=='https:'||url.username||url.password||url.port||url.pathname!=='/'||url.search||url.hash||!url.hostname.includes('.'))throw new PaymentProviderError('PAYMENT_SETUP_PENDING');
 return url.origin;
}
export class PaymentProviderError extends Error {
 constructor(public readonly code:string,public readonly httpStatus:number|null=null){super(code);this.name='PaymentProviderError';}
}
export function normalizePaymentKey(value:string){
 const key=value.trim();if(!key||/[\r\n]/.test(key))throw new PaymentProviderError('PAYMENT_SETUP_PENDING');return key;
}
export type CheckoutBinding={id:string;company:CompanyId;nonce:string;amount:number};
export function paymentUrl(value:unknown):string {
  if(typeof value!=='string')throw new PaymentProviderError('CHECKOUT_URL_MISSING');
  let url:URL;try{url=new URL(value);}catch{throw new PaymentProviderError('CHECKOUT_URL_INVALID');}
  if(url.origin!==merchantOrigin()||url.username||url.password||url.hash)throw new PaymentProviderError('CHECKOUT_URL_ORIGIN_INVALID');
  if(!/^\/(?:payment\/[A-Za-z0-9_-]{10,200}|checkout\/[A-Za-z0-9]{40})$/.test(url.pathname))throw new PaymentProviderError('CHECKOUT_URL_PATH_UNSUPPORTED');
  if(url.search)throw new PaymentProviderError('CHECKOUT_URL_QUERY_UNSUPPORTED');
  return url.href;
}
// An unfamiliar link in a successful response may already be a checkout.
export function checkoutDefinitelyRejected(error:unknown){
 return error instanceof PaymentProviderError&&['PAYMENT_PROVIDER_REJECTED','PAYMENT_PROVIDER_ACCESS_DENIED'].includes(error.code);
}
export function moneyMinor(value:unknown):number {
  if(typeof value!=='string'||!/^\d{1,9}(?:\.\d{1,2})?$/.test(value))throw Error('INVALID_PAYMENT_AMOUNT');
  const [whole,decimal='']=value.split('.');return Number(whole)*100+Number(decimal.padEnd(2,'0'));
}
export function verifiedPayment(value:unknown,binding:CheckoutBinding,invoiceId:string){
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('INVALID_VERIFICATION_RESPONSE');
  const v=value as Record<string,unknown>,m=v.metadata as Record<string,unknown>|null;
  if(!validRequestId(binding.id)||!validRequestId(binding.nonce)||!m||m.request_id!==binding.id||m.company!==binding.company||m.checkout_nonce!==binding.nonce||v.invoice_id!==invoiceId)throw Error('PAYMENT_BINDING_MISMATCH');
  if(moneyMinor(v.amount)!==binding.amount*100)throw Error('PAYMENT_AMOUNT_MISMATCH');
  if(!['COMPLETED','PENDING','ERROR'].includes(String(v.status)))throw Error('INVALID_PAYMENT_STATUS');
  if(v.status!=='COMPLETED')return {completed:false,status:v.status as 'PENDING'|'ERROR'};
  const charged=moneyMinor(v.charged_amount),fee=moneyMinor(v.fee);
  if(charged<binding.amount*100||charged<binding.amount*100+fee||typeof v.transaction_id!=='string'||!/^[A-Za-z0-9_.:-]{1,160}$/.test(v.transaction_id)||typeof v.payment_method!=='string'||!/^[A-Za-z0-9 _-]{1,80}$/.test(v.payment_method))throw Error('INVALID_COMPLETED_PAYMENT');
  return {completed:true,status:'COMPLETED' as const,invoice_id:invoiceId,transaction_id:v.transaction_id,payment_method:v.payment_method,amount:binding.amount,fee_minor:fee,charged_minor:charged};
}
export async function merchantRequest(path:'checkout-v2'|'verify-payment',key:string,body:Record<string,unknown>,transport:typeof fetch=fetch){
  const safeKey=normalizePaymentKey(key);
  let response:Response;
  try{response=await transport(`${merchantOrigin()}/api/${path}`,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json','RT-UDDOKTAPAY-API-KEY':safeKey},body:JSON.stringify(body),redirect:'error',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(20000)});}catch{throw new PaymentProviderError('PAYMENT_PROVIDER_RESULT_UNKNOWN');}
  if(!response.ok)throw new PaymentProviderError(response.status===401||response.status===403?'PAYMENT_PROVIDER_ACCESS_DENIED':response.status===400||response.status===422?'PAYMENT_PROVIDER_REJECTED':'PAYMENT_PROVIDER_UNAVAILABLE',response.status);
  const text=await response.text();if(text.length>32768)throw new PaymentProviderError('INVALID_PROVIDER_RESPONSE',response.status);
  try{return JSON.parse(text) as unknown;}catch{throw new PaymentProviderError('INVALID_PROVIDER_RESPONSE',response.status);}
}
