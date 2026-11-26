"use client";
import {loadVerifiedProfile} from "@/lib/security/browser-session";
import {legacyDocumentMaxBytes} from '@/lib/documents/legacy-reference';
import PassportScanPreview from '@/components/passports/PassportScanPreview';
import { derivePassportBalance } from '@/lib/finance/passport-balance';
import { isApprovedDestination } from '@/lib/countries/approved-destinations';

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Search, Plus, Eye, FileText, Loader2, UploadCloud, X, Save } from "lucide-react";
import toast from "react-hot-toast";
import { Toaster } from "@/components/theme/ThemedToaster";

const ITEMS_PER_PAGE = 10;

export default function AgentPassportsPage() {
  const router = useRouter();

  const [passports, setPassports] = useState<{id:number;unique_id:string;name:string;passport_no:string;country:string;category:string;status:string;amount:number;paid:number;due:number;date:string;passport_scan:string}[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<{name:string;username?:string}|null>(null);
  const [searchTerm, setSearchTerm] = useState("");

  const [page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);

  // 🚀 Work Categories Data
  const [categoriesList, setCategoriesList] = useState<{id:number;country:string;trade:string;rate:string|number}[]>([]);

  // View Scan Modal States
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [selectedScan, setSelectedScan] = useState<string | null>(null);

  // Add New Candidate Modal States
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
      name: "",
      passport_no: "",
      country: "",
      category: ""
  });
  const [passportFile, setPassportFile] = useState<File | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      const user = await loadVerifiedProfile("agent", {signal:controller.signal});
      const {data,error} = await supabase.from('work_categories').select('*').abortSignal(controller.signal);
      if(error) throw error;
      return {user,data:data ?? []};
    };
    load().then(({user,data}) => {
      if(controller.signal.aborted) return;
      setCurrentUser(user); setCategoriesList(data);
      // Preselect only an owner-approved destination (26 Nov 2026); other stored rows stay untouched.
      if(data.length) setFormData(prev=>({...prev,country:data.find(row=>isApprovedDestination(row.country))?.country ?? '',category:''}));
    }).catch(() => {if(!controller.signal.aborted) router.replace('/agent/login');});
    return () => controller.abort();
  }, [router]);

  const fetchPassports = useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);

    const from = page * ITEMS_PER_PAGE;
    const to = from + ITEMS_PER_PAGE - 1;

    let query = supabase
      .from("passport_list")
      .select("id, unique_id, name, passport_no, country, category, status, amount, paid, due, date, passport_scan", { count: "estimated" })
      .eq("staff", currentUser.username || currentUser.name);

    if (searchTerm) {
      query = query.or(`name.ilike.%${searchTerm}%,passport_no.ilike.%${searchTerm}%`);
    }

    const { data, count, error } = await query
      .order("id", { ascending: false })
      .range(from, to);

    if (!error) {
      setPassports(data || []);
      setTotalCount(count || 0);
    }
    setLoading(false);
  }, [page, searchTerm, currentUser]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchPassports();
    }, 400);
    return () => clearTimeout(timer);
  }, [fetchPassports]);

  const handleViewScan = async (scanUrl: string) => {
    if (!scanUrl) {
        toast.error("কোনো স্ক্যান কপি আপলোড করা হয়নি!");
        return;
    }
    setSelectedScan(scanUrl);
    setIsViewModalOpen(true);
  };

  // 🚀 ডাইনামিক ফিল্টারিং
  // Only owner-approved destinations are offered for new submissions; stored rows are not changed.
  const uniqueCountries = Array.from(new Set(categoriesList.map(c => c.country).filter(isApprovedDestination)));
  const availableTrades = categoriesList.filter(c => c.country === formData.country);
  const selectedTradeObj = availableTrades.find(t => t.trade === formData.category);
  const displayRate = selectedTradeObj ? selectedTradeObj.rate : "0";

  // Handle Candidate Submission
  const handleSubmitCandidate = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!currentUser || !formData.name || !formData.passport_no || !formData.country || !formData.category || !passportFile) {
          toast.error("অনুগ্রহ করে সব তথ্য দিন এবং পাসপোর্ট ফাইল আপলোড করুন!");
          return;
      }

      setIsSubmitting(true);
      try {
          if (passportFile.size > legacyDocumentMaxBytes) throw Error('ফাইলের আকার সর্বোচ্চ ৪ MB হতে হবে।');
          const body = new FormData();
          body.set('file', passportFile);
          body.set('name', formData.name);
          body.set('passportNumber', formData.passport_no);
          body.set('country', formData.country);
          body.set('category', formData.category);
          const response = await fetch('/api/agent/passport-drafts', {
              method: 'POST', credentials: 'same-origin', cache: 'no-store', body,
          });
          const result = await response.json().catch(() => null);
          if (!response.ok || !result?.success) {
              const messages: Record<string, string> = {
                  SIGN_IN_REQUIRED: 'আবার সাইন ইন করে চেষ্টা করুন।',
                  DOCUMENT_RECORD_CONFLICT: 'এই পাসপোর্টের রেকর্ড আগে থেকেই আছে।',
                  DOCUMENT_FORMAT_INVALID: 'সঠিক PDF, JPG বা PNG ফাইল দিন।',
                  LEGACY_DOCUMENT_SETUP_PENDING: 'নিরাপদ ফাইল ব্যবস্থার সেটআপ এখনো সম্পূর্ণ হয়নি।',
                  LEGACY_DOCUMENT_BUCKET_NOT_PRIVATE: 'পাসপোর্ট ফাইল আপলোড এখনো চালু হয়নি।',
              };
              throw Error(messages[result?.error] || 'রেকর্ড সংরক্ষণ নিশ্চিত হয়নি। আবার চেষ্টা করার আগে তালিকা দেখুন।');
          }

          toast.success("সফলভাবে নতুন ক্যান্ডিডেট যোগ করা হয়েছে!");
          setIsAddModalOpen(false);
          setFormData({ name: "", passport_no: "", country: uniqueCountries[0] || "", category: "" });
          setPassportFile(null);
          fetchPassports();

      } catch (error: unknown) {
          toast.error(error instanceof Error ? error.message : "কোনো একটি সমস্যা হয়েছে, আবার চেষ্টা করুন।");
      } finally {
          setIsSubmitting(false);
      }
  };

  const getStatusBadge = (status: string) => {
    const s = status?.toLowerCase() || "";
    if (s.includes("visa issued") || s.includes("delivered") || s.includes("ticket") || s.includes("flown")) return "bg-surface-green-100 text-ink-green-700 border-line-green-200";
    if (s.includes("medical") || s.includes("takamol") || s.includes("mofa") || s.includes("training")) return "bg-surface-purple-100 text-ink-purple-700 border-line-purple-200";
    if (s.includes("visa requested") || s.includes("processing")) return "bg-surface-orange-100 text-ink-orange-700 border-line-orange-200";
    return "bg-surface-blue-100 text-ink-blue-700 border-line-blue-200";
  };

  return (
    <div className="min-h-screen bg-surface-f8fafc pb-20 font-sans">
      <Toaster position="top-center" />

      {/* Header Section */}
      <div className="bg-surface-white shadow-sm border-b sticky top-0 z-20 px-4 py-5">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
          <div>
            <p className="text-ink-gray-600 text-xs print:text-[10px] uppercase font-bold tracking-widest mb-1">My Candidates</p>
            <h1 className="text-xl md:text-2xl font-black text-ink-gray-800 flex items-center gap-2">
              Passport List
              <span className="bg-surface-blue-100 text-ink-blue-700 px-2.5 py-0.5 rounded-full text-xs">{totalCount}</span>
            </h1>
          </div>

          <div className="flex flex-col sm:flex-row w-full md:w-auto gap-3">
            <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-gray-600" size={16} />
                <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => {setSearchTerm(e.target.value); setPage(0);}}
                    placeholder="Search name or passport..."
                    className="w-full pl-9 pr-4 py-2.5 bg-surface-gray-50 border border-line-gray-200 rounded-xl text-sm font-medium outline-none focus:bg-surface-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all"
                />
            </div>

            <button
                onClick={() => setIsAddModalOpen(true)}
                className="w-full sm:w-auto bg-action-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl text-sm font-bold shadow-lg shadow-blue-600/20 active:scale-95 transition flex items-center justify-center gap-2 whitespace-nowrap"
            >
                <Plus size={18} /> Send Passport
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto w-full px-4 mt-6">

        {loading && passports.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-ink-blue-700">
                <Loader2 className="animate-spin w-8 h-8 mb-4" />
                <p className="font-bold uppercase tracking-widest text-xs text-ink-gray-600">Loading Candidates...</p>
            </div>
        ) : passports.length === 0 ? (
            <div className="bg-surface-white rounded-3xl border border-dashed border-line-gray-300 p-12 text-center flex flex-col items-center justify-center">
                <div className="w-20 h-20 bg-surface-gray-50 rounded-full flex items-center justify-center mb-4">
                    <FileText className="w-8 h-8 text-gray-300" />
                </div>
                <h3 className="text-lg font-black text-ink-gray-800 uppercase mb-1">No Passports Found</h3>
                <p className="text-sm text-ink-gray-500 font-medium max-w-md">You haven&apos;t submitted any candidates yet, or no records match your search criteria.</p>
                <button onClick={() => setIsAddModalOpen(true)} className="mt-6 bg-surface-blue-50 text-ink-blue-700 font-bold px-6 py-3 rounded-xl border border-line-blue-100 hover:bg-surface-blue-100 transition flex items-center gap-2">
                    <Plus size={18}/> Submit First Candidate
                </button>
            </div>
        ) : (
          <>
            {/* 💻 DESKTOP TABLE VIEW */}
            <div className="hidden md:block bg-surface-white rounded-2xl shadow-sm border border-line-gray-100 overflow-hidden">
                <table className="w-full text-left text-sm whitespace-nowrap">
                    <thead className="bg-surface-slate-50 text-ink-slate-500 font-bold border-b border-line-gray-100 text-xs print:text-[10px] uppercase tracking-wider">
                        <tr>
                            <th className="px-6 py-4">Client Details</th>
                            <th className="px-6 py-4">Country & Trade</th>
                            <th className="px-6 py-4 text-center">Current Status</th>
                            <th className="px-6 py-4 text-center">Financials</th>
                            <th className="px-6 py-4 text-center">Scan</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-line-gray-50">
                        {passports.map((item) => {
                            const { amount, paid, receivable: due } = derivePassportBalance(item);

                            return (
                                <tr key={item.id} className="hover:bg-surface-blue-50/30 transition">
                                    <td className="px-6 py-4">
                                        <div className="flex flex-col">
                                            <span className="font-extrabold text-ink-slate-800 uppercase text-sm">{item.name}</span>
                                            <span className="text-xs print:text-[11px] text-ink-slate-500 font-mono font-semibold flex items-center gap-1 mt-0.5">
                                                🛂 {item.passport_no}
                                            </span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex flex-col">
                                            <span className="font-bold text-ink-indigo-600 uppercase text-xs">{item.country}</span>
                                            <span className="text-xs print:text-[10px] text-ink-slate-600 font-bold uppercase mt-0.5">{item.category}</span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        <span className={`px-3 py-1.5 rounded-full text-xs print:text-[10px] font-black uppercase tracking-wider border shadow-sm inline-flex ${getStatusBadge(item.status)}`}>
                                            {item.status || "Pending"}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex flex-col gap-1 w-full max-w-[140px] mx-auto bg-surface-slate-50 p-2 rounded-lg border border-line-slate-100">
                                            <div className="flex justify-between items-center text-xs print:text-[10px] font-black uppercase">
                                                <span className="text-ink-slate-600">Paid:</span>
                                                <span className="text-ink-emerald-700">{paid?.toLocaleString() ?? '—'} ৳</span>
                                            </div>
                                            <div className="flex justify-between items-center text-xs print:text-[10px] font-black uppercase border-t border-line-slate-200/60 pt-1">
                                                <span className="text-ink-slate-600">Due:</span>
                                                <span className={(due ?? 0) > 0 ? "text-ink-red-500" : "text-ink-slate-600"}>{(due ?? 0) > 0 ? `${due?.toLocaleString()} ৳` : due === null ? '—' : '0 ৳'}</span>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        <button
                                            onClick={() => handleViewScan(item.passport_scan)}
                                            className="w-8 h-8 mx-auto flex items-center justify-center bg-surface-blue-50 text-ink-blue-700 border border-line-blue-100 rounded-full hover:bg-action-blue-600 hover:text-white transition shadow-sm"
                                            title="View Passport Scan"
                                        >
                                            <Eye size={14} />
                                        </button>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
                <div className="flex justify-between items-center bg-surface-slate-50 p-4 border-t border-line-gray-100">
                    <span className="text-xs print:text-[10px] font-bold text-ink-slate-600 uppercase tracking-widest">Page {page + 1}</span>
                    <div className="flex gap-2">
                        <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="px-4 py-1.5 bg-surface-white border border-line-gray-200 rounded-xl text-xs font-bold disabled:opacity-50 transition hover:bg-surface-gray-50 active:scale-95">Previous</button>
                        <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage(p => p + 1)} className="px-4 py-1.5 bg-slate-800 text-white rounded-xl text-xs font-bold disabled:opacity-50 transition hover:bg-slate-900 active:scale-95">Next Page</button>
                    </div>
                </div>
            </div>

            {/* 📱 MOBILE VIEW (CARDS) */}
            <div className="md:hidden space-y-4">
                {passports.map((item) => {
                    const { amount, paid, receivable: due } = derivePassportBalance(item);

                    return (
                        <div key={item.id} className="bg-surface-white p-5 rounded-[1.5rem] shadow-sm border border-line-gray-100 relative">
                            <div className="absolute top-4 right-4">
                                <span className={`px-2.5 py-1 rounded-lg text-xs print:text-[9px] font-black uppercase border ${getStatusBadge(item.status)}`}>
                                    {item.status || "Pending"}
                                </span>
                            </div>

                            <div className="pr-20 mb-4">
                                <p className="text-xs print:text-[9px] font-bold text-ink-indigo-500 uppercase tracking-widest mb-1">{item.country}</p>
                                <h3 className="font-black text-ink-slate-800 uppercase text-[17px] leading-tight">{item.name}</h3>
                                <p className="text-ink-slate-500 font-mono font-bold text-xs mt-1 bg-surface-slate-50 inline-block px-2 py-0.5 rounded border border-line-slate-100">
                                    🛂 {item.passport_no}
                                </p>
                            </div>

                            <div className="mt-4 p-3.5 bg-surface-slate-50 rounded-2xl border border-line-slate-100 flex justify-between items-center">
                                <div>
                                    <p className="text-xs print:text-[9px] font-bold text-ink-slate-600 uppercase tracking-widest mb-0.5">Paid Amount</p>
                                    <p className="text-sm font-black text-ink-emerald-700">{paid?.toLocaleString() ?? '—'} ৳</p>
                                </div>
                                <div className="text-right">
                                    <p className="text-xs print:text-[9px] font-bold text-ink-slate-600 uppercase tracking-widest mb-0.5">Due Balance</p>
                                    <p className={`text-sm font-black ${(due ?? 0) > 0 ? "text-ink-red-500" : "text-ink-slate-600"}`}>
                                        {(due ?? 0) > 0 ? `${due?.toLocaleString()} ৳` : due === null ? '—' : '0 ৳'}
                                    </p>
                                </div>
                            </div>

                            <div className="mt-4">
                                <button
                                    onClick={() => handleViewScan(item.passport_scan)}
                                    className="w-full py-3.5 bg-surface-blue-50 text-ink-blue-700 rounded-xl text-xs font-black uppercase tracking-wider active:scale-[0.98] transition border border-line-blue-100 flex justify-center items-center gap-2"
                                >
                                    <Eye size={16} /> View Passport Copy
                                </button>
                            </div>
                        </div>
                    );
                })}

                <div className="flex justify-between items-center bg-surface-white p-4 rounded-2xl border border-line-gray-100 shadow-sm mt-2">
                    <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="px-5 py-2.5 bg-surface-slate-50 border border-line-slate-200 rounded-xl text-xs font-bold disabled:opacity-50 active:scale-95 transition">Prev</button>
                    <span className="text-xs print:text-[10px] font-bold text-ink-slate-600 uppercase tracking-widest">Page {page + 1}</span>
                    <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage(p => p + 1)} className="px-5 py-2.5 bg-slate-800 text-white rounded-xl text-xs font-bold disabled:opacity-50 active:scale-95 transition">Next</button>
                </div>
            </div>
          </>
        )}
      </div>

      {/* 🚀 ADD NEW CANDIDATE MODAL */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="bg-surface-white w-full max-w-md rounded-[2rem] shadow-2xl overflow-hidden scale-in-95 border border-line-gray-100 flex flex-col max-h-[90vh]">
            <div className="bg-slate-900 p-5 flex justify-between items-center text-white shrink-0">
                <div>
                    <h3 className="font-black text-lg">Send New Passport</h3>
                    <p className="text-xs print:text-[10px] text-ink-gray-400 uppercase tracking-widest mt-0.5">Agent Submission</p>
                </div>
                <button onClick={() => setIsAddModalOpen(false)} className="w-8 h-8 flex items-center justify-center bg-white/10 rounded-full hover:bg-action-red-500 hover:text-white transition"><X size={16}/></button>
            </div>

            <form onSubmit={handleSubmitCandidate} className="p-6 overflow-y-auto space-y-4">

                <div>
                    <label className="text-xs print:text-[11px] font-bold text-ink-slate-500 uppercase tracking-widest ml-1 mb-1 block">Candidate Name <span className="text-ink-red-700">*</span></label>
                    <input
                        required
                        type="text"
                        value={formData.name}
                        onChange={e => setFormData({...formData, name: e.target.value})}
                        className="w-full px-4 py-3 rounded-xl bg-surface-slate-50 border border-line-slate-200 focus:border-blue-500 focus:bg-surface-white focus:ring-4 focus:ring-blue-500/10 outline-none transition-all font-semibold text-ink-slate-800"
                        placeholder="e.g. Md. Hasan"
                    />
                </div>

                <div>
                    <label className="text-xs print:text-[11px] font-bold text-ink-slate-500 uppercase tracking-widest ml-1 mb-1 block">Passport Number <span className="text-ink-red-700">*</span></label>
                    <input
                        required
                        type="text"
                        value={formData.passport_no}
                        onChange={e => setFormData({...formData, passport_no: e.target.value})}
                        className="w-full px-4 py-3 rounded-xl bg-surface-slate-50 border border-line-slate-200 focus:border-blue-500 focus:bg-surface-white focus:ring-4 focus:ring-blue-500/10 outline-none transition-all font-mono font-bold text-ink-slate-800 uppercase"
                        placeholder="A00000000"
                    />
                </div>

                <div className="grid grid-cols-2 gap-4">
                    {/* 🚀 Dynamic Country Dropdown */}
                    <div>
                        <label className="text-xs print:text-[11px] font-bold text-ink-slate-500 uppercase tracking-widest ml-1 mb-1 block">Country <span className="text-ink-red-700">*</span></label>
                        <select
                            required
                            value={formData.country}
                            onChange={e => setFormData({...formData, country: e.target.value, category: ""})}
                            className="w-full px-4 py-3 rounded-xl bg-surface-slate-50 border border-line-slate-200 focus:border-blue-500 focus:bg-surface-white focus:ring-4 focus:ring-blue-500/10 outline-none transition-all font-semibold text-ink-slate-800 appearance-none"
                        >
                            <option value="">Select Country</option>
                            {uniqueCountries.map((c, i) => <option key={i} value={c}>{c}</option>)}
                        </select>
                    </div>
                    {/* 🚀 Dynamic Trade Dropdown */}
                    <div>
                        <label className="text-xs print:text-[11px] font-bold text-ink-slate-500 uppercase tracking-widest ml-1 mb-1 block">Trade / Category <span className="text-ink-red-700">*</span></label>
                        <select
                            required
                            value={formData.category}
                            onChange={e => setFormData({...formData, category: e.target.value})}
                            className="w-full px-4 py-3 rounded-xl bg-surface-slate-50 border border-line-slate-200 focus:border-blue-500 focus:bg-surface-white focus:ring-4 focus:ring-blue-500/10 outline-none transition-all font-semibold text-ink-slate-800 appearance-none"
                        >
                            <option value="">Select Trade</option>
                            {availableTrades.map((t, i) => <option key={i} value={t.trade}>{t.trade}</option>)}
                        </select>
                    </div>
                </div>

                {/* 🚀 Show Package Rate Dynamically */}
                {formData.category && (
                    <div className="bg-surface-blue-50 border border-line-blue-100 rounded-xl p-3 flex justify-between items-center">
                        <span className="text-xs print:text-[10px] font-bold text-ink-blue-700 uppercase tracking-widest">Package Rate:</span>
                        <span className="font-mono font-black text-ink-blue-700">{displayRate} ৳</span>
                    </div>
                )}

                <div>
                    <label className="text-xs print:text-[11px] font-bold text-ink-slate-500 uppercase tracking-widest ml-1 mb-1 block">Passport Scan Copy (PDF/JPG/PNG, up to 4 MB) <span className="text-ink-red-700">*</span></label>
                    <label className={`w-full flex flex-col items-center justify-center p-6 border-2 border-dashed rounded-xl cursor-pointer transition-colors ${passportFile ? 'border-blue-500 bg-surface-blue-50' : 'border-line-slate-300 bg-surface-slate-50 hover:bg-surface-slate-100 hover:border-slate-400'}`}>
                        {passportFile ? (
                            <div className="text-center">
                                <p className="text-sm font-bold text-ink-blue-700">{passportFile.name}</p>
                                <p className="text-xs print:text-[10px] text-ink-blue-500 font-medium mt-1">Click to change file</p>
                            </div>
                        ) : (
                            <div className="text-center flex flex-col items-center">
                                <UploadCloud className="text-ink-slate-600 mb-2" size={32} />
                                <p className="text-sm font-bold text-ink-slate-600">Tap to upload file</p>
                            </div>
                        )}
                        <input
                            required
                            type="file"
                            accept="image/jpeg,image/png,application/pdf"
                            className="hidden"
                            onChange={(e) => {
                                if (e.target.files && e.target.files[0]) {
                                    setPassportFile(e.target.files[0]);
                                }
                            }}
                        />
                    </label>
                </div>

                <div className="pt-4 pb-2">
                    <button
                        disabled={isSubmitting}
                        type="submit"
                        className="w-full bg-action-blue-600 hover:bg-blue-700 disabled:bg-slate-600 text-white py-4 rounded-xl font-black uppercase text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition shadow-lg shadow-blue-600/20"
                    >
                        {isSubmitting ? (
                            <><Loader2 size={18} className="animate-spin" /> Submitting...</>
                        ) : (
                            <><Save size={18} /> Submit Passport</>
                        )}
                    </button>
                </div>
            </form>
          </div>
        </div>
      )}

      {/* 🖼️ View Scan Modal */}
      {isViewModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/90 backdrop-blur-sm animate-in fade-in" onClick={() => setIsViewModalOpen(false)}>
            <div className="relative w-full max-w-4xl flex flex-col items-center animate-in zoom-in-95">
                <button className="absolute -top-12 right-0 text-white/70 hover:text-white text-3xl transition-colors">✕</button>
                <PassportScanPreview source={selectedScan} />
            </div>
        </div>
      )}
    </div>
  );
}
