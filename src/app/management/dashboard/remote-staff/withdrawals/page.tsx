"use client";

import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import toast, { Toaster } from "react-hot-toast";
import { Loader2 } from "lucide-react";

export default function RemoteWithdrawalsPage() {
  const[withdrawals, setWithdrawals] = useState<any[]>([]);
  const[loading, setLoading] = useState(true);

  // === Modal & Upload States ===
  const [paymentModalData, setPaymentModalData] = useState<any>(null);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  // ==========================================
  // ১. LOGIC & DATA FETCHING
  // ==========================================
  const fetchWithdrawals = useCallback(async () => {
    setLoading(true);

    const sessionUser = JSON.parse(localStorage.getItem("currentUser") || "{}");
    const isAdminOrHR = sessionUser.role === "Admin" || sessionUser.role === "HR";
    const sessionUserName = sessionUser.name || sessionUser.username;

    // 🚀 Team Leader Filter
    let staffNames: string[] =[];
    if (!isAdminOrHR) {
        const { data: remoteStaffs } = await supabase.from('remote_staff_list').select('full_name').eq('team_leader', sessionUserName);
        if (remoteStaffs) {
            staffNames = remoteStaffs.map(s => s.full_name);
        }
    }

    if (isAdminOrHR || staffNames.length > 0) {
        let query = supabase
          .from('interview_list')
          .select('*')
          .in('result',['Withdraw Requested', 'Commission Cleared'])
          .order('id', { ascending: false });

        if (!isAdminOrHR) {
            query = query.in('staff_ref', staffNames);
        }

        const { data, error } = await query;
        if (!error && data) setWithdrawals(data);
    } else {
        setWithdrawals([]); 
    }

    setLoading(false);
  },[]);

  useEffect(() => {
    fetchWithdrawals();
  }, [fetchWithdrawals]);

  // === Payment Proof Upload & Confirm Logic ===
  const confirmAndUploadPayment = async () => {
    if (!proofFile) {
        toast.error("Please upload a payment screenshot first!");
        return;
    }

    setUploading(true);

    try {
        // ১. ছবি আপলোড করা (Supabase Storage: 'payment_proofs' bucket)
        const fileExt = proofFile.name.split('.').pop();
        const fileName = `proof_${paymentModalData.id}_${Date.now()}.${fileExt}`;

        const { data: uploadData, error: uploadError } = await supabase.storage
            .from('payment_proofs')
            .upload(fileName, proofFile);

        if (uploadError) throw new Error("Image upload failed: " + uploadError.message);

        // ২. আপলোড করা ছবির Public URL জেনারেট করা
        const { data: publicUrlData } = supabase.storage
            .from('payment_proofs')
            .getPublicUrl(fileName);

        const proofUrl = publicUrlData.publicUrl;

        // ৩. ডাটাবেস আপডেট করা (স্ট্যাটাস চেঞ্জ + URL সেভ)
        const { error: dbError } = await supabase
            .from('interview_list')
            .update({ 
                result: 'Commission Cleared',
                payment_proof_url: proofUrl // 🚀 ডাটাবেসে এই কলামটি থাকতে হবে
            })
            .eq('id', paymentModalData.id);

        if (dbError) throw new Error("Database update failed: " + dbError.message);

        toast.success("✅ Payment Cleared with Proof!");
        
        // Reset and close modal
        setPaymentModalData(null);
        setProofFile(null);
        fetchWithdrawals();

    } catch (err: any) {
        toast.error(err.message);
    } finally {
        setUploading(false);
    }
  };

  const openPaymentModal = (item: any) => {
      setPaymentModalData(item);
      setProofFile(null);
  };

  // ==========================================
  // RESPONSIVE UI
  // ==========================================
  return (
    <div className="w-full animate-in fade-in duration-500 pb-20 font-sans relative">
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
                                          onClick={() => openPaymentModal(item)} 
                                          className="bg-[#25D366] hover:bg-[#1DA851] text-white px-5 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition shadow-md active:scale-95 flex items-center gap-2"
                                      >
                                          <span>💸</span> Mark as Paid
                                      </button>
                                  ) : (
                                      <div className="flex flex-col items-center gap-1.5">
                                          <span className="inline-flex px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest bg-slate-100 text-green-600 border border-green-200">
                                              ✅ Payment Cleared
                                          </span>
                                          {item.payment_proof_url && (
                                              <a href={item.payment_proof_url} target="_blank" rel="noopener noreferrer" className="text-[9px] font-black text-blue-600 hover:text-blue-800 uppercase tracking-widest underline decoration-blue-200 underline-offset-2">
                                                  👁️ View Proof
                                              </a>
                                          )}
                                      </div>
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

                  {/* Action Buttons & Proof Link */}
                  {item.result === 'Withdraw Requested' ? (
                      <div className="mt-1">
                          <button 
                              onClick={() => openPaymentModal(item)} 
                              className="w-full bg-[#25D366] hover:bg-[#1DA851] text-white py-4 rounded-xl text-center text-xs font-black shadow-lg shadow-green-200 flex justify-center items-center gap-2 active:scale-95 transition tracking-widest uppercase"
                          >
                              💸 Mark as Paid & Upload Proof
                          </button>
                      </div>
                  ) : (
                      item.payment_proof_url && (
                          <div className="mt-1">
                              <a 
                                  href={item.payment_proof_url} 
                                  target="_blank" 
                                  rel="noopener noreferrer" 
                                  className="w-full bg-slate-50 text-blue-600 border border-blue-100 py-3.5 rounded-xl text-center text-xs font-black flex justify-center items-center gap-2 active:scale-95 transition tracking-widest uppercase hover:bg-blue-50"
                              >
                                  👁️ View Payment Proof
                              </a>
                          </div>
                      )
                  )}
              </div>
          ))}
      </div>

      {/* ==========================================
          UPLOAD PAYMENT PROOF MODAL
      ========================================== */}
      {paymentModalData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
            <div className="bg-white w-full max-w-md rounded-[2.5rem] shadow-2xl overflow-hidden my-auto animate-in zoom-in duration-300">
                
                <div className="bg-slate-900 p-6 flex justify-between items-center text-white relative">
                    <span className="font-black uppercase tracking-widest text-xs">Clear Commission Payment</span>
                    <button onClick={() => setPaymentModalData(null)} disabled={uploading} className="text-white hover:text-red-400 transition text-2xl absolute right-6 top-4 disabled:opacity-50">✕</button>
                </div>

                <div className="p-6 md:p-8">
                    <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 mb-6 text-center">
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Paying To Remote Staff</p>
                        <h3 className="text-xl font-black text-purple-700 uppercase">💻 {paymentModalData.staff_ref}</h3>
                        <p className="text-sm font-bold text-slate-500 mt-2 border-t border-slate-200 pt-2">Amount: <span className="text-green-600 font-black text-lg">৳ 3,000</span></p>
                    </div>

                    <div className="mb-8">
                        <label className="text-[10px] font-black text-slate-600 uppercase tracking-widest mb-2 block">
                            Upload Payment Screenshot <span className="text-red-500">*</span>
                        </label>
                        <label className={`border-2 border-dashed rounded-2xl p-6 flex flex-col items-center justify-center cursor-pointer transition ${proofFile ? 'border-blue-500 bg-blue-50/50' : 'border-slate-300 hover:border-blue-400 hover:bg-slate-50'}`}>
                            {proofFile ? (
                                <div className="flex flex-col items-center gap-3">
                                    <img src={URL.createObjectURL(proofFile)} alt="Preview" className="h-32 object-contain rounded-lg shadow-sm" />
                                    <span className="text-[10px] font-black text-blue-600 uppercase tracking-widest bg-blue-100 px-3 py-1 rounded-full">Change Image</span>
                                </div>
                            ) : (
                                <div className="flex flex-col items-center gap-2 py-4">
                                    <span className="text-4xl">📸</span>
                                    <span className="text-xs font-bold text-slate-500 uppercase tracking-widest text-center">Tap to select screenshot<br/>(bKash / Bank Receipt)</span>
                                </div>
                            )}
                            <input type="file" className="hidden" accept="image/*" onChange={(e) => setProofFile(e.target.files?.[0] || null)} disabled={uploading} />
                        </label>
                    </div>

                    <button 
                        onClick={confirmAndUploadPayment} 
                        disabled={uploading}
                        className="w-full bg-[#25D366] hover:bg-[#1DA851] disabled:bg-slate-300 disabled:cursor-not-allowed text-white py-4 rounded-xl text-sm font-black shadow-lg shadow-green-200 active:scale-95 transition tracking-widest uppercase flex items-center justify-center gap-2"
                    >
                        {uploading ? (
                            <><Loader2 className="w-5 h-5 animate-spin" /> Uploading & Saving...</>
                        ) : (
                            <>💸 Confirm Paid & Upload</>
                        )}
                    </button>
                </div>
            </div>
        </div>
      )}

    </div>
  );
}