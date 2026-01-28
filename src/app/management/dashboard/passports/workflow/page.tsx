"use client";

import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";

const ITEMS_PER_PAGE = 20;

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

  const workflowColumns = [
    { key: "medical_status", label: "Medical", options: ["FIT", "UNFIT"] },
    { key: "mofa_status", label: "Mofa", options: ["DONE"] },
    { key: "tasheer_status", label: "Tasheer Finger", options: ["MISSED", "DONE"] },
    { key: "police_status", label: "Police-Clearance", options: ["NO", "YES"] },
    { key: "fit_card_status", label: "Fit Card", options: ["NOT UPDATE", "UPDATED"] },
    { key: "visa_status", label: "Visa", options: ["DONE"] },
    { key: "bmet_status", label: "BMET", options: ["COMPLETE"] },
    { key: "ticket_status", label: "Airticket", options: ["BOOKING", "ISSUE"] },
  ];

  const fetchWorkflows = useCallback(async () => {
    setLoading(true);
    const user = JSON.parse(localStorage.getItem("currentUser") || "{}");
    const from = page * ITEMS_PER_PAGE;
    const to = from + ITEMS_PER_PAGE - 1;

    let query = supabase
      .from('passport_list')
      .select('id, name, passport_no, medical_status, mofa_status, tasheer_status, police_status, fit_card_status, visa_status, bmet_status, ticket_status', { count: 'estimated' });

    if (searchTerm) {
      query = query.or(`name.ilike.%${searchTerm}%,passport_no.ilike.%${searchTerm}%`);
    }

    if (user.role !== "Admin" && user.role !== "HR") {
      query = query.eq('staff', user.name);
    }

    const { data, count, error } = await query
      .order('id', { ascending: false })
      .range(from, to);

    if (!error) {
      setPassports(data || []);
      setTotalCount(count || 0);
    }
    setLoading(false);
  }, [page, searchTerm]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchWorkflows();
    }, 400);
    return () => clearTimeout(timer);
  }, [page, searchTerm, fetchWorkflows]);

  const getStatusColor = (status: string) => {
    if (!status) return "bg-gray-50 text-gray-400 border-gray-100 hover:bg-gray-100";
    const s = status.toUpperCase();
    switch (s) {
      case "FIT": case "DONE": case "YES": case "UPDATED": case "COMPLETE": case "ISSUE":
        return "bg-green-100 text-green-700 border border-green-200 hover:bg-green-200";
      case "UNFIT": case "MISSED": case "NO": case "NOT UPDATE":
        return "bg-red-50 text-red-600 border border-red-200 hover:bg-red-100";
      case "BOOKING": case "PROCESSING":
        return "bg-blue-50 text-blue-600 border border-blue-200 hover:bg-blue-100";
      default: return "bg-gray-50 text-gray-600 border border-gray-200";
    }
  };

  const openStatusModal = (id: number, field: string, currentStatus: string) => {
    setEditingId(id);
    setEditingField(field);
    setSelectedStatus(currentStatus || "");
    const columnData = workflowColumns.find(col => col.key === field);
    setCurrentOptions(columnData ? columnData.options : []);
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
        alert("Update Failed: " + error.message);
        fetchWorkflows(); 
      }
    }
  };

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-20">
      <div className="bg-white shadow-sm border-b sticky top-0 z-20 px-4 py-3">
        <div className="max-w-[1400px] mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
          <div>
            <p className="text-gray-400 text-[10px] uppercase font-bold tracking-widest leading-none mb-1">Workflow Tracker</p>
            <h1 className="text-lg font-extrabold text-gray-800 tracking-tight">Passport Processing</h1>
          </div>
          <div className="flex w-full md:w-auto gap-3">
            <input 
              type="text" 
              value={searchTerm}
              onChange={(e) => {setSearchTerm(e.target.value); setPage(0);}}
              placeholder="Quick Search..." 
              className="w-full md:w-64 border bg-gray-50 px-4 py-1.5 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 transition shadow-sm" 
            />
          </div>
        </div>
      </div>

      <div className="max-w-[1400px] mx-auto w-full px-2 mt-4">
        {loading && passports.length === 0 ? (
          <div className="text-center py-20 text-gray-400 font-bold animate-pulse">OPTIMIZING WORKFLOW...</div>
        ) : (
          <>
            <div className="hidden md:block bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[11px] text-gray-600 whitespace-nowrap">
                  <thead className="bg-gray-50 text-gray-800 font-bold border-b uppercase">
                    <tr>
                      <th className="px-2 py-2 border-r w-8 text-center">SL</th>
                      {/* পরিবর্তন: Name আলাদা কলাম এবং Sticky */}
                      <th className="px-3 py-2 border-r min-w-[140px] sticky left-0 bg-gray-50 z-10 shadow-sm">Name</th>
                      {/* পরিবর্তন: Passport আলাদা কলাম */}
                      <th className="px-3 py-2 border-r min-w-[100px]">Passport</th>
                      {workflowColumns.map((col, index) => (
                        <th key={index} className="px-2 py-2 border-r text-center">{col.label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {passports.map((item, index) => (
                      <tr key={item.id} className="hover:bg-blue-50/50 transition group">
                        <td className="px-2 py-1 border-r text-center text-gray-400 font-mono text-[10px]">{(page * ITEMS_PER_PAGE) + index + 1}</td>
                        
                        {/* পরিবর্তন: Name কলাম (Sticky) */}
                        <td className="px-3 py-1 border-r bg-white group-hover:bg-blue-50/50 sticky left-0 z-10 shadow-sm">
                            <span className="font-bold text-gray-800 uppercase text-[10px] truncate block max-w-[140px]" title={item.name}>
                                {item.name}
                            </span>
                        </td>

                        {/* পরিবর্তন: Passport কলাম */}
                        <td className="px-3 py-1 border-r">
                            <span className="font-mono text-[10px] text-blue-600 font-bold">
                                {item.passport_no}
                            </span>
                        </td>

                        {workflowColumns.map((col, i) => (
                          <td key={i} className="px-1 py-1 border-r text-center">
                            <button 
                              onClick={() => openStatusModal(item.id, col.key, item[col.key])}
                              className={`w-full py-0.5 rounded text-[9px] font-bold uppercase transition-all active:scale-95 border ${getStatusColor(item[col.key])}`}
                            >
                              {item[col.key] || "+"}
                            </button>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex justify-between items-center bg-gray-50 px-4 py-2 border-t">
                <span className="text-[10px] font-bold text-gray-400">Total Records: {totalCount}</span>
                <div className="flex gap-2">
                  <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="px-3 py-1 bg-white border rounded text-[10px] font-bold disabled:opacity-30 hover:bg-gray-50">Prev</button>
                  <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage(p => p + 1)} className="px-3 py-1 bg-blue-600 text-white rounded text-[10px] font-bold disabled:opacity-30 hover:bg-blue-700">Next</button>
                </div>
              </div>
            </div>

            {/* Mobile View */}
            <div className="md:hidden space-y-3">
              {passports.map((item) => (
                <div key={item.id} className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
                  <div className="flex justify-between items-center mb-3 border-b border-dashed pb-2">
                    <h3 className="font-bold text-gray-800 uppercase text-xs truncate w-2/3">{item.name}</h3>
                    <p className="text-blue-600 font-mono font-bold text-[10px]">{item.passport_no}</p>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {workflowColumns.map((col, i) => (
                      <div key={i} className="flex flex-col">
                        <span className="text-[8px] text-gray-400 uppercase font-bold mb-0.5 truncate text-center">{col.label.split(' ')[0]}</span>
                        <button 
                          onClick={() => openStatusModal(item.id, col.key, item[col.key])}
                          className={`h-6 w-full rounded text-[8px] font-black uppercase transition-all border flex items-center justify-center ${getStatusColor(item[col.key])}`}
                        >
                          {item[col.key] ? (item[col.key] === "COMPLETE" ? "OK" : item[col.key].substring(0,4)) : "-"}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              <div className="flex justify-between gap-3 py-2">
                  <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="flex-1 py-2 bg-white border rounded-xl text-xs font-bold shadow-sm">Prev</button>
                  <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage(p => p + 1)} className="flex-1 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold shadow-sm">Next</button>
              </div>
            </div>
          </>
        )}
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-sm rounded-[2rem] shadow-2xl overflow-hidden">
            <div className="bg-blue-600 p-6 text-white flex justify-between items-center">
              <div>
                <p className="text-[10px] opacity-70 uppercase font-black tracking-widest mb-1">Update Workflow</p>
                <h3 className="font-black text-lg">{workflowColumns.find(c => c.key === editingField)?.label}</h3>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="bg-white/10 w-10 h-10 rounded-full flex items-center justify-center transition">✕</button>
            </div>
            <div className="p-8 bg-gray-50 space-y-2">
              <button onClick={() => setSelectedStatus("")} className={`w-full p-4 rounded-2xl text-xs font-black transition border-2 ${selectedStatus === "" ? 'bg-gray-800 text-white border-gray-800 shadow-lg' : 'bg-white text-gray-400 border-gray-100 hover:bg-gray-100'}`}>
                PENDING / CLEAR
              </button>
              {currentOptions.map((opt, i) => (
                <button key={i} onClick={() => setSelectedStatus(opt)} className={`w-full p-4 rounded-2xl text-xs font-black transition border-2 ${selectedStatus === opt ? 'bg-blue-600 text-white border-blue-600 shadow-lg' : 'bg-white text-gray-500 border-gray-100 hover:bg-blue-50'}`}>
                  {opt}
                </button>
              ))}
              <button onClick={handleSaveStatus} className="w-full mt-6 bg-green-600 text-white py-5 rounded-[2rem] font-black hover:bg-green-700 transition shadow-xl active:scale-95 text-xs uppercase tracking-widest">
                Save Status
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}