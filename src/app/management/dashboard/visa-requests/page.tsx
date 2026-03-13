// ফাইল পাথ: src/app/management/dashboard/visa-requests/page.tsx
"use client";

import { useState, useEffect, useCallback, useMemo, useDeferredValue } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activityLogger";

import toast, { Toaster } from "react-hot-toast";
import Swal from "sweetalert2";

const toBnNum = (num: number | string) => {
  const bnDigits =['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return num.toString().replace(/\d/g, (d) => bnDigits[parseInt(d)]);
};

const formatDate = (dateString: string | null) => {
  if (!dateString) return "N/A";
  const options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };
  return new Date(dateString).toLocaleDateString('en-GB', options);
};

export default function VisaRequestsPage() {
  const router = useRouter();
  const [requests, setRequests] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const[loading, setLoading] = useState(true);
  
  const[searchTerm, setSearchTerm] = useState("");
  const deferredSearchTerm = useDeferredValue(searchTerm);
  
  const [selectedStaff, setSelectedStaff] = useState(""); 
  const [activeTab, setActiveTab] = useState<'apply' | 'issued'>('apply');

  // 🔥 Data Fetch & Auto-Delivery Logic
  const fetchRequests = useCallback(async () => {
    setLoading(true);
    const sessionUser = JSON.parse(localStorage.getItem("currentUser") || "{}");
    
    if (sessionUser.role !== "Admin" && sessionUser.role !== "HR") {
        router.replace("/management/dashboard");
        return;
    }

    // UPDATE: Fetching 'mobile' to send messages to the customer
    const { data, error } = await supabase
        .from('passport_list')
        .select('id, unique_id, name, passport_no, mobile, category, staff, amount, due, status, visa_issued_date') 
        .in('status',['Visa Requested', 'In-Processing', 'Visa Issued'])
        .order('id', { ascending: false });

    if (!error && data) {
        // অটো-ডেলিভারি: পেমেন্ট ফুল ক্লিয়ার (Due <= 0) হলে অটো Delivered স্ট্যাটাস হবে
        const autoDeliverItems = data.filter(r => r.status === 'Visa Issued' && (r.due === null || r.due <= 0) && r.amount > 0);
        
        if (autoDeliverItems.length > 0) {
            const autoDeliverIds = autoDeliverItems.map(r => r.id);
            supabase.from('passport_list').update({ status: 'Delivered' }).in('id', autoDeliverIds).then(() => {
                autoDeliverItems.forEach(item => logActivity('UPDATE', 'Visa Process', `${item.name}'s Passport Auto Delivered`));
            });
            const filteredData = data.filter(r => !autoDeliverIds.includes(r.id));
            setRequests(filteredData);
        } else {
            setRequests(data);
        }
    }
    setLoading(false);
  },[router]);

  useEffect(() => {
    const session = localStorage.getItem("currentUser");
    if (session) {
        setCurrentUser(JSON.parse(session));
        fetchRequests();
    }
  }, [fetchRequests]);

  const handleTabChange = useCallback((tab: 'apply' | 'issued') => {
      setActiveTab(tab);
  },[]);

  // === ইন-প্রসেসিং ===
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
        await logActivity('UPDATE', 'Visa Process', `${name} is now In-Processing`);
        fetchRequests();
    }
  };

  // === ভিসা স্ট্যাম্পিং ও ব্যাকগ্রাউন্ড অটো WhatsApp মেসেজ ===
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
        toast.success(`${item.name} এর ভিসা ইস্যু হয়েছে!`);
        await logActivity('UPDATE', 'Visa Process', `${item.name}'s Visa Issued`);
        await fetchRequests(); 

        const toastId = toast.loading('অটোমেটিক WhatsApp মেসেজ পাঠানো হচ্ছে...');
        const { data: staffData } = await supabase.from('staff_list').select('phone').eq('name', item.staff).single();
        let phone = staffData?.phone || "";

        if (phone) {
            if (phone.startsWith("01")) phone = "88" + phone;
            const message = `Hello ${item.staff}, আপনার ক্যান্ডিডেট *${item.name}* (PP: ${item.passport_no})-এর *${item.category}* ভিসা স্ট্যাম্পিং সম্পন্ন হয়েছে। ✅ দয়া করে ভিসার পেমেন্ট সংগ্রহ করুন। - *AL ISLAH INT. RL-1628*`;

            try {
                const res = await fetch('/api/send-whatsapp', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ phone, message })
                });

                if (res.ok) {
                    toast.success(`সফলভাবে ${item.staff} কে মেসেজ পাঠানো হয়েছে!`, { id: toastId });
                } else {
                    toast.error('WhatsApp মেসেজ পাঠাতে সমস্যা হয়েছে।', { id: toastId });
                }
            } catch (err) {
                toast.error('সার্ভার এরর!', { id: toastId });
            }
        } else {
            toast.error(`দুঃখিত, ${item.staff} এর মোবাইল নম্বর ডাটাবেসে নেই!`, { id: toastId });
        }
    }
  };

  // 🔥 ম্যানুয়াল সেন্ড ওয়ার্নিং মেসেজ (স্টাফ এবং কাস্টমার উভয়কে)
  const handleSendWarning = async (item: any) => {
      const toastId = toast.loading('স্টাফ এবং কাস্টমারকে মেসেজ পাঠানো হচ্ছে...');

      // 1. Fetch Staff Phone
      const { data: staffData } = await supabase.from('staff_list').select('phone').eq('name', item.staff).single();
      let originalStaffPhone = staffData?.phone || "";

      if (!originalStaffPhone) {
          toast.error(`দুঃখিত, ${item.staff} এর মোবাইল নম্বর ডাটাবেসে নেই!`, { id: toastId });
          return;
      }

      // API এর জন্য 88 যুক্ত করা
      let apiStaffPhone = originalStaffPhone.startsWith("01") ? "88" + originalStaffPhone : originalStaffPhone;
      // কাস্টমারকে মেসেজে দেখানোর জন্য 88 রিমুভ করে শুধু 01 রাখা
      let displayStaffPhone = apiStaffPhone.startsWith("880") ? apiStaffPhone.slice(2) : originalStaffPhone;

      let customerPhone = item.mobile || "";
      if (customerPhone.startsWith("01")) customerPhone = "88" + customerPhone;

      // Calculations
      const paidAmount = (item.amount || 0) - (item.due || 0);
      let daysPassed = 0;
      if (item.visa_issued_date) {
          const diffTime = Math.abs(Date.now() - new Date(item.visa_issued_date).getTime());
          daysPassed = Math.floor(diffTime / (1000 * 60 * 60 * 24));
      }

      const bnDaysPassed = toBnNum(daysPassed);
      const bnPaidAmount = toBnNum(paidAmount);

      // 📩 Staff Message
      const staffMessage = `⚠️ জরুরী নোটিশ:\nHello ${item.staff}, আপনার ক্যান্ডিডেট ${item.name} (PP: ${item.passport_no})-এর ভিসা স্ট্যাম্পিং হওয়ার ${bnDaysPassed} দিন পার হয়ে গেছে। পেমেন্ট হয়েছে মাত্র ${bnPaidAmount} ৳।\nদয়া করে দ্রুত ক্যান্ডিডেটের পেমেন্ট জমা করার ব্যবস্থা করুন。\n•⁠  ⁠AL ISLAH INT. RL-1628`;

      // 📩 Customer Message (চূড়ান্ত সতর্কতা)
      const customerMessage = `⚠️ *চূড়ান্ত সতর্কতা (Final Warning):*\n\nপ্রিয় ${item.name} (পাসপোর্ট: ${item.passport_no}),\nআপনার ভিসা স্ট্যাম্পিং সম্পন্ন হওয়ার পর ইতিমধ্যে ${bnDaysPassed} দিন পার হয়ে গেছে। কিন্তু এ পর্যন্ত আপনার পেমেন্ট জমা হয়েছে মাত্র ${bnPaidAmount} ৳, যা সম্পূর্ণ অগ্রহণযোগ্য。\n\nদয়া করে অতি দ্রুত আমাদের অফিস প্রতিনিধি ${item.staff} (মোবাইল: ${displayStaffPhone})-এর সাথে যোগাযোগ করে আপনার বকেয়া পেমেন্ট জমা করার ব্যবস্থা করুন。\n\n🚨 *সতর্কতা:* নির্ধারিত সময়ের মধ্যে পেমেন্ট ক্লিয়ার না হলে আপনার প্রসেসিং স্থগিত করা হবে এবং আপনার ভিসা বাতিল (Cancel) করার পদক্ষেপ নেওয়া হবে। এর সম্পূর্ণ দায়ভার আপনার উপর বর্তাবে।\n\nAL ISLAH INTERNATIONAL (RL-1628)`;

      try {
          // Send to Staff
          await fetch('/api/send-whatsapp', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ phone: apiStaffPhone, message: staffMessage })
          });

          // Send to Customer
          if (customerPhone) {
              await fetch('/api/send-whatsapp', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ phone: customerPhone, message: customerMessage })
              });
          }

          toast.success(`সফলভাবে ক্লায়েন্ট এবং স্টাফকে রিমাইন্ডার পাঠানো হয়েছে!`, { id: toastId });
      } catch (err) {
          toast.error('সার্ভার এরর!', { id: toastId });
      }
  };

  // 🔥 Performance & Filter Logic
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
            ...r,
            _paidAmount: paidAmount,
            _bnDaysPassed: toBnNum(daysPassed),
            _showWarning: r.status === 'Visa Issued' && daysPassed >= 3 && paidAmount < 100000 
        };
    });
  },[requests]);

  const { applyList, issuedList } = useMemo(() => {
    const apply: any[] =[];
    const issued: any[] =[];
    processedRequests.forEach(r => {
        if (r.status === 'Visa Requested' || r.status === 'In-Processing') apply.push(r);
        else if (r.status === 'Visa Issued' && r._paidAmount <= 90000) issued.push(r);
    });
    return { applyList: apply, issuedList: issued };
  }, [processedRequests]);

  const staffList = useMemo(() => Array.from(new Set(requests.map(r => r.staff).filter(Boolean))),[requests]);
  const baseList = activeTab === 'apply' ? applyList : issuedList;

  const currentList = useMemo(() => {
    return baseList.filter(item => {
        const matchesSearch = item.name.toLowerCase().includes(deferredSearchTerm.toLowerCase()) || 
                              item.passport_no.toLowerCase().includes(deferredSearchTerm.toLowerCase());
        const matchesStaff = selectedStaff === "" || item.staff === selectedStaff;
        return matchesSearch && matchesStaff;
    });
  },[baseList, deferredSearchTerm, selectedStaff]);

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
                    <h1 className="text-xl font-extrabold text-gray-800">Visa Processing Center ✈️</h1>
                </div>
                
                <div className="w-full md:w-auto flex flex-col md:flex-row gap-3">
                    <select value={selectedStaff} onChange={(e) => setSelectedStaff(e.target.value)} className="px-3 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50">
                        <option value="">All Staffs</option>
                        {staffList.map(staff => <option key={staff as string} value={staff as string}>{staff as string}</option>)}
                    </select>
                    <input type="text" placeholder="নাম বা পাসপোর্ট খুঁজুন..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="w-full md:w-64 px-3 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50" />
                </div>
            </div>
            
            <div className="flex gap-4 border-b border-gray-200 overflow-x-auto whitespace-nowrap">
                <button onClick={() => handleTabChange('apply')} className={`pb-3 px-2 text-sm font-bold uppercase tracking-wider border-b-2 transition ${activeTab === 'apply' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-400 hover:text-gray-600'}`}>
                    Visa Apply <span className="ml-1 bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full text-[10px]">{applyList.length}</span>
                </button>
                <button onClick={() => handleTabChange('issued')} className={`pb-3 px-2 text-sm font-bold uppercase tracking-wider border-b-2 transition ${activeTab === 'issued' ? 'border-green-600 text-green-600' : 'border-transparent text-gray-400 hover:text-gray-600'}`}>
                    Visa Issued <span className="ml-1 bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full text-[10px]">{issuedList.length}</span>
                </button>
            </div>
        </div>
      </div>

      <div className="px-4 max-w-7xl mx-auto w-full">
        {loading ? <SkeletonLoader /> : currentList.length === 0 ? (
            <div className="text-center mt-20 text-gray-400 font-bold flex flex-col items-center gap-2">
                <span className="text-4xl opacity-50">{activeTab === 'apply' ? '📥' : '✅'}</span>
                {searchTerm || selectedStaff ? 'কোনো ডাটা পাওয়া যায়নি!' : activeTab === 'apply' ? 'কোনো নতুন ভিসার রিকোয়েস্ট নেই!' : 'এই মুহূর্তে শো করার মতো কোনো ভিসা নেই!'}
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
                                <th className="p-4 font-bold text-center w-32">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="text-sm">
                            {currentList.map((item, index) => {
                                const showWarning = activeTab === 'issued' && item._showWarning;
                                
                                return (
                                    <tr key={item.id} className={`border-b hover:bg-gray-50 transition ${showWarning ? 'bg-red-50/30' : ''}`}>
                                        <td className="p-4 text-center font-bold text-gray-500">{index + 1}</td>
                                        <td className="p-4">
                                            <p className="font-bold text-gray-800 uppercase">{item.name}</p>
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
                                        <td className="p-4 max-w-[200px]">
                                            <span className={`inline-block text-[10px] font-black px-2 py-1 rounded uppercase border ${item.status === 'Visa Requested' ? 'bg-orange-100 text-orange-700 border-orange-200' : item.status === 'In-Processing' ? 'bg-blue-100 text-blue-700 border-blue-200' : 'bg-green-100 text-green-700 border-green-200'}`}>{item.status}</span>
                                            {item.visa_issued_date && <p className="text-[10px] mt-1 text-gray-500 font-bold">📅 {formatDate(item.visa_issued_date)}</p>}
                                            {showWarning && <p className="text-[10px] mt-1 text-red-600 font-bold leading-tight">⚠️ {item._bnDaysPassed} দিন পার হয়েছে!</p>}
                                        </td>
                                        
                                        <td className="p-4 text-center">
                                            <div className="flex flex-col gap-2 items-center justify-center">
                                                {activeTab === 'apply' && item.status === 'Visa Requested' && <button onClick={() => handleAcceptProcess(item.id, item.name)} className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-[10px] font-bold uppercase w-full">📥 Accept</button>}
                                                {activeTab === 'apply' && item.status === 'In-Processing' && <button onClick={() => handleVisaIssued(item)} className="px-3 py-1.5 bg-green-500 hover:bg-green-600 text-white rounded text-[10px] font-bold uppercase w-full">✈️ Visa Issued</button>}
                                                
                                                {/* Issued ট্যাবে ম্যানুয়াল ওয়ার্নিং বাটন */}
                                                {activeTab === 'issued' && showWarning && (
                                                    <button onClick={() => handleSendWarning(item)} className="px-3 py-2 bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 rounded-lg text-[10px] font-black uppercase tracking-wider w-full flex justify-center items-center gap-1 shadow-sm transition">
                                                        🚨 Send Warning
                                                    </button>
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
                    {currentList.map((item, index) => {
                        const showWarning = activeTab === 'issued' && item._showWarning;

                        return (
                        <div key={`mob-${item.id}`} className={`bg-white p-5 rounded-2xl shadow-sm border relative overflow-hidden transition ${showWarning ? 'border-red-300 shadow-red-100' : 'border-gray-100'}`}>
                            <div className="flex justify-between items-start mb-3">
                                <div className="flex items-center gap-2">
                                    <span className="font-bold text-xs bg-gray-200 text-gray-600 px-2 py-0.5 rounded-full">{index + 1}</span>
                                    <span className="font-mono text-[10px] text-gray-400 font-bold bg-gray-50 px-2 py-0.5 rounded">ID: #{item.unique_id}</span>
                                </div>
                                <span className={`text-[10px] font-black px-2 py-0.5 rounded uppercase border ${item.status === 'Visa Requested' ? 'bg-orange-100 text-orange-700 border-orange-200' : item.status === 'In-Processing' ? 'bg-blue-100 text-blue-700 border-blue-200' : 'bg-green-100 text-green-700 border-green-200'}`}>{item.status}</span>
                            </div>

                            <h3 className="font-black text-gray-800 uppercase text-lg leading-tight mb-2">{item.name}</h3>
                            <div className="space-y-1 text-xs mb-4">
                                <p className="flex justify-between"><span className="text-gray-400">Passport:</span> <span className="font-mono font-bold">{item.passport_no}</span></p>
                                <p className="flex justify-between"><span className="text-gray-400">Total Paid:</span> <span className="font-bold text-green-600">{item._paidAmount} ৳</span></p>
                                <p className="flex justify-between"><span className="text-gray-400">Staff Agent:</span> <span className="font-bold bg-gray-100 px-1 rounded">{item.staff}</span></p>
                                {item.visa_issued_date && <p className="flex justify-between"><span className="text-gray-400">Issue Date:</span> <span className="font-bold text-blue-600">{formatDate(item.visa_issued_date)}</span></p>}
                            </div>

                            {showWarning && (
                                <div className="mb-4 bg-red-50 border border-red-200 p-3 rounded-xl">
                                    <p className="text-[10px] font-black text-red-600 uppercase mb-1 flex items-center gap-1">⚠️ Payment Alert</p>
                                    <p className="text-[11px] text-red-700 font-semibold leading-snug">ভিসা ইস্যু হওয়ার <span className="font-black">{item._bnDaysPassed} দিন</span> পার হয়েছে, কিন্তু পর্যাপ্ত পেমেন্ট জমা হয়নি!</p>
                                </div>
                            )}

                            <div className="border-t border-dashed pt-4 flex flex-col gap-2">
                                {activeTab === 'apply' && item.status === 'Visa Requested' && <button onClick={() => handleAcceptProcess(item.id, item.name)} className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black uppercase tracking-wider shadow-lg active:scale-95 transition">📥 Accept & Process</button>}
                                {activeTab === 'apply' && item.status === 'In-Processing' && <button onClick={() => handleVisaIssued(item)} className="w-full py-3 bg-green-500 hover:bg-green-600 text-white rounded-xl text-xs font-black uppercase tracking-wider shadow-lg active:scale-95 transition">✈️ Mark as Visa Issued</button>}
                                
                                {/* Issued ট্যাবে ম্যানুয়াল ওয়ার্নিং বাটন */}
                                {activeTab === 'issued' && showWarning && (
                                    <button onClick={() => handleSendWarning(item)} className="w-full py-3 bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 rounded-xl text-[11px] font-black uppercase tracking-wider shadow-sm active:scale-95 transition flex justify-center items-center gap-1">
                                        🚨 Send Final Warning
                                    </button>
                                )}
                            </div>
                        </div>
                    )})}
                </div>
            </>
        )}
      </div>

    </div>
  );
}