'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import toast from 'react-hot-toast';
import {usePendingRecovery} from './usePendingRecovery';
import {payoutRequest,type PayoutItem,type PayoutRequest} from '@/lib/finance/commission-payout';

type Pending = {request:PayoutRequest;saved:boolean};
export function useCommissionPayout(actorKey:string,onSaved:()=>void,readOnly=false) {
  const storageKey = `alislah:commission-payout:v1:${actorKey}`;
  const [busy,setBusy] = useState(false);
  const inflight = useRef(false);
  const restore = useCallback(():Pending|null => {
    const raw=localStorage.getItem(storageKey);
    if(!raw) return null;
    const value=JSON.parse(raw);
    return {request:payoutRequest(value.request),saved:value.saved===true};
  },[storageKey]);
  const {pending,setPending,error:storageError}=usePendingRecovery<Pending>(storageKey,restore);
  const update = useCallback((value:Pending|null) => {
    if(value) localStorage.setItem(storageKey,JSON.stringify(value)); else localStorage.removeItem(storageKey);
    setPending(value);
  },[storageKey,setPending]);
  useEffect(()=>{if(storageError)toast.error('আগের payout request পড়া যাচ্ছে না। নতুন payout করার আগে সহায়তা নিন।');},[storageError]);
  const submit = async (mode:PayoutRequest['mode'],country:string,items:PayoutItem[],retry=false) => {
    if(readOnly||inflight.current)return;
    inflight.current=true;setBusy(true);
    let value:Pending|null=null;
    try {
      value=restore();
      if(value&&!retry){setPending(value);toast.error('আগের payout-এর ফল আগে যাচাই করুন।');return;}
      if(retry&&!value){toast.error('আগের অনুরোধের পরিচয় পাওয়া যায়নি। নতুন payout পাঠানো হয়নি।');return;}
      if(!value) value={request:payoutRequest({requestId:crypto.randomUUID(),mode,country,items}),saved:false};
      // Persist before sending: refresh, timeout and retries keep the same operation identity.
      update(value);
      const response=await fetch('/api/finance/commission-payout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value.request),signal:AbortSignal.timeout(60_000)});
      const result=await response.json();
      if(!response.ok||result.committed!==true||result.operationId!==value.request.requestId){
        if(result.committed===false&&!value.saved&&!retry)update(null);
        const messages:Record<string,string>={
          PAYOUT_ALREADY_RECORDED:'নির্বাচিত কমিশন ইতিমধ্যে পরিশোধিত। তালিকা রিফ্রেশ করুন।',
          PAYOUT_SNAPSHOT_CHANGED:'তথ্য পরিবর্তিত হয়েছে। তালিকা রিফ্রেশ করে আবার যাচাই করুন।',
          PAYOUT_STAFF_REQUIRES_REVIEW:'কমিশনের প্রাপক নির্ভুলভাবে শনাক্ত করা যায়নি। Staff record যাচাই করুন।',
          PAYOUT_COUNTRY_MISMATCH:'দেশের তথ্য মেলেনি। রেকর্ড যাচাই করুন।',
          PAYOUT_AMOUNT_REQUIRES_REVIEW:'কমিশনের পরিমাণ যাচাই করা প্রয়োজন। কোনো payout সংরক্ষিত হয়নি।',
        };
        toast.error(value.saved?'আগের payout সংরক্ষিত আছে; notification retry সফল হয়নি।':retry?'এই চেষ্টাটি সফল হয়নি; আগের অনুরোধের ফল এখনো নিশ্চিত নয়। একই অনুরোধ আবার যাচাই করুন।':messages[result.error]||(result.committed===false?'Payout সংরক্ষিত হয়নি। তথ্য যাচাই করে আবার চেষ্টা করুন।':'Payout-এর ফল নিশ্চিত হয়নি। নিচের একই অনুরোধ যাচাই করুন; নতুন করে payout দেবেন না।'));
        return;
      }
      const allQueued=Array.isArray(result.notifications)&&result.notifications.every((n:{state:string})=>n.state==='queued');
      try { update(allQueued?null:{request:value.request,saved:true}); }
      catch { setPending({request:value.request,saved:true}); }
      toast.success(`${result.count}টি কমিশনের পরিশোধ রেকর্ড ও ledger সংরক্ষিত হয়েছে।`);
      if(allQueued)toast.success('WhatsApp notification queue-তে যোগ হয়েছে; delivery আলাদা।');
      else toast.error('Payout সংরক্ষিত; কিছু notification queue-তে যোগ হয়নি।');
      try { onSaved(); } catch { toast.error('Payout সংরক্ষিত; তালিকা রিফ্রেশ করা যায়নি।'); }
    } catch {
      toast.error(value?'ফল নিশ্চিত করা যায়নি। একই অনুরোধের ফল যাচাই করুন।':'আগের payout request সংরক্ষণ/পড়া যায়নি; নতুন payout পাঠানো হয়নি।');
    } finally {inflight.current=false;setBusy(false);}
  };
  return {busy,pending,submit,recovery:pending&&!readOnly ? <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
    <p>{pending.saved?'আগের payout সংরক্ষিত আছে; notification-এর জন্য আবার চেষ্টা করতে পারেন।':'আগের payout-এর ফল নিশ্চিত করা বাকি। একই অনুরোধ যাচাই করলে নতুন ledger entry হবে না।'}</p>
    <p className="mt-1">{pending.request.country} · {pending.request.items.length}টি পাসপোর্ট</p>
    <button type="button" disabled={busy} className="mt-2 rounded-lg bg-amber-900 px-3 py-2 text-white disabled:opacity-50" onClick={()=>void submit(pending.request.mode,pending.request.country,pending.request.items,true)}>{busy?'যাচাই হচ্ছে…':pending.saved?'Notification আবার চেষ্টা করুন':'একই অনুরোধের ফল যাচাই করুন'}</button>
    {pending.saved&&<button type="button" disabled={busy} className="ml-3 underline" onClick={()=>update(null)}>বুঝেছি, বন্ধ করুন</button>}
  </div>:null};
}
