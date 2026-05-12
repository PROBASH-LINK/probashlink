// ফাইল পাথ: src/app/remote/dashboard/commissions/page.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import toast, { Toaster } from "react-hot-toast"; 
import { Loader2, Smartphone, Wallet, CheckCircle, Clock, ChevronRight, X } from "lucide-react";

const COMMISSION_PER_FILE = 3000;

export default function MyCommissionsPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [commissions, setCommissions] = useState<any[]>([]);
  
  const [bkashNumber, setBkashNumber] = useState("");
  const [savingBkash, setSavingBkash] = useState(false);
  const [showBkashModal, setShowBkashModal] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    let session = localStorage.getItem("currentUser");
    if (!session) return router.push("/remote/login");
    const user = JSON.parse(session);
    setCurrentUser(user);

    // ১. Fetch Commissions
    const { data: cData } = await supabase
      .from('interview_list')
      .select('*')
      .eq('staff_ref', user.name || user.full_name)
      .in('result',['Sent to HQ', 'PASSED', 'Commission Cleared'])
      .order('id', { ascending: false });

    if (cData) setCommissions(cData);

    // ২. Fetch saved bKash Number
    const { data: bData } = await supabase
      .from('remote_staff_list')
      .select('bkash_number')
      .eq('full_name', user.name || user.full_name)
      .maybeSingle();

    if (bData && bData.bkash_number) setBkashNumber(bData.bkash_number);

    setLoading(false);
  },[router]);

  useEffect(() => { fetchData(); },[fetchData]);

  const handleSaveBkash = async () => {
      if (!bkashNumber) return toast.error("Please enter a valid number");
      setSavingBkash(true);
      const { error } = await supabase
          .from('remote_staff_list')
          .update({ bkash_number: bkashNumber })
          .eq('full_name', currentUser.name || currentUser.full_name);
          
      if (!error) {
          toast.success("✅ bKash Number Saved Successfully!");
          setShowBkashModal(false);
      } else {
          toast.error("Error saving bKash number.");
      }
      setSavingBkash(false);
  };

  const pendingFiles = commissions.filter(c => c.result === "Sent to HQ");
  const expectedBalance = pendingFiles.length * COMMISSION_PER_FILE;

  const unlockedFiles = commissions.filter(c => c.result === "PASSED");
  const availableBalance = unlockedFiles.length * COMMISSION_PER_FILE;

  const clearedFiles = commissions.filter(c => c.result === "Commission Cleared");
  const clearedBalance = clearedFiles.length * COMMISSION_PER_FILE;

  return (
    <div className="w-full flex flex-col min-h-screen font-sans relative animate-in fade-in duration-500 pb-20">
      <Toaster position="top-center" />

      {/* 🚀 Header Section with bKash Button */}
      <div className="mb-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">FINANCE & EARNINGS</p>
            <h1 className="text-2xl md:text-3xl font-black text-slate-800">My Commissions</h1>
        </div>
        
        {/* 💖 bKash Payment Button */}
        <button 
            onClick={() => setShowBkashModal(true)} 
            className="w-full md:w-auto flex items-center justify-center gap-2.5 bg-[#E2136E] hover:bg-[#c91060] text-white px-6 py-3.5 rounded-2xl text-xs font-black uppercase tracking-widest shadow-lg shadow-pink-500/30 transition-all active:scale-95 group"
        >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 group-hover:animate-bounce">
                <path d="M12 2.5a9.5 9.5 0 1 0 9.5 9.5A9.5 9.5 0 0 0 12 2.5zm0 17a7.5 7.5 0 1 1 7.5-7.5 7.5 7.5 0 0 1-7.5 7.5zm-3.5-7h7v2h-7zm0-4h7v2h-7z" />
            </svg>
            {bkashNumber ? "Update bKash" : "Add bKash Number"}
        </button>
      </div>

      {/* 💳 Wallet & Balance Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6 mb-10">
        
        {/* Available Balance Card */}
        <div className="md:col-span-1 bg-gradient-to-br from-indigo-600 to-purple-700 rounded-[2rem] p-6 shadow-xl text-white relative overflow-hidden flex flex-col justify-center">
            <div className="absolute right-[-10%] top-[-20%] w-40 h-40 bg-white/10 rounded-full blur-3xl pointer-events-none"></div>
            <div className="relative z-10 flex flex-col gap-2">
                <div className="flex items-center gap-2">
                    <Wallet className="w-4 h-4 text-purple-200" />
                    <p className="text-purple-200 text-[10px] font-black uppercase tracking-widest">Ready to Pay</p>
                </div>
                <h2 className="text-4xl font-black tracking-tight">৳ {availableBalance.toLocaleString()}</h2>
                <p className="text-purple-200 text-xs font-bold bg-white/10 px-3 py-1.5 rounded-lg w-fit mt-2">
                    {unlockedFiles.length} Approved Files
                </p>
            </div>
        </div>

        {/* Expected Earnings */}
        <div className="bg-white p-6 rounded-[2rem] shadow-sm border border-slate-100 flex flex-col justify-center relative overflow-hidden group hover:border-orange-200 transition-colors">
            <div className="flex items-center gap-2 mb-2">
                <Clock className="w-4 h-4 text-orange-400" />
                <p className="text-[10px] font-black text-orange-400 uppercase tracking-widest">Expected Earnings</p>
            </div>
            <h3 className="text-3xl font-black text-slate-800">৳ {expectedBalance.toLocaleString()}</h3>
            <p className="text-[10px] text-slate-400 font-bold mt-2 uppercase tracking-widest">
                From {pendingFiles.length} files at HQ
            </p>
        </div>

        {/* Total Cleared */}
        <div className="bg-white p-6 rounded-[2rem] shadow-sm border border-slate-100 flex flex-col justify-center relative overflow-hidden group hover:border-green-200 transition-colors">
            <div className="flex items-center gap-2 mb-2">
                <CheckCircle className="w-4 h-4 text-green-500" />
                <p className="text-[10px] font-black text-green-500 uppercase tracking-widest">Total Cleared</p>
            </div>
            <h3 className="text-3xl font-black text-slate-800">৳ {clearedBalance.toLocaleString()}</h3>
            <p className="text-[10px] text-slate-400 font-bold mt-2 uppercase tracking-widest">
                From {clearedFiles.length} paid files
            </p>
        </div>
      </div>

      {/* 📊 COMMISSION LEDGER */}
      <div className="mb-4">
          <h2 className="text-sm font-black text-slate-800 uppercase tracking-widest pl-2 border-l-4 border-indigo-500">Transaction Ledger</h2>
      </div>

      {/* DESKTOP VIEW (TABLE) */}
      <div className="hidden md:block bg-white rounded-[2rem] shadow-[0_10px_40px_rgba(0,0,0,0.03)] border border-slate-100 overflow-hidden w-full">
        <div className="overflow-x-auto">
            <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="bg-slate-50 text-slate-400 font-black border-b border-slate-100 text-[10px] uppercase tracking-widest">
                    <tr>
                        <th className="px-6 py-5">Candidate Info</th>
                        <th className="px-6 py-5">Processing Status</th>
                        <th className="px-6 py-5 text-right">Commission</th>
                        <th className="px-6 py-5 text-center">Payment Status</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                    {loading ? (
                        <tr><td colSpan={4} className="p-10 text-center text-slate-400 font-black tracking-widest uppercase animate-pulse">Loading Ledger...</td></tr>
                    ) : commissions.length === 0 ? (
                        <tr><td colSpan={4} className="p-10 text-center text-slate-400 font-black tracking-widest uppercase">No transactions yet.</td></tr>
                    ) : commissions.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50/80 transition duration-150">
                            <td className="px-6 py-5">
                                <span className="font-black text-slate-800 uppercase block text-sm">{item.name}</span>
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5 block">PP: <span className="text-indigo-500 font-mono">{item.passport}</span></span>
                            </td>
                            <td className="px-6 py-5">
                                {item.result === "Sent to HQ" ? <span className="text-[10px] font-black text-orange-600 bg-orange-50 px-3 py-1.5 rounded-lg border border-orange-100 uppercase inline-flex items-center gap-1"><Clock className="w-3 h-3"/> Pending Medical</span> : <span className="text-[10px] font-black text-green-600 bg-green-50 px-3 py-1.5 rounded-lg border border-green-100 uppercase inline-flex items-center gap-1"><CheckCircle className="w-3 h-3"/> Medical Fit</span>}
                            </td>
                            <td className="px-6 py-5 text-right font-black text-lg text-slate-700">৳ 3,000</td>
                            <td className="px-6 py-5 flex justify-center">
                                {item.result === "Sent to HQ" && <span className="text-[10px] font-black bg-slate-100 text-slate-500 px-4 py-2 rounded-xl border border-slate-200 uppercase w-32 text-center">🔒 Locked</span>}
                                {item.result === "PASSED" && <span className="text-[10px] font-black bg-yellow-100 text-yellow-700 px-4 py-2 rounded-xl border border-yellow-200 uppercase w-32 text-center shadow-sm">⏳ Processing</span>}
                                {item.result === "Commission Cleared" && <span className="text-[10px] font-black bg-green-100 text-green-700 px-4 py-2 rounded-xl border border-green-200 uppercase w-32 text-center shadow-sm">💸 Paid</span>}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
      </div>

      {/* MOBILE VIEW (CARDS) */}
      <div className="md:hidden flex flex-col gap-4">
          {loading ? (
              <div className="p-10 text-center text-slate-400 font-black tracking-widest uppercase animate-pulse bg-white rounded-3xl">Loading...</div>
          ) : commissions.length === 0 ? (
              <div className="p-10 text-center text-slate-400 font-black tracking-widest uppercase bg-white rounded-3xl">No transactions yet.</div>
          ) : commissions.map((item) => (
              <div key={item.id} className="bg-white p-5 rounded-[2rem] shadow-[0_5px_20px_rgba(0,0,0,0.02)] border border-slate-100 flex flex-col gap-4">
                  <div className="flex justify-between items-start">
                      <div>
                          <h3 className="font-black text-slate-800 uppercase text-base">{item.name}</h3>
                          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-1">PP: <span className="text-indigo-500 font-mono">{item.passport}</span></p>
                      </div>
                      <span className="font-black text-lg text-slate-800">৳3K</span>
                  </div>
                  
                  <div className="flex items-center justify-between border-t border-slate-50 pt-4 mt-1">
                      {item.result === "Sent to HQ" ? <span className="text-[9px] font-black text-orange-600 bg-orange-50 px-2.5 py-1.5 rounded-lg border border-orange-100 uppercase inline-flex items-center gap-1"><Clock className="w-3 h-3"/> Pending Medical</span> : <span className="text-[9px] font-black text-green-600 bg-green-50 px-2.5 py-1.5 rounded-lg border border-green-100 uppercase inline-flex items-center gap-1"><CheckCircle className="w-3 h-3"/> Medical Fit</span>}
                      
                      {item.result === "Sent to HQ" && <span className="text-[9px] font-black bg-slate-100 text-slate-500 px-3 py-1.5 rounded-xl border border-slate-200 uppercase">🔒 Locked</span>}
                      {item.result === "PASSED" && <span className="text-[9px] font-black bg-yellow-100 text-yellow-700 px-3 py-1.5 rounded-xl border border-yellow-200 uppercase">⏳ Processing</span>}
                      {item.result === "Commission Cleared" && <span className="text-[9px] font-black bg-green-100 text-green-700 px-3 py-1.5 rounded-xl border border-green-200 uppercase">💸 Paid</span>}
                  </div>
              </div>
          ))}
      </div>

      {/* 💖 bKash Number Setup Modal */}
      {showBkashModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md overflow-y-auto animate-in fade-in duration-200">
            <div className="bg-white w-full max-w-sm rounded-[2.5rem] shadow-2xl overflow-hidden my-auto animate-in zoom-in-95 duration-300">
                {/* Modal Header */}
                <div className="bg-[#E2136E] p-6 flex justify-between items-center text-white relative">
                    <div className="flex items-center gap-2">
                        <Smartphone className="w-5 h-5" />
                        <span className="font-black uppercase tracking-widest text-sm">bKash Number</span>
                    </div>
                    <button onClick={() => setShowBkashModal(false)} className="text-white hover:text-pink-200 bg-black/10 p-2 rounded-full transition-colors">
                        <X className="w-5 h-5" />
                    </button>
                </div>
                
                {/* Modal Body */}
                <div className="p-6 md:p-8">
                    <div className="mb-6">
                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2 block pl-1">bKash Number</label>
                        <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                <span className="font-black text-slate-300">📱</span>
                            </div>
                            <input 
                                type="text" 
                                value={bkashNumber} 
                                onChange={(e) => setBkashNumber(e.target.value)} 
                                placeholder="e.g. 017XXXXXXXX"
                                className="w-full bg-slate-50 text-slate-800 placeholder-slate-300 pl-12 pr-4 py-4 rounded-2xl outline-none font-bold text-sm border-2 border-slate-100 focus:border-[#E2136E] focus:bg-white transition-all shadow-sm" 
                            />
                        </div>
                        <p className="text-[10px] text-slate-400 font-bold mt-3 text-center">
                            Office will send your commission to this number. Please double check before saving.
                        </p>
                    </div>

                    <button 
                        onClick={handleSaveBkash} 
                        disabled={savingBkash} 
                        className="w-full bg-[#E2136E] disabled:bg-slate-300 text-white py-4 rounded-2xl text-sm font-black shadow-xl shadow-pink-500/20 flex justify-center items-center gap-2 uppercase tracking-widest transition active:scale-95 hover:bg-[#c91060]"
                    >
                        {savingBkash ? <Loader2 className="animate-spin w-5 h-5" /> : (bkashNumber ? "Update Number" : "Save Number")}
                    </button>
                </div>
            </div>
        </div>
      )}

    </div>
  );
}