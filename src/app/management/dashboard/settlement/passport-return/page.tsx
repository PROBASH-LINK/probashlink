// ফাইল পাথ: src/app/management/dashboard/settlement/passport-return/page.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {loadVerifiedProfile} from '@/lib/security/browser-session';
import { supabase } from "@/lib/supabase";
import { Search, Plus, Save, X, Loader2, CheckCircle, User, Wallet, FileText, Phone, Users } from "lucide-react";
import { logActivity } from "@/lib/activityLogger";
import toast from "react-hot-toast";
import { Toaster } from "@/components/theme/ThemedToaster";
import { useCountry } from "@/context/CountryContext"; // 🚀 ১. গ্লোবাল দেশ ইম্পোর্ট

// --- Types Definition ---
interface PassportReturnItem {
  id: number;
  passport_id: number | null;
  name: string;
  passport_no: string;
  staff_name: string;
  mofa_status: string;
  mofa_fee: string;
  return_by: string;
  return_person_name: string;
  return_person_phone: string;
  return_person_relation: string;
  return_date: string; // Auto Date & Time
  remarks: string;     // Remarks / Comments
}

const ITEMS_PER_PAGE = 10;

export default function PassportReturnPage() {
  const router = useRouter();
  const { selectedCountry } = useCountry(); // 🚀 ২. টগলে সিলেক্ট করা দেশ

  // === Bangladesh Time Helper (GMT+6) ===
  const getBDTime = () => {
      const now = new Date();
      const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
      return new Date(utc + (3600000 * 6));
  };

  const[currentUser, setCurrentUser] = useState<{role: string; username: string; name: string} | null>(null);
  const [dataList, setDataList] = useState<PassportReturnItem[]>([]);
  const [loading, setLoading] = useState(true);
  const[page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [searchTerm, setSearchTerm] = useState("");

  // KPI States
  const[kpiData, setKpiData] = useState({ totalFee: 0, totalPassports: 0 });

  // Modals State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addTab, setAddTab] = useState<"search" | "manual">("search");
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  // Import State
  const [importSearch, setImportSearch] = useState("");
  const [importResult, setImportResult] = useState<{id: number; name: string; passport_no: string; staff: string | null} | null>(null);
  const [importLoading, setImportLoading] = useState(false);

  // Manual Add State
  const [manualData, setManualData] = useState({ name: "", passport_no: "" });
  const[manualLoading, setManualLoading] = useState(false);

  // Edit State
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingField, setEditingField] = useState<keyof PassportReturnItem | "">("");
  const[editValue, setEditValue] = useState("");
  const [fieldLabel, setFieldLabel] = useState("");
  const [fieldType, setFieldType] = useState<"text" | "select" | "number">("text");
  const [fieldOptions, setFieldOptions] = useState<string[]>([]);

  // === Access & Permission Logic ===
  const allowedUsers = ["Naz25"];
  const hasEditAccess = currentUser?.role === "Admin" || allowedUsers.includes(currentUser?.username ?? "");

  // --- Configuration ---
  const columns: {key: keyof PassportReturnItem; label: string; type: "text" | "select" | "number"; options?: string[]; icon: typeof CheckCircle}[] =[
    { key: "mofa_status", label: "Mofa Status", type: "select", options:["YES", "NO"], icon: CheckCircle },
    { key: "mofa_fee", label: "Mofa Fee (BDT)", type: "number", icon: Wallet },
    { key: "return_by", label: "Return By (Staff)", type: "text", icon: User },
    { key: "return_person_name", label: "Receiver Name", type: "text", icon: User },
    { key: "return_person_phone", label: "Receiver Phone", type: "text", icon: Phone },
    { key: "return_person_relation", label: "Relation", type: "text", icon: Users },
    { key: "remarks", label: "Remarks / Comments", type: "text", icon: FileText },
  ];

  // --- 🚀 ৩. Fetch KPI Data with Country Filter ---
  const fetchKPIs = useCallback(async () => {
    const { data } = await supabase.from('passport_return_list')
        .select('mofa_fee')
        .eq('country', selectedCountry); // 🚀 Magic Filter!

    if (data) {
        let tFee = 0;
        data.forEach(item => {
            const fee = parseFloat(item.mofa_fee?.replace(/,/g, '') || "0");
            if (fee > 0) tFee += fee;
        });
        setKpiData({ totalFee: tFee, totalPassports: data.length });
    }
  }, [selectedCountry]);

  // --- 🚀 ৪. Fetch Main Data with Country Filter ---
  const fetchData = useCallback(async () => {
    setLoading(true);
    const from = page * ITEMS_PER_PAGE;
    const to = from + ITEMS_PER_PAGE - 1;

    let query = supabase.from('passport_return_list')
        .select('*', { count: 'estimated' })
        .eq('country', selectedCountry); // 🚀 Magic Filter!

    if (searchTerm) {
      query = query.or(`name.ilike.%${searchTerm}%,passport_no.ilike.%${searchTerm}%`);
    }

    const { data, count, error } = await query.order('id', { ascending: false }).range(from, to);

    if (!error && data) {
      setDataList(data);
      setTotalCount(count || 0);
    }
    setLoading(false);
  }, [page, searchTerm, selectedCountry]); // 🚀 দেশ পরিবর্তন হলে রিফ্রেশ হবে

  useEffect(() => {
    const controller = new AbortController();
    loadVerifiedProfile('management', {signal: controller.signal}).then(user => {
      if (controller.signal.aborted) return;
      setCurrentUser(user);
      void fetchData();
      void fetchKPIs();
    }).catch(() => { if (!controller.signal.aborted) router.push('/management/login'); });
    return () => controller.abort();
  }, [fetchData, fetchKPIs, router]);

  // --- Search & Add Logic ---
  const handleSearchPassport = async () => {
    if (!importSearch) return;
    setImportLoading(true); setImportResult(null);

    // 🚀 ৫. সার্চ করার সময় শুধু ওই দেশের পাসপোর্ট খুঁজবে
    const { data } = await supabase.from('passport_list')
        .select('id, name, passport_no, staff')
        .ilike('passport_no', `%${importSearch}%`)
        .eq('country', selectedCountry) // 🚀 ফিল্টার
        .maybeSingle();

    if (data) setImportResult(data);
    else toast.error(`Passport not found in ${selectedCountry}!`);
    setImportLoading(false);
  };

  const handleAddToReturnList = async () => {
    if (!importResult) return;

    const { data: existing } = await supabase.from('passport_return_list')
        .select('id')
        .ilike('passport_no', importResult.passport_no)
        .eq('country', selectedCountry)
        .maybeSingle();

    if (existing) { toast.error("This passport is already in the return list!"); return; }

    const { error } = await supabase.from('passport_return_list').insert({
        passport_id: importResult.id, name: importResult.name, passport_no: importResult.passport_no,
        staff_name: importResult.staff || 'N/A', mofa_status: 'NO', mofa_fee: '0', return_by: '', return_date: '', remarks: '',
        country: selectedCountry // 🚀 ৬. সেভ করার সময় দেশ যুক্ত করা হলো
    });

    if (!error) {
        await logActivity('ADD', 'Passport Return', `Added ${importResult.name} to return list (${selectedCountry})`);
        setIsAddModalOpen(false); setImportResult(null); setImportSearch(""); fetchData(); fetchKPIs();
        toast.success("Added Successfully!");
    }
    else toast.error("Error: " + error.message);
  };

  const handleManualAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualLoading(true);

    const { data: existing } = await supabase.from('passport_return_list')
        .select('id')
        .ilike('passport_no', manualData.passport_no.trim())
        .eq('country', selectedCountry)
        .maybeSingle();

    if (existing) { toast.error("This passport is already in the return list!"); setManualLoading(false); return; }

    const { error } = await supabase.from('passport_return_list').insert({
        passport_id: null, name: manualData.name.toUpperCase(), passport_no: manualData.passport_no.toUpperCase().trim(),
        staff_name: currentUser?.name || "Admin", mofa_status: 'NO', mofa_fee: '0', return_by: '', return_date: '', remarks: '',
        country: selectedCountry // 🚀 ৭. ম্যানুয়াল সেভের সময় দেশ যুক্ত করা হলো
    });

    if (!error) {
        await logActivity('ADD', 'Passport Return', `Manually added ${manualData.name} to return list (${selectedCountry})`);
        setIsAddModalOpen(false); setManualData({ name: "", passport_no: "" }); fetchData(); fetchKPIs();
        toast.success("Added Successfully!");
    }
    else toast.error("Error: " + error.message);
    setManualLoading(false);
  };

  // --- Edit Logic & Auto Date Time ---
  const openEditModal = (item: PassportReturnItem, col: (typeof columns)[number]) => {
    if (!hasEditAccess) return;
    setEditingId(item.id); setEditingField(col.key); setFieldLabel(col.label); setFieldType(col.type);
    setFieldOptions(col.options ||[]); setEditValue(String(item[col.key as keyof PassportReturnItem] || ""));
    setIsEditModalOpen(true);
  };

  const handleSaveUpdate = async (e?: React.SyntheticEvent) => {
    if(e) e.preventDefault();
    if (!editingId || !editingField) return;

    const updatePayload: Partial<PassportReturnItem> = { [editingField]: editValue };

    // === AUTO DATE & TIME LOGIC ===
    if (['return_by', 'return_person_name', 'return_person_phone'].includes(editingField) && editValue.trim() !== "") {
        const bdDate = getBDTime();
        const formattedDate = `${bdDate.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })} at ${bdDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })}`;
        updatePayload.return_date = formattedDate;
    }

    const updatedList = dataList.map(item => item.id === editingId ? { ...item, ...updatePayload } : item);
    setDataList(updatedList);
    setIsEditModalOpen(false);

    await supabase.from('passport_return_list').update(updatePayload).eq('id', editingId);

    if(editingField === 'mofa_fee') fetchKPIs();
    toast.success("Updated successfully!");
  };

  if (!currentUser) return null;

  return (
    <div className="w-full flex flex-col min-h-screen bg-surface-f8fafc pb-20 font-sans text-ink-slate-800">
      <Toaster position="top-center" />
      {/* --- Header --- */}
      <div className="bg-surface-white shadow-sm border-b sticky top-0 z-30 px-4 py-4 mb-6">
        <div className="max-w-[1400px] mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
          <div>
            <h1 className="text-xl md:text-2xl font-black tracking-tight text-ink-slate-900 flex items-center gap-2">
                <span className="text-ink-blue-700 text-2xl">📘</span> Passport Return System <span className="text-ink-blue-700 text-lg">({selectedCountry})</span>
            </h1>
            <p className="text-xs text-ink-slate-500 font-bold mt-1 uppercase tracking-widest">Manage Handover & Document Release</p>
          </div>

          <div className="flex w-full md:w-auto gap-3">
            <div className="relative w-full md:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-slate-600" size={16} />
              <input type="text" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Search Passport..." className="w-full pl-10 pr-4 py-2.5 bg-surface-slate-50 border border-line-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500 font-medium" />
            </div>

            {hasEditAccess && (
                <button onClick={() => { setIsAddModalOpen(true); setAddTab("search"); setImportResult(null); }} className="flex items-center justify-center gap-2 bg-slate-800 hover:bg-black text-white px-5 py-2.5 rounded-xl text-sm font-bold shadow-md transition active:scale-95 whitespace-nowrap">
                <Plus size={18} /> <span>Add Passport</span>
                </button>
            )}
          </div>
        </div>
      </div>

      {/* --- KPI Cards (Total Mofa Fee & Total Passports) --- */}
      <div className="max-w-[1400px] mx-auto w-full px-4 mb-8 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-gradient-to-br from-action-blue-600 to-indigo-700 p-6 rounded-3xl shadow-lg text-white relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-surface-white opacity-10 rounded-full -mr-10 -mt-10"></div>
              <p className="font-bold text-blue-200 uppercase text-xs tracking-widest mb-1">Total Passports in Return List ({selectedCountry})</p>
              <h3 className="text-4xl font-black">{kpiData.totalPassports} <span className="text-xl font-bold text-blue-200">Passports</span></h3>
          </div>
          <div className="bg-gradient-to-br from-action-emerald-500 to-action-teal-600 p-6 rounded-3xl shadow-lg text-white relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-surface-white opacity-10 rounded-full -mr-10 -mt-10"></div>
              <p className="font-bold text-emerald-100 uppercase text-xs tracking-widest mb-1">Total Collected MOFA Fee</p>
              <h3 className="text-4xl font-black">{kpiData.totalFee.toLocaleString()} <span className="text-xl font-bold text-emerald-200">BDT</span></h3>
          </div>
      </div>

      {/* --- Main Content --- */}
      <div className="max-w-[1400px] mx-auto w-full px-4">
        {loading ? (
           <div className="flex flex-col items-center justify-center h-64 text-ink-slate-600"><Loader2 className="animate-spin mb-2" size={32} /></div>
        ) : (
          <>
            {/* --- DESKTOP TABLE --- */}
            <div className="hidden md:block bg-surface-white rounded-2xl shadow-sm border border-line-slate-200 overflow-hidden">
              <div className="overflow-x-auto pb-4">
                <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead className="bg-surface-slate-50 text-ink-slate-500 font-bold border-b border-line-slate-200 uppercase text-xs print:text-[10px] tracking-widest">
                    <tr>
                      <th className="px-5 py-4 w-10 text-center">SL</th>
                      <th className="px-5 py-4 min-w-[200px]">Client Details</th>
                      <th className="px-5 py-4 text-center">Return Date</th>
                      {columns.map((col) => <th key={col.key} className="px-5 py-4 text-center">{col.label}</th>)}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-slate-100">
                    {dataList.length === 0 ? (
                        <tr><td colSpan={10} className="text-center py-10 text-ink-slate-600 font-bold">No data found for {selectedCountry}.</td></tr>
                    ) : (
                        dataList.map((item, index) => (
                        <tr key={item.id} className="hover:bg-surface-slate-50 transition duration-150">
                            <td className="px-5 py-4 text-center text-ink-slate-600 font-mono text-xs">{(page * ITEMS_PER_PAGE) + index + 1}</td>

                            <td className="px-5 py-4">
                              <div className="flex flex-col">
                                  <span className="font-black text-ink-slate-800 text-sm uppercase">{item.name}</span>
                                  <div className="flex items-center gap-2 mt-1">
                                      <span className="bg-surface-slate-100 text-ink-slate-600 px-2 py-0.5 rounded text-xs print:text-[10px] font-mono font-bold tracking-wider">{item.passport_no}</span>
                                      <span className="text-xs print:text-[10px] text-ink-slate-600 font-bold uppercase">| {item.staff_name}</span>
                                  </div>
                              </div>
                            </td>

                            <td className="px-5 py-4 text-center">
                                <span className={`text-xs print:text-[10px] font-bold px-3 py-1 rounded-full ${item.return_date ? 'bg-surface-blue-50 text-ink-blue-700 border border-line-blue-200' : 'text-ink-slate-600 border border-dashed border-line-slate-300'}`}>
                                    {item.return_date || "Pending Return"}
                                </span>
                            </td>

                            {columns.map((col) => {
                                const val = item[col.key as keyof PassportReturnItem] as string;

                                let btnClass = "bg-surface-white text-ink-slate-600 border-line-slate-200 hover:border-blue-400";
                                if (col.key === 'mofa_status' && val === 'YES') btnClass = "bg-surface-emerald-50 border-line-emerald-200 text-ink-emerald-700 font-black";
                                if (col.key === 'mofa_status' && val === 'NO') btnClass = "bg-surface-red-50 border-line-red-200 text-ink-red-600 font-black";
                                if (col.key === 'mofa_fee' && val && val !== '0') btnClass = "bg-surface-blue-50 border-line-blue-200 text-ink-blue-700 font-black";

                                return (
                                <td key={col.key} className="px-2 py-3 text-center">
                                    {hasEditAccess ? (
                                        <button onClick={() => openEditModal(item, col)} className={`w-full py-2.5 px-3 rounded-xl text-xs print:text-[11px] font-bold tracking-wide transition-all border truncate max-w-[150px] shadow-sm ${btnClass}`}>
                                            {val ? (col.key === 'mofa_fee' ? `${val} ৳` : val) : <span className="text-ink-gray-600">---</span>}
                                        </button>
                                    ) : (
                                        <div className={`w-full py-2.5 px-3 rounded-xl text-xs print:text-[11px] font-bold border truncate max-w-[150px] mx-auto opacity-80 cursor-not-allowed ${btnClass}`}>
                                            {val ? (col.key === 'mofa_fee' ? `${val} ৳` : val) : <span className="text-ink-gray-600">---</span>}
                                        </div>
                                    )}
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

            {/* --- MOBILE CARD VIEW (Responsive) --- */}
            <div className="md:hidden flex flex-col gap-4 mt-2">
                {dataList.length === 0 ? (
                    <div className="text-center py-10 bg-surface-white rounded-2xl border text-ink-slate-600">No records found for {selectedCountry}.</div>
                ) : dataList.map((item) => (
                    <div key={item.id} className="bg-surface-white rounded-2xl p-5 shadow-sm border border-line-slate-200 relative overflow-hidden">
                        <div className={`absolute top-0 left-0 w-1.5 h-full ${item.return_date ? 'bg-blue-500' : 'bg-surface-slate-300'}`}></div>

                        <div className="flex justify-between items-start border-b border-line-slate-100 pb-3 mb-3 pl-2">
                            <div>
                                <h3 className="font-black text-ink-slate-800 text-base uppercase">{item.name}</h3>
                                <p className="text-ink-slate-500 font-mono text-xs font-bold mt-1 tracking-widest">{item.passport_no}</p>
                            </div>
                            <div className="text-right">
                                <span className={`px-2.5 py-1 text-xs print:text-[9px] font-black rounded-lg uppercase tracking-wider ${item.mofa_status === 'YES' ? 'bg-surface-emerald-100 text-ink-emerald-700' : 'bg-surface-red-50 text-ink-red-600'}`}>
                                    MOFA: {item.mofa_status}
                                </span>
                                <p className="text-xs print:text-[9px] text-ink-slate-600 font-bold mt-1.5">{item.return_date || 'Pending Return'}</p>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 pl-2">
                            {columns.map((col) => {
                                const val = item[col.key as keyof PassportReturnItem] as string;

                                let btnClass = "bg-surface-slate-50 text-ink-slate-600 border-line-slate-200 hover:border-blue-400";
                                if (col.key === 'mofa_status' && val === 'YES') btnClass = "bg-surface-emerald-50 border-line-emerald-200 text-ink-emerald-700 font-black";
                                if (col.key === 'mofa_status' && val === 'NO') btnClass = "bg-surface-red-50 border-line-red-200 text-ink-red-600 font-black";
                                if (col.key === 'mofa_fee' && val && val !== '0') btnClass = "bg-surface-blue-50 border-line-blue-200 text-ink-blue-700 font-black";

                                return (
                                <div key={col.key} className="flex flex-col gap-1">
                                    <label className="text-xs print:text-[9px] text-ink-slate-600 uppercase font-bold tracking-wider">{col.label}</label>
                                    {hasEditAccess ? (
                                        <button onClick={() => openEditModal(item, col)} className={`py-2.5 px-3 text-center rounded-xl text-xs print:text-[11px] font-bold truncate transition-colors border ${btnClass}`}>
                                            {val ? (col.key === 'mofa_fee' ? `${val} ৳` : val) : <span className="text-ink-gray-600">---</span>}
                                        </button>
                                    ) : (
                                        <div className={`py-2.5 px-3 text-center rounded-xl text-xs print:text-[11px] font-bold truncate border flex items-center justify-center opacity-80 ${btnClass}`}>
                                            {val ? (col.key === 'mofa_fee' ? `${val} ৳` : val) : <span className="text-ink-gray-600">---</span>}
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
                <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="bg-surface-white border border-line-slate-300 text-ink-slate-600 px-5 py-2.5 rounded-xl text-sm font-bold shadow-sm disabled:opacity-50">Previous</button>
                <span className="text-xs font-black text-ink-slate-600 uppercase tracking-widest">Page {page + 1}</span>
                <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage(p => p + 1)} className="bg-slate-800 text-white px-8 py-2.5 rounded-xl text-sm font-bold shadow-md disabled:opacity-50 hover:bg-black transition">Next</button>
            </div>
          </>
        )}
      </div>

      {/* --- ADD MODAL (Tabs: Search & Manual) --- */}
      {isAddModalOpen && hasEditAccess && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-surface-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden">
             <div className="px-6 py-5 border-b flex justify-between items-center bg-surface-slate-50">
                <h3 className="font-bold text-lg text-ink-slate-800 flex items-center gap-2"><span className="text-ink-blue-700">📘</span> Add to Return List ({selectedCountry})</h3>
                <button onClick={() => setIsAddModalOpen(false)} className="text-ink-slate-600 hover:text-ink-red-500 transition"><X size={20}/></button>
             </div>

             <div className="flex border-b">
                <button onClick={() => setAddTab("search")} className={`flex-1 py-3 text-sm font-bold transition ${addTab === "search" ? "text-ink-blue-600 border-b-2 border-blue-600 bg-surface-blue-50/50" : "text-ink-slate-600 hover:bg-surface-slate-50"}`}>Search DB</button>
                <button onClick={() => setAddTab("manual")} className={`flex-1 py-3 text-sm font-bold transition ${addTab === "manual" ? "text-ink-blue-600 border-b-2 border-blue-600 bg-surface-blue-50/50" : "text-ink-slate-600 hover:bg-surface-slate-50"}`}>Manual Add</button>
             </div>

             <div className="p-6">
                {addTab === "search" && (
                    <div className="space-y-4">
                        <div className="relative">
                            <input type="text" placeholder="Passport No..." value={importSearch} onChange={(e) => setImportSearch(e.target.value.toUpperCase())} className="w-full border-2 border-line-slate-200 rounded-xl px-4 py-3.5 uppercase font-mono outline-none focus:border-blue-500 transition shadow-sm"/>
                            <button onClick={handleSearchPassport} className="absolute right-2 top-2 bg-surface-blue-100 text-ink-blue-700 p-2.5 rounded-lg hover:bg-surface-blue-200 transition">{importLoading ? <Loader2 className="animate-spin" size={18}/> : <Search size={18}/>}</button>
                        </div>
                        {importResult && (
                            <div className="bg-surface-emerald-50 border border-line-emerald-200 p-4 rounded-xl text-center text-ink-emerald-800">
                                <h2 className="text-lg font-black uppercase">{importResult.name}</h2>
                                <p className="font-mono font-bold mt-1">{importResult.passport_no}</p>
                            </div>
                        )}
                        <button disabled={!importResult} onClick={handleAddToReturnList} className="w-full bg-action-blue-600 hover:bg-blue-700 text-white py-3.5 rounded-xl font-bold uppercase tracking-widest transition shadow-lg mt-2 disabled:opacity-50">Add to List</button>
                    </div>
                )}

                {addTab === "manual" && (
                    <form onSubmit={handleManualAdd} className="space-y-4">
                        <input required type="text" value={manualData.name} onChange={(e) => setManualData({...manualData, name: e.target.value})} placeholder="Client Full Name *" className="w-full border-2 border-line-slate-200 rounded-xl px-4 py-3.5 outline-none uppercase focus:border-blue-500 shadow-sm"/>
                        <input required type="text" value={manualData.passport_no} onChange={(e) => setManualData({...manualData, passport_no: e.target.value.toUpperCase()})} placeholder="Passport Number *" className="w-full border-2 border-line-slate-200 rounded-xl px-4 py-3.5 uppercase font-mono outline-none focus:border-blue-500 shadow-sm"/>
                        <button disabled={manualLoading} type="submit" className="w-full bg-slate-800 text-white py-3.5 rounded-xl font-bold uppercase tracking-widest flex justify-center items-center gap-2 hover:bg-black transition shadow-lg mt-2">
                            {manualLoading ? <Loader2 className="animate-spin" size={18}/> : <Save size={18}/>} Save Old Client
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
          <div className="bg-surface-white w-full max-w-sm rounded-[2rem] shadow-2xl overflow-hidden">
            <div className="bg-action-blue-600 px-6 py-5 text-white flex justify-between items-center">
              <div><p className="text-xs print:text-[9px] opacity-80 uppercase font-bold tracking-widest">Updating Field</p><h3 className="font-bold text-lg">{fieldLabel}</h3></div>
              <button onClick={() => setIsEditModalOpen(false)} className="bg-white/20 w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/30 transition">✕</button>
            </div>

            <div className="p-6 bg-surface-slate-50">
              {fieldType === 'select' ? (
                <div className="space-y-2">
                    {fieldOptions.map((opt) => (
                        <button key={opt} onClick={() => setEditValue(opt)} className={`w-full py-3.5 px-4 rounded-xl text-sm font-bold uppercase border transition-all flex justify-between items-center ${editValue === opt ? 'bg-action-blue-600 text-white border-blue-600 shadow-md' : 'bg-surface-white text-ink-slate-600 border-line-slate-200 hover:border-line-blue-300'}`}>
                            {opt} {editValue === opt && <CheckCircle size={18}/>}
                        </button>
                    ))}
                </div>
              ) : (
                 <input type={fieldType === 'number' ? "number" : "text"} value={editValue} onChange={(e) => setEditValue(e.target.value)} className="w-full p-4 text-lg font-bold border border-line-slate-300 rounded-xl focus:border-blue-500 outline-none text-center bg-surface-white shadow-sm" placeholder={`Enter ${fieldLabel}`} autoFocus />
              )}

              <button onClick={handleSaveUpdate} className="w-full mt-6 bg-slate-800 text-white py-4 rounded-xl font-bold text-sm uppercase tracking-widest shadow-lg hover:bg-black transition active:scale-95 flex items-center justify-center gap-2">
                <Save size={18} /> Save Update
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
