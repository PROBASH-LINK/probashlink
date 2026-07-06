"use client";

import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/lib/supabase";
import { Loader2, Activity, User, ShieldAlert, UserCheck, Search, ChevronLeft, ChevronRight, Filter, Clock, RefreshCw } from "lucide-react";

const ITEMS_PER_PAGE = 50;

export default function ActivityReportsPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("Staff"); // ডিফল্ট ট্যাব Staff
  const [currentUser, setCurrentUser] = useState<any>(null);
  
  // 🚀 Advanced Features States
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(0);

  // ডাটা লোড করা
  const fetchLogs = async () => {
    setLoading(true);
    const user = JSON.parse(localStorage.getItem("currentUser") || "{}");
    setCurrentUser(user);

    const { data, error } = await supabase
      .from('activity_logs')
      .select('*')
      .order('created_at', { ascending: false });

    if (!error && data) {
      setLogs(data);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchLogs();
  },[]);

  // 🚀 Advanced Filtering & Search Logic
  const filteredLogs = useMemo(() => {
    let filtered = activeTab === "ALL" ? logs : logs.filter(log => log.role === activeTab);

    if (searchTerm.trim() !== "") {
        const lowerTerm = searchTerm.toLowerCase();
        filtered = filtered.filter(log => 
            (log.username && log.username.toLowerCase().includes(lowerTerm)) ||
            (log.module && log.module.toLowerCase().includes(lowerTerm)) ||
            (log.details && log.details.toLowerCase().includes(lowerTerm)) ||
            (log.action_type && log.action_type.toLowerCase().includes(lowerTerm))
        );
    }
    return filtered;
  }, [logs, activeTab, searchTerm]);

  // 🚀 Pagination Logic
  const totalPages = Math.ceil(filteredLogs.length / ITEMS_PER_PAGE);
  const paginatedLogs = filteredLogs.slice(currentPage * ITEMS_PER_PAGE, (currentPage + 1) * ITEMS_PER_PAGE);

  useEffect(() => {
      setCurrentPage(0); // Reset page on tab or search change
  }, [activeTab, searchTerm]);

  // অ্যাকশন অনুযায়ী কালার ব্যাজ
  const getActionColor = (action: string) => {
    switch (action) {
      case "ADD": return "bg-emerald-100 text-emerald-700 border-emerald-200";
      case "UPDATE": return "bg-blue-100 text-blue-700 border-blue-200";
      case "DELETE": return "bg-red-100 text-red-700 border-red-200 animate-pulse";
      case "LOGIN": return "bg-purple-100 text-purple-700 border-purple-200";
      case "FINANCE": return "bg-orange-100 text-orange-700 border-orange-200";
      default: return "bg-gray-100 text-gray-700 border-gray-200";
    }
  };

  if (currentUser?.role !== "Admin") {
    return <div className="p-10 text-center text-red-500 font-bold h-screen flex items-center justify-center bg-gray-50">⛔ Access Denied! Only Admin can view this page.</div>;
  }

  return (
    <div className="w-full flex flex-col min-h-screen bg-[#F8FAFC] pb-20 font-sans text-slate-800">
      
      {/* 🚀 Header */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-30 px-4 md:px-6 py-4 md:py-5">
        <div className="max-w-[1400px] mx-auto flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-xl md:text-2xl font-black tracking-tight text-slate-900 flex items-center gap-2">
              <Activity className="text-blue-600" /> System Audit & Activity Logs
            </h1>
            <p className="text-[11px] md:text-xs text-slate-500 font-bold uppercase tracking-widest mt-1">A-Z Tracking of all user actions in the system</p>
          </div>
          <button onClick={fetchLogs} disabled={loading} className="w-full md:w-auto bg-slate-900 hover:bg-black text-white px-5 py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 shadow-md active:scale-95 disabled:opacity-50">
            {loading ? <Loader2 className="animate-spin" size={16}/> : <RefreshCw size={16}/>} Refresh Server Logs
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-[1400px] mx-auto w-full px-4 mt-6 space-y-6">
        
        {/* 🚀 Controls Area: Tabs & Search */}
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-4 rounded-2xl shadow-sm border border-slate-200">
            
            {/* Tabs */}
            <div className="flex bg-slate-100 rounded-xl overflow-x-auto w-full lg:w-auto p-1.5 hide-scrollbar">
                <button onClick={() => setActiveTab("ALL")} className={`flex-1 md:flex-none flex justify-center items-center gap-1.5 px-6 py-2.5 text-xs font-black uppercase tracking-wider rounded-lg transition-all ${activeTab === "ALL" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>
                    <Filter size={14}/> All
                </button>
                <button onClick={() => setActiveTab("Staff")} className={`flex-1 md:flex-none flex justify-center items-center gap-1.5 px-6 py-2.5 text-xs font-black uppercase tracking-wider rounded-lg transition-all ${activeTab === "Staff" ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-blue-600"}`}>
                    <User size={14}/> Staff
                </button>
                <button onClick={() => setActiveTab("HR")} className={`flex-1 md:flex-none flex justify-center items-center gap-1.5 px-6 py-2.5 text-xs font-black uppercase tracking-wider rounded-lg transition-all ${activeTab === "HR" ? "bg-white text-orange-600 shadow-sm" : "text-slate-500 hover:text-orange-600"}`}>
                    <UserCheck size={14}/> HR
                </button>
                <button onClick={() => setActiveTab("Admin")} className={`flex-1 md:flex-none flex justify-center items-center gap-1.5 px-6 py-2.5 text-xs font-black uppercase tracking-wider rounded-lg transition-all ${activeTab === "Admin" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-900"}`}>
                    <ShieldAlert size={14}/> Admin
                </button>
            </div>

            {/* Live Search */}
            <div className="relative w-full lg:w-80 shrink-0">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                <input 
                    type="text" 
                    placeholder="Search username, action, details..." 
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full pl-9 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all font-semibold placeholder:font-medium" 
                />
            </div>
        </div>

        {/* 🚀 Data View Area */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          {loading ? (
             <div className="flex flex-col items-center justify-center h-64 text-slate-400">
               <Loader2 className="animate-spin mb-3 text-blue-600" size={32} />
               <span className="text-xs font-bold uppercase tracking-widest">Syncing with database...</span>
             </div>
          ) : (
            <>
              {/* 💻 DESKTOP TABLE VIEW */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead className="bg-slate-50 text-slate-500 font-black border-b border-slate-200 uppercase text-[10px] tracking-widest">
                    <tr>
                      <th className="px-6 py-4 w-10 text-center">SL</th>
                      <th className="px-6 py-4">Date & Time</th>
                      <th className="px-6 py-4">User</th>
                      <th className="px-6 py-4">Module</th>
                      <th className="px-6 py-4 text-center">Action</th>
                      <th className="px-6 py-4">Log Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedLogs.length > 0 ? (
                      paginatedLogs.map((log, index) => (
                        <tr key={log.id} className="hover:bg-slate-50/50 transition duration-150">
                          <td className="px-6 py-4 text-center text-slate-400 font-mono font-bold text-xs">{(currentPage * ITEMS_PER_PAGE) + index + 1}</td>
                          <td className="px-6 py-4 text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
                              <Clock size={12}/> {new Date(log.created_at).toLocaleString('en-GB')}
                          </td>
                          <td className="px-6 py-4 font-black text-slate-800 uppercase">
                              {log.username}
                              <span className="ml-2 text-[8px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded uppercase">{log.role}</span>
                          </td>
                          <td className="px-6 py-4 font-bold text-indigo-600">{log.module}</td>
                          <td className="px-6 py-4 text-center">
                              <span className={`px-2.5 py-1 rounded text-[9px] font-black uppercase tracking-widest border ${getActionColor(log.action_type)}`}>
                                  {log.action_type}
                              </span>
                          </td>
                          <td className="px-6 py-4 text-slate-700 font-medium whitespace-normal min-w-[350px] leading-relaxed text-xs">
                              {log.details}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={6} className="text-center py-20 text-slate-400 font-bold uppercase tracking-widest text-xs">
                          No activity found matching your criteria.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* 📱 MOBILE CARD VIEW */}
              <div className="md:hidden flex flex-col p-2 gap-3 bg-slate-50">
                  {paginatedLogs.length > 0 ? (
                      paginatedLogs.map((log, index) => (
                          <div key={log.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm relative">
                              <div className="flex justify-between items-start mb-3 border-b border-slate-100 pb-3">
                                  <div>
                                      <p className="font-black text-slate-800 uppercase text-sm">{log.username}</p>
                                      <p className="text-[9px] font-bold text-slate-400 mt-0.5">{log.role}</p>
                                  </div>
                                  <span className={`px-2 py-0.5 rounded text-[8px] font-black uppercase tracking-widest border ${getActionColor(log.action_type)}`}>
                                      {log.action_type}
                                  </span>
                              </div>
                              <div className="space-y-2 mb-3">
                                  <p className="text-[10px] font-bold text-indigo-600 bg-indigo-50 inline-block px-2 py-0.5 rounded">Module: {log.module}</p>
                                  <p className="text-xs font-semibold text-slate-700 leading-snug">{log.details}</p>
                              </div>
                              <p className="text-[9px] font-bold text-slate-400 flex items-center gap-1 border-t border-slate-50 pt-2 mt-2">
                                  <Clock size={10}/> {new Date(log.created_at).toLocaleString('en-GB')}
                              </p>
                          </div>
                      ))
                  ) : (
                      <div className="text-center py-20 text-slate-400 font-bold uppercase tracking-widest text-xs bg-white rounded-xl border border-slate-200">
                          No activity found.
                      </div>
                  )}
              </div>

              {/* 🚀 Pagination Controls */}
              {filteredLogs.length > 0 && (
                  <div className="flex justify-between items-center bg-white p-4 md:p-5 border-t border-slate-200">
                      <button 
                          onClick={() => setCurrentPage(p => Math.max(0, p - 1))} 
                          disabled={currentPage === 0}
                          className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition disabled:opacity-40 flex items-center gap-1"
                      >
                          <ChevronLeft size={14}/> Prev
                      </button>
                      
                      <span className="text-[10px] md:text-xs font-bold text-slate-500 uppercase tracking-widest">
                          Page {currentPage + 1} of {totalPages} <span className="hidden sm:inline">({filteredLogs.length} Records)</span>
                      </span>
                      
                      <button 
                          onClick={() => setCurrentPage(p => Math.min(totalPages - 1, p + 1))} 
                          disabled={currentPage === totalPages - 1}
                          className="px-4 py-2 bg-slate-900 hover:bg-black text-white rounded-lg text-xs font-bold transition disabled:opacity-40 flex items-center gap-1 shadow-sm"
                      >
                          Next <ChevronRight size={14}/>
                      </button>
                  </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}