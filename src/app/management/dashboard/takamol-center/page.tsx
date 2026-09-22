// ফাইল পাথ: src/app/management/dashboard/takamol-center/page.tsx
"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import toast, { Toaster } from "react-hot-toast";
import Swal from "sweetalert2";
import { useCountry } from "@/context/CountryContext";
import { Loader2, Search, CheckCircle2, FileText, User, DollarSign, Wallet, Lock, CalendarDays, Calendar, Clock, Trash2 } from "lucide-react";

export default function TakamolCenterPage() {
  const router = useRouter();
  const { selectedCountry } = useCountry();

  const [loading, setLoading] = useState(true);
  const [requests, setRequests] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  // 🕒 Time Tab State (Unpaid / Paid / Total)
  const [timeTab, setTimeTab] = useState<"total" | "unpaid" | "paid">("unpaid");

  const [currentUser, setCurrentUser] = useState<any>(null);

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    const session = JSON.parse(localStorage.getItem("currentUser") || "{}");
    if (!session?.username) {
        router.push("/management/login");
        return;
    }
    setCurrentUser(session);

    const { data, error } = await supabase
      .from('passport_list')
      .select('id, name, passport_no, staff, takamol_ticket_status, takamol_fee, takamol_type, takamol_progress, date, status, is_hidden_takamol')
      .eq('country', selectedCountry)
      .order('id', { ascending: false });

    if (!error && data) {
        // 🚀 Filter out globally hidden records and ensure it has takamol ticket status
        setRequests(data.filter(r => r.is_hidden_takamol !== true && r.takamol_ticket_status));
    }
    setLoading(false);
  }, [selectedCountry, router]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  const handleStatusChange = async (id: number, newStatus: string) => {
      if (newStatus === "Complete" && currentUser?.role === "HR") {
          toast.error("HR can view and update, but cannot mark as Complete!");
          return;
      }
      setRequests(prev => prev.map(r => r.id === id ? { ...r, takamol_progress: newStatus } : r));
      const { error } = await supabase.from('passport_list').update({ takamol_progress: newStatus }).eq('id', id);
      if (error) toast.error("Failed to update status!");
      else toast.success("Status Updated Successfully!");
  };

  const hideItem = async (id: number) => {
      const confirm = await Swal.fire({
          title: 'Hide Record Globally?',
          text: "এটি সবার পেজ থেকে রিমুভ হয়ে যাবে, কিন্তু ডাটাবেজে সুরক্ষিত থাকবে!",
          icon: 'warning',
          showCancelButton: true,
          confirmButtonColor: '#ef4444',
          cancelButtonColor: '#9ca3af',
          confirmButtonText: 'Yes, hide it!'
      });

      if (confirm.isConfirmed) {
          setRequests(prev => prev.filter(r => r.id !== id));
          const { error } = await supabase.from('passport_list').update({ is_hidden_takamol: true }).eq('id', id);
          if (error) toast.error("Failed to hide globally!");
          else toast.success("Removed globally from view!");
      }
  };

  const filteredRequests = useMemo(() => {
      let filtered = requests;

      // 🕒 Filter by Unpaid/Paid Tab
      if (timeTab === "unpaid") {
          filtered = filtered.filter(r => r.takamol_progress !== "Complete");
      } else if (timeTab === "paid") {
          filtered = filtered.filter(r => r.takamol_progress === "Complete");
      }

      if (statusFilter !== "All") {
          filtered = filtered.filter(r => (r.takamol_progress || "Pending") === statusFilter);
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

  // 🚀 Auto Calculations for Profit & Cost
  let totalFee = 0;
  let totalCost = 0;
  let totalStaffProfit = 0;
  let totalOfficeProfit = 0;

  filteredRequests.forEach(r => {
      const fee = parseFloat(r.takamol_fee || 0);
      const type = r.takamol_type || "Normal";
      const cost = type === "Contact" ? 23000 : 13000;
      const profit = fee - cost;
      
      totalFee += fee;
      totalCost += cost;
      totalStaffProfit += (profit / 2);
      totalOfficeProfit += (profit / 2);
  });

  const getStatusColor = (status: string) => {
      switch(status) {
          case 'Complete': return 'bg-emerald-100 text-emerald-700 border-emerald-200';
          case 'Processing': return 'bg-blue-100 text-blue-700 border-blue-200';
          default: return 'bg-orange-100 text-orange-700 border-orange-200'; 
      }
  };

  const isAdmin = currentUser?.role === "Admin" || currentUser?.username === "Shahin" || currentUser?.username === "AI_Admin";

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-20 font-sans relative">
      <Toaster position="top-center" />

      <div className="bg-white shadow-sm border-b sticky top-0 z-20 px-4 py-4 mb-6">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
            <div>
                <p className="text-indigo-600 text-[10px] uppercase font-black tracking-widest mb-1 flex items-center gap-1">
                    <FileText size={12}/> Takamol Management
                </p>
                <h1 className="text-2xl font-black text-gray-800 flex items-center gap-2">
                    Takamol Center <span className="text-indigo-600 text-lg">({selectedCountry})</span>
                </h1>
            </div>
            
            <div className="flex flex-col sm:flex-row w-full lg:w-auto gap-3">
                <div className="relative w-full sm:w-56">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                    <input 
                        type="text" placeholder="Search by name, PP..." 
                        value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} 
                        className="w-full pl-9 pr-3 py-2.5 text-sm font-bold border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 bg-gray-50 transition-all" 
                    />
                </div>

                <div className="flex bg-gray-100 p-1.5 rounded-xl w-full sm:w-auto">
                    <button onClick={() => setStatusFilter('All')} className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-bold transition-all ${statusFilter === 'All' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'}`}>All</button>
                    <button onClick={() => setStatusFilter('Pending')} className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-bold transition-all ${statusFilter === 'Pending' ? 'bg-white text-orange-600 shadow-sm' : 'text-gray-500'}`}>Pending</button>
                    <button onClick={() => setStatusFilter('Processing')} className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-bold transition-all ${statusFilter === 'Processing' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500'}`}>Processing</button>
                    <button onClick={() => setStatusFilter('Complete')} className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-bold transition-all ${statusFilter === 'Complete' ? 'bg-white text-emerald-600 shadow-sm' : 'text-gray-500'}`}>Complete</button>
                </div>
            </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto w-full px-4 space-y-6">

        {/* 🕒 Time Filter Tabs (Unpaid / Paid / Total) */}
        <div className="flex bg-gray-200/80 p-1.5 rounded-2xl w-full sm:w-fit border border-gray-200 shadow-inner">
            <button
                onClick={() => setTimeTab("unpaid")}
                className={`flex-1 sm:flex-none px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all duration-200 flex items-center justify-center gap-2 ${
                    timeTab === "unpaid"
                        ? "bg-white text-indigo-600 shadow-sm"
                        : "text-gray-600 hover:text-gray-900"
                }`}
            >
                <Clock size={14} /> Unpaid
            </button>
            <button
                onClick={() => setTimeTab("paid")}
                className={`flex-1 sm:flex-none px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all duration-200 flex items-center justify-center gap-2 ${
                    timeTab === "paid"
                        ? "bg-white text-indigo-600 shadow-sm"
                        : "text-gray-600 hover:text-gray-900"
                }`}
            >
                <CheckCircle2 size={14} /> Paid
            </button>
            <button
                onClick={() => setTimeTab("total")}
                className={`flex-1 sm:flex-none px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all duration-200 flex items-center justify-center gap-2 ${
                    timeTab === "total"
                        ? "bg-white text-indigo-600 shadow-sm"
                        : "text-gray-600 hover:text-gray-900"
                }`}
            >
                <Calendar size={14} /> Total
            </button>
        </div>

        {/* 📊 Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-200 flex items-center justify-between">
                <div>
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Total Requests</p>
                    <h3 className="text-2xl font-black text-gray-800">{filteredRequests.length}</h3>
                </div>
                <div className="w-10 h-10 rounded-full bg-gray-50 flex items-center justify-center text-gray-500"><FileText size={20}/></div>
            </div>
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-indigo-200 flex items-center justify-between">
                <div>
                    <p className="text-[10px] font-bold text-indigo-500 uppercase tracking-widest">Total SVP-Fee</p>
                    <h3 className="text-2xl font-black text-indigo-700">{totalFee.toLocaleString()} ৳</h3>
                </div>
                <div className="w-10 h-10 rounded-full bg-indigo-50 flex items-center justify-center text-indigo-600"><Wallet size={20}/></div>
            </div>
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-emerald-200 flex items-center justify-between">
                <div>
                    <p className="text-[10px] font-bold text-emerald-500 uppercase tracking-widest">Staff Profit (50%)</p>
                    <h3 className="text-2xl font-black text-emerald-700">{totalStaffProfit.toLocaleString()} ৳</h3>
                </div>
                <div className="w-10 h-10 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-600"><User size={20}/></div>
            </div>
            <div className="bg-slate-900 p-5 rounded-2xl shadow-lg border border-slate-800 flex items-center justify-between relative overflow-hidden">
                <div className="absolute right-[-20px] top-[-20px] bg-indigo-500 w-24 h-24 rounded-full blur-3xl opacity-20"></div>
                <div className="relative z-10">
                    <p className="text-[10px] font-bold text-indigo-400 uppercase tracking-widest">Office Profit (50%)</p>
                    <h3 className="text-2xl font-black text-white">{totalOfficeProfit.toLocaleString()} ৳</h3>
                </div>
            </div>
        </div>

        {loading ? (
             <div className="flex flex-col items-center justify-center h-64 text-indigo-600">
               <Loader2 className="animate-spin mb-3" size={32} />
               <span className="text-xs font-bold uppercase tracking-widest">Loading Requests...</span>
             </div>
        ) : groupedRequests.length === 0 ? (
            <div className="text-center py-20 bg-white rounded-[2rem] border border-dashed border-gray-300 text-gray-400 shadow-sm">
                <p className="font-bold uppercase tracking-widest text-sm">No Takamol Requests Found.</p>
            </div>
        ) : (
            <div className="space-y-10">
                {groupedRequests.map((group) => (
                    <div key={group.date}>
                        <div className="flex items-center gap-3 mb-4 pl-1">
                            <span className="bg-indigo-100 text-indigo-700 border border-indigo-200 px-4 py-1.5 rounded-lg text-xs font-black uppercase tracking-widest flex items-center gap-2 shadow-sm">
                                <CalendarDays size={14}/> {group.date === "N/A" ? "No Date Provided" : new Date(group.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                            </span>
                            <span className="text-gray-400 font-bold text-xs uppercase tracking-widest bg-white border border-gray-200 px-2 py-1 rounded-md">{group.items.length} Records</span>
                        </div>

                        {/* 💻 DESKTOP TABLE */}
                        <div className="hidden md:block bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                            <table className="w-full text-left text-sm whitespace-nowrap">
                                <thead className="bg-gray-50 text-gray-500 font-black border-b border-gray-200 uppercase text-[10px] tracking-widest">
                                    <tr>
                                        <th className="px-6 py-4 w-10 text-center">SL</th>
                                        <th className="px-6 py-4">Candidate & Staff</th>
                                        <th className="px-6 py-4">Takamol Details</th>
                                        <th className="px-6 py-4 text-center">Financials (SVP-Fee, Cost, Profit)</th>
                                        <th className="px-6 py-4 text-center">Progress Status</th>
                                        {isAdmin && <th className="px-6 py-4 text-center w-10">Action</th>}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {group.items.map((req, index) => {
                                        const fee = parseFloat(req.takamol_fee || 0);
                                        const type = req.takamol_type || "Normal";
                                        const cost = type === "Contact" ? 23000 : 13000;
                                        const profit = fee - cost;
                                        const staffProfit = profit / 2;
                                        const officeProfit = profit / 2;
                                        const progress = req.takamol_progress || "Pending";
                                        const isLocked = progress === 'Complete';

                                        return (
                                            <tr key={req.id} className="hover:bg-indigo-50/30 transition duration-150">
                                                <td className="px-6 py-4 text-center text-gray-400 font-mono font-bold text-xs">{index + 1}</td>
                                                
                                                <td className="px-6 py-4">
                                                    <p className="font-black text-gray-800 uppercase">{req.name}</p>
                                                    <p className="font-mono text-[10px] font-bold text-indigo-600 mt-0.5">🛂 {req.passport_no}</p>
                                                    <p className="text-[9px] font-bold text-gray-500 uppercase mt-1 flex items-center gap-1"><User size={10}/> {req.staff}</p>
                                                </td>
                                                
                                                <td className="px-6 py-4">
                                                    <p className="font-bold text-gray-700 text-xs uppercase">{req.takamol_ticket_status}</p>
                                                    <span className={`inline-block mt-1.5 px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-widest border ${type === 'Contact' ? 'bg-purple-100 text-purple-700 border-purple-200' : 'bg-gray-100 text-gray-600 border-gray-200'}`}>
                                                        Type: {type}
                                                    </span>
                                                </td>
                                                
                                                <td className="px-6 py-4 text-center">
                                                    <div className="flex flex-col items-center gap-1 text-[10px] font-black uppercase tracking-wide">
                                                        <span className="text-blue-600">SVP-Fee: {fee.toLocaleString()} ৳</span>
                                                        <span className="text-orange-600">SVP-Cost: {cost.toLocaleString()} ৳</span>
                                                        <span className={`border-t border-gray-200 pt-1 mt-0.5 w-full text-center ${staffProfit >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                                                            Staff: {staffProfit.toLocaleString()} ৳ | Office: {officeProfit.toLocaleString()} ৳
                                                        </span>
                                                    </div>
                                                </td>
                                                
                                                <td className="px-6 py-4 text-center">
                                                    <select 
                                                        value={progress}
                                                        disabled={isLocked}
                                                        onChange={(e) => handleStatusChange(req.id, e.target.value)}
                                                        className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest border outline-none shadow-sm transition-colors ${getStatusColor(progress)} ${isLocked ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'}`}
                                                    >
                                                        <option value="Pending">Pending</option>
                                                        <option value="Processing">Processing</option>
                                                        {(isAdmin || progress === 'Complete') && <option value="Complete">Complete</option>}
                                                    </select>
                                                </td>

                                                {isAdmin && (
                                                    <td className="px-6 py-4 text-center">
                                                        <button 
                                                            onClick={() => hideItem(req.id)} 
                                                            className="bg-red-50 hover:bg-red-100 text-red-500 p-2 rounded-lg transition shadow-sm" 
                                                            title="Remove from page"
                                                        >
                                                            <Trash2 size={16} />
                                                        </button>
                                                    </td>
                                                )}
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        {/* 📱 MOBILE VIEW */}
                        <div className="md:hidden flex flex-col gap-4">
                            {group.items.map((req, index) => {
                                const fee = parseFloat(req.takamol_fee || 0);
                                const type = req.takamol_type || "Normal";
                                const cost = type === "Contact" ? 23000 : 13000;
                                const profit = fee - cost;
                                const staffProfit = profit / 2;
                                const officeProfit = profit / 2;
                                const progress = req.takamol_progress || "Pending";
                                const isLocked = progress === 'Complete';

                                return (
                                    <div key={req.id} className="bg-white p-5 rounded-2xl shadow-sm border border-gray-200 relative">
                                        
                                        <div className="flex justify-between items-start mb-3 border-b border-gray-100 pb-3">
                                            <div>
                                                <span className="text-[10px] font-black bg-slate-800 text-white px-2 py-0.5 rounded align-middle mr-2">#{index + 1}</span>
                                                <span className="font-black text-gray-800 uppercase text-sm align-middle">{req.name}</span>
                                                <p className="font-mono text-[10px] font-bold text-indigo-600 mt-1">🛂 {req.passport_no}</p>
                                            </div>
                                            <select 
                                                value={progress}
                                                disabled={isLocked}
                                                onChange={(e) => handleStatusChange(req.id, e.target.value)}
                                                className={`px-2 py-1 rounded text-[9px] font-black uppercase tracking-widest border outline-none ${getStatusColor(progress)} ${isLocked ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'}`}
                                            >
                                                <option value="Pending">PENDING</option>
                                                <option value="Processing">PROCESSING</option>
                                                {(isAdmin || progress === 'Complete') && <option value="Complete">COMPLETE</option>}
                                            </select>
                                        </div>

                                        <div className="mb-4">
                                            <p className="text-[9px] text-gray-400 uppercase font-bold mb-1 flex items-center gap-1"><User size={10}/> Staff: {req.staff}</p>
                                            <p className="text-xs font-bold text-gray-700 bg-gray-50 p-2 rounded-lg border border-gray-200 uppercase leading-snug">
                                                {req.takamol_ticket_status}
                                                <span className={`ml-2 px-1.5 py-0.5 rounded text-[8px] border ${type === 'Contact' ? 'bg-purple-100 text-purple-700 border-purple-200' : 'bg-gray-200 text-gray-600 border-gray-300'}`}>{type}</span>
                                            </p>
                                        </div>

                                        <div className="flex justify-between items-center bg-gray-50 p-3 rounded-xl border border-gray-100 mb-4">
                                            <div className="flex flex-col text-[10px] font-black uppercase">
                                                <span className="text-blue-600">SVP-Fee: {fee.toLocaleString()} ৳</span>
                                                <span className="text-orange-600 mt-0.5">SVP-Cost: {cost.toLocaleString()} ৳</span>
                                            </div>
                                            <div className="text-right">
                                                <p className="text-[9px] text-gray-400 font-bold uppercase mb-0.5">Profit Share</p>
                                                <div className="text-[10px] font-black">
                                                    <span className={staffProfit >= 0 ? 'text-emerald-600' : 'text-red-600'}>Staff: {staffProfit.toLocaleString()} ৳</span>
                                                    <br/>
                                                    <span className={officeProfit >= 0 ? 'text-indigo-600' : 'text-red-600'}>Office: {officeProfit.toLocaleString()} ৳</span>
                                                </div>
                                            </div>
                                        </div>

                                        {isAdmin && (
                                            <div className="border-t border-dashed border-gray-200 pt-4 flex justify-end">
                                                <button onClick={() => hideItem(req.id)} className="bg-red-50 hover:bg-red-100 text-red-500 p-2 rounded-lg transition shadow-sm ml-2">
                                                    <Trash2 size={16}/>
                                                </button>
                                            </div>
                                        )}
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