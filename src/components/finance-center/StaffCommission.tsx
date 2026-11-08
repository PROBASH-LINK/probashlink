"use client";
import { sendOfficialNotification } from '@/lib/operations/notification-client';

import { useState, useEffect, useRef } from "react";
import { useCountry } from "@/context/CountryContext";
import { isFinanceCountry } from "@/lib/finance/country-scope";
import { buildAdvanceSummary, resolveStaffIdentity, type StaffIdentity } from "@/lib/finance/staff-identity";
import { readAllFinanceRows } from "@/lib/finance/read-all-rows";
import type {CompanyPreviewReader} from '@/lib/companies/preview-reader';
import { supabase } from "@/lib/supabase";
import {
  User, DollarSign, TrendingUp, PlusCircle, X,
  Download, BellRing, Loader2, ArrowDownRight, ArrowUpRight
} from "lucide-react";
import { logActivity } from "@/lib/activityLogger";
import { toast } from "sonner";
import PPCommissions from "@/app/management/dashboard/commissions/PPCommissions";
import UnlockedCommissions from "@/app/management/dashboard/commissions/UnlockedCommissions";
import { toPng } from 'html-to-image';
import Swal from "sweetalert2";

export default function StaffCommissionPage({workspace}:{workspace?:CompanyPreviewReader}={}) {
  const [loadError,setLoadError]=useState('');
  const { selectedCountry } = useCountry();
  const countryAllowsEntries = Boolean(workspace) || isFinanceCountry(selectedCountry);

  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<any>(null);

  const [identityReview, setIdentityReview] = useState<ReturnType<typeof buildAdvanceSummary> | null>(null);
  const loadVersion = useRef(0);
  const [loadedScope, setLoadedScope] = useState<{workspace?:CompanyPreviewReader;country:string}|null>(null);
  const mounted = useRef(false);
  const workspaceRef = useRef(workspace);
  workspaceRef.current = workspace;
  const countryRef = useRef(selectedCountry);
  countryRef.current = selectedCountry;
  const isCurrentScope = () => mounted.current && workspaceRef.current === workspace && countryRef.current === selectedCountry;
  const saving = useRef(false);
  const [isSaving, setIsSaving] = useState(false);
  const [staffSummary, setStaffSummary] = useState<any[]>([]);

  const [viewMode, setViewMode] = useState<"ADMIN_VIEW" | "PP_COMMISSIONS" | "UNLOCKED" | "PAID_PP">("ADMIN_VIEW");
  const [selectedStaffForAdmin, setSelectedStaffForAdmin] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [trxType, setTrxType] = useState<"ADVANCE" | "COMMISSION" | "ADJUSTMENT">("ADVANCE");
  const [trxAmount, setTrxAmount] = useState("");
  const [trxNote, setTrxNote] = useState("");
  const [targetStaff, setTargetStaff] = useState("");

  const [isSendingWA, setIsSendingWA] = useState(false);

  useEffect(() => {
    mounted.current = true;
    setSelectedStaffForAdmin(null);
    setIsModalOpen(false);
    setTargetStaff("");
    setTrxAmount("");
    setTrxNote("");
    void fetchData();
    return () => { mounted.current = false; loadVersion.current += 1; };
  }, [workspace, selectedCountry]);

  const fetchData = async () => {
    if (!isCurrentScope()) return;
    const version = ++loadVersion.current;
    setLoading(true);
    setLoadError('');
    setLoadedScope(null);
    setStaffSummary([]);
    setIdentityReview(null);
    try {
      let identities: StaffIdentity[];
      let rows: any[];
      let actor: any;
      const company = workspace?.company ?? (workspace ? 'company-preview' : 'alislah');
      if (workspace) {
        const [staff, transactions] = await Promise.all([workspace.load('staff_list'), workspace.load('staff_transactions')]);
        identities = staff.map(s => ({id: String(s.id), name: String(s.name ?? ''), username: String(s.username ?? ''),
          aliases: [s.name, s.username].filter(v => typeof v === 'string' && v.trim()), writeAlias: null, company}));
        rows = transactions;
        actor = {name:'Miraj', username:'Miraj', role:'Admin'};
      } else {
        const {data, error} = await supabase.rpc('app_finance_staff_identities');
        if (error || data?.company !== 'alislah' || !Array.isArray(data.identities) ||
            !['Admin','HR','Staff'].includes(data.role) || typeof data.actorStaffId !== 'string') throw Error('STAFF_IDENTITY_UNAVAILABLE');
        identities = data.identities;
        const self = identities.find(s => s.id === data.actorStaffId);
        if (!self) throw Error('STAFF_IDENTITY_UNAVAILABLE');
        actor = {...self, role:data.role};
        rows = data.role === 'Admin' ? await readAllFinanceRows<any>((from,to) => supabase.from('staff_transactions')
          .select('id,staff_id,staff_name,type,amount,country', {count:'exact'})
          .eq('country', selectedCountry).order('id', {ascending:true}).range(from,to)) : [];
      }
      const result = buildAdvanceSummary(identities, rows, selectedCountry, company);
      if (!isCurrentScope() || version !== loadVersion.current) return;
      setLoadedScope({workspace,country:selectedCountry});
      setCurrentUser(actor);
      if (actor.role !== 'Admin') setViewMode('PP_COMMISSIONS');
      setStaffSummary(result.summaries);
      setIdentityReview(result);
    } catch {
      if (!isCurrentScope() || version !== loadVersion.current) return;
      setLoadedScope({workspace,country:selectedCountry});
      setStaffSummary([]);
      setIdentityReview(null);
      setLoadError('স্টাফের পরিচয় ও সম্পূর্ণ হিসাব যাচাই করা যায়নি। আবার লোড করুন।');
    } finally {
      if (isCurrentScope() && version === loadVersion.current) setLoading(false);
    }
  };

  const handleTransaction = async () => {
    if(workspace?.readOnly || !countryAllowsEntries || !isCurrentScope() || loadedScope?.country !== selectedCountry || loadedScope.workspace !== workspace || loading || loadError || saving.current || currentUser?.role !== 'Admin')return;
    if (!trxAmount || !targetStaff) return;

    const totalAmount = Math.round(parseFloat(trxAmount));
    if (isNaN(totalAmount) || totalAmount <= 0) {
        toast.error("Please enter a valid amount.");
        return;
    }

    const staffSummaryData = staffSummary.find(s => s.id === targetStaff);
    const identity = staffSummaryData?.writeAlias ? resolveStaffIdentity(staffSummary, {staff_name:staffSummaryData.writeAlias}) : null;
    if (!staffSummaryData || identity?.status !== 'resolved' || identity.staff.id !== targetStaff) {
        toast.error('স্টাফের পরিচয় নিশ্চিত নয়। আবার লোড করে স্টাফ নির্বাচন করুন।');
        return;
    }
    const advanceDue = staffSummaryData.advances;

    if (trxType === 'ADJUSTMENT' && totalAmount > advanceDue) {
        toast.error(`Adjustment failed! You cannot adjust more than the current Advance Due (${advanceDue.toLocaleString()} ৳).`);
        return;
    }

    saving.current = true;
    setIsSaving(true);
    try {
        let finalNote = trxNote;
        if (trxType === 'ADJUSTMENT') {
            finalNote = `Adjustment (Deducted from Advance): ${trxNote}`.trim();
        }

        const { error: trxError } = await supabase.from('staff_transactions').insert([{
            staff_id: targetStaff,
            staff_name: staffSummaryData.writeAlias,
            type: trxType,
            amount: totalAmount,
            note: finalNote,
            country: selectedCountry
        }]);

        if (trxError) throw new Error("Transaction DB Error: " + trxError.message);

        await logActivity('FINANCE', trxType, `Processed ${trxType} of ${totalAmount}৳ for ${staffSummaryData.name} (staff ID: ${targetStaff})`);

        if (!isCurrentScope()) {
          toast.success(`${selectedCountry}: Transaction Completed Successfully!`);
          return;
        }
        setIsModalOpen(false);
        setTrxAmount("");
        setTrxNote("");
        void fetchData();
        toast.success("Transaction Completed Successfully!");
    } catch (error: any) {
        toast.error(error.message || "Failed to process transaction");
    } finally {
        saving.current = false;
        setIsSaving(false);
    }
  };

  const downloadReportPNG = async () => {
    if (!isCurrentScope() || loading || loadError || loadedScope?.country !== selectedCountry || loadedScope.workspace !== workspace) return;
    const exportVersion = loadVersion.current;
    const element = document.getElementById('advance-report-png');
    if (!element) return;
    try {
        toast.loading("Generating PNG Image...");
        const dataUrl = await toPng(element, { quality: 1, pixelRatio: 2, backgroundColor: "#ffffff" });
        if (!isCurrentScope() || exportVersion !== loadVersion.current) {
            toast.dismiss();
            toast.error('দেশ বা হিসাব পরিবর্তিত হয়েছে। নতুন রিপোর্ট লোড হলে আবার ডাউনলোড করুন।');
            return;
        }
        const link = document.createElement('a');
        link.download = `Advance_Report_${selectedCountry.replace(/[^a-zA-Z0-9]+/g,'_')}_${new Date().toISOString().split('T')[0]}.png`;
        link.href = dataUrl;
        link.click();
        toast.dismiss();
        toast.success("Image Downloaded Successfully!");
    } catch (error) {
        toast.dismiss();
        toast.error("Failed to generate PNG");
    }
  };

  const handleSendDueReminders = async () => {
    if(workspace?.readOnly || !countryAllowsEntries || !isCurrentScope() || loadedScope?.country !== selectedCountry || loadedScope.workspace !== workspace || loading || loadError || isSendingWA || currentUser?.role !== 'Admin')return;
      const confirmationVersion = loadVersion.current;
      const staffsWithDue = staffSummary.filter(s => s.advances > 0);
      if (staffsWithDue.length === 0) {
          toast.error("No staff has any Advance Due to send reminder.");
          return;
      }

      const confirm = await Swal.fire({
          title: "Send Due Reminders?",
          text: `${selectedCountry}: Are you sure you want to send WhatsApp reminders to ${staffsWithDue.length} staff members?`,
          icon: "warning",
          showCancelButton: true,
          confirmButtonColor: "#f97316",
          cancelButtonColor: "#6b7280",
          confirmButtonText: "Yes, Send Alert!"
      });

      if (!confirm.isConfirmed) return;
      if (!isCurrentScope() || confirmationVersion !== loadVersion.current) {
          toast.error('তালিকা পরিবর্তিত হয়েছে। নতুন হিসাব যাচাই করে আবার চেষ্টা করুন।');
          return;
      }

      setIsSendingWA(true);
      toast.loading("Sending Reminders to staff...", { id: "wa-reminders" });

      try {
          const ids = staffsWithDue.map(s => s.id);
          const { data: staffPhones, error } = await supabase.from('staff_list').select('id, name, phone').in('id', ids);
          if (error) throw error;

          let sentCount = 0;
          if (staffPhones && staffPhones.length > 0) {
              for (const staff of staffsWithDue) {
                  if (!isCurrentScope() || confirmationVersion !== loadVersion.current) {
                      throw Error('STAFF_SCOPE_CHANGED');
                  }
                  const dbStaff = staffPhones.find(s => String(s.id) === staff.id);
                  if (dbStaff && dbStaff.phone) {
                      let cleanPhone = dbStaff.phone.replace(/\D/g, '');
                      if (cleanPhone.length === 11 && cleanPhone.startsWith('01')) cleanPhone = '88' + cleanPhone;

                      const messageBody = `🔔 *অ্যাডভান্স ডিউ রিমাইন্ডার*\n\nপ্রিয় *${staff.name}*,\nঅফিসে আপনার বর্তমান অ্যাডভান্স ডিউ রয়েছে: *${staff.advances.toLocaleString()} ৳*\n\n🙏 দয়া করে দ্রুত আপনার বকেয়া অ্যাডভান্স সমন্বয় করার ব্যবস্থা গ্রহণ করুন।\n\n🤝 ধন্যবাদ,\n🏢 AL ISLAH INT. (RL-1628)`;

                      const params = new URLSearchParams();
                      void 0 /* Provider credentials belong only in server configuration. */;
                      params.append('to', "+" + cleanPhone);
                      params.append('body', messageBody);

                      await sendOfficialNotification(params, 'workflow');
                      sentCount++;
                  }
              }
          }
          toast.success(`সফলভাবে ${sentCount} জনের reminder queue-তে যোগ হয়েছে।`, { id: "wa-reminders" });
      } catch (error) {
          toast.error("Failed to send WhatsApp Reminders!", { id: "wa-reminders" });
      } finally {
          setIsSendingWA(false);
      }
  };

  const totalAdminAdvance = identityReview?.coveredTotals.totalAdvance ?? 0;
  const totalAdminAdjusted = identityReview?.coveredTotals.totalAdjusted ?? 0;
  const totalAdminDue = identityReview?.coveredTotals.advances ?? 0;

  if(loading || !loadedScope || loadedScope.workspace !== workspace || loadedScope.country !== selectedCountry)return <div role="status" className="p-6">স্টাফের পরিচয় ও হিসাব যাচাই হচ্ছে…</div>;
  if(loadError)return <div role="alert"><p>{loadError}</p><button onClick={()=>void fetchData()}>Retry</button></div>;
  return (
    <div className="w-full min-h-screen bg-surface-gray-50 pb-20 font-sans">

      {/* Hidden Print Area */}
      <div className="absolute top-[-10000px] left-[-10000px]">
          <div id="advance-report-png" className="theme-paper bg-surface-white p-8 w-[800px] flex flex-col gap-4 font-sans border shadow-sm">
              <div className="text-center border-b border-line-gray-200 pb-4">
                  <h2 className="text-2xl font-black text-ink-gray-800 uppercase tracking-widest">Advance Due Report</h2>
                  <p className="text-sm font-bold">{workspace?.company ?? 'AL ISLAH INT'} · {selectedCountry}</p>
                  <p className="text-xs text-ink-gray-600 mt-1">Generated Date: {new Date().toLocaleDateString('en-GB')}</p>
                  {identityReview?.hasReview && <p className="text-xs text-ink-red-700">পরিচয় যাচাই বাকি {identityReview.unresolvedRows.length}টি লেনদেন এই স্টাফভিত্তিক রিপোর্টে অন্তর্ভুক্ত নয়। আলাদা অগ্রিম পার্থক্য: {identityReview.reviewTotals.advances.toLocaleString()} ৳</p>}
              </div>
              <table className="w-full text-left border-collapse border border-line-gray-200 mt-2">
                  <thead>
                      <tr className="bg-surface-gray-100 text-ink-gray-600 text-xs print:text-[11px] uppercase tracking-widest">
                          <th className="p-3 border border-line-gray-200 font-black">Staff Name</th>
                          <th className="p-3 border border-line-gray-200 font-black text-right w-[150px]">Advance Due</th>
                          <th className="p-3 border border-line-gray-200 font-black w-[350px]">📝 বিস্তারিত (Details)</th>
                      </tr>
                  </thead>
                  <tbody className="text-sm">
                      {staffSummary.filter(s => s.advances > 0).map((s, i) => (
                          <tr key={i} className="text-ink-gray-800">
                              <td className="p-3 border border-line-gray-200 font-bold uppercase">{s.name}</td>
                              <td className="p-3 border border-line-gray-200 text-right font-black text-ink-red-700">{s.advances.toLocaleString()} ৳</td>
                              <td className="p-3 border border-line-gray-200 text-xs print:text-[11px] text-ink-gray-600 leading-snug whitespace-normal break-words">Due Pending</td>
                          </tr>
                      ))}
                  </tbody>
              </table>
          </div>
      </div>

      {/* Header & Tabs */}
      <div className="bg-surface-white shadow-sm border-b sticky top-0 z-30 px-4 py-4 md:px-6 md:py-4">
        <div className="max-w-[1400px] mx-auto flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <p className="text-ink-purple-700 text-xs print:text-[10px] uppercase font-black tracking-widest leading-none mb-1 flex items-center gap-1">
                <TrendingUp size={12}/> Finance & Commissions
            </p>
            <h2 className="text-2xl font-black text-ink-black tracking-tight">Staff Commissions</h2>
            <p className="text-sm text-ink-gray-600 mt-1">{selectedCountry}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
              {currentUser?.role === 'Admin' ? (
                <div className="flex bg-surface-gray-100 p-1 rounded-xl w-full md:w-auto overflow-x-auto scrollbar-hide">
                    <button
                      onClick={() => { setViewMode("ADMIN_VIEW"); setSelectedStaffForAdmin(null); }}
                      className={`flex-1 md:flex-none px-3.5 py-2 text-xs font-black rounded-lg transition cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                        viewMode === 'ADMIN_VIEW'
                          ? 'bg-action-blue-600 text-white shadow-sm'
                          : 'text-ink-blue-700 hover:bg-surface-blue-50'
                      }`}
                    >
                      📊 Admin Overview
                    </button>

                    <button
                      onClick={() => { setViewMode("PP_COMMISSIONS"); setSelectedStaffForAdmin(null); }}
                      className={`flex-1 md:flex-none px-3.5 py-2 text-xs font-black rounded-lg transition cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                        viewMode === 'PP_COMMISSIONS'
                          ? 'bg-action-purple-600 text-white shadow-sm'
                          : 'text-ink-purple-700 hover:bg-surface-purple-50'
                      }`}
                    >
                      💼 PP Commissions
                    </button>

                    <button
                      onClick={() => setViewMode("UNLOCKED")}
                      className={`flex-1 md:flex-none px-3.5 py-2 text-xs font-black rounded-lg transition cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                        viewMode === 'UNLOCKED'
                          ? 'bg-action-orange-500 text-white shadow-sm'
                          : 'text-ink-orange-600 hover:bg-surface-orange-50'
                      }`}
                    >
                      🔓 UNLOCKED
                    </button>

                    <button
                      onClick={() => setViewMode("PAID_PP")}
                      className={`flex-1 md:flex-none px-3.5 py-2 text-xs font-black rounded-lg transition cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                        viewMode === 'PAID_PP'
                          ? 'bg-action-emerald-600 text-white shadow-sm'
                          : 'text-ink-emerald-700 hover:bg-surface-emerald-50'
                      }`}
                    >
                      ✅ PAID PP
                    </button>
                </div>
              ) : (
                <div className="bg-surface-blue-50 px-3.5 py-2 rounded-xl border border-line-blue-100 flex items-center gap-2">
                    <User size={14} className="text-ink-blue-700"/>
                    <span className="text-xs font-bold text-ink-blue-700">Account: {currentUser?.name}</span>
                </div>
              )}
          </div>
        </div>
      </div>

      <div className="max-w-[1400px] mx-auto w-full px-4 mt-6">
        {!countryAllowsEntries && <p role="status" className="mb-4 rounded-xl border border-line-amber-200 bg-surface-amber-50 p-4 text-sm text-ink-amber-800">এই দেশে নতুন আর্থিক এন্ট্রি চালু নেই; রিপোর্ট দেখা যাবে।</p>}
        {viewMode === 'ADMIN_VIEW' && (
            <div className="space-y-6">
                 {identityReview?.hasReview && (
                   <section role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
                     <p className="font-bold">পরিচয় যাচাই বাকি: {identityReview.unresolvedRows.length}টি লেনদেন</p>
                     <p className="text-sm">এই লেনদেনগুলো কোনো স্টাফের হিসাবে যোগ করা হয়নি। নিচের মোট শুধু নিশ্চিত পরিচয়ের হিসাব।</p>
                     <p className="text-sm">পর্যালোচনার অগ্রিম: {identityReview.reviewTotals.totalAdvance.toLocaleString()} ৳ · সমন্বয়: {identityReview.reviewTotals.totalAdjusted.toLocaleString()} ৳ · পার্থক্য: {identityReview.reviewTotals.advances.toLocaleString()} ৳</p>
                     <details className="mt-2"><summary className="cursor-pointer">যাচাই বাকি লেনদেন দেখুন</summary>
                       <ul className="mt-2 space-y-1 text-sm">{identityReview.unresolvedRows.map(({row,reason}) => (
                         <li key={String(row.id)}>#{String(row.id)} · {String(row.staff_name || 'নাম নেই')} · {String(row.type)} · {Number(row.amount).toLocaleString()} ৳ — {reason === 'ambiguous_alias' ? 'একাধিক পরিচয়ের সঙ্গে মেলে' : 'পরিচয় নিশ্চিত নয়'}</li>
                       ))}</ul>
                     </details>
                   </section>
                 )}
                 <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div className="bg-surface-white p-4 rounded-2xl border border-line-blue-100 shadow-xs flex items-center justify-between">
                      <div>
                        <p className="text-xs print:text-[10px] font-black uppercase tracking-wider text-ink-slate-600">Total Advance Taken</p>
                        <h4 className="text-xl sm:text-2xl font-black text-ink-blue-700 mt-0.5 tracking-tight">
                          {totalAdminAdvance.toLocaleString()} <span className="text-xs font-bold text-ink-blue-700">৳</span>
                        </h4>
                      </div>
                      <div className="w-10 h-10 rounded-xl bg-surface-blue-50 text-ink-blue-700 flex items-center justify-center font-bold">
                        <ArrowDownRight size={20} />
                      </div>
                    </div>

                    <div className="bg-surface-white p-4 rounded-2xl border border-line-emerald-100 shadow-xs flex items-center justify-between">
                      <div>
                        <p className="text-xs print:text-[10px] font-black uppercase tracking-wider text-ink-slate-600">Total Adjusted</p>
                        <h4 className="text-xl sm:text-2xl font-black text-ink-emerald-700 mt-0.5 tracking-tight">
                          {totalAdminAdjusted.toLocaleString()} <span className="text-xs font-bold text-ink-emerald-700">৳</span>
                        </h4>
                      </div>
                      <div className="w-10 h-10 rounded-xl bg-surface-emerald-50 text-ink-emerald-700 flex items-center justify-center font-bold">
                        <ArrowUpRight size={20} />
                      </div>
                    </div>

                    <div className="bg-surface-rose-50/40 p-4 rounded-2xl border border-line-rose-200 shadow-xs flex items-center justify-between">
                      <div>
                        <p className="text-xs print:text-[10px] font-black uppercase tracking-wider text-ink-rose-500">Advance Due</p>
                        <h4 className="text-xl sm:text-2xl font-black text-ink-rose-600 mt-0.5 tracking-tight">
                          {totalAdminDue.toLocaleString()} <span className="text-xs font-bold text-ink-rose-400">৳</span>
                        </h4>
                      </div>
                      <div className="w-10 h-10 rounded-xl bg-surface-rose-100 text-ink-rose-600 flex items-center justify-center font-bold">
                        <DollarSign size={20} />
                      </div>
                    </div>
                 </div>

                 <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 pt-2">
                    <h2 className="text-sm font-black uppercase tracking-wider text-ink-gray-700">Staff Advance Balances</h2>
                    <div className="flex flex-col sm:flex-row w-full md:w-auto gap-2">
                        <button onClick={handleSendDueReminders} disabled={Boolean(workspace?.readOnly)||!countryAllowsEntries||isSendingWA} className="w-full sm:w-auto bg-action-orange-500 text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-sm flex justify-center items-center gap-1.5 hover:bg-action-orange-600 disabled:opacity-50 transition active:scale-95 cursor-pointer">
                            {isSendingWA ? <Loader2 size={14} className="animate-spin"/> : <BellRing size={14}/>} WA Reminder
                        </button>
                        <button onClick={downloadReportPNG} className="w-full sm:w-auto bg-slate-800 text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-sm flex justify-center items-center gap-1.5 hover:bg-slate-900 transition active:scale-95 cursor-pointer">
                            <Download size={14}/> Download PNG
                        </button>
                        <button disabled={workspace?.readOnly||!countryAllowsEntries} onClick={() => { setTargetStaff(""); setTrxType("ADVANCE"); setIsModalOpen(true); }} className="w-full sm:w-auto bg-action-blue-600 text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow-md flex justify-center items-center gap-1.5 hover:bg-blue-700 transition active:scale-95 cursor-pointer">
                            <PlusCircle size={14}/> Give Advance / Adjust
                        </button>
                    </div>
                 </div>

                 {/* Desktop Table */}
                 <div className="hidden md:block bg-surface-white rounded-2xl shadow-xs border border-line-gray-200 overflow-hidden">
                     <table className="w-full text-left whitespace-nowrap">
                         <thead className="bg-surface-gray-50 text-ink-gray-500 font-bold border-b text-xs print:text-[10px] uppercase tracking-wider">
                             <tr>
                                 <th className="px-6 py-3.5">Staff Name</th>
                                 <th className="px-6 py-3.5 text-center">Total Advance Taken</th>
                                 <th className="px-6 py-3.5 text-center">Total Adjusted</th>
                                 <th className="px-6 py-3.5 text-center">Advance Due</th>
                                 <th className="px-6 py-3.5 text-center">Action</th>
                             </tr>
                         </thead>
                         <tbody className="divide-y divide-line-gray-100 text-sm">
                             {staffSummary.map((staff, i) => (
                                 <tr
                                   key={staff.id}
                                   onClick={() => { setSelectedStaffForAdmin(staff.id); setViewMode("PP_COMMISSIONS"); }}
                                   className="hover:bg-surface-blue-50/40 transition cursor-pointer"
                                 >
                                     <td className="px-6 py-4 font-black text-ink-gray-800">{staff.name}</td>
                                     <td className="px-6 py-4 text-center">
                                         <span className="text-xs print:text-[11px] font-black text-ink-blue-700 bg-surface-blue-50 px-3 py-1 rounded-lg border border-line-blue-200">
                                             {staff.totalAdvance.toLocaleString()} ৳
                                         </span>
                                     </td>
                                     <td className="px-6 py-4 text-center">
                                         <span className="text-xs print:text-[11px] font-black text-ink-emerald-700 bg-surface-emerald-50 px-3 py-1 rounded-lg border border-line-emerald-200">
                                             {staff.totalAdjusted.toLocaleString()} ৳
                                         </span>
                                     </td>
                                     <td className="px-6 py-4 text-center font-black text-ink-red-700 text-base">
                                         {staff.advances.toLocaleString()} ৳
                                     </td>
                                     <td className="px-6 py-4 text-center">
                                         <button
                                           onClick={(e) => {
                                             e.stopPropagation();
                                             setSelectedStaffForAdmin(staff.id);
                                             setViewMode("PP_COMMISSIONS");
                                           }}
                                           className="px-3.5 py-1.5 rounded-lg text-xs font-black uppercase text-ink-blue-700 hover:text-ink-blue-800 bg-surface-blue-50 hover:bg-surface-blue-100 border border-line-blue-200 transition cursor-pointer"
                                         >
                                           View Passports →
                                         </button>
                                     </td>
                                 </tr>
                             ))}
                         </tbody>
                     </table>
                 </div>

                 {/* Mobile Cards */}
                 <div className="md:hidden grid grid-cols-1 gap-3">
                    {staffSummary.map((staff, i) => (
                        <div
                          key={staff.id}
                          className="bg-surface-white p-4 rounded-2xl shadow-xs border border-line-gray-200 active:scale-95 transition-transform cursor-pointer"
                          onClick={() => { setSelectedStaffForAdmin(staff.id); setViewMode("PP_COMMISSIONS"); }}
                        >
                            <div className="flex justify-between items-start mb-2">
                                <div>
                                    <h3 className="font-black text-base text-ink-gray-800 uppercase">{staff.name}</h3>
                                    <p className="text-xs print:text-[10px] text-ink-blue-700 font-bold mt-0.5">ক্লিক করে পাসপোর্ট দেখুন →</p>
                                </div>
                                <span className={`px-2.5 py-0.5 rounded text-xs print:text-[9px] uppercase tracking-wider font-black ${staff.advances > 0 ? 'bg-surface-red-50 text-ink-red-600 border border-line-red-200' : 'bg-surface-gray-100 text-ink-gray-500'}`}>
                                    {staff.advances > 0 ? 'Due' : 'Clear'}
                                </span>
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-xs mt-3 bg-surface-gray-50 p-2.5 rounded-xl border border-line-gray-100">
                                <div>
                                  <span className="text-xs print:text-[9px] text-ink-gray-600 block uppercase">Advance Taken</span>
                                  <strong className="text-ink-blue-700">{staff.totalAdvance.toLocaleString()} ৳</strong>
                                </div>
                                <div>
                                  <span className="text-xs print:text-[9px] text-ink-gray-600 block uppercase">Due Balance</span>
                                  <strong className="text-ink-red-700 text-sm">{staff.advances.toLocaleString()} ৳</strong>
                                </div>
                            </div>
                        </div>
                    ))}
                 </div>
            </div>
        )}

        {viewMode === 'PP_COMMISSIONS' && (
            <PPCommissions workspace={workspace}
                currentUser={currentUser}
                selectedStaffForAdmin={selectedStaffForAdmin}
                selectedCountry={selectedCountry}
                staffSummary={staffSummary}
                setViewMode={setViewMode as any}
                setSelectedStaffForAdmin={setSelectedStaffForAdmin}
                onRefreshParent={() => void fetchData()}
            />
        )}

        {viewMode === 'UNLOCKED' && (
            <UnlockedCommissions workspace={workspace}
                mode="UNLOCKED"
                selectedCountry={selectedCountry}
                currentUser={currentUser}
                onRefreshParent={() => void fetchData()}
            />
        )}

        {viewMode === 'PAID_PP' && (
            <UnlockedCommissions workspace={workspace}
                mode="PAID_PP"
                selectedCountry={selectedCountry}
                currentUser={currentUser}
                onRefreshParent={() => void fetchData()}
            />
        )}
      </div>

      {/* Transaction Modal */}
      {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs animate-in fade-in">
              <div className="bg-surface-white w-full max-w-lg rounded-3xl shadow-2xl p-6 animate-in zoom-in-95 max-h-[90vh] overflow-y-auto">
                  <div className="flex justify-between items-center mb-5 border-b border-line-gray-100 pb-3">
                      <h3 className="font-black text-lg text-ink-gray-800 uppercase tracking-tight">
                        New Transaction
                      </h3>
                      <button onClick={() => setIsModalOpen(false)} className="text-ink-gray-600 hover:text-ink-red-500 p-1.5 rounded-full cursor-pointer"><X size={18}/></button>
                  </div>

                  <div className="space-y-4">
                      <div>
                          <label className="text-xs print:text-[10px] font-black text-ink-gray-600 uppercase tracking-widest mb-1.5 block">Select Staff <span className="text-ink-red-700">*</span></label>
                          <select
                            value={targetStaff}
                            onChange={(e) => setTargetStaff(e.target.value)}
                            className="w-full border-2 border-line-gray-200 p-3 rounded-xl font-bold text-xs outline-none focus:border-blue-500 bg-surface-gray-50 cursor-pointer"
                          >
                              <option value="">Choose Staff...</option>
                              {staffSummary.map((s, i) => <option key={s.id} value={s.id} disabled={!s.writeAlias}>{s.name} (ID: {s.id}){!s.writeAlias ? ' — পরিচয় পর্যালোচনা প্রয়োজন' : ''}</option>)}
                          </select>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <button
                            onClick={() => { setTrxType("ADVANCE"); setTrxAmount(""); }}
                            className={`py-3 text-xs print:text-[10px] font-black rounded-xl border-2 transition uppercase tracking-widest cursor-pointer ${trxType==='ADVANCE'?'bg-action-red-600 text-white border-red-600 shadow-md':'bg-surface-white text-ink-gray-500 border-line-gray-200 hover:border-line-red-300'}`}>
                            ADVANCE (অ্যাডভান্স)
                        </button>
                        <button
                            onClick={() => { setTrxType("ADJUSTMENT"); setTrxAmount(""); }}
                            className={`py-3 text-xs print:text-[10px] font-black rounded-xl border-2 transition uppercase tracking-widest cursor-pointer ${trxType==='ADJUSTMENT'?'bg-action-blue-600 text-white border-blue-600 shadow-md':'bg-surface-white text-ink-gray-500 border-line-gray-200 hover:border-line-blue-300'}`}>
                            ADJUST (সমন্বয়)
                        </button>
                    </div>

                      <div>
                          <label className="text-xs print:text-[10px] font-black text-ink-gray-600 uppercase tracking-widest mb-1.5 block">Amount (টাকার পরিমাণ) <span className="text-ink-red-700">*</span></label>
                          <input
                            type="number"
                            value={trxAmount}
                            onChange={(e) => setTrxAmount(e.target.value)}
                            className="w-full border-2 border-line-gray-200 p-3 rounded-xl font-black text-lg outline-none focus:border-blue-500 bg-surface-gray-50 focus:bg-surface-white text-ink-gray-800"
                            placeholder="0 ৳"
                          />
                      </div>

                      <div>
                          <label className="text-xs print:text-[10px] font-black text-ink-gray-600 uppercase tracking-widest mb-1.5 block">Note / Reason (বিবরণ)</label>
                          <input
                            type="text"
                            value={trxNote}
                            onChange={(e) => setTrxNote(e.target.value)}
                            className="w-full border-2 border-line-gray-200 p-3 rounded-xl text-xs font-bold outline-none focus:border-blue-500 bg-surface-gray-50 focus:bg-surface-white text-ink-gray-800"
                            placeholder="বিস্তারিত লিখুন..."
                          />
                      </div>

                      <div className="pt-3 border-t border-line-gray-100">
                          <button disabled={isSaving} onClick={handleTransaction} className="w-full bg-slate-900 hover:bg-black text-white py-3.5 rounded-xl font-black uppercase tracking-widest text-xs shadow-md active:scale-95 transition cursor-pointer">
                            {isSaving ? "Saving…" : "Confirm Transaction"}
                          </button>
                      </div>
                  </div>
              </div>
          </div>
      )}
    </div>
  );
}
