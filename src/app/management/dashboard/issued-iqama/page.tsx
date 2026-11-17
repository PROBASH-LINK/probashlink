// ফাইল পাথ: src/app/management/dashboard/issued-iqama/page.tsx
"use client";

import {ksaLegacyGuidance} from '@/lib/alislah-ksa-work/legacy';
import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useCountry } from "@/context/CountryContext";
import { Toaster, toast } from "react-hot-toast";
import {
  Loader2, Building, Search, CheckCircle2, Clock,
  FileCheck, RefreshCw, ShieldCheck,
  AlertCircle, Lock, Check
} from "lucide-react";

type IssuedIqama = {id: number; name: string; passport_no: string; iqama_no: string; date: string; country: string; processing_office: string; staff: string; kafala_status: string; is_kafala_complete: boolean; office?: string; admin?: string};
export default function IssuedIqamaPage() {
  const { selectedCountry } = useCountry();
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  // Data States
  const [iqamaList, setIqamaList] = useState<IssuedIqama[]>([]);
  const [loadedCountry, setLoadedCountry] = useState<string | null>(null);

  // Filters
  const [searchTerm, setSearchTerm] = useState("");
  const [filterOffice, setFilterOffice] = useState("ALL");
  const [filterKafala, setFilterKafala] = useState("ALL");

  // অফিসের সঠিক নাম চেনার হেল্পার ফাংশন
  const getOfficeName = (item: IssuedIqama) => {
    const raw = (item.processing_office || item.office || item.admin || "").trim();
    if (!raw) return "AL ISLAH INT";
    if (raw.toUpperCase().includes("THAWABET") || raw.toUpperCase().includes("REZA")) {
      return "THAWABET";
    }
    if (raw.toUpperCase().includes("ISLAH")) {
      return "AL ISLAH INT";
    }
    return raw.toUpperCase();
  };

  // ডাটা ফেচিং
  const fetchIssuedIqama = useCallback(() => {
      let query = supabase
        .from("passport_list")
        .select("id, name, passport_no, iqama_no, date, country, processing_office, staff, kafala_status, is_kafala_complete")
        .not("iqama_no", "is", null)
        .neq("iqama_no", "")
        .order("id", { ascending: false })
        .limit(350);

      if (selectedCountry && selectedCountry !== "All") {
        query = query.eq("country", selectedCountry);
      }

      return Promise.resolve(query).then(({data, error}) => {

      if (error) {
        console.error("Supabase query error:", error);
        throw error;
      }

      setIqamaList(data || []);
    }).catch((err: unknown) => {
      console.error("Fetch Error:", err);
      toast.error(`ডাটা লোড ব্যর্থ: ${(err instanceof Error ? err.message : "কানেকশন এরর")}`);
    }).finally(() => {
      setLoading(false); setLoadedCountry(selectedCountry);
    });
  }, [selectedCountry]);

  useEffect(() => {
    fetchIssuedIqama();
  }, [fetchIssuedIqama]);

  // 🎯 ফিল্টারিং ও অটো-সর্টিং (কাফেলা সম্পন্নগুলো সবার নিচে চলে যাবে)
  const filteredList = (() => {
    let result = [...iqamaList];

    // ১. অফিস ফিল্টার
    if (filterOffice !== "ALL") {
      result = result.filter(item => getOfficeName(item) === filterOffice.toUpperCase());
    }

    // ২. কাফেলা ফিল্টার
    if (filterKafala === "COMPLETED") {
      result = result.filter(item => item.kafala_status === "COMPLETED" || item.is_kafala_complete === true);
    } else if (filterKafala === "PENDING") {
      result = result.filter(item => item.kafala_status !== "COMPLETED" && item.is_kafala_complete !== true);
    }

    // ৩. সার্চ ফিল্টার
    if (searchTerm.trim() !== "") {
      const term = searchTerm.toLowerCase().trim();
      result = result.filter(item =>
        (item.name && item.name.toLowerCase().includes(term)) ||
        (item.passport_no && String(item.passport_no).toLowerCase().includes(term)) ||
        (item.iqama_no && String(item.iqama_no).toLowerCase().includes(term)) ||
        (item.staff && String(item.staff).toLowerCase().includes(term))
      );
    }

    // 🚀 স্মার্ট সর্টিং: কাফেলা বাকি (Pending) থাকবে সবার উপরে, সম্পন্নগুলো যাবে একদম নিচে
    result.sort((a, b) => {
      const aDone = a.kafala_status === "COMPLETED" || a.is_kafala_complete === true;
      const bDone = b.kafala_status === "COMPLETED" || b.is_kafala_complete === true;

      if (aDone !== bDone) {
        return aDone ? 1 : -1; // ১ দিলে নিচে চলে যাবে, -১ দিলে উপরে থাকবে
      }
      return (b.id || 0) - (a.id || 0); // একই গ্রুপের মধ্যে নতুনগুলো আগে
    });

    return result;
  })();

  // 🔄 কাফেলা স্ট্যাটাস হ্যান্ডলার (লকিং প্রোটেকশন সহ)
  const handleToggleKafala = async (id: number, currentStatus: string | boolean) => {
    const isCompleted = currentStatus === "COMPLETED" || currentStatus === true;

    // যদি ইতিমধ্যে লক করা থাকে, তবে আনলক করার জন্য কনফার্মেশন চাইবে
    if (isCompleted) {
      const confirmUnlock = window.confirm("⚠️ এই কাফেলাটি ইতিমধ্যে সম্পন্ন ও লক করা আছে। আপনি কি পুনরায় আনলক/পেন্ডিং করতে চান?");
      if (!confirmUnlock) return;
    }

    setUpdatingId(id);
    const newStatus = isCompleted ? "PENDING" : "COMPLETED";

    try {
      const { error } = await supabase
        .from("passport_list")
        .update({
          kafala_status: newStatus,
          is_kafala_complete: !isCompleted,
          kafala_updated_at: new Date().toISOString()
        })
        .eq("id", id);

      if (error) throw error;

      // লোকাল স্টেট আপডেট
      setIqamaList(prev =>
        prev.map(item =>
          item.id === id
            ? { ...item, kafala_status: newStatus, is_kafala_complete: !isCompleted }
            : item
        )
      );

      if (newStatus === "COMPLETED") {
        toast.success("🔒 কাফেলা সম্পন্ন ও লক করা হয়েছে! (লিস্টের নিচে পাঠানো হলো)", { duration: 4000 });
      } else {
        toast.success("⏳ কাফেলা আনলক ও পেন্ডিং লিস্টে ফিরিয়ে আনা হয়েছে!");
      }
    } catch (err) {
      console.error(err);
      toast.error(ksaLegacyGuidance(err instanceof Error ? err.message : '') || "কাফেলা স্ট্যাটাস পরিবর্তন ব্যর্থ হয়েছে!");
    } finally {
      setUpdatingId(null);
    }
  };

  // স্ট্যাটাস কাউন্ট
  const officeScopeList = filterOffice === "ALL"
    ? iqamaList
    : iqamaList.filter(item => getOfficeName(item) === filterOffice.toUpperCase());

  const totalIssued = officeScopeList.length;
  const kafalaCompletedCount = officeScopeList.filter(i => i.kafala_status === "COMPLETED" || i.is_kafala_complete === true).length;
  const kafalaPendingCount = totalIssued - kafalaCompletedCount;

  return (
    <div className="w-full flex flex-col min-h-screen bg-surface-slate-50 pb-24 font-sans">
      <Toaster position="top-center" />

      {/* Header Section */}
      <div className="bg-surface-white shadow-sm border-b sticky top-0 z-20 px-4 pt-4 pb-2 mb-4">
        <div className="max-w-7xl mx-auto flex flex-col gap-4">

          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
            <div>
              <p className="text-ink-emerald-700 text-xs print:text-[10px] font-black uppercase tracking-widest flex items-center gap-1">
                <ShieldCheck size={14} /> Immigration & Kafala Management
              </p>
              <h1 className="text-xl md:text-2xl font-black text-ink-slate-800 flex items-center gap-2 mt-0.5">
                Issued Iqama List <span className="text-ink-emerald-700 text-lg">({selectedCountry})</span> 📑
              </h1>
            </div>

            {/* Action Bar */}
            <div className="w-full lg:w-auto flex flex-wrap items-center gap-2 sm:gap-3">
              <div className="relative flex-1 sm:w-56">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-slate-600" size={16} />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="নাম / পাসপোর্ট / ইকামা..."
                  className="w-full pl-9 pr-3 py-2.5 text-xs md:text-sm font-bold border border-line-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-emerald-500 bg-surface-slate-50 focus:bg-surface-white transition-all shadow-sm"
                />
              </div>

              <div className="relative">
                <Building className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-indigo-600 pointer-events-none" size={16} />
                <select
                  value={filterOffice}
                  onChange={(e) => setFilterOffice(e.target.value)}
                  className="pl-9 pr-8 py-2.5 text-xs md:text-sm font-black border border-line-indigo-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 bg-surface-indigo-50 text-ink-indigo-700 shadow-sm cursor-pointer transition-all"
                >
                  <option value="ALL">ALL OFFICE</option>
                  <option value="AL ISLAH INT">AL ISLAH INT</option>
                  <option value="THAWABET">THAWABET</option>
                </select>
              </div>

              <div className="relative">
                <select
                  value={filterKafala}
                  onChange={(e) => setFilterKafala(e.target.value)}
                  className="pl-3 pr-8 py-2.5 text-xs md:text-sm font-black border border-line-emerald-200 rounded-xl outline-none bg-surface-emerald-50 text-ink-emerald-800 shadow-sm cursor-pointer transition-all"
                >
                  <option value="ALL">সব কাফেলা</option>
                  <option value="PENDING">⏳ কাফেলা বাকি (উপরে)</option>
                  <option value="COMPLETED">🔒 কাফেলা সম্পন্ন (লকড)</option>
                </select>
              </div>

              <button
                onClick={fetchIssuedIqama}
                className="p-2.5 bg-surface-slate-100 hover:bg-surface-slate-200 text-ink-slate-700 rounded-xl transition shadow-sm active:scale-95 cursor-pointer"
                title="Refresh List"
              >
                <RefreshCw size={16} className={loading || loadedCountry !== selectedCountry ? "animate-spin" : ""} />
              </button>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex gap-4 md:gap-6 border-b border-line-gray-200 overflow-x-auto whitespace-nowrap scrollbar-hide mt-1 pb-1">
            <Link href="/management/dashboard/visa-apply" className="pb-2 px-1 text-xs md:text-sm font-bold uppercase tracking-wider text-ink-gray-600 hover:text-ink-gray-700 transition cursor-pointer">
              Apply Sheet
            </Link>
            <Link href="/management/dashboard/issued-visas" className="pb-2 px-1 text-xs md:text-sm font-bold uppercase tracking-wider text-ink-gray-600 hover:text-ink-gray-700 transition cursor-pointer">
              Issued Visas
            </Link>
            <Link href="/management/dashboard/delivery-ready-pp" className="pb-2 px-1 text-xs md:text-sm font-bold uppercase tracking-wider text-ink-emerald-600/60 hover:text-ink-emerald-700 transition cursor-pointer">
              Delivery Ready
            </Link>
            <Link href="/management/dashboard/iqama-pending" className="pb-2 px-1 text-xs md:text-sm font-bold uppercase tracking-wider text-ink-gray-600 hover:text-ink-gray-700 transition cursor-pointer">
              Iqama Pending
            </Link>
            <div className="pb-2 px-1 text-xs md:text-sm font-black uppercase tracking-wider border-b-2 border-emerald-600 text-ink-emerald-700 cursor-default flex items-center gap-1.5">
              <FileCheck size={15} /> Issued Iqama
              <span className="ml-1 px-2 py-0.5 rounded-full text-xs print:text-[10px] bg-surface-emerald-100 text-ink-emerald-800 font-bold">
                {totalIssued}
              </span>
            </div>
          </div>

        </div>
      </div>

      {/* Main Content */}
      <div className="px-4 max-w-7xl mx-auto w-full space-y-4">

        {/* Stat Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-surface-white p-4 rounded-2xl border border-line-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs print:text-[11px] font-bold text-ink-slate-600 uppercase tracking-wider">
                {filterOffice === "ALL" ? "মোট ইস্যু ইকামা" : `${filterOffice} মোট ইকামা`}
              </p>
              <h3 className="text-2xl font-black text-ink-slate-800 mt-0.5">{totalIssued} টি</h3>
            </div>
            <div className="p-3 bg-surface-blue-50 text-ink-blue-700 rounded-xl">
              <FileCheck size={24} />
            </div>
          </div>

          <div className="bg-surface-white p-4 rounded-2xl border border-line-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs print:text-[11px] font-bold text-ink-emerald-700 uppercase tracking-wider flex items-center gap-1">
                <Lock size={12}/> কাফেলা সম্পন্ন (লকড)
              </p>
              <h3 className="text-2xl font-black text-ink-emerald-700 mt-0.5">{kafalaCompletedCount} টি</h3>
            </div>
            <div className="p-3 bg-surface-emerald-50 text-ink-emerald-700 rounded-xl">
              <CheckCircle2 size={24} />
            </div>
          </div>

          <div className="bg-surface-white p-4 rounded-2xl border border-line-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs print:text-[11px] font-bold text-ink-amber-800 uppercase tracking-wider">কাফেলা বাকি আছে (পেন্ডিং)</p>
              <h3 className="text-2xl font-black text-ink-amber-800 mt-0.5">{kafalaPendingCount} টি</h3>
            </div>
            <div className="p-3 bg-surface-amber-50 text-ink-amber-800 rounded-xl">
              <Clock size={24} />
            </div>
          </div>
        </div>

        {/* Loading State */}
        {loading || loadedCountry !== selectedCountry ? (
          <div className="flex flex-col items-center justify-center py-24 gap-3">
            <Loader2 className="animate-spin text-ink-emerald-700" size={38} />
            <p className="text-xs font-bold text-ink-slate-600 uppercase tracking-widest">ডাটা লোড হচ্ছে...</p>
          </div>
        ) : filteredList.length === 0 ? (
          <div className="bg-surface-white rounded-2xl border border-line-slate-200 p-12 text-center flex flex-col items-center justify-center shadow-sm">
            <AlertCircle size={44} className="text-slate-300 mb-2" />
            <h3 className="text-base font-black text-ink-slate-700">কোনো ইকামা রেকর্ড পাওয়া যায়নি</h3>
            <p className="text-xs text-ink-slate-600 mt-1 font-medium">অফিস বা কাফেলা ফিল্টার পরিবর্তন করে দেখুন।</p>
          </div>
        ) : (
          <>
            {/* 🖥️ Desktop Table View */}
            <div className="hidden md:block bg-surface-white rounded-2xl border border-line-slate-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead className="bg-surface-slate-50 text-ink-slate-500 font-black text-xs print:text-[11px] uppercase tracking-wider border-b border-line-slate-200">
                    <tr>
                      <th className="px-4 py-3.5 text-center w-12">সিরিয়াল</th>
                      <th className="px-4 py-3.5">যাত্রীর নাম</th>
                      <th className="px-4 py-3.5">পাসপোর্ট নম্বর</th>
                      <th className="px-4 py-3.5">ইকামা নম্বর</th>
                      <th className="px-4 py-3.5 text-center">তারিখ</th>
                      <th className="px-4 py-3.5 text-center">অফিস</th>
                      <th className="px-4 py-3.5 text-center">কাফেলা স্ট্যাটাস</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-slate-100">
                    {filteredList.map((item, index) => {
                      const isKafalaDone = item.kafala_status === "COMPLETED" || item.is_kafala_complete === true;
                      const ppNo = item.passport_no || "N/A";
                      const issueDate = item.date || null;
                      const officeName = getOfficeName(item);

                      return (
                        <tr
                          key={item.id}
                          className={`transition-all ${
                            isKafalaDone
                              ? "bg-surface-emerald-50/70 border-l-4 border-l-emerald-500 opacity-90"
                              : "bg-surface-white hover:bg-surface-slate-50/90"
                          }`}
                        >
                          <td className="px-4 py-3.5 text-center font-bold text-ink-slate-600 text-xs">
                            {index + 1}
                          </td>

                          <td className="px-4 py-3.5">
                            <div className="font-extrabold text-ink-slate-800 uppercase flex items-center gap-1.5">
                              {item.name || "Unknown"}
                              {isKafalaDone && (
                                <span title="কাফেলা সম্পন্ন ও লকড" className="text-ink-emerald-600 inline-block">
                                  <Check size={14} strokeWidth={3} />
                                </span>
                              )}
                            </div>
                            {item.staff && (
                              <span className="text-xs print:text-[10px] font-bold text-ink-slate-600">👤 Staff: {item.staff}</span>
                            )}
                          </td>

                          <td className="px-4 py-3.5 font-mono font-black text-ink-slate-700">
                            {ppNo}
                          </td>

                          <td className="px-4 py-3.5 font-mono font-black text-ink-emerald-700">
                            <span className={`px-2.5 py-1 rounded-lg border ${
                              isKafalaDone
                                ? "bg-surface-emerald-100/80 text-ink-emerald-800 border-line-emerald-300"
                                : "bg-surface-emerald-50 text-ink-emerald-700 border-line-emerald-200"
                            }`}>
                              {item.iqama_no}
                            </span>
                          </td>

                          <td className="px-4 py-3.5 text-center font-mono text-xs font-bold text-ink-slate-600">
                            {issueDate ? new Date(issueDate).toLocaleDateString("en-GB") : "N/A"}
                          </td>

                          <td className="px-4 py-3.5 text-center">
                            <span className={`text-xs print:text-[11px] font-black uppercase px-2.5 py-1 rounded-lg border shadow-xs ${
                              officeName === "THAWABET"
                                ? "bg-surface-purple-50 text-ink-purple-700 border-line-purple-200"
                                : "bg-surface-indigo-50 text-ink-indigo-700 border-line-indigo-200"
                            }`}>
                              {officeName}
                            </span>
                          </td>

                          {/* 🔒 কাফেলা স্ট্যাটাস বাটন (লকড মোড) */}
                          <td className="px-4 py-3.5 text-center">
                            <button
                              onClick={() => handleToggleKafala(item.id, isKafalaDone)}
                              disabled={updatingId === item.id}
                              className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all shadow-sm flex items-center gap-1.5 mx-auto active:scale-95 disabled:opacity-50 cursor-pointer ${
                                isKafalaDone
                                  ? "bg-action-emerald-600 hover:bg-emerald-700 text-white shadow-line-emerald-300 ring-2 ring-line-emerald-200"
                                  : "bg-surface-amber-100 hover:bg-surface-amber-200 text-ink-amber-900 border border-line-amber-300"
                              }`}
                              title={isKafalaDone ? "ক্লিক করে আনলক করতে পারেন" : "কাফেলা সম্পন্ন করতে ক্লিক করুন"}
                            >
                              {updatingId === item.id ? (
                                <Loader2 size={14} className="animate-spin" />
                              ) : isKafalaDone ? (
                                <Lock size={13} className="text-white" />
                              ) : (
                                <Clock size={14} />
                              )}
                              <span>
                                {isKafalaDone ? "কাফেলা সম্পন্ন (লকড)" : "কাফেলা বাকি (ক্লিক করুন)"}
                              </span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 📱 Mobile Card View */}
            <div className="grid grid-cols-1 gap-3 md:hidden">
              {filteredList.map((item, index) => {
                const isKafalaDone = item.kafala_status === "COMPLETED" || item.is_kafala_complete === true;
                const ppNo = item.passport_no || "N/A";
                const issueDate = item.date || null;
                const officeName = getOfficeName(item);

                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl p-4 border transition-all flex flex-col gap-3 relative overflow-hidden shadow-sm ${
                      isKafalaDone
                        ? "bg-surface-emerald-50/80 border-2 border-line-emerald-300 shadow-line-emerald-100"
                        : "bg-surface-white border-line-slate-200"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 border-b border-line-slate-100 pb-2.5">
                      <div className="flex items-center gap-2">
                        <span className={`w-6 h-6 rounded-full text-xs print:text-[10px] font-black flex items-center justify-center shrink-0 ${
                          isKafalaDone ? "bg-surface-emerald-200 text-ink-emerald-800" : "bg-surface-slate-100 text-ink-slate-600"
                        }`}>
                          {index + 1}
                        </span>
                        <div>
                          <h4 className="font-black text-ink-slate-800 text-sm uppercase leading-tight flex items-center gap-1">
                            {item.name || "Unknown"}
                            {isKafalaDone && <Check size={14} className="text-ink-emerald-600" strokeWidth={3} />}
                          </h4>
                          {item.staff && (
                            <span className="text-xs print:text-[10px] font-bold text-ink-slate-600">Staff: {item.staff}</span>
                          )}
                        </div>
                      </div>

                      <span className={`text-xs print:text-[10px] font-black uppercase px-2 py-0.5 rounded border ${
                        officeName === "THAWABET"
                          ? "bg-surface-purple-50 text-ink-purple-700 border-line-purple-200"
                          : "bg-surface-indigo-50 text-ink-indigo-700 border-line-indigo-200"
                      }`}>
                        {officeName}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className={`p-2 rounded-xl border ${
                        isKafalaDone
                          ? "bg-surface-white/80 border-line-emerald-200"
                          : "bg-surface-emerald-50/60 border-line-emerald-100"
                      }`}>
                        <p className="text-xs print:text-[9px] font-bold text-ink-emerald-800 uppercase">ইকামা নম্বর</p>
                        <p className="font-mono font-black text-ink-emerald-700 text-sm mt-0.5">
                          {item.iqama_no}
                        </p>
                      </div>

                      <div className="bg-surface-white/80 p-2 rounded-xl border border-line-slate-100">
                        <p className="text-xs print:text-[9px] font-bold text-ink-slate-600 uppercase">পাসপোর্ট নম্বর</p>
                        <p className="font-mono font-black text-ink-slate-700 text-xs mt-0.5">
                          {ppNo}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs text-ink-slate-500 px-1 font-medium">
                      <span>তারিখ: {issueDate ? new Date(issueDate).toLocaleDateString("en-GB") : "N/A"}</span>
                      {isKafalaDone && (
                        <span className="text-xs print:text-[10px] font-black text-ink-emerald-700 bg-surface-emerald-100 px-2 py-0.5 rounded-full flex items-center gap-1">
                          <Lock size={10} /> লকড
                        </span>
                      )}
                    </div>

                    <button
                      onClick={() => handleToggleKafala(item.id, isKafalaDone)}
                      disabled={updatingId === item.id}
                      className={`w-full py-2.5 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-2 active:scale-95 shadow-sm disabled:opacity-50 cursor-pointer ${
                        isKafalaDone
                          ? "bg-action-emerald-600 text-white shadow-line-emerald-200"
                          : "bg-surface-amber-100 text-ink-amber-900 border border-line-amber-300"
                      }`}
                    >
                      {updatingId === item.id ? (
                        <Loader2 size={15} className="animate-spin" />
                      ) : isKafalaDone ? (
                        <Lock size={15} />
                      ) : (
                        <Clock size={16} />
                      )}
                      <span>
                        {isKafalaDone ? "কাফেলা সম্পন্ন (লকড)" : "কাফেলা বাকি (সম্পন্ন করতে চাপুন)"}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          </>
        )}

      </div>
    </div>
  );
}
