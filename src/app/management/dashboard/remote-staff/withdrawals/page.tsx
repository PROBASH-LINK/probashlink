// ফাইল পাথ: src/app/management/dashboard/remote-staff/withdrawals/page.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import type {InterviewCandidate} from '../remote-types';
import {loadVerifiedProfile} from '@/lib/security/browser-session';
import { supabase } from "@/lib/supabase";
import toast, { Toaster } from "react-hot-toast";
import { Loader2 } from "lucide-react";

export default function RemoteWithdrawalsPage() {
  const [withdrawals, setWithdrawals] = useState<InterviewCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  
  // 🚀 Team Leader Map State
  const [teamLeaderMap, setTeamLeaderMap] = useState<Record<string, string>>({});

  // === Modal & Upload States ===
  const [paymentModalData, setPaymentModalData] = useState<InterviewCandidate | null>(null);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [staffBkash, setStaffBkash] = useState("Not Provided"); // 🚀 বিকাশ নাম্বার স্টেট

  const fetchWithdrawals = useCallback(() => {
    return loadVerifiedProfile('management').then(async sessionUser => {
    setLoading(true);
    const isAdminOrHR = sessionUser.role === "Admin" || sessionUser.role === "HR";
    const sessionUserName = sessionUser.name || sessionUser.username;

    // 🚀 Fetch All Staffs to Create Team Leader Mapping
    const { data: allStaffData } = await supabase.from('remote_staff_list').select('full_name, team_leader');
    const tMap: Record<string, string> = {};
    if (allStaffData) {
        allStaffData.forEach((s) => {
            tMap[s.full_name] = s.team_leader || 'N/A';
        });
    }
    setTeamLeaderMap(tMap);

    let staffNames: string[] =[];
    if (!isAdminOrHR) {
        const { data: remoteStaffs } = await supabase.from('remote_staff_list').select('full_name').eq('team_leader', sessionUserName);
        if (remoteStaffs) staffNames = remoteStaffs.map(s => s.full_name);
    }

    if (isAdminOrHR || staffNames.length > 0) {
        let query = supabase
          .from('interview_list')
          .select('*')
          .in('result', ['PASSED', 'Commission Cleared']) // 🚀 PASSED মানেই পেমেন্টের জন্য রেডি
          .order('id', { ascending: false });

        if (!isAdminOrHR) query = query.in('staff_ref', staffNames);

        const { data, error } = await query;
        if (!error && data) setWithdrawals(data);
    } else {
        setWithdrawals([]); 
    }

    }).catch(() => setWithdrawals([])).finally(() => setLoading(false));
  },[]);

  useEffect(() => { fetchWithdrawals(); }, [fetchWithdrawals]);

  // 🚀 Open Modal & Fetch Staff bKash Number
  const openPaymentModal = async (item: InterviewCandidate) => {
      setPaymentModalData(item);
      setProofFile(null);
      setStaffBkash("Loading...");

      const { data } = await supabase.from('remote_staff_list').select('bkash_number').eq('full_name', item.staff_ref).maybeSingle();
      if (data && data.bkash_number) setStaffBkash(data.bkash_number);
      else setStaffBkash("Not Provided by Staff");
  };

  const confirmAndUploadPayment = async () => {
    if (!paymentModalData) return;
    if (!proofFile) return toast.error("Please upload a payment screenshot first!");

    setUploading(true);

    try {
        const fileExt = proofFile.name.split('.').pop();
        const fileName = `proof_${paymentModalData.id}_${Date.now()}.${fileExt}`;

        const { data: uploadData, error: uploadError } = await supabase.storage.from('payment_proofs').upload(fileName, proofFile);
        if (uploadError) throw new Error("Image upload failed: " + uploadError.message);

        const { data: publicUrlData } = supabase.storage.from('payment_proofs').getPublicUrl(fileName);
        const proofUrl = publicUrlData.publicUrl;

        const { error: dbError } = await supabase
            .from('interview_list')
            .update({ result: 'Commission Cleared', payment_proof_url: proofUrl })
            .eq('id', paymentModalData.id);

        if (dbError) throw new Error("Database update failed");

        // 📲 🚀 Send WhatsApp Message to Remote Staff using Ultramsg
        try {
            const { data: staffData } = await supabase.from('remote_staff_list').select('whatsapp_number').eq('full_name', paymentModalData.staff_ref).maybeSingle();
            
            if (staffData && staffData.whatsapp_number) {
                let sPhone = staffData.whatsapp_number.replace(/\D/g, '');
                if (sPhone.length === 11 && sPhone.startsWith("01")) sPhone = "88" + sPhone;
                const formattedPhone = sPhone.startsWith('+') ? sPhone : `+${sPhone}`;

                const msg = `💸 *Payment Received!*\n\nHello ${paymentModalData.staff_ref},\nআপনার ক্যান্ডিডেট *${paymentModalData.name}* (PP: ${paymentModalData.passport})-এর কমিশন *৩,০০০ ৳* আপনার একাউন্টে ক্লিয়ার করা হয়েছে। ✅\n\nদয়া করে ড্যাশবোর্ড থেকে পেমেন্ট প্রুফ চেক করে নিন।\n\n- *AL ISLAH INT. HQ*`;

                const instanceId = 'instance165608';
                const token = 'u5vg1nipbiuzwz34';
                const apiUrl = `https://api.ultramsg.com/${instanceId}/messages/chat`;
                
                const params = new URLSearchParams();
                params.append('token', token);
                params.append('to', formattedPhone);
                params.append('body', msg);

                await fetch(apiUrl, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: params.toString() });
            }
        } catch (err) { console.error("WA Notification Failed", err); }

        toast.success("✅ Payment Cleared & Notified!");
        setPaymentModalData(null);
        setProofFile(null);
        fetchWithdrawals();

    } catch (err) {
        toast.error((err instanceof Error ? err.message : 'The operation could not be confirmed. Please retry.'));
    } finally {
        setUploading(false);
    }
  };

  return (
    <div className="w-full animate-in fade-in duration-500 pb-20 font-sans relative">
      <Toaster position="top-center" />
      
      <div className="mb-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">FINANCE MANAGEMENT</p>
            <h1 className="text-2xl md:text-3xl font-black text-slate-800">Pending Withdrawals</h1>
        </div>
        <button onClick={fetchWithdrawals} className="w-full md:w-auto bg-white border border-slate-200 text-slate-600 px-6 py-3.5 rounded-2xl text-xs font-black uppercase tracking-widest shadow-sm hover:bg-slate-50 transition active:scale-95 flex items-center justify-center gap-2">
            🔄 Refresh Data
        </button>
      </div>

      {/* DESKTOP VIEW TABLE */}
      <div className="hidden md:block bg-white rounded-[2rem] shadow-[0_10px_40px_rgba(0,0,0,0.03)] border border-slate-100 overflow-hidden w-full">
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
                          <tr><td colSpan={5} className="p-10 text-center text-slate-400 font-black tracking-widest uppercase animate-pulse">Loading...</td></tr>
                      ) : withdrawals.length === 0 ? (
                          <tr><td colSpan={5} className="p-10 text-center text-slate-400 font-black tracking-widest uppercase">No pending payments.</td></tr>
                      ) : withdrawals.map((item, index) => (
                          <tr key={item.id} className="hover:bg-slate-50 transition">
                              <td className="px-6 py-5 text-slate-300 font-mono font-black text-center">{index + 1}</td>
                              <td className="px-6 py-5">
                                  {/* 🚀 Team Leader & Staff Name Info Desktop */}
                                  <div className="flex flex-col gap-1.5">
                                      <span className="text-[9px] font-black text-slate-500 uppercase tracking-widest">
                                          👑 TL: {teamLeaderMap[item.staff_ref] || "N/A"}
                                      </span>
                                      <span className="inline-flex w-fit px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest bg-purple-50 text-purple-700 border border-purple-100 shadow-sm">
                                          💻 {item.staff_ref}
                                      </span>
                                  </div>
                              </td>
                              <td className="px-6 py-5">
                                  <div className="flex flex-col"><span className="font-black text-slate-800 uppercase">{item.name}</span><span className="text-[10px] text-slate-500 uppercase font-bold mt-0.5">Passport: <span className="text-blue-600 font-mono">{item.passport}</span></span></div>
                              </td>
                              <td className="px-6 py-5 text-center"><span className="text-lg font-black text-slate-800">৳ 3,000</span></td>
                              <td className="px-6 py-5 text-center flex justify-center gap-2">
                                  {item.result === 'PASSED' ? (
                                      <button onClick={() => openPaymentModal(item)} className="bg-[#25D366] hover:bg-[#1DA851] text-white px-5 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition shadow-md active:scale-95 flex items-center gap-2"><span>💸</span> Pay Commission</button>
                                  ) : (
                                      <div className="flex flex-col items-center gap-1.5">
                                          <span className="inline-flex px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest bg-slate-100 text-green-600 border border-green-200">✅ Cleared</span>
                                          {item.payment_proof_url && <a href={item.payment_proof_url} target="_blank" rel="noopener noreferrer" className="text-[9px] font-black text-blue-600 hover:text-blue-800 uppercase tracking-widest underline decoration-blue-200 underline-offset-2">👁️ View Proof</a>}
                                      </div>
                                  )}
                              </td>
                          </tr>
                      ))}
                  </tbody>
              </table>
          </div>
      </div>

      {/* MOBILE CARD VIEW */}
      <div className="md:hidden flex flex-col gap-4 mt-4">
          {withdrawals.map((item) => (
              <div key={item.id} className="bg-white p-6 rounded-[2rem] shadow-lg shadow-slate-200/20 border border-slate-100 flex flex-col gap-4">
                  <div className="flex justify-between items-start">
                      {/* 🚀 Team Leader & Staff Name Info Mobile */}
                      <div className="flex flex-col gap-1.5">
                          <span className="text-[9px] font-black text-slate-500 uppercase tracking-widest">👑 TL: {teamLeaderMap[item.staff_ref] || "N/A"}</span>
                          <div className="text-[9px] font-black text-purple-700 uppercase tracking-widest bg-purple-50 px-2.5 py-1 rounded-md border border-purple-100 w-fit">💻 {item.staff_ref}</div>
                      </div>
                      <span className={`px-2.5 py-1 rounded-md text-[9px] font-black uppercase tracking-widest shadow-sm border ${item.result === 'Commission Cleared' ? 'bg-green-50 text-green-700 border-green-100' : 'bg-yellow-50 text-yellow-700 border-yellow-100'}`}>
                          {item.result === 'Commission Cleared' ? '✅ Cleared' : '⏳ Pending'}
                      </span>
                  </div>
                  <div>
                      <h3 className="font-black text-slate-800 uppercase text-xl">{item.name}</h3>
                      <p className="text-blue-600 font-mono font-black text-sm">🛂 {item.passport}</p>
                  </div>
                  {item.result === 'PASSED' ? (
                      <button onClick={() => openPaymentModal(item)} className="w-full bg-[#25D366] text-white py-4 rounded-xl text-xs font-black shadow-lg shadow-green-200 flex justify-center items-center gap-2 uppercase">💸 Pay ৳3000</button>
                  ) : (
                      item.payment_proof_url && <a href={item.payment_proof_url} target="_blank" className="w-full bg-slate-50 text-blue-600 border border-blue-100 py-3.5 rounded-xl text-xs font-black flex justify-center items-center uppercase">👁️ View Proof</a>
                  )}
              </div>
          ))}
      </div>

      {/* UPLOAD PAYMENT PROOF MODAL */}
      {paymentModalData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
            <div className="bg-white w-full max-w-md rounded-[2.5rem] shadow-2xl overflow-hidden my-auto animate-in zoom-in duration-300">
                <div className="bg-slate-900 p-6 flex justify-between items-center text-white relative">
                    <span className="font-black uppercase tracking-widest text-xs">Clear Commission</span>
                    <button onClick={() => setPaymentModalData(null)} disabled={uploading} className="text-white hover:text-red-400 text-2xl absolute right-6 top-4">✕</button>
                </div>
                <div className="p-6 md:p-8">
                    <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 mb-6 text-center">
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Paying To</p>
                        
                        {/* 🚀 Show Team Leader inside the modal as well */}
                        <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">👑 TL: {teamLeaderMap[paymentModalData.staff_ref] || "N/A"}</p>
                        <h3 className="text-xl font-black text-purple-700 uppercase mb-2">💻 {paymentModalData.staff_ref}</h3>
                        
                        {/* 🚀 Show bKash Number fetched from database */}
                        <div className="bg-purple-100 border border-purple-200 py-2 rounded-xl text-purple-800 font-mono font-black text-sm tracking-widest">
                            {staffBkash}
                        </div>
                    </div>

                    <div className="mb-8">
                        <label className="text-[10px] font-black text-slate-600 uppercase tracking-widest mb-2 block">Upload Screenshot <span className="text-red-500">*</span></label>
                        <label className={`border-2 border-dashed rounded-2xl p-6 flex flex-col items-center justify-center cursor-pointer transition ${proofFile ? 'border-blue-500 bg-blue-50/50' : 'border-slate-300'}`}>
                            {proofFile ? <img src={URL.createObjectURL(proofFile)} alt="Payment proof preview" className="h-32 rounded-lg" /> : <div className="text-4xl text-center py-4">📸</div>}
                            <input type="file" className="hidden" accept="image/*" onChange={(e) => setProofFile(e.target.files?.[0] || null)} disabled={uploading} />
                        </label>
                    </div>

                    <button onClick={confirmAndUploadPayment} disabled={uploading} className="w-full bg-[#25D366] disabled:bg-slate-300 text-white py-4 rounded-xl text-sm font-black shadow-lg flex justify-center items-center uppercase">
                        {uploading ? <Loader2 className="animate-spin" /> : "💸 Confirm Paid & Notify"}
                    </button>
                </div>
            </div>
        </div>
      )}
    </div>
  );
}