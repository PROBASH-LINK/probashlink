// ফাইল পাথ: src/app/management/dashboard/work-management/page.tsx
"use client";

import { useState, useEffect, useCallback, useMemo, useDeferredValue } from "react";
import { supabase } from "@/lib/supabase";
import { 
  Loader2, Search, Briefcase, X, Trash2, 
  MapPin, UserCheck, Wallet, ChevronDown, CheckCircle2,
  IdCard, PhoneCall
} from "lucide-react";
import toast, { Toaster } from "react-hot-toast";
import Swal from "sweetalert2";
import { useCountry } from "@/context/CountryContext"; 

// 🚀 ম্যানেজারদের আসল WhatsApp নাম্বার
const MANAGER_PHONES: Record<string, string> = {
    "SHAWON": "+8801313384227",
    "SUBHAN": "+966546326248",
    "SANY": "+966545267691"
};

const STATUS_OPTIONS = ["In Room", "In Work", "Kafela Done"]; 
const MANAGER_OPTIONS = ["SHAWON", "SUBHAN", "SANY"]; 

// 🚀 UltraMsg API ফাংশনসমূহ
const sendUltraMsgText = async (phone: string, text: string) => {
    try {
        const formData = new URLSearchParams();
        formData.append('token', 'j4wmrhbthtv5m0w5');
        formData.append('to', phone);
        formData.append('body', text);
        await fetch('https://api.ultramsg.com/instance165313/messages/chat', { method: 'POST', body: formData });
    } catch(e) {}
};

const sendUltraMsgDocument = async (phone: string, docUrl: string, filename: string, caption: string) => {
    try {
        const formData = new URLSearchParams();
        formData.append('token', 'j4wmrhbthtv5m0w5');
        formData.append('to', phone);
        formData.append('document', docUrl);
        formData.append('filename', filename);
        formData.append('caption', caption);
        await fetch('https://api.ultramsg.com/instance165313/messages/document', { method: 'POST', body: formData });
    } catch(e) {}
};

const sendUltraMsgImage = async (phone: string, imageUrl: string, caption: string) => {
    try {
        const formData = new URLSearchParams();
        formData.append('token', 'j4wmrhbthtv5m0w5');
        formData.append('to', phone);
        formData.append('image', imageUrl); 
        formData.append('caption', caption);
        await fetch('https://api.ultramsg.com/instance165313/messages/image', { method: 'POST', body: formData });
    } catch(e) {}
};

