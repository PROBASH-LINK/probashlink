// ফাইল পাথ: src/app/management/dashboard/visa-apply/page.tsx
"use client";

import { useState, useEffect, useCallback, useDeferredValue } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activityLogger";
import toast, { Toaster } from "react-hot-toast";
import Swal from "sweetalert2";
import { Lock, Calendar, FileText, Save, X, Loader2 } from "lucide-react"; 
import { useCountry } from "@/context/CountryContext"; 
import Link from "next/link";

const ITEMS_PER_PAGE = 20;

export default function VisaApplyPage() {
  const router = useRouter();
  const { selectedCountry } = useCountry(); 

  const [requests, setRequests] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  
  const [searchTerm, setSearchTerm] = useState("");
  const deferredSearchTerm = useDeferredValue(searchTerm);
  
  const [selectedStaff, setSelectedStaff] = useState(""); 
  const [staffList, setStaffList] = useState<string[]>([]);
  const [page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);

  // === Visa Upload States ===
  const [visaModal, setVisaModal] = useState({ isOpen: false, item: null as any });
  const [visaDate, setVisaDate] = useState("");
  const [visaPdf, setVisaPdf] = useState<File | null>(null);
  const [uploadingVisa, setUploadingVisa] = useState(false);

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    const sessionUser = JSON.parse(localStorage.getItem("currentUser") || "{}");
    if (sessionUser.role !== "Admin" && sessionUser.role !== "HR") return router.replace("/management/dashboard");

    const from = page * ITEMS_PER_PAGE;
    const to = from + ITEMS_PER_PAGE - 1;

    let query = supabase.from('passport_list')
        .select('id, unique_id, name, passport_no, staff, amount, due, status, category, takamol_status', { count: 'exact' })
        .eq('country', selectedCountry)
        .in('status', ['Visa Requested', 'In-Processing']); // 🚀 শুধু Apply ডাটা

    if (deferredSearchTerm) query = query.or(`name.ilike.%${deferredSearchTerm}%,passport_no.ilike.%${deferredSearchTerm}%`);
    if (selectedStaff) query = query.eq('staff', selectedStaff);

    const { data, count, error } = await query.order('id', { ascending: false }).range(from, to);

    if (!error && data) {
        setRequests(data);
        setTotalCount(count || 0);
    }
    setLoading(false);
  },[router, page, deferredSearchTerm, selectedStaff, selectedCountry]); 

  useEffect(() => {
    const session = localStorage.getItem("currentUser");
    if (session) {
        setCurrentUser(JSON.parse(session));
        fetchRequests();
        supabase.from('staff_list').select('name').then(({data}) => {
            if(data) setStaffList(data.map(s => s.name));
        });
    }
  },[fetchRequests]); 

  const handleLockedVisaClick = () => {
      Swal.fire({
          icon: 'warning', title: 'Takamol Required! 🔒',
          text: 'এই ক্যান্ডিডেটের ভিসা আবেদন করার জন্য আগে তাকামুল (Skill Test) সম্পন্ন করতে হবে। দয়া করে Workflow পেজ থেকে স্ট্যাটাস আপডেট করুন।',
          confirmButtonColor: '#f59e0b', confirmButtonText: 'ঠিক আছে'
      });
  };

  const handleAcceptProcess = async (id: number, name: string) => {
    const result = await Swal.fire({
        title: 'প্রসেসিং শুরু করুন?', text: `${name} এর ভিসা প্রসেসিং কি শুরু করতে চান?`, icon: 'question',
        showCancelButton: true, confirmButtonColor: '#2563eb', cancelButtonColor: '#d33',
        confirmButtonText: 'হ্যাঁ, শুরু করুন', cancelButtonText: 'না'
    });
    if (!result.isConfirmed) return;

    const { error } = await supabase.from('passport_list').update({ status: 'In-Processing' }).eq('id', id);
    if (!error) {
        toast.success(`${name} is now In-Processing!`);
        await logActivity('UPDATE', 'Visa Process', `${name} is now In-Processing in ${selectedCountry}`);
        fetchRequests();
    }
  };

  const handleSaveVisa = async () => {
    if (!visaDate) return toast.error("Please select a Visa issue date.");
    if (!visaPdf) return toast.error("Please upload the Visa PDF.");

    setUploadingVisa(true);
    try {
        const item = visaModal.item;
        const fileExt = visaPdf.name.split('.').pop();
        const fileName = `Visa_${item.passport_no}_${Date.now()}.${fileExt}`;
        
        const { error: uploadError } = await supabase.storage.from('tickets').upload(fileName, visaPdf);
        if (uploadError) throw new Error("Failed to upload Visa PDF.");

        const { data: publicUrlData } = supabase.storage.from('tickets').getPublicUrl(fileName);
        const pdfUrl = publicUrlData.publicUrl;

        let staffPhone = "";
        if (item.staff) {
            const { data: staffData } = await supabase.from('staff_list').select('phone').or(`name.eq."${item.staff}",username.eq."${item.staff}"`).maybeSingle();
            if (staffData && staffData.phone) {
                staffPhone = staffData.phone.replace(/\D/g, "");
                if (staffPhone.length === 11 && staffPhone.startsWith("01")) staffPhone = "88" + staffPhone;
            }
        }

        if (staffPhone.length >= 13) {
            const message = `✅ *ভিসা ইস্যু সম্পন্ন!*\n\nহ্যালো *${item.staff}*,\nআপনার ক্লায়েন্ট *${item.name}* (PP: *${item.passport_no}*)-এর ভিসা সফলভাবে ইস্যু করা হয়েছে।\n\n📅 *ভিসা ইস্যুর তারিখ:* ${visaDate}\n📄 *ভিসা কপি:* মেসেজের সাথে যুক্ত করা হয়েছে।\n\n📌 *বিশেষ নির্দেশনা:* দয়া করে আপনার ক্লায়েন্টকে দ্রুত BMET ট্রেনিং ও ফিঙ্গারপ্রিন্ট কমপ্লিট করতে বলুন।\n\nধন্যবাদ,\n*AL ISLAH INT. (RL-1628)*`;
            const instanceId = "instance165313";
            const token = "j4wmrhbthtv5m0w5";

            await fetch(`https://api.ultramsg.com/${instanceId}/messages/document`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token: token, to: "+" + staffPhone, document: pdfUrl, filename: `${item.name}_Visa.pdf`, caption: message })
            });
        }

        const { error: dbError } = await supabase
            .from('passport_list')
            .update({ status: 'Visa Issued', visa_issued_date: visaDate, visa_status: 'DONE' }) 
            .eq('id', item.id);

        if (dbError) throw dbError;

        toast.success("✅ Visa Issued & Sent via WhatsApp!");
        setVisaModal({ isOpen: false, item: null });
        setVisaPdf(null); setVisaDate("");
        fetchRequests(); 

    } catch (err: any) { toast.error(err.message || "Something went wrong!"); } 
    finally { setUploadingVisa(false); }
  };

  const SkeletonLoader = () => (
      <div className="space-y-4">
          {[1, 2, 3].map(i => (
              <div key={i} className="animate-pulse bg-white p-5 rounded-2xl shadow-sm border border-gray-100 flex gap-4"><div className="flex-1 space-y-3"><div className="h-4 bg-gray-200 rounded w-1/4"></div><div className="h-3 bg-gray-200 rounded w-1/2"></div></div></div>
          ))}
      </div>
  );

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-24 relative">
      <Toaster position="top-center" />

      {/* Header & Tabs */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-10 px-4 pt-4 mb-4">
        <div className="max-w-7xl mx-auto flex flex-col gap-4">
            <div className="flex justify-between items-end flex-wrap gap-4">
                <div>
                    <p className="text-gray-400 text-[10px] font-bold uppercase tracking-widest">Admin Dashboard</p>
                    <h1 className="text-xl font-extrabold text-gray-800">Visa Processing Center <span className="text-blue-600 text-lg">({selectedCountry})</span> ✈️</h1>
                </div>
                
                <div className="w-full md:w-auto flex flex-col md:flex-row gap-3">
                    <select value={selectedStaff} onChange={(e) => {setSelectedStaff(e.target.value); setPage(0);}} className="px-3 py-2 text-sm border rounded-lg outline-none bg-gray-50 font-medium text-gray-700 cursor-pointer">
                        <option value="">All Staffs</option>
                        {staffList.map(staff => <option key={staff} value={staff}>{staff}</option>)}
                    </select>
                    <input type="text" placeholder="নাম বা পাসপোর্ট খুঁজুন..." value={searchTerm} onChange={(e) => {setSearchTerm(e.target.value); setPage(0);}} className="w-full md:w-64 px-3 py-2 text-sm border rounded-lg outline-none bg-gray-50" />
                </div>
            </div>
            
            <div className="flex gap-4 border-b border-gray-200 overflow-x-auto whitespace-nowrap">
                <div className="pb-3 px-2 text-sm font-bold uppercase tracking-wider border-b-2 border-blue-600 text-blue-600">
                    Visa Apply <span className="ml-1 bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full text-[10px]">{totalCount}</span>
                </div>
                <Link href="/management/dashboard/visa-issued" className="pb-3 px-2 text-sm font-bold uppercase tracking-wider border-b-2 border-transparent text-gray-400 hover:text-gray-600 transition">
                    Visa Issued
                </Link>
            </div>
        </div>
      </div>

      <div className="px-4 max-w-7xl mx-auto w-full">
        {loading ? <SkeletonLoader /> : requests.length === 0 ? (
            <div className="text-center mt-20 text-gray-400 font-bold flex flex-col items-center gap-2">
                <span className="text-4xl opacity-50">📥</span>
                {searchTerm || selectedStaff ? `কোনো ডাটা পাওয়া যায়নি (${selectedCountry})!` : `কোনো নতুন ভিসার রিকোয়েস্ট নেই (${selectedCountry})!`}
            </div>
        ) : (
            <>
                <div className="hidden md:block overflow-x-auto bg-white rounded-xl shadow-sm border border-gray-200">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-gray-100 text-gray-600 text-xs uppercase tracking-wider border-b">
                                <th className="p-4 w-12 font-bold text-center">SL</th>
                                <th className="p-4 font-bold">Candidate Details</th>
                                <th className="p-4 font-bold">Passport & Staff</th>
                                <th className="p-4 font-bold">Status</th>
                                <th className="p-4 font-bold text-center w-36">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="text-sm">
                            {requests.map((item, index) => (
                                <tr key={item.id} className="border-b hover:bg-gray-50 transition">
                                    <td className="p-4 text-center font-black text-gray-400">{(page * ITEMS_PER_PAGE) + index + 1}</td>
                                    <td className="p-4">
                                        <p className="font-bold uppercase text-gray-800">{item.name}</p>
                                        <p className="text-[10px] font-mono text-gray-400">ID: #{item.unique_id}</p>
                                    </td>
                                    <td className="p-4">
                                        <p className="font-mono font-bold">{item.passport_no}</p>
                                        <p className="text-xs text-gray-500 mt-1">Staff: <span className="font-semibold bg-gray-100 px-1 rounded">{item.staff}</span></p>
                                    </td>
                                    <td className="p-4">
                                        <span className={`inline-block text-[10px] font-black px-2 py-1 rounded uppercase border ${item.status === 'Visa Requested' ? 'bg-orange-100 text-orange-700 border-orange-200' : 'bg-blue-100 text-blue-700 border-blue-200'}`}>{item.status}</span>
                                    </td>
                                    <td className="p-4 text-center">
                                        <div className="flex flex-col gap-2 items-center justify-center">
                                            {item.status === 'Visa Requested' && (
                                                item.takamol_status === 'PASSED' ? (
                                                    <button onClick={() => handleAcceptProcess(item.id, item.name)} className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-[10px] font-bold uppercase w-full shadow-sm">📥 Accept</button>
                                                ) : (
                                                    <button onClick={handleLockedVisaClick} className="px-3 py-1.5 bg-gray-100 text-gray-400 text-[10px] uppercase font-bold rounded cursor-not-allowed border border-gray-200 flex items-center justify-center gap-1 w-full" title="Takamol Pending"><Lock size={12}/> Locked</button>
                                                )
                                            )}
                                            {item.status === 'In-Processing' && (
                                                <button onClick={() => setVisaModal({isOpen: true, item})} className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded text-[10px] font-bold uppercase w-full shadow-sm">✈️ Issue Visa</button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <div className="grid grid-cols-1 md:hidden gap-4">
                    {requests.map((item, index) => (
                        <div key={`mob-${item.id}`} className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 relative">
                            <div className="flex justify-between items-start mb-3">
                                <div className="flex items-center gap-2">
                                    <span className="font-bold text-xs bg-gray-200 text-gray-600 px-2.5 py-0.5 rounded-full">{(page * ITEMS_PER_PAGE) + index + 1}</span>
                                    <span className="font-mono text-[10px] text-gray-400 font-bold bg-gray-50 px-2 py-0.5 rounded">#{item.unique_id}</span>
                                </div>
                                <span className={`text-[10px] font-black px-2 py-0.5 rounded uppercase border ${item.status === 'Visa Requested' ? 'bg-orange-100 text-orange-700 border-orange-200' : 'bg-blue-100 text-blue-700 border-blue-200'}`}>{item.status}</span>
                            </div>
                            <h3 className="font-black uppercase text-lg leading-tight mb-2 text-gray-800">{item.name}</h3>
                            <div className="space-y-1 text-xs mb-4">
                                <p className="flex justify-between"><span className="text-gray-400">Passport:</span> <span className="font-mono font-bold">{item.passport_no}</span></p>
                                <p className="flex justify-between"><span className="text-gray-400">Staff Agent:</span> <span className="font-bold bg-gray-100 px-1 rounded">{item.staff}</span></p>
                            </div>
                            <div className="border-t border-dashed pt-4 flex flex-col gap-2">
                                {item.status === 'Visa Requested' && (
                                    item.takamol_status === 'PASSED' ? (
                                        <button onClick={() => handleAcceptProcess(item.id, item.name)} className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black uppercase tracking-wider shadow-lg active:scale-95 transition">📥 Accept & Process</button>
                                    ) : (
                                        <button onClick={handleLockedVisaClick} className="w-full py-3 bg-gray-100 rounded-xl text-[11px] font-black uppercase tracking-wider shadow-sm transition border border-gray-200 flex justify-center items-center gap-2 cursor-not-allowed text-gray-400"><Lock size={14}/> LOCKED (TAKAMOL PENDING)</button>
                                    )
                                )}
                                {item.status === 'In-Processing' && (
                                    <button onClick={() => setVisaModal({isOpen: true, item})} className="w-full py-3 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-black uppercase tracking-wider shadow-lg active:scale-95 transition">✈️ Mark as Visa Issued</button>
                                )}
                            </div>
                        </div>
                    ))}
                </div>

                <div className="flex justify-between items-center bg-gray-50 p-4 border-t mt-4 rounded-xl">
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Page {page + 1}</span>
                    <div className="flex gap-2">
                        <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="px-4 py-1.5 bg-white border rounded-xl text-xs font-bold disabled:opacity-30 transition hover:bg-gray-50">Prev</button>
                        <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage(p => p + 1)} className="px-4 py-1.5 bg-blue-600 text-white rounded-xl text-xs font-bold disabled:opacity-30 transition hover:bg-blue-700">Next</button>
                    </div>
                </div>
            </>
        )}
      </div>

      {/* ===================== VISA ISSUE MODAL ===================== */}
      {visaModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-sm rounded-[2rem] shadow-2xl overflow-hidden scale-in-95 border border-gray-100">
            <div className="bg-emerald-600 p-6 text-white flex justify-between items-center">
              <div>
                <p className="text-[9px] text-emerald-200 uppercase font-black tracking-widest mb-1">Visa Processing</p>
                <h3 className="font-black text-xl text-white">Issue Visa</h3>
              </div>
              <button onClick={() => setVisaModal({isOpen: false, item: null})} className="bg-white/10 hover:bg-red-500 hover:text-white text-emerald-100 w-8 h-8 rounded-full flex items-center justify-center transition"><X size={18}/></button>
            </div>
            <div className="p-6 bg-white space-y-5">
                <div className="bg-emerald-50 border border-emerald-100 p-4 rounded-xl text-emerald-800 text-xs font-bold leading-relaxed mb-4">
                    Visa PDF and issue details will be automatically sent to the assigned staff via WhatsApp.
                </div>
                <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest ml-1">Visa Issue Date</label>
                    <div className="relative">
                        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"><Calendar size={16}/></span>
                        <input type="date" required value={visaDate} onChange={(e) => setVisaDate(e.target.value)} className="w-full pl-12 pr-4 py-3.5 bg-gray-50 border border-gray-200 rounded-xl focus:border-emerald-500 focus:bg-white outline-none transition font-bold text-gray-800 text-sm cursor-pointer"/>
                    </div>
                </div>
                <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest ml-1">Upload Visa (PDF)</label>
                    <label className={`flex flex-col items-center justify-center p-6 border-2 border-dashed rounded-xl cursor-pointer transition-all text-center ${visaPdf ? 'border-emerald-400 bg-emerald-50' : 'border-gray-200 bg-gray-50 hover:bg-gray-100'}`}>
                        <FileText size={28} className={`mb-2 ${visaPdf ? 'text-emerald-500' : 'text-gray-400'}`} />
                        <span className="text-[11px] font-black text-gray-700 truncate w-full px-2">{visaPdf ? <span className="text-emerald-600">{visaPdf.name}</span> : "Tap to Upload Visa PDF"}</span>
                        <input type="file" accept="application/pdf" onChange={(e) => { if(e.target.files) setVisaPdf(e.target.files[0]) }} className="hidden" />
                    </label>
                </div>
                <button onClick={handleSaveVisa} disabled={uploadingVisa} className="w-full mt-4 bg-emerald-600 text-white py-4 rounded-xl font-black hover:bg-emerald-700 transition shadow-lg active:scale-95 text-sm uppercase tracking-widest flex items-center justify-center gap-2 disabled:opacity-70">
                    {uploadingVisa ? <><Loader2 size={18} className="animate-spin"/> Processing...</> : <><Save size={18}/> Confirm & Issue Visa</>}
                </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}