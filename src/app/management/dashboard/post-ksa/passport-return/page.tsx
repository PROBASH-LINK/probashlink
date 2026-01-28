"use client";

import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase"; 
import { 
  Search, Plus, Save, X, Loader2, 
  CheckCircle, XCircle, User, Wallet, FileText 
} from "lucide-react";

// --- Types Definition ---
interface PassportReturnItem {
  id: number;
  passport_id: number;
  name: string;
  passport_no: string;
  staff_name: string;
  mofa_status: string; // YES / NO
  mofa_fee: string;    // Manual Input
  return_by: string;   // Manual Input
}

const ITEMS_PER_PAGE = 10;

export default function PassportReturnPage() {
  const [dataList, setDataList] = useState<PassportReturnItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [searchTerm, setSearchTerm] = useState("");

  // Modals State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  // Import State
  const [importSearch, setImportSearch] = useState("");
  const [importResult, setImportResult] = useState<any>(null);
  const [importLoading, setImportLoading] = useState(false);

  // Edit State
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingField, setEditingField] = useState<keyof PassportReturnItem | "">("");
  const [editValue, setEditValue] = useState("");
  const [fieldLabel, setFieldLabel] = useState("");
  const [fieldType, setFieldType] = useState<"text" | "select">("text");
  const [fieldOptions, setFieldOptions] = useState<string[]>([]);

  // --- Configuration ---
  const columns = [
    { 
      key: "mofa_status", label: "Mofa Status", type: "select", 
      options: ["YES", "NO"], icon: CheckCircle 
    },
    { 
      key: "mofa_fee", label: "Mofa Fee", type: "text", icon: Wallet 
    },
    { 
      key: "return_by", label: "Return By", type: "text", icon: User 
    },
  ];

  // --- Fetch Data ---
  const fetchData = useCallback(async () => {
    setLoading(true);
    const from = page * ITEMS_PER_PAGE;
    const to = from + ITEMS_PER_PAGE - 1;

    let query = supabase
      .from('passport_return_list') // Ensure this table exists
      .select('*', { count: 'estimated' });

    if (searchTerm) {
      query = query.or(`name.ilike.%${searchTerm}%,passport_no.ilike.%${searchTerm}%`);
    }

    const { data, count, error } = await query
      .order('id', { ascending: false })
      .range(from, to);

    if (!error && data) {
      setDataList(data);
      setTotalCount(count || 0);
    }
    setLoading(false);
  }, [page, searchTerm]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // --- Import Logic ---
  const handleSearchPassport = async () => {
    if (!importSearch) return;
    setImportLoading(true);
    setImportResult(null);

    const { data } = await supabase
      .from('passport_list')
      .select('id, name, passport_no, staff')
      .ilike('passport_no', `%${importSearch}%`)
      .maybeSingle();

    if (data) setImportResult(data);
    else alert("Passport not found!");
    
    setImportLoading(false);
  };

  const handleAddToReturnList = async () => {
    if (!importResult) return;

    // Check Duplicate
    const { data: existing } = await supabase
        .from('passport_return_list')
        .select('id')
        .eq('passport_no', importResult.passport_no)
        .single();

    if (existing) {
        alert("This passport is already in the return list!");
        return;
    }

    const { error } = await supabase.from('passport_return_list').insert({
        passport_id: importResult.id,
        name: importResult.name,
        passport_no: importResult.passport_no,
        staff_name: importResult.staff || 'N/A',
        mofa_status: 'NO', 
        mofa_fee: '0', 
        return_by: ''
    });

    if (!error) {
      setIsAddModalOpen(false);
      setImportResult(null);
      setImportSearch("");
      fetchData();
    } else {
        alert("Error: " + error.message);
    }
  };

  // --- Edit Logic ---
  const openEditModal = (item: PassportReturnItem, col: any) => {
    setEditingId(item.id);
    setEditingField(col.key);
    setFieldLabel(col.label);
    setFieldType(col.type);
    setFieldOptions(col.options || []);
    setEditValue(String(item[col.key as keyof PassportReturnItem] || ""));
    setIsEditModalOpen(true);
  };

  const handleSaveUpdate = async () => {
    if (!editingId || !editingField) return;

    // Optimistic Update
    const updatedList = dataList.map(item => 
      item.id === editingId ? { ...item, [editingField]: editValue } : item
    );
    setDataList(updatedList);
    setIsEditModalOpen(false);

    // DB Update
    await supabase
      .from('passport_return_list')
      .update({ [editingField]: editValue })
      .eq('id', editingId);
  };

  // --- Color Helpers ---
  const getStatusColor = (val: string, key: string) => {
    if (key === 'mofa_status') {
        if (val === 'YES') return "bg-green-100 text-green-700 border-green-200";
        if (val === 'NO') return "bg-red-50 text-red-600 border-red-200";
    }
    // Default style for text inputs (Fee / Return By)
    if (val && val !== '0') return "bg-blue-50 text-blue-700 border-blue-200";
    return "bg-white text-slate-500 border-slate-200 border-dashed";
  };

  return (
    <div className="w-full flex flex-col min-h-screen bg-[#F3F4F6] pb-20 font-sans text-slate-800">
      
      {/* --- Header --- */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-30 px-4 py-4">
        <div className="max-w-[1400px] mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
          <div>
            <h1 className="text-xl md:text-2xl font-bold tracking-tight text-slate-900">PASSPORT RETURN</h1>
            <p className="text-xs text-slate-500 font-medium mt-1">Manage Returns & Mofa Fees</p>
          </div>
          
          <div className="flex w-full md:w-auto gap-3">
            <div className="relative w-full md:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
              <input 
                type="text" 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search..." 
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" 
              />
            </div>
            
            <button 
              onClick={() => setIsAddModalOpen(true)}
              className="flex items-center gap-2 bg-slate-800 hover:bg-slate-900 text-white px-5 py-2.5 rounded-lg text-sm font-semibold shadow-sm transition active:scale-95 whitespace-nowrap"
            >
              <Plus size={18} /> <span className="hidden sm:inline">Add / Import</span>
            </button>
          </div>
        </div>
      </div>

      {/* --- Main Content --- */}
      <div className="max-w-[1400px] mx-auto w-full px-4 mt-6">
        
        {loading ? (
           <div className="flex flex-col items-center justify-center h-64 text-slate-400">
             <Loader2 className="animate-spin mb-2" size={32} />
             <span className="text-sm font-medium">Loading Records...</span>
           </div>
        ) : (
          <>
            {/* --- DESKTOP TABLE --- */}
            <div className="hidden md:block bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200 uppercase text-[11px] tracking-wide">
                    <tr>
                      <th className="px-4 py-4 w-10 text-center">SL</th>
                      <th className="px-4 py-4 min-w-[250px]">Passport Info</th>
                      {columns.map((col) => (
                        <th key={col.key} className="px-4 py-4 text-center">{col.label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dataList.length === 0 ? (
                        <tr><td colSpan={5} className="text-center py-10 text-slate-400">No data found.</td></tr>
                    ) : (
                        dataList.map((item, index) => (
                        <tr key={item.id} className="hover:bg-slate-50 transition duration-150">
                            <td className="px-4 py-3 text-center text-slate-400 font-mono text-xs">{(page * ITEMS_PER_PAGE) + index + 1}</td>
                            <td className="px-4 py-3">
                            <div className="flex flex-col">
                                <span className="font-bold text-slate-800 text-xs uppercase">{item.name}</span>
                                <div className="flex items-center gap-2 mt-1">
                                    <span className="bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold tracking-wider">{item.passport_no}</span>
                                    <span className="text-[10px] text-slate-400">| {item.staff_name}</span>
                                </div>
                            </div>
                            </td>
                            {columns.map((col) => {
                                const val = item[col.key as keyof PassportReturnItem] as string;
                                return (
                                <td key={col.key} className="px-2 py-2 text-center">
                                <button 
                                    onClick={() => openEditModal(item, col)}
                                    className={`w-full py-2 px-3 rounded-lg text-[11px] font-bold tracking-wide transition-all border truncate max-w-[180px] ${getStatusColor(val, col.key)}`}
                                >
                                    {val || "---"}
                                </button>
                                </td>
                                );
                            })}
                        </tr>
                        ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* --- MOBILE CARD VIEW --- */}
            <div className="md:hidden grid grid-cols-1 gap-4">
                {dataList.map((item) => (
                    <div key={item.id} className="bg-white rounded-xl p-5 shadow-sm border border-slate-200 flex flex-col gap-4">
                        <div className="flex justify-between items-start border-b border-slate-100 pb-3">
                            <div>
                                <h3 className="font-bold text-slate-800 text-sm uppercase">{item.name}</h3>
                                <p className="text-slate-500 font-mono text-xs font-bold mt-1 tracking-wide">{item.passport_no}</p>
                            </div>
                            <span className="text-[10px] bg-slate-100 text-slate-500 px-2 py-1 rounded-full font-bold uppercase">{item.staff_name}</span>
                        </div>
                        <div className="grid grid-cols-1 gap-3">
                            {columns.map((col) => {
                                const val = item[col.key as keyof PassportReturnItem] as string;
                                return (
                                <div key={col.key} className="flex items-center justify-between gap-4">
                                    <label className="text-[11px] text-slate-400 uppercase font-bold tracking-wider flex items-center gap-1.5 min-w-[100px]">
                                        {col.key === 'mofa_fee' ? <Wallet size={12}/> : col.key === 'return_by' ? <User size={12}/> : <CheckCircle size={12}/>}
                                        {col.label}
                                    </label>
                                    <button 
                                        onClick={() => openEditModal(item, col)}
                                        className={`flex-1 py-2 px-3 text-right rounded-lg text-xs font-bold truncate transition-colors border
                                            ${getStatusColor(val, col.key)}`}
                                    >
                                        {val || "---"}
                                    </button>
                                </div>
                            )})}
                        </div>
                    </div>
                ))}
            </div>

            {/* --- Pagination --- */}
            <div className="flex justify-between items-center mt-6">
                <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="bg-white border border-slate-300 text-slate-600 px-4 py-2 rounded-lg text-sm font-semibold disabled:opacity-50">Prev</button>
                <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Page {page + 1}</span>
                <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage(p => p + 1)} className="bg-slate-800 border border-slate-800 text-white px-6 py-2 rounded-lg text-sm font-semibold disabled:opacity-50">Next</button>
            </div>
          </>
        )}
      </div>

      {/* --- IMPORT MODAL --- */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl p-6">
             <div className="flex justify-between items-center mb-6">
                <h3 className="font-bold text-lg">Import Passport</h3>
                <button onClick={() => setIsAddModalOpen(false)}><X size={20} className="text-slate-400"/></button>
             </div>
             <div className="relative mb-4">
                <input type="text" placeholder="Passport No..." value={importSearch} onChange={(e) => setImportSearch(e.target.value)} className="w-full border-2 border-slate-200 rounded-xl px-4 py-3 uppercase font-mono"/>
                <button onClick={handleSearchPassport} className="absolute right-2 top-2 bg-blue-100 text-blue-600 p-2 rounded-lg">{importLoading ? <Loader2 className="animate-spin" size={18}/> : <Search size={18}/>}</button>
             </div>
             {importResult && (
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 mb-4 text-center">
                    <h2 className="text-lg font-bold">{importResult.name}</h2>
                    <p className="text-slate-600 font-mono font-bold">{importResult.passport_no}</p>
                </div>
             )}
             <button disabled={!importResult} onClick={handleAddToReturnList} className="w-full bg-slate-800 disabled:bg-slate-300 text-white py-3 rounded-xl font-bold text-sm uppercase">Add to Return List</button>
          </div>
        </div>
      )}

      {/* --- EDIT MODAL --- */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white w-full max-w-sm rounded-[2rem] shadow-2xl overflow-hidden">
            <div className="bg-slate-800 px-6 py-5 text-white flex justify-between items-center">
              <div><p className="text-[10px] opacity-70 uppercase font-bold tracking-widest">Update Data</p><h3 className="font-bold text-lg">{fieldLabel}</h3></div>
              <button onClick={() => setIsEditModalOpen(false)} className="bg-white/20 w-8 h-8 rounded-full flex items-center justify-center">✕</button>
            </div>
            
            <div className="p-6 bg-slate-50">
              {fieldType === 'select' ? (
                <div className="space-y-2">
                    {fieldOptions.map((opt) => (
                        <button 
                            key={opt}
                            onClick={() => setEditValue(opt)}
                            className={`w-full py-3 px-4 rounded-xl text-xs font-bold uppercase border transition-all flex justify-between items-center
                                ${editValue === opt ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400'}
                            `}
                        >
                            {opt}
                            {editValue === opt && <CheckCircle size={16}/>}
                        </button>
                    ))}
                </div>
              ) : (
                <input 
                    type="text" 
                    value={editValue} 
                    onChange={(e) => setEditValue(e.target.value)}
                    className="w-full p-4 text-lg font-bold border border-slate-300 rounded-xl focus:border-slate-800 outline-none text-center bg-white shadow-sm"
                    placeholder={`Enter ${fieldLabel}`}
                    autoFocus
                 />
              )}

              <button onClick={handleSaveUpdate} className="w-full mt-6 bg-green-600 text-white py-3.5 rounded-xl font-bold text-sm uppercase tracking-widest shadow-lg active:scale-95 flex items-center justify-center gap-2">
                <Save size={18} /> Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}