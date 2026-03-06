"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase"; 
import { Search, Plus, Save, X, Loader2, UploadCloud, Eye, Paperclip, FileType, CheckCircle } from "lucide-react";
import { logActivity } from "@/lib/activityLogger";

interface FreeVisaItem {
  id: number;
  passport_id: number | null;
  name: string;
  passport_no: string;
  staff_name: string;   // Reference
  issue_date: string;   // Date
  status: string;       // Status
  remarks: string;      // Remarks
  doc_url: string;      // Documents
}

const ITEMS_PER_PAGE = 10;

export default function FreeVisaPage() {
  const router = useRouter();

  // === Bangladesh Time Helper ===
  const getBDTime = () => {
      const now = new Date();
      const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
      return new Date(utc + (3600000 * 6));
  };

  const [currentUser, setCurrentUser] = useState<any>(null);
  const[dataList, setDataList] = useState<FreeVisaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const[totalCount, setTotalCount] = useState(0);
  const [searchTerm, setSearchTerm] = useState("");

  const[kpiData, setKpiData] = useState({ total: 0, processing: 0, issued: 0, completed: 0 });

  // Modals State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addTab, setAddTab] = useState<"search" | "manual">("search");
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  const[importSearch, setImportSearch] = useState("");
  const [importResult, setImportResult] = useState<any>(null);
  const [importLoading, setImportLoading] = useState(false);

  const[manualData, setManualData] = useState({ name: "", passport_no: "" });
  const[manualLoading, setManualLoading] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingField, setEditingField] = useState<keyof FreeVisaItem | "">("");
  const[editValue, setEditValue] = useState("");
  const [fieldLabel, setFieldLabel] = useState("");
  const[fieldType, setFieldType] = useState<"text" | "select">("text");
  const [fieldOptions, setFieldOptions] = useState<string[]>([]);
  
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const[previewUrl, setPreviewUrl] = useState<string | null>(null);

  // === Access Logic ===
  const allowedUsers =["Amjad", "Arif", "Nazmul Huda", "Shahin"];
  const hasEditAccess = currentUser?.role === "Admin" || allowedUsers.includes(currentUser?.username);

  // Columns Configuration
  const columns =[
    { key: "staff_name", label: "Reference", type: "text" },
    { key: "status", label: "Status", type: "select", options:["Processing", "Visa Issued", "Completed"] },
    { key: "remarks", label: "Remarks", type: "text" },
    { key: "doc_url", label: "Documents", type: "file" },
  ];

  const fetchKPIs = async () => {
    const { data } = await supabase.from('free_visa_list').select('status');
    if (data) {
        setKpiData({ 
            total: data.length, 
            processing: data.filter(d => d.status === 'Processing').length,
            issued: data.filter(d => d.status === 'Visa Issued').length,
            completed: data.filter(d => d.status === 'Completed').length,
        });
    }
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    const from = page * ITEMS_PER_PAGE;
    const to = from + ITEMS_PER_PAGE - 1;

    let query = supabase.from('free_visa_list').select('*', { count: 'estimated' });
    if (searchTerm) query = query.or(`name.ilike.%${searchTerm}%,passport_no.ilike.%${searchTerm}%`);

    const { data, count, error } = await query.order('id', { ascending: false }).range(from, to);
    if (!error && data) {
      setDataList(data);
      setTotalCount(count || 0);
    }
    setLoading(false);
  }, [page, searchTerm]);

  useEffect(() => {
    const user = JSON.parse(localStorage.getItem("currentUser") || "{}");
    if (!user) { router.push("/management/login"); return; }
    setCurrentUser(user);
    fetchData();
    fetchKPIs();
  }, [fetchData, router]);

  // --- Add Logic ---
  const handleSearchPassport = async () => {
    if (!importSearch) return;
    setImportLoading(true); setImportResult(null);
    const { data } = await supabase.from('passport_list').select('id, name, passport_no, staff').ilike('passport_no', `%${importSearch}%`).maybeSingle();
    if (data) setImportResult(data); else alert("Passport not found!");
    setImportLoading(false);
  };

  const handleAddToFreeVisaList = async () => {
    if (!importResult) return;
    const { data: existing } = await supabase.from('free_visa_list').select('id').ilike('passport_no', importResult.passport_no).maybeSingle();
    if (existing) { alert("Already in the list!"); return; }

    const bdDate = getBDTime();
    const formattedDate = `${bdDate.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`;

    const { error } = await supabase.from('free_visa_list').insert({
        passport_id: importResult.id, name: importResult.name, passport_no: importResult.passport_no,
        staff_name: importResult.staff || 'N/A', status: 'Processing', remarks: '', doc_url: '', issue_date: formattedDate
    });

    if (!error) { 
        await logActivity('ADD', 'Free Visa', `Added ${importResult.name}`);
        setIsAddModalOpen(false); setImportResult(null); setImportSearch(""); fetchData(); fetchKPIs(); 
    } else alert("Error: " + error.message);
  };

  const handleManualAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualLoading(true);

    const { data: existing } = await supabase.from('free_visa_list').select('id').ilike('passport_no', manualData.passport_no.trim()).maybeSingle();
    if (existing) { alert("Already in the list!"); setManualLoading(false); return; }

    const bdDate = getBDTime();
    const formattedDate = `${bdDate.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`;

    const { error } = await supabase.from('free_visa_list').insert({
        passport_id: null, name: manualData.name.toUpperCase(), passport_no: manualData.passport_no.toUpperCase().trim(),
        staff_name: currentUser?.name || "Admin", status: 'Processing', remarks: '', doc_url: '', issue_date: formattedDate
    });

    if (!error) { 
        await logActivity('ADD', 'Free Visa', `Manually added ${manualData.name}`);
        setIsAddModalOpen(false); setManualData({ name: "", passport_no: "" }); fetchData(); fetchKPIs(); 
    } else alert("Error: " + error.message);
    setManualLoading(false);
  };

  // --- Edit Logic ---
  const openEditModal = (item: FreeVisaItem, col: any) => {
    if (!hasEditAccess) return;
    setEditingId(item.id); setEditingField(col.key); setFieldLabel(col.label); setFieldType(col.type);
    setFieldOptions(col.options || []); setEditValue(String(item[col.key as keyof FreeVisaItem] || ""));
    setIsEditModalOpen(true);
  };

  const handleSaveUpdate = async (e?: any) => {
    if (e) e.preventDefault();
    if (!editingId || !editingField) return;

    let updatePayload: any = { [editingField]: editValue };

    // Auto update Date if Status is changed
    if (editingField === 'status') {
        const bdDate = getBDTime();
        updatePayload.issue_date = `${bdDate.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`;
    }

    const updatedList = dataList.map(item => item.id === editingId ? { ...item, ...updatePayload } : item);
    setDataList(updatedList); 
    setIsEditModalOpen(false);
    
    await supabase.from('free_visa_list').update(updatePayload).eq('id', editingId);
    if (editingField === 'status') fetchKPIs();
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!event.target.files || event.target.files.length === 0 || !editingId) return;
    setUploading(true);
    const files = Array.from(event.target.files).slice(0, 3); 
    let currentUrls: string[] =[];
    
    const currentItem = dataList.find(i => i.id === editingId);
    if (currentItem?.doc_url) {
        try { currentUrls = JSON.parse(currentItem.doc_url); } catch { currentUrls = [currentItem.doc_url]; }
    }

    for (const file of files) {
        const fileName = `${editingId}_${Date.now()}_${file.name}`;
        const { error: uploadError } = await supabase.storage.from('passport_docs').upload(`free_visa/${fileName}`, file);
        if (!uploadError) {
            const { data: { publicUrl } } = supabase.storage.from('passport_docs').getPublicUrl(`free_visa/${fileName}`);
            currentUrls.push(publicUrl);
        }
    }

    const finalJson = JSON.stringify(currentUrls);
    await supabase.from('free_visa_list').update({ doc_url: finalJson }).eq('id', editingId);

    const updatedList = dataList.map(item => item.id === editingId ? { ...item, doc_url: finalJson } : item);
    setDataList(updatedList); 
    setIsEditModalOpen(false);
    setUploading(false);
  };

  const getStatusStyle = (status: string) => {
      if (status === 'Completed') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      if (status === 'Visa Issued') return 'bg-blue-50 text-blue-700 border-blue-200';
      return 'bg-orange-50 text-orange-700 border-orange-200';
  };

  if (!currentUser) return null;

  return (
    <div className="w-full flex flex-col min-h-screen bg-[#F8FAFC] pb-20 font-sans text-slate-800">
      
      {/* Header */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-30 px-4 py-4 mb-6">
        <div className="max-w-[1400px] mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
          <div>
            <h1 className="text-xl md:text-2xl font-black tracking-tight text-slate-900 flex items-center gap-2">
                <span className="text-blue-600 text-2xl">✈️</span> Free Visa Tracker
            </h1>
          </div>
          
          <div className="flex w-full md:w-auto gap-3">
            <div className="relative w-full md:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
              <input type="text" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Search Client..." className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500 font-medium" />
            </div>
            
            {hasEditAccess && (
                <button onClick={() => { setIsAddModalOpen(true); setAddTab("search"); setImportResult(null); }} className="flex items-center justify-center gap-2 bg-slate-800 hover:bg-black text-white px-5 py-2.5 rounded-xl text-sm font-bold shadow-md transition active:scale-95 whitespace-nowrap">
                <Plus size={18} /> <span>New Entry</span>
                </button>
            )}
          </div>
        </div>
      </div>

      {/* Simple KPIs */}
      <div className="max-w-[1400px] mx-auto w-full px-4 mb-6 grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-6">
          <div className="bg-white border border-slate-200 p-4 rounded-2xl shadow-sm text-center">
              <h3 className="text-2xl font-black text-slate-800">{kpiData.total}</h3>
              <p className="font-bold text-slate-400 uppercase text-[10px] tracking-widest mt-1">Total Entries</p>
          </div>
          <div className="bg-orange-50 border border-orange-100 p-4 rounded-2xl shadow-sm text-center">
              <h3 className="text-2xl font-black text-orange-600">{kpiData.processing}</h3>
              <p className="font-bold text-orange-400 uppercase text-[10px] tracking-widest mt-1">Processing</p>
          </div>
          <div className="bg-blue-50 border border-blue-100 p-4 rounded-2xl shadow-sm text-center">
              <h3 className="text-2xl font-black text-blue-600">{kpiData.issued}</h3>
              <p className="font-bold text-blue-400 uppercase text-[10px] tracking-widest mt-1">Visa Issued</p>
          </div>
          <div className="bg-emerald-50 border border-emerald-100 p-4 rounded-2xl shadow-sm text-center">
              <h3 className="text-2xl font-black text-emerald-600">{kpiData.completed}</h3>
              <p className="font-bold text-emerald-500 uppercase text-[10px] tracking-widest mt-1">Completed</p>
          </div>
      </div>

      {/* Main Content Area */}
      <div className="max-w-[1400px] mx-auto w-full px-4">
        {loading ? (
           <div className="flex flex-col items-center justify-center h-64 text-slate-400"><Loader2 className="animate-spin mb-2" size={32} /></div>
        ) : (
          <>
            {/* --- DESKTOP TABLE VIEW --- */}
            <div className="hidden md:block bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="overflow-x-auto pb-2">
                <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200 uppercase text-[10px] tracking-widest">
                    <tr>
                      <th className="px-5 py-4 w-10 text-center">SL</th>
                      <th className="px-5 py-4">Client Details</th>
                      <th className="px-5 py-4 text-center">Status & Date</th>
                      <th className="px-5 py-4 text-center">Reference</th>
                      <th className="px-5 py-4 text-center">Remarks</th>
                      <th className="px-5 py-4 text-center">Documents</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dataList.length === 0 ? (
                        <tr><td colSpan={6} className="text-center py-10 text-slate-400 font-bold">No records found.</td></tr>
                    ) : (
                        dataList.map((item, index) => (
                          <tr key={item.id} className="hover:bg-slate-50 transition duration-150">
                            <td className="px-5 py-4 text-center text-slate-400 font-mono text-xs">{(page * ITEMS_PER_PAGE) + index + 1}</td>
                            
                            <td className="px-5 py-4">
                              <div className="flex flex-col">
                                  <span className="font-black text-slate-800 text-sm uppercase">{item.name}</span>
                                  <span className="text-slate-500 font-mono text-[11px] font-bold tracking-wider mt-0.5">🛂 {item.passport_no}</span>
                              </div>
                            </td>

                            <td className="px-5 py-4 text-center">
                                <div className="flex flex-col items-center gap-1.5">
                                    {hasEditAccess ? (
                                        <button onClick={() => openEditModal(item, columns[1])} className={`px-3 py-1.5 text-[10px] font-black rounded-lg border uppercase tracking-wider transition hover:opacity-80 ${getStatusStyle(item.status)}`}>
                                            {item.status}
                                        </button>
                                    ) : (
                                        <span className={`px-3 py-1 text-[10px] font-black rounded-lg border uppercase tracking-wider ${getStatusStyle(item.status)}`}>
                                            {item.status}
                                        </span>
                                    )}
                                    <span className="text-[9px] text-slate-400 font-bold">{item.issue_date || "N/A"}</span>
                                </div>
                            </td>

                            {/* Reference */}
                            <td className="px-3 py-4 text-center">
                                {hasEditAccess ? (
                                    <button onClick={() => openEditModal(item, columns[0])} className="w-full py-2 px-3 rounded-xl text-[11px] font-bold text-slate-600 bg-slate-50 border border-slate-200 hover:border-blue-400 transition truncate max-w-[150px]">
                                        {item.staff_name || "---"}
                                    </button>
                                ) : (
                                    <div className="w-full py-2 px-3 rounded-xl text-[11px] font-bold text-slate-600 bg-slate-50 border border-slate-200 opacity-80 truncate max-w-[150px] mx-auto">
                                        {item.staff_name || "---"}
                                    </div>
                                )}
                            </td>

                            {/* Remarks */}
                            <td className="px-3 py-4 text-center">
                                {hasEditAccess ? (
                                    <button onClick={() => openEditModal(item, columns[2])} className="w-full py-2 px-3 rounded-xl text-[11px] font-medium text-slate-600 bg-white border border-slate-200 hover:border-blue-400 transition truncate max-w-[200px]">
                                        {item.remarks || <span className="text-gray-300 italic">No remarks</span>}
                                    </button>
                                ) : (
                                    <div className="w-full py-2 px-3 rounded-xl text-[11px] font-medium text-slate-600 bg-white border border-slate-200 opacity-80 truncate max-w-[200px] mx-auto">
                                        {item.remarks || "---"}
                                    </div>
                                )}
                            </td>

                            {/* Documents */}
                            <td className="px-3 py-4 text-center">
                                {(() => {
                                    let urls =[];
                                    try { urls = JSON.parse(item.doc_url || "[]"); } catch { urls = item.doc_url ? [item.doc_url] :[]; }
                                    return (
                                        <div className="flex flex-col items-center justify-center gap-1">
                                            {urls.length > 0 ? (
                                                <div className="flex gap-1">
                                                    {urls.map((u: string, i: number) => (
                                                        <button key={i} onClick={(e) => { e.preventDefault(); setPreviewUrl(u); }} className="text-[10px] bg-blue-50 text-blue-600 border border-blue-200 font-bold hover:bg-blue-600 hover:text-white px-2 py-1.5 rounded-lg transition flex items-center gap-1">
                                                            <Eye size={12}/> File {i+1}
                                                        </button>
                                                    ))}
                                                </div>
                                            ) : <span className="text-gray-300"><UploadCloud size={18}/></span>}
                                            
                                            {hasEditAccess && (
                                                <button onClick={(e) => { e.preventDefault(); openEditModal(item, columns[3]); }} className="text-[9px] text-slate-400 hover:text-blue-600 mt-1 font-bold underline">
                                                    {urls.length > 0 ? "+ Edit Files" : "Upload File"}
                                                </button>
                                            )}
                                        </div>
                                    );
                                })()}
                            </td>

                          </tr>
                        ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* --- SUPER LIGHTWEIGHT MOBILE CARD VIEW --- */}
            <div className="md:hidden flex flex-col gap-3">
                {dataList.map((item) => (
                    <div key={item.id} className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 relative">
                        {/* Header: Name & Status */}
                        <div className="flex justify-between items-start mb-3 pb-3 border-b border-slate-100">
                            <div>
                                <h3 className="font-black text-slate-800 text-sm uppercase">{item.name}</h3>
                                <p className="text-slate-500 font-mono text-[11px] font-bold mt-0.5">🛂 {item.passport_no}</p>
                            </div>
                            <div className="text-right flex flex-col items-end">
                                {hasEditAccess ? (
                                    <button onClick={() => openEditModal(item, columns[1])} className={`px-2 py-1 text-[9px] font-black rounded-md border uppercase tracking-wider ${getStatusStyle(item.status)}`}>
                                        {item.status} ✎
                                    </button>
                                ) : (
                                    <span className={`px-2 py-1 text-[9px] font-black rounded-md border uppercase tracking-wider ${getStatusStyle(item.status)}`}>
                                        {item.status}
                                    </span>
                                )}
                                <span className="text-[9px] text-slate-400 font-bold mt-1">{item.issue_date || "No Date"}</span>
                            </div>
                        </div>

                        {/* Middle: Reference & Remarks */}
                        <div className="grid grid-cols-2 gap-3 mb-3">
                            <div className="flex flex-col gap-1">
                                <label className="text-[9px] text-slate-400 uppercase font-bold">Reference</label>
                                {hasEditAccess ? (
                                    <button onClick={() => openEditModal(item, columns[0])} className="text-left bg-slate-50 border border-slate-200 p-2 rounded-lg text-[11px] font-bold text-slate-700 truncate">
                                        {item.staff_name || "---"}
                                    </button>
                                ) : (
                                    <div className="bg-slate-50 border border-slate-200 p-2 rounded-lg text-[11px] font-bold text-slate-700 truncate">{item.staff_name || "---"}</div>
                                )}
                            </div>
                            <div className="flex flex-col gap-1">
                                <label className="text-[9px] text-slate-400 uppercase font-bold">Documents</label>
                                {(() => {
                                    let urls = [];
                                    try { urls = JSON.parse(item.doc_url || "[]"); } catch { urls = item.doc_url ? [item.doc_url] :[]; }
                                    return (
                                        <div className="bg-slate-50 border border-slate-200 p-1.5 rounded-lg flex justify-center items-center gap-1 h-[34px]">
                                            {urls.length > 0 ? (
                                                urls.map((u: string, i: number) => (
                                                    <button key={i} onClick={(e) => { e.preventDefault(); setPreviewUrl(u); }} className="bg-blue-100 text-blue-600 p-1 rounded hover:bg-blue-600 hover:text-white transition">
                                                        <Eye size={12}/>
                                                    </button>
                                                ))
                                            ) : <span className="text-[9px] text-slate-400">No File</span>}
                                            {hasEditAccess && (
                                                <button onClick={(e) => { e.preventDefault(); openEditModal(item, columns[3]); }} className="bg-slate-200 text-slate-600 p-1 rounded hover:bg-slate-300 transition ml-1">
                                                    <Paperclip size={12}/>
                                                </button>
                                            )}
                                        </div>
                                    );
                                })()}
                            </div>
                        </div>

                        {/* Bottom: Remarks */}
                        <div className="flex flex-col gap-1">
                            <label className="text-[9px] text-slate-400 uppercase font-bold">Remarks / Note</label>
                            {hasEditAccess ? (
                                <button onClick={() => openEditModal(item, columns[2])} className="text-left bg-white border border-slate-200 p-2 rounded-lg text-[11px] text-slate-600 italic w-full">
                                    {item.remarks || "Tap to add a remark..."}
                                </button>
                            ) : (
                                <div className="bg-white border border-slate-200 p-2 rounded-lg text-[11px] text-slate-600 italic">{item.remarks || "No remarks."}</div>
                            )}
                        </div>
                    </div>
                ))}
            </div>

            {/* Pagination */}
            <div className="flex justify-between items-center mt-6">
                <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="bg-white border border-slate-300 text-slate-600 px-5 py-2.5 rounded-xl text-sm font-bold shadow-sm disabled:opacity-50">Previous</button>
                <span className="text-xs font-black text-slate-400 uppercase tracking-widest">Page {page + 1}</span>
                <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage(p => p + 1)} className="bg-slate-800 text-white px-8 py-2.5 rounded-xl text-sm font-bold shadow-md disabled:opacity-50 hover:bg-black transition">Next</button>
            </div>
          </>
        )}
      </div>

      {/* --- ADD MODAL --- */}
      {isAddModalOpen && hasEditAccess && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden">
             <div className="px-6 py-5 border-b flex justify-between items-center bg-slate-50">
                <h3 className="font-bold text-lg text-slate-800 flex items-center gap-2"><span className="text-blue-600">✈️</span> Add Client</h3>
                <button onClick={() => setIsAddModalOpen(false)} className="text-slate-400 hover:text-red-500 transition"><X size={20}/></button>
             </div>
             
             <div className="flex border-b">
                <button onClick={() => setAddTab("search")} className={`flex-1 py-3 text-sm font-bold transition ${addTab === "search" ? "text-blue-600 border-b-2 border-blue-600 bg-blue-50/50" : "text-slate-400 hover:bg-slate-50"}`}>Search DB</button>
                <button onClick={() => setAddTab("manual")} className={`flex-1 py-3 text-sm font-bold transition ${addTab === "manual" ? "text-blue-600 border-b-2 border-blue-600 bg-blue-50/50" : "text-slate-400 hover:bg-slate-50"}`}>Manual Add</button>
             </div>

             <div className="p-6">
                {addTab === "search" ? (
                    <div className="space-y-4">
                        <div className="relative">
                            <input type="text" placeholder="Passport No..." value={importSearch} onChange={(e) => setImportSearch(e.target.value.toUpperCase())} className="w-full border-2 border-slate-200 rounded-xl px-4 py-3.5 uppercase font-mono outline-none focus:border-blue-500 transition"/>
                            <button onClick={handleSearchPassport} className="absolute right-2 top-2 bg-blue-100 text-blue-700 p-2.5 rounded-lg hover:bg-blue-200 transition">{importLoading ? <Loader2 className="animate-spin" size={18}/> : <Search size={18}/>}</button>
                        </div>
                        {importResult && (
                            <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-xl text-center text-emerald-800">
                                <h2 className="text-lg font-black uppercase">{importResult.name}</h2>
                                <p className="font-mono font-bold mt-1">{importResult.passport_no}</p>
                            </div>
                        )}
                        <button disabled={!importResult} onClick={handleAddToFreeVisaList} className="w-full bg-blue-600 hover:bg-blue-700 text-white py-3.5 rounded-xl font-bold uppercase tracking-widest transition shadow-lg mt-2 disabled:opacity-50">Add to List</button>
                    </div>
                ) : (
                    <form onSubmit={handleManualAdd} className="space-y-4">
                        <input required type="text" value={manualData.name} onChange={(e) => setManualData({...manualData, name: e.target.value})} placeholder="Client Full Name *" className="w-full border-2 border-slate-200 rounded-xl px-4 py-3.5 outline-none uppercase focus:border-blue-500"/>
                        <input required type="text" value={manualData.passport_no} onChange={(e) => setManualData({...manualData, passport_no: e.target.value.toUpperCase()})} placeholder="Passport Number *" className="w-full border-2 border-slate-200 rounded-xl px-4 py-3.5 uppercase font-mono outline-none focus:border-blue-500"/>
                        <button disabled={manualLoading} type="submit" className="w-full bg-slate-800 text-white py-3.5 rounded-xl font-bold uppercase tracking-widest flex justify-center items-center gap-2 hover:bg-black transition shadow-lg mt-2">
                            {manualLoading ? <Loader2 className="animate-spin" size={18}/> : <Save size={18}/>} Save Manual Entry
                        </button>
                    </form>
                )}
             </div>
          </div>
        </div>
      )}

      {/* --- EDIT MODAL --- */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white w-full max-w-sm rounded-[2rem] shadow-2xl overflow-hidden">
            <div className="bg-blue-600 px-6 py-5 text-white flex justify-between items-center">
              <div><p className="text-[9px] opacity-80 uppercase font-bold tracking-widest">Updating Field</p><h3 className="font-bold text-lg">{fieldLabel}</h3></div>
              <button onClick={() => setIsEditModalOpen(false)} className="bg-white/20 w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/30 transition">✕</button>
            </div>
            
            <div className="p-6 bg-slate-50">
              {fieldType === 'select' ? (
                <div className="space-y-2">
                    {fieldOptions.map((opt) => (
                        <button key={opt} onClick={() => setEditValue(opt)} className={`w-full py-3.5 px-4 rounded-xl text-sm font-bold uppercase border transition-all flex justify-between items-center ${editValue === opt ? 'bg-blue-600 text-white border-blue-600 shadow-md' : 'bg-white text-slate-600 border-slate-200 hover:border-blue-300'}`}>
                            {opt} {editValue === opt && <CheckCircle size={18}/>}
                        </button>
                    ))}
                </div>
              ) : fieldType === 'file' ? (
                <div className="text-center">
                    <div className="border-2 border-dashed border-blue-300 bg-blue-50 rounded-xl p-6 mb-4">
                        <FileType size={42} className="mx-auto text-blue-600 mb-2"/>
                        <p className="text-sm font-bold text-blue-700 tracking-tight">Upload Documents</p>
                    </div>
                    <input type="file" ref={fileInputRef} multiple accept=".png,.jpg,.jpeg,.pdf,.docx,.doc" className="hidden" onChange={handleFileUpload}/>
                    <button onClick={() => fileInputRef.current?.click()} disabled={uploading} className="w-full bg-blue-600 text-white py-3.5 rounded-xl font-bold flex items-center justify-center gap-2 active:scale-95 transition-transform">
                       {uploading ? <Loader2 className="animate-spin" size={18}/> : <Paperclip size={18}/>}
                       {uploading ? "Uploading..." : "Select Files"}
                    </button>
                </div>
              ) : (
                 <input type="text" value={editValue} onChange={(e) => setEditValue(e.target.value)} className="w-full p-4 text-sm font-medium border border-slate-300 rounded-xl focus:border-blue-500 outline-none bg-white shadow-sm" placeholder={`Type ${fieldLabel}...`} autoFocus />
              )}

              {fieldType !== 'file' && (
                <button onClick={handleSaveUpdate} className="w-full mt-6 bg-slate-800 text-white py-4 rounded-xl font-bold text-sm uppercase tracking-widest shadow-lg hover:bg-black transition active:scale-95 flex items-center justify-center gap-2">
                    <Save size={18} /> Save Update
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PREVIEW MODAL */}
      {previewUrl && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/90 backdrop-blur-sm" onClick={() => setPreviewUrl(null)}>
            <div className="bg-white p-2 rounded-xl max-w-4xl max-h-[90vh] overflow-auto relative" onClick={e => e.stopPropagation()}>
                <button onClick={() => setPreviewUrl(null)} className="absolute top-2 right-2 bg-red-500 text-white w-8 h-8 rounded-full font-bold shadow-lg z-10 flex items-center justify-center">✕</button>
                {previewUrl.toLowerCase().endsWith('.pdf') || previewUrl.toLowerCase().endsWith('.docx') ? (
                    <iframe src={previewUrl} className="w-full h-[80vh] min-w-[300px] md:min-w-[600px] rounded-lg" title="Document Preview"></iframe>
                ) : (
                    <img src={previewUrl} alt="Preview" className="max-w-full h-auto rounded-lg shadow-2xl" />
                )}
            </div>
        </div>
      )}

    </div>
  );
}