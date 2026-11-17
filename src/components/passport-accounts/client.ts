'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import type {ReceiptAccountsAction,ReceiptAccountsSnapshot,TransferView} from '@/lib/receipt-accounts/model';
export class AccountsRequestError extends Error {constructor(message:string,public status:number){super(message);}}
export async function accountsResponse(response:Response):Promise<Record<string,unknown>> {
 let data:Record<string,unknown>;try{data=await response.json();}catch{throw Error('UNCONFIRMED_RESPONSE');}
 if(!response.ok||data.error)throw new AccountsRequestError(typeof data.error==='string'?data.error:'REQUEST_FAILED',response.status);return data;
}
export function checkedSnapshot(value:unknown):ReceiptAccountsSnapshot {
 const v=value as ReceiptAccountsSnapshot;
 if(!v||v.company!=='alislah'||typeof v.enabled!=='boolean'||typeof v.canManage!=='boolean'||typeof v.canCollect!=='boolean'||!Array.isArray(v.accounts)||!Array.isArray(v.transfers))throw Error('INVALID_ACCOUNTS_RESPONSE');
 if(v.accounts.some(a=>!a||typeof a.id!=='string'||typeof a.bank!=='string'||typeof a.name!=='string'||typeof a.number!=='string'||!['BANK','MFS','CASH'].includes(a.kind)||typeof a.active!=='boolean'||typeof a.mother!=='boolean'||!Number.isSafeInteger(a.balanceMinor)||!Number.isSafeInteger(a.openingMinor)||!Number.isSafeInteger(a.revision)))throw Error('INVALID_ACCOUNTS_RESPONSE');
 if(v.transfers.some(t=>!t||typeof t.id!=='string'||!['pending','returned','cleared'].includes(t.state)||!Number.isSafeInteger(t.amountMinor)||!Number.isSafeInteger(t.feeMinor)||!Number.isSafeInteger(t.revision)||!Array.isArray(t.slips)||t.slips.some(p=>typeof p.id!=='string'||typeof p.name!=='string'||typeof p.mimeType!=='string')))throw Error('INVALID_TRANSFERS_RESPONSE');
 return v;
}
type TransferCursor={createdAt:string;id:string};
export function useTransferQueue(state:string,enabled:boolean,refreshKey:unknown){
 const [transfers,setTransfers]=useState<TransferView[]>([]),[cursor,setCursor]=useState<TransferCursor|null>(null),[loading,setLoading]=useState(true),[moreBusy,setMoreBusy]=useState(false),[error,setError]=useState('');
 const generation=useRef(0),moreLock=useRef(false);
 async function read(before?:TransferCursor|null,signal?:AbortSignal){const query=new URLSearchParams({company:'alislah',action:'transfers'});if(state)query.set('state',state);if(before){query.set('before',before.createdAt);query.set('beforeId',before.id);}const body=await accountsResponse(await fetch(`/api/receipt-accounts?${query}`,{cache:'no-store',credentials:'same-origin',signal}));if(!Array.isArray(body.transfers)||body.nextCursor!==null&&(!body.nextCursor||typeof body.nextCursor!=='object'))throw Error('INVALID_TRANSFERS_RESPONSE');const rows=checkedSnapshot({company:'alislah',enabled:false,canManage:false,canCollect:false,accounts:[],transfers:body.transfers}).transfers;const next=body.nextCursor as TransferCursor|null;if(next&&(typeof next.createdAt!=='string'||typeof next.id!=='string'))throw Error('INVALID_TRANSFERS_RESPONSE');return {rows,next};}
 useEffect(()=>{const current=++generation.current,abort=new AbortController();void Promise.resolve().then(()=>{if(abort.signal.aborted)return;setTransfers([]);setCursor(null);setError('');setLoading(enabled);if(enabled)void read(null,abort.signal).then(v=>{if(generation.current===current&&!abort.signal.aborted){setTransfers(v.rows);setCursor(v.next);}}).catch(e=>{if(!abort.signal.aborted)setError(e instanceof Error?e.message:'REQUEST_FAILED');}).finally(()=>{if(!abort.signal.aborted)setLoading(false);});});return()=>abort.abort();
 // The scoped URL is fully determined by state; refreshKey is the authoritative snapshot revision.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[state,enabled,refreshKey]);
 async function loadMore(){if(!cursor||moreLock.current)return;moreLock.current=true;setMoreBusy(true);setError('');const current=generation.current;try{const result=await read(cursor);if(current===generation.current){setTransfers(old=>{const ids=new Set(old.map(r=>r.id));return [...old,...result.rows.filter(r=>!ids.has(r.id))];});setCursor(result.next);}}catch(e){if(current===generation.current)setError(e instanceof Error?e.message:'REQUEST_FAILED');}finally{moreLock.current=false;setMoreBusy(false);}}
 return {transfers,hasMore:Boolean(cursor),loadMore,loading,moreBusy,error};
}
type PendingCommand={company:'alislah';action:ReceiptAccountsAction;requestId:string;payload:Record<string,unknown>};
export function useReceiptAccounts(){
 const [data,setData]=useState<ReceiptAccountsSnapshot|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[version,setVersion]=useState(0),[busy,setBusy]=useState(false),[pending,setPending]=useState<PendingCommand|null>(null);
 const operation=useRef(false);
 const refresh=useCallback(()=>setVersion(n=>n+1),[]);
 useEffect(()=>{const abort=new AbortController();void Promise.resolve().then(()=>{if(abort.signal.aborted)return;setLoading(true);setError('');fetch('/api/receipt-accounts?company=alislah',{cache:'no-store',credentials:'same-origin',signal:abort.signal}).then(accountsResponse).then(v=>checkedSnapshot(v.snapshot??v)).then(v=>{if(!abort.signal.aborted){setData(v);try{const saved=v.actorId?localStorage.getItem('receipt-accounts-command:'+v.actorId):null;setPending(saved?JSON.parse(saved):null);}catch{setError('BROWSER_STORAGE_UNAVAILABLE');}}}).catch(e=>{if(!abort.signal.aborted){setData(null);setError(e instanceof Error?e.message:'REQUEST_FAILED');}}).finally(()=>{if(!abort.signal.aborted)setLoading(false);});});return()=>abort.abort();},[version]);
 const command=useCallback(async(action:ReceiptAccountsAction,payload:Record<string,unknown>,requestId?:string)=>{
  if(operation.current)throw Error('OPERATION_IN_PROGRESS');if(!data?.actorId)throw Error('INVALID_SESSION');
  const storageKey='receipt-accounts-command:'+data.actorId;
  let saved:PendingCommand|null;try{const raw=localStorage.getItem(storageKey);saved=raw?JSON.parse(raw):null;}catch{throw Error('BROWSER_STORAGE_UNAVAILABLE');}
  if(saved&&(saved.action!==action||JSON.stringify(saved.payload)!==JSON.stringify(payload)||requestId&&saved.requestId!==requestId))throw Error('OUTCOME_UNCONFIRMED');
  const body:PendingCommand=saved??{company:'alislah',action,requestId:requestId??crypto.randomUUID(),payload};
  try{localStorage.setItem(storageKey,JSON.stringify(body));}catch{throw Error('BROWSER_STORAGE_UNAVAILABLE');}
  setPending(body);operation.current=true;setBusy(true);setError('');
  try{const result=await accountsResponse(await fetch('/api/receipt-accounts',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}));const fresh=checkedSnapshot(result.snapshot);if(fresh.actorId!==data.actorId)throw Error('INVALID_SESSION');setData(fresh);localStorage.removeItem(storageKey);if(action==='transfer'||action==='resubmit')sessionStorage.removeItem('receipt-accounts-transfer:'+data.actorId+':'+String(payload.transferId??payload.fromAccountId));setPending(null);return result;}
  catch(e){if(!saved&&e instanceof AccountsRequestError&&e.status>=400&&e.status<500){localStorage.removeItem(storageKey);setPending(null);}setError(e instanceof Error?e.message:'REQUEST_FAILED');throw e;}finally{operation.current=false;setBusy(false);}
 },[data]);
 const recover=useCallback(async()=>{if(!pending)return;await command(pending.action,pending.payload,pending.requestId);},[pending,command]);
 return {data,loading,error,busy,refresh,command,pending,recover};
}
export function accountsError(code:string,language:'bn'|'en'){
 const bn=language==='bn';
 if(code==='BALANCE_MISMATCH')return bn?'মাদার অ্যাকাউন্টে পাওয়া অঙ্কটি ট্রান্সফারের অঙ্কের সমান হতে হবে। ব্যাংক চার্জ ওই অঙ্কের বাইরে।':'Actual Mother Account credit must equal the transfer amount. Bank charge is separate.';
 if(code==='LEGACY_RECEIPTS_REQUIRE_REVIEW')return bn?'আগের নিয়মে তৈরি কিছু রিসিপ্টের সিদ্ধান্ত বাকি আছে। সেগুলো যাচাই শেষ করে শুরুর ব্যাংক ব্যালেন্স আবার মিলিয়ে তারপর হিসাব চালু করুন।':'Legacy receipts still await a decision. Resolve them and recheck opening bank balances before activating accounts.';
 if(/OUTCOME_UNCONFIRMED|UNCONFIRMED_RESPONSE/.test(code))return bn?'আগের জমার ফল নিশ্চিত হয়নি। একই জমার ফল যাচাই করুন; নতুন লেনদেন তৈরি করবেন না।':'The previous submission is unconfirmed. Recover that submission before creating another transaction.';
 if(/STORAGE_UNAVAILABLE/.test(code))return bn?'ব্রাউজারে নিরাপদ পুনরায় চেষ্টার তথ্য রাখা যায়নি। এই ট্যাবের স্টোরেজ চালু করে চেষ্টা করুন।':'This browser could not retain retry information. Enable storage for this tab before submitting.';
 if(/INVALID_AMOUNT/.test(code))return bn?'টাকার অঙ্ক সঠিকভাবে লিখুন; দশমিকের পরে সর্বোচ্চ দুই ঘর।':'Enter a valid amount with at most two decimal places.';
 if(/RETURN_REASON/.test(code))return bn?'সংশোধনে ফেরত দেওয়ার কারণ লিখুন।':'Enter a reason for returning this transfer.';
 if(/SIGN_IN|SESSION/.test(code))return bn?'লগইন আবার যাচাই করুন। তথ্য সংরক্ষণ নিশ্চিত হয়নি।':'Please sign in again. Saving was not confirmed.';
 if(/ACCESS|PERMISSION|MASTER|FORBIDDEN/.test(code))return bn?'এই কাজের অনুমতি নেই।':'You do not have permission for this action.';
 if(/REVISION|CHANGED|STALE/.test(code))return bn?'তথ্য অন্য জায়গায় পরিবর্তিত হয়েছে। রিফ্রেশ করে আবার মিলিয়ে নিন।':'The record changed. Refresh and review the latest information.';
 if(/BALANCE|INSUFFICIENT/.test(code))return bn?'অঙ্ক ও ব্যাংক চার্জসহ মোট টাকার সঙ্গে ব্যালেন্স মিলিয়ে নিন।':'Check the balance against the amount plus bank charge.';
 if(/NOT_ENABLED|DISABLED|SETUP|ACTIVAT/.test(code))return bn?'Master-এর অ্যাকাউন্ট সেটআপ ও সক্রিয়করণ প্রয়োজন।':'Master must complete account setup and activation.';
 if(/DUPLICATE|REFERENCE|IDEMPOTENCY/.test(code))return bn?'রেফারেন্স বা আগের জমা দেওয়ার ফল মিলিয়ে দেখুন। একই লেনদেন আবার তৈরি করবেন না।':'Review the reference and earlier submission before creating another transaction.';
 if(/PROOF|FILE|UPLOAD/.test(code))return bn?'স্লিপ সংরক্ষণ নিশ্চিত হয়নি। প্রতিটি ফাইল আবার যাচাই করুন।':'Payment evidence was not confirmed. Review each file and retry.';
 return bn?'কাজটি নিশ্চিত হয়নি। তথ্য অক্ষত রেখে আবার চেষ্টা করুন অথবা রিফ্রেশ করে ফল মিলিয়ে নিন।':'The action was not confirmed. Retry with the same details, or refresh to check the outcome.';
}
