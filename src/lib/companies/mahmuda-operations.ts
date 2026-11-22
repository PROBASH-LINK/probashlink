import {companyDocumentUploader} from './document-ticket';
import type {OperationsAdapter,OperationsProfile,OperationsResult} from './srp-operations';

const messages:Record<string,string>={RECORD_CHANGED:'This record changed. Refresh before saving again.',SELECT_MAHMUDA_STAFF:'Select a staff member registered with Mahmuda Global.',CATEGORY_RATE_UNAVAILABLE:'The selected category has no valid rate.',DOCUMENT_ACCESS_DENIED:'This document is unavailable for this record.',LEDGER_CLOSED_OR_INVALID_DATE:'The selected ledger date is closed or invalid.',OVERPAYMENT:'The amount exceeds the current due.',INVALID_AMOUNT_OR_OVERPAYMENT:'Enter a valid amount within the current due.',BALANCE_REQUIRES_REVIEW:'The balance needs review before approval.',IDEMPOTENCY_CONFLICT:'This request has changed. Refresh to check its saved status.',DUPLICATE_RECORD:'This passport, voucher or transaction is already registered.',ACCESS_DENIED:'Your account cannot make this change.',COMPANY_ACCESS_DENIED:'Your account cannot access this agency.'};

/** A separate adapter keeps request identity, uploads and records inside Mahmuda. */
export function createMahmudaOperations(profile:OperationsProfile):OperationsAdapter {
 const pending=new Map<string,string>();
 const decode=async(response:Response)=>{const value=await response.json();if(!response.ok)throw Error(messages[value.error]||'The change could not be confirmed. Check the record before retrying.',{cause:{status:response.status,code:value.error}});if(value.company!=='mahmuda')throw Error('Could not verify agency data.');return value as OperationsResult;};
 const read=async(view:string,id?:number,search='',page=0)=>decode(await fetch(`/api/companies/mahmuda/operations?${new URLSearchParams({view,id:id?String(id):'',search,page:String(page)})}`,{cache:'no-store',signal:AbortSignal.timeout(30000)}));
 const save=async(action:string,input:Record<string,unknown>,documentRequestId?:string)=>{
  const body=JSON.stringify({action,input}),key=documentRequestId??(pending.get(body)||crypto.randomUUID());if(!documentRequestId)pending.set(body,key);
  const value=await decode(await fetch('/api/companies/mahmuda/operations',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':key},body,signal:AbortSignal.timeout(45000)}));
  if((action==='receipt-approve'||action==='receipt-reject')&&
   (String(value.id)!==String(input.id)||value.status!==(action==='receipt-approve'?'Approved':'Rejected'))){
   throw Error('রসিদের পরিবর্তন নিশ্চিত করা যায়নি। একই অনুরোধ আবার চেষ্টা করুন।');
  }
  if(!documentRequestId)pending.delete(body);window.dispatchEvent(new Event('mahmuda-records-updated'));return value;
 };
 const upload=companyDocumentUploader('mahmuda',save);
 return {company:'mahmuda',profile,read,save,submitReceipt:(input,requestId)=>save('receipt-create',input,requestId),upload,config:async()=>{const value=await read('config');if(!Array.isArray(value.categories)||!Array.isArray(value.takamol)||!Array.isArray(value.staff)||!Array.isArray(value.offices)||typeof value.ledgerClosed!=='boolean')throw Error('Could not verify registration options.');return value;},workflow:async(passport,patch)=>save('workflow',{id:passport.id,version:passport.operations_version??0,patch,expected:Object.fromEntries(Object.keys(patch).map(k=>[k,passport[k]??null]))})};
}
