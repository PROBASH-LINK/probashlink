"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activityLogger";
import PassportFormModal from "@/components/PassportFormModal"; 

// Notifications & Alerts
import toast, { Toaster } from "react-hot-toast";
import Swal from "sweetalert2";
import { Lock } from "lucide-react"; // 🎯 Lock icon imported

const ITEMS_PER_PAGE = 10;

export default function PassportListPage() {
  const router = useRouter();

  const [passports, setPassports] = useState<any[]>([]);
  const[searchTerm, setSearchTerm] = useState("");
  const [selectedStaff, setSelectedStaff] = useState(""); 
  const[currentUser, setCurrentUser] = useState<any>(null);
  const [categoriesList, setCategoriesList] = useState<any[]>([]);
  const [staffList, setStaffList] = useState<any[]>([]);
  const[allPassportsForRef, setAllPassportsForRef] = useState<any[]>([]);

  const[page, setPage] = useState(0); 
  const [totalCount, setTotalCount] = useState(0);
  const [stats, setStats] = useState({ total: 0, currentMonth: 0, previousMonth: 0 });

  // Modal States
  const[isModalOpen, setIsModalOpen] = useState(false);
  const [editData, setEditData] = useState<any>(null);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const[selectedScan, setSelectedScan] = useState<string | null>(null);
  const[loadingScan, setLoadingScan] = useState(false);

  const fetchStats = async (user: any) => {
    let query = supabase.from('passport_list').select('date');
    if (user.role !== "Admin" && user.role !== "HR") query = query.eq('staff', user.name);
    const { data } = await query;
    if (data) {
        const now = new Date();
        const currentMonth = now.getMonth();
        const currentYear = now.getFullYear();
        let prevMonth = currentMonth - 1, prevYear = currentYear;
        if (prevMonth < 0) { prevMonth = 11; prevYear--; }

        let currMonthCount = 0, prevMonthCount = 0;
        data.forEach((item: any) => {
            if (item.date) {
                const d = new Date(item.date);
                if (d.getMonth() === currentMonth && d.getFullYear() === currentYear) currMonthCount++;
                if (d.getMonth() === prevMonth && d.getFullYear() === prevYear) prevMonthCount++;
            }
        });
        setStats({ total: data.length, currentMonth: currMonthCount, previousMonth: prevMonthCount });
    }
  };

  useEffect(() => {
    const loadMetadata = async () => {
        const session = localStorage.getItem("currentUser");
        if (!session) return router.replace("/management/login");
        const user = JSON.parse(session);
        setCurrentUser(user);
        fetchStats(user);

        const[catRes, staffRes, allPassRes] = await Promise.all([
            supabase.from('work_categories').select('*'),
            supabase.from('staff_list').select('name'),
            supabase.from('passport_list').select('id, name, passport_no, staff').order('id', { ascending: false }) 
        ]);
        setCategoriesList(catRes.data ||[]);
        setStaffList(staffRes.data ||[]);
        setAllPassportsForRef(allPassRes.data ||[]);
    };
    loadMetadata();
  }, [router]);

  const fetchData = useCallback(async () => {
    const sessionUser = JSON.parse(localStorage.getItem("currentUser") || "{}");
    const from = page * ITEMS_PER_PAGE;
    const to = from + ITEMS_PER_PAGE - 1;

    // 🎯 UPDATE: Added `takamol_status` in the select query
    let query = supabase.from('passport_list').select('id, unique_id, name, passport_no, mobile, category, staff, due, status, amount, paid, date, age, referred_by, is_free_medical, takamol_status', { count: 'estimated' });

    if (searchTerm) query = query.or(`unique_id.ilike.%${searchTerm}%,name.ilike.%${searchTerm}%,passport_no.ilike.%${searchTerm}%`);
    
    // Staff Filtering Logic
    if (sessionUser.role !== "Admin" && sessionUser.role !== "HR") {
        query = query.eq('staff', sessionUser.name);
    } else if (selectedStaff) {
        query = query.eq('staff', selectedStaff);
    }

    const { data, count } = await query.order('id', { ascending: false }).range(from, to);
    setPassports(data ||[]);
    setTotalCount(count || 0);
  }, [page, searchTerm, selectedStaff]);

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

  // 🎯 NEW: Locked Button Handler
  const handleLockedVisaClick = () => {
      Swal.fire({
          icon: 'warning',
          title: 'Takamol Required! 🔒',
          text: 'এই ক্যান্ডিডেটের ভিসা আবেদন করার জন্য আগে তাকামুল (Skill Test) সম্পন্ন করতে হবে। দয়া করে Workflow পেজ থেকে স্ট্যাটাস আপডেট করুন।',
          confirmButtonColor: '#f59e0b',
          confirmButtonText: 'ঠিক আছে'
      });
  };

  // === 1-Click Visa Apply Function (With Strict Due Warning Logic) ===
  const handleApplyVisa = async (item: any) => {
    
    const ninetyDaysAgo = new Date();
    ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);
    const dateString = ninetyDaysAgo.toISOString().split('T')[0];

    const { data: dueDataRaw } = await supabase
        .from('passport_list')
        .select('id, name, amount, due, status')
        .eq('staff', item.staff)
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
        await logActivity('UPDATE', 'Visa Apply', `${currentUser?.name} requested visa for ${item.name}`);
        toast.success(`✅ Visa Request Sent to Admin for ${item.name}`); 
        fetchData(); 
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
                <h1 className="text-xl font-extrabold text-gray-800">Passport Database</h1>
            </div>
            
            <div className="flex flex-col md:flex-row w-full md:w-auto gap-2">
                {/* Staff Filter Dropdown (Only for Admin & HR) */}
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
        <div className="grid grid-cols-3 gap-3 md:gap-6 mb-6">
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

        {/* Desktop View Table */}
        <div className="hidden md:block bg-white rounded-2xl shadow-sm border overflow-hidden">
            <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="bg-gray-50 text-gray-400 font-bold border-b text-[10px] uppercase">
                    <tr>
                        <th className="px-6 py-4">ID & Category</th>
                        <th className="px-6 py-4">Name & Passport</th>
                        <th className="px-6 py-4">Date & Staff</th>
                        <th className="px-6 py-4 text-center">Status & Due</th>
                        <th className="px-6 py-4 text-center">Action</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                    {passports.map((item) => (
                        <tr key={item.id} className="hover:bg-blue-50/50 transition">
                            <td className="px-6 py-4">
                                <div className="flex flex-col">
                                    <span className="font-bold text-blue-600 font-mono">#{item.unique_id}</span>
                                    <span className="text-[10px] text-gray-400 font-bold uppercase">{item.category}</span>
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
                                <div className="flex flex-col items-center justify-center gap-1.5">
                                    <span className={`text-[9px] font-bold px-2 py-0.5 rounded uppercase border ${
                                        item.status === 'Visa Requested' ? 'bg-orange-100 text-orange-700 border-orange-200' : 
                                        item.status === 'Active' ? 'bg-blue-100 text-blue-700 border-blue-200' : 'bg-gray-100 text-gray-600 border-gray-200'
                                    }`}>
                                        {item.status}
                                    </span>
                                    <span className="font-black text-red-500">{item.due} ৳</span>
                                </div>
                            </td>

                            <td className="px-6 py-4 text-center">
                                <div className="flex justify-center gap-2">
                                    <button onClick={() => handleViewScan(item.id)} className="w-8 h-8 flex items-center justify-center bg-gray-100 rounded-full hover:bg-gray-200 transition" title="View Scan">👁️</button>
                                    
                                    {/* 🎯 UPDATE: Takamol Smart Lock Logic */}
                                    {(item.status === 'Active' || item.status === 'Pending') && (
                                        item.takamol_status === 'PASSED' ? (
                                            <button onClick={() => handleApplyVisa(item)} className="px-3 h-8 flex items-center justify-center bg-indigo-50 text-indigo-600 text-[10px] uppercase font-bold rounded-full hover:bg-indigo-100 transition shadow-sm border border-indigo-100">
                                                ✈️ Apply Visa
                                            </button>
                                        ) : (
                                            <button onClick={handleLockedVisaClick} className="px-3 h-8 flex items-center justify-center bg-gray-100 text-gray-400 text-[10px] uppercase font-bold rounded-full cursor-not-allowed border border-gray-200 gap-1.5" title="Takamol Pending">
                                                <Lock size={12}/> Locked
                                            </button>
                                        )
                                    )}

                                    {(currentUser?.role === 'Admin' || currentUser?.role === 'HR') && (
                                        <button onClick={() => handleOpenEdit(item)} className="w-8 h-8 flex items-center justify-center bg-blue-50 text-blue-600 rounded-full hover:bg-blue-100 transition" title="Edit">✏️</button>
                                    )}
                                </div>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
            <div className="flex justify-between items-center bg-gray-50 p-4 border-t">
                <p className="text-[10px] font-bold text-gray-400 uppercase">Records: {totalCount}</p>
                <div className="flex gap-2">
                    <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="px-4 py-1.5 bg-white border rounded-xl text-xs font-bold disabled:opacity-30">Prev</button>
                    <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage(p => p + 1)} className="px-4 py-1.5 bg-blue-600 text-white rounded-xl text-xs font-bold disabled:opacity-30">Next</button>
                </div>
            </div>
        </div>

        {/* Mobile View */}
        <div className="md:hidden space-y-4">
            {passports.map((item) => (
                <div key={item.id} className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 relative">
                    <div className="flex justify-between items-start mb-2">
                        <span className="text-blue-600 font-mono font-bold text-[10px] bg-blue-50 px-2 py-0.5 rounded">#{item.unique_id}</span>
                    </div>
                    <h3 className="font-black text-gray-800 uppercase text-lg leading-tight mb-4 flex items-center gap-2">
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
                    
                    <div className="mt-4 p-3 bg-red-50 rounded-xl flex justify-between items-center px-4 border border-red-100">
                        <div className="flex flex-col gap-1 items-start">
                            <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Current Status</span>
                            <span className={`text-[9px] font-bold px-2 py-0.5 rounded uppercase border ${
                                item.status === 'Visa Requested' ? 'bg-orange-100 text-orange-700 border-orange-200' : 
                                item.status === 'Active' ? 'bg-blue-100 text-blue-700 border-blue-200' : 'bg-gray-100 text-gray-600 border-gray-200'
                            }`}>
                                {item.status}
                            </span>
                        </div>
                        <div className="flex flex-col gap-1 items-end">
                            <span className="text-[9px] font-black text-red-400 uppercase tracking-widest">Total Due</span>
                            <span className="font-black text-red-600 text-lg leading-none">{item.due} ৳</span>
                        </div>
                    </div>

                    {/* Buttons Layout Mobile */}
                    <div className="grid grid-cols-2 gap-2 mt-4">
                        <button onClick={() => handleViewScan(item.id)} className="col-span-1 py-3 bg-gray-100 rounded-xl text-[11px] font-bold text-gray-600 active:scale-95 transition">Scan 👁️</button>
                        
                        {(currentUser?.role === 'Admin' || currentUser?.role === 'HR') ? (
                            <button onClick={() => handleOpenEdit(item)} className="col-span-1 py-3 bg-blue-100 rounded-xl text-[11px] font-bold text-blue-700 active:scale-95 transition">Edit ✏️</button>
                        ) : (
                            <div className="col-span-1"></div>
                        )}

                        {/* 🎯 UPDATE: Mobile 1-Click Apply Visa Locked Logic */}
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
            ))}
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
      />

      {isViewModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/95 backdrop-blur-sm" onClick={() => setIsViewModalOpen(false)}>
            <div className="relative w-full max-w-4xl flex flex-col items-center">
                <button className="absolute -top-12 right-0 text-white text-3xl">✕</button>
                {loadingScan ? (
                    <div className="text-white flex flex-col items-center font-bold uppercase tracking-widest text-xs animate-pulse">Fetching Document...</div>
                ) : (
                    <img src={selectedScan || ""} alt="Scan" className="max-w-full max-h-[85vh] rounded-2xl shadow-2xl border-2 border-white/20 shadow-white/10" />
                )}
            </div>
        </div>
      )}
    </div>
  );
}