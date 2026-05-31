// ফাইল পাথ: src/app/management/dashboard/visa-apply/page.tsx
"use client";

import { useState, useEffect, useCallback, useMemo, useDeferredValue, useRef } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import toast, { Toaster } from "react-hot-toast";
import Swal from "sweetalert2";
import { Search, Loader2, Plus, CheckCircle2, User, Building, Settings, MapPin, Filter, Download, Trash2, CalendarHeart } from "lucide-react"; 
import { useCountry } from "@/context/CountryContext"; 
import Link from "next/link"; 

// 🚀 UltraMsg API ফাংশন
const sendUltraMsg = async (phone: string, text: string) => {
    try {
        const formData = new URLSearchParams();
        formData.append('token', 'j4wmrhbthtv5m0w5');
        formData.append('to', '+88' + phone.replace(/\D/g, '').slice(-11));
        formData.append('body', text);

        await fetch('https://api.ultramsg.com/instance165313/messages/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: formData
        });
    } catch(e) { console.error("UltraMsg Error:", e); }
};

export default function VisaApplyExcelPage() {
  const router = useRouter();
  const { selectedCountry } = useCountry(); 

  const [passports, setPassports] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  
  const [searchPp, setSearchPp] = useState("");
  const deferredSearchPp = useDeferredValue(searchPp); 
  
  const [isAdding, setIsAdding] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false); 
  const [filterOffice, setFilterOffice] = useState("ALL"); 
  const [filterStatus, setFilterStatus] = useState("SEND TO OFFICE"); 

  const reportRef = useRef<HTMLDivElement>(null); 

  const fetchPassports = useCallback(async () => {
    setLoading(true);
    const sessionUser = JSON.parse(localStorage.getItem("currentUser") || "{}");
    if (sessionUser.role !== "Admin" && sessionUser.role !== "HR") return router.replace("/management/dashboard");

    const { data, error } = await supabase
        .from('passport_list')
        // 🚀 Added is_important in select query
        .select('id, name, passport_no, staff, takamol_status, processing_office, visa_submission_status, is_pp_received, visa_issued_date, medical_date, is_important')
        .eq('country', selectedCountry)
        .eq('is_in_visa_excel', true);

    if (!error && data) {
        setPassports(data);
    }
    setLoading(false);
  },[router, selectedCountry]); 

  useEffect(() => {
    const session = localStorage.getItem("currentUser");
    if (session) {
        setCurrentUser(JSON.parse(session));
        fetchPassports();
    }
  },[fetchPassports]); 

  useEffect(() => {
    const checkWeeklyAlerts = async () => {
        const now = new Date();
        if (now.getDay() === 0 && now.getHours() === 10) {
            const todayStr = now.toISOString().split('T')[0];
            const lastSent = localStorage.getItem('weekly_manpower_alert');
            
            if (lastSent !== todayStr && passports.length > 0) {
                localStorage.setItem('weekly_manpower_alert', todayStr);

                const getDays = (dateStr: string) => {
                    if (!dateStr) return "কিছু";
                    const diff = Date.now() - new Date(dateStr).getTime();
                    return Math.floor(diff / (1000 * 60 * 60 * 24));
                };

                const alIslahList = passports.filter(p => p.processing_office === 'AL ISLAH INT' && p.visa_submission_status === 'ISSUE VISA' && !p.is_pp_received);
                const rezaVaiList = passports.filter(p => p.processing_office === 'REZA VAI' && p.visa_submission_status === 'ISSUE VISA' && !p.is_pp_received);

                if (alIslahList.length > 0) {
                    let msg = `⚠️ *ম্যানপাওয়ার আপডেট (AL ISLAH INT)*\n\nনিচের পাসপোর্টগুলোর ভিসা হওয়ার অনেক দিন পার হয়েছে। দয়া করে দ্রুত ম্যানপাওয়ারের ব্যবস্থা করুন:\n\n`;
                    alIslahList.forEach(p => msg += `🛂 ${p.passport_no} (${getDays(p.visa_issued_date)} দিন)\n`);
                    await sendUltraMsg("01813382455", msg);
                }

                if (rezaVaiList.length > 0) {
                    let msg = `⚠️ *ম্যানপাওয়ার আপডেট (REZA VAI)*\n\nনিচের পাসপোর্টগুলোর ভিসা হওয়ার অনেক দিন পার হয়েছে। দয়া করে দ্রুত ম্যানপাওয়ারের ব্যবস্থা করুন:\n\n`;
                    rezaVaiList.forEach(p => msg += `🛂 ${p.passport_no} (${getDays(p.visa_issued_date)} দিন)\n`);
                    await sendUltraMsg("01630299458", msg);
                }
            }
        }
    };

    const interval = setInterval(checkWeeklyAlerts, 60000); 
    checkWeeklyAlerts();
    return () => clearInterval(interval);
  }, [passports]);

  const handleAddPassport = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!searchPp.trim()) return toast.error("পাসপোর্ট নাম্বার লিখুন!");
      
      setIsAdding(true);
      const ppNo = searchPp.trim().toUpperCase();

      try {
          const { data: ppData, error: ppError } = await supabase.from('passport_list').select('id, name, is_in_visa_excel').eq('passport_no', ppNo).eq('country', selectedCountry).maybeSingle();

          if (ppError) throw ppError;
          if (!ppData) { toast.error("এই পাসপোর্টটি পাওয়া যায়নি!"); setIsAdding(false); return; }
          if (ppData.is_in_visa_excel) { toast.error("আগেই লিস্টে অ্যাড করা হয়েছে!"); setIsAdding(false); setSearchPp(""); return; }

          const { error: updateError } = await supabase.from('passport_list').update({ 
              is_in_visa_excel: true, visa_submission_status: 'MOFA DONE', processing_office: 'AL ISLAH INT', is_pp_received: false 
          }).eq('id', ppData.id);

          if (updateError) throw updateError;
          toast.success(`${ppData.name} লিস্টে অ্যাড হয়েছে!`);
          setSearchPp(""); fetchPassports(); 

      } catch (error: any) { toast.error("সার্ভার এরর!"); } finally { setIsAdding(false); }
  };

  const handleInlineUpdate = async (id: number, field: string, value: any) => {
      setPassports(prev => prev.map(p => p.id === id ? { ...p, [field]: value } : p));
      const { error } = await supabase.from('passport_list').update({ [field]: value }).eq('id', id);
      if (error) { toast.error("আপডেট ফেইল হয়েছে!"); fetchPassports(); } 
      else { toast.success("Updated!", { duration: 1000, position: 'bottom-right' }); }
  };

  const handleReceivePP = async (item: any) => {
      setPassports(prev => prev.map(p => p.id === item.id ? { ...p, is_pp_received: true } : p));
      
      const { error } = await supabase.from('passport_list').update({ is_pp_received: true }).eq('id', item.id);
      
      if (!error) {
          toast.success("পাসপোর্ট রিসিভড এবং লিস্ট থেকে হাইড করা হয়েছে!");
          const msg = `✅ *পাসপোর্ট রিসিভড!*\n\n👤 নাম: ${item.name}\n🛂 পাসপোর্ট নং: ${item.passport_no}\n\nআপনার পাসপোর্টটি বুঝে পেয়েছি। দ্রুত প্রসেসিং ও ম্যানপাওয়ার করার জন্য আপনাকে ধন্যবাদ।`;
          
          const targetPhone = item.processing_office === 'REZA VAI' ? "01630299458" : "01985525215";
          await sendUltraMsg(targetPhone, msg);
          
      } else {
          toast.error("আপডেট ফেইল হয়েছে!");
          fetchPassports(); 
      }
  };

  // 🚀 Important Toggle Logic
  const handleImportantToggle = async (item: any) => {
      const newValue = !item.is_important;
      setPassports(prev => prev.map(p => p.id === item.id ? { ...p, is_important: newValue } : p));
      
      const { error } = await supabase.from('passport_list').update({ is_important: newValue }).eq('id', item.id);
      
      if (!error) {
          toast.success(newValue ? "Important হিসেবে মার্ক করা হয়েছে 🌟" : "Important রিমুভ করা হয়েছে");
      } else {
          toast.error("আপডেট ফেইল হয়েছে!");
          fetchPassports(); 
      }
  };

  const handleRemoveFromExcel = async (item: any) => {
      const confirm = await Swal.fire({
          title: 'লিস্ট থেকে রিমুভ করবেন?',
          text: `${item.name} কে এই পেজ থেকে মুছে ফেলতে চান? (মূল ডাটাবেসে পাসপোর্টটি ঠিক থাকবে)`,
          icon: 'warning',
          showCancelButton: true,
          confirmButtonColor: '#ef4444',
          cancelButtonColor: '#64748b',
          confirmButtonText: 'হ্যাঁ, মুছুন',
          cancelButtonText: 'বাতিল'
      });

      if (confirm.isConfirmed) {
          setPassports(prev => prev.filter(p => p.id !== item.id));
          const { error } = await supabase.from('passport_list').update({ is_in_visa_excel: false }).eq('id', item.id);
          if (error) {
              toast.error("রিমুভ করা যায়নি!");
              fetchPassports(); 
          } else {
              toast.success("লিস্ট থেকে সফলভাবে মুছে ফেলা হয়েছে!");
          }
      }
  };

  const handleDownloadPNG = async () => {
    if (!reportRef.current) return;
    setIsDownloading(true);
    const toastId = toast.loading("Generating High Quality PNG...");

    try {
        const htmlToImage = await import('html-to-image');
        const dataUrl = await htmlToImage.toPng(reportRef.current, {
            quality: 1, backgroundColor: "#ffffff", pixelRatio: 2 
        });

        const link = document.createElement("a");
        link.href = dataUrl;
        link.download = `Visa_Processing_Report_${selectedCountry}_${Date.now()}.png`;
        link.click();
        
        toast.success("সফলভাবে ডাউনলোড হয়েছে!", { id: toastId });
    } catch (error) {
        console.error("Download Error:", error);
        toast.error("ডাউনলোড ফেইল হয়েছে!", { id: toastId });
    } finally {
        setIsDownloading(false);
    }
  };

  const filteredAndSortedPassports = useMemo(() => {
      let result = passports.filter(p => {
          if (deferredSearchPp && !p.passport_no.toLowerCase().includes(deferredSearchPp.toLowerCase()) && !p.name.toLowerCase().includes(deferredSearchPp.toLowerCase())) return false;
          if (filterOffice !== 'ALL' && p.processing_office !== filterOffice) return false;
          
          if (filterStatus === 'ALL') return true;
          if (filterStatus === 'RECEIVE PP') return p.is_pp_received === true;
          // 🚀 Added Important Filter
          if (filterStatus === 'IMPORTANT') return p.is_important === true; 

          return p.visa_submission_status === filterStatus && p.is_pp_received === false; 
      });

      return result.sort((a, b) => {
          const getWeight = (p: any) => {
              if (p.visa_submission_status === 'ISSUE VISA') return 3;
              if (p.is_pp_received) return 2;
              return 1; 
          };
          const weightA = getWeight(a);
          const weightB = getWeight(b);
          if (weightA !== weightB) return weightA - weightB;
          return a.id - b.id; 
      });
  }, [passports, deferredSearchPp, filterStatus, filterOffice]);

  const getRowColor = (item: any) => {
      if (item.visa_submission_status === 'ISSUE VISA') return 'bg-blue-50 border-blue-200';
      if (item.is_pp_received) return 'bg-emerald-50 border-emerald-200';
      if (item.is_important) return 'bg-orange-50 border-orange-200'; // Special color for important
      return 'bg-white border-gray-200';
  };

  const renderMedicalValidity = (medicalDate: string) => {
      if (!medicalDate) return <span className="text-[10px] text-gray-400 font-bold">N/A</span>;
      
      const medDate = new Date(medicalDate);
      const expiryDate = new Date(medDate.getTime() + 88 * 24 * 60 * 60 * 1000);
      const today = new Date();
      today.setHours(0, 0, 0, 0); 
      
      const diffTime = expiryDate.getTime() - today.getTime();
      const daysLeft = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      if (daysLeft > 10) return <span className="text-[10px] font-black text-emerald-600 bg-emerald-50 px-2 py-1 rounded border border-emerald-200">{daysLeft} Days Left</span>;
      if (daysLeft > 0 && daysLeft <= 10) return <span className="text-[10px] font-black text-orange-600 bg-orange-50 px-2 py-1 rounded border border-orange-200">{daysLeft} Days Left</span>;
      if (daysLeft === 0) return <span className="text-[10px] font-black text-red-600 bg-red-50 px-2 py-1 rounded border border-red-200">Expires Today</span>;
      
      return <span className="text-[10px] font-black text-white bg-red-500 px-2 py-1 rounded shadow-sm">Expired</span>;
  };

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-24 relative font-sans">
      <Toaster position="top-center" />

      {/* Header & Tabs */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-20 px-4 pt-4 mb-4">
        <div className="max-w-7xl mx-auto flex flex-col gap-4">
            <div className="flex justify-between items-end flex-wrap gap-4">
                <div>
                    <p className="text-gray-400 text-[10px] font-bold uppercase tracking-widest">Admin Dashboard</p>
                    <h1 className="text-xl font-extrabold text-gray-800">Visa Application Sheet <span className="text-blue-600 text-lg">({selectedCountry})</span> 📑</h1>
                </div>
                
                <div className="w-full lg:w-auto flex flex-col md:flex-row gap-2">
                    <div className="relative">
                        <Building className="absolute left-3 top-1/2 -translate-y-1/2 text-indigo-500" size={16} />
                        <select 
                            value={filterOffice}
                            onChange={(e) => setFilterOffice(e.target.value)}
                            className="w-full md:w-36 pl-9 pr-3 py-2 text-sm font-black border border-indigo-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 bg-indigo-50 text-indigo-700 shadow-sm cursor-pointer transition-all"
                        >
                            <option value="ALL">ALL OFFICE</option>
                            <option value="AL ISLAH INT">AL ISLAH INT</option>
                            <option value="REZA VAI">REZA VAI</option>
                        </select>
                    </div>

                    <div className="relative flex-1 md:flex-none">
                        <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-blue-500" size={16} />
                        <select 
                            value={filterStatus}
                            onChange={(e) => setFilterStatus(e.target.value)}
                            className="w-full md:w-44 pl-9 pr-3 py-2 text-sm font-black border border-blue-200 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 bg-blue-50 text-blue-700 shadow-sm cursor-pointer transition-all"
                        >
                            <option value="SEND TO OFFICE">SEND TO OFFICE</option>
                            <option value="MOFA DONE">MOFA DONE</option>
                            <option value="ISSUE VISA">VISA ISSUED</option>
                            <option value="RECEIVE PP">RECEIVE PP</option>
                            {/* 🚀 New Important Filter */}
                            <option value="IMPORTANT">⭐ IMPORTANT</option>
                            <option value="ALL">ALL DATA</option>
                        </select>
                    </div>

                    <button 
                        onClick={handleDownloadPNG} 
                        disabled={isDownloading || filteredAndSortedPassports.length === 0}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-bold shadow-md transition flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0"
                    >
                        {isDownloading ? <Loader2 size={16} className="animate-spin"/> : <Download size={16}/>} 
                        <span className="hidden sm:inline">Download</span> PNG
                    </button>

                    <form onSubmit={handleAddPassport} className="flex gap-2 w-full md:w-auto mt-2 md:mt-0">
                        <div className="relative w-full md:w-48">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                            <input 
                                required type="text" placeholder="Passport No..." value={searchPp} onChange={(e) => setSearchPp(e.target.value)} 
                                className="w-full pl-9 pr-3 py-2 text-sm font-bold border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50 uppercase placeholder:normal-case transition-all" 
                            />
                        </div>
                        <button disabled={isAdding} type="submit" className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-bold shadow-md transition flex items-center gap-1 disabled:opacity-70 shrink-0">
                            {isAdding ? <Loader2 size={16} className="animate-spin"/> : <Plus size={16}/>} Add
                        </button>
                    </form>
                </div>
            </div>
            
            <div className="flex gap-6 border-b border-gray-200 overflow-x-auto whitespace-nowrap">
                <div className="pb-3 px-2 text-sm font-bold uppercase tracking-wider border-b-2 border-blue-600 text-blue-600 cursor-pointer">
                    Visa Apply Sheet <span className="ml-1 bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full text-[10px]">{filteredAndSortedPassports.length}</span>
                </div>
                <Link href="/management/dashboard/delivery-ready-pp" className="pb-3 px-2 text-sm font-bold uppercase tracking-wider text-gray-400 hover:text-gray-700 transition-colors cursor-pointer">
                    Delivery Ready PP
                </Link>
            </div>
        </div>
      </div>

      <div className="px-4 max-w-7xl mx-auto w-full">
        {loading ? (
             <div className="flex justify-center mt-20"><Loader2 className="animate-spin text-blue-600" size={40}/></div>
        ) : filteredAndSortedPassports.length === 0 ? (
            <div className="text-center mt-20 text-gray-400 font-bold flex flex-col items-center gap-2 animate-in zoom-in duration-300">
                <span className="text-4xl opacity-50">📑</span>
                এই ফিল্টারে কোনো ডাটা নেই।
            </div>
        ) : (
            <>
                {/* 💻 DESKTOP VIEW */}
                <div className="hidden md:block overflow-x-auto shadow-md rounded-lg border border-gray-300 animate-in fade-in duration-300">
                    <table className="w-full border-collapse text-left text-sm whitespace-nowrap">
                        <thead>
                            <tr className="bg-gray-200 text-gray-700 text-[11px] font-black uppercase tracking-wider border-b-2 border-gray-300">
                                <th className="border border-gray-300 px-2 py-3 text-center w-10">SL</th>
                                <th className="border border-gray-300 px-4 py-3 w-full min-w-[150px]">Candidate</th>
                                <th className="border border-gray-300 px-3 py-3 w-24">Passport</th>
                                <th className="border border-gray-300 px-3 py-3 min-w-[120px]">Staff</th>
                                <th className="border border-gray-300 px-2 py-3 w-32 text-center text-emerald-700">Medical Date</th>
                                <th className="border border-gray-300 px-2 py-3 w-28 text-center text-red-600">Validity</th>
                                <th className="border border-gray-300 px-3 py-3 min-w-[180px]">TAKAMOL</th>
                                <th className="border border-gray-300 px-3 py-3 min-w-[130px]">OFFICE</th>
                                <th className="border border-gray-300 px-3 py-3 min-w-[140px]">Status</th>
                                <th className="border border-gray-300 px-3 py-3 text-center min-w-[140px]">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredAndSortedPassports.map((item, index) => (
                                <tr key={item.id} className={`${getRowColor(item)} hover:brightness-95 transition-colors border-b border-gray-200`}>
                                    <td className="border border-gray-300 px-2 py-2 text-center font-bold text-gray-500">{index + 1}</td>
                                    <td className="border border-gray-300 px-4 py-2 font-bold text-gray-800 uppercase whitespace-normal break-words">{item.name}</td>
                                    <td className="border border-gray-300 px-3 py-2 font-mono font-bold text-blue-700">{item.passport_no}</td>
                                    <td className="border border-gray-300 px-3 py-2 font-semibold text-gray-600 whitespace-normal break-words">{item.staff}</td>
                                    
                                    <td className="border border-gray-300 p-0">
                                        <input 
                                            type="date" 
                                            value={item.medical_date ? item.medical_date.split('T')[0] : ""} 
                                            onChange={(e) => handleInlineUpdate(item.id, 'medical_date', e.target.value)} 
                                            className="w-full h-full px-2 py-3 bg-transparent outline-none cursor-pointer text-[11px] font-bold text-gray-700 focus:ring-2 focus:ring-emerald-500 transition text-center"
                                        />
                                    </td>

                                    <td className="border border-gray-300 px-2 py-2 text-center font-bold">
                                        {renderMedicalValidity(item.medical_date)}
                                    </td>

                                    <td className="border border-gray-300 p-0">
                                        <select value={item.takamol_status || ""} onChange={(e) => handleInlineUpdate(item.id, 'takamol_status', e.target.value)} className="w-full h-full px-3 py-3 bg-transparent outline-none cursor-pointer text-[11px] font-bold text-gray-700 focus:ring-2 focus:ring-blue-500 transition">
                                            <option value="">Select Takamol</option>
                                            <option value="LOAD-UNLOAD WORKER">LOAD-UNLOAD WORKER</option>
                                            <option value="WAREHOUSE WORKER">WAREHOUSE WORKER</option>
                                            <option value="TRANSPORT CAR WORKER">TRANSPORT CAR WORKER</option>
                                            <option value="PACKAGING WORKER">PACKAGING WORKER</option>
                                        </select>
                                    </td>

                                    <td className="border border-gray-300 p-0">
                                        <select value={item.processing_office || "AL ISLAH INT"} onChange={(e) => handleInlineUpdate(item.id, 'processing_office', e.target.value)} className="w-full h-full px-3 py-3 bg-transparent outline-none cursor-pointer text-[11px] font-black text-indigo-700 focus:ring-2 focus:ring-indigo-500 transition">
                                            <option value="AL ISLAH INT">AL ISLAH INT</option>
                                            <option value="REZA VAI">REZA VAI</option>
                                        </select>
                                    </td>

                                    <td className="border border-gray-300 p-0">
                                        <select value={item.visa_submission_status || "MOFA DONE"} onChange={(e) => handleInlineUpdate(item.id, 'visa_submission_status', e.target.value)} className={`w-full h-full px-3 py-3 bg-transparent outline-none cursor-pointer text-[11px] font-black tracking-wide focus:ring-2 focus:ring-blue-500 transition ${item.visa_submission_status === 'ISSUE VISA' ? 'text-blue-700' : 'text-gray-700'}`}>
                                            <option value="MOFA DONE">MOFA DONE</option>
                                            <option value="SEND TO OFFICE">SEND TO OFFICE</option>
                                            <option value="ISSUE VISA">ISSUE VISA</option>
                                        </select>
                                    </td>

                                    {/* 🚀 ACTIONS Buttons with Important Toggle */}
                                    <td className="border border-gray-300 p-1.5 text-center">
                                        <div className="flex items-center gap-1.5 h-full">
                                            {item.visa_submission_status === 'ISSUE VISA' ? (
                                                item.is_pp_received ? (
                                                    <button onClick={() => handleInlineUpdate(item.id, 'is_pp_received', false)} className="flex-1 bg-emerald-100 text-emerald-700 border border-emerald-300 py-1.5 rounded text-[9px] font-black uppercase flex items-center justify-center gap-1 hover:bg-emerald-200 transition h-full">
                                                        <CheckCircle2 size={12}/> RECEIVED
                                                    </button>
                                                ) : (
                                                    <button onClick={() => handleReceivePP(item)} className="flex-1 bg-gray-800 hover:bg-black text-white py-1.5 rounded text-[9px] font-black uppercase transition-transform active:scale-95 shadow-md h-full">
                                                        RECEIVE PP
                                                    </button>
                                                )
                                            ) : (
                                                <button onClick={() => handleImportantToggle(item)} className={`flex-1 py-1.5 rounded text-[9px] font-black uppercase transition-transform active:scale-95 shadow-sm border h-full flex justify-center items-center gap-1 ${item.is_important ? 'bg-orange-100 text-orange-700 border-orange-300' : 'bg-gray-100 text-gray-600 border-gray-200 hover:bg-gray-200'}`}>
                                                    {item.is_important ? '🌟 IMPORTANT' : '⭐ MARK IMPORTANT'}
                                                </button>
                                            )}
                                            <button onClick={() => handleRemoveFromExcel(item)} className="bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 p-1.5 rounded transition-colors h-full flex items-center justify-center" title="Remove from list">
                                                <Trash2 size={14} />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {/* 📱 MOBILE VIEW */}
                <div className="md:hidden flex flex-col gap-4 mt-2 animate-in fade-in duration-300">
                    {filteredAndSortedPassports.map((item, index) => (
                        <div key={`mob-${item.id}`} className={`p-5 rounded-2xl shadow-sm border ${getRowColor(item)} relative transition-colors`}>
                            <div className="flex justify-between items-start mb-4 border-b border-gray-200/60 pb-3">
                                <div className="pr-4">
                                    <span className="text-[10px] font-black bg-gray-800 text-white px-2 py-0.5 rounded mr-2 align-middle">#{index + 1}</span>
                                    <span className="font-black text-gray-800 uppercase text-base">{item.name}</span>
                                </div>
                                <div className="text-right shrink-0">
                                    <span className="font-mono font-bold text-blue-700 text-xs bg-blue-100/50 px-2 py-1 rounded border border-blue-200 block">{item.passport_no}</span>
                                </div>
                            </div>
                            <div className="mb-4 flex items-center gap-2 text-xs font-semibold text-gray-600 bg-white/60 p-2 rounded-lg border border-gray-100">
                                <User size={14} className="text-gray-400" /> Staff: <span className="text-gray-800">{item.staff}</span>
                            </div>

                            <div className="grid grid-cols-2 gap-3 mb-4 bg-emerald-50/50 p-3 rounded-xl border border-emerald-100">
                                <div className="flex flex-col">
                                    <label className="text-[9px] uppercase font-black text-emerald-600 mb-1 ml-1 tracking-widest flex items-center gap-1">
                                        <CalendarHeart size={10}/> Medical Date
                                    </label>
                                    <input 
                                        type="date" 
                                        value={item.medical_date ? item.medical_date.split('T')[0] : ""} 
                                        onChange={(e) => handleInlineUpdate(item.id, 'medical_date', e.target.value)} 
                                        className="border border-emerald-200 p-2.5 rounded-lg bg-white text-xs font-bold text-gray-700 w-full outline-none shadow-sm transition"
                                    />
                                </div>
                                <div className="flex flex-col justify-center">
                                    <label className="text-[9px] uppercase font-black text-red-500 mb-1 ml-1 tracking-widest">Validity</label>
                                    <div className="p-2.5 bg-white border border-red-100 rounded-lg text-center shadow-sm">
                                        {renderMedicalValidity(item.medical_date)}
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-3">
                                <div className="flex flex-col">
                                    <label className="text-[9px] uppercase font-black text-gray-400 mb-1 ml-1 tracking-widest flex items-center gap-1"><Settings size={10}/> Takamol Trade</label>
                                    <select value={item.takamol_status || ""} onChange={(e) => handleInlineUpdate(item.id, 'takamol_status', e.target.value)} className="border border-gray-300 p-3 rounded-xl bg-white text-xs font-bold text-gray-700 w-full outline-none shadow-sm transition">
                                        <option value="">+ Select Takamol</option>
                                        <option value="LOAD-UNLOAD WORKER">LOAD-UNLOAD WORKER</option>
                                        <option value="WAREHOUSE WORKER">WAREHOUSE WORKER</option>
                                        <option value="TRANSPORT CAR WORKER">TRANSPORT CAR WORKER</option>
                                        <option value="PACKAGING WORKER">PACKAGING WORKER</option>
                                    </select>
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="flex flex-col">
                                        <label className="text-[9px] uppercase font-black text-gray-400 mb-1 ml-1 tracking-widest flex items-center gap-1"><Building size={10}/> Office</label>
                                        <select value={item.processing_office || "AL ISLAH INT"} onChange={(e) => handleInlineUpdate(item.id, 'processing_office', e.target.value)} className="border border-indigo-200 p-3 rounded-xl bg-white text-xs font-bold text-indigo-700 w-full outline-none shadow-sm transition">
                                            <option value="AL ISLAH INT">AL ISLAH INT</option>
                                            <option value="REZA VAI">REZA VAI</option>
                                        </select>
                                    </div>
                                    <div className="flex flex-col">
                                        <label className="text-[9px] uppercase font-black text-gray-400 mb-1 ml-1 tracking-widest flex items-center gap-1"><MapPin size={10}/> Status</label>
                                        <select value={item.visa_submission_status || "MOFA DONE"} onChange={(e) => handleInlineUpdate(item.id, 'visa_submission_status', e.target.value)} className={`border p-3 rounded-xl bg-white text-xs font-black w-full outline-none shadow-sm transition ${item.visa_submission_status === 'ISSUE VISA' ? 'text-blue-700 border-blue-300' : 'text-gray-700 border-gray-300'}`}>
                                            <option value="MOFA DONE">MOFA DONE</option>
                                            <option value="SEND TO OFFICE">SEND TO OFFICE</option>
                                            <option value="ISSUE VISA">ISSUE VISA</option>
                                        </select>
                                    </div>
                                </div>
                            </div>
                            
                            {/* 🚀 ACTIONS Mobile */}
                            <div className="mt-4 pt-4 border-t border-dashed border-gray-300 flex gap-2">
                                {item.visa_submission_status === 'ISSUE VISA' ? (
                                    item.is_pp_received ? (
                                        <button onClick={() => handleInlineUpdate(item.id, 'is_pp_received', false)} className="flex-1 bg-emerald-100 text-emerald-700 border border-emerald-300 py-3.5 rounded-xl text-xs font-black uppercase tracking-widest flex items-center justify-center gap-2 hover:bg-emerald-200 transition">
                                            <CheckCircle2 size={16}/> PASSPORT RECEIVED
                                        </button>
                                    ) : (
                                        <button onClick={() => handleReceivePP(item)} className="flex-1 bg-gray-800 text-white py-3.5 rounded-xl text-xs font-black uppercase tracking-widest active:scale-95 shadow-md flex justify-center items-center gap-2 transition">
                                            RECEIVE PASSPORT
                                        </button>
                                    )
                                ) : (
                                    <button onClick={() => handleImportantToggle(item)} className={`flex-1 py-3.5 rounded-xl text-xs font-black uppercase tracking-widest active:scale-95 shadow-md flex justify-center items-center gap-2 transition border ${item.is_important ? 'bg-orange-100 text-orange-700 border-orange-300' : 'bg-gray-100 text-gray-600 border-gray-200'}`}>
                                        {item.is_important ? '🌟 IMPORTANT' : '⭐ MARK IMPORTANT'}
                                    </button>
                                )}

                                <button onClick={() => handleRemoveFromExcel(item)} className="bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 px-4 py-3.5 rounded-xl transition-colors flex items-center justify-center shadow-sm">
                                    <Trash2 size={18} />
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            </>
        )}
      </div>

      <div className="absolute left-[-9999px] top-0 pointer-events-none">
          <div ref={reportRef} className="w-[1200px] bg-white p-12 font-sans" style={{ width: '1200px', backgroundColor: '#ffffff' }}>
              <div className="text-center mb-8 border-b-4 border-blue-900 pb-6">
                  <h1 className="text-5xl font-black text-blue-900 uppercase tracking-wider">AL ISLAH INT.</h1>
                  <p className="text-xl font-bold text-gray-600 mt-2 tracking-widest uppercase">RL - 1628</p>
                  <h2 className="text-2xl font-bold text-gray-800 mt-4 bg-gray-100 inline-block px-6 py-2 rounded-xl border border-gray-200">
                      Visa Processing Status: <span className="text-blue-700">{filterStatus}</span> ({selectedCountry})
                  </h2>
              </div>
              
              <table className="w-full border-collapse border-2 border-gray-400">
                  <thead>
                      <tr className="bg-gray-200 text-gray-900 text-sm uppercase tracking-wider">
                          <th className="border border-gray-400 p-4 text-center font-black w-[60px]">SL</th>
                          <th className="border border-gray-400 p-4 font-black">Candidate Name</th>
                          <th className="border border-gray-400 p-4 font-black w-[160px]">Passport No</th>
                          <th className="border border-gray-400 p-4 font-black w-[250px]">Takamol Trade</th>
                          <th className="border border-gray-400 p-4 font-black text-center w-[180px]">Validity</th>
                          <th className="border border-gray-400 p-4 font-black w-[180px]">Status</th>
                      </tr>
                  </thead>
                  <tbody>
                      {filteredAndSortedPassports.map((item, index) => (
                          <tr key={item.id} className={`text-base ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
                              <td className="border border-gray-300 p-4 text-center font-bold text-gray-600">{index + 1}</td>
                              <td className="border border-gray-300 p-4 font-black text-gray-800 uppercase">{item.name}</td>
                              <td className="border border-gray-300 p-4 font-mono font-bold text-blue-700">{item.passport_no}</td>
                              <td className="border border-gray-300 p-4 font-bold text-gray-700">{item.takamol_status || "-"}</td>
                              
                              <td className="border border-gray-300 p-4 text-center font-bold">
                                  {item.medical_date ? (() => {
                                      const medDate = new Date(item.medical_date);
                                      const expiryDate = new Date(medDate.getTime() + 88 * 24 * 60 * 60 * 1000);
                                      const today = new Date();
                                      today.setHours(0, 0, 0, 0); 
                                      const diffTime = expiryDate.getTime() - today.getTime();
                                      const daysLeft = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                                      if (daysLeft > 0) return <span className="text-emerald-700">{daysLeft} Days Left</span>;
                                      if (daysLeft === 0) return <span className="text-red-600">Expires Today</span>;
                                      return <span className="text-red-600">Expired</span>;
                                  })() : "N/A"}
                              </td>

                              <td className={`border border-gray-300 p-4 font-black ${item.visa_submission_status === 'ISSUE VISA' ? 'text-blue-700' : 'text-gray-800'}`}>
                                  {item.visa_submission_status || "MOFA DONE"}
                              </td>
                          </tr>
                      ))}
                  </tbody>
              </table>

              <div className="mt-10 flex justify-between items-center text-gray-500 font-bold border-t-2 border-gray-200 pt-6">
                  <p className="text-lg">Total Records: <span className="text-black font-black">{filteredAndSortedPassports.length}</span></p>
                  <div className="text-right">
                      <p>Date: {new Date().toLocaleDateString('en-GB')}</p>
                      <p className="text-xs font-semibold mt-1 uppercase tracking-widest text-gray-400">System Generated Report</p>
                  </div>
              </div>
          </div>
      </div>
    </div>
  );
}