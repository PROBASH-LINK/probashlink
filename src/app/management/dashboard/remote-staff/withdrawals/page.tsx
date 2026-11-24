"use client";
import { attachWithdrawalProof, uploadLegacyDocument, withdrawalProofLink } from "@/lib/documents/legacy-client";
import { completeRemoteStaffAction } from "@/lib/remote-staff/client";

import { useEffect, useState } from "react";
import Image from "next/image";
import type {InterviewCandidate} from '../remote-types';
import { useRemoteInterviews } from '../use-remote-interviews';
import toast, { Toaster } from "react-hot-toast";
import { Loader2 } from "lucide-react";

export default function RemoteWithdrawalsPage() {
  const {rows: withdrawals, loading, canAct, unavailable, refresh} = useRemoteInterviews('withdrawals');
  const emptyMessage = unavailable ? 'Withdrawal records are unavailable.' : 'No matching withdrawals are visible to your account.';
  const [paymentModalData, setPaymentModalData] = useState<InterviewCandidate | null>(null);
  const [mode, setMode] = useState<'attach' | 'clear'>('attach');
  const [proofFile, setProofFile] = useState<{file: File; preview: string; requestId: string} | null>(null);
  useEffect(() => () => { if (proofFile) URL.revokeObjectURL(proofFile.preview); }, [proofFile]);

  function selectProof(file?: File) {
    setProofFile(file ? {file, preview: URL.createObjectURL(file), requestId: crypto.randomUUID()} : null);
  }
  const [uploading, setUploading] = useState(false);
  const openPaymentModal = (item: InterviewCandidate, action: 'attach' | 'clear') => {
    if (!canAct) return;
    setMode(action);
    setPaymentModalData(item);
    setProofFile(null);
  };

  const save = async () => {
    if (!canAct || !paymentModalData || uploading) return;
    if (!proofFile) return toast.error("Choose a proof document first.");

    setUploading(true);

    try {
        if (mode === 'attach') {
          await attachWithdrawalProof(proofFile.file, paymentModalData.id, paymentModalData.payment_proof_url, proofFile.requestId);
          toast.success('Proof saved.');
        } else {
          const proof = await uploadLegacyDocument(proofFile.file, {
            bucket: 'payment_proofs', recordType: 'interview', recordId: paymentModalData.id, purpose: 'commission-proof',
          });
          const notification = await completeRemoteStaffAction('clear-commission', paymentModalData.id, { proof });
          toast.success('Payment cleared.');
          if (notification !== 'accepted') toast('WhatsApp: ' + notification);
        }
        setPaymentModalData(null);
        setProofFile(null);
        refresh();

    } catch (err) {
        toast.error((err instanceof Error ? err.message : 'The operation could not be confirmed. Please retry.'));
    } finally {
        setUploading(false);
    }
  };

  function proofActions(item: InterviewCandidate) {
    const url = item.payment_proof_url ? withdrawalProofLink(item.payment_proof_url) : '';
    return <div className="flex flex-col items-center gap-2">
      {url && <a href={url} target="_blank" rel="noopener noreferrer" className="text-xs font-bold text-blue-700 underline">View proof</a>}
      {canAct && <button onClick={() => openPaymentModal(item, 'attach')} className="rounded-md border px-3 py-2 text-xs font-bold">
        {item.payment_proof_url ? 'Replace proof' : 'Attach proof'}
      </button>}
    </div>;
  }

  return (
    <div className="w-full animate-in fade-in duration-500 pb-20 font-sans relative">
      <Toaster position="top-center" />
      
      <div className="mb-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">FINANCE MANAGEMENT</p>
            <h1 className="text-2xl md:text-3xl font-black text-slate-800">Pending Withdrawals</h1>
        </div>
        <button onClick={refresh} className="w-full md:w-auto bg-white border border-slate-200 text-slate-600 px-6 py-3.5 rounded-2xl text-xs font-black uppercase tracking-widest shadow-sm hover:bg-slate-50 transition active:scale-95 flex items-center justify-center gap-2">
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
                          <tr><td colSpan={5} className="p-10 text-center text-slate-400 font-black tracking-widest uppercase">{emptyMessage}</td></tr>
                      ) : withdrawals.map((item, index) => (
                          <tr key={item.id} className="hover:bg-slate-50 transition">
                              <td className="px-6 py-5 text-slate-300 font-mono font-black text-center">{index + 1}</td>
                              <td className="px-6 py-5">
                                  {/* 🚀 Team Leader & Staff Name Info Desktop */}
                                  <div className="flex flex-col gap-1.5">
                                      <span className="text-[9px] font-black text-slate-500 uppercase tracking-widest">
                                          👑 TL: {item.team_leader}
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
                                  {item.result === 'PASSED' ? (canAct ? (
                                      <button onClick={() => openPaymentModal(item, 'clear')} className="bg-[#25D366] hover:bg-[#1DA851] text-white px-5 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition shadow-md active:scale-95 flex items-center gap-2"><span>💸</span> Pay Commission</button>
                                  ) : <span>Admin action required</span>) : (
                                      <div className="flex flex-col items-center gap-1.5">
                                          <span className="inline-flex px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest bg-slate-100 text-green-600 border border-green-200">✅ Cleared</span>
                                      </div>
                                  )}
                                  {proofActions(item)}
                              </td>
                          </tr>
                      ))}
                  </tbody>
              </table>
          </div>
      </div>

      {/* MOBILE CARD VIEW */}
      <div className="md:hidden flex flex-col gap-4 mt-4">
          {loading || withdrawals.length === 0 ? <p role="status" className="p-6 text-center text-slate-600">{loading ? 'Loading…' : emptyMessage}</p> : withdrawals.map((item) => (
              <div key={item.id} className="bg-white p-6 rounded-[2rem] shadow-lg shadow-slate-200/20 border border-slate-100 flex flex-col gap-4">
                  <div className="flex justify-between items-start">
                      {/* 🚀 Team Leader & Staff Name Info Mobile */}
                      <div className="flex flex-col gap-1.5">
                          <span className="text-[9px] font-black text-slate-500 uppercase tracking-widest">👑 TL: {item.team_leader}</span>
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
                  {item.result === 'PASSED' ? (canAct ? (
                      <button onClick={() => openPaymentModal(item, 'clear')} className="w-full bg-[#25D366] text-white py-4 rounded-xl text-xs font-black shadow-lg shadow-green-200 flex justify-center items-center gap-2 uppercase">💸 Pay ৳3000</button>
                  ) : <span>Admin action required</span>) : null}
                  {proofActions(item)}
              </div>
          ))}
      </div>

      {/* UPLOAD PAYMENT PROOF MODAL */}
      {paymentModalData && canAct && !loading && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
            <div className="bg-white w-full max-w-md rounded-[2.5rem] shadow-2xl overflow-hidden my-auto animate-in zoom-in duration-300">
                <div className="bg-slate-900 p-6 flex justify-between items-center text-white relative">
                    <span className="font-black uppercase tracking-widest text-xs">{mode === 'clear' ? 'Clear Commission' : 'Withdrawal proof'}</span>
                    <button onClick={() => {setPaymentModalData(null); setProofFile(null);}} disabled={uploading} className="text-white hover:text-red-400 text-2xl absolute right-6 top-4">✕</button>
                </div>
                <div className="p-6 md:p-8">
                    <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 mb-6 text-center">
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">{mode === 'clear' ? 'Paying To' : 'Withdrawal record'}</p>
                        
                        {/* 🚀 Show Team Leader inside the modal as well */}
                        <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">👑 TL: {paymentModalData.team_leader}</p>
                        <h3 className="text-xl font-black text-purple-700 uppercase mb-2">💻 {paymentModalData.staff_ref}</h3>
                        
                        <p className="text-sm text-slate-600">Verify the payment destination in the approved payment record before attaching proof.</p>
                    </div>

                    <div className="mb-8">
                        <label htmlFor="withdrawal-proof-file" className="text-[10px] font-black text-slate-600 uppercase tracking-widest mb-2 block">Proof document · PDF, JPG or PNG, up to 4 MB</label>
                        <label className={`border-2 border-dashed rounded-2xl p-6 flex flex-col items-center justify-center cursor-pointer transition ${proofFile ? 'border-blue-500 bg-blue-50/50' : 'border-slate-300'}`}>
                            {proofFile?.file.type.startsWith('image/') ? <Image src={proofFile.preview} alt="Payment proof preview" width={192} height={128} unoptimized className="h-32 w-auto rounded-lg" /> : <span>{proofFile?.file.name ?? 'Choose file'}</span>}
                            <input id="withdrawal-proof-file" type="file" className="sr-only" accept="application/pdf,image/jpeg,image/png" onChange={(e) => selectProof(e.target.files?.[0])} disabled={uploading} />
                        </label>
                    </div>

                    <button onClick={save} disabled={uploading || !proofFile} className="w-full bg-[#25D366] disabled:bg-slate-300 text-white py-4 rounded-xl text-sm font-black shadow-lg flex justify-center items-center uppercase">
                        {uploading ? <Loader2 className="animate-spin" /> : mode === 'attach' ? 'Save proof' : '💸 Confirm Paid & Notify'}
                    </button>
                </div>
            </div>
        </div>
      )}
    </div>
  );
}
