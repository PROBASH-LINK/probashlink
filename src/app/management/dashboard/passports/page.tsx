"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activityLogger";
import PassportFormModal from "@/components/PassportFormModal"; 
import { useCountry } from "@/context/CountryContext"; 
import PassportTable from "./PassportTable"; 

import toast, { Toaster } from "react-hot-toast";
import Swal from "sweetalert2";
import { Lock, Calculator, Loader2, Save, X, RotateCcw } from "lucide-react"; 

const ITEMS_PER_PAGE = 10;

export default function PassportListPage() {
  const router = useRouter();
  const { selectedCountry } = useCountry(); 

  const [passports, setPassports] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("All"); // 🚀 নতুন স্ট্যাটাস ফিল্টার স্টেট
  const [selectedStaff, setSelectedStaff] = useState(""); 
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [categoriesList, setCategoriesList] = useState<any[]>([]);
  const [staffList, setStaffList] = useState<any[]>([]);
  const [allPassportsForRef, setAllPassportsForRef] = useState<any[]>([]);

  const [page, setPage] = useState(0); 
  const [totalCount, setTotalCount] = useState(0);
  
  const [stats, setStats] = useState({ 
      total: 0, currentMonth: 0, previousMonth: 0,
      activeCount: 0, processingCount: 0, issuedCount: 0, lockedCount: 0
  });

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editData, setEditData] = useState<any>(null);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [selectedScan, setSelectedScan] = useState<string | null>(null);
  const [loadingScan, setLoadingScan] = useState(false);

  const [isCostingModalOpen, setIsCostingModalOpen] = useState(false);
  const [selectedCostingItem, setSelectedCostingItem] = useState<any>(null);
  const [costingData, setCostingData] = useState<any>({
      medical_cost: 0, takamol_cost: 0, mofa_police_bmet_cost: 0, work_visa_cost: 0,
      visa_processing_cost: 0, ticket_cost: 0, job_arrangement_cost: 0,
      staff_commission: 0, kafeel_refund: 0, other_costs: 0
  });
  const [isFetchingRefund, setIsFetchingRefund] = useState(false);

  const isNewEntry = (uniqueId: string) => {
      if (!uniqueId) return false;
      return parseInt(uniqueId) >= 1201; 
  };

  const fetchStats = useCallback(async (user: any) => {
    let query = supabase
        .from('passport_list')
        .select('date, status, takamol_status')
        .eq('country', selectedCountry)
        .or('age.neq.9999,age.is.null'); 

    // Fetch stats using both Name and Username to combine old data
    if (user.role !== "Admin" && user.role !== "HR") {
        const n = user.name || '';
        const u = user.username || '';
        query = query.or(`staff.ilike.%${n}%,staff.ilike.%${u}%`);
    }
    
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
            total: data.length, currentMonth: currMonthCount, previousMonth: prevMonthCount,
            activeCount: active, processingCount: processing, issuedCount: issued, lockedCount: locked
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

        const [catRes, staffRes, allPassRes] = await Promise.all([
            supabase.from('work_categories').select('*').eq('country', selectedCountry), 
            supabase.from('staff_list').select('name, username'),
            supabase.from('passport_list').select('id, unique_id, name, passport_no, staff').eq('country', selectedCountry).order('id', { ascending: false }) 
        ]);
        setCategoriesList(catRes.data || []);
        setStaffList(staffRes.data || []);
        setAllPassportsForRef(allPassRes.data || []);
    };
    loadMetadata();
  }, [router, selectedCountry, fetchStats]); 

  const fetchData = useCallback(async () => {
    const sessionUser = JSON.parse(localStorage.getItem("currentUser") || "{}");
    const from = page * ITEMS_PER_PAGE;
    const to = from + ITEMS_PER_PAGE - 1;

    let query = supabase.from('passport_list')
        .select('id, unique_id, name, passport_no, mobile, category, staff, due, status, amount, paid, date, age, referred_by, is_free_medical, takamol_status', { count: 'estimated' })
        .eq('country', selectedCountry)
        .or('age.neq.9999,age.is.null'); 

    // 🚀 স্ট্যাটাস ফিল্টারিং লজিক
    if (statusFilter === "Active") {
        query = query.in('status', ['Active', 'Pending']);
    } else if (statusFilter === "Processing") {
        query = query.in('status', ['Visa Requested', 'Processing']);
    } else if (statusFilter === "Issued") {
        query = query.in('status', ['Visa Issued', 'Issued']);
    } else if (statusFilter === "Delivered") {
        query = query.eq('status', 'Delivered');
    }

    if (searchTerm) {
        query = query.or(`unique_id.ilike.%${searchTerm}%,name.ilike.%${searchTerm}%,passport_no.ilike.%${searchTerm}%`);
    }

    // User data fetch logic based on both name and username
    if (sessionUser.role !== "Admin" && sessionUser.role !== "HR") {
        const n = sessionUser.name || '';
        const u = sessionUser.username || '';
        query = query.or(`staff.ilike.%${n}%,staff.ilike.%${u}%`);
    } else if (selectedStaff) {
        // Admin filtering by a specific staff
        const staffDataObj = staffList.find((s:any) => s.name === selectedStaff);
        const u = staffDataObj?.username || selectedStaff;
        query = query.or(`staff.ilike.%${selectedStaff}%,staff.ilike.%${u}%`);
    }

    const { data, count } = await query.order('id', { ascending: false }).range(from, to);
    setPassports(data || []);
    setTotalCount(count || 0);
  }, [page, searchTerm, selectedStaff, selectedCountry, staffList, statusFilter]);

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

  const handleOpenCosting = async (item: any) => {
    setSelectedCostingItem(item);
    setIsFetchingRefund(true);
    let fetchedRefundAmt = 0;
    try {
        const { data: refundData } = await supabase.from('after_ksa_list').select('money_back').eq('passport_no', item.passport_no).eq('country', selectedCountry).maybeSingle();
        if (refundData && refundData.money_back) fetchedRefundAmt = parseFloat(refundData.money_back.replace(/,/g, '')) || 0;
    } catch (err) { console.error(err); }

    const { data } = await supabase.from('passport_costs').select('*').eq('passport_id', item.id).maybeSingle();
    if (data) setCostingData({ ...data, kafeel_refund: fetchedRefundAmt });
    else setCostingData({ medical_cost: 0, takamol_cost: 0, mofa_police_bmet_cost: 0, work_visa_cost: 0, visa_processing_cost: 0, ticket_cost: 0, job_arrangement_cost: 0, staff_commission: 0, kafeel_refund: fetchedRefundAmt, other_costs: 0 });
    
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

      const totalCost = (costingData.medical_cost || 0) + (costingData.takamol_cost || 0) + (costingData.mofa_police_bmet_cost || 0) + (costingData.work_visa_cost || 0) + (costingData.visa_processing_cost || 0) + (costingData.ticket_cost || 0) + (costingData.job_arrangement_cost || 0) + (costingData.staff_commission || 0) + (costingData.kafeel_refund || 0) + (costingData.other_costs || 0);
      const grossProfit = paidAmount - totalCost;

      const payload = {
          passport_id: selectedCostingItem.id, ...costingData, total_cost: totalCost, gross_profit: grossProfit,
          country: selectedCountry, updated_by: currentUser?.name || "Admin"
      };

      const { data: existing } = await supabase.from('passport_costs').select('id').eq('passport_id', selectedCostingItem.id).maybeSingle();

      if (existing) await supabase.from('passport_costs').update(payload).eq('id', existing.id);
      else await supabase.from('passport_costs').insert([payload]);

      toast.success("খরচের হিসাব সফলভাবে সেভ হয়েছে!");
      setIsCostingModalOpen(false);
  };

  const handleLockedVisaClick = () => {
      Swal.fire({ icon: 'warning', title: 'Takamol Required! 🔒', text: 'এই ক্যান্ডিডেটের ভিসা আবেদন করার জন্য আগে তাকামুল (Skill Test) সম্পন্ন করতে হবে। দয়া করে Workflow পেজ থেকে স্ট্যাটাস আপডেট করুন।', confirmButtonColor: '#f59e0b', confirmButtonText: 'ঠিক আছে' });
  };

  const handleApplyVisa = async (item: any) => {
    const ninetyDaysAgo = new Date(); ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);
    const dateString = ninetyDaysAgo.toISOString().split('T')[0];

    const { data: dueDataRaw } = await supabase.from('passport_list').select('id, name, amount, due, status').eq('staff', item.staff).eq('country', selectedCountry).in('status', ['Visa Issued', 'Delivered']).gt('due', 0).gte('date', dateString);

    const dueData = dueDataRaw?.filter(r => ((r.amount || 0) - (r.due || 0)) <= 90000) || [];

    if (dueData.length > 2) {
        Swal.fire({
            icon: 'error', title: 'অ্যাক্সেস বাতিল! ⛔',
            html: `
                <div class="text-left mt-2 space-y-3">
                    <p class="text-red-600 font-bold text-sm">⚠️ সিস্টেম আপনার নতুন ভিসার আবেদনটি ব্লক করেছে!</p>
                    <p class="text-gray-700 text-sm">গত ৯০ দিনের মধ্যে <b>${item.staff}</b>-এর <b>${dueData.length}টি</b> ভিসার পর্যাপ্ত পেমেন্ট এখনো বকেয়া (Due) আছে।</p>
                    <div class="bg-red-50 p-3 rounded-xl border border-red-100">
                        <p class="text-red-700 text-xs font-semibold leading-relaxed"><b>কোম্পানির নীতিমালা:</b> পূর্বের বকেয়া (৯০ হাজার এর কম পেমেন্ট করা ভিসা) ক্লিয়ার না করা পর্যন্ত নতুন কোনো ভিসার আবেদন (Visa Apply) করা সম্পূর্ণ নিষিদ্ধ। দয়া করে দ্রুত বকেয়া পরিশোধ করুন।</p>
                    </div>
                </div>`,
            confirmButtonColor: '#d33', confirmButtonText: 'বুঝতে পেরেছি'
        });
        return; 
    }

    const result = await Swal.fire({ title: 'ভিসা আবেদন?', text: `${item.name} এর জন্য কি ভিসা আবেদন (Visa Apply) করতে চান?`, icon: 'question', showCancelButton: true, confirmButtonColor: '#4f46e5', cancelButtonColor: '#d33', confirmButtonText: 'হ্যাঁ, আবেদন করুন', cancelButtonText: 'না' });

    if (!result.isConfirmed) return;

    const { error } = await supabase.from('passport_list').update({ status: 'Visa Requested' }).eq('id', item.id);
    if (!error) {
        await logActivity('UPDATE', 'Visa Apply', `${currentUser?.name} requested visa for ${item.name} in ${selectedCountry}`);
        toast.success(`✅ Visa Request Sent to Admin for ${item.name}`); 
        fetchData(); fetchStats(currentUser); 
    } else { toast.error("❌ Error sending request. Please try again."); }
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
                {/* 🚀 নতুন যুক্ত করা স্ট্যাটাস ফিল্টার (All Staffs এর সামনে) */}
                <select
                    value={statusFilter}
                    onChange={(e) => { setStatusFilter(e.target.value); setPage(0); }}
                    className="w-full md:w-36 border bg-gray-50 px-3 py-2 rounded-xl text-sm font-semibold text-gray-700 outline-none focus:ring-2 focus:ring-blue-500 shadow-sm cursor-pointer"
                >
                    <option value="All">All</option>
                    <option value="Active">Active</option>
                    <option value="Processing">Processing</option>
                    <option value="Issued">Issued</option>
                    <option value="Delivered">Delivered</option>
                </select>

                {(currentUser?.role === "Admin" || currentUser?.role === "HR") && (
                    <select value={selectedStaff} onChange={(e) => { setSelectedStaff(e.target.value); setPage(0); }} className="w-full md:w-48 border bg-gray-50 px-3 py-2 rounded-xl text-sm font-semibold text-gray-700 outline-none focus:ring-2 focus:ring-blue-500 shadow-sm">
                        <option value="">All Staffs</option>
                        {staffList.map((s:any) => <option key={s.name} value={s.name}>{s.name}</option>)}
                    </select>
                )}
                <input type="text" value={searchTerm} onChange={(e) => {setSearchTerm(e.target.value); setPage(0);}} placeholder="Search ID, Name..." className="w-full md:w-56 border bg-gray-50 px-4 py-2 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500 shadow-sm" />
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

        {/* Micro-visualizations */}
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
                    <p className={`text-sm font-black ${stats.lockedCount > 0 ? 'text-gray-800' : 'text-gray-400'}`}>{stats.lockedCount} Files Locked</p>
                    <p className="text-[9px] font-semibold text-gray-500 mt-0.5">Takamol Pending required</p>
                </div>
            </div>
        </div>

        {/* 🚀 Table UI Component */}
        <PassportTable 
            passports={passports}
            totalCount={totalCount}
            page={page}
            setPage={setPage}
            ITEMS_PER_PAGE={ITEMS_PER_PAGE}
            currentUser={currentUser}
            isNewEntry={isNewEntry}
            handleOpenCosting={handleOpenCosting}
            handleViewScan={handleViewScan}
            handleApplyVisa={handleApplyVisa}
            handleLockedVisaClick={handleLockedVisaClick}
            handleOpenEdit={handleOpenEdit}
        />

      </div>

      {/* MODALS */}
      <PassportFormModal 
        isOpen={isModalOpen} onClose={() => setIsModalOpen(false)}
        onSuccess={() => { setIsModalOpen(false); fetchData(); fetchStats(currentUser); }}
        editData={editData} currentUser={currentUser} categoriesList={categoriesList} staffList={staffList}
        allPassportsForRef={allPassportsForRef} selectedCountry={selectedCountry} 
      />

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