"use client";


import { escapeHtml } from "@/lib/security/html";
import { useState, useEffect, useCallback, useMemo, useRef, useId } from "react";
import {useQuery} from '@tanstack/react-query';
import { isFinanceCountry } from '@/lib/finance/country-scope';
import { readAllFinanceRows } from '@/lib/finance/read-all-rows';
import type {CompanyPreviewReader} from '@/lib/companies/preview-reader';
import { supabase } from "@/lib/supabase";
import toast from "react-hot-toast";
import Swal from "sweetalert2";
import {
  Search, Loader2, RefreshCw, PlusCircle,
  Wallet, CheckCircle2
} from "lucide-react";
import { useCountry } from "@/context/CountryContext";

type SavingsPassport={id:number;name:string;passport_no:string;staff?:string;country:string;is_pp_received:boolean;status:string;iqama_no:string};
type DepositRow={id:number;amount:unknown;country?:unknown;passport_no?:unknown};
function savingsPassport(value:Record<string,unknown>):SavingsPassport{const id=Number(value.id);if(!Number.isSafeInteger(id)||id<1)throw Error('PASSPORT_UNAVAILABLE');return {id,name:String(value.name??''),passport_no:String(value.passport_no??''),staff:typeof value.staff==='string'?value.staff:undefined,country:String(value.country??''),is_pp_received:value.is_pp_received===true,status:String(value.status??''),iqama_no:String(value.iqama_no??'')};}

