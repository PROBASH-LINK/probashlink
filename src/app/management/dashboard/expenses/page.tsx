"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import toast, { Toaster } from "react-hot-toast";
import Swal from "sweetalert2";
import { 
  Search, Loader2, RefreshCw, PlusCircle, 
  Wallet, AlertCircle, CheckCircle2
} from "lucide-react"; 
import { useCountry } from "@/context/CountryContext"; 

export default function ExpensesPage() {
  const router = useRouter();
  const { selectedCountry } = useCountry(); 

  const [loading, setLoading] = useState(true);
  const [deliveryPassports, setDeliveryPassports] = useState<any[]>([]);
  const [totalDepositedMoney, setTotalDepositedMoney] = useState<number>(0);
  const [searchTerm, setSearchTerm] = useState("");

  // 🚀 ডাটাবেজ থেকে পাসপোর্ট ও deposit_money টেবিল ফেচ করা
  const fetchPassports = useCallback(async () => {
    if (!selectedCountry) return;
    setLoading(true);

    try {
      // ১. deposit_money টেবিল থেকে সব ডিপোজিট রেকর্ড ফেচ করা
      const { data: depData, error: depError } = await supabase
        .from('deposit_money')
        .select('*');

      let depositedPassportSet = new Set<string>();
      let grandSum = 0;

      if (!depError && depData) {
        depData.forEach((dep: any) => {
          // কান্ট্রি ফিল্টার বা সব ডিপোজিট মিলিয়ে মোট টাকা
          if (!selectedCountry || dep.country === selectedCountry) {
            grandSum += Number(dep.amount || 0);
          }
          if (dep.passport_no) {
            depositedPassportSet.add(dep.passport_no.trim().toUpperCase());
          }
        });
      }

      setTotalDepositedMoney(grandSum);

      // ২. passport_list থেকে Delivery Ready পাসপোর্ট ফেচ করা
      const { data: ppData, error: ppError } = await supabase
        .from('passport_list')
        .select('id, name, passport_no, staff, processing_office, status, visa_status, is_pp_received, ksa_status_note, amount, due, visa_issued_date, iqama_no')
        .eq('country', selectedCountry)
        .eq('is_pp_received', true)
        .neq('status', 'Delivered')
        .order('id', { ascending: false });

      if (ppError) {
        console.error("Passport fetch error:", ppError);
        toast.error("পাসপোর্ট লোড করা যায়নি!");
        return;
      }

      // ৩. যে পাসপোর্টগুলোর ডিপোজিট ইতিমধ্যে হয়ে গেছে সেগুলো বাদ দিয়ে শুধু পেন্ডিংগুলো রাখা
      if (ppData) {
        const pendingList = ppData
          .filter(p => !p.iqama_no || p.iqama_no.trim() === '')
          .filter(p => {
            const ppKey = (p.passport_no || "").trim().toUpperCase();
            return !depositedPassportSet.has(ppKey); // ডিপোজিট না করা থাকলে ট্রু
          });

        setDeliveryPassports(pendingList);
      }
    } catch (err: any) {
      console.error("Fetch Exception:", err);
      toast.error("ডাটা লোড করতে সমস্যা হয়েছে!");
    } finally {
      setLoading(false);
    }
  }, [selectedCountry]);

  useEffect(() => {
    const session = localStorage.getItem("currentUser");
    if (!session) {
      router.push("/management/login");
      return;
    }
    fetchPassports();
  }, [fetchPassports, router]);

  // 💰 ২০,০০০/- ডিপোজিট করে deposit_money টেবিলে পার্মানেন্ট সেভ করা
  const handleDeposit = async (item: any) => {
    const depositAmount = 20000;

    const result = await Swal.fire({
      title: 'ডিপোজিট কনফার্মেশন',
      html: `
        <div class="text-left text-sm text-gray-700 space-y-2">
          <p><b>প্রার্থী:</b> ${item.name}</p>
          <p><b>পাসপোর্ট নং:</b> ${item.passport_no}</p>
          <hr class="my-2"/>
          <p class="text-emerald-700 font-bold text-base">ডিপোজিট পরিমাণ: ২০,০০০/- ৳</p>
          <p class="text-xs text-gray-500 font-semibold">* এটি ডিপোজিট হয়ে সরাসরি ডাটাবেজে সংরক্ষিত হবে এবং পেজ থেকে হাইড হবে।</p>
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
      const toastId = toast.loading("ডাটাবেজে সেভ হচ্ছে...");

      try {
        // ১. deposit_money টেবিলে স্থায়ীভাবে ডাটা ইনসার্ট করা
        const { error: insertError } = await supabase
          .from('deposit_money')
          .insert([{
            passport_id: item.id,
            name: item.name,
            passport_no: item.passport_no,
            staff: item.staff || null,
            processing_office: item.processing_office || null,
            amount: depositAmount,
            account_no: '278.151.0039502',
            bank_name: 'DBBL',
            country: selectedCountry,
            date: new Date().toISOString().split('T')[0]
          }]);

        if (insertError) {
          throw insertError;
        }

        // ২. লোকাল স্টেট থেকে সাথে সাথে হাইড করা
        setDeliveryPassports(prev => prev.filter(p => p.id !== item.id));

        // ৩. সর্বমোট টাকায় ২০,০০০/- যোগ করা
        setTotalDepositedMoney(prev => prev + depositAmount);

        toast.success(`${item.name} এর ২০,০০০/- ৳ ডিপোজিট ডাটাবেজে সংরক্ষিত হয়েছে!`, { id: toastId });
      } catch (err: any) {
        console.error("Deposit insert error:", err);
        toast.error("ডাটাবেজে সেভ হতে সমস্যা হয়েছে! দয়া করে deposit_money টেবিলটি তৈরি আছে কিনা চেক করুন।", { id: toastId });
      }
    }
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
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-24 font-sans relative">
      <Toaster position="top-center" />

      {/* 🧭 হেডার সেকশন */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-20 px-4 pt-4 pb-3 mb-4">
        <div className="max-w-7xl mx-auto flex flex-col gap-4">
            
            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
                <div>
                    <h1 className="text-xl md:text-2xl font-black text-gray-800 flex items-center gap-2">
                        Ready Passports <span className="text-emerald-600 text-lg">({selectedCountry})</span>
                    </h1>
                </div>

                <div className="flex flex-col sm:flex-row w-full lg:w-auto gap-2.5">
                    {/* সার্চ বক্স */}
                    <div className="relative w-full sm:w-64">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                        <input 
                            type="text" 
                            placeholder="Search by name, PP..." 
                            value={searchTerm} 
                            onChange={(e) => setSearchTerm(e.target.value)} 
                            className="w-full pl-9 pr-3 py-2.5 text-xs font-bold border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-emerald-500 bg-gray-50 transition-all" 
                        />
                    </div>

                    {/* রিফ্রেশ বাটন */}
                    <button 
                        onClick={fetchPassports} 
                        className="bg-gray-100 hover:bg-gray-200 text-gray-700 px-3.5 py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 shrink-0"
                        title="রিফ্রেশ করুন"
                    >
                        <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
                        <span>Refresh</span>
                    </button>
                </div>
            </div>

            {/* 📊 সর্বমোট সামারি বার */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-gray-100">
                <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-gray-500">
                        বাকি থাকা পাসপোর্ট:
                    </span>
                    <span className="bg-orange-100 text-orange-800 font-black text-xs px-2.5 py-0.5 rounded-full">
                        {filteredPassports.length} টি
                    </span>
                </div>

                <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 px-3.5 py-1.5 rounded-xl shadow-sm">
                    <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
                        <Wallet size={15}/> সর্বমোট জমা (Total Money):
                    </span>
                    <span className="text-sm md:text-base font-black text-emerald-800">
                        {totalDepositedMoney.toLocaleString()} ৳
                    </span>
                </div>
            </div>

        </div>
      </div>

      {/* 📋 মেইন টেবিল */}
      <div className="max-w-7xl mx-auto w-full px-4 space-y-4">
        
        {loading ? (
             <div className="flex flex-col items-center justify-center h-64 text-emerald-600">
               <Loader2 className="animate-spin mb-3" size={36} />
               <span className="text-xs font-bold uppercase tracking-widest text-gray-500">ডাটা লোড হচ্ছে...</span>
             </div>
        ) : filteredPassports.length === 0 ? (
            <div className="text-center py-20 bg-white rounded-2xl border border-dashed border-gray-300 text-gray-400 shadow-sm">
                <CheckCircle2 size={44} className="mx-auto mb-2 opacity-40 text-emerald-500"/>
                <p className="font-bold uppercase tracking-widest text-sm text-gray-700">সকল পাসপোর্টের ডিপোজিট ডাটাবেজে সেভ রয়েছে!</p>
                <p className="text-xs text-gray-400 mt-1">নতুন কোনো ডেলিভারি রেডি পাসপোর্ট আসলে তা এখানে স্বয়ংক্রিয়ভাবে দেখাবে।</p>
            </div>
        ) : (
            <>
                {/* 💻 ডেস্কটপ ভিউ টেবিল */}
                <div className="hidden md:block bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                    <table className="w-full text-left text-sm whitespace-nowrap">
                        <thead className="bg-gray-50 text-gray-600 font-black border-b border-gray-200 uppercase text-[10px] tracking-widest">
                            <tr>
                                <th className="px-5 py-4 text-center w-12">SL</th>
                                <th className="px-6 py-4">Candidate Name</th>
                                <th className="px-6 py-4">Passport No</th>
                                <th className="px-6 py-4 text-center">Deposit Money</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {filteredPassports.map((item, index) => (
                                <tr key={item.id} className="hover:bg-emerald-50/30 transition duration-150">
                                    <td className="px-5 py-4 text-center text-gray-400 font-mono font-bold text-xs">{index + 1}</td>
                                    
                                    <td className="px-6 py-4">
                                        <p className="font-black text-gray-800 uppercase text-sm">{item.name}</p>
                                    </td>
                                    
                                    <td className="px-6 py-4">
                                        <span className="font-mono text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200">
                                            🛂 {item.passport_no}
                                        </span>
                                    </td>

                                    {/* 💰 ২০,০০০/- ডিপোজিট বাটন */}
                                    <td className="px-6 py-4 text-center">
                                        <button
                                            onClick={() => handleDeposit(item)}
                                            className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-xs font-black transition-all shadow-sm active:scale-95 flex items-center justify-center gap-1.5 mx-auto"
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
                        <div key={`mob-${item.id}`} className="bg-white p-4 rounded-2xl shadow-sm border border-gray-200 space-y-3">
                            <div className="flex justify-between items-start border-b border-gray-100 pb-2">
                                <div>
                                    <span className="text-[10px] font-black bg-slate-800 text-white px-2 py-0.5 rounded mr-2 align-middle">#{index + 1}</span>
                                    <span className="font-black text-gray-800 uppercase text-sm align-middle">{item.name}</span>
                                </div>
                                <span className="font-mono text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                    {item.passport_no}
                                </span>
                            </div>

                            <div className="flex justify-between items-center bg-gray-50 p-2.5 rounded-xl border border-gray-100">
                                <span className="text-xs font-bold text-gray-500 uppercase">Action</span>
                                <button
                                    onClick={() => handleDeposit(item)}
                                    className="bg-emerald-600 text-white px-3.5 py-1.5 rounded-lg text-xs font-black active:scale-95 shadow-sm flex items-center gap-1"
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