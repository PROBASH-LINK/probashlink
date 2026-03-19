"use client";

import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import toast, { Toaster } from "react-hot-toast";
import { Loader2 } from "lucide-react";

export default function RemoteWithdrawalsPage() {
  const[withdrawals, setWithdrawals] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // ==========================================
  // ১. LOGIC & DATA FETCHING
  // ==========================================
  const fetchWithdrawals = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('interview_list')
      .select('*')
      .in('result',['Withdraw Requested', 'Commission Cleared'])
      .order('id', { ascending: false });

    if (!error && data) setWithdrawals(data);
    setLoading(false);
  },[]);

  useEffect(() => {
    fetchWithdrawals();
  }, [fetchWithdrawals]);

  const handleMarkAsPaid = async (id: number, staffName: string) => {
    if (!confirm(`Are you sure you have paid ৳3000 to ${staffName}?`)) return;

    const { error } = await supabase
        .from('interview_list')
        .update({ result: 'Commission Cleared' })
        .eq('id', id);

    if (!error) {
        toast.success("✅ Payment Marked as Cleared!");
        fetchWithdrawals();
    } else {
        toast.error("Error: " + error.message);
    }
  };

  // ==========================================
  // RESPONSIVE UI
  // ==========================================
  return (
    <div className="w-full animate-in fade-in duration-500 pb-20 font-sans">
      <Toaster position="top-center" />
      
      {/* === পেজ হেডার === */}
      <div className="mb-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">FINANCE MANAGEMENT</p>
            <h1 className="text-2xl md:text-3xl font-black text-slate-800">
                Withdraw Requests
            </h1>
        </div>
        <button 
            onClick={fetchWithdrawals} 
            className="w-full md:w-auto bg-white border border-slate-200 text-slate-600 px-6 py-3.5 rounded-2xl text-xs font-black uppercase tracking-widest shadow-sm hover:bg-slate-50 transition active:scale-95 flex items-center justify-center gap-2"
        >
            🔄 Refresh Data
        </button>
      </div>

      {/* ==========================================
          DESKTOP VIEW TABLE
      ========================================== */}
      <div className="hidden md:block bg-white rounded-[2rem] shadow-[0_10px_40px_rgba(0,0,0,0.03)] border border-slate-100 overflow-hidden w-full">
          <div className="p-6 border-b border-slate-50 bg-slate-50/50">
              <h2 className="text-sm font-black text-slate-800 uppercase tracking-widest">Pending & Cleared Payments</h2>
          </div>
          <div className="overflow-x-auto">
              <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead className="bg-white text-slate-400 font-black border-b border-slate-100 text-[10px] uppercase tracking-widest">
                      <tr>
                          <th className="px-6 py-5 w-16 text-center">SL</th>
                          <th className="px-6 py-5">Remote Staff</th>
                          <th className="px-6 py-5">Candidate Processed</th>
                          <th className="px-6 py-5 text-center">Amount</th>
                          <th className="px-6 py-5 text-center">Status & Action</th>
                      </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                      {loading ? (
                          <tr><td colSpan={5} className="p-10 text-center text-slate-400 font-black tracking-widest uppercase animate-pulse"><Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-600 mb-2" /> Loading...</td></tr>
                      ) : withdrawals.length === 0 ? (
                          <tr><td colSpan={5} className="p-10 text-center text-slate-400 font-black tracking-widest uppercase">No withdrawal requests found.</td></tr>
                      ) : withdrawals.map((item, index) => (
                          <tr key={item.id} className="hover:bg-slate-50 transition duration-150">
                              <td className="px-6 py-5 text-slate-300 font-mono font-black text-center">{index + 1}</td>
                              
                              <td className="px-6 py-5">
                                  <span className="inline-flex px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest bg-purple-50 text-purple-700 border border-purple-100 shadow-sm">
                                      💻 {item.staff_ref}
                                  </span>
                              </td>
                              
                              <td className="px-6 py-5">
                                  <div className="flex flex-col">
                                      <span className="font-black text-slate-800 uppercase">{item.name}</span>
                                      <span className="text-[10px] text-slate-500 uppercase font-bold mt-0.5">Passport: <span className="text-blue-600 font-mono">{item.passport}</span></span>
                                  </div>
                              </td>
                              
                              <td className="px-6 py-5 text-center">
                                  <span className="text-lg font-black text-slate-800">৳ 3,000</span>
                              </td>
                              
                              <td className="px-6 py-5 text-center flex justify-center gap-2">
                                  {item.result === 'Withdraw Requested' ? (
                                      <button 
                                          onClick={() => handleMarkAsPaid(item.id, item.staff_ref)} 
                                          className="bg-[#25D366] hover:bg-[#1DA851] text-white px-5 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition shadow-md active:scale-95 flex items-center gap-2"
                                      >
                                          <span>💸</span> Mark as Paid
                                      </button>
                                  ) : (
                                      <span className="inline-flex px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest bg-slate-100 text-green-600 border border-green-200">
                                          ✅ Payment Cleared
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
      <div className="md:hidden flex flex-col gap-4 mt-4">
          {loading ? (
              <div className="text-center py-20 text-slate-400 font-black tracking-widest uppercase flex flex-col items-center gap-3">
                  <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
                  Loading...
              </div>
          ) : withdrawals.length === 0 ? (
              <div className="text-center py-20 flex flex-col items-center gap-3 opacity-50 bg-white rounded-[2rem] border border-slate-100 border-dashed">
                  <span className="text-5xl mb-2">📭</span>
                  <p className="text-slate-500 font-black text-sm uppercase tracking-widest">No Requests</p>
              </div>
          ) : withdrawals.map((item) => (
              <div key={item.id} className="bg-white p-6 rounded-[2rem] shadow-lg shadow-slate-200/20 border border-slate-100 relative flex flex-col gap-4">
                  
                  {/* Top: Staff Badge & Status */}
                  <div className="flex justify-between items-start">
                      <div className="text-[9px] font-black text-purple-700 uppercase tracking-widest bg-purple-50 px-2.5 py-1 rounded-md border border-purple-100">
                          💻 {item.staff_ref}
                      </div>
                      <span className={`px-2.5 py-1 rounded-md text-[9px] font-black uppercase tracking-widest shadow-sm border ${item.result === 'Commission Cleared' ? 'bg-green-50 text-green-700 border-green-100' : 'bg-yellow-50 text-yellow-700 border-yellow-100'}`}>
                          {item.result === 'Commission Cleared' ? '✅ Cleared' : '⏳ Requested'}
                      </span>
                  </div>

                  {/* Middle: Candidate Info */}
                  <div>
                      <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-0.5 block">File Processed For</span>
                      <h3 className="font-black text-slate-800 uppercase text-xl leading-tight tracking-tight mb-1">{item.name}</h3>
                      <p className="text-blue-600 font-mono font-black text-sm">🛂 {item.passport}</p>
                  </div>

                  {/* Info Grid: Amount */}
                  <div className="flex justify-between items-center bg-slate-50 p-4 rounded-2xl border border-slate-100 mt-1">
                       <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Commission Amount</span>
                       <span className={`text-2xl font-black ${item.result === 'Commission Cleared' ? 'text-green-600' : 'text-slate-800'}`}>
                           ৳ 3,000
                       </span>
                  </div>

                  {/* Action Buttons */}
                  {item.result === 'Withdraw Requested' && (
                      <div className="mt-1">
                          <button 
                              onClick={() => handleMarkAsPaid(item.id, item.staff_ref)} 
                              className="w-full bg-[#25D366] hover:bg-[#1DA851] text-white py-4 rounded-xl text-center text-xs font-black shadow-lg shadow-green-200 flex justify-center items-center gap-2 active:scale-95 transition tracking-widest uppercase"
                          >
                              💸 Mark as Paid
                          </button>
                      </div>
                  )}
              </div>
          ))}
      </div>

    </div>
  );
}