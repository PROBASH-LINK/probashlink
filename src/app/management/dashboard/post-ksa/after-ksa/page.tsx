"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "@/lib/supabase"; 
import { Search, Plus, Save, X, Loader2, FileText, UploadCloud, Eye, CheckCircle, Paperclip, FileType } from "lucide-react";

// --- Types Definition ---
interface AfterKSAItem {
  id: number;
  passport_id: number;
  name: string;
  passport_no: string;
  staff_name: string;
  issue_by: string;     
  iqama_no: string;
  work_update: string;
  work_by: string;      
  money_back: string;
  doc_url: string;      
}

const ITEMS_PER_PAGE = 10;

export default function AfterKSAPage() {
  const [dataList, setDataList] = useState<AfterKSAItem[]>([]);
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
  const [editingField, setEditingField] = useState<keyof AfterKSAItem | "">("");
  const [editValue, setEditValue] = useState(""); 
  const [fieldLabel, setFieldLabel] = useState("");
  const [fieldType, setFieldType] = useState<"text" | "select" | "select_manual" | "file">("text");
  const [fieldOptions, setFieldOptions] = useState<string[]>([]);
  
  // File Upload State
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // --- Configuration ---
  const columns = [
    { 
      key: "issue_by", label: "Issue By", type: "select_manual", 
      options: ["REZA", "SANAULLAH"] 
    },
    { key: "iqama_no", label: "Iqama No", type: "text", icon: FileText },
    { 
      key: "work_update", label: "Work Update", type: "select", 
      options: ["STAY ROOM", "WORKING", "KAFELA DONE"] 
    },
    { 
      key: "work_by", label: "Work By", type: "select_manual", 
      options: ["SHAWON", "SUBHAN"] 
    },
    { key: "money_back", label: "Money Back", type: "text" },
    { 
      key: "doc_url", label: "Doc", type: "file" 
    },
  ];

  // --- Fetch Data ---
  const fetchData = useCallback(async () => {
    setLoading(true);
    const from = page * ITEMS_PER_PAGE;
    const to = from + ITEMS_PER_PAGE - 1;

    let query = supabase
      .from('after_ksa_list')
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

  const handleAddToKsaList = async () => {
    if (!importResult) return;

    // Check Duplicate
    const { data: existing } = await supabase
        .from('after_ksa_list')
        .select('id')
        .eq('passport_no', importResult.passport_no)
        .single();

    if (existing) {
        alert("This passport is already in the list!");
        return;
    }

    // Insert only necessary fields, ignore removed columns
    const { error } = await supabase.from('after_ksa_list').insert({
        passport_id: importResult.id,
        name: importResult.name,
        passport_no: importResult.passport_no,
        staff_name: importResult.staff || 'N/A',
        issue_by: '', 
        iqama_no: '', 
        work_update: 'STAY ROOM', 
        work_by: '', 
        doc_url: ''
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
  const openEditModal = (item: AfterKSAItem, col: any) => {
    setEditingId(item.id);
    setEditingField(col.key);
    setFieldLabel(col.label);
    setFieldType(col.type);
    setFieldOptions(col.options || []);
    setEditValue(String(item[col.key as keyof AfterKSAItem] || ""));
    setIsEditModalOpen(true);
  };

  const handleSaveUpdate = async () => {
    if (!editingId || !editingField) return;

    const updatedList = dataList.map(item => 
      item.id === editingId ? { ...item, [editingField]: editValue } : item
    );
    setDataList(updatedList);
    setIsEditModalOpen(false);

    await supabase
      .from('after_ksa_list')
      .update({ [editingField]: editValue })
      .eq('id', editingId);
  };

  // --- File Upload Logic (Updated for DOCX) ---
  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!event.target.files || event.target.files.length === 0 || !editingId) return;
    
    setUploading(true);
    const file = event.target.files[0];
    const fileExt = file.name.split('.').pop();
    const fileName = `${editingId}_${Date.now()}.${fileExt}`;
    const filePath = `documents/${fileName}`;

    const { error: uploadError } = await supabase.storage
        .from('passport_docs') 
        .upload(filePath, file);

    if (uploadError) {
        alert("Upload failed: " + uploadError.message);
        setUploading(false);
        return;
    }

    const { data: { publicUrl } } = supabase.storage
        .from('passport_docs')
        .getPublicUrl(filePath);

    const { error: dbError } = await supabase
        .from('after_ksa_list')
        .update({ doc_url: publicUrl })
        .eq('id', editingId);

    if (!dbError) {
        const updatedList = dataList.map(item => 
            item.id === editingId ? { ...item, doc_url: publicUrl } : item
        );
        setDataList(updatedList);
        setIsEditModalOpen(false);
    } 
    setUploading(false);
  };

  // --- Color & UI Helpers ---
  const renderCellContent = (item: AfterKSAItem, col: any) => {
    const val = item[col.key as keyof AfterKSAItem] as string;
    
    if (col.type === 'file') {
        if (val && val.length > 5) {
            return (
                <a href={val} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-1 text-blue-600 font-bold hover:underline" onClick={(e) => e.stopPropagation()}>
                   <Eye size={14}/> View
                </a>
            );
        }
        return <span className="text-gray-300 flex justify-center"><UploadCloud size={16}/></span>;
    }

    if (!val) return <span className="text-gray-300">---</span>;
    return val;
  };

  const getStatusColor = (status: string, colKey: string) => {
    if (colKey === 'work_update') {
        if (status === 'WORKING') return "bg-green-100 text-green-700 border-green-200";
        if (status === 'KAFELA DONE') return "bg-blue-100 text-blue-700 border-blue-200";
        if (status === 'STAY ROOM') return "bg-orange-50 text-orange-600 border-orange-200";
    }
    return "bg-gray-50 text-gray-700 border-gray-200"; 
  };

  return (
    <div className="w-full flex flex-col min-h-screen bg-[#F3F4F6] pb-20 font-sans text-slate-800">
      
      {/* --- Top Header --- */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-30 px-4 py-4">
        <div className="max-w-[1400px] mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
          <div>
            <h1 className="text-xl md:text-2xl font-bold tracking-tight text-slate-900">AFTER KSA</h1>
            <p className="text-xs text-slate-500 font-medium mt-1">Manage Work, Iqama & Files</p>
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
              className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-lg text-sm font-semibold shadow-sm transition active:scale-95 whitespace-nowrap"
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
             <span className="text-sm font-medium">Loading Data...</span>
           </div>
        ) : (
          <>
            {/* --- DESKTOP TABLE VIEW --- */}
            <div className="hidden md:block bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200 uppercase text-[11px] tracking-wide">
                    <tr>
                      <th className="px-4 py-4 w-10 text-center">SL</th>
                      <th className="px-4 py-4 min-w-[220px]">Passport Info</th>
                      {columns.map((col) => (
                        <th key={col.key} className="px-4 py-4 text-center">{col.label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dataList.map((item, index) => (
                      <tr key={item.id} className="hover:bg-slate-50 transition duration-150">
                        <td className="px-4 py-3 text-center text-slate-400 font-mono text-xs">{(page * ITEMS_PER_PAGE) + index + 1}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col">
                            <span className="font-bold text-slate-800 text-xs uppercase">{item.name}</span>
                            <div className="flex items-center gap-2 mt-1">
                                <span className="bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold tracking-wider">{item.passport_no}</span>
                                <span className="text-[10px] text-slate-400">| {item.staff_name}</span>
                            </div>
                          </div>
                        </td>
                        {columns.map((col) => {
                           const val = item[col.key as keyof AfterKSAItem] as string;
                           let btnClass = "bg-white text-slate-600 border-slate-200 hover:border-blue-400 hover:bg-blue-50";
                           
                           if (col.key === 'work_update') btnClass = getStatusColor(val, col.key);
                           if (col.key === 'doc_url') btnClass = val ? "bg-blue-50 border-blue-200" : "bg-slate-50 border-dashed border-slate-300";

                           return (
                            <td key={col.key} className="px-2 py-2 text-center">
                              <button 
                                onClick={() => openEditModal(item, col)}
                                className={`w-full py-2 px-2 rounded-lg text-[11px] font-bold tracking-wide transition-all border truncate max-w-[140px] ${btnClass}`}
                              >
                                {renderCellContent(item, col)}
                              </button>
                            </td>
                           );
                        })}
                      </tr>
                    ))}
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
                                <p className="text-blue-600 font-mono text-xs font-bold mt-1 tracking-wide">{item.passport_no}</p>
                            </div>
                            <span className="text-[10px] bg-slate-100 text-slate-500 px-2 py-1 rounded-full font-bold uppercase">{item.staff_name}</span>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            {columns.map((col) => (
                                <div key={col.key} className="flex flex-col gap-1">
                                    <label className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">{col.label}</label>
                                    <button 
                                        onClick={() => openEditModal(item, col)}
                                        className={`py-2 px-3 text-center rounded-lg text-xs font-bold truncate transition-colors border
                                            ${col.key === 'work_update' ? getStatusColor(item[col.key as keyof AfterKSAItem] as string, col.key) : "bg-slate-50 text-slate-700 border-slate-200"}
                                        `}
                                    >
                                        {renderCellContent(item, col)}
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                ))}
            </div>

            {/* --- Pagination --- */}
            <div className="flex justify-between items-center mt-6">
                <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="bg-white border border-slate-300 text-slate-600 px-4 py-2 rounded-lg text-sm font-semibold disabled:opacity-50">Prev</button>
                <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Page {page + 1}</span>
                <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage(p => p + 1)} className="bg-blue-600 border border-blue-600 text-white px-6 py-2 rounded-lg text-sm font-semibold disabled:opacity-50">Next</button>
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
                <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-100 mb-4 text-center">
                    <h2 className="text-lg font-bold">{importResult.name}</h2>
                    <p className="text-emerald-700 font-mono font-bold">{importResult.passport_no}</p>
                </div>
             )}
             <button disabled={!importResult} onClick={handleAddToKsaList} className="w-full bg-blue-600 disabled:bg-slate-300 text-white py-3 rounded-xl font-bold text-sm uppercase">Import Now</button>
          </div>
        </div>
      )}

      {/* --- EDIT / ACTION MODAL --- */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white w-full max-w-sm rounded-[2rem] shadow-2xl overflow-hidden">
            <div className="bg-slate-800 px-6 py-5 text-white flex justify-between items-center">
              <div><p className="text-[10px] opacity-70 uppercase font-bold tracking-widest">Updating</p><h3 className="font-bold text-lg">{fieldLabel}</h3></div>
              <button onClick={() => setIsEditModalOpen(false)} className="bg-white/20 w-8 h-8 rounded-full flex items-center justify-center">✕</button>
            </div>
            
            <div className="p-6 bg-slate-50">
              
              {/* FILE UPLOAD UI (Updated for DOCX) */}
              {fieldType === 'file' && (
                  <div className="text-center">
                      <div className="border-2 border-dashed border-blue-300 bg-blue-50 rounded-xl p-6 mb-4">
                          <FileType size={42} className="mx-auto text-blue-500 mb-2"/>
                          <p className="text-sm font-bold text-blue-600">Upload Document</p>
                          <p className="text-[10px] text-slate-500 mt-1 uppercase font-bold">PNG, JPG, PDF, DOCX</p>
                      </div>
                      <input 
                        type="file" 
                        ref={fileInputRef} 
                        accept=".png,.jpg,.jpeg,.pdf,.docx,.doc" // Updated accept attribute
                        className="hidden" 
                        onChange={handleFileUpload}
                      />
                      <button 
                        onClick={() => fileInputRef.current?.click()} 
                        disabled={uploading}
                        className="w-full bg-blue-600 text-white py-3 rounded-xl font-bold flex items-center justify-center gap-2"
                      >
                         {uploading ? <Loader2 className="animate-spin" size={18}/> : <Paperclip size={18}/>}
                         {uploading ? "Uploading..." : "Select File"}
                      </button>
                      {editValue && editValue.length > 5 && (
                          <a href={editValue} target="_blank" rel="noreferrer" className="block mt-4 text-blue-600 text-sm font-bold underline">
                              View Current File
                          </a>
                      )}
                  </div>
              )}

              {/* SELECT or SELECT_MANUAL UI */}
              {(fieldType === 'select' || fieldType === 'select_manual') && (
                <div className="space-y-3">
                    <div className="grid grid-cols-1 gap-2">
                        {fieldOptions.map((opt) => (
                            <button 
                                key={opt}
                                onClick={() => setEditValue(opt)}
                                className={`py-3 px-4 rounded-xl text-xs font-bold uppercase border transition-all flex justify-between items-center
                                    ${editValue === opt ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-600 border-slate-200 hover:border-blue-300'}
                                `}
                            >
                                {opt}
                                {editValue === opt && <CheckCircle size={16}/>}
                            </button>
                        ))}
                    </div>
                    {/* Manual Input for select_manual */}
                    {fieldType === 'select_manual' && (
                        <div className="mt-4 pt-4 border-t border-slate-200">
                             <p className="text-[10px] uppercase font-bold text-slate-400 mb-2">Or Type Manually</p>
                             <input 
                                type="text" 
                                value={editValue} 
                                onChange={(e) => setEditValue(e.target.value)}
                                placeholder="Type here..."
                                className="w-full p-3 border border-slate-300 rounded-lg text-sm font-bold text-center outline-none focus:border-blue-500"
                             />
                        </div>
                    )}
                </div>
              )}

              {/* TEXT INPUT UI */}
              {fieldType === 'text' && (
                 <input 
                    type="text" 
                    value={editValue} 
                    onChange={(e) => setEditValue(e.target.value)}
                    className="w-full p-4 text-lg font-bold border border-slate-300 rounded-xl focus:border-blue-500 outline-none text-center bg-white shadow-sm"
                    autoFocus
                 />
              )}

              {/* SAVE BUTTON */}
              {fieldType !== 'file' && (
                  <button onClick={handleSaveUpdate} className="w-full mt-6 bg-emerald-600 text-white py-3.5 rounded-xl font-bold text-sm uppercase tracking-widest shadow-lg active:scale-95 flex items-center justify-center gap-2">
                    <Save size={18} /> Save Update
                  </button>
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}