"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Search, Plus, Eye, FileText, Loader2, UploadCloud, X, Save } from "lucide-react";
import toast, { Toaster } from "react-hot-toast";

const ITEMS_PER_PAGE = 10;

export default function AgentPassportsPage() {
  const router = useRouter();
  
  const [passports, setPassports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [searchTerm, setSearchTerm] = useState("");
  
  const [page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);

  // 🚀 Work Categories Data
  const [categoriesList, setCategoriesList] = useState<any[]>([]);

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
    // এজেন্ট লগইন চেক
    const session = localStorage.getItem("currentUser");
    if (!session) {
      router.replace("/agent/login"); 
      return;
    }
    const user = JSON.parse(session);
    setCurrentUser(user);

    // 🚀 ফেচ ক্যাটাগরি ডাটা
    const fetchCategories = async () => {
        const { data } = await supabase.from('work_categories').select('*');
        if (data && data.length > 0) {
            setCategoriesList(data);
            // ডিফল্ট ভ্যালু সেট করা
            setFormData(prev => ({
                ...prev, 
                country: data[0].country,
                category: "" 
            }));
        }
    };
    fetchCategories();

  }, [router]);

  const fetchPassports = useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);

    const from = page * ITEMS_PER_PAGE;
    const to = from + ITEMS_PER_PAGE - 1;

    let query = supabase
      .from("passport_list")
      .select("id, unique_id, name, passport_no, country, category, status, amount, due, date, passport_scan", { count: "estimated" })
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
  const uniqueCountries = Array.from(new Set(categoriesList.map(c => c.country)));
  const availableTrades = categoriesList.filter(c => c.country === formData.country);
  const selectedTradeObj = availableTrades.find(t => t.trade === formData.category);
  const displayRate = selectedTradeObj ? selectedTradeObj.rate : "0";

  // Handle Candidate Submission
  const handleSubmitCandidate = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!formData.name || !formData.passport_no || !formData.country || !formData.category || !passportFile) {
          toast.error("অনুগ্রহ করে সব তথ্য দিন এবং পাসপোর্ট ফাইল আপলোড করুন!");
          return;
      }

      setIsSubmitting(true);
      try {
          // 🚀 রেট পার্স করা (কমা রিমুভ করে নাম্বারে কনভার্ট করা)
          const rateString = selectedTradeObj ? selectedTradeObj.rate.toString().replace(/,/g, '') : "0";
          const packageAmount = parseFloat(rateString) || 0;

          // 1. Upload File to Supabase Storage
          const fileExt = passportFile.name.split('.').pop();
          const fileName = `passports/${formData.passport_no}_${Date.now()}.${fileExt}`;
          
          const { error: uploadError } = await supabase.storage
              .from('tickets')
              .upload(fileName, passportFile, { cacheControl: '3600', upsert: false });

          if (uploadError) throw uploadError;

          // Get Public URL
          const { data: publicUrlData } = supabase.storage.from('tickets').getPublicUrl(fileName);
          const fileUrl = publicUrlData.publicUrl;

          // 2. Insert into database
          const { error: insertError } = await supabase.from('passport_list').insert({
              name: formData.name,
              passport_no: formData.passport_no.toUpperCase(),
              country: formData.country,
              category: formData.category,
              staff: currentUser.username || currentUser.name,
              status: "Pending", 
              date: new Date().toISOString().split('T')[0],
              passport_scan: fileUrl,
              amount: packageAmount, // 🚀 রেট এখানে সেভ হচ্ছে
              due: packageAmount     // 🚀 শুরুতে পুরো রেট-ই ডিউ থাকবে
          });

          if (insertError) throw insertError;

          toast.success("সফলভাবে নতুন ক্যান্ডিডেট যোগ করা হয়েছে!");
          setIsAddModalOpen(false);
          setFormData({ name: "", passport_no: "", country: uniqueCountries[0] || "", category: "" });
          setPassportFile(null);
          fetchPassports(); 

      } catch (error: any) {
          toast.error(error.message || "কোনো একটি সমস্যা হয়েছে, আবার চেষ্টা করুন।");
      } finally {
          setIsSubmitting(false);
      }
  };

  const getStatusBadge = (status: string) => {
    const s = status?.toLowerCase() || "";
    if (s.includes("visa issued") || s.includes("delivered") || s.includes("ticket") || s.includes("flown")) return "bg-green-100 text-green-700 border-green-200";
    if (s.includes("medical") || s.includes("takamol") || s.includes("mofa") || s.includes("training")) return "bg-purple-100 text-purple-700 border-purple-200";
    if (s.includes("visa requested") || s.includes("processing")) return "bg-orange-100 text-orange-700 border-orange-200";
    return "bg-blue-100 text-blue-700 border-blue-200"; 
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-20 font-sans">
      <Toaster position="top-center" />

      {/* Header Section */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-20 px-4 py-5">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
          <div>
            <p className="text-gray-400 text-[10px] uppercase font-bold tracking-widest mb-1">My Candidates</p>
            <h1 className="text-xl md:text-2xl font-black text-gray-800 flex items-center gap-2">
              Passport List
              <span className="bg-blue-100 text-blue-600 px-2.5 py-0.5 rounded-full text-xs">{totalCount}</span>
            </h1>
          </div>
          
          <div className="flex flex-col sm:flex-row w-full md:w-auto gap-3">
            <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                <input 
                    type="text" 
                    value={searchTerm}
                    onChange={(e) => {setSearchTerm(e.target.value); setPage(0);}}
                    placeholder="Search name or passport..." 
                    className="w-full pl-9 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium outline-none focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all" 
                />
            </div>
            
            <button 
                onClick={() => setIsAddModalOpen(true)} 
                className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl text-sm font-bold shadow-lg shadow-blue-600/20 active:scale-95 transition flex items-center justify-center gap-2 whitespace-nowrap"
            >
                <Plus size={18} /> Send Passport
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto w-full px-4 mt-6">
        
        {loading && passports.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-blue-600">
                <Loader2 className="animate-spin w-8 h-8 mb-4" />
                <p className="font-bold uppercase tracking-widest text-xs text-gray-400">Loading Candidates...</p>
            </div>
        ) : passports.length === 0 ? (
            <div className="bg-white rounded-3xl border border-dashed border-gray-300 p-12 text-center flex flex-col items-center justify-center">
                <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mb-4">
                    <FileText className="w-8 h-8 text-gray-300" />
                </div>
                <h3 className="text-lg font-black text-gray-800 uppercase mb-1">No Passports Found</h3>
                <p className="text-sm text-gray-500 font-medium max-w-md">You haven't submitted any candidates yet, or no records match your search criteria.</p>
                <button onClick={() => setIsAddModalOpen(true)} className="mt-6 bg-blue-50 text-blue-600 font-bold px-6 py-3 rounded-xl border border-blue-100 hover:bg-blue-100 transition flex items-center gap-2">
                    <Plus size={18}/> Submit First Candidate
                </button>
            </div>
        ) : (
          <>
            {/* 💻 DESKTOP TABLE VIEW */}
            <div className="hidden md:block bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <table className="w-full text-left text-sm whitespace-nowrap">
                    <thead className="bg-slate-50 text-slate-500 font-bold border-b border-gray-100 text-[10px] uppercase tracking-wider">
                        <tr>
                            <th className="px-6 py-4">Client Details</th>
                            <th className="px-6 py-4">Country & Trade</th>
                            <th className="px-6 py-4 text-center">Current Status</th>
                            <th className="px-6 py-4 text-center">Financials</th>
                            <th className="px-6 py-4 text-center">Scan</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                        {passports.map((item) => {
                            const amount = item.amount || 0;
                            const due = item.due || 0;
                            const paid = Math.max(0, amount - due);

                            return (
                                <tr key={item.id} className="hover:bg-blue-50/30 transition">
                                    <td className="px-6 py-4">
                                        <div className="flex flex-col">
                                            <span className="font-extrabold text-slate-800 uppercase text-sm">{item.name}</span>
                                            <span className="text-[11px] text-slate-500 font-mono font-semibold flex items-center gap-1 mt-0.5">
                                                🛂 {item.passport_no}
                                            </span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex flex-col">
                                            <span className="font-bold text-indigo-600 uppercase text-xs">{item.country}</span>
                                            <span className="text-[10px] text-slate-400 font-bold uppercase mt-0.5">{item.category}</span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        <span className={`px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-wider border shadow-sm inline-flex ${getStatusBadge(item.status)}`}>
                                            {item.status || "Pending"}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex flex-col gap-1 w-full max-w-[140px] mx-auto bg-slate-50 p-2 rounded-lg border border-slate-100">
                                            <div className="flex justify-between items-center text-[10px] font-black uppercase">
                                                <span className="text-slate-400">Paid:</span>
                                                <span className="text-emerald-600">{paid.toLocaleString()} ৳</span>
                                            </div>
                                            <div className="flex justify-between items-center text-[10px] font-black uppercase border-t border-slate-200/60 pt-1">
                                                <span className="text-slate-400">Due:</span>
                                                <span className={due > 0 ? "text-red-500" : "text-slate-400"}>{due > 0 ? `${due.toLocaleString()} ৳` : '0 ৳'}</span>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        <button 
                                            onClick={() => handleViewScan(item.passport_scan)} 
                                            className="w-8 h-8 mx-auto flex items-center justify-center bg-blue-50 text-blue-600 border border-blue-100 rounded-full hover:bg-blue-600 hover:text-white transition shadow-sm" 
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
                <div className="flex justify-between items-center bg-slate-50 p-4 border-t border-gray-100">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Page {page + 1}</span>
                    <div className="flex gap-2">
                        <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="px-4 py-1.5 bg-white border border-gray-200 rounded-xl text-xs font-bold disabled:opacity-50 transition hover:bg-gray-50 active:scale-95">Previous</button>
                        <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage(p => p + 1)} className="px-4 py-1.5 bg-slate-800 text-white rounded-xl text-xs font-bold disabled:opacity-50 transition hover:bg-slate-900 active:scale-95">Next Page</button>
                    </div>
                </div>
            </div>

            {/* 📱 MOBILE VIEW (CARDS) */}
            <div className="md:hidden space-y-4">
                {passports.map((item) => {
                    const amount = item.amount || 0;
                    const due = item.due || 0;
                    const paid = Math.max(0, amount - due);

                    return (
                        <div key={item.id} className="bg-white p-5 rounded-[1.5rem] shadow-sm border border-gray-100 relative">
                            <div className="absolute top-4 right-4">
                                <span className={`px-2.5 py-1 rounded-lg text-[9px] font-black uppercase border ${getStatusBadge(item.status)}`}>
                                    {item.status || "Pending"}
                                </span>
                            </div>

                            <div className="pr-20 mb-4">
                                <p className="text-[9px] font-bold text-indigo-500 uppercase tracking-widest mb-1">{item.country}</p>
                                <h3 className="font-black text-slate-800 uppercase text-[17px] leading-tight">{item.name}</h3>
                                <p className="text-slate-500 font-mono font-bold text-xs mt-1 bg-slate-50 inline-block px-2 py-0.5 rounded border border-slate-100">
                                    🛂 {item.passport_no}
                                </p>
                            </div>
                            
                            <div className="mt-4 p-3.5 bg-slate-50 rounded-2xl border border-slate-100 flex justify-between items-center">
                                <div>
                                    <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-0.5">Paid Amount</p>
                                    <p className="text-sm font-black text-emerald-600">{paid.toLocaleString()} ৳</p>
                                </div>
                                <div className="text-right">
                                    <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-0.5">Due Balance</p>
                                    <p className={`text-sm font-black ${due > 0 ? "text-red-500" : "text-slate-400"}`}>
                                        {due > 0 ? `${due.toLocaleString()} ৳` : '0 ৳'}
                                    </p>
                                </div>
                            </div>

                            <div className="mt-4">
                                <button 
                                    onClick={() => handleViewScan(item.passport_scan)} 
                                    className="w-full py-3.5 bg-blue-50 text-blue-600 rounded-xl text-xs font-black uppercase tracking-wider active:scale-[0.98] transition border border-blue-100 flex justify-center items-center gap-2"
                                >
                                    <Eye size={16} /> View Passport Copy
                                </button>
                            </div>
                        </div>
                    );
                })}
                
                <div className="flex justify-between items-center bg-white p-4 rounded-2xl border border-gray-100 shadow-sm mt-2">
                    <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="px-5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold disabled:opacity-50 active:scale-95 transition">Prev</button>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Page {page + 1}</span>
                    <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage(p => p + 1)} className="px-5 py-2.5 bg-slate-800 text-white rounded-xl text-xs font-bold disabled:opacity-50 active:scale-95 transition">Next</button>
                </div>
            </div>
          </>
        )}
      </div>

      {/* 🚀 ADD NEW CANDIDATE MODAL */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white w-full max-w-md rounded-[2rem] shadow-2xl overflow-hidden scale-in-95 border border-gray-100 flex flex-col max-h-[90vh]">
            <div className="bg-slate-900 p-5 flex justify-between items-center text-white shrink-0">
                <div>
                    <h3 className="font-black text-lg">Send New Passport</h3>
                    <p className="text-[10px] text-gray-400 uppercase tracking-widest mt-0.5">Agent Submission</p>
                </div>
                <button onClick={() => setIsAddModalOpen(false)} className="w-8 h-8 flex items-center justify-center bg-white/10 rounded-full hover:bg-red-500 hover:text-white transition"><X size={16}/></button>
            </div>
            
            <form onSubmit={handleSubmitCandidate} className="p-6 overflow-y-auto space-y-4">
                
                <div>
                    <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest ml-1 mb-1 block">Candidate Name <span className="text-red-500">*</span></label>
                    <input 
                        required 
                        type="text" 
                        value={formData.name} 
                        onChange={e => setFormData({...formData, name: e.target.value})}
                        className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10 outline-none transition-all font-semibold text-slate-800"
                        placeholder="e.g. Md. Hasan" 
                    />
                </div>

                <div>
                    <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest ml-1 mb-1 block">Passport Number <span className="text-red-500">*</span></label>
                    <input 
                        required 
                        type="text" 
                        value={formData.passport_no} 
                        onChange={e => setFormData({...formData, passport_no: e.target.value})}
                        className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10 outline-none transition-all font-mono font-bold text-slate-800 uppercase"
                        placeholder="A00000000" 
                    />
                </div>

                <div className="grid grid-cols-2 gap-4">
                    {/* 🚀 Dynamic Country Dropdown */}
                    <div>
                        <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest ml-1 mb-1 block">Country <span className="text-red-500">*</span></label>
                        <select 
                            required
                            value={formData.country} 
                            onChange={e => setFormData({...formData, country: e.target.value, category: ""})}
                            className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10 outline-none transition-all font-semibold text-slate-800 appearance-none"
                        >
                            <option value="">Select Country</option>
                            {uniqueCountries.map((c, i) => <option key={i} value={c}>{c}</option>)}
                        </select>
                    </div>
                    {/* 🚀 Dynamic Trade Dropdown */}
                    <div>
                        <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest ml-1 mb-1 block">Trade / Category <span className="text-red-500">*</span></label>
                        <select 
                            required 
                            value={formData.category} 
                            onChange={e => setFormData({...formData, category: e.target.value})}
                            className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10 outline-none transition-all font-semibold text-slate-800 appearance-none"
                        >
                            <option value="">Select Trade</option>
                            {availableTrades.map((t, i) => <option key={i} value={t.trade}>{t.trade}</option>)}
                        </select>
                    </div>
                </div>

                {/* 🚀 Show Package Rate Dynamically */}
                {formData.category && (
                    <div className="bg-blue-50 border border-blue-100 rounded-xl p-3 flex justify-between items-center">
                        <span className="text-[10px] font-bold text-blue-500 uppercase tracking-widest">Package Rate:</span>
                        <span className="font-mono font-black text-blue-700">{displayRate} ৳</span>
                    </div>
                )}

                <div>
                    <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest ml-1 mb-1 block">Passport Scan Copy (Image/PDF) <span className="text-red-500">*</span></label>
                    <label className={`w-full flex flex-col items-center justify-center p-6 border-2 border-dashed rounded-xl cursor-pointer transition-colors ${passportFile ? 'border-blue-500 bg-blue-50' : 'border-slate-300 bg-slate-50 hover:bg-slate-100 hover:border-slate-400'}`}>
                        {passportFile ? (
                            <div className="text-center">
                                <p className="text-sm font-bold text-blue-700">{passportFile.name}</p>
                                <p className="text-[10px] text-blue-500 font-medium mt-1">Click to change file</p>
                            </div>
                        ) : (
                            <div className="text-center flex flex-col items-center">
                                <UploadCloud className="text-slate-400 mb-2" size={32} />
                                <p className="text-sm font-bold text-slate-600">Tap to upload file</p>
                            </div>
                        )}
                        <input 
                            required 
                            type="file" 
                            accept="image/*,application/pdf"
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
                        className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 text-white py-4 rounded-xl font-black uppercase text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition shadow-lg shadow-blue-600/20"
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
                {selectedScan?.endsWith('.pdf') ? (
                    <iframe src={selectedScan} className="w-full h-[75vh] rounded-2xl bg-white" />
                ) : (
                    <img src={selectedScan || ""} alt="Passport Scan" className="max-w-full max-h-[85vh] rounded-2xl shadow-2xl border border-white/10 object-contain" />
                )}
            </div>
        </div>
      )}
    </div>
  );
}