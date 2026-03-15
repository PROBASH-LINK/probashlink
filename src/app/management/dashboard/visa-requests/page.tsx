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
  const[requests, setRequests] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  
  const[searchTerm, setSearchTerm] = useState("");
  const deferredSearchTerm = useDeferredValue(searchTerm);
  
  const[selectedStaff, setSelectedStaff] = useState(""); 
  const [activeTab, setActiveTab] = useState<'apply' | 'issued'>('apply');

  const [waModalConfig, setWaModalConfig] = useState<{isOpen: boolean, item: any}>({isOpen: false, item: null});
  const[waTemplate, setWaTemplate] = useState<'visa_ready' | 'payment_warning' | 'visa_expiry_warning'>('visa_ready');

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    const sessionUser = JSON.parse(localStorage.getItem("currentUser") || "{}");
    if (sessionUser.role !== "Admin" && sessionUser.role !== "HR") return router.replace("/management/dashboard");

    // 🚀 অপটিমাইজেশন: '*' এর বদলে শুধুমাত্র প্রয়োজনীয় কলামগুলো সিলেক্ট করা হয়েছে, এতে লোডিং অনেক ফাস্ট হবে।
    const { data, error } = await supabase
      .from('passport_list')
      .select('id, name, passport_no, unique_id, status, amount, due, visa_issued_date, staff, mobile, category')
      .in('status',['Visa Requested', 'In-Processing', 'Visa Issued'])
      .order('id', { ascending: false });

    if (!error && data) {
        // ৪. ফুল পেমেন্টে অটো-ডেলিভারি
        const autoDeliverItems = data.filter(r => r.status === 'Visa Issued' && (r.due === null || r.due <= 0) && r.amount > 0);
        if (autoDeliverItems.length > 0) {
            const autoDeliverIds = autoDeliverItems.map(r => r.id);
            supabase.from('passport_list').update({ status: 'Delivered' }).in('id', autoDeliverIds).then(() => {
                autoDeliverItems.forEach(item => logActivity('UPDATE', 'Visa Process', `${item.name}'s Passport Auto Delivered`));
            });
            setRequests(data.filter(r => !autoDeliverIds.includes(r.id)));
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
  },[fetchRequests]);

  const handleTabChange = useCallback((tab: 'apply' | 'issued') => {
      setActiveTab(tab);
  },[]);

  // ৩. ম্যানুয়াল মেসেজ ফাংশন (API এর মাধ্যমে)
  const executeWaMessage = async () => {
    const item = waModalConfig.item;
    const toastId = toast.loading('মেসেজ পাঠানো হচ্ছে...');
    setWaModalConfig({ isOpen: false, item: null });

    try {
        // ফিক্স ১: .single() এর বদলে .maybeSingle() ব্যবহার করা হয়েছে, যাতে স্টাফ খুঁজে না পেলে ক্র্যাশ না করে।
        const { data: staffData } = await supabase
            .from('staff_list')
            .select('phone')
            .eq('name', item.staff || '')
            .maybeSingle();

        let rawStaffPhone = staffData?.phone || "";
        let staffPhone = rawStaffPhone;
        if (staffPhone.startsWith("01")) staffPhone = "88" + staffPhone;

        let displayStaffPhone = rawStaffPhone || "অফিস নাম্বার"; 

        let customerPhone = item.mobile || "";
        if (customerPhone && customerPhone.startsWith("01")) customerPhone = "88" + customerPhone;

        let sentToAnyone = false;

        // ফিক্স ২: API কলটি আলাদা একটি ফাংশনে রাখা হয়েছে, যাতে সফল/ব্যর্থ ট্র্যাক করা যায়
        const sendMsg = async (phone: string, message: string, target: string) => {
            const res = await fetch('/api/send-whatsapp', {
                method: 'POST', 
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ phone, message, target })
            });
            if (!res.ok) throw new Error("API Request Failed");
            sentToAnyone = true;
        };

        if (waTemplate === 'payment_warning') {
            const paidAmount = item._paidAmount || 0;
            const daysPassed = item._daysPassed || 0;

            if (staffPhone) {
                const staffMsg = `⚠️ জরুরী নোটিশ:\nHello ${item.staff || 'Staff'}, আপনার ক্যান্ডিডেট ${item.name} (PP: ${item.passport_no})-এর ভিসা স্ট্যাম্পিং হওয়ার ${toBnNum(daysPassed)} দিন পার হয়ে গেছে। পেমেন্ট হয়েছে মাত্র ${toBnNum(paidAmount)} ৳।\nদয়া করে দ্রুত ক্যান্ডিডেটের পেমেন্ট জমা করার ব্যবস্থা করুন।\n• AL ISLAH INT. RL-1628`;
                await sendMsg(staffPhone, staffMsg, 'staff');
            }
            if (customerPhone) {
                const staffName = item.staff || "অফিস প্রতিনিধি";
                const customerMsg = `⚠️ *চূড়ান্ত সতর্কতা (Final Warning):*\n\nপ্রিয় ${item.name} (পাসপোর্ট: ${item.passport_no}),\nআপনার ভিসা স্ট্যাম্পিং সম্পন্ন হওয়ার পর ইতিমধ্যে ${toBnNum(daysPassed)} দিন পার হয়ে গেছে। কিন্তু এ পর্যন্ত আপনার পেমেন্ট জমা হয়েছে মাত্র ${toBnNum(paidAmount)} ৳, যা সম্পূর্ণ অগ্রহণযোগ্য。\n\nদয়া করে অতি দ্রুত আমাদের অফিস প্রতিনিধি *${staffName}* (মোবাইল: *${displayStaffPhone}*) এর সাথে যোগাযোগ করে আপনার বকেয়া পেমেন্ট জমা করার ব্যবস্থা করুন।\n\n🚨 *সতর্কতা:* নির্ধারিত সময়ের মধ্যে পেমেন্ট ক্লিয়ার না হলে আপনার প্রসেসিং স্থগিত করা হবে এবং ভিসা বাতিল (Cancel) করার পদক্ষেপ নেওয়া হবে। এর সম্পূর্ণ দায়ভার আপনার উপর বর্তাবে।\n\n• AL ISLAH INTERNATIONAL (RL-1628)`;
                await sendMsg(customerPhone, customerMsg, 'customer');
            }
        } 
        else if (waTemplate === 'visa_expiry_warning') {
            if (staffPhone) {
                const expiryMsg = `🚨 *জরুরী নোটিশ (ভিসা মেয়াদ শেষ হওয়ার পথে):*\n\nHello ${item.staff || 'Staff'}, আপনার ক্যান্ডিডেট *${item.name}* (PP: ${item.passport_no})-এর ভিসা স্ট্যাম্পিং হওয়ার ইতিমধ্যে *${toBnNum(item._daysPassed || 0)} দিন* পার হয়ে গেছে।\n\nভিসার মেয়াদ আর মাত্র কয়েক দিন আছে। দয়া করে দ্রুত এই ক্যান্ডিডেটের ফ্লাইট দেওয়ার ব্যবস্থা করুন।\n\n⚠️ *সতর্কতা:* অন্যথায় ভিসা এক্সপায়ার হয়ে যেতে পারে। ভিসা এক্সপায়ার হলে কর্তৃপক্ষ এর জন্য কোনোভাবেই দায়ী থাকবে না।\n\n- *AL ISLAH INT. RL-1628*`;
                await sendMsg(staffPhone, expiryMsg, 'staff');
            }
        } 
        else if (waTemplate === 'visa_ready') {
            if (staffPhone) {
                const msg = `Hello ${item.staff || 'Staff'}, আপনার ক্যান্ডিডেট *${item.name}* (PP: ${item.passport_no})-এর *${item.category || 'ভিসা'}* ভিসা স্ট্যাম্পিং সম্পন্ন হয়েছে। ✅ দয়া করে ভিসার পেমেন্ট সংগ্রহ করুন। - *AL ISLAH INT. RL-1628*`;
                await sendMsg(staffPhone, msg, 'staff');
            }
        }

        // ফিক্স ৩: কোনো নাম্বারই না পেলে আলাদা ওয়ার্নিং দেখাবে
        if (sentToAnyone) {
            toast.success('সফলভাবে মেসেজ পাঠানো হয়েছে!', { id: toastId });
        } else {
            toast.error('মেসেজ পাঠানোর জন্য স্টাফ বা কাস্টমারের সঠিক মোবাইল নাম্বার পাওয়া যায়নি!', { id: toastId });
        }

    } catch (err) {
        toast.error('মেসেজ পাঠাতে সমস্যা হয়েছে!', { id: toastId });
        console.error("WhatsApp Error: ", err);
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
        await logActivity('UPDATE', 'Visa Process', `${name} is now In-Processing`);
        fetchRequests();
    }
  };

  // ২. "Visa Issued" বাটনে অটো-মেসেজ (Staff WhatsApp)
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
        await logActivity('UPDATE', 'Visa Process', `${item.name}'s Visa Issued`);
        await fetchRequests();

        // 🚀 অটো মেসেজ
        const { data: staffData } = await supabase.from('staff_list').select('phone').eq('name', item.staff).single();
        if (staffData?.phone) {
            let staffPhone = staffData.phone.startsWith("01") ? "88" + staffData.phone : staffData.phone;
            const msg = `Hello ${item.staff}, আপনার ক্যান্ডিডেট *${item.name}* (PP: ${item.passport_no})-এর *${item.category}* ভিসা স্ট্যাম্পিং সম্পন্ন হয়েছে। ✅ দয়া করে ভিসার পেমেন্ট সংগ্রহ করুন। - *AL ISLAH INT. RL-1628*`;
            
            fetch('/api/send-whatsapp', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ phone: staffPhone, message: msg, target: 'staff' })
            }).catch(console.error);
        }
    }
  };

  const handleDelivered = async (id: number, name: string) => {
    const result = await Swal.fire({
        title: 'পাসপোর্ট ডেলিভারি?', text: `${name} এর পাসপোর্ট কি ডেলিভারি করা হয়েছে?`, icon: 'info',
        showCancelButton: true, confirmButtonColor: '#4b5563', confirmButtonText: 'হ্যাঁ, ডেলিভারি সম্পন্ন', cancelButtonText: 'বাতিল'
    });
    if(result.isConfirmed){
        await supabase.from('passport_list').update({ status: 'Delivered' }).eq('id', id);
        toast.success('Successfully Delivered!');
        fetchRequests();
    }
  };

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
            _isExpiringSoon: r.status === 'Visa Issued' && daysPassed >= 75 // 🚨 ভিসা এক্সপায়ার এলার্ট ফ্লাগ
        };
    });
  }, [requests]);

  const { applyList, issuedList } = useMemo(() => {
    const apply: any[] =[]; const issued: any[] =[];
    processedRequests.forEach(r => {
        if (r.status === 'Visa Requested' || r.status === 'In-Processing') apply.push(r);
        // ৩. অটো হাইড লজিক: পেমেন্ট ৫০ হাজারের কম হলে দেখাবে, অথবা ৭৫ দিন পার হলে (এক্সপায়ার অ্যালার্ট) অবশ্যই দেখাবে
        else if (r.status === 'Visa Issued') {
            if (r._paidAmount < 50000 || r._isExpiringSoon) {
                issued.push(r);
            }
        }
    });
    return { applyList: apply, issuedList: issued };
  }, [processedRequests]);

  const staffList = useMemo(() => Array.from(new Set(requests.map(r => r.staff).filter(Boolean))),[requests]);
  const baseList = activeTab === 'apply' ? applyList : issuedList;

  const currentList = useMemo(() => {
    return baseList.filter(item => {
        const matchesSearch = item.name.toLowerCase().includes(deferredSearchTerm.toLowerCase()) || item.passport_no.toLowerCase().includes(deferredSearchTerm.toLowerCase());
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
                    <select value={selectedStaff} onChange={(e) => setSelectedStaff(e.target.value)} className="px-3 py-2 text-sm border rounded-lg outline-none bg-gray-50">
                        <option value="">All Staffs</option>
                        {staffList.map(staff => <option key={staff as string} value={staff as string}>{staff as string}</option>)}
                    </select>
                    <input type="text" placeholder="নাম বা পাসপোর্ট খুঁজুন..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="w-full md:w-64 px-3 py-2 text-sm border rounded-lg outline-none bg-gray-50" />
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
                {searchTerm || selectedStaff ? 'কোনো ডাটা পাওয়া যায়নি!' : activeTab === 'apply' ? 'কোনো নতুন ভিসার রিকোয়েস্ট নেই!' : 'এই মুহূর্তে শো করার মতো কোনো ভিসা নেই! (যাদের পেমেন্ট ৫০ হাজারের বেশি তারা হাইড করা আছে)'}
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
                            {currentList.map((item, index) => {
                                const showWarning = activeTab === 'issued' && item._showWarning;
                                const isExpiringSoon = activeTab === 'issued' && item._isExpiringSoon;
                                
                                return (
                                    <tr key={item.id} className={`border-b hover:bg-gray-50 transition ${isExpiringSoon ? 'bg-red-50/50' : showWarning ? 'bg-yellow-50/30' : ''}`}>
                                        {/* ১. সিরিয়াল নাম্বার (SL) */}
                                        <td className="p-4 text-center font-black text-gray-400">{index + 1}</td>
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
                                        <td className="p-4 max-w-[220px]">
                                            <span className={`inline-block text-[10px] font-black px-2 py-1 rounded uppercase border ${item.status === 'Visa Requested' ? 'bg-orange-100 text-orange-700 border-orange-200' : item.status === 'In-Processing' ? 'bg-blue-100 text-blue-700 border-blue-200' : 'bg-green-100 text-green-700 border-green-200'}`}>{item.status}</span>
                                            {item.visa_issued_date && <p className="text-[10px] mt-1 text-gray-500 font-bold">📅 {formatDate(item.visa_issued_date)}</p>}
                                            
                                            {/* ৫. ভিসা মেয়াদের এলার্ট */}
                                            {isExpiringSoon && (
                                                <div className="mt-2 bg-red-100 border border-red-300 p-2 rounded-lg">
                                                    <p className="text-[10px] font-black text-red-700 uppercase flex items-center gap-1">🚨 Visa Expiring Soon</p>
                                                    <p className="text-[10px] text-red-800 font-semibold leading-snug mt-0.5"><span className="font-black">{item._bnDaysPassed} দিন</span> পার হয়েছে!</p>
                                                </div>
                                            )}

                                            {!isExpiringSoon && showWarning && <p className="text-[10px] mt-1 text-red-600 font-bold leading-tight">⚠️ {item._bnDaysPassed} দিন পার হয়েছে!</p>}
                                        </td>
                                        
                                        <td className="p-4 text-center">
                                            <div className="flex flex-col gap-2 items-center justify-center">
                                                {activeTab === 'apply' && item.status === 'Visa Requested' && <button onClick={() => handleAcceptProcess(item.id, item.name)} className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-[10px] font-bold uppercase w-full shadow-sm">📥 Accept</button>}
                                                {activeTab === 'apply' && item.status === 'In-Processing' && <button onClick={() => handleVisaIssued(item)} className="px-3 py-1.5 bg-green-500 hover:bg-green-600 text-white rounded text-[10px] font-bold uppercase w-full shadow-sm">✈️ Visa Issued</button>}
                                                {activeTab === 'issued' && (
                                                    <>
                                                        <button onClick={() => setWaModalConfig({isOpen: true, item})} className={`px-3 py-1.5 rounded text-[10px] font-bold uppercase w-full border transition ${isExpiringSoon ? 'bg-red-600 text-white hover:bg-red-700' : showWarning ? 'bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-100' : 'bg-green-50 text-green-700 border-green-200 hover:bg-green-100'}`}>💬 Msg (WA)</button>
                                                        <button onClick={() => handleDelivered(item.id, item.name)} className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded text-[10px] font-bold uppercase w-full">📦 Delivered</button>
                                                    </>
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
                        const isExpiringSoon = activeTab === 'issued' && item._isExpiringSoon;

                        return (
                        <div key={`mob-${item.id}`} className={`bg-white p-5 rounded-2xl shadow-sm border relative overflow-hidden transition ${isExpiringSoon ? 'border-red-400 shadow-red-100' : showWarning ? 'border-orange-300 shadow-orange-100' : 'border-gray-100'}`}>
                            <div className="flex justify-between items-start mb-3">
                                <div className="flex items-center gap-2">
                                    <span className="font-bold text-xs bg-gray-200 text-gray-600 px-2.5 py-0.5 rounded-full">{index + 1}</span>
                                    <span className="font-mono text-[10px] text-gray-400 font-bold bg-gray-50 px-2 py-0.5 rounded">#{item.unique_id}</span>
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

                            {/* ৫. ভিসা মেয়াদের এলার্ট (Mobile) */}
                            {isExpiringSoon && (
                                <div className="mb-4 bg-red-50 border border-red-300 p-3 rounded-xl shadow-inner">
                                    <p className="text-[11px] font-black text-red-600 uppercase mb-1 flex items-center gap-1">🚨 Visa Expiring Soon</p>
                                    <p className="text-[11px] text-red-800 font-bold leading-snug">ভিসা ইস্যু হওয়ার <span className="font-black">{item._bnDaysPassed} দিন</span> পার হয়েছে! দ্রুত ফ্লাইট দেওয়ার ব্যবস্থা করুন।</p>
                                </div>
                            )}

                            {!isExpiringSoon && showWarning && (
                                <div className="mb-4 bg-orange-50 border border-orange-200 p-3 rounded-xl">
                                    <p className="text-[10px] font-black text-orange-600 uppercase mb-1 flex items-center gap-1">⚠️ Payment Alert</p>
                                    <p className="text-[11px] text-orange-800 font-semibold leading-snug">ভিসা ইস্যু হওয়ার <span className="font-black">{item._bnDaysPassed} দিন</span> পার হয়েছে, কিন্তু পর্যাপ্ত পেমেন্ট জমা হয়নি!</p>
                                </div>
                            )}

                            {activeTab === 'apply' && (
                                <div className="border-t border-dashed pt-4 flex flex-col gap-2">
                                    {item.status === 'Visa Requested' && <button onClick={() => handleAcceptProcess(item.id, item.name)} className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black uppercase tracking-wider shadow-lg active:scale-95 transition">📥 Accept & Process</button>}
                                    {item.status === 'In-Processing' && <button onClick={() => handleVisaIssued(item)} className="w-full py-3 bg-green-500 hover:bg-green-600 text-white rounded-xl text-xs font-black uppercase tracking-wider shadow-lg active:scale-95 transition">✈️ Mark as Visa Issued</button>}
                                </div>
                            )}

                            {activeTab === 'issued' && (
                                <div className="border-t border-dashed pt-4 flex flex-col gap-2">
                                    <button onClick={() => setWaModalConfig({isOpen: true, item})} className={`w-full py-3 border rounded-xl text-[11px] font-black uppercase tracking-wider active:scale-95 transition ${isExpiringSoon ? 'bg-red-600 text-white hover:bg-red-700 shadow-md' : showWarning ? 'bg-orange-50 hover:bg-orange-100 text-orange-700 border-orange-200' : 'bg-green-50 hover:bg-green-100 text-green-700 border-green-200'}`}>💬 Message Send (WA)</button>
                                    <button onClick={() => handleDelivered(item.id, item.name)} className="w-full py-3 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-xl text-[11px] font-black uppercase tracking-wider active:scale-95 transition">📦 Mark as Delivered</button>
                                </div>
                            )}
                        </div>
                    )})}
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
                              <span className="font-bold text-sm text-green-800">✅ Visa Ready Message</span>
                          </div>
                      </label>

                      <label className={`block border p-4 rounded-2xl cursor-pointer transition ${waTemplate === 'payment_warning' ? 'border-orange-500 bg-orange-50 ring-2 ring-orange-200' : 'hover:bg-gray-50'}`}>
                          <div className="flex items-center gap-3">
                              <input type="radio" name="waTemplate" checked={waTemplate === 'payment_warning'} onChange={() => setWaTemplate('payment_warning')} className="accent-orange-600 w-4 h-4"/>
                              <span className="font-bold text-sm text-orange-800">⚠️ Payment Warning (Staff & Client)</span>
                          </div>
                      </label>
                      
                      {/* ৫. ম্যানুয়াল মেসেজ: ভিসা এক্সপায়ারি টেমপ্লেট */}
                      <label className={`block border p-4 rounded-2xl cursor-pointer transition ${waTemplate === 'visa_expiry_warning' ? 'border-red-600 bg-red-50 ring-2 ring-red-200' : 'hover:bg-gray-50'}`}>
                          <div className="flex items-center gap-3">
                              <input type="radio" name="waTemplate" checked={waTemplate === 'visa_expiry_warning'} onChange={() => setWaTemplate('visa_expiry_warning')} className="accent-red-600 w-4 h-4"/>
                              <span className="font-black text-sm text-red-700">🚨 ভিসা মেয়াদের সতর্কবার্তা (৭৫ দিন)</span>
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