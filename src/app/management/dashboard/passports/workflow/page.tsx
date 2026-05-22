"use client";

import { useState, useEffect, useCallback } from "react";
import dynamic from "next/dynamic";
import { supabase } from "@/lib/supabase";
import { Search, Loader2, RefreshCw, CheckCircle, Clock, AlertCircle } from "lucide-react";
import toast, { Toaster } from "react-hot-toast";
import { useCountry } from "@/context/CountryContext"; 

const WorkflowModal = dynamic(() => import('./WorkflowModal'), { ssr: false });

const ITEMS_PER_PAGE = 21; 

const workflowColumns = [
  { key: "medical_status", label: "Medical", options: ["FIT", "UNFIT", "IN-PROGRESS", "UNDER REVIEW"] }, 
  { 
    key: "takamol_ticket_status", 
    label: "Takamol Ticket", 
    options: [
      "LOAD-UNLOAD WORKER", 
      "WAREHOUSE WORKER", 
      "TRANSPORT CAR WORKER",
      "PACKAGING WORKER"
    ] 
  },
  { 
    key: "takamol_status", 
    label: "Takamol", 
    options: [
      "LOAD-UNLOAD WORKER", 
      "WAREHOUSE WORKER", 
      "TRANSPORT CAR WORKER",
      "PACKAGING WORKER"
    ] 
  }, 
  { key: "tasheer_status", label: "Tasheer", options: ["MISSED", "DONE"] },
  { key: "police_status", label: "Police Clear", options: ["NO", "YES"] },
  { key: "fit_card_status", label: "Fit Card", options: ["NOT UPDATE", "UPDATED"] },
  { key: "visa_status", label: "Visa", options: ["DONE"] },
  { key: "bmet_training_status", label: "Training & Finger", options: ["DONE"] }, 
  { key: "bmet_status", label: "Manpower", options: ["COMPLETE"] }, 
  { key: "ticket_status", label: "Ticket", options: ["BOOKING", "ISSUE"] },
];

const getStatusStyles = (status: string) => {
  if (!status || status === "Pending") return { bg: "bg-gray-100", border: "border-gray-200", text: "text-gray-500", icon: <Clock size={14} className="opacity-50" /> };
  
  const s = status.toUpperCase();
  
  if (s.startsWith("SCHEDULED|")) {
      return { bg: "bg-blue-100", border: "border-blue-300", text: "text-blue-800", icon: <Clock size={14} className="animate-pulse" /> };
  }
  
  if (s.startsWith("PASSED") || s.startsWith("DONE") || s.startsWith("COMPLETED") || ["FIT", "YES", "UPDATED", "COMPLETE", "ISSUE", "LOAD-UNLOAD WORKER", "WAREHOUSE WORKER", "TRANSPORT CAR WORKER", "PACKAGING WORKER"].includes(s)) {
      return { bg: "bg-green-100", border: "border-green-300", text: "text-green-800", icon: <CheckCircle size={14} /> };
  }
  if (["UNFIT", "FAILED", "MISSED", "NO", "NOT UPDATE"].includes(s)) {
      return { bg: "bg-red-100", border: "border-red-300", text: "text-red-700", icon: <AlertCircle size={14} /> };
  }
  if (["BOOKING", "PROCESSING", "IN-PROGRESS", "UNDER REVIEW"].includes(s)) {
      return { bg: "bg-yellow-100", border: "border-yellow-300", text: "text-yellow-800", icon: <RefreshCw size={14} className="animate-spin-slow" /> };
  }
  return { bg: "bg-gray-100", border: "border-gray-300", text: "text-black", icon: <span className="text-[10px]">●</span> };
};

const formatDisplayStatus = (status: string) => {
    if (status?.startsWith("SCHEDULED|")) return "SCHEDULED";
    if (status?.startsWith("DONE|")) return "DONE"; 
    if (status?.startsWith("COMPLETED|")) return "COMPLETED"; 
    return status || "PENDING";
};

