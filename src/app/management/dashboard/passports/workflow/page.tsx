"use client";

import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { Search, Loader2, RefreshCw, X, CheckCircle, Clock, AlertCircle, Save, Globe } from "lucide-react";

const ITEMS_PER_PAGE = 21; 

export default function PassportWorkflowPage() {
  const [passports, setPassports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingField, setEditingField] = useState<string>("");
  const [selectedStatus, setSelectedStatus] = useState("");
  const [currentOptions, setCurrentOptions] = useState<string[]>([]);
  
  // === NEW: Auto Sync State ===
  const[syncingId, setSyncingId] = useState<number | null>(null);

  const workflowColumns =[
    { key: "medical_status", label: "Medical", options:["FIT", "UNFIT", "IN-PROGRESS", "UNDER REVIEW"] }, // Updated options
    { key: "mofa_status", label: "Mofa", options:["DONE"] },
    { key: "tasheer_status", label: "Tasheer", options:["MISSED", "DONE"] },
    { key: "police_status", label: "Police Clear", options:["NO", "YES"] },
    { key: "fit_card_status", label: "Fit Card", options:["NOT UPDATE", "UPDATED"] },
    { key: "visa_status", label: "Visa", options:["DONE"] },
    { key: "bmet_status", label: "BMET", options:["COMPLETE"] },
    { key: "ticket_status", label: "Ticket", options:["BOOKING", "ISSUE"] },
  ];

  const fetchWorkflows = useCallback(async () => {
    setLoading(true);
    const user = JSON.parse(localStorage.getItem("currentUser") || "{}");
    const from = page * ITEMS_PER_PAGE;
    const to = from + ITEMS_PER_PAGE - 1;

    let query = supabase
      .from('passport_list')
      .select('id, name, passport_no, medical_status, police_status, mofa_status, visa_status, bmet_status, ticket_status, tasheer_status, fit_card_status', { count: 'estimated' });

    if (searchTerm) {
      query = query.or(`name.ilike.%${searchTerm}%,passport_no.ilike.%${searchTerm}%`);
    } else {
      const pendingConditions =[
        "medical_status.is.null", "medical_status.neq.FIT",
        "mofa_status.is.null", "mofa_status.neq.DONE",
        "tasheer_status.is.null", "tasheer_status.neq.DONE",
        "police_status.is.null", "police_status.neq.YES",
        "fit_card_status.is.null", "fit_card_status.neq.UPDATED",
        "visa_status.is.null", "visa_status.neq.DONE",
        "bmet_status.is.null", "bmet_status.neq.COMPLETE",
        "ticket_status.is.null", "ticket_status.neq.ISSUE"
      ].join(",");
      query = query.or(pendingConditions);
    }

    if (user.role !== "Admin" && user.role !== "HR") {
      query = query.eq('staff', user.name);
    }

    const { data, count, error } = await query
      .order('id', { ascending: false })
      .range(from, to);

    if (!error) {
      setPassports(data ||[]);
      setTotalCount(count || 0);
    }
    setLoading(false);
  }, [page, searchTerm]);

  useEffect(() => {
    const timer = setTimeout(() => fetchWorkflows(), 400);
    return () => clearTimeout(timer);
  },[page, searchTerm, fetchWorkflows]);

  const getStatusStyles = (status: string) => {
    if (!status) return { bg: "bg-gray-100", border: "border-gray-200 hover:border-black", text: "text-gray-500", icon: <Clock size={14} className="opacity-50" /> };
    const s = status.toUpperCase();
    
    if (["FIT", "DONE", "YES", "UPDATED", "COMPLETE", "ISSUE"].includes(s)) {
        return { bg: "bg-green-100", border: "border-green-300", text: "text-green-800", icon: <CheckCircle size={14} /> };
    }
    if (["UNFIT", "MISSED", "NO", "NOT UPDATE"].includes(s)) {
        return { bg: "bg-red-100", border: "border-red-300", text: "text-red-700", icon: <AlertCircle size={14} /> };
    }
    if (["BOOKING", "PROCESSING", "IN-PROGRESS", "UNDER REVIEW"].includes(s)) {
        return { bg: "bg-yellow-100", border: "border-yellow-300", text: "text-yellow-800", icon: <RefreshCw size={14} className="animate-spin-slow" /> };
    }
    return { bg: "bg-gray-100", border: "border-gray-300", text: "text-black", icon: <span className="text-[10px]">●</span> };
  };

  const openStatusModal = (id: number, field: string, currentStatus: string) => {
    setEditingId(id);
    setEditingField(field);
    setSelectedStatus(currentStatus || "");
    const columnData = workflowColumns.find(col => col.key === field);
    setCurrentOptions(columnData ? columnData.options :[]);
    setIsModalOpen(true);
  };

  const handleSaveStatus = async () => {
    if (editingId !== null && editingField) {
      const updatedPassports = passports.map(p => 
        p.id === editingId ? { ...p, [editingField]: selectedStatus } : p
      );
      setPassports(updatedPassports);
      setIsModalOpen(false);

      const { error } = await supabase
        .from('passport_list')
        .update({ [editingField]: selectedStatus })
        .eq('id', editingId);

      if (error) {
        alert("System Error! Please refresh and try again.");
        fetchWorkflows(); 
      }
    }
  };

  // === NEW: Auto Sync Wafid/GAMCA Medical Function ===
  const handleAutoSyncMedical = async (id: number, passportNo: string) => {
      setSyncingId(id);
      try {
          // কল করছি আমাদের তৈরি করা Backend API তে
          const response = await fetch('/api/check-medical', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ passportNo })
          });

          const data = await response.json();

          if (response.ok && data.status && data.status !== 'NOT FOUND') {
              // ডাটাবেস আপডেট করা
              await supabase.from('passport_list').update({ medical_status: data.status }).eq('id', id);
              alert(`Success! Medical Status is: ${data.status}`);
              fetchWorkflows(); // রিফ্রেশ লিস্ট
          } else {
              alert(data.error || "No result found on Wafid for this passport.");
          }
      } catch (error) {
          alert("Failed to connect to AI Bot Server.");
          console.error(error);
      }
      setSyncingId(null);
  };

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-20 font-sans text-black tracking-wide">
      
      <div className="bg-white shadow-sm border-b sticky top-0 z-30 px-6 py-5">
        <div className="max-w-[1400px] mx-auto flex flex-col md:flex-row justify-between items-center gap-5">
          <div>
            <p className="text-blue-600 text-[10px] uppercase font-black tracking-widest leading-none mb-1.5 flex items-center gap-1">
                <RefreshCw size={12}/> Workflow Tracker
            </p>
            <h1 className="text-2xl md:text-3xl font-black text-black tracking-tight">Passport Processing</h1>
          </div>
          <div className="w-full md:w-auto relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" size={18} />
              <input 
                type="text" 
                value={searchTerm}
                onChange={(e) => {setSearchTerm(e.target.value); setPage(0);}}
                placeholder="Search to find completed passports..." 
                className="w-full md:w-80 border border-gray-300 bg-gray-100 pl-12 pr-4 py-3 rounded-xl text-sm outline-none focus:ring-2 focus:ring-black focus:bg-white transition-all shadow-sm font-bold text-black" 
              />
          </div>
        </div>
      </div>

      <div className="max-w-[1400px] mx-auto w-full px-4 mt-8">
        {loading && passports.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-black">
              <Loader2 className="animate-spin mb-3" size={40} />
              <span className="text-sm font-black uppercase tracking-widest">Loading Workflows...</span>
          </div>
        ) : (
          <>
            {passports.length === 0 ? (
                <div className="text-center py-20 bg-white rounded-3xl border border-gray-200 shadow-sm">
                    <p className="text-black font-black text-lg">No active passports found.</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {passports.map((item, index) => {
                      const completedCount = workflowColumns.filter(c =>["FIT", "DONE", "YES", "UPDATED", "COMPLETE", "ISSUE"].includes(item[c.key]?.toUpperCase())).length;
                      const progressPercentage = (completedCount / workflowColumns.length) * 100;
                      const isFullyCompleted = progressPercentage === 100;

                      return (
                      <div key={item.id} className={`bg-white rounded-2xl shadow-sm border overflow-hidden hover:shadow-lg transition-shadow duration-300 relative ${isFullyCompleted ? 'border-green-400' : 'border-gray-200'}`}>
                        
                        {isFullyCompleted && (
                            <div className="absolute top-3 right-3 bg-green-600 text-white text-[9px] px-2 py-1 rounded-md font-black uppercase shadow-md z-20 flex items-center gap-1">
                                <CheckCircle size={10}/> 100% Done
                            </div>
                        )}

                        <div className="p-5 border-b border-gray-200 flex justify-between items-start bg-gray-50">
                            <div className="pr-16">
                                <h3 className="font-black text-black text-lg uppercase tracking-tight">{item.name}</h3>
                                <p className="text-blue-700 font-mono font-bold text-sm mt-1 tracking-widest">🛂 {item.passport_no}</p>
                            </div>
                        </div>

                        <div className="h-1.5 w-full bg-gray-200">
                            <div className={`h-full transition-all duration-500 ${isFullyCompleted ? 'bg-green-500' : 'bg-blue-500'}`} style={{ width: `${progressPercentage}%` }}></div>
                        </div>

                        <div className="p-5 grid grid-cols-2 gap-3">
                          {workflowColumns.map((col, i) => {
                            const styles = getStatusStyles(item[col.key]);
                            return (
                              <div key={i} className="flex flex-col gap-1.5 relative group">
                                <div className="flex justify-between items-center pr-1">
                                    <span className="text-[10px] text-gray-500 uppercase font-black tracking-wider pl-1">{col.label}</span>
                                    
                                    {/* === NEW: Auto Sync Icon for Medical ONLY === */}
                                    {col.key === 'medical_status' && (
                                        <button 
                                            onClick={() => handleAutoSyncMedical(item.id, item.passport_no)}
                                            disabled={syncingId === item.id}
                                            title="Check online on Wafid"
                                            className="text-blue-500 hover:text-blue-700 transition"
                                        >
                                            {syncingId === item.id ? <Loader2 size={12} className="animate-spin"/> : <Globe size={12}/>}
                                        </button>
                                    )}
                                </div>
                                <button 
                                  onClick={() => openStatusModal(item.id, col.key, item[col.key])}
                                  className={`w-full py-2.5 px-3 rounded-xl text-xs font-black uppercase transition-all border flex items-center justify-between ${styles.bg} ${styles.border} ${styles.text}`}
                                >
                                  <span className="truncate pr-2">{item[col.key] || "PENDING"}</span>
                                  {styles.icon}
                                </button>
                              </div>
                            )
                          })}
                        </div>

                      </div>
                    )})}
                </div>
            )}

            <div className="flex justify-between items-center bg-white p-5 rounded-2xl border border-gray-200 shadow-sm mt-8 mb-10">
                <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="px-6 py-2.5 bg-gray-100 border border-gray-300 rounded-xl text-sm font-black text-black disabled:opacity-40 hover:bg-gray-200 transition shadow-sm">
                    Previous
                </button>
                <div className="text-center">
                    <span className="text-sm font-black text-black block">Page {page + 1}</span>
                    <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Total: {totalCount}</span>
                </div>
                <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage(p => p + 1)} className="px-8 py-2.5 bg-black text-white rounded-xl text-sm font-black disabled:opacity-40 hover:bg-gray-900 transition shadow-md">
                    Next
                </button>
            </div>
          </>
        )}
      </div>

      {/* ===================== STATUS UPDATE MODAL ===================== */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-sm rounded-3xl shadow-2xl overflow-hidden scale-in-95">
            
            <div className="bg-black p-6 text-white flex justify-between items-center">
              <div>
                <p className="text-[9px] text-gray-400 uppercase font-black tracking-widest mb-1">Updating Stage</p>
                <h3 className="font-black text-xl text-white">{workflowColumns.find(c => c.key === editingField)?.label}</h3>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="bg-white/10 hover:bg-white/20 w-10 h-10 rounded-full flex items-center justify-center transition">
                  <X size={18}/>
              </button>
            </div>
            
            <div className="p-6 bg-gray-50 space-y-3">
              
              <button onClick={() => setSelectedStatus("")} className={`w-full p-4 rounded-2xl text-sm font-black uppercase tracking-widest transition-all border-2 ${selectedStatus === "" ? 'bg-gray-300 text-black border-gray-400 shadow-inner' : 'bg-white text-gray-500 border-gray-300 hover:border-black hover:text-black'}`}>
                <div className="flex justify-between items-center">
                    <span>Pending / Clear</span>
                    {selectedStatus === "" && <CheckCircle size={18}/>}
                </div>
              </button>
              
              {currentOptions.map((opt, i) => {
                  const isPositive =["FIT", "DONE", "YES", "UPDATED", "COMPLETE", "ISSUE"].includes(opt);
                  const isWarning = ["IN-PROGRESS", "UNDER REVIEW"].includes(opt);
                  
                  const activeClass = isPositive 
                      ? 'bg-green-600 text-white border-green-700 shadow-md' 
                      : isWarning 
                          ? 'bg-yellow-500 text-white border-yellow-600 shadow-md'
                          : 'bg-red-600 text-white border-red-700 shadow-md';
                          
                  const inactiveClass = 'bg-white text-black border-gray-300 hover:border-black';

                  return (
                    <button key={i} onClick={() => setSelectedStatus(opt)} className={`w-full p-4 rounded-2xl text-sm font-black uppercase tracking-widest transition-all border-2 ${selectedStatus === opt ? activeClass : inactiveClass}`}>
                        <div className="flex justify-between items-center">
                            <span>{opt}</span>
                            {selectedStatus === opt && <CheckCircle size={18}/>}
                        </div>
                    </button>
                  );
              })}
              
              <button onClick={handleSaveStatus} className="w-full mt-8 bg-blue-600 text-white py-4 rounded-2xl font-black hover:bg-blue-700 transition shadow-lg active:scale-95 text-sm uppercase tracking-widest flex items-center justify-center gap-2">
                <Save size={18}/> Save Status
              </button>

            </div>
          </div>
        </div>
      )}
    </div>
  );
}