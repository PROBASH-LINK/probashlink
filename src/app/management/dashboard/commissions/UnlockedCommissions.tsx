"use client";
import {commissionRow,commissionPassport} from './types';
import {derivePassportBalance} from '@/lib/finance/passport-balance';
import { useCommissionPayout } from '@/components/finance-center/useCommissionPayout';


import { escapeHtml } from "@/lib/security/html";
import { useState, useLayoutEffect, useMemo, useCallback, useRef, useId } from "react";
import type {CompanyPreviewReader} from '@/lib/companies/preview-reader';
import { supabase } from "@/lib/supabase";
import {displayedCommissionAmount} from "@/lib/finance/commission-rate";
import {readAllFinanceRows} from "@/lib/finance/read-all-rows";
import {isFinanceCountry} from "@/lib/finance/country-scope";
import toast from "react-hot-toast";
import { Toaster } from "@/components/theme/ThemedToaster";
import Swal from "sweetalert2";
import {
  CheckSquare, Square, Send, Loader2, User, Search,
  RefreshCw, CheckCircle2, Check
} from "lucide-react";

import {useQuery} from '@tanstack/react-query';
import type {CommissionUser,CommissionRow,CommissionPassport,EligibleCommission} from './types';
interface UnlockedCommissionsProps {
  mode: "UNLOCKED" | "PAID_PP";
  selectedCountry: string;
  currentUser: CommissionUser;
  workspace?:CompanyPreviewReader;
  onRefreshParent: () => void;
}

