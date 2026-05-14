// ফাইল পাথ: src/app/management/dashboard/passports/page.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activityLogger";
import PassportFormModal from "@/components/PassportFormModal"; 
import { useCountry } from "@/context/CountryContext"; // 🚀 ১. গ্লোবাল দেশ ইম্পোর্ট

// Notifications & Alerts
import toast, { Toaster } from "react-hot-toast";
import Swal from "sweetalert2";
import { Lock, Calculator, Loader2, Save, X, RotateCcw } from "lucide-react"; 

const ITEMS_PER_PAGE = 10;

export default function PassportListPage() {
  const router = useRouter();
  const { selectedCountry } = useCountry(); // 🚀 ২. টগলে সিলেক্ট করা দেশ

  const[passports, setPassports] = useState<any[]>([]);
  const[searchTerm, setSearchTerm] = useState("");
  const[selectedStaff, setSelectedStaff] = useState(""); 
  const[currentUser, setCurrentUser] = useState<any>(null);
  const[categoriesList, setCategoriesList] = useState<any[]>([]);
  const[staffList, setStaffList] = useState<any[]>([]);
  const[allPassportsForRef, setAllPassportsForRef] = useState<any[]>([]);

  const[page, setPage] = useState(0); 
  const[totalCount, setTotalCount] = useState(0);
  
  const[stats, setStats] = useState({ 
      total: 0, currentMonth: 0, previousMonth: 0,
      activeCount: 0, processingCount: 0, issuedCount: 0, lockedCount: 0
  });

  const[isModalOpen, setIsModalOpen] = useState(false);
  const[editData, setEditData] = useState<any>(null);
  const[isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [selectedScan, setSelectedScan] = useState<string | null>(null);
  const [loadingScan, setLoadingScan] = useState(false);

  // 🎯 Costing Modal States
  const [isCostingModalOpen, setIsCostingModalOpen] = useState(false);
  const[selectedCostingItem, setSelectedCostingItem] = useState<any>(null);
  const[costingData, setCostingData] = useState<any>({
      medical_cost: 0, takamol_cost: 0, mofa_police_bmet_cost: 0, work_visa_cost: 0,
      visa_processing_cost: 0, ticket_cost: 0, job_arrangement_cost: 0,
      staff_commission: 0, kafeel_refund: 0, other_costs: 0
  });
  const [isFetchingRefund, setIsFetchingRefund] = useState(false);

  // 🎯 LOGIC: আইডি ১২০১ বা তার উপরের সবার জন্য আজীবন -NEW দেখাবে
  const isNewEntry = (uniqueId: string) => {
      if (!uniqueId) return false;
      return parseInt(uniqueId) >= 1201; 
  };

  const fetchStats = useCallback(async (user: any) => {
    // 🚀 ৩. শুধু সিলেক্ট করা দেশের স্ট্যাটস ক্যালকুলেট করবে
    let query = supabase.from('passport_list').select('date, status, takamol_status').eq('country', selectedCountry);
    
    if (user.role !== "Admin" && user.role !== "HR") query = query.eq('staff', user.name);
    
    const { data } = await query;
    if (data) {
        const now = new Date();
        const currentMonth = now.getMonth();
        const currentYear = now.getFullYear();
        let prevMonth = currentMonth - 1, prevYear = currentYear;
        if (prevMonth < 0) { prevMonth = 11; prevYear--; }

        let currMonthCount = 0, prevMonthCount = 0;
        let active = 0, processing = 0, issued = 0, locked = 0;

        data.forEach((item: any) => {
            if (item.date) {
                const d = new Date(item.date);
                if (d.getMonth() === currentMonth && d.getFullYear() === currentYear) currMonthCount++;
                if (d.getMonth() === prevMonth && d.getFullYear() === prevYear) prevMonthCount++;
            }
            
            if (item.status === 'Active' || item.status === 'Pending') {
                active++;
                if (item.takamol_status !== 'PASSED') locked++;
            }
            else if (item.status === 'Visa Requested') processing++;
            else if (item.status === 'Visa Issued' || item.status === 'Delivered') issued++;
        });

        setStats({ 
            total: data.length, 
            currentMonth: currMonthCount, 
            previousMonth: prevMonthCount,
            activeCount: active,
            processingCount: processing,
            issuedCount: issued,
            lockedCount: locked
        });
    }
  }, [selectedCountry]);

  useEffect(() => {
    const loadMetadata = async () => {
        const session = localStorage.getItem("currentUser");
        if (!session) return router.replace("/management/login");
        const user = JSON.parse(session);
        setCurrentUser(user);
        fetchStats(user);

        const[catRes, staffRes, allPassRes] = await Promise.all([
            supabase.from('work_categories').select('*').eq('country', selectedCountry), // 🚀 জব ক্যাটাগরি ফিল্টার
            supabase.from('staff_list').select('name'),
            supabase.from('passport_list').select('id, name, passport_no, staff').eq('country', selectedCountry).order('id', { ascending: false }) // 🚀 রেফারেন্স ফিল্টার
        ]);
        setCategoriesList(catRes.data ||[]);
        setStaffList(staffRes.data ||[]);
        setAllPassportsForRef(allPassRes.data ||[]);
    };
    loadMetadata();
  }, [router, selectedCountry, fetchStats]); // 🚀 দেশ পরিবর্তন হলে রিলোড হবে

  const fetchData = useCallback(async () => {
    const sessionUser = JSON.parse(localStorage.getItem("currentUser") || "{}");
    const from = page * ITEMS_PER_PAGE;
    const to = from + ITEMS_PER_PAGE - 1;

    // 🚀 ৪. মেইন টেবিলের ডাটা ফিল্টার
    let query = supabase.from('passport_list').select('id, unique_id, name, passport_no, mobile, category, staff, due, status, amount, paid, date, age, referred_by, is_free_medical, takamol_status', { count: 'estimated' })
      .eq('country', selectedCountry); 

    if (searchTerm) query = query.or(`unique_id.ilike.%${searchTerm}%,name.ilike.%${searchTerm}%,passport_no.ilike.%${searchTerm}%`);
    
    if (sessionUser.role !== "Admin" && sessionUser.role !== "HR") {
        query = query.eq('staff', sessionUser.name);
    } else if (selectedStaff) {
        query = query.eq('staff', selectedStaff);
    }

    const { data, count } = await query.order('id', { ascending: false }).range(from, to);
    setPassports(data ||[]);
    setTotalCount(count || 0);
  },[page, searchTerm, selectedStaff, selectedCountry]); // 🚀 ডিপেন্ডেন্সি আপডেট

  useEffect(() => {
    const timer = setTimeout(() => fetchData(), 400);
    return () => clearTimeout(timer);
  }, [fetchData]);

  const handleViewScan = async (id: number) => {
    setLoadingScan(true); setIsViewModalOpen(true); setSelectedScan(null);
    const { data } = await supabase.from('passport_list').select('passport_scan').eq('id', id).single();
    if (data?.passport_scan) setSelectedScan(data.passport_scan);
    setLoadingScan(false);
  };

  const handleOpenEdit = async (item: any) => {
    const { data } = await supabase.from('passport_list').select('*').eq('id', item.id).single();
    if (data) {
        setEditData(data);
        setIsModalOpen(true);
    }
  };

  // ==========================================
  // 🎯 SMART COSTING MODAL LOGIC (AUTO-FILLED)
  // ==========================================
  const handleOpenCosting = async (item: any) => {
    setSelectedCostingItem(item);
    setIsFetchingRefund(true);
    
    let fetchedRefundAmt = 0;
    try {
        const { data: refundData } = await supabase
          .from('after_ksa_list')
          .select('money_back')
          .eq('passport_no', item.passport_no)
          .eq('country', selectedCountry) // 🚀 দেশের সাথে মিলিয়ে আনবে
          .maybeSingle();
          
        if (refundData && refundData.money_back) {
            fetchedRefundAmt = parseFloat(refundData.money_back.replace(/,/g, '')) || 0;
        }
    } catch (err) { console.error(err); }

    const { data } = await supabase.from('passport_costs').select('*').eq('passport_id', item.id).maybeSingle();
    
    if (data) {
        setCostingData({ ...data, kafeel_refund: fetchedRefundAmt });
    } else {
        setCostingData({
            medical_cost: 0, takamol_cost: 0, mofa_police_bmet_cost: 0,
            work_visa_cost: 0, visa_processing_cost: 0, ticket_cost: 0,
            job_arrangement_cost: 0, staff_commission: 0,
            kafeel_refund: fetchedRefundAmt, other_costs: 0
        });
    }
    setIsFetchingRefund(false);
    setIsCostingModalOpen(true);
  };

  const handleCostingChange = (e: any) => {
      const { name, value } = e.target;
      setCostingData({ ...costingData, [name]: parseFloat(value) || 0 });
  };

  const handleSaveCosting = async (e: React.FormEvent) => {
      e.preventDefault();
      const amount = parseFloat(selectedCostingItem.amount || 0);
      const due = parseFloat(selectedCostingItem.due || 0);
      const paidAmount = Math.max(0, amount - due);

      const totalCost = 
          (costingData.medical_cost || 0) + (costingData.takamol_cost || 0) + 
          (costingData.mofa_police_bmet_cost || 0) + (costingData.work_visa_cost || 0) + 
          (costingData.visa_processing_cost || 0) + (costingData.ticket_cost || 0) + 
          (costingData.job_arrangement_cost || 0) + (costingData.staff_commission || 0) + 
          (costingData.kafeel_refund || 0) + (costingData.other_costs || 0);

      const grossProfit = paidAmount - totalCost;

      const payload = {
          passport_id: selectedCostingItem.id,
          ...costingData,
          total_cost: totalCost,
          gross_profit: grossProfit,
          country: selectedCountry, // 🚀 Costing ডাটাবেসেও দেশ সেভ হবে
          updated_by: currentUser?.name || "Admin"
      };

      const { data: existing } = await supabase.from('passport_costs').select('id').eq('passport_id', selectedCostingItem.id).maybeSingle();

      if (existing) {
          await supabase.from('passport_costs').update(payload).eq('id', existing.id);
      } else {
          await supabase.from('passport_costs').insert([payload]);
      }

      toast.success("খরচের হিসাব সফলভাবে সেভ হয়েছে!");
      setIsCostingModalOpen(false);
  };

  const handleLockedVisaClick = () => {
      Swal.fire({
          icon: 'warning',
          title: 'Takamol Required! 🔒',
          text: 'এই ক্যান্ডিডেটের ভিসা আবেদন করার জন্য আগে তাকামুল (Skill Test) সম্পন্ন করতে হবে। দয়া করে Workflow পেজ থেকে স্ট্যাটাস আপডেট করুন।',
          confirmButtonColor: '#f59e0b',
          confirmButtonText: 'ঠিক আছে'
      });
  };

  const handleApplyVisa = async (item: any) => {
    const ninetyDaysAgo = new Date();
    ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);
    const dateString = ninetyDaysAgo.toISOString().split('T')[0];

    const { data: dueDataRaw } = await supabase
        .from('passport_list')
        .select('id, name, amount, due, status')
        .eq('staff', item.staff)
        .eq('country', selectedCountry) // 🚀 দেশের সাপেক্ষে ব্লকিং
        .in('status',['Visa Issued', 'Delivered'])
        .gt('due', 0)
        .gte('date', dateString);

    const dueData = dueDataRaw?.filter(r => {
        const paidAmount = (r.amount || 0) - (r.due || 0);
        return paidAmount <= 90000;
    }) ||[];

    if (dueData.length > 2) {
        Swal.fire({
            icon: 'error',
            title: 'অ্যাক্সেস বাতিল! ⛔',
            html: `
                <div class="text-left mt-2 space-y-3">
                    <p class="text-red-600 font-bold text-sm">⚠️ সিস্টেম আপনার নতুন ভিসার আবেদনটি ব্লক করেছে!</p>
                    <p class="text-gray-700 text-sm">গত ৯০ দিনের মধ্যে <b>${item.staff}</b>-এর <b>${dueData.length}টি</b> ভিসার পর্যাপ্ত পেমেন্ট এখনো বকেয়া (Due) আছে।</p>
                    <div class="bg-red-50 p-3 rounded-xl border border-red-100">
                        <p class="text-red-700 text-xs font-semibold leading-relaxed">
                            <b>কোম্পানির নীতিমালা:</b> পূর্বের বকেয়া (৯০ হাজার এর কম পেমেন্ট করা ভিসা) ক্লিয়ার না করা পর্যন্ত নতুন কোনো ভিসার আবেদন (Visa Apply) করা সম্পূর্ণ নিষিদ্ধ। দয়া করে দ্রুত বকেয়া পরিশোধ করুন।
                        </p>
                    </div>
                </div>
            `,
            confirmButtonColor: '#d33',
            confirmButtonText: 'বুঝতে পেরেছি'
        });
        return; 
    }

    const result = await Swal.fire({
        title: 'ভিসা আবেদন?',
        text: `${item.name} এর জন্য কি ভিসা আবেদন (Visa Apply) করতে চান?`,
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: '#4f46e5',
        cancelButtonColor: '#d33',
        confirmButtonText: 'হ্যাঁ, আবেদন করুন',
        cancelButtonText: 'না'
    });

    if (!result.isConfirmed) return;

    const { error } = await supabase.from('passport_list').update({ status: 'Visa Requested' }).eq('id', item.id);
    if (!error) {
        await logActivity('UPDATE', 'Visa Apply', `${currentUser?.name} requested visa for ${item.name} in ${selectedCountry}`);
        toast.success(`✅ Visa Request Sent to Admin for ${item.name}`); 
        fetchData(); 
        fetchStats(currentUser); 
    } else {
        toast.error("❌ Error sending request. Please try again.");
    }
  };

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-20 relative">
      <Toaster position="top-center" />

      {/* Header */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-10 px-4 py-4 mb-4">
        <div className="flex flex-col md:flex-row justify-between items-center gap-4 max-w-7xl mx-auto">
            <div className="w-full md:w-auto text-left">
                <p className="text-gray-400 text-[10px] font-bold uppercase tracking-widest">Management</p>
                <h1 className="text-xl font-extrabold text-gray-800">Passport Database <span className="text-blue-600">({selectedCountry})</span></h1>
            </div>
            
            <div className="flex flex-col md:flex-row w-full md:w-auto gap-2">
                {(currentUser?.role === "Admin" || currentUser?.role === "HR") && (
                    <select 
                        value={selectedStaff}
                        onChange={(e) => { setSelectedStaff(e.target.value); setPage(0); }}
                        className="w-full md:w-48 border bg-gray-50 px-3 py-2 rounded-xl text-sm font-semibold text-gray-700 outline-none focus:ring-2 focus:ring-blue-500 shadow-sm"
                    >
                        <option value="">All Staffs</option>
                        {staffList.map((s) => (
                            <option key={s.name} value={s.name}>{s.name}</option>
                        ))}
                    </select>
                )}

                <input 
                    type="text" 
                    value={searchTerm} 
                    onChange={(e) => {setSearchTerm(e.target.value); setPage(0);}} 
                    placeholder="Search ID, Name..." 
                    className="w-full md:w-56 border bg-gray-50 px-4 py-2 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500 shadow-sm" 
                />
                
                {(currentUser?.role === "Admin" || currentUser?.role === "HR") && (
                    <button onClick={() => { setEditData(null); setIsModalOpen(true); }} className="w-full md:w-auto bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded-xl text-sm font-bold shadow-lg transition">+ New</button>
                )}
            </div>
        </div>
      </div>

      <div className="px-4 max-w-7xl mx-auto w-full">
        
        {/* Stats Summary Cards */}
        <div className="grid grid-cols-3 gap-3 md:gap-6 mb-4">
            <div className="bg-white p-4 md:p-5 rounded-2xl shadow-sm border border-blue-100 relative overflow-hidden transition hover:shadow-md">
                <div className="absolute right-[-10px] top-[-10px] p-4 opacity-[0.03] text-blue-600 text-6xl md:text-7xl pointer-events-none">📊</div>
                <p className="text-[9px] md:text-[10px] font-black text-gray-400 uppercase tracking-widest">Total</p>
                <h3 className="text-xl md:text-3xl font-black text-blue-600 mt-1">{stats.total}</h3>
            </div>
            <div className="bg-white p-4 md:p-5 rounded-2xl shadow-sm border border-green-100 relative overflow-hidden transition hover:shadow-md">
                <div className="absolute right-[-10px] top-[-10px] p-4 opacity-[0.03] text-green-600 text-6xl md:text-7xl pointer-events-none">📅</div>
                <p className="text-[9px] md:text-[10px] font-black text-gray-400 uppercase tracking-widest">This Month</p>
                <h3 className="text-xl md:text-3xl font-black text-green-600 mt-1">{stats.currentMonth}</h3>
            </div>
            <div className="bg-white p-4 md:p-5 rounded-2xl shadow-sm border border-purple-100 relative overflow-hidden transition hover:shadow-md">
                <div className="absolute right-[-10px] top-[-10px] p-4 opacity-[0.03] text-purple-600 text-6xl md:text-7xl pointer-events-none">⏳</div>
                <p className="text-[9px] md:text-[10px] font-black text-gray-400 uppercase tracking-widest">Last Month</p>
                <h3 className="text-xl md:text-3xl font-black text-purple-600 mt-1">{stats.previousMonth}</h3>
            </div>
        </div>

        {/* Micro-visualizations (Pipeline & Readiness) */}
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 mb-6 flex flex-col md:flex-row gap-6 items-center justify-between">
            <div className="w-full md:w-2/3">
                <div className="flex justify-between text-[10px] font-bold text-gray-400 mb-2 uppercase">
                    <span>Pipeline Overview</span>
                    <span>{stats.total > 0 ? "100%" : "0%"} Total</span>
                </div>
                <div className="w-full h-3 rounded-full bg-gray-100 flex overflow-hidden">
                    <div className="bg-blue-500 h-full transition-all duration-1000" style={{ width: `${stats.total ? (stats.activeCount / stats.total) * 100 : 0}%` }} title={`Active (${stats.activeCount})`}></div>
                    <div className="bg-orange-400 h-full transition-all duration-1000" style={{ width: `${stats.total ? (stats.processingCount / stats.total) * 100 : 0}%` }} title={`Processing (${stats.processingCount})`}></div>
                    <div className="bg-green-500 h-full transition-all duration-1000" style={{ width: `${stats.total ? (stats.issuedCount / stats.total) * 100 : 0}%` }} title={`Issued (${stats.issuedCount})`}></div>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-2 mt-2.5 text-[10px] font-bold">
                    <span className="text-blue-600 flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-blue-500 shadow-sm"></span> Active ({stats.activeCount})</span>
                    <span className="text-orange-600 flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-orange-400 shadow-sm"></span> Processing ({stats.processingCount})</span>
                    <span className="text-green-600 flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-green-500 shadow-sm"></span> Issued ({stats.issuedCount})</span>
                </div>
            </div>

            <div className="w-full md:w-1/3 flex items-center gap-4 md:border-l border-gray-100 md:pl-6 pt-4 md:pt-0 border-t md:border-t-0">
                <div className={`relative w-12 h-12 flex items-center justify-center rounded-full shrink-0 ${stats.lockedCount > 0 ? 'bg-indigo-50 text-indigo-600' : 'bg-gray-50 text-gray-400'}`}>
                    <Lock size={20} />
                    {stats.lockedCount > 0 && (
                        <span className="absolute top-0 right-0 flex h-3 w-3">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500 border-2 border-white"></span>
                        </span>
                    )}
                </div>
                <div>
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Action Needed</p>
                    <p className={`text-sm font-black ${stats.lockedCount > 0 ? 'text-gray-800' : 'text-gray-400'}`}>
                        {stats.lockedCount} Files Locked
                    </p>
                    <p className="text-[9px] font-semibold text-gray-500 mt-0.5">Takamol Pending required</p>
                </div>
            </div>
        </div>

        {/* Desktop View Table */}
        <div className="hidden md:block bg-white rounded-2xl shadow-sm border overflow-hidden">
            <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="bg-gray-50 text-gray-400 font-bold border-b text-[10px] uppercase">
                    <tr>
                        <th className="px-6 py-4">ID & Category</th>
                        <th className="px-6 py-4">Name & Passport</th>
                        <th className="px-6 py-4">Date & Staff</th>
                        <th className="px-6 py-4 text-center">Status & Total</th>
                        <th className="px-6 py-4 text-center">Paid & Due</th>
                        <th className="px-6 py-4 text-center">Action</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                    {passports.map((item) => {
                        const amount = item.amount || 0;
                        const due = item.due || 0;
                        const paid = Math.max(0, amount - due);

                        return (
                            <tr key={item.id} className="hover:bg-blue-50/50 transition">
                                <td className="px-6 py-4">
                                    <div className="flex flex-col">
                                        <span className="font-bold text-blue-600 font-mono text-sm flex items-center">
                                            #{item.unique_id}
                                            {isNewEntry(item.unique_id) && <span className="text-red-500 text-[10px] ml-1 font-black tracking-wider">-NEW</span>}
                                        </span>
                                        <span className="text-[10px] text-gray-400 font-bold uppercase mt-0.5">{item.category}</span>
                                    </div>
                                </td>
                                <td className="px-6 py-4">
                                    <div className="flex flex-col">
                                        <span className="font-extrabold text-gray-800 uppercase flex items-center gap-2">
                                            {item.name}
                                            {item.is_free_medical && <span className="text-[9px] bg-green-100 text-green-700 px-1.5 py-0.5 rounded border border-green-200">🎁 Free GAMCA</span>}
                                        </span>
                                        <span className="text-xs text-gray-400 font-mono">🛂 {item.passport_no}</span>
                                    </div>
                                </td>
                                <td className="px-6 py-4">
                                    <div className="flex flex-col">
                                        <span className="font-semibold text-gray-700">{item.date}</span>
                                        <span className="text-[10px] text-gray-500 font-bold bg-gray-100 inline-block px-2 py-0.5 rounded mt-1 w-fit">{item.staff}</span>
                                    </div>
                                </td>
                                
                                <td className="px-6 py-4 text-center">
                                    <div className="flex flex-col items-center justify-center gap-1.5 w-full max-w-[130px] mx-auto">
                                        <span className={`text-[9px] font-bold px-2 py-0.5 rounded uppercase border w-full text-center ${
                                            item.status === 'Visa Requested' ? 'bg-orange-100 text-orange-700 border-orange-200' : 
                                            (item.status === 'Visa Issued' || item.status === 'Delivered') ? 'bg-green-100 text-green-700 border-green-200' :
                                            item.status === 'Active' ? 'bg-blue-100 text-blue-700 border-blue-200' : 'bg-gray-100 text-gray-600 border-gray-200'
                                        }`}>
                                            {item.status}
                                        </span>
                                        <span className="text-[10px] font-black text-slate-600 uppercase tracking-wider bg-slate-50 px-2 py-0.5 rounded border border-slate-100 w-full text-center">
                                            T: {amount.toLocaleString()} ৳
                                        </span>
                                    </div>
                                </td>

                                <td className="px-6 py-4 text-center">
                                    <div className="flex flex-col justify-center gap-1.5 w-full max-w-[120px] mx-auto">
                                        <div className="flex justify-between items-center text-[10px] font-black uppercase">
                                            <span className="text-gray-400">Paid:</span>
                                            <span className="text-green-600">{paid.toLocaleString()} ৳</span>
                                        </div>
                                        <div className="flex justify-between items-center text-[10px] font-black uppercase border-t border-dashed border-gray-200 pt-1">
                                            <span className="text-gray-400">Due:</span>
                                            <span className={due > 0 ? "text-red-500" : "text-gray-400"}>{due > 0 ? `${due.toLocaleString()} ৳` : '0 ৳'}</span>
                                        </div>
                                    </div>
                                </td>

                                <td className="px-6 py-4 text-center">
                                    <div className="flex justify-center gap-2">
                                        {/* 🎯 Costing Button Logic strictly for Admin or 'Shahin HR' */}
                                        {(currentUser?.role === 'Admin' || currentUser?.name === 'Shahin HR') && (
                                            <button onClick={() => handleOpenCosting(item)} className="w-8 h-8 flex items-center justify-center bg-green-50 text-green-600 rounded-full hover:bg-green-100 transition border border-green-200 shadow-sm" title="Costing & Profit">
                                                💰
                                            </button>
                                        )}

                                        <button onClick={() => handleViewScan(item.id)} className="w-8 h-8 flex items-center justify-center bg-gray-100 rounded-full hover:bg-gray-200 transition shadow-sm" title="View Scan">👁️</button>
                                        
                                        {(item.status === 'Active' || item.status === 'Pending') && (
                                            item.takamol_status === 'PASSED' ? (
                                                <button onClick={() => handleApplyVisa(item)} className="px-3 h-8 flex items-center justify-center bg-indigo-50 text-indigo-600 text-[10px] uppercase font-bold rounded-full hover:bg-indigo-100 transition shadow-sm border border-indigo-100">
                                                    ✈️ Apply Visa
                                                </button>
                                            ) : (
                                                <button onClick={handleLockedVisaClick} className="px-3 h-8 flex items-center justify-center bg-gray-100 text-gray-400 text-[10px] uppercase font-bold rounded-full cursor-not-allowed border border-gray-200 gap-1.5 shadow-sm" title="Takamol Pending">
                                                    <Lock size={12}/> Locked
                                                </button>
                                            )
                                        )}

                                        {(currentUser?.role === 'Admin' || currentUser?.role === 'HR') && (
                                            <button onClick={() => handleOpenEdit(item)} className="w-8 h-8 flex items-center justify-center bg-blue-50 text-blue-600 rounded-full hover:bg-blue-100 transition shadow-sm" title="Edit">✏️</button>
                                        )}
                                    </div>
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
            <div className="flex justify-between items-center bg-gray-50 p-4 border-t">
                <p className="text-[10px] font-bold text-gray-400 uppercase">Records: {totalCount}</p>
                <div className="flex gap-2">
                    <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="px-4 py-1.5 bg-white border rounded-xl text-xs font-bold disabled:opacity-30 shadow-sm transition active:scale-95">Prev</button>
                    <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage(p => p + 1)} className="px-4 py-1.5 bg-blue-600 text-white rounded-xl text-xs font-bold disabled:opacity-30 shadow-sm transition active:scale-95">Next</button>
                </div>
            </div>
        </div>

        {/* Mobile View */}
        <div className="md:hidden space-y-4">
            {passports.map((item) => {
                const amount = item.amount || 0;
                const due = item.due || 0;
                const paid = Math.max(0, amount - due);

                return (
                    <div key={item.id} className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 relative">
                        <div className="flex justify-between items-start mb-2">
                            <span className="text-blue-600 font-mono font-bold text-[11px] bg-blue-50 px-2.5 py-1 rounded-md flex items-center">
                                #{item.unique_id}
                                {isNewEntry(item.unique_id) && <span className="text-red-500 text-[8px] ml-1 font-black tracking-wider">-NEW</span>}
                            </span>
                            <div className="flex items-center gap-2">
                                {/* 🎯 Costing Button Logic strictly for Admin or 'Shahin HR' */}
                                {(currentUser?.role === 'Admin' || currentUser?.name === 'Shahin HR') && (
                                    <button onClick={() => handleOpenCosting(item)} className="flex items-center gap-1 text-[9px] bg-green-50 text-green-700 font-bold px-2 py-1 rounded uppercase border border-green-200">
                                        💰 Cost
                                    </button>
                                )}
                                <span className={`text-[9px] font-bold px-2 py-0.5 rounded uppercase border ${
                                    item.status === 'Visa Requested' ? 'bg-orange-100 text-orange-700 border-orange-200' : 
                                    (item.status === 'Visa Issued' || item.status === 'Delivered') ? 'bg-green-100 text-green-700 border-green-200' :
                                    item.status === 'Active' ? 'bg-blue-100 text-blue-700 border-blue-200' : 'bg-gray-100 text-gray-600 border-gray-200'
                                }`}>
                                    {item.status}
                                </span>
                            </div>
                        </div>
                        <h3 className="font-black text-gray-800 uppercase text-lg leading-tight mb-4 flex items-center gap-2 mt-2">
                            {item.name}
                            {item.is_free_medical && <span className="text-[9px] bg-green-100 text-green-700 px-1.5 py-0.5 rounded border border-green-200">🎁 Free GAMCA</span>}
                        </h3>
                        <div className="grid grid-cols-2 gap-y-4 gap-x-2 text-xs border-t border-dashed pt-4">
                            <div>
                                <p className="text-gray-400 text-[9px] uppercase font-bold mb-1">Passport No</p>
                                <p className="font-semibold text-gray-700">🛂 {item.passport_no}</p>
                            </div>
                            <div>
                                <p className="text-gray-400 text-[9px] uppercase font-bold mb-1">Category</p>
                                <p className="font-extrabold text-indigo-600 uppercase">{item.category}</p>
                            </div>
                        </div>
                        
                        <div className="mt-4 p-3 bg-gray-50 rounded-xl border border-gray-100 flex justify-between items-center">
                            <span className="text-[11px] font-black px-2.5 py-1 rounded-md border text-green-700 bg-green-50 border-green-200 uppercase">
                                PAID: {paid.toLocaleString()} ৳
                            </span>
                            <span className={`text-[11px] font-black px-2.5 py-1 rounded-md border uppercase ${due > 0 ? "text-red-600 bg-red-50 border-red-100" : "text-gray-500 bg-gray-100 border-gray-200"}`}>
                                {due > 0 ? `DUE: ${due.toLocaleString()} ৳` : 'NO DUE'}
                            </span>
                        </div>

                        {/* Buttons Layout Mobile */}
                        <div className="grid grid-cols-2 gap-2 mt-4">
                            <button onClick={() => handleViewScan(item.id)} className="col-span-1 py-3 bg-gray-100 rounded-xl text-[11px] font-bold text-gray-600 active:scale-95 transition">Scan 👁️</button>
                            
                            {(currentUser?.role === 'Admin' || currentUser?.role === 'HR') ? (
                                <button onClick={() => handleOpenEdit(item)} className="col-span-1 py-3 bg-blue-100 rounded-xl text-[11px] font-bold text-blue-700 active:scale-95 transition">Edit ✏️</button>
                            ) : (
                                <div className="col-span-1"></div>
                            )}

                            {(item.status === 'Active' || item.status === 'Pending') && (
                                item.takamol_status === 'PASSED' ? (
                                    <button onClick={() => handleApplyVisa(item)} className="col-span-2 mt-1 py-3.5 bg-indigo-600 rounded-xl text-[12px] font-black tracking-wider text-white shadow-lg active:scale-95 transition border border-indigo-700 flex justify-center items-center gap-2">
                                        ✈️ APPLY VISA NOW
                                    </button>
                                ) : (
                                    <button onClick={handleLockedVisaClick} className="col-span-2 mt-1 py-3.5 bg-gray-100 rounded-xl text-[12px] font-black tracking-wider text-gray-400 shadow-sm transition border border-gray-200 flex justify-center items-center gap-2 cursor-not-allowed">
                                        <Lock size={16}/> VISA LOCKED (TAKAMOL PENDING)
                                    </button>
                                )
                            )}

                            {item.status === 'Visa Requested' && (
                                <div className="col-span-2 mt-1 py-3 bg-orange-50 rounded-xl text-[11px] font-black text-orange-600 text-center border border-orange-100 flex justify-center items-center gap-2">
                                    ⏳ SENT TO ADMIN FOR PROCESSING
                                </div>
                            )}
                        </div>
                    </div>
                );
            })}
            
            {/* Mobile Pagination */}
            <div className="flex justify-between items-center bg-white p-4 rounded-2xl border border-gray-100 shadow-sm mt-4">
                <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="px-5 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold disabled:opacity-30">Prev</button>
                <p className="text-[10px] font-bold text-gray-400 uppercase">Pg {page + 1}</p>
                <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage(p => p + 1)} className="px-5 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold disabled:opacity-30">Next</button>
            </div>
        </div>
      </div>

      <PassportFormModal 
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={() => { setIsModalOpen(false); fetchData(); fetchStats(currentUser); }}
        editData={editData}
        currentUser={currentUser}
        categoriesList={categoriesList}
        staffList={staffList}
        allPassportsForRef={allPassportsForRef}
        selectedCountry={selectedCountry} // 🚀 ৫. Modal-এ দেশ পাঠিয়ে দেওয়া হলো
      />

      {/* ==========================================================
          🎯 💰 COSTING & PROFIT MODAL
          ========================================================== */}
      {isCostingModalOpen && selectedCostingItem && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
              <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 h-full max-h-[85vh] flex flex-col">
                  
                  <div className="bg-green-600 p-5 flex justify-between items-center text-white shrink-0">
                      <div>
                          <h3 className="font-black text-lg uppercase tracking-wide flex items-center gap-2">
                              <Calculator size={20}/> Costing & Profit Setup
                          </h3>
                          <p className="text-[10px] font-bold text-green-200 uppercase tracking-widest mt-0.5">
                              {selectedCostingItem.name} ({selectedCostingItem.passport_no})
                          </p>
                      </div>
                      <button onClick={() => setIsCostingModalOpen(false)} className="hover:text-red-200 transition"><X size={24}/></button>
                  </div>

                  <form onSubmit={handleSaveCosting} className="p-6 overflow-y-auto flex-1 space-y-4">
                      
                      <div className="bg-blue-50 border border-blue-100 p-4 rounded-xl mb-2 flex justify-between items-center">
                          <div>
                              <p className="text-[10px] font-bold text-blue-500 uppercase tracking-widest mb-1">Total Payment Received</p>
                              {/* 🎯 Updated Logic for Dynamic Paid Calculation Inside Modal */}
                              <p className="text-2xl font-black text-blue-700">
                                  {Math.max(0, (parseFloat(selectedCostingItem.amount || 0) - parseFloat(selectedCostingItem.due || 0))).toLocaleString()} ৳
                              </p>
                          </div>
                          <div className="text-right">
                              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Package Value</p>
                              <p className="text-lg font-black text-slate-600">{parseFloat(selectedCostingItem.amount || 0).toLocaleString()} ৳</p>
                          </div>
                      </div>

                      <div className="space-y-3">
                          <div className="grid grid-cols-2 gap-3">
                              <div>
                                  <label className="text-[10px] font-bold text-gray-500 uppercase mb-1 block">Medical Cost</label>
                                  <input type="number" name="medical_cost" value={costingData.medical_cost} onChange={handleCostingChange} className="w-full border p-2.5 rounded-lg text-sm outline-none focus:border-green-500 font-bold text-gray-800" />
                              </div>
                              <div>
                                  <label className="text-[10px] font-bold text-gray-500 uppercase mb-1 block">Takamol Cost</label>
                                  <input type="number" name="takamol_cost" value={costingData.takamol_cost} onChange={handleCostingChange} className="w-full border p-2.5 rounded-lg text-sm outline-none focus:border-green-500 font-bold text-gray-800" />
                              </div>
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                              <div>
                                  <label className="text-[10px] font-bold text-gray-500 uppercase mb-1 block">Tasheer/BMET/Police</label>
                                  <input type="number" name="mofa_police_bmet_cost" value={costingData.mofa_police_bmet_cost} onChange={handleCostingChange} className="w-full border p-2.5 rounded-lg text-sm outline-none focus:border-green-500 font-bold text-gray-800" />
                              </div>
                              <div>
                                  <label className="text-[10px] font-bold text-blue-500 uppercase mb-1 block">Work Visa Cost</label>
                                  <input type="number" name="work_visa_cost" value={costingData.work_visa_cost} onChange={handleCostingChange} className="w-full border-2 border-blue-200 p-2.5 rounded-lg text-sm outline-none focus:border-blue-500 font-bold text-blue-700 bg-blue-50" />
                              </div>
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                              <div>
                                  <label className="text-[10px] font-bold text-gray-500 uppercase mb-1 block">Visa Processing Cost</label>
                                  <input type="number" name="visa_processing_cost" value={costingData.visa_processing_cost} onChange={handleCostingChange} className="w-full border p-2.5 rounded-lg text-sm outline-none focus:border-green-500 font-bold text-gray-800" />
                              </div>
                              <div>
                                  <label className="text-[10px] font-bold text-gray-500 uppercase mb-1 block">Ticket Cost</label>
                                  <input type="number" name="ticket_cost" value={costingData.ticket_cost} onChange={handleCostingChange} className="w-full border p-2.5 rounded-lg text-sm outline-none focus:border-green-500 font-bold text-gray-800" />
                              </div>
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                              <div>
                                  <label className="text-[10px] font-bold text-gray-500 uppercase mb-1 block">Job Arrangement</label>
                                  <input type="number" name="job_arrangement_cost" value={costingData.job_arrangement_cost} onChange={handleCostingChange} className="w-full border p-2.5 rounded-lg text-sm outline-none focus:border-green-500 font-bold text-gray-800" />
                              </div>
                              <div className="relative">
                                  <label className="text-[10px] font-black text-red-500 uppercase mb-1 flex items-center gap-1">Kafeel Refund {isFetchingRefund ? <Loader2 size={10} className="animate-spin"/> : <RotateCcw size={10}/>}</label>
                                  <input type="number" name="kafeel_refund" value={costingData.kafeel_refund} onChange={handleCostingChange} className="w-full border-2 border-red-200 p-2.5 rounded-lg text-sm outline-none focus:border-red-400 font-black text-red-700 bg-red-50" title="অটোমেটিক মানি রিটার্ন পেজ থেকে আনা হয়েছে" />
                              </div>
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                              <div>
                                  <label className="text-[10px] font-bold text-gray-500 uppercase mb-1 block">Other Misc. Cost</label>
                                  <input type="number" name="other_costs" value={costingData.other_costs} onChange={handleCostingChange} className="w-full border p-2.5 rounded-lg text-sm outline-none focus:border-green-500 font-bold text-gray-800" />
                              </div>
                              <div>
                                  <label className="text-[10px] font-bold text-blue-600 uppercase mb-1 block">Staff Commission</label>
                                  <input type="number" name="staff_commission" value={costingData.staff_commission} onChange={handleCostingChange} className="w-full border-2 border-blue-200 p-2.5 rounded-lg text-sm outline-none focus:border-blue-500 font-black text-blue-700 bg-blue-50" />
                              </div>
                          </div>
                      </div>

                      <div className="border-t border-gray-200 mt-6 pt-4 pb-2">
                          <button disabled={isFetchingRefund} type="submit" className="w-full bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white py-4 rounded-xl font-black uppercase tracking-widest text-sm flex items-center justify-center gap-2 active:scale-95 transition shadow-lg">
                              <Save size={18}/> Save Costing Data
                          </button>
                      </div>
                  </form>
              </div>
          </div>
      )}

      {isViewModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/95 backdrop-blur-sm" onClick={() => setIsViewModalOpen(false)}>
            <div className="relative w-full max-w-4xl flex flex-col items-center">
                <button className="absolute -top-12 right-0 text-white text-3xl hover:text-red-500 transition-colors">✕</button>
                {loadingScan ? (
                    <div className="text-white flex flex-col items-center font-bold uppercase tracking-widest text-xs animate-pulse gap-3">
                        <div className="w-8 h-8 border-4 border-white border-t-transparent rounded-full animate-spin"></div>
                        Fetching Document...
                    </div>
                ) : (
                    <img src={selectedScan || ""} alt="Scan" className="max-w-full max-h-[85vh] rounded-2xl shadow-2xl border-2 border-white/20 shadow-white/10 object-contain" />
                )}
            </div>
        </div>
      )}
    </div>
  );
}