export default function ReadySavings({onDeposit,workspace}:{onDeposit:()=>void;workspace?:CompanyPreviewReader}) {
  const { selectedCountry } = useCountry();

  const [searchTerm, setSearchTerm] = useState("");
  const [depositBusy,setDepositBusy]=useState(false);
  const mounted=useRef(false),loadVersion=useRef(0),depositInFlight=useRef(false);
  const currentScope=useRef({country:selectedCountry,workspace});
  useEffect(()=>{currentScope.current={country:selectedCountry,workspace};},[selectedCountry,workspace]);
  const isCurrentScope=useCallback(()=>mounted.current&&currentScope.current.country===selectedCountry&&currentScope.current.workspace===workspace,[selectedCountry,workspace]);
  const instance=useId();
  const query=useQuery({queryKey:['ready-savings',instance,selectedCountry,workspace?.company??null,!!workspace],retry:false,refetchOnWindowFocus:false,queryFn:async()=>{
    ++loadVersion.current;
    const [deposits,rawPassports]=workspace
      ?await Promise.all([workspace.load('deposit_money'),workspace.load('passport_list')])
      :await Promise.all([
        readAllFinanceRows<DepositRow>((from,to)=>supabase.from('deposit_money').select('id,amount,country,passport_no',{count:'exact'}).order('id',{ascending:true}).range(from,to)),
        readAllFinanceRows<SavingsPassport>((from,to)=>supabase.from('passport_list').select('id,name,passport_no,country,is_pp_received,status,iqama_no',{count:'exact'}).eq('country',selectedCountry).eq('is_pp_received',true).neq('status','Delivered').order('id',{ascending:true}).range(from,to)),
      ]);
    const passports=rawPassports.map(savingsPassport),ownDeposits=deposits.filter(row=>row.country===selectedCountry);
    if(ownDeposits.some(row=>row.amount==null||!Number.isFinite(Number(row.amount))))throw Error('SAVINGS_AMOUNT_UNAVAILABLE');
    const total=ownDeposits.reduce((sum,row)=>sum+Number(row.amount),0);
    if(!Number.isFinite(total))throw Error('SAVINGS_AMOUNT_UNAVAILABLE');
    const deposited=new Set(deposits.map(row=>String(row.passport_no||'').trim().toUpperCase()).filter(Boolean));
    const pending=passports.filter(row=>row.country===selectedCountry&&row.is_pp_received&&row.status!=='Delivered'&&!row.iqama_no.trim()&&!deposited.has(row.passport_no.trim().toUpperCase()));
    return {total,pending:pending.sort((a,b)=>b.id-a.id)};
  }});
  const loading=query.isFetching,companyError=query.isError?'সঞ্চয়ের সম্পূর্ণ তালিকা ও হিসাব লোড হয়নি। আবার চেষ্টা করুন; এটি শূন্য হিসাব নয়।':'';
  const deliveryPassports=useMemo(()=>query.data?.pending??[],[query.data]),totalDepositedMoney=query.data?.total??0;
  const ready=!loading&&!companyError&&!!query.data;
  const canDeposit=ready&&!workspace?.readOnly&&isFinanceCountry(selectedCountry)&&!depositBusy;
  const fetchPassports=()=>query.refetch();
  const [searchScope,setSearchScope]=useState({country:selectedCountry,workspace});
  if(searchScope.country!==selectedCountry||searchScope.workspace!==workspace){setSearchScope({country:selectedCountry,workspace});setSearchTerm('');}
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;loadVersion.current+=1;};},[]);

  // 💰 ২০,০০০/- ডিপোজিট করে deposit_money টেবিলে পার্মানেন্ট সেভ করা
  const handleDeposit = async (item: SavingsPassport) => {
    if(!canDeposit||!isCurrentScope()||depositInFlight.current||!deliveryPassports.some(row=>row.id===item.id&&row.country===selectedCountry))return;
    const version=loadVersion.current;
    depositInFlight.current=true;setDepositBusy(true);

    try {
    const result = await Swal.fire({
      title: 'ডিপোজিট কনফার্মেশন',
      html: `
        <div class="text-left text-sm text-ink-gray-700 space-y-2">
          <p><b>প্রার্থী:</b> ${escapeHtml(item.name)}</p>
          <p><b>পাসপোর্ট নং:</b> ${escapeHtml(item.passport_no)}</p>
          <p><b>দেশ:</b> ${escapeHtml(selectedCountry)}</p>
          <hr class="my-2"/>
          <p class="text-ink-emerald-700 font-bold text-base">ডিপোজিট পরিমাণ: ২০,০০০/- ৳</p>
          <p class="text-xs text-ink-gray-500 font-semibold">* এটি ডিপোজিট হয়ে সরাসরি ডাটাবেজে সংরক্ষিত হবে এবং পেজ থেকে হাইড হবে।</p>
        </div>
      `,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#059669',
      cancelButtonColor: '#6b7280',
      confirmButtonText: 'হ্যাঁ, ২০,০০০/- ডিপোজিট করুন',
      cancelButtonText: 'বাতিল'
    });

    if (result.isConfirmed) {
      if(!isCurrentScope()||version!==loadVersion.current){toast.error('দেশ বা তালিকা পরিবর্তিত হয়েছে। নতুন তালিকা থেকে পাসপোর্ট নির্বাচন করুন।');return;}
      const toastId = toast.loading("ডাটাবেজে সেভ হচ্ছে...");

      try {
        // ১. deposit_money টেবিলে স্থায়ীভাবে ডাটা ইনসার্ট করা
        const response=await fetch('/api/finance/debt',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'deposit',passportId:item.id})});
        const result=await response.json();
        if(!response.ok)throw new Error(result.error||'DEPOSIT_FAILED');
        toast.success(result.alreadyRecorded?`${selectedCountry}: এই পাসপোর্টের সঞ্চয় আগেই রেকর্ড হয়েছে।`:`${selectedCountry}: ${item.name} এর ২০,০০০/- ৳ সঞ্চয় সংরক্ষিত হয়েছে!`,{id:toastId});
        if(mounted.current){try{onDeposit();}catch{/* A refresh failure does not undo a confirmed deposit. */}}
        if(isCurrentScope())await fetchPassports();
      } catch (err) {
        console.error("Deposit insert error:", err);
        toast.error("সঞ্চয় সেভ নিশ্চিত হয়নি। আবার চেষ্টা করুন; একই পাসপোর্টের সঞ্চয় দ্বিতীয়বার যোগ হবে না।", { id: toastId });
      }
    }
    } catch {toast.error('সঞ্চয়ের কনফার্মেশন খোলা যায়নি। আবার চেষ্টা করুন।');}
    finally {depositInFlight.current=false;if(mounted.current)setDepositBusy(false);}
  };

  // 🔍 সার্চ ফিল্টারিং
  const filteredPassports = useMemo(() => {
    return deliveryPassports.filter(p => {
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        return (
          p.name?.toLowerCase().includes(term) ||
          p.passport_no?.toLowerCase().includes(term) ||
          p.staff?.toLowerCase().includes(term)
        );
      }
      return true;
    });
  }, [deliveryPassports, searchTerm]);

  return (
    <div className="w-full flex flex-col min-h-screen bg-surface-gray-50 pb-24 font-sans relative">

      {/* 🧭 হেডার সেকশন */}
      <div className="bg-surface-white shadow-sm border-b sticky top-0 z-20 px-4 pt-4 pb-3 mb-4">
        <div className="max-w-7xl mx-auto flex flex-col gap-4">

            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
                <div>
                    <h2 className="text-xl md:text-2xl font-black text-ink-gray-800 flex items-center gap-2">
                        সঞ্চয়ের জন্য Ready পাসপোর্ট <span className="text-ink-emerald-700 text-lg">({selectedCountry})</span>
                    </h2>
                </div>

                <div className="flex flex-col sm:flex-row w-full lg:w-auto gap-2.5">
                    {/* সার্চ বক্স */}
                    <div className="relative w-full sm:w-64">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-gray-600" size={16} />
                        <input
                            type="text"
                            placeholder="Search by name, PP..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full pl-9 pr-3 py-2.5 text-xs font-bold border border-line-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-emerald-500 bg-surface-gray-50 transition-all"
                        />
                    </div>

                    {/* রিফ্রেশ বাটন */}
                    <button
                        onClick={fetchPassports}
                        className="bg-surface-gray-100 hover:bg-surface-gray-200 text-ink-gray-700 px-3.5 py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 shrink-0"
                        title="রিফ্রেশ করুন"
                    >
                        <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
                        <span>Refresh</span>
                    </button>
                </div>
            </div>

            {/* 📊 সর্বমোট সামারি বার */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line-gray-100">
                <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-ink-gray-500">
                        বাকি থাকা পাসপোর্ট:
                    </span>
                    <span className="bg-surface-orange-100 text-ink-orange-800 font-black text-xs px-2.5 py-0.5 rounded-full">
                        {ready?`${filteredPassports.length} টি`:'—'}
                    </span>
                </div>

                <div className="flex items-center gap-2 bg-surface-emerald-50 border border-line-emerald-200 px-3.5 py-1.5 rounded-xl shadow-sm">
                    <span className="text-xs font-bold uppercase tracking-wider text-ink-emerald-700 flex items-center gap-1.5">
                        <Wallet size={15}/> মোট সঞ্চয় ({selectedCountry}):
                    </span>
                    <span className="text-sm md:text-base font-black text-ink-emerald-800">
                        {ready?`${totalDepositedMoney.toLocaleString()} ৳`:'—'}
                    </span>
                </div>
            </div>

        </div>
      </div>

      {/* 📋 মেইন টেবিল */}
      <div className="max-w-7xl mx-auto w-full px-4 space-y-4">

        {!isFinanceCountry(selectedCountry)&&<p role="status" className="rounded-xl border p-3 text-sm">এই দেশের বিদ্যমান তথ্য দেখা যাবে; নতুন সঞ্চয় এন্ট্রি চালু নেই।</p>}
        {companyError?<div role="alert" className="rounded-xl border p-4"><p>{companyError}</p><button onClick={()=>void fetchPassports()} className="mt-2 underline">আবার চেষ্টা করুন</button></div>:!ready ? (
             <div className="flex flex-col items-center justify-center h-64 text-ink-emerald-700">
               <Loader2 className="animate-spin mb-3" size={36} />
               <span className="text-xs font-bold uppercase tracking-widest text-ink-gray-500">ডাটা লোড হচ্ছে...</span>
             </div>
        ) : filteredPassports.length === 0 ? (
            <div className="text-center py-20 bg-surface-white rounded-2xl border border-dashed border-line-gray-300 text-ink-gray-600 shadow-sm">
                <CheckCircle2 size={44} className="mx-auto mb-2 opacity-40 text-ink-emerald-700"/>
                <p className="font-bold uppercase tracking-widest text-sm text-ink-gray-700">{selectedCountry}: সঞ্চয়ের জন্য প্রস্তুত কোনো পাসপোর্ট পাওয়া যায়নি।</p>
                <p className="text-xs text-ink-gray-600 mt-1">নতুন কোনো ডেলিভারি রেডি পাসপোর্ট আসলে তা এখানে স্বয়ংক্রিয়ভাবে দেখাবে।</p>
            </div>
        ) : (
            <>
                {/* 💻 ডেস্কটপ ভিউ টেবিল */}
                <div className="hidden md:block bg-surface-white rounded-2xl shadow-sm border border-line-gray-200 overflow-hidden">
                    <table className="w-full text-left text-sm whitespace-nowrap">
                        <thead className="bg-surface-gray-50 text-ink-gray-600 font-black border-b border-line-gray-200 uppercase text-xs print:text-[10px] tracking-widest">
                            <tr>
                                <th className="px-5 py-4 text-center w-12">SL</th>
                                <th className="px-6 py-4">Candidate Name</th>
                                <th className="px-6 py-4">Passport No</th>
                                <th className="px-6 py-4 text-center">Deposit Money</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-line-gray-100">
                            {filteredPassports.map((item, index) => (
                                <tr key={item.id} className="hover:bg-surface-emerald-50/30 transition duration-150">
                                    <td className="px-5 py-4 text-center text-ink-gray-600 font-mono font-bold text-xs">{index + 1}</td>

                                    <td className="px-6 py-4">
                                        <p className="font-black text-ink-gray-800 uppercase text-sm">{item.name}</p>
                                    </td>

                                    <td className="px-6 py-4">
                                        <span className="font-mono text-xs font-bold text-ink-emerald-700 bg-surface-emerald-50 px-2.5 py-1 rounded-md border border-line-emerald-200">
                                            🛂 {item.passport_no}
                                        </span>
                                    </td>

                                    {/* 💰 ২০,০০০/- ডিপোজিট বাটন */}
                                    <td className="px-6 py-4 text-center">
                                        <button
                                            disabled={!canDeposit} onClick={() => handleDeposit(item)}
                                            className="bg-action-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-xs font-black transition-all shadow-sm active:scale-95 flex items-center justify-center gap-1.5 mx-auto"
                                        >
                                            <PlusCircle size={14} /> ২০,০০০/- ডিপোজিট
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {/* 📱 মোবাইল ভিউ কার্ড */}
                <div className="md:hidden flex flex-col gap-3.5">
                    {filteredPassports.map((item, index) => (
                        <div key={`mob-${item.id}`} className="bg-surface-white p-4 rounded-2xl shadow-sm border border-line-gray-200 space-y-3">
                            <div className="flex justify-between items-start border-b border-line-gray-100 pb-2">
                                <div>
                                    <span className="text-xs print:text-[10px] font-black bg-slate-800 text-white px-2 py-0.5 rounded mr-2 align-middle">#{index + 1}</span>
                                    <span className="font-black text-ink-gray-800 uppercase text-sm align-middle">{item.name}</span>
                                </div>
                                <span className="font-mono text-xs font-bold text-ink-emerald-700 bg-surface-emerald-50 px-2 py-0.5 rounded border border-line-emerald-200">
                                    {item.passport_no}
                                </span>
                            </div>

                            <div className="flex justify-between items-center bg-surface-gray-50 p-2.5 rounded-xl border border-line-gray-100">
                                <span className="text-xs font-bold text-ink-gray-500 uppercase">Action</span>
                                <button
                                    disabled={!canDeposit} onClick={() => handleDeposit(item)}
                                    className="bg-action-emerald-600 text-white px-3.5 py-1.5 rounded-lg text-xs font-black active:scale-95 shadow-sm flex items-center gap-1"
                                >
                                    <PlusCircle size={13} /> ২০,০০০/- ডিপোজিট
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            </>
        )}
      </div>
    </div>
  );
}
