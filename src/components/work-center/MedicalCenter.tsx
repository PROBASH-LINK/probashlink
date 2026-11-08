// ফাইল পাথ: src/app/management/dashboard/medical-center/page.tsx
"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import type {CompanyPreviewReader} from '@/lib/companies/preview-reader';
import { supabase } from "@/lib/supabase";
import toast from "react-hot-toast";


import CenterSlipUpload from './CenterSlipUpload';
import { useCountry } from "@/context/CountryContext";
import { Loader2, Search, Activity, User, Wallet, CalendarDays, Calendar } from "lucide-react";

export default function MedicalCenterPage({workspace}:{workspace?:CompanyPreviewReader}={}) {
  const [loadError,setLoadError]=useState('');
  const router = useRouter();
  const { selectedCountry } = useCountry();

  const [loading, setLoading] = useState(true);
  const [requests, setRequests] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  // 🕒 Time Tab State
  const [timeTab, setTimeTab] = useState<"total" | "this_month" | "last_month">("this_month");

  const [currentUser, setCurrentUser] = useState<any>(null);

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    if(workspace){try{setLoadError('');setCurrentUser({name:'Miraj',role:'Admin'});const rows=await workspace.load('passport_list');setRequests(rows.filter(row=>row.country===selectedCountry&&row.is_hidden_medical!==true).map(row=>({...row,medical_progress:row.medical_progress??'Unrecorded'})));}catch{setLoadError('Could not load work records. Please retry.');}finally{setLoading(false);}return;}
    const session = JSON.parse(localStorage.getItem("currentUser") || "{}");
    if (!session?.username) {
        router.push("/management/login");
        return;
    }
    setCurrentUser(session);

    const { data, error } = await supabase
      .from('passport_list')
      .select('id, name, passport_no, staff, medical_status, medical_fee, medical_progress, date, status, is_hidden_medical')
      .eq('country', selectedCountry)
      .order('id', { ascending: false });

    if (!error && data) {
        // 🚀 Filter out globally hidden records
        setRequests(data.filter(r => r.is_hidden_medical !== true));
    }
    setLoading(false);
  }, [selectedCountry, router,workspace]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  const handleStatusChange = async (id: number, newStatus: string) => {
      if(workspace?.readOnly)return;
      setRequests(prev => prev.map(r => r.id === id ? { ...r, medical_progress: newStatus } : r));
      const { error } = await supabase.from('passport_list').update({ medical_progress: newStatus }).eq('id', id);
      if (error) toast.error("Failed to update status!");
      else toast.success("Status Updated Successfully!");
  };

  // 🚀 Global Hide Logic (Updates Database)


  const filteredRequests = useMemo(() => {
      let filtered = requests;

      // 🕒 Filter by Time Tab
      if (timeTab !== "total") {
          const now = new Date();
          const currentYear = now.getFullYear();
          const currentMonth = now.getMonth();

          filtered = filtered.filter(r => {
              if (!r.date) return false;
              const itemDate = new Date(r.date);
              if (isNaN(itemDate.getTime())) return false;

              const itemYear = itemDate.getFullYear();
              const itemMonth = itemDate.getMonth();

              if (timeTab === "this_month") {
                  return itemYear === currentYear && itemMonth === currentMonth;
              } else if (timeTab === "last_month") {
                  const targetYear = currentMonth === 0 ? currentYear - 1 : currentYear;
                  const targetMonth = currentMonth === 0 ? 11 : currentMonth - 1;
                  return itemYear === targetYear && itemMonth === targetMonth;
              }
              return true;
          });
      }

      if (statusFilter !== "All") {
          filtered = filtered.filter(r => (r.medical_progress || "Pending") === statusFilter);
      }

      if (searchTerm) {
          const term = searchTerm.toLowerCase();
          filtered = filtered.filter(r =>
              r.name?.toLowerCase().includes(term) ||
              r.passport_no?.toLowerCase().includes(term) ||
              r.staff?.toLowerCase().includes(term)
          );
      }

      return filtered;
  }, [requests, searchTerm, statusFilter, timeTab]);

  const groupedRequests = useMemo(() => {
      const groups: Record<string, any[]> = {};
      filteredRequests.forEach(req => {
          const dateStr = req.date || "N/A";
          if (!groups[dateStr]) groups[dateStr] = [];
          groups[dateStr].push(req);
      });

      return Object.keys(groups).sort((a, b) => {
          if (a === "N/A") return 1;
          if (b === "N/A") return -1;
          return new Date(b).getTime() - new Date(a).getTime();
      }).map(date => ({
          date,
          items: groups[date]
      }));
  }, [filteredRequests]);

  // 🚀 Automated Financial Calculation
  let totalFee = 0;
  let totalCost = 0;
  let totalStaffProfit = 0;
  let totalOfficeProfit = 0;

  filteredRequests.forEach(r => {
      const mFee = parseFloat(r.medical_fee || 0);
      const mCost = 9000;
      const remaining = mFee - mCost;

      totalFee += mFee;
      totalCost += mCost;
      totalStaffProfit += (remaining / 2);
      totalOfficeProfit += (remaining / 2);
  });

  const getStatusColor = (status: string) => {
      switch(status) {
          case 'Complete': return 'bg-surface-emerald-100 text-ink-emerald-700 border-line-emerald-200';
          case 'Processing': return 'bg-surface-blue-100 text-ink-blue-700 border-line-blue-200';
          default: return 'bg-surface-orange-100 text-ink-orange-700 border-line-orange-200';
      }
  };

  const isAdmin = currentUser?.role === "Admin" || false /* username exceptions removed */ || false /* username exceptions removed */;

  if(loadError)return <div role="alert" className="p-6"><p>{loadError}</p><button onClick={fetchRequests}>Try again</button></div>;
  return (
    <div className="w-full flex flex-col min-h-screen bg-surface-gray-50 pb-20 font-sans relative">


      <div className="bg-surface-white shadow-sm border-b sticky top-0 z-20 px-4 py-4 mb-6">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
            <div>
                <p className="text-ink-pink-600 text-xs print:text-[10px] uppercase font-black tracking-widest mb-1 flex items-center gap-1">
                    <Activity size={12}/> Medical Management
                </p>
                <h2 className="text-2xl font-black text-ink-gray-800 flex items-center gap-2">
                    Medical Center <span className="text-ink-pink-600 text-lg">({selectedCountry})</span>
                </h2>
            </div>

            <div className="flex flex-col sm:flex-row w-full lg:w-auto gap-3">
                <div className="relative w-full sm:w-56">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-gray-600" size={16} />
                    <input
                        type="text" placeholder="Search by name, PP..."
                        value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pl-9 pr-3 py-2.5 text-sm font-bold border border-line-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-pink-500 bg-surface-gray-50 transition-all"
                    />
                </div>

                <div data-center-status className="flex bg-surface-gray-100 p-1.5 rounded-xl w-full sm:w-auto">
                    <button onClick={() => setStatusFilter('All')} className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-bold transition-all ${statusFilter === 'All' ? 'bg-surface-white text-ink-gray-900 shadow-sm' : 'text-ink-gray-500'}`}>All</button>
                    <button onClick={() => setStatusFilter('Pending')} className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-bold transition-all ${statusFilter === 'Pending' ? 'bg-surface-white text-ink-orange-600 shadow-sm' : 'text-ink-gray-500'}`}>Pending</button>
                    <button onClick={() => setStatusFilter('Processing')} className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-bold transition-all ${statusFilter === 'Processing' ? 'bg-surface-white text-ink-blue-600 shadow-sm' : 'text-ink-gray-500'}`}>Processing</button>
                    <button onClick={() => setStatusFilter('Complete')} className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-bold transition-all ${statusFilter === 'Complete' ? 'bg-surface-white text-ink-emerald-600 shadow-sm' : 'text-ink-gray-500'}`}>Complete</button>
                </div>
            </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto w-full px-4 space-y-6">

        {/* 🕒 Time Filter Tabs */}
        <div data-center-period className="flex bg-surface-gray-200/80 p-1.5 rounded-2xl w-full sm:w-fit border border-line-gray-200 shadow-inner">
            <button
                onClick={() => setTimeTab("this_month")}
                className={`flex-1 sm:flex-none px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all duration-200 flex items-center justify-center gap-2 ${
                    timeTab === "this_month"
                        ? "bg-surface-white text-ink-pink-600 shadow-sm"
                        : "text-ink-gray-600 hover:text-ink-gray-900"
                }`}
            >
                <CalendarDays size={14} /> This Month
            </button>
            <button
                onClick={() => setTimeTab("last_month")}
                className={`flex-1 sm:flex-none px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all duration-200 flex items-center justify-center gap-2 ${
                    timeTab === "last_month"
                        ? "bg-surface-white text-ink-pink-600 shadow-sm"
                        : "text-ink-gray-600 hover:text-ink-gray-900"
                }`}
            >
                <CalendarDays size={14} /> Last Month
            </button>
            <button
                onClick={() => setTimeTab("total")}
                className={`flex-1 sm:flex-none px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all duration-200 flex items-center justify-center gap-2 ${
                    timeTab === "total"
                        ? "bg-surface-white text-ink-pink-600 shadow-sm"
                        : "text-ink-gray-600 hover:text-ink-gray-900"
                }`}
            >
                <Calendar size={14} /> Total
            </button>
        </div>

        {/* 📊 Summary Cards (Updated with automated metrics) */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-surface-white p-5 rounded-2xl shadow-sm border border-line-gray-200 flex items-center justify-between">
                <div>
                    <p className="text-xs print:text-[10px] font-bold text-ink-gray-600 uppercase tracking-widest">Total Candidates</p>
                    <h3 className="text-2xl font-black text-ink-gray-800">{filteredRequests.length}</h3>
                </div>
                <div className="w-10 h-10 rounded-full bg-surface-gray-50 flex items-center justify-center text-ink-gray-500"><User size={20}/></div>
            </div>
            <div className="bg-surface-white p-5 rounded-2xl shadow-sm border border-line-pink-200 flex items-center justify-between">
                <div>
                    <p className="text-xs print:text-[10px] font-bold text-ink-pink-500 uppercase tracking-widest">Total Fee (M-Fee)</p>
                    <h3 className="text-2xl font-black text-ink-pink-700">{workspace&&filteredRequests.some(r=>r.medical_fee==null)?'Not recorded':totalFee.toLocaleString()} ৳</h3>
                </div>
                <div className="w-10 h-10 rounded-full bg-surface-pink-50 flex items-center justify-center text-ink-pink-600"><Wallet size={20}/></div>
            </div>
            <div className="bg-surface-white p-5 rounded-2xl shadow-sm border border-line-indigo-200 flex items-center justify-between">
                <div>
                    <p className="text-xs print:text-[10px] font-bold text-ink-indigo-500 uppercase tracking-widest">Staff Profit (50%)</p>
                    <h3 className="text-2xl font-black text-ink-indigo-700">{workspace&&filteredRequests.some(r=>r.medical_fee==null)?'Not recorded':totalStaffProfit.toLocaleString()} ৳</h3>
                </div>
                <div className="w-10 h-10 rounded-full bg-surface-indigo-50 flex items-center justify-center text-ink-indigo-600"><User size={20}/></div>
            </div>
            <div className="bg-slate-900 p-5 rounded-2xl shadow-lg border border-slate-800 flex items-center justify-between relative overflow-hidden">
                <div className="absolute right-[-20px] top-[-20px] bg-emerald-500 w-24 h-24 rounded-full blur-3xl opacity-20"></div>
                <div className="relative z-10">
                    <p className="text-xs print:text-[10px] font-bold text-ink-emerald-400 uppercase tracking-widest">Office Profit (50%)</p>
                    <h3 className="text-2xl font-black text-white">{workspace&&filteredRequests.some(r=>r.medical_fee==null)?'Not recorded':totalOfficeProfit.toLocaleString()} ৳</h3>
                </div>
            </div>
        </div>

        {loading ? (
             <div className="flex flex-col items-center justify-center h-64 text-ink-pink-600">
               <Loader2 className="animate-spin mb-3" size={32} />
               <span className="text-xs font-bold uppercase tracking-widest">Loading Records...</span>
             </div>
        ) : groupedRequests.length === 0 ? (
            <div className="text-center py-20 bg-surface-white rounded-[2rem] border border-dashed border-line-gray-300 text-ink-gray-600 shadow-sm">
                <p className="font-bold uppercase tracking-widest text-sm">No Medical Records Found.</p>
            </div>
        ) : (
            <div className="space-y-10">
                {groupedRequests.map((group) => (
                    <div key={group.date}>
                        <div className="flex items-center gap-3 mb-4 pl-1">
                            <span className="bg-surface-pink-100 text-ink-pink-700 border border-line-pink-200 px-4 py-1.5 rounded-lg text-xs font-black uppercase tracking-widest flex items-center gap-2 shadow-sm">
                                <CalendarDays size={14}/> {group.date === "N/A" ? "No Date Provided" : new Date(group.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                            </span>
                            <span className="text-ink-gray-600 font-bold text-xs uppercase tracking-widest bg-surface-white border border-line-gray-200 px-2 py-1 rounded-md">{group.items.length} Records</span>
                        </div>

                        {/* 💻 DESKTOP TABLE */}
                        <div className="hidden md:block bg-surface-white rounded-2xl shadow-sm border border-line-gray-200 overflow-hidden">
                            <table className="w-full text-left text-sm whitespace-nowrap">
                                <thead className="bg-surface-gray-50 text-ink-gray-500 font-black border-b border-line-gray-200 uppercase text-xs print:text-[10px] tracking-widest">
                                    <tr>
                                        <th className="px-6 py-4 w-10 text-center">SL</th>
                                        <th className="px-6 py-4">Candidate & Staff</th>
                                        <th className="px-6 py-4">Medical Result</th>
                                        <th className="px-6 py-4 text-center">Financials (M-Fee, Cost, Profit)</th>
                                        <th className="px-6 py-4 text-center">Progress Status</th><th className="px-6 py-4 text-center">Center slip</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-line-gray-100">
                                    {group.items.map((req, index) => {
                                        const mFee = parseFloat(req.medical_fee || 0);
                                        const mCost = 9000; // Fixed Medical Cost
                                        const remaining = mFee - mCost;
                                        const staffProfit = remaining / 2;
                                        const officeProfit = remaining / 2;

                                        const progress = req.medical_progress || "Pending";
                                        const isLocked = progress === 'Complete';

                                        return (
                                            <tr key={req.id} className="hover:bg-surface-pink-50/30 transition duration-150">
                                                <td className="px-6 py-4 text-center text-ink-gray-600 font-mono font-bold text-xs">{index + 1}</td>

                                                <td className="px-6 py-4">
                                                    <p className="font-black text-ink-gray-800 uppercase">{req.name}</p>
                                                    <p className="font-mono text-xs print:text-[10px] font-bold text-ink-pink-600 mt-0.5">🛂 {req.passport_no}</p>
                                                    <p className="text-xs print:text-[9px] font-bold text-ink-gray-500 uppercase mt-1 flex items-center gap-1"><User size={10}/> {req.staff}</p>
                                                </td>

                                                <td className="px-6 py-4">
                                                    <span className={`inline-block px-3 py-1.5 rounded text-xs print:text-[10px] font-black uppercase tracking-widest border ${req.medical_status === 'FIT' ? 'bg-surface-emerald-100 text-ink-emerald-700 border-line-emerald-200' : req.medical_status === 'UNFIT' ? 'bg-surface-red-100 text-ink-red-700 border-line-red-200' : 'bg-surface-gray-100 text-ink-gray-600 border-line-gray-200'}`}>
                                                        {req.medical_status || "Pending Result"}
                                                    </span>
                                                </td>

                                                <td className="px-6 py-4 text-center">
                                                    <div className="flex flex-col items-center gap-1 text-xs print:text-[10px] font-black uppercase tracking-wide">
                                                        <span className="text-ink-blue-700">M-Fee: {workspace&&req.medical_fee==null?'Not recorded':mFee.toLocaleString()} ৳</span>
                                                        <span className="text-ink-orange-700">M-Cost: 9,000 ৳</span>
                                                        <span className={`border-t border-line-gray-200 pt-1 mt-0.5 w-full text-center ${staffProfit >= 0 ? 'text-ink-emerald-600' : 'text-ink-red-600'}`}>
                                                            Staff: {workspace&&req.medical_fee==null?'Not recorded':staffProfit.toLocaleString()} ৳ | Office: {workspace&&req.medical_fee==null?'Not recorded':officeProfit.toLocaleString()} ৳
                                                        </span>
                                                    </div>
                                                </td>

                                                <td className="px-6 py-4 text-center">
                                                    <select
                                                        value={progress}
                                                        disabled={workspace?.readOnly||isLocked}
                                                        onChange={(e) => handleStatusChange(req.id, e.target.value)}
                                                        className={`px-3 py-1.5 rounded-lg text-xs print:text-[10px] font-black uppercase tracking-widest border outline-none shadow-sm transition-colors ${getStatusColor(progress)} ${isLocked ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'}`}
                                                    >
                                                        {workspace&&progress==='Unrecorded'&&<option value="Unrecorded">Unrecorded</option>}<option value="Pending">Pending</option>
                                                        <option value="Processing">Processing</option>
                                                        {(isAdmin || progress === 'Complete') && <option value="Complete">Complete</option>}
                                                    </select>
                                                </td>
                                                <td className="px-6 py-4"><CenterSlipUpload passportId={req.id} name={req.name} passportNo={req.passport_no} readOnly={Boolean(workspace?.readOnly)}/></td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        {/* 📱 MOBILE VIEW */}
                        <div className="md:hidden flex flex-col gap-4">
                            {group.items.map((req, index) => {
                                const mFee = parseFloat(req.medical_fee || 0);
                                const mCost = 9000;
                                const remaining = mFee - mCost;
                                const staffProfit = remaining / 2;
                                const officeProfit = remaining / 2;

                                const progress = req.medical_progress || "Pending";
                                const isLocked = progress === 'Complete';

                                return (
                                    <div key={req.id} className="bg-surface-white p-5 rounded-2xl shadow-sm border border-line-gray-200 relative">

                                        <div className="flex justify-between items-start mb-3 border-b border-line-gray-100 pb-3">
                                            <div>
                                                <span className="text-xs print:text-[10px] font-black bg-slate-800 text-white px-2 py-0.5 rounded align-middle mr-2">#{index + 1}</span>
                                                <span className="font-black text-ink-gray-800 uppercase text-sm align-middle">{req.name}</span>
                                                <p className="font-mono text-xs print:text-[10px] font-bold text-ink-pink-600 mt-1">🛂 {req.passport_no}</p>
                                            </div>
                                            <select
                                                value={progress}
                                                disabled={workspace?.readOnly||isLocked}
                                                onChange={(e) => handleStatusChange(req.id, e.target.value)}
                                                className={`px-2 py-1 rounded text-xs print:text-[9px] font-black uppercase tracking-widest border outline-none ${getStatusColor(progress)} ${isLocked ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'}`}
                                            >
                                                {workspace&&progress==='Unrecorded'&&<option value="Unrecorded">Unrecorded</option>}<option value="Pending">PENDING</option>
                                                <option value="Processing">PROCESSING</option>
                                                {(isAdmin || progress === 'Complete') && <option value="Complete">COMPLETE</option>}
                                            </select>
                                        </div>

                                        <div className="mb-4">
                                            <p className="text-xs print:text-[9px] text-ink-gray-600 uppercase font-bold mb-1 flex items-center gap-1"><User size={10}/> Staff: {req.staff}</p>
                                            <span className={`inline-block mt-1 px-2.5 py-1 rounded text-xs print:text-[9px] font-black uppercase tracking-widest border ${req.medical_status === 'FIT' ? 'bg-surface-emerald-100 text-ink-emerald-700 border-line-emerald-200' : req.medical_status === 'UNFIT' ? 'bg-surface-red-100 text-ink-red-700 border-line-red-200' : 'bg-surface-gray-100 text-ink-gray-600 border-line-gray-200'}`}>
                                                Result: {req.medical_status || "Pending"}
                                            </span>
                                        </div>

                                        <div className="flex justify-between items-center bg-surface-gray-50 p-3 rounded-xl border border-line-gray-100 mb-4">
                                            <div className="flex flex-col text-xs print:text-[10px] font-black uppercase">
                                                <span className="text-ink-blue-700">M-Fee: {workspace&&req.medical_fee==null?'Not recorded':mFee.toLocaleString()} ৳</span>
                                                <span className="text-ink-orange-700 mt-0.5">M-Cost: 9,000 ৳</span>
                                            </div>
                                            <div className="text-right">
                                                <p className="text-xs print:text-[9px] text-ink-gray-600 font-bold uppercase mb-0.5">Profit Share</p>
                                                <div className="text-xs print:text-[10px] font-black">
                                                    <span className={staffProfit >= 0 ? 'text-ink-emerald-600' : 'text-ink-red-600'}>Staff: {workspace&&req.medical_fee==null?'Not recorded':staffProfit.toLocaleString()} ৳</span>
                                                    <br/>
                                                    <span className={officeProfit >= 0 ? 'text-ink-indigo-600' : 'text-ink-red-600'}>Office: {workspace&&req.medical_fee==null?'Not recorded':officeProfit.toLocaleString()} ৳</span>
                                                </div>
                                            </div>
                                        </div>
                                        <CenterSlipUpload passportId={req.id} name={req.name} passportNo={req.passport_no} readOnly={Boolean(workspace?.readOnly)}/>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                ))}
            </div>
        )}
      </div>
    </div>
  );
}
