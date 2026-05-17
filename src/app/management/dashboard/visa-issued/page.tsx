// ফাইল পাথ: src/app/management/dashboard/visa-issued/page.tsx
"use client";

import { useState, useEffect, useCallback, useMemo, useDeferredValue } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import toast, { Toaster } from "react-hot-toast";
import Swal from "sweetalert2";
import { Briefcase, FileText, Save, X, Loader2, CheckCircle2 } from "lucide-react"; 
import { useCountry } from "@/context/CountryContext"; 
import Link from "next/link";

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

export default function VisaIssuedPage() {
  const router = useRouter();
  const { selectedCountry } = useCountry(); 

  const [requests, setRequests] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  
  const [searchTerm, setSearchTerm] = useState("");
  const deferredSearchTerm = useDeferredValue(searchTerm);
  
  const [selectedStaff, setSelectedStaff] = useState(""); 
  const [staffList, setStaffList] = useState<string[]>([]);
  
  const [issuedFilter, setIssuedFilter] = useState<"ALL" | "DUE" | "EXPIRE" | "COMPLETE">("ALL");

  const [page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);

  const [waModalConfig, setWaModalConfig] = useState<{isOpen: boolean, item: any}>({isOpen: false, item: null});
  const [waTemplate, setWaTemplate] = useState<'visa_ready' | 'payment_warning' | 'visa_expiry_warning'>('visa_ready');

  // === 🚀 BMET Training States ===
  const [bmetModal, setBmetModal] = useState({ isOpen: false, item: null as any });
  const [bmetFile, setBmetFile] = useState<File | null>(null);
  const [uploadingBmet, setUploadingBmet] = useState(false);

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    const sessionUser = JSON.parse(localStorage.getItem("currentUser") || "{}");
    if (sessionUser.role !== "Admin" && sessionUser.role !== "HR") return router.replace("/management/dashboard");

    const from = page * ITEMS_PER_PAGE;
    const to = from + ITEMS_PER_PAGE - 1;

    let query = supabase.from('passport_list')
        .select('id, unique_id, name, passport_no, staff, amount, due, status, visa_issued_date, category, mobile, bmet_training_status', { count: 'exact' })
        .eq('country', selectedCountry)
        .in('status', ['Visa Issued', 'Delivered']); // 🚀 শুধু Issued ডাটা

    if (deferredSearchTerm) query = query.or(`name.ilike.%${deferredSearchTerm}%,passport_no.ilike.%${deferredSearchTerm}%`);
    if (selectedStaff) query = query.eq('staff', selectedStaff);

    const { data, count, error } = await query.order('id', { ascending: false }).range(from, to);

    if (!error && data) {
        setRequests(data);
        setTotalCount(count || 0);
    }
    setLoading(false);
  },[router, page, deferredSearchTerm, selectedStaff, selectedCountry]); 

  useEffect(() => {
    const session = localStorage.getItem("currentUser");
    if (session) {
        setCurrentUser(JSON.parse(session));
        fetchRequests();
        supabase.from('staff_list').select('name').then(({data}) => {
            if(data) setStaffList(data.map(s => s.name));
        });
    }
  },[fetchRequests]); 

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
            icon: 'success', title: 'ডেলিভারি সম্পন্ন!',
            text: `${name}-এর পাসপোর্টটি সফলভাবে ডেলিভারি হয়েছে এবং এটি অটোমেটিক Work Management পেজে স্থানান্তরিত হয়েছে।`
        });
        fetchRequests();
    }
  };

  // 🚀 BMET TRAINING UPLOAD LOGIC
  const handleSaveBmet = async () => {
    if (!bmetFile) return toast.error("Please upload the BMET Training Document.");

    setUploadingBmet(true);
    try {
        const item = bmetModal.item;
        const fileExt = bmetFile.name.split('.').pop();
        const fileName = `BMET_${item.passport_no}_${Date.now()}.${fileExt}`;
        
        const { error: uploadError } = await supabase.storage.from('tickets').upload(fileName, bmetFile);
        if (uploadError) throw new Error("Failed to upload BMET file.");

        const { error: dbError } = await supabase.from('passport_list').update({ bmet_training_status: 'DONE' }).eq('id', item.id);
        if (dbError) throw dbError;

        toast.success("✅ BMET Training & Finger Uploaded Successfully!");
        setBmetModal({ isOpen: false, item: null });
        setBmetFile(null);
        fetchRequests(); 

    } catch (err: any) { toast.error(err.message || "Something went wrong!"); } 
    finally { setUploadingBmet(false); }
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
            _isExpiringSoon: r.status === 'Visa Issued' && daysPassed >= 75 
        };
    });
  },[requests]);

  const issuedList = useMemo(() => {
    const issued: any[] =[];
    processedRequests.forEach(r => {
        if (issuedFilter === "ALL") { issued.push(r); } 
        else if (issuedFilter === "DUE" && r.status === 'Visa Issued' && r._paidAmount < 50000) { issued.push(r); } 
        else if (issuedFilter === "EXPIRE" && r.status === 'Visa Issued' && r._isExpiringSoon) { issued.push(r); } 
        else if (issuedFilter === "COMPLETE" && r.status === 'Delivered') { issued.push(r); }
    });
    return issued;
  },[processedRequests, issuedFilter]);

  const SkeletonLoader = () => (
      <div className="space-y-4">
          {[1, 2, 3].map(i => (
              <div key={i} className="animate-pulse bg-white p-5 rounded-2xl shadow-sm border border-gray-100 flex gap-4"><div className="flex-1 space-y-3"><div className="h-4 bg-gray-200 rounded w-1/4"></div><div className="h-3 bg-gray-200 rounded w-1/2"></div></div></div>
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
                    <h1 className="text-xl font-extrabold text-gray-800">Visa Processing Center <span className="text-blue-600 text-lg">({selectedCountry})</span> ✈️</h1>
                </div>
                
                <div className="w-full md:w-auto flex flex-col md:flex-row gap-3">
                    <select value={issuedFilter} onChange={(e) => {setIssuedFilter(e.target.value as any); setPage(0);}} className="px-3 py-2 text-sm border border-blue-200 rounded-lg outline-none bg-blue-50 text-blue-700 font-bold shadow-sm cursor-pointer">
                        <option value="ALL">📋 All Visas</option>
                        <option value="DUE">⚠️ Due Visas (Payment &lt; 50k)</option>
                        <option value="EXPIRE">🚨 Expire Visas (&gt; 75 Days)</option>
                        <option value="COMPLETE">✅ Complete (Delivered)</option>
                    </select>

                    <select value={selectedStaff} onChange={(e) => {setSelectedStaff(e.target.value); setPage(0);}} className="px-3 py-2 text-sm border rounded-lg outline-none bg-gray-50 font-medium text-gray-700 cursor-pointer">
                        <option value="">All Staffs</option>
                        {staffList.map(staff => <option key={staff} value={staff}>{staff}</option>)}
                    </select>
                    <input type="text" placeholder="নাম বা পাসপোর্ট খুঁজুন..." value={searchTerm} onChange={(e) => {setSearchTerm(e.target.value); setPage(0);}} className="w-full md:w-64 px-3 py-2 text-sm border rounded-lg outline-none bg-gray-50" />
                </div>
            </div>
            
            <div className="flex gap-4 border-b border-gray-200 overflow-x-auto whitespace-nowrap">
                <Link href="/management/dashboard/visa-apply" className="pb-3 px-2 text-sm font-bold uppercase tracking-wider border-b-2 border-transparent text-gray-400 hover:text-gray-600 transition">
                    Visa Apply
                </Link>
                <div className="pb-3 px-2 text-sm font-bold uppercase tracking-wider border-b-2 border-green-600 text-green-600">
                    Visa Issued <span className="ml-1 bg-green-100 text-green-700 px-2 py-0.5 rounded-full text-[10px]">{totalCount}</span>
                </div>
            </div>
        </div>
      </div>

      <div className="px-4 max-w-7xl mx-auto w-full">
        {loading ? <SkeletonLoader /> : issuedList.length === 0 ? (
            <div className="text-center mt-20 text-gray-400 font-bold flex flex-col items-center gap-2">
                <span className="text-4xl opacity-50">✅</span>
                {searchTerm || selectedStaff || issuedFilter !== "ALL" ? `কোনো ডাটা পাওয়া যায়নি (${selectedCountry})!` : `এই মুহূর্তে শো করার মতো কোনো ইস্যু করা ভিসা নেই (${selectedCountry})!`}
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
                            {issuedList.map((item, index) => {
                                const showWarning = item._showWarning;
                                const isExpiringSoon = item._isExpiringSoon;
                                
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
                                            <span className={`inline-block text-[10px] font-black px-2 py-1 rounded uppercase border ${item.status === 'Delivered' ? 'bg-gray-200 text-gray-500 border-gray-300' : 'bg-green-100 text-green-700 border-green-200'}`}>{item.status}</span>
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
                                                {item.status !== 'Delivered' && (
                                                    <>
                                                        <button onClick={() => setWaModalConfig({isOpen: true, item})} className={`px-3 py-1.5 rounded text-[10px] font-bold uppercase w-full border transition ${isExpiringSoon ? 'bg-red-600 text-white hover:bg-red-700' : showWarning ? 'bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-100' : 'bg-green-50 text-green-700 border-green-200 hover:bg-green-100'}`}>💬 Msg (Staff)</button>
                                                        
                                                        {item.bmet_training_status === 'DONE' ? (
                                                            <span className="px-3 py-1.5 bg-purple-50 text-purple-600 border border-purple-200 rounded text-[10px] font-bold uppercase w-full shadow-sm text-center flex justify-center items-center gap-1">
                                                                <CheckCircle2 size={12}/> BMET Uploaded
                                                            </span>
                                                        ) : (
                                                            <button onClick={() => setBmetModal({ isOpen: true, item })} className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded text-[10px] font-bold uppercase w-full shadow-sm flex justify-center items-center gap-1">
                                                                🎓 Upload BMET
                                                            </button>
                                                        )}

                                                        <button onClick={() => handleDelivered(item.id, item.name)} className="px-3 py-1.5 bg-gray-800 hover:bg-gray-900 text-white rounded text-[10px] font-bold uppercase w-full shadow-md">📦 Delivered</button>
                                                    </>
                                                )}
                                                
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
                    {issuedList.map((item, index) => {
                        const showWarning = item._showWarning;
                        const isExpiringSoon = item._isExpiringSoon;

                        return (
                        <div key={`mob-${item.id}`} className={`bg-white p-5 rounded-2xl shadow-sm border relative overflow-hidden transition ${item.status === 'Delivered' ? 'opacity-70' : isExpiringSoon ? 'border-red-400 shadow-red-100' : showWarning ? 'border-orange-300 shadow-orange-100' : 'border-gray-100'}`}>
                            <div className="flex justify-between items-start mb-3">
                                <div className="flex items-center gap-2">
                                    <span className="font-bold text-xs bg-gray-200 text-gray-600 px-2.5 py-0.5 rounded-full">{(page * ITEMS_PER_PAGE) + index + 1}</span>
                                    <span className="font-mono text-[10px] text-gray-400 font-bold bg-gray-50 px-2 py-0.5 rounded">#{item.unique_id}</span>
                                </div>
                                <span className={`text-[10px] font-black px-2 py-0.5 rounded uppercase border ${item.status === 'Delivered' ? 'bg-gray-200 text-gray-500 border-gray-300' : 'bg-green-100 text-green-700 border-green-200'}`}>{item.status}</span>
                            </div>

                            <h3 className={`font-black uppercase text-lg leading-tight mb-2 ${item.status === 'Delivered' ? 'text-gray-500 line-through' : 'text-gray-800'}`}>{item.name}</h3>
                            <div className="space-y-1 text-xs mb-4">
                                <p className="flex justify-between"><span className="text-gray-400">Passport:</span> <span className="font-mono font-bold">{item.passport_no}</span></p>
                                <p className="flex justify-between"><span className="text-gray-400">Total Paid:</span> <span className="font-bold text-green-600">{item._paidAmount} ৳</span></p>
                                <p className="flex justify-between"><span className="text-gray-400">Staff Agent:</span> <span className="font-bold bg-gray-100 px-1 rounded">{item.staff}</span></p>
                                {item.visa_issued_date && item.status !== 'Delivered' && <p className="flex justify-between"><span className="text-gray-400">Issue Date:</span> <span className="font-bold text-blue-600">{formatDate(item.visa_issued_date)}</span></p>}
                            </div>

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

                            {item.status !== 'Delivered' && (
                                <div className="border-t border-dashed pt-4 flex flex-col gap-2">
                                    <button onClick={() => setWaModalConfig({isOpen: true, item})} className={`w-full py-3 border rounded-xl text-[11px] font-black uppercase tracking-wider active:scale-95 transition ${isExpiringSoon ? 'bg-red-600 text-white hover:bg-red-700 shadow-md' : showWarning ? 'bg-orange-50 hover:bg-orange-100 text-orange-700 border-orange-200' : 'bg-green-50 hover:bg-green-100 text-green-700 border-green-200'}`}>💬 Message Send (Staff)</button>
                                    
                                    {item.bmet_training_status === 'DONE' ? (
                                        <span className="w-full py-3 bg-purple-50 text-purple-600 border border-purple-200 rounded-xl text-[11px] font-black uppercase tracking-wider flex justify-center items-center gap-1 shadow-sm">
                                            <CheckCircle2 size={14}/> BMET Uploaded
                                        </span>
                                    ) : (
                                        <button onClick={() => setBmetModal({ isOpen: true, item })} className="w-full py-3 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-[11px] font-black uppercase tracking-wider shadow-sm flex justify-center items-center gap-1">
                                            🎓 Upload BMET
                                        </button>
                                    )}

                                    <button onClick={() => handleDelivered(item.id, item.name)} className="w-full py-3 bg-gray-800 hover:bg-gray-900 text-white rounded-xl text-[11px] font-black uppercase tracking-wider active:scale-95 transition shadow-lg">📦 Mark as Delivered</button>
                                </div>
                            )}
                            
                            {item.status === 'Delivered' && (
                                <div className="border-t border-dashed pt-4 flex flex-col gap-2">
                                    <div className="w-full py-3 bg-indigo-50 text-indigo-600 rounded-xl text-[11px] font-black uppercase tracking-wider text-center border border-indigo-100 flex items-center justify-center gap-2">
                                        <Briefcase size={14}/> MOVED TO WORK MANAGEMENT
                                    </div>
                                </div>
                            )}
                        </div>
                    )})}
                </div>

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

      {/* ===================== BMET TRAINING MODAL ===================== */}
      {bmetModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-sm rounded-[2rem] shadow-2xl overflow-hidden scale-in-95 border border-gray-100">
            <div className="bg-purple-600 p-6 text-white flex justify-between items-center">
              <div>
                <p className="text-[9px] text-purple-200 uppercase font-black tracking-widest mb-1">Pre-Departure</p>
                <h3 className="font-black text-xl text-white">BMET Training & Finger</h3>
              </div>
              <button onClick={() => setBmetModal({isOpen: false, item: null})} className="bg-white/10 hover:bg-red-500 hover:text-white text-purple-100 w-8 h-8 rounded-full flex items-center justify-center transition"><X size={18}/></button>
            </div>
            <div className="p-6 bg-white space-y-5">
                <div className="bg-purple-50 border border-purple-100 p-4 rounded-xl text-purple-800 text-xs font-bold leading-relaxed mb-4">
                    Please upload the BMET Training & Fingerprint document to mark this step as complete.
                </div>
                <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest ml-1">Upload Document (Image/PDF)</label>
                    <label className={`flex flex-col items-center justify-center p-6 border-2 border-dashed rounded-xl cursor-pointer transition-all text-center ${bmetFile ? 'border-purple-400 bg-purple-50' : 'border-gray-200 bg-gray-50 hover:bg-gray-100'}`}>
                        <FileText size={28} className={`mb-2 ${bmetFile ? 'text-purple-500' : 'text-gray-400'}`} />
                        <span className="text-[11px] font-black text-gray-700 truncate w-full px-2">{bmetFile ? <span className="text-purple-600">{bmetFile.name}</span> : "Tap to Upload File"}</span>
                        <input type="file" accept="image/*,application/pdf" onChange={(e) => { if(e.target.files) setBmetFile(e.target.files[0]) }} className="hidden" />
                    </label>
                </div>
                <button onClick={handleSaveBmet} disabled={uploadingBmet} className="w-full mt-4 bg-purple-600 text-white py-4 rounded-xl font-black hover:bg-purple-700 transition shadow-lg active:scale-95 text-sm uppercase tracking-widest flex items-center justify-center gap-2 disabled:opacity-70">
                    {uploadingBmet ? <><Loader2 size={18} className="animate-spin"/> Uploading...</> : <><Save size={18}/> Submit Document</>}
                </button>
            </div>
          </div>
        </div>
      )}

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
                          <p className="text-[10px] text-gray-500 mt-1.5 ml-7">ভিসা স্ট্যাম্পিং পার হওয়ার সতর্কবার্তা পাঠান।</p>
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