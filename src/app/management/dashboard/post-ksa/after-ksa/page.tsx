"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "@/lib/supabase"; 
import { Search, Plus, Save, X, Loader2, FileText, UploadCloud, Eye, CheckCircle, Paperclip, FileType, UserPlus, User } from "lucide-react";

// --- Types Definition ---
interface AfterKSAItem {
  id: number;
  passport_id: number | null;
  name: string;
  passport_no: string;
  staff_name: string;
  issue_by: string;     
  iqama_no: string;
  work_update: string;
  work_by: string;      
  trade_by: string; 
  money_back: string;
  money_back_by: string; // New Field: কে টাকা ফেরত নিয়েছে
  doc_url: string; 
}

const ITEMS_PER_PAGE = 10;

export default function AfterKSAPage() {
  const [currentUser, setCurrentUser] = useState<any>(null); 
  const [dataList, setDataList] = useState<AfterKSAItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [searchTerm, setSearchTerm] = useState("");

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const[isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [addTab, setAddTab] = useState<"search" | "manual">("search");
  
  const [importSearch, setImportSearch] = useState("");
  const [importResult, setImportResult] = useState<any>(null);
  const[importLoading, setImportLoading] = useState(false);

  const [manualData, setManualData] = useState({ name: "", passport_no: "" });
  const [manualLoading, setManualLoading] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingField, setEditingField] = useState<keyof AfterKSAItem | "">("");
  const [editValue, setEditValue] = useState(""); 
  const [fieldLabel, setFieldLabel] = useState("");
  const[fieldType, setFieldType] = useState<any>("text");
  const [fieldOptions, setFieldOptions] = useState<string[]>([]);
  
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // === Permission Logic ===
  const isAdmin = currentUser?.role === "Admin";
  const isShahin = currentUser?.username === "Shahin";
  const canAdd = isAdmin || isShahin;

  const canEditCell = (item: AfterKSAItem, colKey: string) => {
    if (isAdmin) return true; 
    if (isShahin) {
        const val = String(item[colKey as keyof AfterKSAItem] || "");
        if (!val || val === "" || val === "STAY ROOM" || val === "0" || val === "undefined") {
            return true;
        }
        return false;
    }
    return false;
  };

  const[allTrades, setAllTrades] = useState<string[]>([]);
  
  const fetchTrades = async () => {
      const { data } = await supabase.from('work_categories').select('trade');
      if (data) {
          const uniqueTrades = Array.from(new Set(data.map(item => item.trade)));
          setAllTrades(uniqueTrades);
      }
  };

  const columns =[
    { key: "issue_by", label: "Issue By", type: "select_manual", options:["REZA", "SANAULLAH"] },
    { key: "iqama_no", label: "Iqama No", type: "text", icon: FileText },
    { key: "work_update", label: "Work Update", type: "select", options: ["STAY ROOM", "WORKING", "KAFELA DONE"] },
    { key: "work_by", label: "Work By", type: "select_manual", options: ["SHAWON", "SUBHAN"] },
    { key: "trade_by", label: "Trade By", type: "select", options: allTrades },
    { key: "money_back", label: "Money Back", type: "text" },
    { key: "money_back_by", label: "Money Back By", type: "text", icon: User }, // নতুন কলাম
    { key: "doc_url", label: "Doc", type: "file" },
  ];

  const fetchData = useCallback(async () => {
    setLoading(true);
    const user = JSON.parse(localStorage.getItem("currentUser") || "{}");
    setCurrentUser(user);

    const from = page * ITEMS_PER_PAGE;
    const to = from + ITEMS_PER_PAGE - 1;

    let query = supabase.from('after_ksa_list').select('*', { count: 'estimated' });
    if (searchTerm) query = query.or(`name.ilike.%${searchTerm}%,passport_no.ilike.%${searchTerm}%`);

    const { data, count, error } = await query.order('id', { ascending: false }).range(from, to);
    if (!error && data) {
      setDataList(data);
      setTotalCount(count || 0);
    }
    setLoading(false);
  },[page, searchTerm]);

  useEffect(() => {
    fetchData();
    fetchTrades();
  },[fetchData]);

  // --- Add/Import Logic ---
  const handleSearchPassport = async () => {
    if (!importSearch) return;
    setImportLoading(true); setImportResult(null);
    const { data } = await supabase.from('passport_list').select('id, name, passport_no, staff').ilike('passport_no', `%${importSearch}%`).maybeSingle();
    if (data) setImportResult(data); else alert("Passport not found!");
    setImportLoading(false);
  };

  const handleAddToKsaList = async () => {
    if (!importResult) return;
    const { data: existing } = await supabase.from('after_ksa_list').select('id').ilike('passport_no', importResult.passport_no).maybeSingle();
    if (existing) return alert("পাসপোর্টটি ইতিমধ্যে লিস্টে আছে!");

    const { error } = await supabase.from('after_ksa_list').insert({
        passport_id: importResult.id, name: importResult.name, passport_no: importResult.passport_no,
        staff_name: importResult.staff || 'N/A', issue_by: '', iqama_no: '', work_update: 'STAY ROOM', work_by: '', money_back: '0', money_back_by: '', doc_url: ''
    });
    if (!error) { setIsAddModalOpen(false); setImportResult(null); fetchData(); } else alert(error.message);
  };

  const handleManualAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualLoading(true);
    const { data: existing } = await supabase.from('after_ksa_list').select('id').ilike('passport_no', manualData.passport_no.trim()).maybeSingle();
    if (existing) { alert("পাসপোর্টটি ইতিমধ্যে লিস্টে আছে!"); setManualLoading(false); return; }

    const { error } = await supabase.from('after_ksa_list').insert({
        passport_id: null, name: manualData.name.toUpperCase(), passport_no: manualData.passport_no.toUpperCase().trim(),
        staff_name: currentUser?.name || "Admin", issue_by: '', iqama_no: '', work_update: 'STAY ROOM', work_by: '', money_back: '0', money_back_by: '', doc_url: ''
    });
    if (!error) { setIsAddModalOpen(false); setManualData({ name: "", passport_no: "" }); fetchData(); } else alert(error.message);
    setManualLoading(false);
  };

  const openEditModal = (item: AfterKSAItem, col: any) => {
    if (!canEditCell(item, col.key)) return;
    setEditingId(item.id); setEditingField(col.key); setFieldLabel(col.label); setFieldType(col.type);
    setFieldOptions(col.key === 'trade_by' ? allTrades : (col.options || []));
    setEditValue(String(item[col.key as keyof AfterKSAItem] || ""));
    setIsEditModalOpen(true);
  };

  const handleSaveUpdate = async () => {
    if (!editingId || !editingField) return;
    const updatedList = dataList.map(item => item.id === editingId ? { ...item, [editingField]: editValue } : item);
    setDataList(updatedList); setIsEditModalOpen(false);
    await supabase.from('after_ksa_list').update({[editingField]: editValue }).eq('id', editingId);
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!event.target.files || event.target.files.length === 0 || !editingId) return;
    setUploading(true);
    const files = Array.from(event.target.files).slice(0, 3); 
    let currentUrls: string[] =[];
    
    const currentItem = dataList.find(i => i.id === editingId);
    if (currentItem?.doc_url) {
        try { currentUrls = JSON.parse(currentItem.doc_url); } catch { currentUrls =[currentItem.doc_url]; }
    }

    for (const file of files) {
        const fileName = `${editingId}_${Date.now()}_${file.name}`;
        const { error: uploadError } = await supabase.storage.from('passport_docs').upload(`post_ksa/${fileName}`, file);
        if (!uploadError) {
            const { data: { publicUrl } } = supabase.storage.from('passport_docs').getPublicUrl(`post_ksa/${fileName}`);
            currentUrls.push(publicUrl);
        }
    }

    const finalJson = JSON.stringify(currentUrls);
    const { error: dbError } = await supabase.from('after_ksa_list').update({ doc_url: finalJson }).eq('id', editingId);

    if (!dbError) {
        const updatedList = dataList.map(item => item.id === editingId ? { ...item, doc_url: finalJson } : item);
        setDataList(updatedList); setIsEditModalOpen(false);
    } 
    setUploading(false);
  };

  const renderCellContent = (item: AfterKSAItem, col: any) => {
    const val = item[col.key as keyof AfterKSAItem] as string;
    if (col.type === 'file') {
        let urls = [];
        try { urls = JSON.parse(val || "[]"); } catch { urls = val ? [val] :[]; }
        if (urls.length > 0) return (
            <div className="flex flex-col gap-1 items-center justify-center">
                {urls.map((u:string, i:number) => (
                    <button key={i} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setPreviewUrl(u); }} className="text-[9px] text-blue-600 font-bold hover:text-white hover:bg-blue-500 bg-blue-100 px-2 py-1 rounded w-full flex items-center justify-center gap-1 transition-colors">
                        <Eye size={12}/> View {i+1}
                    </button>
                ))}
            </div>
        );
        return <span className="text-gray-300 flex justify-center"><UploadCloud size={16}/></span>;
    }
    if (!val || val === "undefined") return <span className="text-gray-300">---</span>;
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
      
      {/* Header */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-30 px-4 py-4">
        <div className="max-w-[1400px] mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
          <div>
            <h1 className="text-xl md:text-2xl font-bold tracking-tight text-slate-900">POST-KSA PROCESSING</h1>
            <p className="text-xs text-slate-500 font-medium mt-1">Manage Work, Iqama & Documents</p>
          </div>
          <div className="flex w-full md:w-auto gap-3">
            <div className="relative w-full md:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
              <input type="text" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Search..." className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            {canAdd && (
                <button onClick={() => { setIsAddModalOpen(true); setAddTab("search"); setImportResult(null); }} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-lg text-sm font-semibold shadow-sm transition active:scale-95 whitespace-nowrap">
                <Plus size={18} /> <span>Add Client</span>
                </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Table */}
      <div className="max-w-[1400px] mx-auto w-full px-4 mt-6">
        {loading ? (
           <div className="flex flex-col items-center justify-center h-64 text-slate-400"><Loader2 className="animate-spin mb-2" size={32} /></div>
        ) : (
          <>
            <div className="hidden md:block bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200 uppercase text-[11px] tracking-wide">
                    <tr>
                      <th className="px-4 py-4 w-10 text-center">SL</th>
                      <th className="px-4 py-4 min-w-[200px]">Passport Info</th>
                      {columns.map((col) => <th key={col.key} className="px-4 py-4 text-center">{col.label}</th>)}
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
                           const editable = canEditCell(item, col.key);
                           const val = item[col.key as keyof AfterKSAItem] as string;
                           let btnClass = "bg-white text-slate-600 border-slate-200";
                           
                           if (col.key === 'work_update') btnClass = getStatusColor(val, col.key);
                           if (col.key === 'doc_url') btnClass = val ? "bg-blue-50 border-blue-200" : "bg-slate-50 border-dashed border-slate-300";

                           if (col.key === 'doc_url') {
                               let urls =[];
                               try { urls = JSON.parse(val || "[]"); } catch { urls = val ? [val] :[]; }
                               return (
                                  <td key={col.key} className="px-1.5 py-2 text-center">
                                      <div className={`w-full py-2 px-2 rounded-lg text-[11px] font-bold tracking-wide border max-w-[140px] mx-auto flex flex-col items-center justify-center gap-1 ${btnClass}`}>
                                          {urls.length > 0 ? (
                                              urls.map((u: string, i: number) => (
                                                  <button key={i} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setPreviewUrl(u); }} className="text-[9px] text-blue-600 font-bold hover:text-white hover:bg-blue-500 bg-blue-100 px-2 py-1 rounded w-full flex items-center justify-center gap-1 transition-colors">
                                                      <Eye size={12}/> View {i+1}
                                                  </button>
                                              ))
                                          ) : <span className="text-gray-400 mb-1"><UploadCloud size={16}/></span>}
                                          {editable && (
                                              <button onClick={(e) => { e.preventDefault(); e.stopPropagation(); openEditModal(item, col); }} className="text-[9px] text-slate-500 hover:text-blue-600 mt-1 underline">
                                                  {urls.length > 0 ? "+ Add/Edit" : "Upload File"}
                                              </button>
                                          )}
                                      </div>
                                  </td>
                               )
                           }

                           return (
                            <td key={col.key} className="px-1.5 py-2 text-center">
                              {editable ? (
                                  <button onClick={() => openEditModal(item, col)} className={`w-full py-2 px-2 rounded-lg text-[11px] font-bold tracking-wide transition-all border truncate max-w-[140px] hover:border-blue-400 hover:bg-blue-50 ${btnClass}`}>
                                    {val || <span className="text-gray-400">---</span>}
                                  </button>
                              ) : (
                                  <div className={`w-full py-2 px-2 rounded-lg text-[11px] font-bold border truncate max-w-[140px] mx-auto flex items-center justify-center cursor-not-allowed opacity-80 ${btnClass}`} title={isShahin ? "Already updated. Only Admin can modify." : ""}>
                                    {val || <span className="text-gray-400">---</span>}
                                  </div>
                              )}
                            </td>
                           );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* MOBILE CARD VIEW */}
            <div className="md:hidden grid grid-cols-1 gap-4">
                {dataList.map((item) => (
                    <div key={item.id} className="bg-white rounded-xl p-5 shadow-sm border border-slate-200 flex flex-col gap-4">
                        <div className="flex justify-between items-start border-b border-slate-100 pb-3">
                            <div><h3 className="font-bold text-slate-800 text-sm uppercase">{item.name}</h3><p className="text-blue-600 font-mono text-xs font-bold mt-1">{item.passport_no}</p></div>
                            <span className="text-[9px] bg-slate-100 text-slate-500 px-2 py-1 rounded-full font-bold uppercase">{item.staff_name}</span>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            {columns.map((col) => {
                                const editable = canEditCell(item, col.key);
                                const val = item[col.key as keyof AfterKSAItem] as string;
                                let btnClass = "bg-white text-slate-600 border-slate-200";
                                if (col.key === 'work_update') btnClass = getStatusColor(val, col.key);
                                if (col.key === 'doc_url') btnClass = val ? "bg-blue-50 border-blue-200" : "bg-slate-50 border-dashed border-slate-300";

                                if (col.key === 'doc_url') {
                                    let urls =[];
                                    try { urls = JSON.parse(val || "[]"); } catch { urls = val ? [val] :[]; }
                                    return (
                                        <div key={col.key} className="flex flex-col gap-1">
                                            <label className="text-[9px] text-slate-400 uppercase font-bold tracking-wider">{col.label}</label>
                                            <div className={`py-2 px-3 text-center rounded-lg text-[10px] font-bold border flex flex-col gap-1 ${btnClass}`}>
                                                {urls.length > 0 ? (
                                                    urls.map((u: string, i: number) => (
                                                        <button key={i} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setPreviewUrl(u); }} className="text-[9px] text-blue-600 font-bold hover:text-white hover:bg-blue-500 bg-blue-100 px-2 py-1 rounded w-full flex items-center justify-center gap-1 transition-colors">
                                                            <Eye size={12}/> View {i+1}
                                                        </button>
                                                    ))
                                                ) : <span className="text-gray-400 flex justify-center"><UploadCloud size={16}/></span>}
                                                {editable && (
                                                    <button onClick={(e) => { e.preventDefault(); e.stopPropagation(); openEditModal(item, col); }} className="text-[9px] text-slate-500 hover:text-blue-600 mt-1 underline">
                                                        {urls.length > 0 ? "Add/Edit" : "Upload"}
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    );
                                }

                                return (
                                <div key={col.key} className="flex flex-col gap-1">
                                    <label className="text-[9px] text-slate-400 uppercase font-bold tracking-wider">{col.label}</label>
                                    {editable ? (
                                        <button onClick={() => openEditModal(item, col)} className={`py-2 px-3 text-center rounded-lg text-xs font-bold truncate transition-colors border hover:border-blue-400 ${btnClass}`}>
                                            {val || <span className="text-gray-400">---</span>}
                                        </button>
                                    ) : (
                                        <div className={`py-2 px-3 text-center rounded-lg text-xs font-bold truncate border flex items-center justify-center opacity-80 ${btnClass}`}>
                                            {val || <span className="text-gray-400">---</span>}
                                        </div>
                                    )}
                                </div>
                            )})}
                        </div>
                    </div>
                ))}
            </div>

            {/* Pagination */}
            <div className="flex justify-between items-center mt-6">
                <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="bg-white border border-slate-300 text-slate-600 px-4 py-2 rounded-lg text-sm font-semibold disabled:opacity-50">Prev</button>
                <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Page {page + 1}</span>
                <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage(p => p + 1)} className="bg-blue-600 border border-blue-600 text-white px-6 py-2 rounded-lg text-sm font-semibold disabled:opacity-50">Next</button>
            </div>
          </>
        )}
      </div>

      {/* PREVIEW MODAL */}
      {previewUrl && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/90 backdrop-blur-sm" onClick={() => setPreviewUrl(null)}>
            <div className="bg-white p-2 rounded-xl max-w-4xl max-h-[90vh] overflow-auto relative" onClick={e => e.stopPropagation()}>
                <button onClick={() => setPreviewUrl(null)} className="absolute top-2 right-2 bg-red-500 text-white w-8 h-8 rounded-full font-bold shadow-lg z-10 flex items-center justify-center">✕</button>
                {previewUrl.toLowerCase().endsWith('.pdf') || previewUrl.toLowerCase().endsWith('.docx') ? (
                    <iframe src={previewUrl} className="w-full h-[80vh] min-w-[300px] md:min-w-[600px] rounded-lg" title="Document Preview"></iframe>
                ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={previewUrl} alt="Preview" className="max-w-full h-auto rounded-lg shadow-2xl" />
                )}
                <div className="mt-4 flex justify-center">
                    <a href={previewUrl} download target="_blank" className="bg-blue-600 text-white px-6 py-2 rounded-lg shadow-lg font-bold hover:bg-blue-700">
                        Download Original File
                    </a>
                </div>
            </div>
        </div>
      )}

      {/* ADD / IMPORT MODAL */}
      {isAddModalOpen && canAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden">
             <div className="px-6 py-4 border-b flex justify-between items-center bg-slate-50">
                <h3 className="font-bold text-lg text-slate-800">Add to Post-KSA List</h3>
                <button onClick={() => setIsAddModalOpen(false)}><X size={20}/></button>
             </div>
             <div className="flex border-b">
                <button onClick={() => setAddTab("search")} className={`flex-1 py-3 text-sm font-bold ${addTab === "search" ? "text-blue-600 border-b-2 border-blue-600" : "text-slate-400"}`}>Search DB</button>
                <button onClick={() => setAddTab("manual")} className={`flex-1 py-3 text-sm font-bold ${addTab === "manual" ? "text-blue-600 border-b-2 border-blue-600" : "text-slate-400"}`}>Manual Add</button>
             </div>
             <div className="p-6">
                {addTab === "search" ? (
                    <div className="space-y-4">
                        <div className="relative">
                            <input type="text" placeholder="Passport No..." value={importSearch} onChange={(e) => setImportSearch(e.target.value.toUpperCase())} className="w-full border-2 p-3 rounded-xl uppercase font-mono outline-none focus:border-blue-500"/>
                            <button onClick={handleSearchPassport} className="absolute right-2 top-2 bg-blue-100 text-blue-600 p-2 rounded-lg">{importLoading ? <Loader2 className="animate-spin" size={18}/> : <Search size={18}/>}</button>
                        </div>
                        {importResult && <div className="bg-emerald-50 p-4 rounded-xl text-sm font-bold">{importResult.name} ({importResult.passport_no})</div>}
                        <button disabled={!importResult} onClick={handleAddToKsaList} className="w-full bg-blue-600 text-white py-3 rounded-xl font-bold uppercase">Import & Add</button>
                    </div>
                ) : (
                    <form onSubmit={handleManualAdd} className="space-y-4">
                        <input required type="text" value={manualData.name} onChange={(e) => setManualData({...manualData, name: e.target.value})} placeholder="Client Name" className="w-full border-2 p-3 rounded-xl uppercase outline-none focus:border-blue-500"/>
                        <input required type="text" value={manualData.passport_no} onChange={(e) => setManualData({...manualData, passport_no: e.target.value.toUpperCase()})} placeholder="Passport Number" className="w-full border-2 p-3 rounded-xl uppercase font-mono outline-none focus:border-blue-500"/>
                        <button disabled={manualLoading} type="submit" className="w-full bg-slate-800 text-white py-3 rounded-xl font-bold uppercase flex justify-center items-center gap-2">
                            {manualLoading ? <Loader2 className="animate-spin" size={18}/> : <Save size={18}/>} Save Old Client
                        </button>
                    </form>
                )}
             </div>
          </div>
        </div>
      )}

      {/* EDIT MODAL */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white w-full max-w-sm rounded-[2rem] shadow-2xl overflow-hidden">
            <div className="bg-slate-800 px-6 py-5 text-white flex justify-between items-center">
              <div><p className="text-[9px] opacity-70 uppercase font-bold tracking-widest">Updating</p><h3 className="font-bold text-lg">{fieldLabel}</h3></div>
              <button onClick={() => setIsEditModalOpen(false)} className="bg-white/20 w-8 h-8 rounded-full flex items-center justify-center">✕</button>
            </div>
            
            <div className="p-6 bg-slate-50">
              {fieldType === 'file' ? (
                  <div className="text-center">
                      <div className="border-2 border-dashed border-blue-300 bg-blue-50 rounded-xl p-6 mb-4">
                          <FileType size={42} className="mx-auto text-blue-500 mb-2"/>
                          <p className="text-sm font-bold text-blue-600 tracking-tight">Upload Docs</p>
                          <p className="text-[9px] text-slate-500 mt-1 uppercase font-bold">PDF, Images, DOCX (Max 3)</p>
                      </div>
                      <input type="file" ref={fileInputRef} multiple accept=".png,.jpg,.jpeg,.pdf,.docx,.doc" className="hidden" onChange={handleFileUpload}/>
                      <button onClick={() => fileInputRef.current?.click()} disabled={uploading} className="w-full bg-blue-600 text-white py-3 rounded-xl font-bold flex items-center justify-center gap-2 active:scale-95 transition-transform">
                         {uploading ? <Loader2 className="animate-spin" size={18}/> : <Paperclip size={18}/>}
                         {uploading ? "Uploading..." : "Select Files"}
                      </button>
                  </div>
              ) : (fieldType === 'select' || fieldType === 'select_manual') ? (
                <div className="space-y-2">
                    {fieldOptions.map((opt) => (
                        <button key={opt} onClick={() => setEditValue(opt)} className={`w-full py-3 px-4 rounded-xl text-xs font-bold uppercase border transition-all flex justify-between items-center ${editValue === opt ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-600 border-slate-200 hover:border-blue-300'}`}>
                            {opt} {editValue === opt && <CheckCircle size={16}/>}
                        </button>
                    ))}
                    {fieldType === 'select_manual' && (
                        <input type="text" value={editValue} onChange={(e) => setEditValue(e.target.value)} placeholder="Type Manually..." className="w-full p-3 border border-slate-300 rounded-lg text-sm font-bold text-center outline-none focus:border-blue-500 mt-4"/>
                    )}
                    <button onClick={handleSaveUpdate} className="w-full mt-6 bg-emerald-600 text-white py-3.5 rounded-xl font-bold text-sm uppercase tracking-widest active:scale-95 transition-transform flex items-center justify-center gap-2"><Save size={18} /> Save Change</button>
                </div>
              ) : (
                <>
                 <input type="text" value={editValue} onChange={(e) => setEditValue(e.target.value)} className="w-full p-4 text-lg font-bold border border-slate-300 rounded-xl focus:border-blue-500 outline-none text-center bg-white shadow-sm" autoFocus />
                 <button onClick={handleSaveUpdate} className="w-full mt-6 bg-emerald-600 text-white py-3.5 rounded-xl font-bold text-sm uppercase tracking-widest active:scale-95 transition-transform flex items-center justify-center gap-2"><Save size={18} /> Save Update</button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}