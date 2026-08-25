// ফাইল পাথ: src/app/management/dashboard/delivery-ready-pp/page.tsx
"use client";

import { useState, useEffect, useCallback, useMemo, useDeferredValue, useRef } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import toast, { Toaster } from "react-hot-toast";
import Swal from "sweetalert2";
import { Search, Loader2, Plus, CheckCircle2, User, Building, Truck, Download, BellRing } from "lucide-react"; 
import { useAdmin } from "@/context/AdminContext"; 
import Link from "next/link"; 

export default function DeliveryReadyPage() {
  const router = useRouter();
  const { selectedAdmin } = useAdmin(); 

  const [passports, setPassports] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  
  const [searchPp, setSearchPp] = useState("");
  const deferredSearchPp = useDeferredValue(searchPp); 
  const [isAdding, setIsAdding] = useState(false);
  
  const [isDownloading, setIsDownloading] = useState(false);
  const [isSendingWA, setIsSendingWA] = useState(false); 
  
  const reportRef = useRef<HTMLDivElement>(null);

  const fetchPassports = useCallback(async () => {
    if (!selectedAdmin) return;
    setLoading(true);
    const sessionUser = JSON.parse(localStorage.getItem("currentUser") || "{}");
    if (sessionUser.role !== "Admin" && sessionUser.role !== "HR" && sessionUser.role !== "Super Admin" && sessionUser.role !== "Super HR") {
        return router.replace("/management/dashboard");
    }

    const { data, error } = await supabase
        .from('passport_list')
        .select('id, name, passport_no, staff, processing_office, status, visa_status, is_pp_received, ksa_status_note, amount, due, visa_issued_date, iqama_no')
        .eq('admin', selectedAdmin)
        .eq('is_pp_received', true)
        .neq('status', 'Delivered');

    if (!error && data) {
        setPassports(data);
    }
    setLoading(false);
  }, [router, selectedAdmin]); 

  useEffect(() => {
    const session = localStorage.getItem("currentUser");
    if (session) {
        setCurrentUser(JSON.parse(session));
        fetchPassports();
    }
  }, [fetchPassports]); 

  const handleAddPassport = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!searchPp.trim()) return toast.error("পাসপোর্ট নাম্বার লিখুন!");
      
      setIsAdding(true);
      const ppNo = searchPp.trim().toUpperCase();

      try {
          const { data: ppData, error: ppError } = await supabase.from('passport_list').select('id, name, is_pp_received, status').eq('passport_no', ppNo).eq('admin', selectedAdmin).maybeSingle();

          if (ppError) throw ppError;
          if (!ppData) { 
              toast.error(`এই পাসপোর্টটি ${selectedAdmin} অফিসে পাওয়া যায়নি!`); 
              setIsAdding(false); 
              return; 
          }
          if (ppData.is_pp_received && ppData.status !== 'Delivered') { 
              toast.error("আগেই লিস্টে অ্যাড করা হয়েছে!"); 
              setIsAdding(false); 
              setSearchPp(""); 
              return; 
          }

          const { error: updateError } = await supabase.from('passport_list').update({ 
              is_pp_received: true 
          }).eq('id', ppData.id);

          if (updateError) throw updateError;
          toast.success(`${ppData.name} Delivery Ready লিস্টে অ্যাড হয়েছে!`);
          setSearchPp(""); 
          fetchPassports(); 

      } catch (error: any) { 
          toast.error("সার্ভার এরর!"); 
      } finally { 
          setIsAdding(false); 
      }
  };

  const handleDelivered = async (item: any) => {
      const { value: formValues, isConfirmed } = await Swal.fire({
          title: 'ডেলিভারি ও ইকামা লিস্টে অ্যাড?',
          html: `
              <p class="text-sm text-gray-600 mb-4"><b>${item.name}</b> এর পাসপোর্ট ডেলিভারি করা হলে এটি অটোমেটিক <b>Iqama Pending</b> লিস্টে চলে যাবে।</p>
              
              <div class="text-left mt-4 bg-gray-50 p-4 rounded-xl border border-gray-200">
                  <label class="text-[11px] font-bold text-gray-500 uppercase tracking-widest">Flight Date (ফ্লাইটের তারিখ)</label>
                  <input type="date" id="flight-date" class="w-full border-2 border-gray-300 bg-white p-3 rounded-xl outline-none focus:border-emerald-500 font-bold text-indigo-700 mt-2 shadow-sm cursor-pointer transition" value="${new Date().toISOString().split('T')[0]}" required />
              </div>

              <div class="text-left mt-4 bg-gray-50 p-4 rounded-xl border border-gray-200">
                  <label class="text-[11px] font-bold text-gray-500 uppercase tracking-widest">Assign Person (Airport Receive)</label>
                  <select id="assign-select" class="w-full border-2 border-gray-300 bg-white p-3 rounded-xl outline-none focus:border-emerald-500 font-bold text-indigo-700 mt-2 shadow-sm cursor-pointer transition">
                      <option value="">-- None (No Assign) --</option>
                      <option value="RONI" ${item.ksa_status_note === 'RONI' ? 'selected' : ''}>RONI</option>
                      <option value="SANY" ${item.ksa_status_note === 'SANY' ? 'selected' : ''}>SANY</option>
                      <option value="SAWON" ${item.ksa_status_note === 'SAWON' ? 'selected' : ''}>SAWON</option>
                      <option value="MEHEDI" ${item.ksa_status_note === 'MEHEDI' ? 'selected' : ''}>MEHEDI</option>
                      <option value="RASHAD" ${item.ksa_status_note === 'RASHAD' ? 'selected' : ''}>RASHAD</option>
                  </select>
              </div>
          `,
          icon: 'info',
          showCancelButton: true,
          confirmButtonColor: '#10b981',
          cancelButtonColor: '#d33',
          confirmButtonText: 'হ্যাঁ, ডেলিভারি সম্পন্ন',
          cancelButtonText: 'বাতিল',
          preConfirm: () => {
              const fDate = (document.getElementById('flight-date') as HTMLInputElement).value;
              if(!fDate) {
                  Swal.showValidationMessage("ফ্লাইটের তারিখ দিতে হবে!");
                  return false;
              }
              return {
                  assignee: (document.getElementById('assign-select') as HTMLSelectElement).value,
                  flightDate: fDate
              };
          }
      });

      if (isConfirmed && formValues) {
          setPassports(prev => prev.filter(p => p.id !== item.id));
          
          const updatePayload: any = { 
              status: 'Delivered', 
              is_delivered: true,          
              is_in_visa_excel: true,      
              flight_date: formValues.flightDate 
          };
          
          if (formValues.assignee !== undefined) {
              updatePayload.ksa_status_note = formValues.assignee || null;
          }

          const { error } = await supabase.from('passport_list').update(updatePayload).eq('id', item.id);
          
          if (error) {
              toast.error("আপডেট ফেইল হয়েছে!");
              fetchPassports(); 
          } else {
              toast.success("পাসপোর্ট ডেলিভারি ও ইকামা লিস্টে পাঠানো সম্পন্ন হয়েছে!");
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
            quality: 1,
            backgroundColor: "#ffffff",
            pixelRatio: 2.5 
        });

        const link = document.createElement("a");
        link.href = dataUrl;
        link.download = `Delivery_Ready_Report_${selectedAdmin}_${Date.now()}.png`;
        link.click();
        
        toast.success("সফলভাবে ডাউনলোড হয়েছে!", { id: toastId });
    } catch (error) {
        console.error("Download Error:", error);
        toast.error("ডাউনলোড ফেইল হয়েছে!", { id: toastId });
    } finally {
        setIsDownloading(false);
    }
  };

  // 🚀 WhatsApp গ্রুপে (120363071218491589@g.us) রিমাইন্ডার পাঠানোর ফাংশন
  const handleSendDeliveryReminder = async () => {
    if (!reportRef.current || filteredPassports.length === 0) return;
    setIsSendingWA(true);
    const toastId = toast.loading("WhatsApp গ্রুপে ছবি সহ রিমাইন্ডার পাঠানো হচ্ছে...");

    try {
        const htmlToImage = await import('html-to-image');
        const dataUrl = await htmlToImage.toPng(reportRef.current, { 
            quality: 0.95, 
            backgroundColor: "#ffffff", 
            pixelRatio: 2.5 
        });
        
        const response = await fetch(dataUrl);
        const blob = await response.blob();
        
        const fileName = `delivery_ready_${selectedAdmin}_${Date.now()}.png`;
        const { error: uploadError } = await supabase.storage.from('receipts').upload(fileName, blob, { contentType: 'image/png', upsert: true });
        
        let imageUrl: string | null = null;
        if (!uploadError) {
            const { data: publicUrlData } = supabase.storage.from('receipts').getPublicUrl(fileName);
            imageUrl = publicUrlData.publicUrl;
        } else {
            imageUrl = dataUrl;
        }

        // 🎯 আপনার নির্ধারিত WhatsApp গ্রুপ আইডি
        const targetGroup = "120363071218491589@g.us";
        const instanceId = 'instance165313';
        const token = 'j4wmrhbthtv5m0w5';

        const caption = `🔔 *Delivery Ready Reminder (${selectedAdmin})*\n\n✅ এই পাসপোর্টগুলোর ম্যানপাওয়ার ও স্ট্যাম্পিং সম্পূর্ণ হয়েছে এবং ডেলিভারির জন্য রেডি আছে।\n\n⚡ দয়া করে দ্রুত বকেয়া পেমেন্ট ক্লিয়ার করে পাসপোর্ট ডেলিভারি নেওয়ার ব্যবস্থা করুন।\n\n🏢 *THAWABET RECRUITING AGENCY* (RL-1439)`;

        if (imageUrl) {
            const waParams = new URLSearchParams();
            waParams.append('token', token);
            waParams.append('to', targetGroup);
            waParams.append('image', imageUrl);
            waParams.append('caption', caption);

            await fetch(`https://api.ultramsg.com/${instanceId}/messages/image`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: waParams.toString()
            });
        }

        toast.success("সফলভাবে WhatsApp গ্রুপে রিমাইন্ডার পাঠানো হয়েছে!", { id: toastId });
    } catch (error) {
        console.error(error);
        toast.error("WhatsApp মেসেজ পাঠাতে সমস্যা হয়েছে!", { id: toastId });
    } finally {
        setIsSendingWA(false);
    }
  };

  const filteredPassports = useMemo(() => {
      return passports.filter(p => {
          if (p.iqama_no && p.iqama_no.trim() !== '') return false;
          if (deferredSearchPp && !p.passport_no.toLowerCase().includes(deferredSearchPp.toLowerCase()) && !p.name.toLowerCase().includes(deferredSearchPp.toLowerCase())) return false;
          return true;
      });
  }, [passports, deferredSearchPp]);

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-24 font-sans relative">
      <Toaster position="top-center" />

      {/* Header & Tabs */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-20 px-4 pt-4 mb-4">
        <div className="max-w-7xl mx-auto flex flex-col gap-4">
            <div className="flex justify-between items-end flex-wrap gap-4">
                <div>
                    <p className="text-emerald-500 text-[10px] font-bold uppercase tracking-widest flex items-center gap-1"><Truck size={12}/> Admin Dashboard</p>
                    <h1 className="text-xl font-extrabold text-gray-800">
                        Delivery Ready Passports <span className="text-emerald-600 text-lg">({selectedAdmin})</span> 📦
                    </h1>
                </div>
                
                <div className="w-full lg:w-auto flex flex-col md:flex-row gap-2">
                    
                    {/* 🚀 WhatsApp Reminder Button to 120363071218491589@g.us */}
                    <button 
                        onClick={handleSendDeliveryReminder} 
                        disabled={isSendingWA || filteredPassports.length === 0}
                        className="bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 rounded-lg text-sm font-bold shadow-md transition flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0 cursor-pointer active:scale-95"
                    >
                        {isSendingWA ? <Loader2 size={16} className="animate-spin"/> : <BellRing size={16}/>} 
                        <span>Send WA Group Reminder</span>
                    </button>

                    <button 
                        onClick={handleDownloadPNG} 
                        disabled={isDownloading || filteredPassports.length === 0}
                        className="bg-teal-600 hover:bg-teal-700 text-white px-4 py-2 rounded-lg text-sm font-bold shadow-md transition flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0 cursor-pointer active:scale-95"
                    >
                        {isDownloading ? <Loader2 size={16} className="animate-spin"/> : <Download size={16}/>} 
                        <span className="hidden sm:inline">Download</span> PNG
                    </button>

                    <form onSubmit={handleAddPassport} className="flex gap-2 w-full md:w-auto mt-2 md:mt-0">
                        <div className="relative w-full md:w-64">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                            <input 
                                required type="text" placeholder="Add by Passport No..." value={searchPp} onChange={(e) => setSearchPp(e.target.value)} 
                                className="w-full pl-9 pr-3 py-2 text-sm font-bold border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-emerald-500 bg-gray-50 uppercase placeholder:normal-case transition-all" 
                            />
                        </div>
                        <button disabled={isAdding} type="submit" className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-bold shadow-md transition flex items-center gap-1 disabled:opacity-70 shrink-0 cursor-pointer">
                            {isAdding ? <Loader2 size={16} className="animate-spin"/> : <Plus size={16}/>} Add
                        </button>
                    </form>
                </div>
            </div>
            
            {/* Tabs Section */}
            <div className="flex gap-4 md:gap-6 border-b border-gray-200 overflow-x-auto whitespace-nowrap scrollbar-hide mt-2 pb-1">
                <Link href="/management/dashboard/visa-apply" className="pb-2 px-1 text-xs md:text-sm font-bold uppercase tracking-wider text-gray-400 hover:text-gray-700 transition-colors cursor-pointer">
                    Apply Sheet
                </Link>
                <Link href="/management/dashboard/issued-visas" className="pb-2 px-1 text-xs md:text-sm font-bold uppercase tracking-wider text-gray-400 hover:text-gray-700 transition-colors cursor-pointer">
                    Issued Visas
                </Link>
                <div className="pb-2 px-1 text-xs md:text-sm font-bold uppercase tracking-wider border-b-2 border-emerald-600 text-emerald-600 cursor-default">
                    Delivery Ready <span className="ml-1 bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full text-[10px]">{filteredPassports.length}</span>
                </div>
                <Link href="/management/dashboard/iqama-pending" className="pb-2 px-1 text-xs md:text-sm font-bold uppercase tracking-wider text-gray-400 hover:text-gray-700 transition-colors cursor-pointer">
                    Iqama Pending
                </Link>
            </div>
        </div>
      </div>

      <div className="px-4 max-w-7xl mx-auto w-full">
        {loading ? (
             <div className="flex justify-center mt-20"><Loader2 className="animate-spin text-emerald-600" size={40}/></div>
        ) : filteredPassports.length === 0 ? (
            <div className="text-center mt-20 text-gray-400 font-bold flex flex-col items-center gap-2 animate-in zoom-in duration-300">
                <span className="text-4xl opacity-50">📦</span>
                ডেলিভারির জন্য কোনো পাসপোর্ট রেডি নেই।
            </div>
        ) : (
            <>
                {/* 💻 DESKTOP VIEW */}
                <div className="hidden md:block overflow-x-auto shadow-md rounded-lg border border-gray-300 animate-in fade-in duration-300">
                    <table className="w-full border-collapse text-left text-sm whitespace-nowrap">
                        <thead className="bg-gray-200 text-gray-700 text-[11px] font-black uppercase tracking-wider border-b-2 border-gray-300">
                            <tr>
                                <th className="border border-gray-300 px-4 py-3 text-center w-12">SL</th>
                                <th className="border border-gray-300 px-6 py-3 min-w-[200px]">Candidate Details</th>
                                <th className="border border-gray-300 px-6 py-3 min-w-[150px]">Staff / Agent</th>
                                <th className="border border-gray-300 px-6 py-3 min-w-[150px]">Processing Office</th>
                                <th className="border border-gray-300 px-4 py-3 text-center w-32">Days Passed</th>
                                <th className="border border-gray-300 px-6 py-3 text-center min-w-[160px]">Payment Status</th>
                                <th className="border border-gray-300 px-6 py-3 text-center min-w-[150px]">Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredPassports.map((item, index) => {
                                const paidAmount = (item.amount || 0) - (item.due || 0);
                                let daysPassed = 0;
                                if (item.visa_issued_date) {
                                    const diffTime = Math.abs(new Date().getTime() - new Date(item.visa_issued_date).getTime());
                                    daysPassed = Math.floor(diffTime / (1000 * 60 * 60 * 24));
                                }
                                
                                const isPaymentDue = daysPassed >= 0 && paidAmount < 50000;
                                const isExpiring = daysPassed >= 75;

                                return (
                                <tr key={item.id} className="bg-white hover:bg-emerald-50/30 transition-colors border-b border-gray-200">
                                    <td className="border border-gray-300 px-4 py-4 text-center font-bold text-gray-500">{index + 1}</td>
                                    <td className="border border-gray-300 px-6 py-4">
                                        <p className="font-black text-gray-800 uppercase">{item.name}</p>
                                        <p className="font-mono font-bold text-emerald-700 mt-1">🛂 {item.passport_no}</p>
                                    </td>
                                    <td className="border border-gray-300 px-6 py-4 font-bold text-gray-600">{item.staff}</td>
                                    <td className="border border-gray-300 px-6 py-4 font-black text-indigo-700">{item.processing_office || "-"}</td>
                                    
                                    <td className="border border-gray-300 px-4 py-4 text-center">
                                        <span className={`px-3 py-1.5 rounded-lg text-[11px] font-black ${isExpiring ? 'bg-red-100 text-red-700 border border-red-200 animate-pulse' : 'bg-blue-50 text-blue-700'}`}>
                                            {item.visa_issued_date ? `${daysPassed} Days` : 'N/A'}
                                        </span>
                                    </td>

                                    <td className="border border-gray-300 px-6 py-4 text-center">
                                        <div className="flex flex-col items-center justify-center gap-1.5 w-full">
                                            <span className="text-[10px] font-black text-emerald-600 uppercase">Paid: {paidAmount.toLocaleString()} ৳</span>
                                            {isPaymentDue ? (
                                                <span className="text-[9px] font-black text-red-600 bg-red-50 px-2 py-0.5 rounded border border-red-200 animate-pulse flex items-center gap-1">⚠️ Payment Due</span>
                                            ) : (
                                                <span className="text-[9px] font-bold text-gray-400 bg-gray-100 px-2 py-0.5 rounded border border-gray-200">✅ Clear</span>
                                            )}
                                        </div>
                                    </td>

                                    <td className="border border-gray-300 p-2 text-center">
                                        <button onClick={() => handleDelivered(item)} className="w-full bg-slate-900 hover:bg-black text-white py-2.5 rounded-lg text-xs font-black uppercase transition-transform active:scale-95 shadow-md flex justify-center items-center gap-1.5 cursor-pointer">
                                            <CheckCircle2 size={16}/> Mark Delivered
                                        </button>
                                    </td>
                                </tr>
                            )})}
                        </tbody>
                    </table>
                </div>

                {/* 📱 MOBILE VIEW */}
                <div className="md:hidden flex flex-col gap-4 mt-2 animate-in fade-in duration-300">
                    {filteredPassports.map((item, index) => {
                        const paidAmount = (item.amount || 0) - (item.due || 0);
                        let daysPassed = 0;
                        if (item.visa_issued_date) {
                            const diffTime = Math.abs(new Date().getTime() - new Date(item.visa_issued_date).getTime());
                            daysPassed = Math.floor(diffTime / (1000 * 60 * 60 * 24));
                        }
                        
                        const isPaymentDue = daysPassed >= 0 && paidAmount < 50000;
                        const isExpiring = daysPassed >= 75;

                        return (
                        <div key={`mob-${item.id}`} className={`p-5 rounded-2xl shadow-sm border ${isExpiring ? 'bg-red-50 border-red-200' : 'bg-white border-gray-200'} relative transition-colors`}>
                            <div className="flex justify-between items-start mb-4 border-b border-gray-100 pb-3">
                                <div>
                                    <span className="text-[10px] font-black bg-slate-800 text-white px-2 py-0.5 rounded mr-2 align-middle">#{index + 1}</span>
                                    <span className="font-black text-gray-800 uppercase text-base">{item.name}</span>
                                </div>
                                <span className="font-mono font-bold text-emerald-700 text-xs bg-emerald-50 px-2 py-1 rounded border border-emerald-200 block">{item.passport_no}</span>
                            </div>
                            
                            <div className="grid grid-cols-2 gap-3 mb-4 text-xs">
                                <div>
                                    <p className="text-gray-400 text-[9px] uppercase font-bold mb-0.5"><User size={10} className="inline mr-1"/> Staff</p>
                                    <p className="font-bold text-gray-700">{item.staff}</p>
                                </div>
                                <div>
                                    <p className="text-gray-400 text-[9px] uppercase font-bold mb-0.5"><Building size={10} className="inline mr-1"/> Office</p>
                                    <p className="font-black text-indigo-700">{item.processing_office || "-"}</p>
                                </div>
                            </div>

                            <div className="flex justify-between items-center bg-gray-50 p-3 rounded-xl border border-gray-100 mb-4">
                                <span className={`text-[10px] font-black ${isExpiring ? 'text-red-600' : 'text-blue-700'}`}>
                                    {item.visa_issued_date ? `${daysPassed} Days Passed` : 'N/A'}
                                </span>
                                <div className="flex items-center gap-1.5">
                                    <span className="text-[10px] font-black text-emerald-600">Paid: {paidAmount.toLocaleString()} ৳</span>
                                    {isPaymentDue && <span className="text-[14px]" title="Payment Due">⚠️</span>}
                                </div>
                            </div>
                            
                            <div className="pt-4 border-t border-dashed border-gray-200">
                                <button onClick={() => handleDelivered(item)} className="w-full bg-slate-900 text-white py-3.5 rounded-xl text-xs font-black uppercase tracking-widest active:scale-95 shadow-md flex justify-center items-center gap-2 transition cursor-pointer">
                                    <CheckCircle2 size={18}/> Mark as Delivered
                                </button>
                            </div>
                        </div>
                    )})}
                </div>
            </>
        )}
      </div>

      {/* ========================================================================= */}
      {/* 🚀 HIDDEN PRINTABLE REPORT TEMPLATE (WITH DAYS PASSED COLUMN) 🚀            */}
      {/* ========================================================================= */}
      <div className="fixed top-0 left-0 opacity-0 pointer-events-none -z-50 print:hidden">
          <div ref={reportRef} className="w-[1150px] bg-white p-12 font-sans" style={{ width: '1150px', backgroundColor: '#ffffff' }}>
              <div className="text-center mb-8 border-b-4 border-emerald-700 pb-6">
                  <h1 className="text-5xl font-black text-emerald-800 uppercase tracking-wider">THAWABET RECRUITING AGENCY</h1>
                  <p className="text-xl font-bold text-gray-600 mt-2 tracking-widest uppercase">RL - 1439</p>
                  <h2 className="text-2xl font-bold text-gray-800 mt-4 bg-emerald-50 inline-block px-8 py-2 rounded-xl border border-emerald-200">
                      Delivery Ready Passports ({selectedAdmin})
                  </h2>
              </div>
              
              <table className="w-full border-collapse border-2 border-gray-400">
                  <thead>
                      <tr className="bg-gray-200 text-gray-900 text-sm uppercase tracking-wider">
                          <th className="border border-gray-400 p-3.5 text-center font-black w-[50px]">SL</th>
                          <th className="border border-gray-400 p-3.5 font-black">Candidate Name</th>
                          <th className="border border-gray-400 p-3.5 font-black w-[150px]">Passport No</th>
                          <th className="border border-gray-400 p-3.5 font-black w-[180px]">Staff / Agent</th>
                          {/* 🚀 NEW: Days Passed Column in PNG */}
                          <th className="border border-gray-400 p-3.5 font-black w-[130px] text-center">Days Passed</th>
                          <th className="border border-gray-400 p-3.5 font-black w-[180px] text-center">Status</th>
                      </tr>
                  </thead>
                  <tbody>
                      {filteredPassports.map((item, index) => {
                          let daysPassed = 0;
                          if (item.visa_issued_date) {
                              const diffTime = Math.abs(new Date().getTime() - new Date(item.visa_issued_date).getTime());
                              daysPassed = Math.floor(diffTime / (1000 * 60 * 60 * 24));
                          }

                          return (
                          <tr key={item.id} className={`text-base ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
                              <td className="border border-gray-300 p-3.5 text-center font-bold text-gray-600">{index + 1}</td>
                              <td className="border border-gray-300 p-3.5 font-black text-gray-800 uppercase">{item.name}</td>
                              <td className="border border-gray-300 p-3.5 font-mono font-bold text-emerald-700">{item.passport_no}</td>
                              <td className="border border-gray-300 p-3.5 font-bold text-gray-700">{item.staff}</td>
                              {/* 🚀 Days Passed Value */}
                              <td className="border border-gray-300 p-3.5 text-center font-black text-blue-700">
                                  {item.visa_issued_date ? `${daysPassed} Days` : 'N/A'}
                              </td>
                              <td className="border border-gray-300 p-3.5 font-black text-emerald-600 text-center uppercase text-sm">
                                  READY TO DELIVERY
                              </td>
                          </tr>
                      )})}
                  </tbody>
              </table>

              <div className="mt-10 flex justify-between items-center text-gray-500 font-bold border-t-2 border-gray-200 pt-6">
                  <p className="text-lg">Total Records: <span className="text-black font-black">{filteredPassports.length}</span></p>
                  <div className="text-right">
                      <p>Date: {new Date().toLocaleDateString('en-GB')}</p>
                      <p className="text-xs font-semibold mt-1 uppercase tracking-widest text-gray-400">System Generated Report • THAWABET</p>
                  </div>
              </div>
          </div>
      </div>
    </div>
  );
}