export default function UnlockedCommissions({
  mode,
  selectedCountry,
  currentUser,
  onRefreshParent,
  workspace,
}: UnlockedCommissionsProps) {
  const countryAllowsNewPayout = Boolean(workspace) || isFinanceCountry(selectedCountry);
  const [loading, setLoading] = useState(true);
  const [passportsWithComms, setPassportsWithComms] = useState<EligibleCommission[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]); // commission IDs or passport IDs
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedStaffFilter, setSelectedStaffFilter] = useState("ALL");
  const [conditionFilter, setConditionFilter] = useState("ALL");
  const [loadError, setLoadError] = useState('');
  const [loadedScope, setLoadedScope] = useState<{key:string;workspace?:CompanyPreviewReader}|null>(null);
  const loadVersion = useRef(0);
  const mounted = useRef(false);
  const scopeKey = JSON.stringify([selectedCountry, mode, currentUser?.id, currentUser?.username, currentUser?.role]);
  const scopeRef = useRef({key:scopeKey,workspace});
  useLayoutEffect(()=>{scopeRef.current={key:scopeKey,workspace};},[scopeKey,workspace]);
  const isCurrentScope = useCallback(() => mounted.current && scopeRef.current.key === scopeKey && scopeRef.current.workspace === workspace, [scopeKey,workspace]);
  const scopeReady = !loading && !loadError && loadedScope?.key === scopeKey && loadedScope.workspace === workspace;


  // 🔄 ডাটা ফেচিং লজিক
  const fetchData = useCallback(async () => {
    if (!isCurrentScope()) return;
    const version = ++loadVersion.current;
    setLoading(true);
    setLoadError('');
    setLoadedScope(null);
    setPassportsWithComms([]);
    setSelectedIds([]);
    try {
      // ১. passport_list থেকে প্রয়োজনীয় সব পাসপোর্ট আনা
      let ppList:CommissionPassport[],commList:CommissionRow[];
      if(workspace){const [passportRows,commissionRows]=await Promise.all([workspace.load('passport_list'),workspace.load('staff_commissions')]);ppList=passportRows.map(commissionPassport).filter(row=>row.country===selectedCountry);commList=commissionRows.map(commissionRow);}
      else{
      ppList = await readAllFinanceRows<CommissionPassport>((from,to) => supabase
        .from("passport_list")
        .select(`
          id, name, passport_no, staff, category, amount, paid, due,
          status, is_pp_received, is_delivered, iqama_no, country, date
        `, {count:'exact'})
        .eq("country", selectedCountry)
        .order("id", { ascending: true }).range(from,to));

      // ২. staff_commissions টেবিল থেকে সব কমিশন ডাটা আনা
      commList = await readAllFinanceRows<CommissionRow>((from,to) => supabase
        .from("staff_commissions")
        .select("id, passport_id, staff_name, amount, status, is_paid_to_staff, created_at, passport_list!inner(country)", {count:'exact'})
        .eq("passport_list.country", selectedCountry)
        .order("id", { ascending: true }).range(from,to).overrideTypes<CommissionRow[],{merge:false}>());
      }
      const passportIds = new Set(ppList.map(p => String(p.id)));
      const commMap = new Map<string,CommissionRow>();
      (commList || []).forEach((c) => {
        // Only commissions belonging to this country's passports affect this view.
        if (!passportIds.has(String(c.passport_id))) return;
        const passportId = String(c.passport_id);
        if (commMap.has(passportId)) throw Error("Duplicate commission records require review");
        commMap.set(passportId, c);
      });

      // ৩. ৩টি শর্ত অনুযায়ী ফিল্টারিং
      const qualified = (ppList || []).filter((p) => {
        const paidAmount = derivePassportBalance(p).paid;

        const isOver200k = paidAmount !== null && paidAmount >= 200000;
        const isDeliveryReady = p.is_pp_received === true && p.status !== "Delivered";
        const hasIqama = p.iqama_no && p.iqama_no.trim() !== "" && p.iqama_no !== "null";
        const isIqamaPending = (p.is_delivered === true || p.status === "Delivered") && !hasIqama;

        return isOver200k || isDeliveryReady || isIqamaPending;
      });

      // ৪. এনরিচ করা ডাটা (কমিশন ও কোয়ালিফিকেশন ট্যাগ সহ)
      const enriched = qualified.map((p) => {
        const comm = commMap.get(String(p.id));
        const paidAmount = derivePassportBalance(p).paid;

        const isOver200k = paidAmount !== null && paidAmount >= 200000;
        const isDeliveryReady = p.is_pp_received === true && p.status !== "Delivered";
        const hasIqama = p.iqama_no && p.iqama_no.trim() !== "" && p.iqama_no !== "null";
        const isIqamaPending = (p.is_delivered === true || p.status === "Delivered") && !hasIqama;

        // Saved commissions remain authoritative; only missing rows use the rate rule.
        const company = workspace ? workspace.company ?? 'company-preview' : 'alislah';
        const commissionAmount = displayedCommissionAmount(comm, p.amount, company);
        const isPaid = comm?.is_paid_to_staff === true;

        return {
          ...p,
          staff: comm?.staff_name ?? p.staff,
          commId: comm?.id || null,
          commissionAmount,
          isPaid,
          isOver200k,
          isDeliveryReady,
          isIqamaPending,
          paidAmount,
        };
      });

      if (!isCurrentScope() || version !== loadVersion.current) return;
      setLoadedScope({key:scopeKey,workspace});
      setPassportsWithComms(enriched.sort((a,b) => Number(b.id) - Number(a.id)));
      setSelectedIds([]);
    } catch {
      if (!isCurrentScope() || version !== loadVersion.current) return;
      setLoadedScope({key:scopeKey,workspace});
      setPassportsWithComms([]);
      setSelectedIds([]);
      setLoadError("এই দেশের সম্পূর্ণ কমিশনের তথ্য যাচাই করা যায়নি। আবার লোড করুন।");
    } finally {
      if (isCurrentScope() && version === loadVersion.current) setLoading(false);
    }
  }, [selectedCountry,workspace,scopeKey,isCurrentScope]);

  const [filterScope,setFilterScope]=useState({key:scopeKey,workspace});
  if(filterScope.key!==scopeKey||filterScope.workspace!==workspace){setFilterScope({key:scopeKey,workspace});setSearchTerm('');setSelectedStaffFilter('ALL');setConditionFilter('ALL');}
  useLayoutEffect(()=>{mounted.current=true;return()=>{mounted.current=false;loadVersion.current+=1;};},[]);
  const [readSource,setReadSource]=useState({workspace,revision:0});
  if(readSource.workspace!==workspace)setReadSource({workspace,revision:readSource.revision+1});
  const queryInstance=useId();
  useQuery({queryKey:['eligible-commissions',queryInstance,scopeKey,readSource.revision],queryFn:async()=>{await fetchData();return true;},retry:false,refetchOnWindowFocus:false});

  // ফিল্টার করা ডাটা (UNLOCKED বনাম PAID_PP)
  const displayedItems = useMemo(() => {
    return passportsWithComms.filter((item) => {
      // মোড ফিল্টার
      if (mode === "UNLOCKED" && item.isPaid) return false;
      if (mode === "PAID_PP" && !item.isPaid) return false;

      // স্টাফ ফিল্টার
      if (selectedStaffFilter !== "ALL" && item.staff !== selectedStaffFilter) return false;

      // শর্ত ফিল্টার
      if (conditionFilter === "OVER_200K" && !item.isOver200k) return false;
      if (conditionFilter === "DELIVERY_READY" && !item.isDeliveryReady) return false;
      if (conditionFilter === "IQAMA_PENDING" && !item.isIqamaPending) return false;

      // সার্চ ফিল্টার
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        const pp = (item.passport_no || "").toLowerCase();
        const name = (item.name || "").toLowerCase();
        const staff = (item.staff || "").toLowerCase();
        return pp.includes(term) || name.includes(term) || staff.includes(term);
      }

      return true;
    });
  }, [passportsWithComms, mode, selectedStaffFilter, conditionFilter, searchTerm]);

  // ইউনিক স্টাফদের লিস্ট (ড্রপডাউনের জন্য)
  const staffOptions = useMemo(() => {
    const set = new Set<string>();
    passportsWithComms.forEach((p) => {
      if (p.staff) set.add(p.staff);
    });
    return Array.from(set).sort();
  }, [passportsWithComms]);

  // চেকবক্স সিলেকশন লজিক
  const toggleSelect = (passportId: number) => {
    if (!scopeReady || !isCurrentScope()) return;
    setSelectedIds((prev) =>
      prev.includes(passportId) ? prev.filter((id) => id !== passportId) : [...prev, passportId]
    );
  };

  const toggleSelectAll = () => {
    if (!scopeReady || !isCurrentScope()) return;
    if (selectedIds.length === displayedItems.length && displayedItems.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(displayedItems.map((item) => item.id));
    }
  };

  // নির্বাচিত মোট কমিশন টাকা
  const selectedTotalCommission = useMemo(() => {
    return displayedItems
      .filter((item) => selectedIds.includes(item.id))
      .reduce((sum, item) => sum + item.commissionAmount, 0);
  }, [displayedItems, selectedIds]);

  const payout = useCommissionPayout(String(currentUser?.id ?? currentUser?.username ?? 'unknown'), () => {
    if (!isCurrentScope()) return;
    setSelectedIds([]); void fetchData(); onRefreshParent();
  }, Boolean(workspace?.readOnly));
  const isPaying = payout.busy;
  const handlePayCommissions = async (requestedIds = selectedIds) => {
    if (workspace?.readOnly || !countryAllowsNewPayout || !scopeReady || !isCurrentScope() || payout.busy || payout.pending || mode !== "UNLOCKED" || currentUser?.role !== 'Admin') return;
    const items = displayedItems.filter(item => requestedIds.includes(item.id) && !item.isPaid);
    if (!items.length) { toast.error("অনুগ্রহ করে অন্তত একটি আনপেইড পাসপোর্ট সিলেক্ট করুন!"); return; }
    const confirmationVersion = loadVersion.current;
    const confirm = await Swal.fire({
      title: "কমিশন পরিশোধের রেকর্ড সংরক্ষণ করবেন?",
      html: `<div class="text-left text-sm"><p>পাসপোর্ট: <b>${escapeHtml(items.length)}</b></p><p>প্রাপক: ${escapeHtml([...new Set(items.map(x => x.staff))].join(', '))}</p><p>মোট: <b>${escapeHtml(items.reduce((sum,x)=>sum+x.commissionAmount,0).toLocaleString())} ৳</b></p><p>Paid status ও ledger একসঙ্গে সংরক্ষিত হবে। এটি bank transfer করে না।</p></div>`,
      icon: "question", showCancelButton: true, confirmButtonColor: "#059669",
      confirmButtonText: "সংরক্ষণ করুন ও notification দিন", cancelButtonText: "বাতিল",
    });
    if (!confirm.isConfirmed) return;
    if (!isCurrentScope() || confirmationVersion !== loadVersion.current) {
      toast.error('দেশ, স্টাফ বা তালিকা পরিবর্তিত হয়েছে। নতুন তথ্য যাচাই করে আবার নির্বাচন করুন।');
      return;
    }
    await payout.submit('unlocked', selectedCountry, items.map(item => ({
      passport_id:String(item.id), commission_id:item.commId == null ? null : String(item.commId),
      expected_amount:String(item.commissionAmount), expected_staff_name:String(item.staff || ''),
    })));
  };

  if (!scopeReady) return <div className="space-y-4">
    {payout.recovery}
    {loadError && loadedScope?.key === scopeKey && loadedScope.workspace === workspace
      ? <div role="alert" className="p-6"><p>{loadError}</p><button onClick={() => void fetchData()} className="mt-2 underline">আবার লোড করুন</button></div>
      : <div role="status" className="p-6">{selectedCountry}: কমিশনের তথ্য যাচাই হচ্ছে…</div>}
  </div>;

  return (
    <div className="space-y-5 animate-in fade-in duration-300">
      <Toaster position="top-center" />
      {payout.recovery}

      {/* 🧭 Header & Control Filters */}
      <div className="bg-surface-white p-4 sm:p-5 rounded-2xl border border-line-slate-200 shadow-xs flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4">
        <div>
          <p className="text-xs print:text-[10px] font-black uppercase tracking-widest text-ink-slate-600">
            {mode === "UNLOCKED" ? "Commission Eligibility Engine" : "Paid Passports Archive"}
          </p>
          <h2 className="text-lg sm:text-xl font-black text-ink-slate-800 flex items-center gap-2 mt-0.5">
            {mode === "UNLOCKED" ? (
              <>
                <span className="text-ink-orange-700">🔓</span> UNLOCKED Passports
              </>
            ) : (
              <>
                <span className="text-ink-emerald-700">✅</span> PAID PP Passports
              </>
            )}
            <span className={`text-xs px-2.5 py-0.5 rounded-full font-mono font-bold ${
              mode === "UNLOCKED" ? "bg-surface-orange-100 text-ink-orange-700" : "bg-surface-emerald-100 text-ink-emerald-800"
            }`}>
              {displayedItems.length}
            </span>
          </h2>
          <p className="mt-1 text-xs text-ink-slate-600">{selectedCountry}</p>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Staff Filter */}
          <div className="relative flex-1 sm:flex-none">
            <select
              value={selectedStaffFilter}
              onChange={(e) => setSelectedStaffFilter(e.target.value)}
              className="w-full sm:w-48 px-3.5 py-2.5 bg-surface-slate-50 border border-line-slate-200 rounded-xl text-xs font-black text-ink-slate-800 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="ALL">সকল স্টাফ ({staffOptions.length})</option>
              {staffOptions.map((s, i) => (
                <option key={i} value={s}>{s}</option>
              ))}
            </select>
          </div>

          {/* Condition Filter */}
          <div className="relative flex-1 sm:flex-none">
            <select
              value={conditionFilter}
              onChange={(e) => setConditionFilter(e.target.value)}
              className="w-full sm:w-48 px-3.5 py-2.5 bg-surface-slate-50 border border-line-slate-200 rounded-xl text-xs font-black text-ink-slate-800 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="ALL">সকল ক্যাটাগরি</option>
              <option value="OVER_200K">💰 পেমেন্ট &gt; ২ লাখ</option>
              <option value="DELIVERY_READY">📦 Delivery Ready</option>
              <option value="IQAMA_PENDING">📑 Iqama Pending</option>
            </select>
          </div>

          <button
            onClick={fetchData}
            className="p-2.5 bg-surface-slate-100 hover:bg-surface-slate-200 text-ink-slate-700 rounded-xl transition cursor-pointer"
            title="Refresh"
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {/* 🔍 Search Input */}
      <div className="bg-surface-white p-3.5 rounded-2xl border border-line-slate-200 shadow-xs flex items-center gap-2">
        <Search size={16} className="text-ink-slate-600 ml-2" />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="পাসপোর্ট নম্বর, ক্যান্ডিডেট নাম বা স্টাফের নাম দিয়ে সার্চ করুন..."
          className="w-full bg-transparent text-xs sm:text-sm font-bold outline-none text-ink-slate-800 placeholder:text-ink-slate-600"
        />
      </div>

      {/* 🚀 Sticky Bottom Payout Bar (Only in UNLOCKED mode when passports are selected) */}
      {mode === "UNLOCKED" && selectedIds.length > 0 && (
        <div className="sticky top-20 z-20 bg-slate-900 text-white p-4 rounded-2xl shadow-xl flex flex-col sm:flex-row justify-between items-center gap-3 border border-slate-800 animate-in slide-in-from-top-2">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-ink-emerald-400 flex items-center justify-center font-black">
              {selectedIds.length}
            </div>
            <div>
              <p className="text-xs font-bold text-slate-300">
                সিলেক্ট করা পাসপোর্ট: <span className="text-white font-black">{selectedIds.length} টি</span>
              </p>
              <p className="text-sm sm:text-base font-black text-ink-emerald-400">
                মোট প্রদেয় কমিশন: {selectedTotalCommission.toLocaleString()} ৳
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              onClick={() => setSelectedIds([])}
              className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold transition cursor-pointer"
            >
              বাতিল
            </button>

            <button
              onClick={() => void handlePayCommissions()}
              disabled={Boolean(workspace?.readOnly)||!countryAllowsNewPayout||isPaying||Boolean(payout.pending)}
              className="flex-1 sm:flex-none px-6 py-2.5 bg-action-emerald-600 hover:bg-action-emerald-500 text-white rounded-xl text-xs sm:text-sm font-black uppercase tracking-wider shadow-lg transition flex items-center justify-center gap-2 active:scale-95 cursor-pointer disabled:opacity-50"
            >
              {isPaying ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
              PAID করুন & WhatsApp পাঠান ({selectedTotalCommission.toLocaleString()} ৳)
            </button>
          </div>
        </div>
      )}

      {/* 📋 Data Table */}
      <div className="bg-surface-white rounded-2xl border border-line-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-2 text-ink-blue-700">
            <Loader2 className="animate-spin" size={32} />
            <span className="text-xs font-bold text-ink-slate-600 uppercase tracking-wider">ডাটা প্রসেস হচ্ছে...</span>
          </div>
        ) : displayedItems.length === 0 ? (
          <div className="py-20 text-center text-ink-slate-600 text-xs font-bold uppercase tracking-widest p-6">
            {mode === "UNLOCKED"
              ? "কোনো আনলকড পাসপোর্ট পাওয়া যায়নি।"
              : "এখনো কোনো পেইড পাসপোর্ট রেকর্ড নেই।"}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs whitespace-nowrap border-collapse">
              <thead className="bg-surface-slate-50 text-ink-slate-500 font-black text-xs print:text-[10px] uppercase tracking-wider border-b border-line-slate-200">
                <tr>
                  {mode === "UNLOCKED" && (
                    <th className="px-4 py-3.5 text-center w-12">
                      <button
                        onClick={toggleSelectAll}
                        className="p-1 rounded hover:bg-surface-slate-200 transition cursor-pointer"
                        title="Select All"
                      >
                        {selectedIds.length === displayedItems.length && displayedItems.length > 0 ? (
                          <CheckSquare size={16} className="text-ink-blue-700" />
                        ) : (
                          <Square size={16} className="text-ink-slate-600" />
                        )}
                      </button>
                    </th>
                  )}
                  <th className="px-4 py-3.5">ক্যান্ডিডেট নাম</th>
                  <th className="px-4 py-3.5">পাসপোর্ট নং</th>
                  <th className="px-4 py-3.5">স্টাফ নাম (Staff)</th>
                  <th className="px-4 py-3.5">ট্রেড / ভিসা</th>
                  <th className="px-4 py-3.5 text-center">যোগ্যতার কারণ (Reason)</th>
                  <th className="px-4 py-3.5 text-right">কমিশন টাকা</th>
                  <th className="px-4 py-3.5 text-center">অবস্থা (Action)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-slate-100 font-semibold">
                {displayedItems.map((item) => {
                  const isSelected = selectedIds.includes(item.id);

                  return (
                    <tr
                      key={item.id}
                      onClick={() => mode === "UNLOCKED" && toggleSelect(item.id)}
                      className={`transition-colors ${
                        mode === "UNLOCKED" ? "cursor-pointer" : ""
                      } ${
                        isSelected
                          ? "bg-surface-blue-50/70"
                          : item.isPaid
                          ? "bg-surface-emerald-50/25"
                          : "hover:bg-surface-slate-50/80"
                      }`}
                    >
                      {mode === "UNLOCKED" && (
                        <td className="px-4 py-3 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onClick={(e) => e.stopPropagation()}
                            onChange={() => toggleSelect(item.id)}
                            className="w-4 h-4 rounded text-ink-blue-600 focus:ring-blue-500 cursor-pointer"
                          />
                        </td>
                      )}

                      <td className="px-4 py-3">
                        <p className="font-black text-ink-slate-900 uppercase text-xs">{item.name}</p>
                        <span className="text-xs print:text-[10px] text-ink-slate-600">Total: {Number(item.amount || 0).toLocaleString()} ৳</span>
                      </td>

                      <td className="px-4 py-3 font-mono font-bold text-ink-blue-700">
                        🛂 {item.passport_no}
                      </td>

                      {/* 👤 স্টাফের নাম */}
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 text-ink-slate-800 font-bold bg-surface-slate-100 px-2.5 py-1 rounded-lg border border-line-slate-200">
                          <User size={12} className="text-ink-blue-700" />
                          {item.staff || "Unassigned"}
                        </span>
                      </td>

                      <td className="px-4 py-3">
                        <span className="bg-surface-slate-50 text-ink-slate-700 px-2 py-0.5 rounded text-xs print:text-[10px] uppercase font-bold border border-line-slate-100">
                          {item.category || "N/A"}
                        </span>
                      </td>

                      {/* 🏷️ ৩টি শর্তের কালারফুল ব্যাজ */}
                      <td className="px-4 py-3 text-center">
                        <div className="flex items-center justify-center gap-1.5 flex-wrap">
                          {item.isOver200k && (
                            <span className="bg-surface-emerald-100 text-ink-emerald-800 border border-line-emerald-300 text-xs print:text-[9px] font-black px-2 py-0.5 rounded-md">
                              💰 Paid {Number(item.paidAmount).toLocaleString()}৳ (&gt;2L)
                            </span>
                          )}
                          {item.isDeliveryReady && (
                            <span className="bg-surface-blue-100 text-ink-blue-800 border border-line-blue-300 text-xs print:text-[9px] font-black px-2 py-0.5 rounded-md">
                              📦 Delivery Ready
                            </span>
                          )}
                          {item.isIqamaPending && (
                            <span className="bg-surface-orange-100 text-ink-orange-800 border border-line-orange-300 text-xs print:text-[9px] font-black px-2 py-0.5 rounded-md">
                              📑 Iqama Pending
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3 text-right font-black text-sm text-ink-emerald-700 font-mono">
                        {Number(item.commissionAmount).toLocaleString()} ৳
                      </td>

                      <td className="px-4 py-3 text-center">
                        {mode === "UNLOCKED" ? (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedIds([item.id]);
                              void handlePayCommissions([item.id]);
                            }}
                            disabled={Boolean(workspace?.readOnly)||!countryAllowsNewPayout||isPaying||Boolean(payout.pending)||currentUser?.role !== 'Admin'}
                            className="px-3 py-1 bg-action-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-black transition active:scale-95 shadow-xs cursor-pointer inline-flex items-center gap-1"
                          >
                            <Check size={13} /> PAID করুন
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs print:text-[10px] font-black text-ink-emerald-700 bg-surface-emerald-100 px-2.5 py-1 rounded-full border border-line-emerald-300">
                            <CheckCircle2 size={12} /> PAID & ARCHIVED
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