export default function WorkManagementPage() {
  const { selectedCountry } = useCountry(); 

  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<any>(null);
  
  const [deliveredPassports, setDeliveredPassports] = useState<any[]>([]);
  const [costsData, setCostsData] = useState<any>({});
  
  // ⚡ Search Optimization States
  const [searchTerm, setSearchTerm] = useState("");
  const deferredSearchTerm = useDeferredValue(searchTerm);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedCandidate, setSelectedCandidate] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);

  const [jobCost, setJobCost] = useState<number | string>(""); 
  const [otherCost, setOtherCost] = useState<number | string>(""); 

  const notifyManagerWithDocument = async (phone: string, item: any, message: string) => {
      const isPdf = item.passport_scan?.toLowerCase().endsWith('.pdf');
      const safeName = item.name ? item.name.replace(/[^a-zA-Z0-9]/g, '_') : 'Client';
      
      if (item.passport_scan) {
          if (isPdf) {
              await sendUltraMsgDocument(phone, item.passport_scan, `${safeName}_Passport.pdf`, message);
          } else {
              await sendUltraMsgImage(phone, item.passport_scan, message);
          }
      } else {
          await sendUltraMsgText(phone, message);
      }
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
        const { data: passports, error } = await supabase.from('passport_list')
            // 🚀 flight_date কলামটি যুক্ত করা হয়েছে
            .select('id, name, passport_no, staff, category, amount, due, ksa_status, ksa_status_note, show_in_work_mgt, iqama_no, passport_scan, mobile, flight_date')
            .eq('status', 'Delivered')
            .eq('show_in_work_mgt', true) 
            .eq('country', selectedCountry) 
            .order('id', { ascending: false });

        if (error) throw error;

        if (passports) {
            setDeliveredPassports(passports);
            const passportIds = passports.map(p => p.id);
            if(passportIds.length > 0){
                const { data: costs } = await supabase.from('passport_costs').select('passport_id, job_arrangement_cost, other_costs').in('passport_id', passportIds);
                const costMap: any = {};
                if (costs) costs.forEach(c => { costMap[c.passport_id] = c; });
                setCostsData(costMap);
            }
        }
    } catch (error) { console.error("Fetch Error:", error); }
    setLoading(false);
  }, [selectedCountry]);

  useEffect(() => {
    const session = localStorage.getItem("currentUser");
    if (!session) return window.location.replace("/management/login");
    setCurrentUser(JSON.parse(session));
    fetchData();
  }, [fetchData]);

  // =======================================================
  // 🚀 Daily "In Room" > 3 Days Reminder (11:00 AM)
  // =======================================================
  useEffect(() => {
    const checkInRoomAlerts = async () => {
        const now = new Date();
        if (now.getHours() === 11 && now.getMinutes() === 0) { 
            const todayStr = now.toISOString().split('T')[0];
            const lastSent = localStorage.getItem('inroom_daily_alert');
            
            if (lastSent !== todayStr && deliveredPassports.length > 0) {
                localStorage.setItem('inroom_daily_alert', todayStr);
                
                const trackingStr = localStorage.getItem('inroom_tracking') || '{}';
                const tracking = JSON.parse(trackingStr);
                
                for (let p of deliveredPassports) {
                    if (p.ksa_status === 'In Room' && p.ksa_status_note) {
                        const assignedTime = tracking[p.id];
                        if (assignedTime) {
                            const daysPassed = Math.floor((Date.now() - assignedTime) / (1000 * 60 * 60 * 24));
                            
                            if (daysPassed >= 3) {
                                const mngPhone = MANAGER_PHONES[p.ksa_status_note];
                                if (mngPhone) {
                                    const pCost = costsData[p.id] || {};
                                    const totalWorkCost = (pCost.job_arrangement_cost || 0) + (pCost.other_costs || 0);
                                    
                                    let costText = "";
                                    if (totalWorkCost > 0) {
                                        costText = `\n💰 *ওয়ার্ক কস্ট:* এই যাত্রীর পেছনে ইতিমধ্যে *${totalWorkCost.toLocaleString()} ৳* পেমেন্ট করা হয়েছে।\n`;
                                    }

                                    const msg = `⚠️ *কাজের আপডেট (জরুরী রিমাইন্ডার)*\n\n👤 যাত্রীর নাম: *${p.name}*\n🛂 পাসপোর্ট নং: *${p.passport_no}*\n💼 পেশা/ট্রেড: *${p.category}*\n\n📌 এই যাত্রী *${daysPassed} দিন* ধরে রুমে বসে আছেন।${costText}\nদয়া করে দ্রুত উনাকে কাজে দেওয়ার ব্যবস্থা করুন।`;
                                    
                                    await notifyManagerWithDocument(mngPhone, p, msg);
                                }
                            }
                        }
                    }
                }
            }
        }
    };

    const interval = setInterval(checkInRoomAlerts, 60000); 
    checkInRoomAlerts();
    return () => clearInterval(interval);
  }, [deliveredPassports, costsData]);


  const handleQuickUpdate = async (id: number, field: string, value: string, passportData?: any) => {
      setDeliveredPassports(prev => prev.map(p => p.id === id ? { ...p, [field]: value } : p));
      
      const { error } = await supabase.from('passport_list').update({ [field]: value }).eq('id', id);

      if (!error) {
          toast.success("Updated successfully!", { icon: '✅' });
          
          const tracking = JSON.parse(localStorage.getItem('inroom_tracking') || '{}');
          if (field === 'ksa_status') {
              if (value === 'In Room') tracking[id] = Date.now();
              else delete tracking[id]; 
              localStorage.setItem('inroom_tracking', JSON.stringify(tracking));
          }

          if (field === 'ksa_status_note' && value && passportData) {
              tracking[id] = Date.now(); 
              localStorage.setItem('inroom_tracking', JSON.stringify(tracking));

              const mngPhone = MANAGER_PHONES[value];
              if (mngPhone) {
                  // 🚀 Flight Date Formatting
                  const fDateStr = passportData.flight_date ? new Date(passportData.flight_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : "Not Available";
                  
                  const msg = `🛬 *এয়ারপোর্ট রিসিভ রিকোয়েস্ট!*\n\n👤 যাত্রীর নাম: *${passportData.name}*\n🛂 পাসপোর্ট নং: *${passportData.passport_no}*\n💼 পেশা/ট্রেড: *${passportData.category}*\n📞 ফোন: *${passportData.mobile || "N/A"}*\n📅 ফ্লাইট তারিখ: *${fDateStr}*\n\n📌 *${value}*, আপনাকে এই যাত্রীর কাজ ও কাফেলার দায়িত্ব দেওয়া হয়েছে। অনুগ্রহ করে উনাকে এয়ারপোর্ট থেকে রিসিভ করে ভালভাবে কাজ ও কাফেলা করার ব্যবস্থা গ্রহণ করুন।\n\n📄 *পাসপোর্ট কপি সংযুক্ত করা হলো।*`;

                  toast.promise(
                      notifyManagerWithDocument(mngPhone, passportData, msg),
                      { loading: 'Sending WhatsApp...', success: 'Message sent to Manager!', error: 'Failed to send message.' }
                  );
              } else {
                  toast.error(`WhatsApp number for ${value} not configured!`);
              }
          }
      } else {
          toast.error("Failed to update.");
          fetchData(); 
      }
  };

  // ⚡ Super Fast Iqama Update Logic (Uncontrolled DOM)
  const handleIqamaSubmit = async (item: any) => {
      const inputEl = document.getElementById(`iqama-${item.id}`) as HTMLInputElement;
      const newVal = inputEl?.value;
      if (!newVal || newVal === item.iqama_no) return; 

      setDeliveredPassports(prev => prev.map(p => p.id === item.id ? { ...p, iqama_no: newVal } : p));
      const { error } = await supabase.from('passport_list').update({ iqama_no: newVal }).eq('id', item.id);

      if (!error) {
          toast.success("Iqama updated & message sent!");
          if (item.ksa_status_note) {
              const mngPhone = MANAGER_PHONES[item.ksa_status_note];
              if (mngPhone) {
                  const msg = `✅ *ইকামা আপডেট!*\n\n👤 যাত্রীর নাম: *${item.name}*\n🛂 পাসপোর্ট নং: *${item.passport_no}*\n💼 পেশা/ট্রেড: *${item.category}*\n💳 নতুন ইকামা নং: *${newVal}*\n\n📌 এই যাত্রীর ইকামা নাম্বার আপডেট করা হয়েছে।`;
                  await notifyManagerWithDocument(mngPhone, item, msg);
              }
          }
      } else {
          toast.error("Failed to update Iqama.");
          fetchData();
      }
  };

  const handleHideFromPage = async (id: number, name: string) => {
      const result = await Swal.fire({
          title: 'লিস্ট থেকে সরাবেন?',
          text: `${name}-কে শুধুমাত্র এই লিস্ট থেকে সরানো হবে।`,
          icon: 'warning',
          showCancelButton: true,
          confirmButtonColor: '#ef4444',
          cancelButtonText: 'বাতিল',
          confirmButtonText: 'হ্যাঁ, সরান'
      });

      if (result.isConfirmed) {
          const { error } = await supabase.from('passport_list').update({ show_in_work_mgt: false }).eq('id', id);
          if (!error) {
              toast.success("Removed from Work Management.");
              fetchData();
          }
      }
  };

  const handleOpenModal = (candidate: any) => {
      const computedPaid = Math.max(0, parseFloat(candidate.amount || 0) - parseFloat(candidate.due || 0));
      setSelectedCandidate({ ...candidate, computedPaid });
      const existingCost = costsData[candidate.id] || {};
      setJobCost(existingCost.job_arrangement_cost || "");
      setOtherCost(existingCost.other_costs || "");
      setIsModalOpen(true);
  };

  const handleSaveCosts = async (e: React.FormEvent) => {
      e.preventDefault();
      setSubmitting(true);

      try {
          const { data: latestCost } = await supabase.from('passport_costs').select('*').eq('passport_id', selectedCandidate.id).maybeSingle();
          const existingCost = latestCost || {};

          const newJobCost = parseFloat(jobCost.toString()) || 0;
          const newOtherCost = parseFloat(otherCost.toString()) || 0;
          
          const workCostTotal = newJobCost + newOtherCost; 

          const totalCost = (existingCost.medical_cost || 0) + (existingCost.takamol_cost || 0) + (existingCost.mofa_police_bmet_cost || 0) + (existingCost.work_visa_cost || 0) + (existingCost.visa_processing_cost || 0) + (existingCost.ticket_cost || 0) + newJobCost + (existingCost.staff_commission || 0) + (existingCost.kafeel_refund || 0) + newOtherCost;
          const grossProfit = selectedCandidate.computedPaid - totalCost;

          const costPayload = { 
              passport_id: selectedCandidate.id, ...existingCost, job_arrangement_cost: newJobCost, other_costs: newOtherCost, total_cost: totalCost, gross_profit: grossProfit, updated_by: currentUser?.name || "Admin", country: selectedCountry 
          };
          delete costPayload.id; 

          if (existingCost.id) await supabase.from('passport_costs').update(costPayload).eq('id', existingCost.id);
          else await supabase.from('passport_costs').insert([costPayload]);
          
          toast.success("Costs Saved Successfully!");

          if (workCostTotal > 0 && selectedCandidate.ksa_status_note) {
              const mngPhone = MANAGER_PHONES[selectedCandidate.ksa_status_note];
              if (mngPhone) {
                  const costMsg = `💰 *কাজের পেমেন্ট আপডেট!*\n\n👤 যাত্রীর নাম: *${selectedCandidate.name}*\n🛂 পাসপোর্ট নং: *${selectedCandidate.passport_no}*\n💼 পেশা/ট্রেড: *${selectedCandidate.category}*\n\nএর বাবদ *${workCostTotal.toLocaleString()} ৳* পেমেন্ট করা হয়েছে। দয়া করে এনার কাজ ও কাফেলা ভালোভাবে বুঝিয়ে দেওয়ার জন্য বিশেষ ভাবে অনুরোধ করা হল।`;
                  await notifyManagerWithDocument(mngPhone, selectedCandidate, costMsg);
              }
          }

          setIsModalOpen(false);
          fetchData();
      } catch (err) { toast.error("Error saving costs."); }
      setSubmitting(false);
  };

  // ⚡ Super Fast Filtering and Sorting using useMemo & Deferred Search
  const sortedPassports = useMemo(() => {
      const lowerSearch = deferredSearchTerm.toLowerCase();
      const filtered = deliveredPassports.filter(p => 
          p.name.toLowerCase().includes(lowerSearch) || 
          p.passport_no.toLowerCase().includes(lowerSearch) || 
          p.staff.toLowerCase().includes(lowerSearch) || 
          (p.iqama_no && p.iqama_no.toLowerCase().includes(lowerSearch))
      );

      const getStatusWeight = (status: string) => {
          if (status === "Kafela Done") return 3;
          if (status === "In Work") return 2;
          return 1; 
      };

      return filtered.sort((a, b) => {
          const weightA = getStatusWeight(a.ksa_status);
          const weightB = getStatusWeight(b.ksa_status);
          if (weightA !== weightB) return weightA - weightB; 
          return b.id - a.id; 
      });
  }, [deliveredPassports, deferredSearchTerm]);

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
             </div>
        ) : sortedPassports.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 bg-white rounded-3xl border border-dashed border-gray-200">
                <div className="bg-gray-50 p-6 rounded-full mb-4"><Briefcase size={40} className="text-gray-300"/></div>
                <h3 className="text-lg font-black text-gray-700">কোনো ডাটা নেই</h3>
                <p className="text-sm text-gray-400 font-medium mt-1 text-center">Visa Issued পেজ থেকে পাসপোর্ট ডেলিভারি দিলে এখানে আসবে।</p>
            </div>
        ) : (
            <>
                {/* ================= DESKTOP TABLE ================= */}
                <div className="hidden lg:block bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
                    <table className="w-full text-left text-sm whitespace-nowrap">
                        <thead className="bg-slate-50 text-slate-500 font-black border-b border-gray-100 text-[10px] uppercase tracking-widest">
                            <tr>
                                <th className="px-6 py-4">Candidate Profile</th>
                                <th className="px-6 py-4">Trade & Iqama</th>
                                <th className="px-6 py-4">Work Status & Assignment</th>
                                <th className="px-6 py-4">Work Costs</th>
                                <th className="px-6 py-4 text-center">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                            {sortedPassports.map((item) => {
                                const costData = costsData[item.id] || {};
                                const c1 = costData.job_arrangement_cost || 0;
                                const c2 = costData.other_costs || 0;
                                const status = item.ksa_status || "In Room"; 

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
                                        <td className="px-6 py-4">
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center font-black text-lg border border-gray-200 shrink-0 shadow-sm" style={{ color: status === 'In Work' ? '#3b82f6' : status === 'Kafela Done' ? '#15803d' : '#4f46e5' }}>
                                                    {item.name.charAt(0)}
                                                </div>
                                                <div>
                                                    <p className="font-black text-gray-800 uppercase text-sm">{item.name}</p>
                                                    <p className="text-[11px] text-gray-500 font-bold mt-0.5 tracking-wider">🛂 {item.passport_no}</p>
                                                    <span className="text-[10px] text-gray-600 font-bold bg-white/80 px-1.5 py-0.5 rounded border border-gray-200 shadow-sm inline-block mt-1">
                                                        Staff: {item.staff}
                                                    </span>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <p className="font-black text-indigo-600 uppercase text-[10px] mb-1.5 tracking-widest">{item.category}</p>
                                            
                                            <div className="flex items-center opacity-80 hover:opacity-100 transition-opacity focus-within:opacity-100">
                                                <div className="flex items-center bg-white border border-gray-200 rounded-l-lg overflow-hidden shadow-sm">
                                                    <div className="px-2 text-gray-400"><IdCard size={14}/></div>
                                                    <input 
                                                        id={`iqama-${item.id}`} // ⚡ Fast Input Ref
                                                        type="text" 
                                                        defaultValue={item.iqama_no || ""} 
                                                        onBlur={(e) => {
                                                            if (e.target.value && e.target.value !== item.iqama_no) {
                                                                handleQuickUpdate(item.id, 'iqama_no', e.target.value);
                                                            }
                                                        }}
                                                        placeholder="Type Iqama No..."
                                                        className="text-xs font-bold text-gray-800 py-2 w-24 outline-none placeholder:font-normal placeholder:text-gray-300"
                                                    />
                                                </div>
                                                <button 
                                                    onClick={() => handleIqamaSubmit(item)} 
                                                    className="bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-2 rounded-r-lg text-xs font-bold transition shadow-sm active:scale-95"
                                                >
                                                    OK
                                                </button>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex items-center gap-2 w-64">
                                                <select 
                                                    value={status} 
                                                    onChange={(e) => handleQuickUpdate(item.id, 'ksa_status', e.target.value)}
                                                    className={`w-1/2 appearance-none font-bold text-[11px] px-3 py-2.5 rounded-lg border outline-none cursor-pointer shadow-sm text-center transition-colors ${selectClass}`}
                                                >
                                                    {STATUS_OPTIONS.map(opt => <option key={opt} value={opt} className="bg-white text-gray-800 font-semibold">{opt}</option>)}
                                                </select>
                                                
                                                <select 
                                                    value={item.ksa_status_note || ""} 
                                                    onChange={(e) => handleQuickUpdate(item.id, 'ksa_status_note', e.target.value, item)}
                                                    className="w-1/2 appearance-none bg-white text-gray-700 font-bold text-[11px] px-3 py-2.5 rounded-lg border border-gray-200 outline-none cursor-pointer shadow-sm text-center"
                                                >
                                                    <option value="" disabled>Assign To...</option>
                                                    {MANAGER_OPTIONS.map(name => <option key={name} value={name}>{name}</option>)}
                                                </select>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="bg-white border border-gray-200 shadow-sm rounded-xl p-2.5 w-32">
                                                <div className="flex justify-between items-center text-[10px] font-black uppercase mb-1.5">
                                                    <span className="text-gray-400">JOB C.</span>
                                                    <span className="text-red-600">{c1.toLocaleString()} ৳</span>
                                                </div>
                                                <div className="flex justify-between items-center text-[10px] font-black uppercase border-t border-dashed border-gray-200 pt-1.5">
                                                    <span className="text-gray-400">OTHER</span>
                                                    <span className="text-orange-500">{c2.toLocaleString()} ৳</span>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 text-center">
                                            <div className="flex items-center justify-center gap-2 opacity-80 group-hover:opacity-100 transition-opacity">
                                                <button onClick={() => handleOpenModal(item)} className="p-2.5 bg-white text-gray-600 rounded-xl border border-gray-200 shadow-sm hover:bg-gray-50 transition-all transform hover:scale-105" title="Manage Costs">
                                                    <Wallet size={16}/>
                                                </button>
                                                <button onClick={() => handleHideFromPage(item.id, item.name)} className="p-2.5 bg-white text-red-500 rounded-xl border border-red-100 shadow-sm hover:bg-red-50 hover:border-red-200 transition-all transform hover:scale-105" title="Remove from view">
                                                    <Trash2 size={14}/>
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

                        const cardClass = status === "In Work" ? "bg-blue-50/50 border-blue-200" : status === "Kafela Done" ? "bg-green-50/60 border-green-200" : "bg-white border-gray-100";
                        const selectClass = status === "In Work" ? "bg-blue-100 text-blue-800 border-blue-200" : status === "Kafela Done" ? "bg-green-600 text-white border-green-700" : "bg-yellow-50 text-yellow-800 border-yellow-200";

                        return (
                        <div key={item.id} className={`p-5 rounded-[1.5rem] border shadow-sm relative overflow-hidden transition-all duration-300 ${cardClass}`}>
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
                            
                            <div className="mb-4 bg-white/80 p-3 rounded-xl border border-gray-200 shadow-sm">
                                <p className="text-[10px] font-black text-indigo-500 uppercase tracking-widest mb-2">{item.category}</p>
                                <div className="flex items-center">
                                    <div className="flex items-center gap-1.5 text-gray-500 pl-2">
                                        <IdCard size={14} />
                                        <span className="text-[10px] font-black uppercase tracking-widest">Iqama:</span>
                                    </div>
                                    <input 
                                        id={`mob-iqama-${item.id}`} // ⚡ Fast Input Ref
                                        type="text" 
                                        defaultValue={item.iqama_no || ""} 
                                        onBlur={(e) => {
                                            if (e.target.value && e.target.value !== item.iqama_no) {
                                                handleQuickUpdate(item.id, 'iqama_no', e.target.value);
                                            }
                                        }}
                                        placeholder="Type No..."
                                        className="text-xs font-bold text-gray-800 bg-transparent text-right flex-1 px-2 outline-none focus:text-indigo-600 placeholder:font-normal placeholder:text-gray-300"
                                    />
                                    <button onClick={() => {
                                        const val = (document.getElementById(`mob-iqama-${item.id}`) as HTMLInputElement)?.value;
                                        if (val) handleIqamaSubmit({...item, iqama_no: val});
                                    }} className="bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-lg text-[10px] font-bold shadow-sm active:scale-95 transition">OK</button>
                                </div>
                            </div>

                            <div className="flex items-center justify-end mb-4 text-right">
                                <div>
                                    <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-0.5">Staff Agent</p>
                                    <p className="font-bold text-gray-700 text-xs bg-white/60 px-2 py-0.5 rounded border border-gray-100">{item.staff}</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3 mb-4">
                                <div>
                                    <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1.5 ml-1">Status</p>
                                    <div className="relative">
                                        <select 
                                            value={status} 
                                            onChange={(e) => handleQuickUpdate(item.id, 'ksa_status', e.target.value)}
                                            className={`w-full appearance-none font-bold text-xs text-center py-3 rounded-xl border outline-none shadow-sm transition-colors ${selectClass}`}
                                        >
                                            {STATUS_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                                        </select>
                                    </div>
                                </div>
                                <div>
                                    <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1.5 ml-1">Assigned Manager</p>
                                    <div className="relative">
                                        <select 
                                            value={item.ksa_status_note || ""} 
                                            onChange={(e) => handleQuickUpdate(item.id, 'ksa_status_note', e.target.value, item)}
                                            className="w-full appearance-none bg-white text-gray-800 text-center font-bold text-xs py-3 rounded-xl border border-gray-200 outline-none shadow-sm"
                                        >
                                            <option value="" disabled>Assign To...</option>
                                            {MANAGER_OPTIONS.map(name => <option key={name} value={name}>{name}</option>)}
                                        </select>
                                    </div>
                                </div>
                            </div>
                            
                            <div className="flex justify-between items-center text-[11px] font-black uppercase border-t border-dashed border-gray-200 pt-4 mb-4">
                                <span className="text-red-500 bg-white shadow-sm px-3 py-1.5 rounded-lg border border-red-100">C1: {(costData.job_arrangement_cost || 0).toLocaleString()} ৳</span>
                                <span className="text-orange-500 bg-white shadow-sm px-3 py-1.5 rounded-lg border border-orange-100">C2: {(costData.other_costs || 0).toLocaleString()} ৳</span>
                            </div>

                            <button onClick={() => handleOpenModal(item)} className="w-full py-3.5 bg-slate-800 hover:bg-black rounded-xl text-xs font-black tracking-widest text-white shadow-md active:scale-95 transition flex justify-center items-center gap-2">
                                <Wallet size={14}/> SETUP WORK COSTS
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