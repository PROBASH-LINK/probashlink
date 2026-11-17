'use client';
import {useCallback,useRef,useState} from 'react';
import toast from 'react-hot-toast';
import {usePendingRecovery} from './usePendingRecovery';
import {moneyReturnRequest,moneyReturnReceipt,type MoneyReturnCommand,type MoneyReturnRequest,type MoneyReturnReceipt} from '@/lib/finance/money-return';
type Pending={request:MoneyReturnRequest;receipt?:MoneyReturnReceipt};
export function useMoneyReturn(actorKey:string,onSaved:(receipt:MoneyReturnReceipt,request:MoneyReturnRequest)=>void|Promise<void>,readOnly=false){
  const storageKey=`alislah:money-return:v1:${actorKey}`;
  const [busy,setBusy]=useState(false),[writeStorageError,setStorageError]=useState(false);
  const inflight=useRef(false);
  const restore=useCallback(():Pending|null=>{
    const raw=localStorage.getItem(storageKey);if(!raw)return null;
    const value=JSON.parse(raw),request=moneyReturnRequest(value.request);
    const receipt=value.receipt?moneyReturnReceipt(value.receipt,request):undefined;
    if(value.receipt&&!receipt)throw Error('INVALID_STORED_RECEIPT');
    return {request,...(receipt?{receipt}:{})};
  },[storageKey]);
  const {pending,setPending,error:readStorageError}=usePendingRecovery<Pending>(storageKey,restore);
  const storageError=readStorageError||writeStorageError;
  const update=useCallback((value:Pending|null,expected?:MoneyReturnRequest)=>{
    // A delayed response from one tab must not erase another tab's recovery identity.
    if(!value&&expected){const current=restore();if(current&&JSON.stringify(current.request)!==JSON.stringify(expected)){setPending(current);return;}}
    if(value)localStorage.setItem(storageKey,JSON.stringify(value));else localStorage.removeItem(storageKey);
    setPending(value);setStorageError(false);
  },[storageKey,restore,setPending]);
  const perform=async(country:string,command:MoneyReturnCommand,retry=false):Promise<MoneyReturnReceipt|null>=>{
    if(readOnly||inflight.current)return null;
    inflight.current=true;setBusy(true);
    let value:Pending|null=null,sent=false,storageAttempt=false,confirmed:MoneyReturnReceipt|null=null;
    try{
      storageAttempt=true;value=restore();storageAttempt=false;
      if(value&&!retry){setPending(value);toast.error('আগের অনুরোধের ফল আগে যাচাই করুন।');return null;}
      if(retry&&!value){toast.error('আগের অনুরোধের পরিচয় পাওয়া যায়নি। নতুন অনুরোধ পাঠানো হয়নি।');return null;}
      if(!value)value={request:moneyReturnRequest({requestId:crypto.randomUUID(),country,...command})};
      storageAttempt=true;update(value);storageAttempt=false; // A durable exact request must exist before any write is sent.
      sent=true;
      const response=await fetch('/api/finance/money-return',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value.request),signal:AbortSignal.timeout(60_000)});
      const result=await response.json();
      confirmed=response.ok&&result.success===true&&result.committed===true?moneyReturnReceipt(result,value.request):null;
      if(!confirmed){
        if(result.committed===false&&!retry&&!value.receipt)update(null,value.request);
        const messages:Record<string,string>={
          RETURN_SNAPSHOT_CHANGED:'এই রেকর্ড পরিবর্তিত হয়েছে। তালিকা রিফ্রেশ করে আবার যাচাই করুন।',
          RETURN_ALREADY_EXISTS:'এই পাসপোর্টের return record ইতিমধ্যে আছে। তালিকায় খুঁজুন।',
          RETURN_COST_MISSING:'সংযুক্ত পাসপোর্টের Costing পাওয়া যায়নি। Costing যাচাই ছাড়া অঙ্ক সংরক্ষিত হয়নি।',
          RETURN_COST_LOCKED:'Costing লক করা আছে। অঙ্ক সংরক্ষিত হয়নি।',
          RETURN_COUNTRY_MISMATCH:'দেশের তথ্য মেলেনি। তালিকা ও পাসপোর্ট যাচাই করুন।',
          RETURN_COST_COUNTRY_MISMATCH:'Costing-এর দেশ মেলেনি। সংরক্ষিত হয়নি; রেকর্ড যাচাই করুন।',
          RETURN_PASSPORT_MISMATCH:'সংযুক্ত পাসপোর্টের পরিচয় মেলেনি। সংরক্ষিত হয়নি।',
          RETURN_NOT_FOUND:'রেকর্ড পাওয়া যায়নি। তালিকা রিফ্রেশ করুন।',
          RETURN_COST_REQUIRES_REVIEW:'Costing-এর তথ্য যাচাই করা প্রয়োজন। অঙ্ক সংরক্ষিত হয়নি।',
          RETURN_INVALID_AMOUNT:'ফেরতের অঙ্ক সঠিক নয়। শূন্য বা তার বেশি অঙ্ক লিখুন।',
          RETURN_ACCESS_DENIED:'এই পরিবর্তনের অনুমতি নেই। সংরক্ষিত হয়নি।',
        };
        toast.error(value.receipt?'আগের সংরক্ষণ নিশ্চিত; পুনরায় যাচাই করা যায়নি।':retry?'এই চেষ্টাটি সফল হয়নি; আগের অনুরোধের ফল এখনো নিশ্চিত নয়। একই অনুরোধ আবার যাচাই করুন।':result.committed===false?(messages[result.error]||'পরিবর্তন সংরক্ষিত হয়নি। তথ্য যাচাই করে আবার চেষ্টা করুন।'):'ফল নিশ্চিত হয়নি। একই অনুরোধ যাচাই করুন; নতুন করে সংরক্ষণ করবেন না।');
        return null;
      }
      try{update(null,value.request);}catch{setPending({request:value.request,receipt:confirmed});try{localStorage.setItem(storageKey,JSON.stringify({request:value.request,receipt:confirmed}));}catch{/* The original request remains safe to replay. */}}
      toast.success(confirmed.costing==='synced'?'ফেরতের অঙ্ক ও Costing একসঙ্গে সংরক্ষিত হয়েছে।':confirmed.costing==='unlinked'?'ফেরতের অঙ্ক সংরক্ষিত। এই manual record-এর সঙ্গে পাসপোর্ট/Costing সংযুক্ত নেই।':value.request.action==='update'?'পরিবর্তন সংরক্ষিত হয়েছে।':'Return list-এ রেকর্ড যোগ হয়েছে।');
      try{await onSaved(confirmed,value.request);}catch{toast.error('সংরক্ষণ নিশ্চিত হয়েছে; তালিকা রিফ্রেশ করা যায়নি।');}
      return confirmed;
    }catch{
      if(storageAttempt)setStorageError(true);
      toast.error(confirmed?'সংরক্ষণ নিশ্চিত হয়েছে; স্থানীয় অবস্থা রিফ্রেশ করা যায়নি।':sent?'ফল নিশ্চিত করা যায়নি। একই অনুরোধের ফল যাচাই করুন।':'অনুরোধ যাচাই বা সংরক্ষণ করা যায়নি; কোনো নতুন অনুরোধ পাঠানো হয়নি।');
      return confirmed;
    }finally{inflight.current=false;setBusy(false);}
  };
  const submit=async(country:string,command:MoneyReturnCommand,retry=false):Promise<MoneyReturnReceipt|null>=>{
    if(readOnly||inflight.current)return null;
    if(typeof navigator!=='undefined'&&navigator.locks){
      try{return await navigator.locks.request(storageKey,{mode:'exclusive',ifAvailable:true},async lock=>{
        if(!lock){toast.error('অন্য tab-এ একটি সংরক্ষণ চলছে। সেটির ফল আগে যাচাই করুন।');return null;}
        return perform(country,command,retry);
      });}catch{toast.error('Browser-এ অনুরোধের নিরাপদ অবস্থা যাচাই করা যায়নি। নতুন অনুরোধ পাঠানো হয়নি।');return null;}
    }
    toast.error('এই browser-এ নিরাপদ একসঙ্গে-সংরক্ষণ নিয়ন্ত্রণ নেই। সর্বশেষ Chrome, Edge বা Safari দিয়ে আবার চেষ্টা করুন।');
    return null;
  };
  return {pending,busy,storageBlocked:storageError,submit,recovery:!readOnly&&(pending||storageError)?<div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
    <p>{storageError?'আগের অনুরোধের তথ্য পড়া/সংরক্ষণ করা যাচ্ছে না। নতুন save করার আগে browser storage ও সহায়তা যাচাই করুন।':pending?.receipt?'আগের সংরক্ষণ নিশ্চিত হয়েছে। স্থানীয় অনুরোধ বন্ধ করতে একই ফল আবার যাচাই করুন।':'আগের অনুরোধের ফল নিশ্চিত করা বাকি। একই অনুরোধ যাচাই করলে দ্বিতীয় রেকর্ড বা হিসাব হবে না।'}</p>
    {pending&&<><p className="mt-1">{pending.request.country} · {pending.request.action==='update'?`Record ${pending.request.recordId}`:pending.request.action==='import'?'পাসপোর্ট import':'Manual entry'}</p><button type="button" disabled={busy} className="mt-2 rounded-lg bg-amber-900 px-3 py-2 text-white disabled:opacity-50" onClick={()=>void submit(pending.request.country,pending.request,true)}>{busy?'যাচাই হচ্ছে…':'একই অনুরোধের ফল যাচাই করুন'}</button></>}
  </div>:null};
}
