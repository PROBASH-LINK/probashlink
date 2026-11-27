// ফাইল পাথ: src/app/management/dashboard/daily-settlement/page.tsx
"use client";

import { useState, useEffect, useCallback, useEffectEvent } from "react";
import {loadVerifiedProfile} from '@/lib/security/browser-session';
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activityLogger";
import { useCountry } from "@/context/CountryContext";
import toast from "react-hot-toast";
import { Toaster } from "@/components/theme/ThemedToaster";
import { Loader2, Download } from "lucide-react"; // 🚀 Loader & Download icon

type SettlementRecord = {
    id: number; settlement_date: string; manager_name: string; voucher_range: string; total_collected: number | string;
    cash_amount: number | string; dbbl_amount: number | string; islami_amount: number | string; brac_amount: number | string;
    sonali_amount: number | string; nagad_amount: number | string; status: string; note: string; verified_by: string;
    manager_signature: string | null; admin_signature: string | null; admin_seal: string | null;
};
export default function DailySettlementPage() {
  const { selectedCountry } = useCountry();

  const getBDDateString = () => {
      const date = new Date();
      const formatter = new Intl.DateTimeFormat('en-GB', {
          timeZone: 'Asia/Dhaka',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit'
      });
      const parts = formatter.formatToParts(date);
      const day = parts.find(p => p.type === 'day')?.value;
      const month = parts.find(p => p.type === 'month')?.value;
      const year = parts.find(p => p.type === 'year')?.value;
      return `${year}-${month}-${day}`;
  };

  const [currentUser, setCurrentUser] = useState<{name: string; role: string; signature_url?: string | null; seal_url?: string | null} | null>(null);
  const[receipts, setReceipts] = useState<{id: number; voucher_no: string; passport_name: string; amount: number | string; method: string}[]>([]);
  const [loading, setLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);

  const [activeTab, setActiveTab] = useState<'Today' | 'History'>('Today');
  const [historyLogs, setHistoryLogs] = useState<SettlementRecord[]>([]);

  const[settlementData, setSettlementData] = useState<SettlementRecord | null>(null);
  const[viewingDate, setViewingDate] = useState<string>("");

  const [inputs, setInputs] = useState({
      cash: "", dbbl: "", islami: "", brac: "", sonali: "", nagad: "", note: ""
  });

  const [sigBase64, setSigBase64] = useState({ manager: '', seal: '', admin: '' });

  const todayDate = getBDDateString();

  const getDisplayDate = (dateString: string) => {
      const dateObj = new Date(`${dateString}T12:00:00Z`);
      return `${dateObj.toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' })}, ${dateObj.toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' })}`;
  };

  const displayDate = getDisplayDate(todayDate);

  const fetchDataForDate = useCallback(async (targetDate: string, countryFilter: string) => {
    setLoading(true);
    const { data: dayReceipts } = await supabase.from('money_receipts')
        .select('*')
        .eq('date', targetDate)
        .eq('country', countryFilter)
        .order('id', { ascending: false });
    setReceipts(dayReceipts || []);

    const { data: existing } = await supabase.from('daily_settlements')
        .select('*')
        .eq('settlement_date', targetDate)
        .eq('country', countryFilter)
        .maybeSingle();
    setSettlementData(existing || null);
    setViewingDate(targetDate);
    setLoading(false);
  }, []);

  const fetchHistory = useCallback(async (countryFilter: string) => {
      setLoading(true);
      const { data } = await supabase.from('daily_settlements')
          .select('*')
          .eq('country', countryFilter)
          .order('settlement_date', { ascending: false });
      setHistoryLogs(data || []);
      setActiveTab('History');
      setLoading(false);
  }, []);

  const loadCurrentView = useEffectEvent(() => {
    if (activeTab === 'Today') void fetchDataForDate(viewingDate || todayDate, selectedCountry);
    else void fetchHistory(selectedCountry);
  });
  useEffect(() => {
    const controller = new AbortController();
    loadVerifiedProfile('management', {signal: controller.signal}).then(user => {
      if (controller.signal.aborted) return;
      setCurrentUser(user);
      loadCurrentView();
    }).catch(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [selectedCountry]);

  useEffect(() => {
    const fetchBase64 = async (url: string | null) => {
        if (!url) return '';
        try {
            const res = await fetch(url);
            const blob = await res.blob();
            return new Promise<string>((resolve) => {
                const reader = new FileReader();
                reader.onloadend = () => resolve(reader.result as string);
                reader.readAsDataURL(blob);
            });
        } catch (e) {
            console.error("CORS fetch failed", e);
            return url;
        }
    };

    if (settlementData) {
        Promise.all([
            fetchBase64(settlementData.manager_signature),
            fetchBase64(settlementData.admin_seal),
            fetchBase64(settlementData.admin_signature)
        ]).then(([manager, seal, admin]) => {
            setSigBase64({ manager, seal, admin });
        });
    }
  }, [settlementData]);

  const sysTotals = {
      total: receipts.reduce((sum, r) => sum + Number(r.amount), 0),
      cash: receipts.filter(r => r.method === 'Cash').reduce((sum, r) => sum + Number(r.amount), 0),
      dbbl: receipts.filter(r => r.method === 'Dutch Bangla Bank').reduce((sum, r) => sum + Number(r.amount), 0),
      islami: receipts.filter(r => r.method === 'Islami Bank').reduce((sum, r) => sum + Number(r.amount), 0),
      brac: receipts.filter(r => r.method === 'BRAC Bank').reduce((sum, r) => sum + Number(r.amount), 0),
      sonali: receipts.filter(r => r.method === 'Sonali Bank').reduce((sum, r) => sum + Number(r.amount), 0),
      // Online bKash receipts (method 'bKash') settle to the same MFS line as manual Nagad/bKash entries.
      nagad: receipts.filter(r => r.method === 'Nagad/Bkash' || r.method === 'bKash').reduce((sum, r) => sum + Number(r.amount), 0),
  };

  const inputGrandTotal = (Number(inputs.cash) || 0) + (Number(inputs.dbbl) || 0) + (Number(inputs.islami) || 0) + (Number(inputs.brac) || 0) + (Number(inputs.sonali) || 0) + (Number(inputs.nagad) || 0);

  const handleSettlementSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!currentUser) return;
    if(receipts.length === 0) return alert(`No collections found for today in ${selectedCountry}!`);
    setIsProcessing(true);

    const vRange = receipts.length > 0
        ? receipts.map(r => r.voucher_no.replace('MR-', '')).join(', ')
        : 'N/A';

    const { error } = await supabase.from('daily_settlements').insert([{
        settlement_date: todayDate,
        voucher_range: vRange,
        total_collected: sysTotals.total,
        cash_amount: Number(inputs.cash) || 0,
        dbbl_amount: Number(inputs.dbbl) || 0,
        islami_amount: Number(inputs.islami) || 0,
        brac_amount: Number(inputs.brac) || 0,
        sonali_amount: Number(inputs.sonali) || 0,
        nagad_amount: Number(inputs.nagad) || 0,
        note: inputs.note,
        manager_name: currentUser.name,
        manager_signature: currentUser.signature_url || null,
        country: selectedCountry,
        status: 'Pending'
    }]);

    if (!error) {
        await logActivity('ADD', 'Daily Settlement', `Submitted Ledger for ${displayDate} (${selectedCountry})`);
        fetchDataForDate(todayDate, selectedCountry);
        toast.success("Ledger submitted successfully!");
    } else {
        toast.error("Error saving settlement: " + error.message);
    }
    setIsProcessing(false);
  };

  const handleVerify = async () => {
      if (!currentUser || !settlementData) return;
      setIsProcessing(true);

      await supabase.from('daily_settlements').update({
          status: 'Approved',
          verified_by: currentUser.name,
          admin_signature: currentUser.signature_url || null,
          admin_seal: currentUser.seal_url || null
      }).eq('id', settlementData.id);
      await logActivity('UPDATE', 'Daily Settlement', `Approved Ledger for ${getDisplayDate(viewingDate)} (${selectedCountry})`);
      toast.success("Ledger Approved & Stamped!");
      fetchDataForDate(viewingDate, selectedCountry);
      setIsProcessing(false);
  };

  const handleDownloadPNG = async () => {
    setIsProcessing(true);
    const toastId = toast.loading("Generating PNG...");

    try {
        window.scrollTo(0, 0);
        await new Promise((resolve) => setTimeout(resolve, 500));

        const element = document.getElementById("print-ledger-area");
        if(element) {
            const htmlToImage = await import('html-to-image');
            const dataUrl = await htmlToImage.toPng(element, {
                quality: 1,
                backgroundColor: "#ffffff",
                pixelRatio: 2
            });

            const link = document.createElement("a");
            link.href = dataUrl;
            link.download = `Settlement_${selectedCountry}_${viewingDate}.png`;
            link.click();
            toast.success("সফলভাবে ডাউনলোড হয়েছে!", { id: toastId });
        }
    } catch (err) {
        console.error("PNG Error:", err);
        toast.error("Failed to download image.", { id: toastId });
    }
    setIsProcessing(false);
  };

  // 🚀 History থেকে সরাসরি Download করার লজিক
  const handleHistoryDownload = async (targetDate: string) => {
      setIsProcessing(true);
      const toastId = toast.loading("Preparing ledger for download...");

      setActiveTab('Today');
      await fetchDataForDate(targetDate, selectedCountry);

      // ডাটাবেস থেকে ইমেজ Base64 এ কনভার্ট হয়ে UI তে রেন্ডার হওয়ার জন্য একটু সময় দেওয়া হলো
      setTimeout(() => {
          toast.dismiss(toastId);
          handleDownloadPNG().finally(() => setIsProcessing(false));
      }, 1200);
  };

  if (loading) return <div className="p-10 text-center text-ink-slate-600 font-bold animate-pulse">Loading Data...</div>;

  return (
    <div className="w-full pb-20 font-sans text-ink-slate-800 relative">
      <Toaster position="top-center" />

      {/* ==================== SCREEN HEADER & TABS ==================== */}
      <div className="print:hidden">
          <div className="mb-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-surface-white p-6 rounded-2xl shadow-sm border border-line-slate-200">
              <div>
                  <h1 className="text-2xl font-black text-ink-slate-900 flex items-center gap-2">
                      <span className="text-3xl">🧾</span> Ledger & Settlement <span className="text-ink-teal-700 text-lg">({selectedCountry})</span>
                  </h1>
                  <p className="text-ink-slate-500 font-bold mt-1 text-sm">
                      {activeTab === 'Today' ? `Viewing: ${getDisplayDate(viewingDate)}` : "All Past Settlements"}
                  </p>
              </div>

              <div className="flex bg-surface-slate-100 p-1 rounded-xl">
                  <button
                      onClick={() => { setActiveTab('Today'); fetchDataForDate(todayDate, selectedCountry); }}
                      className={`px-6 py-2 rounded-lg font-bold text-sm transition ${activeTab === 'Today' && viewingDate === todayDate ? 'bg-surface-white text-ink-teal-600 shadow-sm' : 'text-ink-slate-500 hover:text-ink-slate-800'}`}
                  >
                      Today&apos;s Ledger
                  </button>
                  <button
                      onClick={() => fetchHistory(selectedCountry)}
                      className={`px-6 py-2 rounded-lg font-bold text-sm transition ${activeTab === 'History' ? 'bg-surface-white text-ink-teal-600 shadow-sm' : 'text-ink-slate-500 hover:text-ink-slate-800'}`}
                  >
                      History
                  </button>
              </div>
          </div>
      </div>

      {/* ==================== HISTORY TAB VIEW ==================== */}
      {activeTab === 'History' && (
          <div className="bg-surface-white rounded-2xl shadow-sm border border-line-slate-200 overflow-hidden print:hidden animate-in fade-in slide-in-from-bottom-4">
              <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm whitespace-nowrap">
                      <thead className="bg-surface-slate-50 border-b border-line-slate-100 text-ink-slate-500 uppercase text-xs print:text-[10px] font-black tracking-widest">
                          <tr>
                              <th className="px-6 py-4">Date</th>
                              <th className="px-6 py-4">Manager</th>
                              <th className="px-6 py-4 w-48">Voucher Range</th>
                              <th className="px-6 py-4 text-right">Total Amount</th>
                              <th className="px-6 py-4 text-center">Status</th>
                              <th className="px-6 py-4 text-center">Action</th>
                          </tr>
                      </thead>
                      <tbody className="divide-y divide-line-slate-50">
                          {historyLogs.length === 0 ? <tr><td colSpan={6} className="text-center py-10 text-ink-slate-600 font-bold">No history found for {selectedCountry}.</td></tr> : null}
                          {historyLogs.map(log => (
                              <tr key={log.id} className="hover:bg-surface-slate-50 transition">
                                  <td className="px-6 py-4 font-bold text-ink-slate-700">{getDisplayDate(log.settlement_date)}</td>
                                  <td className="px-6 py-4 font-bold text-ink-slate-600 uppercase text-xs">{log.manager_name}</td>
                                  <td className="px-6 py-4 font-mono text-ink-slate-500 text-xs print:text-[10px] leading-tight max-w-[200px] break-words whitespace-normal font-black">
                                      {log.voucher_range || 'N/A'}
                                  </td>
                                  <td className="px-6 py-4 font-black text-right text-ink-teal-700 text-base">{Number(log.total_collected).toLocaleString()} ৳</td>
                                  <td className="px-6 py-4 text-center">
                                      <span className={`px-3 py-1 rounded-full text-xs print:text-[10px] font-black uppercase ${log.status === 'Approved' ? 'bg-surface-green-100 text-ink-green-700' : log.status === 'Rejected' ? 'bg-surface-red-100 text-ink-red-700' : 'bg-surface-yellow-100 text-ink-yellow-700'}`}>
                                          {log.status}
                                      </span>
                                  </td>
                                  <td className="px-6 py-4 text-center">
                                      {/* 🚀 Updated Button to Download PNG directly */}
                                      <button
                                          disabled={isProcessing}
                                          onClick={() => handleHistoryDownload(log.settlement_date)}
                                          className="bg-surface-teal-50 text-ink-teal-700 hover:bg-action-teal-600 hover:text-white border border-line-teal-200 px-4 py-2 rounded-lg text-xs print:text-[11px] font-black transition flex items-center justify-center gap-1.5 mx-auto disabled:opacity-50"
                                      >
                                          {isProcessing && viewingDate === log.settlement_date ? <Loader2 size={14} className="animate-spin"/> : <Download size={14}/>}
                                          Download PNG
                                      </button>
                                  </td>
                              </tr>
                          ))}
                      </tbody>
                  </table>
              </div>
          </div>
      )}

      {/* ==================== TODAY / SINGLE LEDGER VIEW ==================== */}
      {activeTab === 'Today' && (
        <div className="animate-in fade-in">

          <div className="mb-6 flex justify-between items-center print:hidden">
              {viewingDate !== todayDate && (
                  <button onClick={() => { setActiveTab('History'); fetchHistory(selectedCountry); }} className="text-ink-slate-500 font-bold text-sm flex items-center gap-1 hover:text-ink-teal-600 transition">
                      ⬅ Back to History
                  </button>
              )}
              {settlementData && (
                  <button disabled={isProcessing || !sigBase64.manager} onClick={handleDownloadPNG} className="bg-action-teal-600 text-white px-5 py-2.5 rounded-xl font-bold shadow-lg hover:bg-teal-700 transition flex items-center gap-2 ml-auto disabled:opacity-50">
                      {isProcessing ? "Processing..." : "📥 Download PNG"}
                  </button>
              )}
          </div>

          {!settlementData ? (
              /* ==================== INPUT FORM ==================== */
              <div className="grid lg:grid-cols-2 gap-8 print:hidden">
                  <div className="bg-surface-white p-6 rounded-2xl shadow-sm border border-line-slate-200">
                      <h3 className="font-black text-ink-slate-700 uppercase tracking-widest text-sm mb-4">System Calculated Totals</h3>
                      <div className="space-y-3">
                          <div className="flex justify-between p-3 bg-surface-slate-50 rounded-lg"><span className="font-bold text-ink-slate-500">Cash in Hand</span><span className="font-black">{sysTotals.cash.toLocaleString()} ৳</span></div>
                          <div className="flex justify-between p-3 bg-surface-slate-50 rounded-lg"><span className="font-bold text-ink-slate-500">Dutch Bangla Bank</span><span className="font-black">{sysTotals.dbbl.toLocaleString()} ৳</span></div>
                          <div className="flex justify-between p-3 bg-surface-slate-50 rounded-lg"><span className="font-bold text-ink-slate-500">Islami Bank</span><span className="font-black">{sysTotals.islami.toLocaleString()} ৳</span></div>
                          <div className="flex justify-between p-3 bg-surface-slate-50 rounded-lg"><span className="font-bold text-ink-slate-500">BRAC Bank</span><span className="font-black">{sysTotals.brac.toLocaleString()} ৳</span></div>
                          <div className="flex justify-between p-3 bg-surface-slate-50 rounded-lg"><span className="font-bold text-ink-slate-500">Sonali Bank</span><span className="font-black">{sysTotals.sonali.toLocaleString()} ৳</span></div>
                          <div className="flex justify-between p-3 bg-surface-slate-50 rounded-lg"><span className="font-bold text-ink-slate-500">Nagad/Bkash</span><span className="font-black">{sysTotals.nagad.toLocaleString()} ৳</span></div>
                          <div className="flex justify-between p-4 bg-slate-800 text-white rounded-lg mt-4"><span className="font-bold uppercase tracking-wider">Grand Total Expected</span><span className="font-black text-xl">{sysTotals.total.toLocaleString()} ৳</span></div>
                      </div>
                  </div>

                  <div className="bg-surface-white p-6 rounded-2xl shadow-sm border border-line-slate-200">
                      <h3 className="font-black text-ink-slate-700 uppercase tracking-widest text-sm mb-4">End of Day Handover</h3>
                      <form onSubmit={handleSettlementSubmit} className="space-y-3">
                          <div className="grid grid-cols-2 gap-3">
                              <div><label className="text-xs print:text-[10px] font-bold text-ink-slate-600 uppercase">Cash Amount</label><input type="number" value={inputs.cash} onChange={e=>setInputs({...inputs, cash: e.target.value})} className="w-full border p-2 rounded-lg bg-surface-slate-50 font-bold outline-teal-500" /></div>
                              <div><label className="text-xs print:text-[10px] font-bold text-ink-slate-600 uppercase">Dutch Bangla Bank</label><input type="number" value={inputs.dbbl} onChange={e=>setInputs({...inputs, dbbl: e.target.value})} className="w-full border p-2 rounded-lg bg-surface-slate-50 font-bold outline-teal-500" /></div>
                              <div><label className="text-xs print:text-[10px] font-bold text-ink-slate-600 uppercase">Islami Bank</label><input type="number" value={inputs.islami} onChange={e=>setInputs({...inputs, islami: e.target.value})} className="w-full border p-2 rounded-lg bg-surface-slate-50 font-bold outline-teal-500" /></div>
                              <div><label className="text-xs print:text-[10px] font-bold text-ink-slate-600 uppercase">BRAC Bank</label><input type="number" value={inputs.brac} onChange={e=>setInputs({...inputs, brac: e.target.value})} className="w-full border p-2 rounded-lg bg-surface-slate-50 font-bold outline-teal-500" /></div>
                              <div><label className="text-xs print:text-[10px] font-bold text-ink-slate-600 uppercase">Sonali Bank</label><input type="number" value={inputs.sonali} onChange={e=>setInputs({...inputs, sonali: e.target.value})} className="w-full border p-2 rounded-lg bg-surface-slate-50 font-bold outline-teal-500" /></div>
                              <div><label className="text-xs print:text-[10px] font-bold text-ink-slate-600 uppercase">Nagad/Bkash</label><input type="number" value={inputs.nagad} onChange={e=>setInputs({...inputs, nagad: e.target.value})} className="w-full border p-2 rounded-lg bg-surface-slate-50 font-bold outline-teal-500" /></div>
                          </div>

                          <div className="flex justify-between items-center p-4 bg-surface-teal-50 border border-line-teal-200 rounded-xl mt-2">
                              <span className="font-bold text-ink-teal-800 uppercase text-xs tracking-widest">Your Input Total</span>
                              <span className="font-black text-ink-teal-700 text-2xl">{inputGrandTotal.toLocaleString()} ৳</span>
                          </div>
                          {inputGrandTotal !== sysTotals.total && inputGrandTotal > 0 && (
                              <p className="text-xs print:text-[10px] font-bold text-ink-red-700 bg-surface-red-50 p-2 rounded">⚠️ Alert: Your input total does not match the system total.</p>
                          )}

                          <div className="mt-2"><label className="text-xs print:text-[10px] font-bold text-ink-slate-600 uppercase">Note / Remarks</label><textarea value={inputs.note} onChange={e=>setInputs({...inputs, note: e.target.value})} className="w-full border p-2 rounded-lg bg-surface-slate-50 text-sm outline-teal-500" rows={2}></textarea></div>

                          <button type="submit" disabled={isProcessing || receipts.length===0 || viewingDate !== todayDate} className="w-full bg-slate-800 text-white py-4 rounded-xl font-black shadow-lg hover:bg-black transition uppercase tracking-widest text-xs mt-4 disabled:opacity-50">
                              Submit Ledger to Admin
                          </button>
                      </form>
                  </div>
              </div>
          ) : (
              /* ==================== VIEW / ADMIN PANEL & LEDGER SCREEN ==================== */
              <div className="space-y-6">

                  {currentUser?.role === 'Admin' && settlementData.status === 'Pending' && (
                      <div className="bg-surface-yellow-50 border border-line-yellow-200 p-5 rounded-2xl flex justify-between items-center shadow-sm print:hidden">
                          <div>
                              <h3 className="font-black text-ink-yellow-800 flex items-center gap-2"><span className="animate-pulse">🔔</span> Pending Verification</h3>
                              <p className="text-xs font-bold text-ink-yellow-800 mt-1">Please verify the amounts below. Approving will permanently lock this ledger and stamp your seal.</p>
                          </div>
                          <div className="flex gap-3">

                              <button disabled={isProcessing} onClick={handleVerify} className="bg-action-green-600 text-white hover:bg-green-700 px-5 py-2 rounded-xl font-bold transition shadow-md">Approve & Stamp</button>
                          </div>
                      </div>
                  )}

                  {/* === PRINT AREA (Target for PNG) === */}
                  <div id="print-ledger-area" className="theme-paper bg-surface-white p-10 md:p-14 rounded-2xl shadow-xl border border-line-slate-200 w-full max-w-5xl mx-auto relative overflow-hidden">

                      {settlementData.status === 'Approved' && (
                          <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 text-ink-green-500/10 font-black text-9xl uppercase -rotate-45 pointer-events-none whitespace-nowrap z-0">APPROVED</div>
                      )}

                      <div className="relative z-10">
                          <div className="text-center border-b-2 border-black pb-4 mb-6">
                              <h1 className="text-2xl md:text-4xl font-black uppercase tracking-widest text-ink-slate-900">Al Islah International</h1>
                              <p className="text-sm font-bold mt-1 tracking-widest text-ink-slate-600">DAILY SETTLEMENT LEDGER ({selectedCountry.toUpperCase()})</p>
                          </div>

                          <div className="flex justify-between items-end mb-8 text-ink-slate-800">
                              <div>
                                  <p className="font-bold text-sm">Date: <span className="font-medium">{getDisplayDate(viewingDate)}</span></p>
                                  <p className="font-bold text-sm mt-1">Status: <span className={`font-black uppercase ${settlementData.status === 'Approved' ? 'text-ink-green-600' : 'text-ink-yellow-600'}`}>{settlementData.status}</span></p>
                              </div>
                              <div className="text-right border-2 border-slate-800 p-3 bg-surface-slate-50">
                                  <p className="text-xs print:text-[10px] font-black uppercase tracking-widest text-ink-slate-500">System Total Collected</p>
                                  <h2 className="text-2xl font-black text-ink-slate-900">{Number(settlementData.total_collected).toLocaleString()} BDT</h2>
                              </div>
                          </div>

                          <table className="w-full text-left text-xs md:text-sm mb-8 border-collapse border border-line-slate-300 text-ink-slate-800">
                              <thead className="bg-surface-slate-100">
                                  <tr>
                                      <th className="border border-line-slate-300 px-3 py-2 font-black uppercase text-xs print:text-[10px] w-12 text-center">SL</th>
                                      <th className="border border-line-slate-300 px-3 py-2 font-black uppercase text-xs print:text-[10px]">Voucher No</th>
                                      <th className="border border-line-slate-300 px-3 py-2 font-black uppercase text-xs print:text-[10px]">Client Name</th>
                                      <th className="border border-line-slate-300 px-3 py-2 font-black uppercase text-xs print:text-[10px] text-center">Method</th>
                                      <th className="border border-line-slate-300 px-3 py-2 font-black uppercase text-xs print:text-[10px] text-right">Amount (BDT)</th>
                                  </tr>
                              </thead>
                              <tbody>
                                  {receipts.map((r, i) => (
                                      <tr key={r.id}>
                                          <td className="border border-line-slate-300 px-3 py-2 text-center font-bold text-ink-slate-500">{i + 1}</td>
                                          <td className="border border-line-slate-300 px-3 py-2 font-mono font-bold">{r.voucher_no}</td>
                                          <td className="border border-line-slate-300 px-3 py-2 uppercase font-bold">{r.passport_name}</td>
                                          <td className="border border-line-slate-300 px-3 py-2 uppercase text-center text-ink-slate-600 text-xs">{r.method}</td>
                                          <td className="border border-line-slate-300 px-3 py-2 text-right font-black">{Number(r.amount).toLocaleString()}</td>
                                      </tr>
                                  ))}
                              </tbody>
                          </table>

                          <div className="grid md:grid-cols-2 gap-8 mb-16 text-ink-slate-800">
                              <div className="border border-line-slate-300 p-4 rounded-xl bg-surface-slate-50">
                                  <h3 className="font-black border-b border-line-slate-300 pb-2 mb-3 uppercase text-xs print:text-[10px] tracking-widest text-ink-slate-500">System Calculated (Expected)</h3>
                                  <div className="space-y-1 text-sm">
                                      <div className="flex justify-between"><span>Cash in Hand:</span><span className="font-bold">{sysTotals.cash.toLocaleString()}</span></div>
                                      <div className="flex justify-between"><span>DBBL:</span><span className="font-bold">{sysTotals.dbbl.toLocaleString()}</span></div>
                                      <div className="flex justify-between"><span>Islami Bank:</span><span className="font-bold">{sysTotals.islami.toLocaleString()}</span></div>
                                      <div className="flex justify-between"><span>BRAC Bank:</span><span className="font-bold">{sysTotals.brac.toLocaleString()}</span></div>
                                      <div className="flex justify-between"><span>Sonali Bank:</span><span className="font-bold">{sysTotals.sonali.toLocaleString()}</span></div>
                                      <div className="flex justify-between"><span>Nagad/Bkash:</span><span className="font-bold">{sysTotals.nagad.toLocaleString()}</span></div>
                                  </div>
                              </div>

                              <div className="border-2 border-slate-800 p-4 rounded-xl bg-surface-white shadow-sm relative">
                                  <h3 className="font-black border-b border-line-slate-300 pb-2 mb-3 uppercase text-xs print:text-[10px] tracking-widest text-ink-slate-500">Handed Over / Transferred</h3>
                                  <div className="space-y-1 text-sm">
                                      <div className="flex justify-between"><span>Cash in Hand:</span><span className="font-bold text-ink-teal-700">{Number(settlementData.cash_amount).toLocaleString()}</span></div>
                                      <div className="flex justify-between"><span>DBBL:</span><span className="font-bold text-ink-teal-700">{Number(settlementData.dbbl_amount).toLocaleString()}</span></div>
                                      <div className="flex justify-between"><span>Islami Bank:</span><span className="font-bold text-ink-teal-700">{Number(settlementData.islami_amount).toLocaleString()}</span></div>
                                      <div className="flex justify-between"><span>BRAC Bank:</span><span className="font-bold text-ink-teal-700">{Number(settlementData.brac_amount).toLocaleString()}</span></div>
                                      <div className="flex justify-between"><span>Sonali Bank:</span><span className="font-bold text-ink-teal-700">{Number(settlementData.sonali_amount).toLocaleString()}</span></div>
                                      <div className="flex justify-between"><span>Nagad/Bkash:</span><span className="font-bold text-ink-teal-700">{Number(settlementData.nagad_amount).toLocaleString()}</span></div>
                                  </div>
                                  <div className="mt-3 text-xs print:text-[10px] font-bold text-ink-slate-500 border-t border-line-slate-200 pt-2">Note: {settlementData.note || "N/A"}</div>
                              </div>
                          </div>

                          <div className="flex justify-between items-end pt-10">
                              <div className="text-center w-48 relative">
                                  {sigBase64.manager && (
                                      <img src={sigBase64.manager} alt="Manager Sign" className="absolute bottom-10 left-1/2 transform -translate-x-1/2 h-16 object-contain" />
                                  )}
                                  <div className="border-t-2 border-slate-800 pt-2 font-black text-xs uppercase text-ink-slate-800">Prepared By</div>
                                  <div className="text-xs print:text-[10px] font-bold text-ink-slate-500 mt-1 uppercase">{settlementData.manager_name}</div>
                              </div>

                              <div className="text-center w-48 relative">
                                  {settlementData.status === 'Approved' ? (
                                      <>
                                          {sigBase64.seal && (
                                              <img src={sigBase64.seal} alt="Office Seal" className="absolute bottom-8 -left-10 h-24 object-contain opacity-40 z-0" />
                                          )}
                                          {sigBase64.admin && (
                                              <img src={sigBase64.admin} alt="Admin Sign" className="absolute bottom-10 left-1/2 transform -translate-x-1/2 h-16 object-contain z-10" />
                                          )}
                                          <div className="border-t-2 border-slate-800 pt-2 font-black text-xs uppercase text-ink-slate-800 relative z-20">Verified By</div>
                                          <div className="text-xs print:text-[10px] font-bold text-ink-slate-500 mt-1 uppercase">{settlementData.verified_by}</div>
                                      </>
                                  ) : (
                                      <>
                                          <div className="h-16"></div>
                                          <div className="border-t-2 border-line-slate-300 pt-2 font-black text-xs uppercase text-ink-slate-600">Verified By</div>
                                          <div className="text-xs print:text-[10px] font-bold text-ink-slate-600 mt-1 uppercase">(Pending Verification)</div>
                                      </>
                                  )}
                              </div>
                          </div>
                      </div>
                  </div>
              </div>
          )}
        </div>
      )}
    </div>
  );
}
