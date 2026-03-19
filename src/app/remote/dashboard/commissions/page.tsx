"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import toast, { Toaster } from "react-hot-toast"; 
import { Loader2 } from "lucide-react";

const COMMISSION_PER_FILE = 3000;

export default function MyCommissionsPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const[commissions, setCommissions] = useState<any[]>([]);
  const [withdrawing, setWithdrawing] = useState(false);

  // ==========================================
  // ১. LOGIC & DATA FETCHING (Unchanged)
  // ==========================================
  const fetchData = useCallback(async () => {
    setLoading(true);
    let session = localStorage.getItem("currentUser");
    let user;

    if (!session) {
      user = { name: "Sarah Ahmed", username: "remote_staff", role: "Remote Staff" };
      localStorage.setItem("currentUser", JSON.stringify(user));
    } else {
      user = JSON.parse(session);
    }
    setCurrentUser(user);

    const { data, error } = await supabase
      .from('interview_list')
      .select('*')
      .eq('staff_ref', user.name)
      .in('result',['Sent to HQ', 'PASSED', 'Withdraw Requested', 'Commission Cleared'])
      .order('id', { ascending: false });

    if (!error && data) {
        setCommissions(data);
    }
    setLoading(false);
  },[]);

  useEffect(() => {
    fetchData();
  },[fetchData]);

  // === ২. ব্যালেন্স ক্যালকুলেশন ===
  const pendingFiles = commissions.filter(c => c.result === "Sent to HQ");
  const expectedBalance = pendingFiles.length * COMMISSION_PER_FILE;

  const unlockedFiles = commissions.filter(c => c.result === "PASSED");
  const availableBalance = unlockedFiles.length * COMMISSION_PER_FILE;

  const requestedFiles = commissions.filter(c => c.result === "Withdraw Requested");
  const requestedBalance = requestedFiles.length * COMMISSION_PER_FILE;

  const clearedFiles = commissions.filter(c => c.result === "Commission Cleared");
  const clearedBalance = clearedFiles.length * COMMISSION_PER_FILE;

  // === ৩. Withdraw Request পাঠানো ===
  const handleWithdrawRequest = async () => {
    if (availableBalance <= 0) return;
    
    if (confirm(`Are you sure you want to send a withdraw request for ৳${availableBalance.toLocaleString()}?`)) {
        setWithdrawing(true);
        
        const idsToUpdate = unlockedFiles.map(f => f.id);
        
        const { error } = await supabase
            .from('interview_list')
            .update({ result: 'Withdraw Requested' })
            .in('id', idsToUpdate);

        if (!error) {
            toast.success("✅ Withdraw request sent to HQ successfully!");
            fetchData();
        } else {
            toast.error("Error sending request: " + error.message);
        }
        setWithdrawing(false);
    }
  };

  // ==========================================
  // RESPONSIVE UI
  // ==========================================
  return (
    <div className="w-full flex flex-col min-h-screen font-sans relative animate-in fade-in duration-500 pb-20">
      <Toaster position="top-center" />

      {/* === Header Section === */}
      <div className="mb-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">FINANCE & EARNINGS</p>
            <h1 className="text-2xl md:text-3xl font-black text-slate-800">
                My Commissions 
            </h1>
        </div>
        <button onClick={fetchData} className="w-full sm:w-auto bg-purple-600 hover:bg-purple-700 text-white px-6 py-3.5 rounded-2xl text-xs font-black uppercase tracking-widest shadow-lg shadow-purple-200 transition active:scale-95 flex items-center justify-center gap-2">
            🔄 Refresh Ledger
        </button>
      </div>

      {/* === 💳 Wallet & Balance Cards === */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        
        {/* Main Wallet Card (Unlocked Balance) */}
        <div className="lg:col-span-2 bg-gradient-to-br from-purple-600 to-indigo-700 rounded-[2rem] p-8 shadow-xl shadow-purple-200 text-white relative overflow-hidden flex flex-col justify-between min-h-[200px]">
            <div className="absolute right-[-10%] top-[-20%] w-64 h-64 bg-white/10 rounded-full blur-3xl pointer-events-none"></div>
            
            <div className="relative z-10">
                <div className="flex items-center gap-2 mb-3">
                    <span className="text-purple-200 text-[10px] font-black uppercase tracking-widest bg-white/10 px-3 py-1 rounded-md">Available Wallet Balance</span>
                    <span className="relative flex h-3 w-3">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-3 w-3 bg-green-500"></span>
                    </span>
                </div>
                <h2 className="text-4xl md:text-5xl font-black tracking-tight">৳ {availableBalance.toLocaleString()}</h2>
                <p className="text-purple-200 text-xs md:text-sm mt-2 font-bold">Ready to withdraw ({unlockedFiles.length} Medical Fit Candidates)</p>
            </div>

            <div className="mt-8 flex flex-col sm:flex-row items-center gap-4 relative z-10">
                <button 
                    onClick={handleWithdrawRequest}
                    disabled={availableBalance === 0 || withdrawing}
                    className="w-full sm:w-auto bg-white text-purple-700 px-8 py-4 rounded-2xl font-black shadow-lg hover:scale-105 active:scale-95 transition-all disabled:opacity-50 disabled:hover:scale-100 disabled:cursor-not-allowed flex items-center justify-center gap-2 uppercase tracking-widest text-xs"
                >
                    {withdrawing ? <Loader2 className="w-5 h-5 animate-spin" /> : "💸 Request Withdraw"}
                </button>
                {requestedBalance > 0 && (
                    <span className="text-[10px] md:text-xs font-black uppercase tracking-widest bg-white/20 px-4 py-3 rounded-xl backdrop-blur-sm border border-white/20 w-full sm:w-auto text-center">
                        ⏳ ৳ {requestedBalance.toLocaleString()} Pending Admin
                    </span>
                )}
            </div>
        </div>

        {/* Stats Column */}
        <div className="flex flex-col gap-4">
            <div className="bg-white p-6 rounded-[2rem] shadow-sm border border-slate-100 flex-1 flex flex-col justify-center relative overflow-hidden">
                <div className="absolute right-[-10%] top-[-20%] w-32 h-32 bg-orange-50 rounded-full blur-2xl pointer-events-none"></div>
                <p className="text-[10px] font-black text-orange-500 uppercase tracking-widest mb-1 relative z-10">Expected Earnings 🔒</p>
                <h3 className="text-2xl md:text-3xl font-black text-slate-800 relative z-10">৳ {expectedBalance.toLocaleString()}</h3>
                <p className="text-[10px] text-slate-400 font-bold mt-1 uppercase tracking-widest relative z-10">From {pendingFiles.length} files at HQ</p>
            </div>
            <div className="bg-white p-6 rounded-[2rem] shadow-sm border border-slate-100 flex-1 flex flex-col justify-center relative overflow-hidden">
                <div className="absolute right-[-10%] bottom-[-20%] w-32 h-32 bg-green-50 rounded-full blur-2xl pointer-events-none"></div>
                <p className="text-[10px] font-black text-green-500 uppercase tracking-widest mb-1 relative z-10">Total Cleared 🎉</p>
                <h3 className="text-2xl md:text-3xl font-black text-slate-800 relative z-10">৳ {clearedBalance.toLocaleString()}</h3>
                <p className="text-[10px] text-slate-400 font-bold mt-1 uppercase tracking-widest relative z-10">From {clearedFiles.length} paid files</p>
            </div>
        </div>
      </div>

      {/* ==========================================
          DESKTOP VIEW TABLE
      ========================================== */}
      <div className="hidden md:block bg-white rounded-[2rem] shadow-[0_10px_40px_rgba(0,0,0,0.03)] border border-slate-100 overflow-hidden w-full">
        <div className="p-6 border-b border-slate-50 bg-slate-50/50 flex justify-between items-center">
            <h2 className="text-sm font-black text-slate-800 uppercase tracking-widest">Commission Ledger</h2>
            <span className="bg-purple-100 text-purple-700 px-3 py-1 rounded-md text-[10px] font-black tracking-widest border border-purple-200">RATE: ৳3000 / FILE</span>
        </div>

        <div className="overflow-x-auto">
            <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="bg-white text-slate-400 font-black border-b border-slate-100 text-[10px] uppercase tracking-widest">
                    <tr>
                        <th className="px-6 py-5">Candidate Name</th>
                        <th className="px-6 py-5">HQ Processing Status</th>
                        <th className="px-6 py-5 text-right">Commission Amount</th>
                        <th className="px-6 py-5 text-center">Wallet Status</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                    {loading ? (
                        <tr><td colSpan={4} className="p-10 text-center text-slate-400 font-black tracking-widest uppercase animate-pulse">Loading Ledger...</td></tr>
                    ) : commissions.length === 0 ? (
                        <tr><td colSpan={4} className="p-10 text-center text-slate-400 font-black tracking-widest uppercase">No candidates sent to HQ yet.</td></tr>
                    ) : commissions.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50 transition duration-150 group">
                            
                            <td className="px-6 py-5">
                                <div className="flex flex-col">
                                    <span className="font-black text-slate-800 uppercase">{item.name}</span>
                                    <span className="text-[10px] font-bold text-slate-400 mt-0.5 uppercase tracking-widest">Passport: <span className="text-slate-600">{item.passport}</span></span>
                                </div>
                            </td>

                            <td className="px-6 py-5">
                                {item.result === "Sent to HQ" ? (
                                    <span className="text-[10px] font-black text-orange-600 bg-orange-50 px-3 py-1.5 rounded-lg border border-orange-100 flex items-center gap-1.5 w-fit uppercase tracking-widest">
                                        ⏳ Waiting for Medical
                                    </span>
                                ) : (
                                    <span className="text-[10px] font-black text-green-600 bg-green-50 px-3 py-1.5 rounded-lg border border-green-100 flex items-center gap-1.5 w-fit uppercase tracking-widest">
                                        🏥 Medical Fit (Passed)
                                    </span>
                                )}
                            </td>

                            <td className="px-6 py-5 text-right">
                                <span className={`font-black text-lg ${item.result === "Sent to HQ" ? "text-slate-400" : "text-slate-800"}`}>
                                    ৳ 3,000
                                </span>
                            </td>

                            <td className="px-6 py-5 text-center">
                                {item.result === "Sent to HQ" && (
                                    <span className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-[10px] font-black tracking-widest uppercase bg-slate-100 text-slate-500 border border-slate-200 shadow-sm">
                                        🔒 Locked
                                    </span>
                                )}
                                {item.result === "PASSED" && (
                                    <span className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-[10px] font-black tracking-widest uppercase bg-purple-100 text-purple-700 shadow-sm border border-purple-200">
                                        ✅ Unlocked
                                    </span>
                                )}
                                {item.result === "Withdraw Requested" && (
                                    <span className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-[10px] font-black tracking-widest uppercase bg-yellow-100 text-yellow-700 shadow-sm border border-yellow-200">
                                        ⏳ Requested
                                    </span>
                                )}
                                {item.result === "Commission Cleared" && (
                                    <span className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-[10px] font-black tracking-widest uppercase bg-green-100 text-green-700 shadow-sm border border-green-200">
                                        💸 Paid
                                    </span>
                                )}
                            </td>

                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
      </div>

      {/* ==========================================
          MOBILE CARD VIEW (PREMIUM UI)
      ========================================== */}
      <div className="md:hidden flex flex-col gap-4">
        <div className="flex justify-between items-center px-1 mb-2 mt-2">
            <h2 className="text-xs font-black text-slate-600 uppercase tracking-widest">Transaction Ledger</h2>
            <span className="bg-purple-100 text-purple-700 px-2 py-0.5 rounded-md text-[9px] font-black tracking-widest border border-purple-200">RATE: ৳3000 / FILE</span>
        </div>

        {loading ? (
             <div className="text-center py-20 text-slate-400 font-black tracking-widest uppercase flex flex-col items-center gap-3">
                 <Loader2 className="w-8 h-8 animate-spin text-purple-600" />
                 Loading Ledger...
             </div>
        ) : commissions.length === 0 ? (
            <div className="text-center py-20 flex flex-col items-center gap-3 opacity-50 bg-white rounded-[2rem] border border-slate-100 border-dashed">
                <span className="text-5xl mb-2">📭</span>
                <p className="text-slate-500 font-black text-sm uppercase tracking-widest">No Transactions</p>
            </div>
        ) : commissions.map((item) => (
            <div key={item.id} className="bg-white p-6 rounded-[2rem] shadow-lg shadow-purple-900/5 border border-purple-50 relative flex flex-col gap-4">
                
                {/* Top: HQ Status Badge */}
                <div className="flex justify-between items-start">
                    {item.result === "Sent to HQ" ? (
                        <span className="px-2.5 py-1 rounded-md text-[9px] font-black uppercase tracking-widest shadow-sm border bg-orange-50 text-orange-600 border-orange-100">
                            ⏳ Waiting for Medical
                        </span>
                    ) : (
                        <span className="px-2.5 py-1 rounded-md text-[9px] font-black uppercase tracking-widest shadow-sm border bg-green-50 text-green-600 border-green-100">
                            🏥 Medical Fit (Passed)
                        </span>
                    )}
                    
                    {/* Wallet Status Indicator */}
                    <div className="text-[10px] font-black uppercase tracking-widest">
                        {item.result === "Sent to HQ" && <span className="text-slate-400">🔒 Locked</span>}
                        {item.result === "PASSED" && <span className="text-purple-600">✅ Unlocked</span>}
                        {item.result === "Withdraw Requested" && <span className="text-yellow-600">⏳ Requested</span>}
                        {item.result === "Commission Cleared" && <span className="text-green-600">💸 Paid</span>}
                    </div>
                </div>

                {/* Middle: Candidate Info */}
                <div>
                    <h3 className="font-black text-slate-800 uppercase text-xl leading-tight tracking-tight mb-1">{item.name}</h3>
                    <p className="text-slate-500 font-mono font-bold text-xs uppercase tracking-widest">🛂 Passport: <span className="text-slate-700">{item.passport}</span></p>
                </div>

                {/* Bottom Highlight: Amount */}
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 flex justify-between items-center mt-1">
                     <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Commission</span>
                     <span className={`text-2xl font-black ${item.result === 'Sent to HQ' ? 'text-slate-400' : 'text-slate-800'}`}>
                         ৳ 3,000
                     </span>
                </div>
            </div>
        ))}
      </div>

    </div>
  );
}