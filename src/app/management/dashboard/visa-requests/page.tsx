// ফাইল পাথ: src/app/management/dashboard/visa-requests/page.tsx
"use client";

import { useState, useEffect, useCallback, useMemo, useDeferredValue } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activityLogger";
import toast, { Toaster } from "react-hot-toast";
import Swal from "sweetalert2";
import { Lock, Briefcase } from "lucide-react"; 
import { useCountry } from "@/context/CountryContext"; // 🚀 ১. গ্লোবাল দেশ ইম্পোর্ট

const toBnNum = (num: number | string) => {
  const bnDigits =['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return num.toString().replace(/\d/g, (d) => bnDigits[parseInt(d)]);
};

const formatDate = (dateString: string | null) => {
  if (!dateString) return "N/A";
  const options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };
  return new Date(dateString).toLocaleDateString('en-GB', options);
};

const ITEMS_PER_PAGE = 20;

export default function VisaRequestsPage() {
  const router = useRouter();
  const { selectedCountry } = useCountry(); // 🚀 ২. টগলে সিলেক্ট করা দেশ

  const[requests, setRequests] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const[loading, setLoading] = useState(true);
  
  const[searchTerm, setSearchTerm] = useState("");
  const deferredSearchTerm = useDeferredValue(searchTerm);
  
  const [selectedStaff, setSelectedStaff] = useState(""); 
  const[activeTab, setActiveTab] = useState<'apply' | 'issued'>('apply');
  const[staffList, setStaffList] = useState<string[]>([]);
  
  const [issuedFilter, setIssuedFilter] = useState<"ALL" | "DUE" | "EXPIRE" | "COMPLETE">("ALL");

  const[page, setPage] = useState(0);
  const[totalCount, setTotalCount] = useState(0);

  const[waModalConfig, setWaModalConfig] = useState<{isOpen: boolean, item: any}>({isOpen: false, item: null});
  const [waTemplate, setWaTemplate] = useState<'visa_ready' | 'payment_warning' | 'visa_expiry_warning'>('visa_ready');

  // 🚀 SUPER FAST FETCH LOGIC WITH COUNTRY FILTER
  const fetchRequests = useCallback(async () => {
    setLoading(true);
    const sessionUser = JSON.parse(localStorage.getItem("currentUser") || "{}");
    if (sessionUser.role !== "Admin" && sessionUser.role !== "HR") return router.replace("/management/dashboard");

    const from = page * ITEMS_PER_PAGE;
    const to = from + ITEMS_PER_PAGE - 1;

    // 🚀 ৩. Data Fetching-এ country filter যুক্ত করা হলো
    let query = supabase.from('passport_list')
        .select('id, unique_id, name, passport_no, staff, amount, due, status, visa_issued_date, category, mobile, takamol_status', { count: 'exact' })
        .eq('country', selectedCountry); // 🚀 Magic Filter!

    if (activeTab === 'apply') {
        query = query.in('status',['Visa Requested', 'In-Processing']);
    } else {
        query = query.in('status',['Visa Issued', 'Delivered']);
    }

    if (deferredSearchTerm) {
        query = query.or(`name.ilike.%${deferredSearchTerm}%,passport_no.ilike.%${deferredSearchTerm}%`);
    }

    if (selectedStaff) {
        query = query.eq('staff', selectedStaff);
    }

    const { data, count, error } = await query
        .order('id', { ascending: false })
        .range(from, to);

    if (!error && data) {
        setRequests(data);
        setTotalCount(count || 0);
    }
    setLoading(false);
  },[router, activeTab, page, deferredSearchTerm, selectedStaff, selectedCountry]); // 🚀 ৪. Dependency আপডেট

  useEffect(() => {
    const session = localStorage.getItem("currentUser");
    if (session) {
        setCurrentUser(JSON.parse(session));
        fetchRequests();
        
        supabase.from('staff_list').select('name').then(({data}) => {
            if(data) setStaffList(data.map(s => s.name));
        });
    }
  },[fetchRequests]); // 🚀 দেশ চেঞ্জ হলে অটো রিফ্রেশ হবে

  const handleTabChange = useCallback((tab: 'apply' | 'issued') => {
      setActiveTab(tab);
      setPage(0); 
      setIssuedFilter("ALL"); 
  },[]);

  const handleLockedVisaClick = () => {
      Swal.fire({
          icon: 'warning',
          title: 'Takamol Required! 🔒',
          text: 'এই ক্যান্ডিডেটের ভিসা আবেদন করার জন্য আগে তাকামুল (Skill Test) সম্পন্ন করতে হবে। দয়া করে Workflow পেজ থেকে স্ট্যাটাস আপডেট করুন।',
          confirmButtonColor: '#f59e0b',
          confirmButtonText: 'ঠিক আছে'
      });
  };

  const executeWaMessage = async () => {
    const item = waModalConfig.item;
    const toastId = toast.loading('মেসেজ পাঠানো হচ্ছে...');
    setWaModalConfig({ isOpen: false, item: null });

    try {
        const { data: staffData } = await supabase.from('staff_list').select('phone').eq('name', item.staff).single();
        let staffPhone = staffData?.phone || "";
        if (staffPhone.startsWith("01")) staffPhone = "88" + staffPhone;

        if (staffPhone) {
            let message = "";
            // 🚀 ৫. মেসেজেও দেশের নাম অ্যাড করা হলো
            if (waTemplate === 'payment_warning') {
                const paidAmount = item._paidAmount;
                const daysPassed = item._daysPassed;
                message = `⚠️ জরুরী নোটিশ:\nHello ${item.staff}, আপনার ক্যান্ডিডেট ${item.name} (PP: ${item.passport_no})-এর ভিসা (${selectedCountry}) স্ট্যাম্পিং হওয়ার ${toBnNum(daysPassed)} দিন পার হয়ে গেছে। পেমেন্ট হয়েছে মাত্র ${toBnNum(paidAmount)} ৳。\nদয়া করে দ্রুত ক্যান্ডিডেটের পেমেন্ট জমা করার ব্যবস্থা করুন。\n•⁠  ⁠AL ISLAH INT. RL-1628`;
            } else if (waTemplate === 'visa_expiry_warning') {
                message = `🚨 *জরুরী নোটিশ (ভিসা মেয়াদ শেষ হওয়ার পথে):*\n\nHello ${item.staff}, আপনার ক্যান্ডিডেট *${item.name}* (PP: ${item.passport_no})-এর ভিসা (${selectedCountry}) স্ট্যাম্পিং হওয়ার ইতিমধ্যে *${toBnNum(item._daysPassed)} দিন* পার হয়ে গেছে।\n\nভিসার মেয়াদ আর মাত্র কয়েক দিন আছে। দয়া করে দ্রুত এই ক্যান্ডিডেটের ফ্লাইট দেওয়ার ব্যবস্থা করুন।\n\n⚠️ *সতর্কতা:* অন্যথায় ভিসা এক্সপায়ার হয়ে যেতে পারে। ভিসা এক্সপায়ার হলে কর্তৃপক্ষ এর জন্য কোনোভাবেই দায়ী থাকবে পুনরায় ভিসা প্রসেসিং চার্জ প্রযোজ্য হবে।\n\n- *AL ISLAH INT. RL-1628*`;
            } else if (waTemplate === 'visa_ready') {
                message = `Hello ${item.staff}, আপনার ক্যান্ডিডেট *${item.name}* (PP: ${item.passport_no})-এর *${item.category}* ভিসা (${selectedCountry}) স্ট্যাম্পিং সম্পন্ন হয়েছে। ✅ দয়া করে ভিসার পেমেন্ট সংগ্রহ করুন। - *AL ISLAH INT. RL-1628*`;
            }

            await fetch('/api/send-whatsapp', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ phone: staffPhone, message: message, target: 'staff' })
            });
            toast.success('সফলভাবে স্টাফকে মেসেজ পাঠানো হয়েছে!', { id: toastId });
        } else {
             toast.error('স্টাফের ফোন নাম্বার পাওয়া যায়নি!', { id: toastId });
        }
    } catch (err) {
        toast.error('মেসেজ পাঠাতে সমস্যা হয়েছে!', { id: toastId });
        console.error(err);
    }
  };

  const handleAcceptProcess = async (id: number, name: string) => {
    const result = await Swal.fire({
        title: 'প্রসেসিং শুরু করুন?', text: `${name} এর ভিসা প্রসেসিং কি শুরু করতে চান?`, icon: 'question',
        showCancelButton: true, confirmButtonColor: '#2563eb', cancelButtonColor: '#d33',
        confirmButtonText: 'হ্যাঁ, শুরু করুন', cancelButtonText: 'না'
    });
    if (!result.isConfirmed) return;

    const { error } = await supabase.from('passport_list').update({ status: 'In-Processing' }).eq('id', id);
    if (!error) {
        toast.success(`${name} is now In-Processing!`);
        await logActivity('UPDATE', 'Visa Process', `${name} is now In-Processing in ${selectedCountry}`);
        fetchRequests();
    }
  };

  const handleVisaIssued = async (item: any) => {
    const result = await Swal.fire({
        title: 'ভিসা স্ট্যাম্পিং সম্পন্ন?', text: `${item.name} এর ভিসা কি স্ট্যাম্পিং সম্পন্ন হয়েছে?`, icon: 'success',
        showCancelButton: true, confirmButtonColor: '#16a34a', cancelButtonColor: '#d33',
        confirmButtonText: 'হ্যাঁ, সম্পন্ন', cancelButtonText: 'না'
    });
    if (!result.isConfirmed) return;

    const todayDate = new Date().toISOString(); 
    const { error } = await supabase.from('passport_list').update({ status: 'Visa Issued', visa_issued_date: todayDate }).eq('id', item.id);
    
    if (!error) {
        toast.success(`${item.name}'s Visa Issued Successfully!`);
        await logActivity('UPDATE', 'Visa Process', `${item.name}'s Visa Issued in ${selectedCountry}`);
        fetchRequests();
    }
  };

  const handleDelivered = async (id: number, name: string) => {
    const result = await Swal.fire({
        title: 'পাসপোর্ট ডেলিভারি?', text: `${name} এর পাসপোর্ট কি ডেলিভারি করা হয়েছে?`, icon: 'info',
        showCancelButton: true, confirmButtonColor: '#4b5563', confirmButtonText: 'হ্যাঁ, ডেলিভারি সম্পন্ন', cancelButtonText: 'বাতিল'
    });
    
    if(result.isConfirmed){
        await supabase.from('passport_list').update({ status: 'Delivered' }).eq('id', id);
        
        Swal.fire({
            icon: 'success',
            title: 'ডেলিভারি সম্পন্ন!',
            text: `${name}-এর পাসপোর্টটি সফলভাবে ডেলিভারি হয়েছে এবং এটি অটোমেটিক Work Management পেজে স্থানান্তরিত হয়েছে।`
        });
        
        fetchRequests();
    }
  };

  // 🚀 মেমরি ক্যাশিং ও ফিল্টারিং লজিক
  const processedRequests = useMemo(() => {
    const nowTime = Date.now();
    return requests.map(r => {
        const paidAmount = (r.amount || 0) - (r.due || 0);
        let daysPassed = 0;
        if (r.visa_issued_date) {
            const diffTime = Math.abs(nowTime - new Date(r.visa_issued_date).getTime());
            daysPassed = Math.floor(diffTime / (1000 * 60 * 60 * 24));
        }
        return {
            ...r, _paidAmount: paidAmount, _daysPassed: daysPassed, _bnDaysPassed: toBnNum(daysPassed),
            _showWarning: r.status === 'Visa Issued' && daysPassed >= 3 && paidAmount < 50000,
            _isExpiringSoon: r.status === 'Visa Issued' && daysPassed >= 75 
        };
    });
  },[requests]);

  const { applyList, issuedList } = useMemo(() => {
    const apply: any[] = []; 
    const issued: any[] =[];
    
    processedRequests.forEach(r => {
        if (r.status === 'Visa Requested' || r.status === 'In-Processing') {
            apply.push(r);
        } else if (r.status === 'Visa Issued' || r.status === 'Delivered') {
            if (issuedFilter === "ALL") {
                issued.push(r);
            } else if (issuedFilter === "DUE" && r.status === 'Visa Issued' && r._paidAmount < 50000) {
                issued.push(r);
            } else if (issuedFilter === "EXPIRE" && r.status === 'Visa Issued' && r._isExpiringSoon) {
                issued.push(r);
            } else if (issuedFilter === "COMPLETE" && r.status === 'Delivered') {
                issued.push(r);
            }
        }
    });
    return { applyList: apply, issuedList: issued };
  },[processedRequests, issuedFilter]);

  const SkeletonLoader = () => (
      <div className="space-y-4">
          {[1, 2, 3, 4].map(i => (
              <div key={i} className="animate-pulse bg-white p-5 rounded-2xl shadow-sm border border-gray-100 flex flex-col md:flex-row gap-4 justify-between">
                  <div className="flex-1 space-y-3 w-full">
                      <div className="h-4 bg-gray-200 rounded w-1/4"></div>
                      <div className="h-3 bg-gray-200 rounded w-1/2"></div>
                      <div className="h-3 bg-gray-200 rounded w-1/3"></div>
                  </div>
              </div>
          ))}
      </div>
  );

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-24 relative">
      <Toaster position="top-center" />

      {/* Header & Tabs */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-10 px-4 pt-4 mb-4">
        <div className="max-w-7xl mx-auto flex flex-col gap-4">
            <div className="flex justify-between items-end flex-wrap gap-4">
                <div>
                    <p className="text-gray-400 text-[10px] font-bold uppercase tracking-widest">Admin Dashboard</p>
                    {/* 🚀 ৬. হেডারে দেশ শো করানো হলো */}
                    <h1 className="text-xl font-extrabold text-gray-800">Visa Processing Center <span className="text-blue-600 text-lg">({selectedCountry})</span> ✈️</h1>
                </div>
                
                <div className="w-full md:w-auto flex flex-col md:flex-row gap-3">
                    
                    {activeTab === 'issued' && (
                        <select 
                            value={issuedFilter} 
                            onChange={(e) => {setIssuedFilter(e.target.value as any); setPage(0);}} 
                            className="px-3 py-2 text-sm border border-blue-200 rounded-lg outline-none bg-blue-50 text-blue-700 font-bold shadow-sm cursor-pointer"
                        >
                            <option value="ALL">📋 All Visas</option>
                            <option value="DUE">⚠️ Due Visas (Payment &lt; 50k)</option>
                            <option value="EXPIRE">🚨 Expire Visas (&gt; 75 Days)</option>
                            <option value="COMPLETE">✅ Complete (Delivered)</option>
                        </select>
                    )}

                    <select value={selectedStaff} onChange={(e) => {setSelectedStaff(e.target.value); setPage(0);}} className="px-3 py-2 text-sm border rounded-lg outline-none bg-gray-50 font-medium text-gray-700 cursor-pointer">
                        <option value="">All Staffs</option>
                        {staffList.map(staff => <option key={staff} value={staff}>{staff}</option>)}
                    </select>
                    <input type="text" placeholder="নাম বা পাসপোর্ট খুঁজুন..." value={searchTerm} onChange={(e) => {setSearchTerm(e.target.value); setPage(0);}} className="w-full md:w-64 px-3 py-2 text-sm border rounded-lg outline-none bg-gray-50" />
                </div>
            </div>
            
            <div className="flex gap-4 border-b border-gray-200 overflow-x-auto whitespace-nowrap">
                <button onClick={() => handleTabChange('apply')} className={`pb-3 px-2 text-sm font-bold uppercase tracking-wider border-b-2 transition ${activeTab === 'apply' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-400 hover:text-gray-600'}`}>
                    Visa Apply {activeTab === 'apply' && <span className="ml-1 bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full text-[10px]">{applyList.length}</span>}
                </button>
                <button onClick={() => handleTabChange('issued')} className={`pb-3 px-2 text-sm font-bold uppercase tracking-wider border-b-2 transition ${activeTab === 'issued' ? 'border-green-600 text-green-600' : 'border-transparent text-gray-400 hover:text-gray-600'}`}>
                    Visa Issued {activeTab === 'issued' && <span className="ml-1 bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full text-[10px]">{issuedList.length}</span>}
                </button>
            </div>
        </div>
      </div>

      <div className="px-4 max-w-7xl mx-auto w-full">
        {loading ? <SkeletonLoader /> : (activeTab === 'apply' ? applyList : issuedList).length === 0 ? (
            <div className="text-center mt-20 text-gray-400 font-bold flex flex-col items-center gap-2">
                <span className="text-4xl opacity-50">{activeTab === 'apply' ? '📥' : '✅'}</span>
                {searchTerm || selectedStaff || issuedFilter !== "ALL" ? `কোনো ডাটা পাওয়া যায়নি (${selectedCountry})!` : activeTab === 'apply' ? `কোনো নতুন ভিসার রিকোয়েস্ট নেই (${selectedCountry})!` : `এই মুহূর্তে শো করার মতো কোনো ইস্যু করা ভিসা নেই (${selectedCountry})!`}
            </div>
        ) : (
            <>
                {/* DESKTOP TABLE VIEW */}
                <div className="hidden md:block overflow-x-auto bg-white rounded-xl shadow-sm border border-gray-200">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-gray-100 text-gray-600 text-xs uppercase tracking-wider border-b">
                                <th className="p-4 w-12 font-bold text-center">SL</th>
                                <th className="p-4 font-bold">Candidate Details</th>
                                <th className="p-4 font-bold">Passport & Staff</th>
                                <th className="p-4 font-bold">Financials</th>
                                <th className="p-4 font-bold">Status/Alerts</th>
                                <th className="p-4 font-bold text-center w-36">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="text-sm">
                            {(activeTab === 'apply' ? applyList : issuedList).map((item, index) => {
                                const showWarning = activeTab === 'issued' && item._showWarning;
                                const isExpiringSoon = activeTab === 'issued' && item._isExpiringSoon;
                                
                                return (
                                    <tr key={item.id} className={`border-b hover:bg-gray-50 transition ${item.status === 'Delivered' ? 'bg-gray-50/50 opacity-60' : isExpiringSoon ? 'bg-red-50/50' : showWarning ? 'bg-yellow-50/30' : ''}`}>
                                        <td className="p-4 text-center font-black text-gray-400">{(page * ITEMS_PER_PAGE) + index + 1}</td>
                                        <td className="p-4">
                                            <p className={`font-bold uppercase ${item.status === 'Delivered' ? 'text-gray-500 line-through' : 'text-gray-800'}`}>{item.name}</p>
                                            <p className="text-[10px] font-mono text-gray-400">ID: #{item.unique_id}</p>
                                        </td>
                                        <td className="p-4">
                                            <p className="font-mono font-bold">{item.passport_no}</p>
                                            <p className="text-xs text-gray-500 mt-1">Staff: <span className="font-semibold bg-gray-100 px-1 rounded">{item.staff}</span></p>
                                        </td>
                                        <td className="p-4">
                                            <p className="font-bold text-green-600">{item._paidAmount} ৳</p>
                                            <p className="text-[10px] text-gray-400 uppercase mt-1">Total Paid</p>
                                        </td>
                                        <td className="p-4 max-w-[220px]">
                                            <span className={`inline-block text-[10px] font-black px-2 py-1 rounded uppercase border ${item.status === 'Visa Requested' ? 'bg-orange-100 text-orange-700 border-orange-200' : item.status === 'In-Processing' ? 'bg-blue-100 text-blue-700 border-blue-200' : item.status === 'Delivered' ? 'bg-gray-200 text-gray-500 border-gray-300' : 'bg-green-100 text-green-700 border-green-200'}`}>{item.status}</span>
                                            {item.visa_issued_date && item.status !== 'Delivered' && <p className="text-[10px] mt-1 text-gray-500 font-bold">📅 {formatDate(item.visa_issued_date)}</p>}
                                            
                                            {isExpiringSoon && item.status !== 'Delivered' && (
                                                <div className="mt-2 bg-red-100 border border-red-300 p-2 rounded-lg">
                                                    <p className="text-[10px] font-black text-red-700 uppercase flex items-center gap-1">🚨 Visa Expiring Soon</p>
                                                    <p className="text-[10px] text-red-800 font-semibold leading-snug mt-0.5"><span className="font-black">{item._bnDaysPassed} দিন</span> পার হয়েছে!</p>
                                                </div>
                                            )}

                                            {!isExpiringSoon && showWarning && item.status !== 'Delivered' && <p className="text-[10px] mt-1 text-red-600 font-bold leading-tight">⚠️ {item._bnDaysPassed} দিন পার হয়েছে!</p>}
                                        </td>
                                        
                                        <td className="p-4 text-center">
                                            <div className="flex flex-col gap-2 items-center justify-center">
                                                
                                                {/* 🎯 Desktop Takamol Lock Logic */}
                                                {activeTab === 'apply' && item.status === 'Visa Requested' && (
                                                    item.takamol_status === 'PASSED' ? (
                                                        <button onClick={() => handleAcceptProcess(item.id, item.name)} className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-[10px] font-bold uppercase w-full shadow-sm">
                                                            📥 Accept
                                                        </button>
                                                    ) : (
                                                        <button onClick={handleLockedVisaClick} className="px-3 py-1.5 bg-gray-100 text-gray-400 text-[10px] uppercase font-bold rounded cursor-not-allowed border border-gray-200 flex items-center justify-center gap-1 w-full" title="Takamol Pending">
                                                            <Lock size={12}/> Locked
                                                        </button>
                                                    )
                                                )}

                                                {activeTab === 'apply' && item.status === 'In-Processing' && <button onClick={() => handleVisaIssued(item)} className="px-3 py-1.5 bg-green-500 hover:bg-green-600 text-white rounded text-[10px] font-bold uppercase w-full shadow-sm">✈️ Visa Issued</button>}
                                                {activeTab === 'issued' && item.status !== 'Delivered' && (
                                                    <>
                                                        <button onClick={() => setWaModalConfig({isOpen: true, item})} className={`px-3 py-1.5 rounded text-[10px] font-bold uppercase w-full border transition ${isExpiringSoon ? 'bg-red-600 text-white hover:bg-red-700' : showWarning ? 'bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-100' : 'bg-green-50 text-green-700 border-green-200 hover:bg-green-100'}`}>💬 Msg (Staff)</button>
                                                        <button onClick={() => handleDelivered(item.id, item.name)} className="px-3 py-1.5 bg-gray-800 hover:bg-gray-900 text-white rounded text-[10px] font-bold uppercase w-full shadow-md">📦 Delivered</button>
                                                    </>
                                                )}
                                                
                                                {/* 🎯 Desktop Work Management Indicator */}
                                                {item.status === 'Delivered' && (
                                                    <span className="text-[9px] font-black text-indigo-500 bg-indigo-50 px-2 py-1.5 rounded uppercase tracking-widest flex items-center justify-center gap-1.5 border border-indigo-100 w-full text-center shadow-sm">
                                                        <Briefcase size={12}/> In Work Mgt.
                                                    </span>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>

                {/* MOBILE CARD VIEW */}
                <div className="grid grid-cols-1 md:hidden gap-4">
                    {(activeTab === 'apply' ? applyList : issuedList).map((item, index) => {
                        const showWarning = activeTab === 'issued' && item._showWarning;
                        const isExpiringSoon = activeTab === 'issued' && item._isExpiringSoon;

                        return (
                        <div key={`mob-${item.id}`} className={`bg-white p-5 rounded-2xl shadow-sm border relative overflow-hidden transition ${item.status === 'Delivered' ? 'opacity-70' : isExpiringSoon ? 'border-red-400 shadow-red-100' : showWarning ? 'border-orange-300 shadow-orange-100' : 'border-gray-100'}`}>
                            <div className="flex justify-between items-start mb-3">
                                <div className="flex items-center gap-2">
                                    <span className="font-bold text-xs bg-gray-200 text-gray-600 px-2.5 py-0.5 rounded-full">{(page * ITEMS_PER_PAGE) + index + 1}</span>
                                    <span className="font-mono text-[10px] text-gray-400 font-bold bg-gray-50 px-2 py-0.5 rounded">#{item.unique_id}</span>
                                </div>
                                <span className={`text-[10px] font-black px-2 py-0.5 rounded uppercase border ${item.status === 'Visa Requested' ? 'bg-orange-100 text-orange-700 border-orange-200' : item.status === 'In-Processing' ? 'bg-blue-100 text-blue-700 border-blue-200' : item.status === 'Delivered' ? 'bg-gray-200 text-gray-500 border-gray-300' : 'bg-green-100 text-green-700 border-green-200'}`}>{item.status}</span>
                            </div>

                            <h3 className={`font-black uppercase text-lg leading-tight mb-2 ${item.status === 'Delivered' ? 'text-gray-500 line-through' : 'text-gray-800'}`}>{item.name}</h3>
                            <div className="space-y-1 text-xs mb-4">
                                <p className="flex justify-between"><span className="text-gray-400">Passport:</span> <span className="font-mono font-bold">{item.passport_no}</span></p>
                                <p className="flex justify-between"><span className="text-gray-400">Total Paid:</span> <span className="font-bold text-green-600">{item._paidAmount} ৳</span></p>
                                <p className="flex justify-between"><span className="text-gray-400">Staff Agent:</span> <span className="font-bold bg-gray-100 px-1 rounded">{item.staff}</span></p>
                                {item.visa_issued_date && item.status !== 'Delivered' && <p className="flex justify-between"><span className="text-gray-400">Issue Date:</span> <span className="font-bold text-blue-600">{formatDate(item.visa_issued_date)}</span></p>}
                            </div>

                            {/* ৫. ভিসা মেয়াদের এলার্ট (Mobile) */}
                            {isExpiringSoon && item.status !== 'Delivered' && (
                                <div className="mb-4 bg-red-50 border border-red-300 p-3 rounded-xl shadow-inner">
                                    <p className="text-[11px] font-black text-red-600 uppercase mb-1 flex items-center gap-1">🚨 Visa Expiring Soon</p>
                                    <p className="text-[11px] text-red-800 font-bold leading-snug">ভিসা ইস্যু হওয়ার <span className="font-black">{item._bnDaysPassed} দিন</span> পার হয়েছে! দ্রুত ফ্লাইট দেওয়ার ব্যবস্থা করুন।</p>
                                </div>
                            )}

                            {!isExpiringSoon && showWarning && item.status !== 'Delivered' && (
                                <div className="mb-4 bg-orange-50 border border-orange-200 p-3 rounded-xl">
                                    <p className="text-[10px] font-black text-orange-600 uppercase mb-1 flex items-center gap-1">⚠️ Payment Alert</p>
                                    <p className="text-[11px] text-orange-800 font-semibold leading-snug">ভিসা ইস্যু হওয়ার <span className="font-black">{item._bnDaysPassed} দিন</span> পার হয়েছে, কিন্তু পর্যাপ্ত পেমেন্ট জমা হয়নি!</p>
                                </div>
                            )}

                            {activeTab === 'apply' && (
                                <div className="border-t border-dashed pt-4 flex flex-col gap-2">
                                    {/* 🎯 Mobile Takamol Lock Logic */}
                                    {item.status === 'Visa Requested' && (
                                        item.takamol_status === 'PASSED' ? (
                                            <button onClick={() => handleAcceptProcess(item.id, item.name)} className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black uppercase tracking-wider shadow-lg active:scale-95 transition">
                                                📥 Accept & Process
                                            </button>
                                        ) : (
                                            <button onClick={handleLockedVisaClick} className="w-full py-3 bg-gray-100 rounded-xl text-[11px] font-black uppercase tracking-wider shadow-sm transition border border-gray-200 flex justify-center items-center gap-2 cursor-not-allowed text-gray-400">
                                                <Lock size={14}/> LOCKED (TAKAMOL PENDING)
                                            </button>
                                        )
                                    )}
                                    {item.status === 'In-Processing' && <button onClick={() => handleVisaIssued(item)} className="w-full py-3 bg-green-500 hover:bg-green-600 text-white rounded-xl text-xs font-black uppercase tracking-wider shadow-lg active:scale-95 transition">✈️ Mark as Visa Issued</button>}
                                </div>
                            )}

                            {activeTab === 'issued' && item.status !== 'Delivered' && (
                                <div className="border-t border-dashed pt-4 flex flex-col gap-2">
                                    <button onClick={() => setWaModalConfig({isOpen: true, item})} className={`w-full py-3 border rounded-xl text-[11px] font-black uppercase tracking-wider active:scale-95 transition ${isExpiringSoon ? 'bg-red-600 text-white hover:bg-red-700 shadow-md' : showWarning ? 'bg-orange-50 hover:bg-orange-100 text-orange-700 border-orange-200' : 'bg-green-50 hover:bg-green-100 text-green-700 border-green-200'}`}>💬 Message Send (Staff)</button>
                                    <button onClick={() => handleDelivered(item.id, item.name)} className="w-full py-3 bg-gray-800 hover:bg-gray-900 text-white rounded-xl text-[11px] font-black uppercase tracking-wider active:scale-95 transition shadow-lg">📦 Mark as Delivered</button>
                                </div>
                            )}
                            
                            {/* 🎯 Mobile Work Management Indicator */}
                            {activeTab === 'issued' && item.status === 'Delivered' && (
                                <div className="border-t border-dashed pt-4 flex flex-col gap-2">
                                    <div className="w-full py-3 bg-indigo-50 text-indigo-600 rounded-xl text-[11px] font-black uppercase tracking-wider text-center border border-indigo-100 flex items-center justify-center gap-2">
                                        <Briefcase size={14}/> MOVED TO WORK MANAGEMENT
                                    </div>
                                </div>
                            )}
                        </div>
                    )})}
                </div>

                {/* Pagination */}
                <div className="flex justify-between items-center bg-gray-50 p-4 border-t mt-4 rounded-xl">
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Page {page + 1}</span>
                    <div className="flex gap-2">
                        <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="px-4 py-1.5 bg-white border rounded-xl text-xs font-bold disabled:opacity-30 transition hover:bg-gray-50">Prev</button>
                        <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage(p => p + 1)} className="px-4 py-1.5 bg-blue-600 text-white rounded-xl text-xs font-bold disabled:opacity-30 transition hover:bg-blue-700">Next</button>
                    </div>
                </div>
            </>
        )}
      </div>

      {/* WhatsApp Message Template Modal */}
      {waModalConfig.isOpen && waModalConfig.item && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm px-4">
              <div className="bg-white rounded-3xl w-full max-w-md p-6 shadow-2xl animate-in zoom-in-95">
                  <div className="flex justify-between items-center mb-4">
                      <h3 className="font-bold text-lg text-gray-800">💬 Select Message Template</h3>
                      <button onClick={() => setWaModalConfig({isOpen: false, item: null})} className="text-gray-400 hover:text-red-500 font-bold text-xl">✕</button>
                  </div>
                  
                  <p className="text-sm text-gray-500 mb-5">Send to <span className="font-bold text-blue-600">{waModalConfig.item.staff}</span> about <span className="font-bold text-gray-800">{waModalConfig.item.name}</span></p>

                  <div className="space-y-3 mb-6">
                      <label className={`block border p-4 rounded-2xl cursor-pointer transition ${waTemplate === 'visa_ready' ? 'border-green-500 bg-green-50 ring-2 ring-green-200' : 'hover:bg-gray-50'}`}>
                          <div className="flex items-center gap-3">
                              <input type="radio" name="waTemplate" checked={waTemplate === 'visa_ready'} onChange={() => setWaTemplate('visa_ready')} className="accent-green-600 w-4 h-4"/>
                              <span className="font-bold text-sm text-green-800">✅ Visa Ready Message <span className="text-[10px] ml-1 bg-green-200 text-green-900 px-2 py-0.5 rounded-full">Staff Only</span></span>
                          </div>
                      </label>

                      <label className={`block border p-4 rounded-2xl cursor-pointer transition ${waTemplate === 'payment_warning' ? 'border-orange-500 bg-orange-50 ring-2 ring-orange-200' : 'hover:bg-gray-50'}`}>
                          <div className="flex items-center gap-3">
                              <input type="radio" name="waTemplate" checked={waTemplate === 'payment_warning'} onChange={() => setWaTemplate('payment_warning')} className="accent-orange-600 w-4 h-4"/>
                              <span className="font-bold text-sm text-orange-800">⚠️ Payment Warning <span className="text-[10px] ml-1 bg-orange-200 text-orange-900 px-2 py-0.5 rounded-full">Staff Only</span></span>
                          </div>
                      </label>
                      
                      <label className={`block border p-4 rounded-2xl cursor-pointer transition ${waTemplate === 'visa_expiry_warning' ? 'border-red-600 bg-red-50 ring-2 ring-red-200' : 'hover:bg-gray-50'}`}>
                          <div className="flex items-center gap-3">
                              <input type="radio" name="waTemplate" checked={waTemplate === 'visa_expiry_warning'} onChange={() => setWaTemplate('visa_expiry_warning')} className="accent-red-600 w-4 h-4"/>
                              <span className="font-black text-sm text-red-700">🚨 ভিসা মেয়াদের সতর্কবার্তা <span className="text-[10px] ml-1 bg-red-200 text-red-900 px-2 py-0.5 rounded-full">Staff Only</span></span>
                          </div>
                          <p className="text-[10px] text-gray-500 mt-1.5 ml-7">ভিসার মেয়াদ শেষ হওয়ার পথে, দ্রুত ফ্লাইট দেওয়ার নোটিশ।</p>
                      </label>
                  </div>

                  <button onClick={executeWaMessage} className="w-full py-4 bg-[#25D366] hover:bg-[#128C7E] text-white rounded-xl font-black uppercase tracking-wider shadow-lg active:scale-95 transition flex justify-center items-center gap-2">
                      Send to WhatsApp
                  </button>
              </div>
          </div>
      )}
    </div>
  );
}