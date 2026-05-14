// ফাইল পাথ: src/app/management/dashboard/settlement/money-return/page.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase"; 
import { Search, Plus, Save, X, Loader2, UploadCloud, Eye, User, Printer, CheckCircle } from "lucide-react";
import toast, { Toaster } from "react-hot-toast";
import { useCountry } from "@/context/CountryContext"; // 🚀 ১. গ্লোবাল দেশ ইম্পোর্ট

interface AfterKSAItem {
  id: number;
  passport_id: number | null;
  name: string;
  passport_no: string;
  staff_name: string;
  issue_by: string;     
  work_by: string;      
  money_back: string;   
  iqama_no: string;     
  work_update: string;  
  doc_url: string; 
  created_at: string;
}

const ITEMS_PER_PAGE = 10;

export default function MoneyReturnPage() {
  const router = useRouter();
  const { selectedCountry } = useCountry(); // 🚀 ২. টগলে সিলেক্ট করা দেশ
  
  const getBDTime = () => {
      const now = new Date();
      const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
      return new Date(utc + (3600000 * 6));
  };

  const[currentUser, setCurrentUser] = useState<any>(null); 
  const [dataList, setDataList] = useState<AfterKSAItem[]>([]);
  const[loading, setLoading] = useState(true);
  const[page, setPage] = useState(0);
  const[totalCount, setTotalCount] = useState(0);
  const [searchTerm, setSearchTerm] = useState("");

  const[kpiData, setKpiData] = useState({
      totalAmount: 0, totalPersons: 0, last30Amount: 0, last30Persons: 0
  });

  const[isAddModalOpen, setIsAddModalOpen] = useState(false);
  const[isEditModalOpen, setIsEditModalOpen] = useState(false);
  const[addTab, setAddTab] = useState<"search" | "manual">("search");
  
  const[importSearch, setImportSearch] = useState("");
  const[importResult, setImportResult] = useState<any>(null);
  const[importLoading, setImportLoading] = useState(false);

  const[manualData, setManualData] = useState({ name: "", passport_no: "" });
  const[manualLoading, setManualLoading] = useState(false);

  const[editingId, setEditingId] = useState<number | null>(null);
  const [editingField, setEditingField] = useState<keyof AfterKSAItem | "">("");
  const [editValue, setEditValue] = useState(""); 
  const[fieldLabel, setFieldLabel] = useState("");
  const [fieldType, setFieldType] = useState<any>("text");
  const[fieldOptions, setFieldOptions] = useState<string[]>([]);
  
  const[uploading, setUploading] = useState(false);
  
  const[previewUrl, setPreviewUrl] = useState<string | null>(null);
  const[printItem, setPrintItem] = useState<AfterKSAItem | null>(null);

  const isAdmin = currentUser?.role === "Admin";
  const isNaz25 = currentUser?.username === "Naz25";
  
  const canAdd = isAdmin || isNaz25; 
  const canEdit = isAdmin; 

  const columns =[
    { key: "work_by", label: "Trade", type: "select", options:["FOOD DELIVERY BIKE", "FOOD DELIVERY CAR", "OTHER WORKS"] },
    { key: "money_back", label: "Amount (BDT)", type: "number" },
    { key: "iqama_no", label: "Settlement By", type: "text", icon: User }, 
    { key: "work_update", label: "Remarks / Comments", type: "text" }, 
    { key: "doc_url", label: "Documents", type: "file" },
  ];

  // 🚀 ৩. শুধু সিলেক্টেড দেশের KPI হিসাব করবে
  const fetchKPIs = useCallback(async () => {
    const { data } = await supabase.from('after_ksa_list')
      .select('money_back, created_at')
      .eq('country', selectedCountry); // 🚀 ম্যাজিক ফিল্টার

    if(data) {
        let tAmount = 0, tPersons = 0, l30Amount = 0, l30Persons = 0;
        const now = getBDTime();
        const thirtyDaysAgo = new Date(now.getTime() - (30 * 24 * 60 * 60 * 1000));

        data.forEach(item => {
            const amt = parseFloat(item.money_back?.replace(/,/g, '') || "0");
            if(amt > 0) {
                tAmount += amt;
                tPersons++;
                const itemDate = new Date(item.created_at);
                if(itemDate >= thirtyDaysAgo) {
                    l30Amount += amt;
                    l30Persons++;
                }
            }
        });
        setKpiData({ totalAmount: tAmount, totalPersons: tPersons, last30Amount: l30Amount, last30Persons: l30Persons });
    }
  }, [selectedCountry]);

  // 🚀 ৪. শুধু সিলেক্টেড দেশের লিস্ট আনবে
  const fetchData = useCallback(async () => {
    setLoading(true);
    const from = page * ITEMS_PER_PAGE;
    const to = from + ITEMS_PER_PAGE - 1;

    let query = supabase.from('after_ksa_list')
      .select('*', { count: 'estimated' })
      .eq('country', selectedCountry); // 🚀 ম্যাজিক ফিল্টার

    if (searchTerm) query = query.or(`name.ilike.%${searchTerm}%,passport_no.ilike.%${searchTerm}%`);

    const { data, count, error } = await query.order('id', { ascending: false }).range(from, to);
    if (!error && data) {
      setDataList(data);
      setTotalCount(count || 0);
    }
    setLoading(false);
  }, [page, searchTerm, selectedCountry]);

  useEffect(() => {
    const user = JSON.parse(localStorage.getItem("currentUser") || "{}");
    if (!user) { router.push("/management/login"); return; }
    setCurrentUser(user);
    fetchData();
    fetchKPIs();

    window.onafterprint = () => setPrintItem(null);
    return () => { window.onafterprint = null; };
  }, [fetchData, fetchKPIs, router, selectedCountry]); // 🚀 দেশ পরিবর্তন হলে রিফ্রেশ হবে

  useEffect(() => {
      if(printItem) setTimeout(() => window.print(), 500);
  },[printItem]);

  // 🚀 ৫. শুধু ওই দেশের পাসপোর্ট খুঁজবে
  const handleSearchPassport = async () => {
    if (!importSearch) return;
    setImportLoading(true); setImportResult(null);
    const { data } = await supabase.from('passport_list')
      .select('id, name, passport_no, staff')
      .ilike('passport_no', `%${importSearch}%`)
      .eq('country', selectedCountry) // 🚀 শুধু ওই দেশের পাসপোর্ট
      .maybeSingle();
      
    if (data) setImportResult(data); 
    else toast.error(`Passport not found in ${selectedCountry}!`);
    setImportLoading(false);
  };

  // 🚀 ৬. ইনসার্ট করার সময় country সেভ হবে
  const handleAddToKsaList = async () => {
    if (!importResult) return;
    const { data: existing } = await supabase.from('after_ksa_list')
      .select('id')
      .ilike('passport_no', importResult.passport_no)
      .eq('country', selectedCountry) // 🚀 ফিল্টার
      .maybeSingle();
      
    if (existing) return toast.error("Passport is already in the list!");

    const { error } = await supabase.from('after_ksa_list').insert({
        passport_id: importResult.id, name: importResult.name, passport_no: importResult.passport_no,
        staff_name: importResult.staff || 'N/A', issue_by: '', iqama_no: '', work_update: '', work_by: '', money_back: '', doc_url: '',
        country: selectedCountry // 🚀 সেভ করার সময় দেশ যুক্ত করা হলো
    });
    if (!error) { setIsAddModalOpen(false); setImportResult(null); fetchData(); fetchKPIs(); toast.success("Added successfully!"); } else toast.error(error.message);
  };

  // 🚀 ৭. ম্যানুয়াল এন্ট্রিতেও country সেভ হবে
  const handleManualAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualLoading(true);
    const { data: existing } = await supabase.from('after_ksa_list')
      .select('id')
      .ilike('passport_no', manualData.passport_no.trim())
      .eq('country', selectedCountry) // 🚀 ফিল্টার
      .maybeSingle();
      
    if (existing) { toast.error("Passport is already in the list!"); setManualLoading(false); return; }

    const { error } = await supabase.from('after_ksa_list').insert({
        passport_id: null, name: manualData.name.toUpperCase(), passport_no: manualData.passport_no.toUpperCase().trim(),
        staff_name: currentUser?.name || "Admin", issue_by: '', iqama_no: '', work_update: '', work_by: '', money_back: '', doc_url: '',
        country: selectedCountry // 🚀 সেভ করার সময় দেশ যুক্ত করা হলো
    });
    if (!error) { setIsAddModalOpen(false); setManualData({ name: "", passport_no: "" }); fetchData(); fetchKPIs(); toast.success("Added successfully!"); } else toast.error(error.message);
    setManualLoading(false);
  };

  const openEditModal = (item: AfterKSAItem, col: any) => {
    if (!canEdit) {
        toast.error("You don't have permission to edit.");
        return;
    }
    setEditingId(item.id); setEditingField(col.key); setFieldLabel(col.label); setFieldType(col.type);
    setFieldOptions(col.options || []);
    setEditValue(String(item[col.key as keyof AfterKSAItem] || ""));
    setIsEditModalOpen(true);
  };

  // ========================================================
  // 🚀 THE MAGIC: AUTO-SYNC REFUND TO P&L DASHBOARD
  // ========================================================
  const handleSaveUpdate = async (e?: any) => {
    if (e) e.preventDefault();
    if (!editingId || !editingField) return;
    
    let updatePayload: any = {[editingField]: editValue };

    if (editingField === 'money_back' || editingField === 'iqama_no') {
        const bdDate = getBDTime();
        const formattedDate = `${bdDate.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })} at ${bdDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })}`;
        updatePayload.issue_by = formattedDate;
    }
    
    const updatedList = dataList.map(item => item.id === editingId ? { ...item, ...updatePayload } : item);
    setDataList(updatedList); 
    setIsEditModalOpen(false);
    
    // ১. মানি রিটার্ন পেজে সেভ করা হলো
    await supabase.from('after_ksa_list').update(updatePayload).eq('id', editingId);

    // ২. 🚀 অটোমেটিক Costing & Profit আপডেট লজিক
    if (editingField === 'money_back') {
        const currentItem = dataList.find(i => i.id === editingId);
        const refundAmt = parseFloat(editValue.replace(/,/g, '')) || 0;

        if (currentItem && currentItem.passport_id) {
            // ডাটাবেসে এই পাসপোর্টের Costing ডাটা আছে কিনা চেক করা
            const { data: costData } = await supabase.from('passport_costs').select('*').eq('passport_id', currentItem.passport_id).maybeSingle();
            
            if (costData) {
                // নতুন করে Total Cost হিসাব করা (আগের সব খরচ + নতুন রিফান্ড)
                const newTotalCost = 
                    (costData.medical_cost || 0) + (costData.takamol_cost || 0) + 
                    (costData.mofa_police_bmet_cost || 0) + (costData.work_visa_cost || 0) + 
                    (costData.visa_processing_cost || 0) + (costData.ticket_cost || 0) + 
                    (costData.job_arrangement_cost || 0) + (costData.staff_commission || 0) + 
                    refundAmt + (costData.other_costs || 0);

                // কাস্টমারের কাছ থেকে রিসিভ করা মোট টাকা আনা
                const { data: passData } = await supabase.from('passport_list').select('paid').eq('id', currentItem.passport_id).maybeSingle();
                const paidAmount = parseFloat(passData?.paid || 0);
                
                // নতুন নিট লাভ (New Profit) হিসাব করা
                const newGrossProfit = paidAmount - newTotalCost;

                // 🎯 সরাসরি Costing টেবিলে আপডেট করে দেওয়া
                await supabase.from('passport_costs').update({
                    kafeel_refund: refundAmt,
                    total_cost: newTotalCost,
                    gross_profit: newGrossProfit,
                    updated_at: new Date().toISOString() 
                }).eq('id', costData.id);
            }
        }
    }

    fetchKPIs();
    toast.success("Updated successfully and synced with Costing!");
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!event.target.files || event.target.files.length === 0 || !editingId) return;
    setUploading(true);
    const files = Array.from(event.target.files).slice(0, 4); 
    let currentUrls: string[] =[];
    
    const currentItem = dataList.find(i => i.id === editingId);
    if (currentItem?.doc_url) {
        try { currentUrls = JSON.parse(currentItem.doc_url); } catch { currentUrls =[currentItem.doc_url]; }
    }

    for (const file of files) {
        const cleanName = file.name.replace(/[^a-zA-Z0-9.\-_]/g, '');
        const fileName = `${editingId}_${Date.now()}_${cleanName}`;
        const { error: uploadError } = await supabase.storage.from('passport_docs').upload(`post_ksa/${fileName}`, file);
        if (!uploadError) {
            const { data: { publicUrl } } = supabase.storage.from('passport_docs').getPublicUrl(`post_ksa/${fileName}`);
            currentUrls.push(publicUrl);
        }
    }

    const finalJson = JSON.stringify(currentUrls);
    await supabase.from('after_ksa_list').update({ doc_url: finalJson }).eq('id', editingId);

    const updatedList = dataList.map(item => item.id === editingId ? { ...item, doc_url: finalJson } : item);
    setDataList(updatedList); 
    setIsEditModalOpen(false);
    toast.success("Files uploaded successfully!");
    setUploading(false);
  };

  if (!currentUser) return null; 

  return (
    <div className="w-full flex flex-col min-h-screen bg-[#F8FAFC] pb-20 font-sans text-slate-800">
      <Toaster position="top-center" />
      <div className="print:hidden">
          <div className="bg-white shadow-sm border-b sticky top-0 z-30 px-4 py-4 mb-6">
            <div className="max-w-[1400px] mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
              <div>
                {/* 🚀 ৮. হেডারে দেশ শো করানো হলো */}
                <h1 className="text-xl md:text-2xl font-black tracking-tight text-slate-900 flex items-center gap-2">
                    <span className="text-emerald-500 text-2xl">💸</span> Client Refund Tracker <span className="text-blue-600 text-lg">({selectedCountry})</span>
                </h1>
                <p className="text-xs text-slate-500 font-bold mt-1 uppercase tracking-widest">Manage Settlements & Money Returns</p>
              </div>
              <div className="flex w-full md:w-auto gap-3">
                <div className="relative w-full md:w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                  <input type="text" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Search Passport/Name..." className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-emerald-500 font-medium" />
                </div>
                {canAdd && (
                    <button onClick={() => { setIsAddModalOpen(true); setAddTab("search"); setImportResult(null); }} className="flex items-center justify-center gap-2 bg-slate-800 hover:bg-slate-900 text-white px-5 py-2.5 rounded-xl text-sm font-bold shadow-md transition active:scale-95 whitespace-nowrap">
                    <Plus size={18} /> <span>Add Client</span>
                    </button>
                )}
              </div>
            </div>
          </div>

          <div className="max-w-[1400px] mx-auto w-full px-4 mb-8 grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-gradient-to-br from-emerald-500 to-teal-600 p-6 rounded-3xl shadow-lg text-white relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-32 h-32 bg-white opacity-10 rounded-full -mr-10 -mt-10"></div>
                  <p className="font-bold text-emerald-100 uppercase text-xs tracking-widest mb-1">Total Refunded ({selectedCountry})</p>
                  <h3 className="text-4xl font-black">{kpiData.totalAmount.toLocaleString()} BDT</h3>
                  <div className="mt-4 bg-black/20 w-max px-4 py-1.5 rounded-full flex items-center gap-2">
                      <User size={14} /> <span className="text-sm font-bold">{kpiData.totalPersons} Clients Processed</span>
                  </div>
              </div>
              <div className="bg-gradient-to-br from-blue-500 to-indigo-600 p-6 rounded-3xl shadow-lg text-white relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-32 h-32 bg-white opacity-10 rounded-full -mr-10 -mt-10"></div>
                  <p className="font-bold text-blue-100 uppercase text-xs tracking-widest mb-1">Last 30 Days Refunded</p>
                  <h3 className="text-4xl font-black">{kpiData.last30Amount.toLocaleString()} BDT</h3>
                  <div className="mt-4 bg-black/20 w-max px-4 py-1.5 rounded-full flex items-center gap-2">
                      <User size={14} /> <span className="text-sm font-bold">{kpiData.last30Persons} Clients Processed</span>
                  </div>
              </div>
          </div>

          <div className="max-w-[1400px] mx-auto w-full px-4">
            {loading ? (
               <div className="flex flex-col items-center justify-center h-64 text-slate-400"><Loader2 className="animate-spin mb-2" size={32} /></div>
            ) : (
              <>
                <div className="hidden md:block bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm whitespace-nowrap">
                      <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200 uppercase text-[10px] tracking-widest">
                        <tr>
                          <th className="px-5 py-4 w-10 text-center">SL</th>
                          <th className="px-5 py-4 min-w-[200px]">Client Details</th>
                          <th className="px-5 py-4 text-center">Status & Date</th>
                          {columns.map((col) => <th key={col.key} className={`px-5 py-4 ${col.key === 'money_back' ? 'text-right' : 'text-center'}`}>{col.label}</th>)}
                          <th className="px-5 py-4 text-center">Voucher</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {dataList.length === 0 ? (
                            <tr><td colSpan={8} className="text-center py-10 text-slate-400">No records found for {selectedCountry}.</td></tr>
                        ) : dataList.map((item, index) => {
                          const amt = parseFloat(item.money_back?.replace(/,/g, '') || "0");
                          const isRefunded = amt > 0;

                          return (
                          <tr key={item.id} className="hover:bg-slate-50 transition duration-150">
                            <td className="px-5 py-4 text-center text-slate-400 font-mono text-xs">{(page * ITEMS_PER_PAGE) + index + 1}</td>
                            <td className="px-5 py-4">
                              <div className="flex flex-col">
                                <span className="font-black text-slate-800 text-sm uppercase">{item.name}</span>
                                <div className="flex items-center gap-2 mt-1">
                                    <span className="bg-slate-100 text-slate-600 px-2 py-0.5 rounded text-[10px] font-mono font-bold tracking-wider">{item.passport_no}</span>
                                    <span className="text-[10px] text-slate-400 font-bold uppercase">| {item.staff_name}</span>
                                </div>
                              </div>
                            </td>
                            
                            <td className="px-5 py-4 text-center">
                                <div className="flex flex-col items-center gap-1.5">
                                    <span className={`px-3 py-1 text-[9px] font-black rounded-full uppercase tracking-wider ${isRefunded ? 'bg-emerald-100 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-600 border border-red-100'}`}>
                                        {isRefunded ? '✓ Refunded' : 'Pending Refund'}
                                    </span>
                                    {item.issue_by && <span className="text-[9px] text-slate-400 font-bold">{item.issue_by}</span>}
                                </div>
                            </td>

                            {columns.map((col) => {
                               const val = item[col.key as keyof AfterKSAItem] as string;
                               let btnClass = "bg-white text-slate-600 border-slate-200 hover:border-emerald-400";
                               
                               if (col.key === 'money_back') btnClass = val ? "bg-emerald-50 border-emerald-200 text-emerald-700 font-black text-base" : "bg-white";
                               if (col.key === 'doc_url') btnClass = val ? "bg-blue-50 border-blue-200" : "bg-slate-50 border-dashed border-slate-300";

                               if (col.key === 'doc_url') {
                                   let urls =[];
                                   try { urls = JSON.parse(val || "[]"); } catch { urls = val ? [val] :[]; }
                                   return (
                                      <td key={col.key} className="px-2 py-3 text-center">
                                          <div className={`w-full py-2 px-2 rounded-xl text-[11px] font-bold tracking-wide border max-w-[140px] mx-auto flex flex-col items-center justify-center gap-1 ${btnClass}`}>
                                              {urls.length > 0 ? (
                                                  urls.map((u: string, i: number) => (
                                                      <button key={i} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setPreviewUrl(u); }} className="text-[10px] text-blue-600 font-bold hover:text-white hover:bg-blue-500 bg-blue-100 px-3 py-1 rounded w-full flex items-center justify-center gap-1 transition-colors">
                                                          <Eye size={14}/> View {i+1}
                                                      </button>
                                                  ))
                                              ) : <span className="text-gray-400 mb-1"><UploadCloud size={18}/></span>}
                                              {canEdit && (
                                                  <button onClick={(e) => { e.preventDefault(); e.stopPropagation(); openEditModal(item, col); }} className="text-[10px] text-slate-500 hover:text-blue-600 mt-1 underline">
                                                      {urls.length > 0 ? "+ Add/Edit" : "Upload File"}
                                                  </button>
                                              )}
                                          </div>
                                      </td>
                                   )
                               }

                               return (
                                <td key={col.key} className={`px-2 py-3 ${col.key === 'money_back' ? 'text-right' : 'text-center'}`}>
                                  {canEdit ? (
                                      <button onClick={() => openEditModal(item, col)} className={`w-full py-2.5 px-3 rounded-xl text-[11px] font-bold tracking-wide transition-all border truncate max-w-[160px] shadow-sm ${btnClass}`}>
                                        {val ? (col.key === 'money_back' ? `${Number(val).toLocaleString()} ৳` : val) : <span className="text-gray-400">---</span>}
                                      </button>
                                  ) : (
                                      <div className={`w-full py-2.5 px-3 rounded-xl text-[11px] font-bold border truncate max-w-[160px] mx-auto flex items-center ${col.key === 'money_back' ? 'justify-end' : 'justify-center'} cursor-not-allowed opacity-80 ${btnClass}`}>
                                        {val ? (col.key === 'money_back' ? `${Number(val).toLocaleString()} ৳` : val) : <span className="text-gray-400">---</span>}
                                      </div>
                                  )}
                                </td>
                               );
                            })}
                            
                            <td className="px-5 py-4 text-center">
                                <button 
                                    onClick={() => setPrintItem(item)}
                                    disabled={!isRefunded}
                                    className={`p-2.5 rounded-xl transition shadow-sm ${isRefunded ? 'bg-indigo-50 text-indigo-600 hover:bg-indigo-600 hover:text-white' : 'bg-gray-100 text-gray-400 cursor-not-allowed'}`}
                                >
                                    <Printer size={18} />
                                </button>
                            </td>

                          </tr>
                        )})}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* MOBILE CARD VIEW */}
                <div className="md:hidden flex flex-col gap-4 mt-2">
                    {dataList.length === 0 ? (
                        <div className="text-center py-10 bg-white rounded-2xl border text-slate-400">No records found for {selectedCountry}.</div>
                    ) : dataList.map((item) => {
                        const amt = parseFloat(item.money_back?.replace(/,/g, '') || "0");
                        const isRefunded = amt > 0;

                        return (
                        <div key={item.id} className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 relative overflow-hidden">
                            <div className={`absolute top-0 left-0 w-1.5 h-full ${isRefunded ? 'bg-emerald-500' : 'bg-red-400'}`}></div>
                            
                            <div className="flex justify-between items-start border-b border-slate-100 pb-3 mb-3 pl-2">
                                <div>
                                    <h3 className="font-black text-slate-800 text-base uppercase">{item.name}</h3>
                                    <p className="text-slate-500 font-mono text-xs font-bold mt-1 tracking-widest">{item.passport_no}</p>
                                </div>
                                <span className={`px-2.5 py-1 text-[9px] font-black rounded-lg uppercase tracking-wider ${isRefunded ? 'bg-emerald-100 text-emerald-700' : 'bg-red-50 text-red-600'}`}>
                                    {isRefunded ? 'Refunded' : 'Pending'}
                                </span>
                            </div>

                            <div className="grid grid-cols-2 gap-3 pl-2">
                                {columns.map((col) => {
                                    const val = item[col.key as keyof AfterKSAItem] as string;
                                    let btnClass = "bg-slate-50 text-slate-600 border-slate-200";
                                    
                                    if (col.key === 'money_back') btnClass = val ? "bg-emerald-50 border-emerald-200 text-emerald-700 font-black text-sm" : "bg-slate-50";
                                    if (col.key === 'doc_url') btnClass = val ? "bg-blue-50 border-blue-200" : "bg-slate-50 border-dashed border-slate-300";

                                    if (col.key === 'doc_url') {
                                        let urls =[];
                                        try { urls = JSON.parse(val || "[]"); } catch { urls = val ? [val] :[]; }
                                        return (
                                            <div key={col.key} className="flex flex-col gap-1">
                                                <label className="text-[9px] text-slate-400 uppercase font-bold tracking-wider">{col.label}</label>
                                                <div className={`py-2 px-3 text-center rounded-xl text-[10px] font-bold border flex flex-col gap-1 ${btnClass}`}>
                                                    {urls.length > 0 ? (
                                                        urls.map((u: string, i: number) => (
                                                            <button key={i} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setPreviewUrl(u); }} className="text-[9px] text-blue-600 font-bold hover:text-white hover:bg-blue-500 bg-blue-100 px-2 py-1 rounded w-full flex items-center justify-center gap-1 transition-colors">
                                                                <Eye size={12}/> View {i+1}
                                                            </button>
                                                        ))
                                                    ) : <span className="text-gray-400 flex justify-center"><UploadCloud size={16}/></span>}
                                                    {canEdit && (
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
                                        {canEdit ? (
                                            <button onClick={() => openEditModal(item, col)} className={`py-2 px-3 text-center rounded-xl text-xs font-bold truncate transition-colors border hover:border-emerald-400 ${btnClass}`}>
                                                {val ? (col.key === 'money_back' ? `${Number(val).toLocaleString()} ৳` : val) : <span className="text-gray-400">---</span>}
                                            </button>
                                        ) : (
                                            <div className={`py-2 px-3 text-center rounded-xl text-xs font-bold truncate border flex items-center justify-center opacity-80 cursor-not-allowed ${btnClass}`}>
                                                {val ? (col.key === 'money_back' ? `${Number(val).toLocaleString()} ৳` : val) : <span className="text-gray-400">---</span>}
                                            </div>
                                        )}
                                    </div>
                                )})}
                            </div>

                            <div className="mt-4 pt-3 border-t border-slate-100 pl-2">
                                <button 
                                    onClick={() => setPrintItem(item)}
                                    disabled={!isRefunded}
                                    className={`w-full py-3 rounded-xl font-bold flex items-center justify-center gap-2 text-sm transition shadow-sm ${isRefunded ? 'bg-indigo-600 text-white hover:bg-indigo-700' : 'bg-gray-100 text-gray-400 cursor-not-allowed'}`}
                                >
                                    <Printer size={18} /> Print Voucher
                                </button>
                            </div>
                        </div>
                    )})}
                </div>

                <div className="flex justify-between items-center mt-6">
                    <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="bg-white border border-slate-300 text-slate-600 px-5 py-2.5 rounded-xl text-sm font-bold shadow-sm disabled:opacity-50">Previous</button>
                    <span className="text-xs font-black text-slate-400 uppercase tracking-widest">Page {page + 1}</span>
                    <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage(p => p + 1)} className="bg-slate-800 text-white px-8 py-2.5 rounded-xl text-sm font-bold shadow-md disabled:opacity-50 hover:bg-black transition">Next</button>
                </div>
              </>
            )}
          </div>

          {/* EDIT MODAL */}
          {isEditModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm animate-in fade-in">
              <div className="bg-white w-full max-w-sm rounded-[2rem] shadow-2xl overflow-hidden">
                <div className="bg-emerald-600 px-6 py-5 text-white flex justify-between items-center">
                  <div><p className="text-[9px] opacity-80 uppercase font-bold tracking-widest">Updating Field</p><h3 className="font-bold text-lg">{fieldLabel}</h3></div>
                  <button onClick={() => setIsEditModalOpen(false)} className="bg-white/20 w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/30 transition">✕</button>
                </div>
                
                <div className="p-6 bg-slate-50">
                  {fieldType === 'select' ? (
                    <div className="space-y-2">
                        {fieldOptions.map((opt) => (
                            <button key={opt} onClick={() => setEditValue(opt)} className={`w-full py-3 px-4 rounded-xl text-xs font-bold uppercase border transition-all flex justify-between items-center ${editValue === opt ? 'bg-emerald-600 text-white border-emerald-600 shadow-md' : 'bg-white text-slate-600 border-slate-200 hover:border-emerald-300'}`}>
                                {opt} {editValue === opt && <CheckCircle size={16}/>}
                            </button>
                        ))}
                        <button onClick={(e) => handleSaveUpdate(e)} className="w-full mt-6 bg-slate-800 text-white py-3.5 rounded-xl font-bold text-sm uppercase tracking-widest active:scale-95 transition-transform flex items-center justify-center gap-2 shadow-lg"><Save size={18} /> Save Update</button>
                    </div>
                  ) : fieldType === 'file' ? (
                    <div className="space-y-4">
                        <div className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 hover:border-emerald-500 transition-colors rounded-2xl p-8 bg-white relative">
                            {uploading ? (
                                <div className="flex flex-col items-center gap-3 text-slate-500">
                                    <Loader2 className="animate-spin text-emerald-500" size={32} />
                                    <span className="text-sm font-bold animate-pulse">Uploading files... please wait</span>
                                </div>
                            ) : (
                                <>
                                    <UploadCloud size={40} className="text-slate-400 mb-3" />
                                    <p className="text-sm font-bold text-slate-600 mb-1">Select PDF or Images</p>
                                    <p className="text-[10px] text-slate-400 mb-4 text-center">You can select up to 4 files at once.</p>
                                    <input type="file" multiple accept="image/jpeg, image/png, image/jpg, application/pdf" onChange={handleFileUpload} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
                                    <button className="bg-emerald-100 text-emerald-700 px-4 py-2 rounded-lg text-xs font-bold pointer-events-none">Browse Files</button>
                                </>
                            )}
                        </div>
                    </div>
                  ) : (
                    <>
                     <input type={fieldType === 'number' ? "number" : "text"} placeholder={`Enter ${fieldLabel}`} value={editValue} onChange={(e) => setEditValue(e.target.value)} className="w-full p-4 text-lg font-bold border border-slate-300 rounded-xl focus:border-emerald-500 outline-none text-center bg-white shadow-sm" autoFocus />
                     <button onClick={(e) => handleSaveUpdate(e)} className="w-full mt-6 bg-slate-800 text-white py-3.5 rounded-xl font-bold text-sm uppercase tracking-widest active:scale-95 transition-transform flex items-center justify-center gap-2 shadow-lg"><Save size={18} /> Save Update</button>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ADD / IMPORT MODAL */}
          {isAddModalOpen && canAdd && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
              <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden">
                 <div className="px-6 py-5 border-b flex justify-between items-center bg-slate-50">
                    <h3 className="font-bold text-lg text-slate-800 flex items-center gap-2"><span className="text-emerald-500">💸</span> Add to Return List ({selectedCountry})</h3>
                    <button onClick={() => setIsAddModalOpen(false)} className="text-slate-400 hover:text-red-500 transition"><X size={20}/></button>
                 </div>
                 <div className="flex border-b">
                    <button onClick={() => setAddTab("search")} className={`flex-1 py-3 text-sm font-bold transition ${addTab === "search" ? "text-emerald-600 border-b-2 border-emerald-600 bg-emerald-50/50" : "text-slate-400 hover:bg-slate-50"}`}>Search DB</button>
                    <button onClick={() => setAddTab("manual")} className={`flex-1 py-3 text-sm font-bold transition ${addTab === "manual" ? "text-emerald-600 border-b-2 border-emerald-600 bg-emerald-50/50" : "text-slate-400 hover:bg-slate-50"}`}>Manual Add</button>
                 </div>
                 <div className="p-6">
                    {addTab === "search" ? (
                        <div className="space-y-4">
                            <div className="relative">
                                <input type="text" placeholder="Passport No..." value={importSearch} onChange={(e) => setImportSearch(e.target.value.toUpperCase())} className="w-full border-2 p-3.5 rounded-xl uppercase font-mono outline-none focus:border-emerald-500 transition shadow-sm"/>
                                <button onClick={handleSearchPassport} className="absolute right-2 top-2 bg-emerald-100 text-emerald-700 p-2.5 rounded-lg hover:bg-emerald-200 transition">{importLoading ? <Loader2 className="animate-spin" size={18}/> : <Search size={18}/>}</button>
                            </div>
                            {importResult && <div className="bg-blue-50 p-4 rounded-xl text-sm font-bold border border-blue-200 text-blue-800 flex items-center gap-2"><CheckCircle size={16}/> {importResult.name} ({importResult.passport_no})</div>}
                            <button disabled={!importResult} onClick={handleAddToKsaList} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-3.5 rounded-xl font-bold uppercase tracking-widest disabled:opacity-50 transition shadow-lg mt-2">Import & Add</button>
                        </div>
                    ) : (
                        <form onSubmit={handleManualAdd} className="space-y-4">
                            <input required type="text" value={manualData.name} onChange={(e) => setManualData({...manualData, name: e.target.value})} placeholder="Client Name" className="w-full border-2 p-3.5 rounded-xl uppercase outline-none focus:border-emerald-500 shadow-sm"/>
                            <input required type="text" value={manualData.passport_no} onChange={(e) => setManualData({...manualData, passport_no: e.target.value.toUpperCase()})} placeholder="Passport Number" className="w-full border-2 p-3.5 rounded-xl uppercase font-mono outline-none focus:border-emerald-500 shadow-sm"/>
                            <button disabled={manualLoading} type="submit" className="w-full bg-slate-800 text-white py-3.5 rounded-xl font-bold uppercase tracking-widest flex justify-center items-center gap-2 hover:bg-black transition shadow-lg mt-2">
                                {manualLoading ? <Loader2 className="animate-spin" size={18}/> : <Save size={18}/>} Save Manual Entry
                            </button>
                        </form>
                    )}
                 </div>
              </div>
            </div>
          )}

          {/* PREVIEW MODAL */}
          {previewUrl && (
            <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/90 p-4" onClick={() => setPreviewUrl(null)}>
                <div className="relative w-full max-w-4xl h-[85vh] flex items-center justify-center flex-col" onClick={e => e.stopPropagation()}>
                    <button onClick={() => setPreviewUrl(null)} className="absolute -top-10 right-0 text-white hover:text-red-500 font-bold flex items-center gap-2 transition">
                        <X size={24}/> Close Preview
                    </button>
                    {previewUrl.toLowerCase().includes('.pdf') ? (
                        <iframe src={previewUrl} className="w-full h-full rounded-2xl bg-white shadow-2xl" />
                    ) : (
                        <img src={previewUrl} alt="Document Preview" className="max-w-full max-h-full object-contain rounded-2xl shadow-2xl" />
                    )}
                </div>
            </div>
          )}
      </div>

      {/* PRINT VIEW */}
      <div className="hidden print:flex justify-center items-center bg-white w-full min-h-screen">
          <div className="w-[800px] border-[10px] border-double border-indigo-50 rounded-3xl overflow-hidden relative shadow-2xl">
              <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 text-slate-100 font-black text-9xl uppercase -rotate-45 pointer-events-none whitespace-nowrap z-0 opacity-40">
                  REFUNDED
              </div>
              <div className="bg-gradient-to-r from-indigo-700 via-blue-600 to-indigo-700 text-white p-10 text-center relative z-10">
                  <h1 className="text-4xl font-black tracking-widest uppercase drop-shadow-md">Al Islah International</h1>
                  <p className="text-indigo-100 tracking-widest mt-2 font-bold text-sm bg-black/20 inline-block px-4 py-1 rounded-full">OFFICIAL REFUND VOUCHER ({selectedCountry})</p>
              </div>
              <div className="p-12 relative z-10 bg-white/90">
                  <div className="flex justify-between items-end border-b-2 border-slate-200 pb-6 mb-8">
                      <div>
                          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Voucher Number</p>
                          <p className="text-2xl font-black font-mono text-indigo-600">RV-{printItem?.id || "0000"}</p>
                      </div>
                      <div className="text-right">
                          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Date & Time of Refund</p>
                          <p className="text-sm font-bold text-slate-800 bg-slate-100 px-3 py-1 rounded-md">{printItem?.issue_by || getBDTime().toLocaleDateString()}</p>
                      </div>
                  </div>
                  <div className="grid grid-cols-2 gap-y-8 mb-10">
                      <div>
                          <span className="font-bold text-slate-400 uppercase text-[10px] tracking-widest block mb-1">Client Name</span>
                          <span className="font-black text-xl uppercase text-slate-800">{printItem?.name}</span>
                      </div>
                      <div>
                          <span className="font-bold text-slate-400 uppercase text-[10px] tracking-widest block mb-1">Passport Number</span>
                          <span className="font-black text-xl font-mono text-slate-800">{printItem?.passport_no}</span>
                      </div>
                      <div>
                          <span className="font-bold text-slate-400 uppercase text-[10px] tracking-widest block mb-1">Trade Category</span>
                          <span className="font-bold text-slate-700">{printItem?.work_by || "N/A"}</span>
                      </div>
                      <div>
                          <span className="font-bold text-slate-400 uppercase text-[10px] tracking-widest block mb-1">Payment Processed By</span>
                          <span className="font-bold uppercase text-slate-700">{printItem?.iqama_no || "N/A"}</span>
                      </div>
                      <div className="col-span-2 bg-slate-50 p-4 rounded-xl border border-slate-200">
                          <span className="font-bold text-slate-400 uppercase text-[10px] tracking-widest block mb-1">Remarks / Note</span>
                          <span className="font-medium text-slate-700 italic">{printItem?.work_update || "No additional remarks added for this transaction."}</span>
                      </div>
                  </div>
                  <div className="bg-gradient-to-r from-emerald-50 to-teal-50 border-2 border-emerald-200 rounded-2xl p-8 text-center mb-16 shadow-inner">
                      <p className="text-[11px] font-black text-emerald-600 uppercase tracking-widest mb-2">Total Amount Refunded</p>
                      <h2 className="text-5xl font-black text-emerald-700 drop-shadow-sm">{Number(printItem?.money_back?.replace(/,/g, '') || 0).toLocaleString()} <span className="text-2xl text-emerald-600/70">BDT</span></h2>
                  </div>
                  <div className="flex justify-between items-end pt-10 px-4">
                      <div className="text-center w-56">
                          <div className="border-t-2 border-slate-300 pt-3 font-black text-xs uppercase tracking-widest text-slate-600">Client Signature</div>
                          <p className="text-[9px] font-bold text-slate-400 mt-1 uppercase">I have received the amount</p>
                      </div>
                      <div className="text-center w-56">
                          <div className="border-t-2 border-slate-800 pt-3 font-black text-xs uppercase tracking-widest text-slate-800">Authorized Signature</div>
                          <p className="text-[10px] font-bold text-slate-500 mt-1 uppercase">{printItem?.iqama_no}</p>
                      </div>
                  </div>
              </div>
          </div>
      </div>

    </div>
  );
}