"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import PassportFormModal from "@/components/PassportFormModal"; 
import { useCountry } from "@/context/CountryContext"; 
import PassportTable from "./PassportTable"; 

import { Toaster } from "react-hot-toast";
import { Lock } from "lucide-react"; 

const ITEMS_PER_PAGE = 10;

export default function PassportListPage() {
  const router = useRouter();
  const { selectedCountry } = useCountry(); 

  const [passports, setPassports] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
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

    if (sessionUser.role !== "Admin" && sessionUser.role !== "HR") {
        const n = sessionUser.name || '';
        const u = sessionUser.username || '';
        query = query.or(`staff.ilike.%${n}%,staff.ilike.%${u}%`);
    } else if (selectedStaff) {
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
    setLoadingScan(true); 
    setIsViewModalOpen(true); 
    setSelectedScan(null);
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

  return (
    <div className="w-full flex flex-col min-h-screen bg-slate-50 pb-20 relative font-sans text-slate-900">
      <Toaster position="top-center" />

      {/* Header Bar - উচ্চ কনট্রাস্ট এবং স্পষ্ট দৃশ্যমানতা */}
      <div className="bg-white shadow-xs border-b border-slate-300 sticky top-0 z-10 px-4 py-4 mb-4">
        <div className="flex flex-col md:flex-row justify-between items-center gap-4 max-w-7xl mx-auto">
            <div className="w-full md:w-auto text-left">
                <p className="text-slate-500 text-xs font-black uppercase tracking-widest">Management</p>
                <h1 className="text-2xl font-black text-slate-950">
                    Passport Database <span className="text-blue-700">({selectedCountry})</span>
                </h1>
            </div>
            
            <div className="flex flex-col md:flex-row w-full md:w-auto gap-2.5">
                {/* স্ট্যাটাস ফিল্টার */}
                <select
                    value={statusFilter}
                    onChange={(e) => { setStatusFilter(e.target.value); setPage(0); }}
                    className="w-full md:w-36 border-2 border-slate-300 bg-white px-3 py-2.5 rounded-xl text-xs font-black text-slate-900 outline-none focus:border-blue-600 shadow-xs cursor-pointer"
                >
                    <option value="All">All Status</option>
                    <option value="Active">Active</option>
                    <option value="Processing">Processing</option>
                    <option value="Issued">Issued</option>
                    <option value="Delivered">Delivered</option>
                </select>

                {(currentUser?.role === "Admin" || currentUser?.role === "HR") && (
                    <select 
                        value={selectedStaff} 
                        onChange={(e) => { setSelectedStaff(e.target.value); setPage(0); }} 
                        className="w-full md:w-48 border-2 border-slate-300 bg-white px-3 py-2.5 rounded-xl text-xs font-black text-slate-900 outline-none focus:border-blue-600 shadow-xs cursor-pointer"
                    >
                        <option value="">All Staffs</option>
                        {staffList.map((s:any) => <option key={s.name} value={s.name}>{s.name}</option>)}
                    </select>
                )}

                <input 
                    type="text" 
                    value={searchTerm} 
                    onChange={(e) => {setSearchTerm(e.target.value); setPage(0);}} 
                    placeholder="Search ID, Name, Passport..." 
                    className="w-full md:w-60 border-2 border-slate-300 bg-white px-4 py-2.5 rounded-xl text-xs font-black outline-none focus:border-blue-600 text-slate-950 shadow-xs placeholder:text-slate-400" 
                />

                {(currentUser?.role === "Admin" || currentUser?.role === "HR") && (
                    <button 
                        onClick={() => { setEditData(null); setIsModalOpen(true); }} 
                        className="w-full md:w-auto bg-blue-600 hover:bg-blue-700 text-white px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider shadow-md transition active:scale-95 cursor-pointer"
                    >
                        + New Registration
                    </button>
                )}
            </div>
        </div>
      </div>

      <div className="px-4 max-w-7xl mx-auto w-full space-y-4">
        {/* Stats Summary Cards - স্পষ্ট বর্ডার ও বোল্ড টেক্সট */}
        <div className="grid grid-cols-3 gap-3 md:gap-6">
            <div className="bg-white p-4 md:p-5 rounded-2xl shadow-xs border-2 border-blue-200 relative overflow-hidden transition hover:shadow-md">
                <div className="absolute right-[-10px] top-[-10px] p-4 opacity-5 text-blue-800 text-6xl md:text-7xl pointer-events-none">📊</div>
                <p className="text-xs font-black text-slate-500 uppercase tracking-widest">Total</p>
                <h3 className="text-2xl md:text-4xl font-black text-blue-700 mt-1">{stats.total}</h3>
            </div>
            <div className="bg-white p-4 md:p-5 rounded-2xl shadow-xs border-2 border-emerald-200 relative overflow-hidden transition hover:shadow-md">
                <div className="absolute right-[-10px] top-[-10px] p-4 opacity-5 text-emerald-800 text-6xl md:text-7xl pointer-events-none">📅</div>
                <p className="text-xs font-black text-slate-500 uppercase tracking-widest">This Month</p>
                <h3 className="text-2xl md:text-4xl font-black text-emerald-700 mt-1">{stats.currentMonth}</h3>
            </div>
            <div className="bg-white p-4 md:p-5 rounded-2xl shadow-xs border-2 border-purple-200 relative overflow-hidden transition hover:shadow-md">
                <div className="absolute right-[-10px] top-[-10px] p-4 opacity-5 text-purple-800 text-6xl md:text-7xl pointer-events-none">⏳</div>
                <p className="text-xs font-black text-slate-500 uppercase tracking-widest">Last Month</p>
                <h3 className="text-2xl md:text-4xl font-black text-purple-700 mt-1">{stats.previousMonth}</h3>
            </div>
        </div>
        {/* 🚀 Table UI Component (Costing বাদ দিয়ে) */}
        <PassportTable 
            passports={passports}
            totalCount={totalCount}
            page={page}
            setPage={setPage}
            ITEMS_PER_PAGE={ITEMS_PER_PAGE}
            currentUser={currentUser}
            isNewEntry={isNewEntry}
            handleViewScan={handleViewScan}
            handleOpenEdit={handleOpenEdit}
        />

      </div>

      {/* MODAL: Passport Form Modal */}
      <PassportFormModal 
        isOpen={isModalOpen} 
        onClose={() => setIsModalOpen(false)}
        onSuccess={() => { setIsModalOpen(false); fetchData(); fetchStats(currentUser); }}
        editData={editData} 
        currentUser={currentUser} 
        categoriesList={categoriesList} 
        staffList={staffList}
        allPassportsForRef={allPassportsForRef} 
        selectedCountry={selectedCountry} 
      />

      {/* MODAL: View Passport Scan */}
      {isViewModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-xs" onClick={() => setIsViewModalOpen(false)}>
            <div className="relative w-full max-w-4xl flex flex-col items-center">
                <button className="absolute -top-12 right-0 text-white text-3xl hover:text-red-400 transition-colors font-bold cursor-pointer">✕</button>
                {loadingScan ? (
                    <div className="text-white flex flex-col items-center font-black uppercase tracking-widest text-xs animate-pulse gap-3">
                        <div className="w-8 h-8 border-4 border-white border-t-transparent rounded-full animate-spin"></div>
                        Fetching Document...
                    </div>
                ) : (
                    <img src={selectedScan || ""} alt="Scan" className="max-w-full max-h-[85vh] rounded-2xl shadow-2xl border-2 border-white/20 object-contain bg-white" />
                )}
            </div>
        </div>
      )}
    </div>
  );
}