export default function PassportWorkflowPage() {
  const { selectedCountry } = useCountry(); 

  const [currentUser, setCurrentUser] = useState<any>(null); 
  const [passports, setPassports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedStaff, setSelectedStaff] = useState(""); 
  const [staffList, setStaffList] = useState<string[]>([]);
  
  const [page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [canEdit, setCanEdit] = useState(false);

  const [modalConfig, setModalConfig] = useState({
      isOpen: false,
      passport: null as any,
      editingField: "",
      currentStatus: ""
  });

  useEffect(() => {
    const user = JSON.parse(localStorage.getItem("currentUser") || "{}");
    setCurrentUser(user);
    
    if (user.role === "Admin" || user.role === "HR" || user.username === "Mehedi" || user.name === "Mehedi") {
      setCanEdit(true);
    }

    if (user.role === "Admin" || user.role === "HR") {
        supabase.from('staff_list').select('name').then(({data}) => {
            if(data) setStaffList(data.map(s => s.name));
        });
    }
  },[]);

  // =======================================================
  // 🚀 12-Hour Flight Ikama Processing Queue (WhatsApp Auto Message)
  // =======================================================
  useEffect(() => {
      const checkFlightQueue = async () => {
          const queueStr = localStorage.getItem('flight_ikama_queue');
          if (!queueStr) return;

          let queue = JSON.parse(queueStr);
          const now = Date.now();
          let updatedQueue = [...queue];
          let hasChanges = false;

          for (let i = 0; i < queue.length; i++) {
              const item = queue[i];
              // Flight date is YYYY-MM-DD. 12 hours = 43200000 ms
              const flightTime = new Date(item.flight_date).getTime();
              const triggerTime = flightTime + 43200000;

              if (now >= triggerTime) {
                  try {
                      let visaFile = null;
                      let folderPath = '';

                      // Check storage root
                      const { data: rootFiles } = await supabase.storage.from('tickets').list('', { search: item.passport_no });
                      visaFile = rootFiles?.find(f => f.name.toLowerCase().includes('visa') && f.name.includes(item.passport_no));

                      // Check 'passports' folder if not found in root
                      if (!visaFile) {
                          const { data: passFiles } = await supabase.storage.from('tickets').list('passports', { search: item.passport_no });
                          visaFile = passFiles?.find(f => f.name.toLowerCase().includes('visa') && f.name.includes(item.passport_no));
                          if (visaFile) folderPath = 'passports/';
                      }

                      // 🚀 File found, send the WhatsApp message
                      if (visaFile) {
                          const { data: urlData } = supabase.storage.from('tickets').getPublicUrl(folderPath + visaFile.name);
                          const pdfUrl = urlData.publicUrl;

                          const msg = `✈️ *ফ্লাইট সম্পন্ন!*\n\n👤 নাম: ${item.name}\n🛂 পাসপোর্ট নং: ${item.passport_no}\n\n📌 এই পাসপোর্টটির ফ্লাইট সফলভাবে সম্পন্ন হয়েছে। দয়া করে ইকামার জন্য সাবমিট করুন।`;

                          const formData = new URLSearchParams();
                          formData.append('token', 'j4wmrhbthtv5m0w5');
                          formData.append('to', '+8801979492515');
                          formData.append('document', pdfUrl);
                          const safeName = item.name ? item.name.replace(/[^a-zA-Z0-9]/g, '_') : 'Client';
                          formData.append('filename', `${safeName}_Visa.pdf`);
                          formData.append('caption', msg);

                          await fetch('https://api.ultramsg.com/instance165313/messages/document', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                              body: formData
                          });
                      }
                  } catch (err) {
                      console.error("Flight Ikama Auto Msg Error:", err);
                  }

                  // Remove from queue after processing
                  updatedQueue = updatedQueue.filter((q: any) => q.passport_no !== item.passport_no);
                  hasChanges = true;
              }
          }

          if (hasChanges) {
              localStorage.setItem('flight_ikama_queue', JSON.stringify(updatedQueue));
          }
      };

      const intervalId = setInterval(checkFlightQueue, 60000); // Check every 1 minute
      checkFlightQueue();
      return () => clearInterval(intervalId);
  }, []);
  // =======================================================

  const fetchWorkflows = useCallback(async () => {
    setLoading(true);
    const user = JSON.parse(localStorage.getItem("currentUser") || "{}");
    const from = page * ITEMS_PER_PAGE;
    const to = from + ITEMS_PER_PAGE - 1;

    let query = supabase
      .from('passport_list')
      .select('id, name, passport_no, staff, category, medical_status, takamol_ticket_status, takamol_status, police_status, visa_status, bmet_training_status, bmet_status, ticket_status, tasheer_status, fit_card_status', { count: 'estimated' })
      .eq('country', selectedCountry); 

    if (searchTerm) {
      query = query.or(`name.ilike.%${searchTerm}%,passport_no.ilike.%${searchTerm}%`);
    } else {
      const pendingConditions = [
        "medical_status.is.null", "medical_status.neq.FIT",
        "takamol_ticket_status.is.null", "takamol_ticket_status.not.ilike.DONE%",
        "takamol_status.is.null", "takamol_status.not.ilike.%WORKER%", 
        "tasheer_status.is.null", "tasheer_status.not.ilike.DONE%",
        "police_status.is.null", "police_status.neq.YES",
        "fit_card_status.is.null", "fit_card_status.neq.UPDATED",
        "visa_status.is.null", "visa_status.neq.DONE",
        "bmet_training_status.is.null", "bmet_training_status.neq.DONE", 
        "bmet_status.is.null", "bmet_status.neq.COMPLETE",
        "ticket_status.is.null", "ticket_status.neq.ISSUE"
      ].join(",");
      query = query.or(pendingConditions);
    }

    if (user.role !== "Admin" && user.role !== "HR") {
      query = query.eq('staff', user.name);
    } else if (selectedStaff) {
      query = query.eq('staff', selectedStaff);
    }

    const { data, count, error } = await query
      .order('id', { ascending: false })
      .range(from, to);

    if (!error && data) {
      const now = new Date();
      
      const processedData = data.map((item) => {
          let updatedItem = { ...item };
          let dbUpdates: any = {};

          ['tasheer_status', 'takamol_ticket_status'].forEach(key => { 
              if (item[key] && item[key].startsWith("SCHEDULED|")) {
                  const scheduledTime = new Date(item[key].split("|")[1]);
                  if (now >= scheduledTime) {
                      const finalStat = key === 'takamol_ticket_status' ? "COMPLETED" : "DONE";
                      updatedItem[key] = finalStat;
                      dbUpdates[key] = finalStat;
                  }
              }
          });

          if (Object.keys(dbUpdates).length > 0) {
              supabase.from('passport_list').update(dbUpdates).eq('id', item.id).then();
          }

          return updatedItem;
      });

      setPassports(processedData);
      setTotalCount(count || 0);
    }
    setLoading(false);
  }, [page, searchTerm, selectedCountry, selectedStaff]); 

  useEffect(() => {
    const timer = setTimeout(() => fetchWorkflows(), 400);
    return () => clearTimeout(timer);
  }, [page, searchTerm, fetchWorkflows, selectedCountry, selectedStaff]); 

  const handleUpdateOptimistic = (id: number, field: string, value: string) => {
      setPassports(prev => prev.map(p => {
          if (p.id === id) {
              if(field === 'tasheer_status' && (value.startsWith('SCHEDULED|') || value.startsWith('DONE|'))) {
                  return { ...p, tasheer_status: value };
              }
              if(field === 'takamol_ticket_status' && (value.startsWith('SCHEDULED|') || value.startsWith('DONE|') || value.startsWith('COMPLETED|') || value === 'COMPLETED')) {
                  return { ...p, takamol_ticket_status: value };
              }
              return { ...p, [field]: value };
          }
          return p;
      }));
  };

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-20 font-sans text-black tracking-wide">
      <Toaster position="top-center" />
      
      {/* === HEADER === */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-30 px-6 py-5">
        <div className="max-w-[1400px] mx-auto flex flex-col lg:flex-row justify-between items-start lg:items-center gap-5">
          <div>
            <p className="text-blue-600 text-[10px] uppercase font-black tracking-widest leading-none mb-1.5 flex items-center gap-1">
                <RefreshCw size={12}/> Workflow Tracker
            </p>
            <h1 className="text-2xl md:text-3xl font-black text-black tracking-tight">Passport Processing <span className="text-blue-600 text-xl">({selectedCountry})</span></h1>
          </div>
          
          <div className="w-full lg:w-auto flex flex-col sm:flex-row gap-3">
              {(currentUser?.role === "Admin" || currentUser?.role === "HR") && (
                  <select 
                      value={selectedStaff}
                      onChange={(e) => { setSelectedStaff(e.target.value); setPage(0); }}
                      className="w-full sm:w-48 px-4 py-3 bg-white border border-gray-300 rounded-xl text-sm outline-none focus:ring-2 focus:ring-black transition-all shadow-sm font-bold text-gray-700 cursor-pointer"
                  >
                      <option value="">All Staffs</option>
                      {staffList.map((s, i) => <option key={i} value={s}>{s}</option>)}
                  </select>
              )}

              <div className="relative w-full sm:w-80">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" size={18} />
                  <input 
                    type="text" 
                    value={searchTerm}
                    onChange={(e) => {setSearchTerm(e.target.value); setPage(0);}}
                    placeholder="Search to find passports..." 
                    className="w-full border border-gray-300 bg-gray-100 pl-12 pr-4 py-3 rounded-xl text-sm outline-none focus:ring-2 focus:ring-black focus:bg-white transition-all shadow-sm font-bold text-black" 
                  />
              </div>
          </div>
        </div>
      </div>

      {/* === MAIN CONTENT === */}
      <div className="max-w-[1400px] mx-auto w-full px-4 mt-8">
        {loading && passports.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-black">
              <Loader2 className="animate-spin mb-3 text-blue-600" size={40} />
              <span className="text-sm font-black uppercase tracking-widest text-gray-500">Loading Workflows...</span>
          </div>
        ) : (
          <>
            {passports.length === 0 ? (
                <div className="text-center py-20 bg-white rounded-3xl border border-gray-200 shadow-sm">
                    <p className="text-gray-400 font-black tracking-widest uppercase">No active passports found for {selectedCountry}.</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {passports.map((item) => {
                      const completedCount = workflowColumns.filter(c => {
                          const val = item[c.key]?.toUpperCase() || "";
                          return val.startsWith("PASSED") || val.startsWith("DONE") || val.startsWith("COMPLETED") || ["FIT", "YES", "UPDATED", "COMPLETE", "ISSUE", "LOAD-UNLOAD WORKER", "WAREHOUSE WORKER", "TRANSPORT CAR WORKER", "PACKAGING WORKER"].includes(val);
                      }).length;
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
                            <div className="pr-16 w-full">
                                <h3 className="font-black text-black text-lg uppercase tracking-tight">{item.name}</h3>
                                <div className="flex flex-col mt-1 bg-white border border-gray-200 rounded-lg p-2 w-fit">
                                    <p className="text-blue-700 font-mono font-bold text-sm tracking-widest">🛂 {item.passport_no}</p>
                                    <p className="text-[10px] font-bold text-gray-500 uppercase mt-1 border-t border-gray-100 pt-1">
                                        Staff: <span className="text-gray-700">{item.staff}</span>
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="h-1.5 w-full bg-gray-200">
                            <div className={`h-full transition-all duration-500 ${isFullyCompleted ? 'bg-green-500' : 'bg-blue-500'}`} style={{ width: `${progressPercentage}%` }}></div>
                        </div>

                        {/* 🚀 Update: col-span-2 removed. Now Medical and Takamol Ticket sit side-by-side in grid-cols-2 */}
                        <div className="p-5 grid grid-cols-2 gap-3">
                          {workflowColumns.map((col, i) => {
                            const styles = getStatusStyles(item[col.key]);
                            const hasPermission = canEdit || col.key === 'bmet_training_status';

                            return (
                              <div key={i} className="flex flex-col gap-1.5 relative group">
                                <div className="flex justify-between items-center pr-1">
                                    <span className={`text-[10px] uppercase font-black tracking-wider pl-1 ${col.key === 'bmet_training_status' ? 'text-purple-600' : 'text-gray-500'}`}>{col.label}</span>
                                </div>
                                
                                <button 
                                  onClick={() => hasPermission && setModalConfig({ isOpen: true, passport: item, editingField: col.key, currentStatus: item[col.key] })}
                                  disabled={!hasPermission}
                                  className={`w-full py-2.5 px-2 rounded-xl text-[10px] font-black uppercase transition-all border flex items-center justify-between ${styles.bg} ${styles.border} ${styles.text} ${hasPermission ? 'hover:brightness-95 active:scale-95 cursor-pointer hover:border-black' : 'cursor-not-allowed opacity-70 grayscale-[30%]'}`}
                                >
                                  <span className="truncate pr-1">{formatDisplayStatus(item[col.key])}</span>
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

      {modalConfig.isOpen && (
          <WorkflowModal 
              isOpen={modalConfig.isOpen}
              onClose={() => setModalConfig({...modalConfig, isOpen: false})}
              onSuccess={handleUpdateOptimistic}
              passport={modalConfig.passport}
              editingField={modalConfig.editingField}
              currentStatus={modalConfig.currentStatus}
              selectedCountry={selectedCountry}
              workflowColumns={workflowColumns}
          />
      )}
    </div>
  );
}