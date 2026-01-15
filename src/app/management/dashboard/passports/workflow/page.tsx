"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase"; 

// পেজিনেশন কনফিগারেশন: প্রতি পেজে ১০টি করে ডাটা দেখাবে
const ITEMS_PER_PAGE = 10;

export default function PassportWorkflowPage() {
  
  // === স্টেটস ===
  const [passports, setPassports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  
  // পেজিনেশন স্টেট
  const [page, setPage] = useState(0); 
  const [totalCount, setTotalCount] = useState(0);
  
  // এডিট করার জন্য ডাটা
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingField, setEditingField] = useState<string>("");
  const [selectedStatus, setSelectedStatus] = useState("");
  const [currentOptions, setCurrentOptions] = useState<string[]>([]);

  // === ওয়ার্কফ্লো কলাম ===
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

  // === ডাটাবেস থেকে ডাটা আনা (পেজিনেশন সহ) ===
  const fetchWorkflows = async () => {
    setLoading(true);
    const user = JSON.parse(localStorage.getItem("currentUser") || "{}");

    // পেজিনেশন রেঞ্জ
    const from = page * ITEMS_PER_PAGE;
    const to = from + ITEMS_PER_PAGE - 1;

    let query = supabase
        .from('passport_list')
        .select('*', { count: 'exact' }) // মোট সংখ্যাও আনবে
        .order('id', { ascending: false })
        .range(from, to); // ১০টি করে ডাটা লোড হবে
    
    if (user.role !== "Admin" && user.role !== "HR") {
        query = query.eq('staff', user.name);
    }

    const { data, count, error } = await query;

    if (error) {
      console.error("Error fetching workflows:", error.message);
    } else {
      setPassports(data || []);
      setTotalCount(count || 0);
    }
    setLoading(false);
  };

  // পেজ চেঞ্জ হলে ডাটা রিলোড হবে
  useEffect(() => {
    fetchWorkflows();
  }, [page]);

  // === ফিল্টারিং ===
  const filteredPassports = passports.filter(item => 
    item.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    item.passport_no.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // === স্ট্যাটাস কালার ===
  const getStatusColor = (status: string) => {
    if (!status) return "bg-gray-100 text-gray-400 border-gray-200 hover:bg-gray-200";
    const s = status.toUpperCase();
    switch(s) {
        case "FIT": case "DONE": case "YES": case "UPDATED": case "COMPLETE": case "ISSUE":
            return "bg-green-100 text-green-700 border border-green-200 hover:bg-green-200";
        case "UNFIT": case "MISSED": case "NO": case "NOT UPDATE":
            return "bg-red-50 text-red-600 border border-red-200 hover:bg-red-100";
        case "BOOKING": case "PROCESSING":
            return "bg-blue-50 text-blue-600 border border-blue-200 hover:bg-blue-100";
        default: return "bg-gray-100 text-gray-600 border border-gray-200";
    }
  };

  // === মডাল ওপেন ===
  const openStatusModal = (id: number, field: string, currentStatus: string) => {
    setEditingId(id);
    setEditingField(field);
    setSelectedStatus(currentStatus || "");
    const columnData = workflowColumns.find(col => col.key === field);
    setCurrentOptions(columnData ? columnData.options : []);
    setIsModalOpen(true);
  };

  // === ডাটা সেভ ===
  const handleSaveStatus = async () => {
    if (editingId !== null && editingField) {
        const { error } = await supabase
            .from('passport_list')
            .update({ [editingField]: selectedStatus })
            .eq('id', editingId);

        if (error) {
            alert("Update Failed: " + error.message);
        } else {
            setIsModalOpen(false);
            fetchWorkflows();
        }
    }
  };

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-20">
      
      {/* Header Section */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-20 px-4 py-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
            <div className="w-full md:w-auto">
                <p className="text-gray-400 text-[10px] uppercase font-bold tracking-widest mb-1">Passport Management System</p>
                <h1 className="text-xl md:text-2xl font-bold text-gray-800">Workflow Tracker</h1>
            </div>
            
            <div className="flex w-full md:w-auto gap-3">
                <div className="relative w-full md:w-64">
                    <span className="absolute left-3 top-2.5 text-gray-400">🔍</span>
                    <input 
                        type="text" 
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Search Name or Passport..." 
                        className="w-full border bg-gray-50 pl-10 pr-4 py-2 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 transition" 
                    />
                </div>
                <button onClick={fetchWorkflows} className="bg-blue-50 text-blue-600 px-4 py-2 rounded-lg text-sm font-bold hover:bg-blue-100 transition shadow-sm whitespace-nowrap">
                    🔄 Refresh
                </button>
            </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto w-full px-4 mt-6">
        
        {/* Loading State */}
        {loading && <div className="text-center py-20 text-gray-500 animate-pulse">Loading Live Data...</div>}

        {/* === Desktop Table View (Hidden on Mobile) === */}
        {!loading && (
            <div className="hidden md:block bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="overflow-x-auto max-w-full">
                    <table className="w-full text-left text-xs text-gray-600 whitespace-nowrap">
                        <thead className="bg-gray-50 text-gray-800 font-bold border-b uppercase sticky top-0 z-10">
                            <tr>
                                <th className="px-4 py-4 border-r w-12 text-center bg-gray-50">SL</th>
                                <th className="px-4 py-4 border-r min-w-[200px] bg-gray-50 sticky left-0 z-20 shadow-lg">Passport Details</th>
                                {workflowColumns.map((col, index) => (
                                    <th key={index} className="px-4 py-4 border-r text-center min-w-[140px] bg-gray-50">{col.label}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {filteredPassports.map((item, index) => (
                                <tr key={item.id} className="hover:bg-blue-50 transition group">
                                    {/* SL পেজিনেশন অনুযায়ী ঠিক করা হয়েছে */}
                                    <td className="px-4 py-3 border-r text-center font-bold text-gray-400">{(page * ITEMS_PER_PAGE) + index + 1}</td>
                                    
                                    {/* Sticky Name Column */}
                                    <td className="px-4 py-3 border-r bg-white group-hover:bg-blue-50 sticky left-0 z-10 shadow-sm">
                                        <div className="flex flex-col">
                                            <span className="font-bold text-gray-800 uppercase text-sm mb-0.5">{item.name}</span>
                                            <span className="font-mono text-xs text-blue-600 font-bold">{item.passport_no}</span>
                                        </div>
                                    </td>

                                    {/* Workflow Columns */}
                                    {workflowColumns.map((col, i) => (
                                        <td key={i} className="px-2 py-2 border-r text-center">
                                            <button 
                                                onClick={() => openStatusModal(item.id, col.key, item[col.key])}
                                                className={`w-full py-2 rounded-lg text-[10px] font-bold tracking-wide transition transform active:scale-95 shadow-sm ${getStatusColor(item[col.key])}`}
                                            >
                                                {item[col.key] || <span className="text-gray-400 opacity-50">+ ADD</span>}
                                            </button>
                                        </td>
                                    ))}
                                </tr>
                            ))}
                            {filteredPassports.length === 0 && (
                                <tr><td colSpan={10} className="text-center py-10 text-gray-400">No matching records found.</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {/* === Pagination Controls (Desktop) === */}
                <div className="flex justify-between items-center bg-gray-50 p-4 border-t border-gray-200">
                    <span className="text-xs text-gray-500 font-bold">
                    Showing {(page * ITEMS_PER_PAGE) + 1} to {Math.min((page + 1) * ITEMS_PER_PAGE, totalCount)} of {totalCount} entries
                    </span>
                    <div className="flex gap-2">
                    <button
                        disabled={page === 0}
                        onClick={() => setPage(prev => Math.max(0, prev - 1))}
                        className={`px-4 py-2 rounded text-xs font-bold transition ${page === 0 ? "bg-gray-200 text-gray-400 cursor-not-allowed" : "bg-white border border-gray-300 text-gray-700 hover:bg-gray-100 shadow-sm"}`}
                    >
                        ⬅ Previous
                    </button>
                    <button
                        disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount}
                        onClick={() => setPage(prev => prev + 1)}
                        className={`px-4 py-2 rounded text-xs font-bold transition ${ (page + 1) * ITEMS_PER_PAGE >= totalCount ? "bg-gray-200 text-gray-400 cursor-not-allowed" : "bg-blue-600 text-white hover:bg-blue-700 shadow-md"}`}
                    >
                        Next ➡
                    </button>
                    </div>
                </div>
            </div>
        )}

        {/* === Mobile Card View (Visible on Mobile) === */}
        <div className="md:hidden space-y-4">
            {filteredPassports.map((item) => (
                <div key={item.id} className="bg-white rounded-xl p-5 shadow-sm border border-gray-200">
                    <div className="flex justify-between items-start mb-4 border-b pb-3">
                        <div>
                            <h3 className="font-bold text-gray-800 text-lg uppercase leading-tight">{item.name}</h3>
                            <p className="text-blue-600 font-mono font-bold text-xs mt-1">{item.passport_no}</p>
                        </div>
                        <span className="text-[10px] bg-gray-100 px-2 py-1 rounded text-gray-500">ID: {item.id}</span>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-3">
                        {workflowColumns.map((col, i) => (
                            <div key={i} className="flex flex-col">
                                <span className="text-[10px] text-gray-400 uppercase font-bold mb-1">{col.label}</span>
                                <button 
                                    onClick={() => openStatusModal(item.id, col.key, item[col.key])}
                                    className={`py-2 px-3 rounded text-xs font-bold text-center transition ${getStatusColor(item[col.key])}`}
                                >
                                    {item[col.key] || "Pending"}
                                </button>
                            </div>
                        ))}
                    </div>
                </div>
            ))}
             {filteredPassports.length === 0 && !loading && (
                <div className="text-center py-10 text-gray-400">No data found</div>
            )}
            
            {/* === Pagination Controls (Mobile) === */}
            <div className="flex justify-between items-center bg-gray-50 p-4 rounded-xl mt-4">
                <button
                  disabled={page === 0}
                  onClick={() => setPage(prev => Math.max(0, prev - 1))}
                  className={`px-3 py-2 rounded text-xs font-bold ${page === 0 ? "bg-gray-200 text-gray-400" : "bg-white border text-gray-700"}`}
                >
                  ⬅ Prev
                </button>
                <span className="text-xs font-bold text-gray-500">Page {page + 1}</span>
                <button
                  disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount}
                  onClick={() => setPage(prev => prev + 1)}
                  className={`px-3 py-2 rounded text-xs font-bold ${ (page + 1) * ITEMS_PER_PAGE >= totalCount ? "bg-gray-200 text-gray-400" : "bg-blue-600 text-white"}`}
                >
                  Next ➡
                </button>
            </div>
        </div>
      </div>

      {/* === Modern Modal === */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white w-full max-w-sm rounded-2xl shadow-2xl overflow-hidden transform transition-all scale-100">
                <div className="bg-[#0f172a] p-5 text-white flex justify-between items-center">
                    <div>
                        <p className="text-[10px] text-gray-400 uppercase font-bold">Update Status</p>
                        <h3 className="font-bold text-lg">{workflowColumns.find(c => c.key === editingField)?.label}</h3>
                    </div>
                    <button onClick={() => setIsModalOpen(false)} className="bg-white/10 hover:bg-white/20 w-8 h-8 rounded-full flex items-center justify-center transition">✕</button>
                </div>
                
                <div className="p-6 bg-gray-50">
                    <label className="block text-xs font-bold text-gray-500 mb-2 uppercase tracking-wide">Select New Status</label>
                    <div className="grid grid-cols-1 gap-2">
                        <button 
                            onClick={() => setSelectedStatus("")}
                            className={`p-3 rounded-lg text-sm font-bold border transition ${selectedStatus === "" ? 'bg-gray-800 text-white border-gray-800' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-100'}`}
                        >
                            PENDING / CLEAR
                        </button>
                        {currentOptions.map((opt, i) => (
                            <button 
                                key={i} 
                                onClick={() => setSelectedStatus(opt)}
                                className={`p-3 rounded-lg text-sm font-bold border transition ${selectedStatus === opt ? 'bg-blue-600 text-white border-blue-600 shadow-md' : 'bg-white text-gray-600 border-gray-200 hover:bg-blue-50'}`}
                            >
                                {opt}
                            </button>
                        ))}
                    </div>

                    <button 
                        onClick={handleSaveStatus}
                        className="w-full mt-6 bg-green-600 text-white py-3.5 rounded-xl font-bold hover:bg-green-700 transition shadow-lg text-sm uppercase tracking-wider"
                    >
                        Save Changes
                    </button>
                </div>
            </div>
        </div>
      )}

    </div>
  );
}