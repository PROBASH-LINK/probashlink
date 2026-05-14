// ফাইল পাথ: src/app/management/dashboard/work-management/page.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { 
  Loader2, Search, Briefcase, X, Edit3, Trash2, 
  MapPin, UserCheck, Wallet, ChevronDown, CheckCircle2,
  IdCard
} from "lucide-react";
import toast, { Toaster } from "react-hot-toast";
import Swal from "sweetalert2";
import { useCountry } from "@/context/CountryContext"; // 🚀 ১. গ্লোবাল দেশ ইম্পোর্ট

const STATUS_OPTIONS = ["In Room", "In Work", "Kafela Done"]; // Changed from KSA_STATUS to generic
const MANAGER_OPTIONS = ["SHAWON", "SUBHAN", "RABBIR AHMED", "SANY"];

export default function WorkManagementPage() {
  const { selectedCountry } = useCountry(); // 🚀 ২. টগলে সিলেক্ট করা দেশ

  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<any>(null);
  
  const [deliveredPassports, setDeliveredPassports] = useState<any[]>([]);
  const [costsData, setCostsData] = useState<any>({});
  const [searchTerm, setSearchTerm] = useState("");

  // Modal States
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedCandidate, setSelectedCandidate] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);

  // Cost Form States
  const [jobCost, setJobCost] = useState<number | string>(""); 
  const [otherCost, setOtherCost] = useState<number | string>(""); 

  // 🚀 ৩. Data Fetching-এ country filter যুক্ত করা হলো
  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
        const { data: passports, error } = await supabase.from('passport_list')
            .select('id, name, passport_no, staff, category, amount, due, ksa_status, ksa_status_note, show_in_work_mgt, iqama_no')
            .eq('status', 'Delivered')
            .eq('show_in_work_mgt', true) // Soft hide logic
            .eq('country', selectedCountry) // 🚀 Magic Filter!
            .order('id', { ascending: false });

        if (error) throw error;

        if (passports) {
            setDeliveredPassports(passports);
            const passportIds = passports.map(p => p.id);
            if(passportIds.length > 0){
                const { data: costs } = await supabase
                    .from('passport_costs')
                    .select('*')
                    .in('passport_id', passportIds);

                const costMap: any = {};
                if (costs) costs.forEach(c => { costMap[c.passport_id] = c; });
                setCostsData(costMap);
            }
        } else {
            setDeliveredPassports([]);
            setCostsData({});
        }
    } catch (error) {
        console.error("Fetch Error:", error);
    }
    setLoading(false);
  }, [selectedCountry]); // 🚀 ৪. Dependency-তে selectedCountry যুক্ত করা হলো

  useEffect(() => {
    const session = localStorage.getItem("currentUser");
    if (!session) {
      window.location.href = "/management/login";
      return;
    }
    setCurrentUser(JSON.parse(session));
    fetchData();
  }, [fetchData]); // 🚀 দেশ চেঞ্জ হলে অটো রিফ্রেশ হবে

  // 🎯 Quick Inline Update (For Select & Iqama Input)
  const handleQuickUpdate = async (id: number, field: string, value: string) => {
      const { error } = await supabase.from('passport_list')
          .update({ [field]: value })
          .eq('id', id);

      if (!error) {
          toast.success("Updated successfully!", { icon: '✅', style: { borderRadius: '10px', background: '#333', color: '#fff' } });
          fetchData();
      } else {
          toast.error("Failed to update.");
      }
  };

  // 🎯 Soft Delete Logic
  const handleHideFromPage = async (id: number, name: string) => {
      const result = await Swal.fire({
          title: 'রিমুভ করতে চান?',
          html: `<span class="text-sm text-gray-600"><b>${name}</b>-কে শুধুমাত্র এই লিস্ট থেকে সরিয়ে দেওয়া হবে। মেইন ডাটাবেসে কোনো পরিবর্তন হবে না।</span>`,
          icon: 'warning',
          showCancelButton: true,
          confirmButtonColor: '#ef4444',
          cancelButtonColor: '#64748b',
          confirmButtonText: 'হ্যাঁ, সরিয়ে দাও',
          cancelButtonText: 'বাতিল',
          customClass: { popup: 'rounded-2xl' }
      });

      if (result.isConfirmed) {
          const { error } = await supabase.from('passport_list')
              .update({ show_in_work_mgt: false }) 
              .eq('id', id);

          if (!error) {
              toast.success("Candidate removed from Work Mgt.");
              fetchData();
          }
      }
  };

  // 🎯 Cost Management Logic
  const handleOpenModal = (candidate: any) => {
      const computedPaid = Math.max(0, parseFloat(candidate.amount || 0) - parseFloat(candidate.due || 0));
      setSelectedCandidate({ ...candidate, computedPaid });
      const existingCost = costsData[candidate.id] || {};
      setJobCost(existingCost.job_arrangement_cost || "");
      setOtherCost(existingCost.other_costs || "");
      setIsModalOpen(true);
  };

  // 🚀 Save Costs logic
  const handleSaveCosts = async (e: React.FormEvent) => {
      e.preventDefault();
      setSubmitting(true);

      try {
          const { data: latestCost } = await supabase
              .from('passport_costs')
              .select('*')
              .eq('passport_id', selectedCandidate.id)
              .maybeSingle();

          const existingCost = latestCost || {};

          const newJobCost = parseFloat(jobCost.toString()) || 0;
          const newOtherCost = parseFloat(otherCost.toString()) || 0;

          const totalCost = 
              (existingCost.medical_cost || 0) + 
              (existingCost.takamol_cost || 0) + 
              (existingCost.mofa_police_bmet_cost || 0) + 
              (existingCost.work_visa_cost || 0) + 
              (existingCost.visa_processing_cost || 0) + 
              (existingCost.ticket_cost || 0) + 
              newJobCost + 
              (existingCost.staff_commission || 0) + 
              (existingCost.kafeel_refund || 0) + 
              newOtherCost;

          const grossProfit = selectedCandidate.computedPaid - totalCost;

          const costPayload = { 
              passport_id: selectedCandidate.id, 
              ...existingCost, 
              job_arrangement_cost: newJobCost, 
              other_costs: newOtherCost, 
              total_cost: totalCost, 
              gross_profit: grossProfit, 
              updated_by: currentUser?.name || "Admin",
              country: selectedCountry // 🚀 5. কস্ট সেভ করার সময় দেশ যুক্ত করা হলো
          };
          
          delete costPayload.id; 

          if (existingCost.id) {
              await supabase.from('passport_costs').update(costPayload).eq('id', existingCost.id);
          } else {
              await supabase.from('passport_costs').insert([costPayload]);
          }
          
          toast.success("Costs Saved Successfully!");
          setIsModalOpen(false);
          fetchData();
      } catch (err) { 
          toast.error("Error saving costs."); 
          console.error(err);
      }
      setSubmitting(false);
  };

  // Search Filter
  const filteredPassports = deliveredPassports.filter(p => 
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.passport_no.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.staff.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (p.iqama_no && p.iqama_no.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const getStatusWeight = (status: string) => {
      if (status === "Kafela Done") return 3;
      if (status === "In Work") return 2;
      return 1; // "In Room" (Default)
  };

  const sortedPassports = [...filteredPassports].sort((a, b) => {
      const weightA = getStatusWeight(a.ksa_status);
      const weightB = getStatusWeight(b.ksa_status);
      if (weightA !== weightB) {
          return weightA - weightB; // Ascending order
      }
      return b.id - a.id; // Keep newest first within the same status
  });

  return (
    <div className="w-full flex flex-col min-h-screen bg-[#F4F7FB] pb-24 font-sans">
      <Toaster position="top-center" />

      {/* ================= HEADER ================= */}
      <div className="bg-white/80 backdrop-blur-xl shadow-sm border-b sticky top-0 z-20 px-4 py-5 mb-6">
        <div className="flex flex-col md:flex-row justify-between items-center gap-4 max-w-7xl mx-auto">
            <div>
                <p className="text-gray-400 text-[10px] font-black uppercase tracking-widest mb-1">HQ Operations</p>
                <h1 className="text-2xl font-black text-gray-800 flex items-center gap-2">
                    <div className="bg-indigo-100 p-2 rounded-xl text-indigo-600"><Briefcase size={20}/></div>
                    Work Management <span className="text-indigo-600 text-xl">({selectedCountry})</span>
                </h1>
            </div>
            <div className="w-full md:w-80 relative group">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-indigo-500 transition-colors" size={18} />
                <input 
                    type="text" 
                    value={searchTerm} 
                    onChange={(e) => setSearchTerm(e.target.value)} 
                    placeholder="Search name, PP, Iqama..." 
                    className="w-full pl-10 pr-4 py-3 bg-gray-100 rounded-2xl text-sm outline-none border-2 border-transparent focus:border-indigo-500 focus:bg-white transition-all font-semibold shadow-sm" 
                />
            </div>
        </div>
      </div>

      <div className="px-4 max-w-7xl mx-auto w-full">
        {loading ? (
             <div className="flex flex-col justify-center items-center py-32 gap-4">
                 <Loader2 className="animate-spin text-indigo-600" size={48}/>
                 <p className="text-sm font-bold text-gray-400 uppercase tracking-widest animate-pulse">Loading Workspace...</p>
             </div>
        ) : sortedPassports.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 bg-white rounded-3xl border border-dashed border-gray-200">
                <div className="bg-gray-50 p-6 rounded-full mb-4"><Briefcase size={40} className="text-gray-300"/></div>
                <h3 className="text-lg font-black text-gray-700">No active work data found</h3>
                <p className="text-sm text-gray-400 font-medium mt-1 text-center">Deliver passports in {selectedCountry} to see them in this workspace.</p>
            </div>
        ) : (
            <>
                {/* ================= DESKTOP TABLE ================= */}
                <div className="hidden lg:block bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
                    <table className="w-full text-left text-sm whitespace-nowrap">
                        <thead className="bg-slate-50 text-slate-500 font-black border-b border-gray-100 text-[10px] uppercase tracking-widest">
                            <tr>
                                <th className="px-6 py-5">Candidate Profile</th>
                                <th className="px-6 py-5">Staff & Trade</th>
                                <th className="px-6 py-5">Status & Assignment</th>
                                <th className="px-6 py-5">Work Costs</th>
                                <th className="px-6 py-5 text-center">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                            {sortedPassports.map((item) => {
                                const costData = costsData[item.id] || {};
                                const c1 = costData.job_arrangement_cost || 0;
                                const c2 = costData.other_costs || 0;
                                const status = item.ksa_status || "In Room"; // Keeping 'ksa_status' logic but generalizing UI

                                const rowClass = status === "In Work" ? "bg-blue-50/40 hover:bg-blue-50/80" : 
                                                 status === "Kafela Done" ? "bg-green-50/60 hover:bg-green-100 opacity-95" : 
                                                 "bg-white hover:bg-indigo-50/30";
                                                 
                                const selectClass = status === "In Work" ? "bg-blue-100 text-blue-800 border-blue-200 focus:ring-blue-200" : 
                                                    status === "Kafela Done" ? "bg-green-700 text-white border-green-800 focus:ring-green-700 font-bold shadow-md" : 
                                                    "bg-indigo-50 text-indigo-800 border-indigo-100 focus:ring-indigo-200";
                                                    
                                const iconColor = status === "In Work" ? "text-blue-500" : 
                                                  status === "Kafela Done" ? "text-green-200" : 
                                                  "text-indigo-500";

                                return (
                                    <tr key={item.id} className={`transition-colors duration-300 group ${rowClass}`}>
                                        <td className="px-6 py-5">
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center font-black text-lg border border-gray-200 shrink-0 shadow-sm" style={{ color: status === 'In Work' ? '#3b82f6' : status === 'Kafela Done' ? '#15803d' : '#4f46e5' }}>
                                                    {item.name.charAt(0)}
                                                </div>
                                                <div>
                                                    <p className="font-black text-gray-800 uppercase text-sm">{item.name}</p>
                                                    <p className="text-[11px] text-gray-500 font-bold mt-0.5 tracking-wider">🛂 {item.passport_no}</p>
                                                    
                                                    <div className="mt-1.5 flex items-center gap-1.5 opacity-80 hover:opacity-100 transition-opacity focus-within:opacity-100">
                                                        <IdCard size={12} className="text-gray-400"/>
                                                        <input 
                                                            type="text" 
                                                            defaultValue={item.iqama_no || ""} 
                                                            onBlur={(e) => handleQuickUpdate(item.id, 'iqama_no', e.target.value)}
                                                            placeholder="Type Iqama No..."
                                                            className="text-[10px] font-bold text-gray-700 bg-white/60 border border-gray-200 rounded px-1.5 py-0.5 w-28 outline-none focus:border-indigo-400 focus:bg-white shadow-sm placeholder:font-normal placeholder:text-gray-300"
                                                        />
                                                    </div>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-5">
                                            <p className="font-black text-gray-700 uppercase text-xs mb-1">{item.category}</p>
                                            <span className="text-[10px] text-gray-600 font-bold bg-white/60 px-2 py-0.5 rounded-md border border-gray-200 shadow-sm">
                                                Staff: {item.staff}
                                            </span>
                                        </td>
                                        <td className="px-6 py-5">
                                            <div className="flex flex-col gap-2.5 w-44">
                                                <div className="relative">
                                                    <MapPin size={12} className={`absolute left-2.5 top-1/2 -translate-y-1/2 ${iconColor}`}/>
                                                    <select 
                                                        value={status} 
                                                        onChange={(e) => handleQuickUpdate(item.id, 'ksa_status', e.target.value)}
                                                        className={`w-full appearance-none font-bold text-xs pl-7 pr-8 py-2 rounded-lg border outline-none focus:ring-2 cursor-pointer shadow-sm transition-colors ${selectClass}`}
                                                    >
                                                        {STATUS_OPTIONS.map(opt => <option key={opt} value={opt} className="bg-white text-gray-800 font-semibold">{opt}</option>)}
                                                    </select>
                                                    <ChevronDown size={14} className={`absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none ${iconColor}`}/>
                                                </div>
                                                
                                                <div className="relative flex items-center bg-white/60 rounded-lg border border-gray-200 shadow-sm overflow-hidden">
                                                    <span className="bg-white px-2.5 py-2 text-[10px] font-black text-gray-500 uppercase border-r border-gray-200">By</span>
                                                    <select 
                                                        value={item.ksa_status_note || ""} 
                                                        onChange={(e) => handleQuickUpdate(item.id, 'ksa_status_note', e.target.value)}
                                                        className="w-full appearance-none bg-transparent text-gray-700 font-bold text-xs px-2 py-2 outline-none cursor-pointer"
                                                    >
                                                        <option value="" disabled>Select Manager</option>
                                                        {MANAGER_OPTIONS.map(name => <option key={name} value={name}>{name}</option>)}
                                                    </select>
                                                    <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"/>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-5">
                                            <div className="bg-white border border-gray-200 shadow-sm rounded-xl p-2 w-32">
                                                <div className="flex justify-between items-center text-[10px] font-black uppercase tracking-wider mb-1">
                                                    <span className="text-gray-400">C1:</span>
                                                    <span className="text-red-500">{c1.toLocaleString()} ৳</span>
                                                </div>
                                                <div className="flex justify-between items-center text-[10px] font-black uppercase tracking-wider border-t border-gray-100 pt-1">
                                                    <span className="text-gray-400">C2:</span>
                                                    <span className="text-orange-500">{c2.toLocaleString()} ৳</span>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-5 text-center">
                                            <div className="flex items-center justify-center gap-2 opacity-80 group-hover:opacity-100 transition-opacity">
                                                <button onClick={() => handleOpenModal(item)} className="p-2.5 bg-white text-gray-600 rounded-xl border border-gray-200 shadow-sm hover:bg-gray-50 transition-all transform hover:scale-105" title="Manage Costs">
                                                    <Wallet size={16}/>
                                                </button>
                                                <button onClick={() => handleHideFromPage(item.id, item.name)} className="p-2.5 bg-white text-red-500 rounded-xl border border-red-100 shadow-sm hover:bg-red-50 hover:border-red-200 transition-all transform hover:scale-105" title="Remove from view">
                                                    <Trash2 size={16}/>
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>

                {/* ================= MOBILE CARDS ================= */}
                <div className="lg:hidden space-y-4">
                    {sortedPassports.map((item) => {
                        const costData = costsData[item.id] || {};
                        const status = item.ksa_status || "In Room";

                        const cardClass = status === "In Work" ? "bg-gradient-to-br from-white to-blue-50/60 border-blue-200 shadow-blue-100/50" : 
                                          status === "Kafela Done" ? "bg-gradient-to-br from-white to-green-50/80 border-green-200 shadow-green-100/50 opacity-95" : 
                                          "bg-white border-gray-100 shadow-sm";
                                          
                        const selectClass = status === "In Work" ? "bg-blue-100 text-blue-800 border-blue-200" : 
                                            status === "Kafela Done" ? "bg-green-700 text-white border-green-800 font-bold shadow-md" : 
                                            "bg-indigo-50 text-indigo-800 border-indigo-100";
                                            
                        const iconColor = status === "In Work" ? "text-blue-500" : 
                                          status === "Kafela Done" ? "text-green-200" : 
                                          "text-indigo-400";

                        return (
                        <div key={item.id} className={`p-5 rounded-3xl border relative overflow-hidden transition-all duration-300 ${cardClass}`}>
                            <div className="flex justify-between items-start mb-4 border-b border-gray-100/50 pb-4">
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center font-black text-lg border border-gray-200 shrink-0 shadow-sm" style={{ color: status === 'In Work' ? '#3b82f6' : status === 'Kafela Done' ? '#15803d' : '#4f46e5' }}>
                                        {item.name.charAt(0)}
                                    </div>
                                    <div>
                                        <h3 className="font-black text-gray-800 uppercase text-base leading-tight">{item.name}</h3>
                                        <p className="font-bold text-gray-400 text-xs mt-0.5 tracking-wider">🛂 {item.passport_no}</p>
                                    </div>
                                </div>
                                <button onClick={() => handleHideFromPage(item.id, item.name)} className="p-2 text-gray-400 hover:text-red-500 bg-white shadow-sm border border-gray-100 rounded-full transition-colors">
                                    <X size={16}/>
                                </button>
                            </div>
                            
                            <div className="mb-4 flex items-center justify-between bg-white/80 p-2.5 rounded-xl border border-gray-200 shadow-sm">
                                <div className="flex items-center gap-1.5 text-gray-500">
                                    <IdCard size={14} />
                                    <span className="text-[10px] font-black uppercase tracking-widest">Iqama</span>
                                </div>
                                <input 
                                    type="text" 
                                    defaultValue={item.iqama_no || ""} 
                                    onBlur={(e) => handleQuickUpdate(item.id, 'iqama_no', e.target.value)}
                                    placeholder="Type to save..."
                                    className="text-xs font-bold text-gray-800 bg-transparent text-right w-36 outline-none focus:text-indigo-600 placeholder:font-normal placeholder:text-gray-300"
                                />
                            </div>

                            <div className="flex items-center justify-between mb-4 bg-white/60 p-3 rounded-2xl border border-gray-100 shadow-sm">
                                <div>
                                    <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-0.5">Trade</p>
                                    <p className="font-black text-gray-700 text-xs uppercase">{item.category}</p>
                                </div>
                                <div className="text-right">
                                    <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-0.5">Staff</p>
                                    <p className="font-bold text-gray-700 text-xs">{item.staff}</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3 mb-4">
                                <div>
                                    <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1.5 ml-1">Status</p>
                                    <div className="relative">
                                        <select 
                                            value={status} 
                                            onChange={(e) => handleQuickUpdate(item.id, 'ksa_status', e.target.value)}
                                            className={`w-full appearance-none font-bold text-xs pl-3 pr-8 py-2.5 rounded-xl border outline-none transition-colors shadow-sm ${selectClass}`}
                                        >
                                            {STATUS_OPTIONS.map(opt => <option key={opt} value={opt} className="bg-white text-gray-800 font-semibold">{opt}</option>)}
                                        </select>
                                        <ChevronDown size={14} className={`absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none ${iconColor}`}/>
                                    </div>
                                </div>
                                <div>
                                    <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1.5 ml-1">Assigned By</p>
                                    <div className="relative">
                                        <select 
                                            value={item.ksa_status_note || ""} 
                                            onChange={(e) => handleQuickUpdate(item.id, 'ksa_status_note', e.target.value)}
                                            className="w-full appearance-none bg-white text-gray-700 font-bold text-xs pl-3 pr-8 py-2.5 rounded-xl border border-gray-200 outline-none shadow-sm"
                                        >
                                            <option value="" disabled>Select</option>
                                            {MANAGER_OPTIONS.map(name => <option key={name} value={name}>{name}</option>)}
                                        </select>
                                        <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"/>
                                    </div>
                                </div>
                            </div>
                            
                            <div className="flex justify-between items-center text-[11px] font-black uppercase border-t border-dashed border-gray-200 pt-4 mb-4">
                                <span className="text-red-500 bg-white shadow-sm px-3 py-1.5 rounded-lg border border-red-100">C1: {(costData.job_arrangement_cost || 0).toLocaleString()} ৳</span>
                                <span className="text-orange-500 bg-white shadow-sm px-3 py-1.5 rounded-lg border border-orange-100">C2: {(costData.other_costs || 0).toLocaleString()} ৳</span>
                            </div>

                            <button onClick={() => handleOpenModal(item)} className="w-full py-3.5 bg-slate-800 rounded-xl text-xs font-black tracking-widest text-white shadow-lg active:scale-95 transition flex justify-center items-center gap-2">
                                <Wallet size={16}/> EDIT WORK COSTS
                            </button>
                        </div>
                    )})}
                </div>
            </>
        )}
      </div>

      {/* ================= COST SETUP MODAL ================= */}
      {isModalOpen && selectedCandidate && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
              <div className="bg-white w-full max-w-sm rounded-[2rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
                  <div className="bg-indigo-600 p-6 flex justify-between items-center text-white relative overflow-hidden">
                      <div className="absolute -right-4 -top-4 w-24 h-24 bg-white/10 rounded-full blur-xl"></div>
                      <div className="relative z-10">
                          <h3 className="font-black text-sm uppercase tracking-widest flex items-center gap-2">
                              <Wallet size={18}/> Work Costs Setup
                          </h3>
                          <p className="text-[10px] text-indigo-200 font-bold mt-1 uppercase tracking-wider">
                              {selectedCandidate.name} ({selectedCountry})
                          </p>
                      </div>
                      <button onClick={() => setIsModalOpen(false)} className="relative z-10 p-2 bg-white/10 hover:bg-white/20 rounded-full transition"><X size={18}/></button>
                  </div>

                  <form onSubmit={handleSaveCosts} className="p-7 space-y-6">
                      <div className="space-y-5">
                          <div className="relative">
                              <label className="text-[10px] font-black text-red-500 uppercase tracking-widest mb-2 block ml-1">Cost 1 (Job Arrangement)</label>
                              <div className="relative flex items-center">
                                  <span className="absolute left-4 text-red-400 font-black">৳</span>
                                  <input type="number" value={jobCost} onChange={(e) => setJobCost(e.target.value)} className="w-full border-2 border-red-100 py-3.5 pl-8 pr-4 rounded-2xl outline-none focus:border-red-400 focus:bg-white font-black text-red-600 bg-red-50/50 transition-all text-lg" placeholder="0" />
                              </div>
                          </div>
                          <div className="relative">
                              <label className="text-[10px] font-black text-orange-500 uppercase tracking-widest mb-2 block ml-1">Cost 2 (Other Misc.)</label>
                              <div className="relative flex items-center">
                                  <span className="absolute left-4 text-orange-400 font-black">৳</span>
                                  <input type="number" value={otherCost} onChange={(e) => setOtherCost(e.target.value)} className="w-full border-2 border-orange-100 py-3.5 pl-8 pr-4 rounded-2xl outline-none focus:border-orange-400 focus:bg-white font-black text-orange-600 bg-orange-50/50 transition-all text-lg" placeholder="0" />
                              </div>
                          </div>
                      </div>

                      <button disabled={submitting} type="submit" className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-400 text-white py-4 rounded-2xl font-black uppercase tracking-widest text-xs flex items-center justify-center gap-2 shadow-xl shadow-indigo-200 active:scale-95 transition-all">
                          {submitting ? <Loader2 className="animate-spin" size={18}/> : <><CheckCircle2 size={18}/> SAVE COSTS</>}
                      </button>
                  </form>
              </div>
          </div>
      )}
    </div>
  );
}