// ফাইল পাথ: src/app/management/dashboard/visa-apply/page.tsx
"use client";

import { useState, useEffect } from "react";
import { useVisaApplyLogic } from "./useVisaApplyLogic";
import VisaApplyTable from "./VisaApplyTable";
import VisaReportPrint from "./VisaReportPrint";
import { Search, Loader2, Plus, Building, Filter, Download, FileText } from "lucide-react";
import Link from "next/link";
import { Toaster } from "react-hot-toast";
import { supabase } from "@/lib/supabase";

export default function ApplySheetPage() {
  const selectedCountry = "Saudi Arabia"; // ব্যাকগ্রাউন্ডে সবসময় সেট থাকবে
  const { states, setters, handlers } = useVisaApplyLogic(selectedCountry);
  const {
    loading,
    searchPp,
    isAdding,
    isDownloading,
    filterOffice,
    filterStatus,
    reportRef,
    filteredApplyPassports,
    issuedPassports,
    iqamaPassports
  } = states;

  const { setSearchPp, setFilterOffice, setFilterStatus, setActiveTab } = setters;
  const { handleAddPassport, handleDownloadPNG } = handlers;

  const [takamolFilter, setTakamolFilter] = useState("ALL");
  const [availableOffices, setAvailableOffices] = useState<string[]>([]);
  const [takamolOptions, setTakamolOptions] = useState<string[]>([]);

  useEffect(() => {
      setActiveTab('APPLY');
  }, [setActiveTab]);

  // 🚀 ডাটাবেজ থেকে সক্রিয় প্রসেসিং অফিস ও তাকামুল ক্যাটাগরি লোড করা
  useEffect(() => {
    // ১. প্রসেসিং অফিস ফেচ
    supabase
      .from("processing_offices")
      .select("name")
      .eq("status", "Active")
      .order("serial_no", { ascending: true })
      .then(({ data }) => {
        if (data && data.length > 0) {
          setAvailableOffices(data.map((o) => o.name));
        } else {
          setAvailableOffices(["AL ISLAH INT", "THAWABET"]);
        }
      });

    // ২. তাকামুল ক্যাটাগরি ফেচ
    supabase
      .from("takamol_categories")
      .select("name")
      .eq("status", "Active")
      .order("id", { ascending: true })
      .then(({ data }) => {
        if (data && data.length > 0) {
          setTakamolOptions(data.map((c) => c.name));
        } else {
          setTakamolOptions([
            "LOAD-UNLOAD WORKER",
            "WAREHOUSE WORKER",
            "TRANSPORT CAR WORKER",
            "PACKAGING WORKER"
          ]);
        }
      });
  }, []);

  // তাকামুল ক্যাটাগরি দিয়ে ফিল্টারিং
  const finalApplyPassports = filteredApplyPassports.filter((p) => {
      if (takamolFilter === "ALL") return true;
      if (p.takamol_status && typeof p.takamol_status === 'string') {
          return p.takamol_status.toUpperCase().includes(takamolFilter.toUpperCase());
      }
      return false;
  });

  const renderMedicalValidity = (medicalDate: string | null) => {
      if (!medicalDate) return <span className="text-xs print:text-[10px] text-ink-gray-600 font-bold">N/A</span>;
      const medDate = new Date(medicalDate);
      const expiryDate = new Date(medDate.getTime() + 88 * 24 * 60 * 60 * 1000);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const diffTime = expiryDate.getTime() - today.getTime();
      const daysLeft = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      if (daysLeft >= 15) return <span className="text-xs print:text-[10px] font-black text-ink-emerald-700 bg-surface-emerald-50 px-2 py-1 rounded border border-line-emerald-200">{daysLeft} Days Left</span>;
      if (daysLeft > 0 && daysLeft < 15) return <span className="text-xs print:text-[10px] font-black text-ink-red-700 bg-surface-red-50 px-2 py-1 rounded border border-line-red-200">{daysLeft} Days Left</span>;
      if (daysLeft === 0) return <span className="text-xs print:text-[10px] font-black text-ink-red-700 bg-surface-red-50 px-2 py-1 rounded border border-line-red-200">Expires Today</span>;
      return <span className="text-xs print:text-[10px] font-black text-white bg-action-red-500 px-2 py-1 rounded shadow-sm">Expired</span>;
  };

  const displayFilterStatus = `${filterStatus}${takamolFilter !== "ALL" ? ` | TAKAMOL: ${takamolFilter}` : ""}`;

  return (
    <div className="w-full flex flex-col min-h-screen bg-surface-gray-50 pb-24 relative font-sans">
      <Toaster position="top-center" />

      {/* Header Section */}
      <div className="bg-surface-white shadow-sm border-b sticky top-0 z-20 px-4 pt-4 pb-2 mb-4">
        <div className="max-w-7xl mx-auto flex flex-col gap-4">

            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-4">

                <div className="w-full lg:w-auto">
                    <p className="text-ink-gray-600 text-xs print:text-[10px] font-bold uppercase tracking-widest flex items-center gap-1">
                      <FileText size={12}/> Admin Dashboard
                    </p>
                    <h1 className="text-xl md:text-2xl font-extrabold text-ink-gray-800">
                        Visa Application Sheet 📑
                    </h1>
                </div>

                <div className="w-full lg:w-auto flex flex-col sm:flex-row flex-wrap gap-2 lg:gap-3">

                    {/* 🚀 ডাইনামিক প্রসেসিং অফিস ফিল্টার */}
                    <div className="relative w-full sm:w-auto">
                        <Building className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-indigo-500" size={16} />
                        <select
                            value={filterOffice}
                            onChange={(e) => setFilterOffice(e.target.value)}
                            className="w-full sm:w-44 pl-9 pr-3 py-2.5 text-sm font-black border border-line-indigo-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 bg-surface-indigo-50 text-ink-indigo-700 shadow-sm cursor-pointer transition-all"
                        >
                            <option value="ALL">ALL OFFICE</option>
                            {availableOffices.map((off) => (
                                <option key={off} value={off}>{off}</option>
                            ))}
                        </select>
                    </div>

                    <div className="relative w-full sm:w-auto flex-1 md:flex-none">
                        <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-blue-700" size={16} />
                        <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="w-full sm:w-44 pl-9 pr-3 py-2.5 text-sm font-black border border-line-blue-200 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 bg-surface-blue-50 text-ink-blue-700 shadow-sm cursor-pointer transition-all">
                            <option value="SEND TO OFFICE">SEND TO OFFICE</option>
                            <option value="MOFA DONE">MOFA DONE</option>
                            <option value="IMPORTANT">⭐ IMPORTANT</option>
                            <option value="ALL">ALL DATA</option>
                        </select>
                    </div>

                    {/* 🚀 ডাইনামিক তাকামুল ক্যাটাগরি ফিল্টার */}
                    <div className="relative w-full sm:w-auto flex-1 md:flex-none">
                        <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-teal-700" size={16} />
                        <select
                            value={takamolFilter}
                            onChange={(e) => setTakamolFilter(e.target.value)}
                            className="w-full sm:w-52 pl-9 pr-3 py-2.5 text-sm font-black border border-line-teal-200 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 bg-surface-teal-50 text-ink-teal-700 shadow-sm cursor-pointer transition-all"
                        >
                            <option value="ALL">ALL TAKAMOL</option>
                            {takamolOptions.map((tName) => (
                                <option key={tName} value={tName}>{tName}</option>
                            ))}
                        </select>
                    </div>

                    <button
                        onClick={handleDownloadPNG}
                        disabled={isDownloading || finalApplyPassports.length === 0}
                        className="w-full sm:w-auto bg-action-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-lg text-sm font-bold shadow-md transition flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0 cursor-pointer"
                    >
                        {isDownloading ? <Loader2 size={16} className="animate-spin"/> : <Download size={16}/>}
                        <span>Download PNG</span>
                    </button>

                    <form onSubmit={handleAddPassport} className="flex gap-2 w-full sm:w-auto mt-2 sm:mt-0">
                        <div className="relative w-full sm:w-48">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-gray-600" size={16} />
                            <input required type="text" placeholder="Passport No..." value={searchPp} onChange={(e) => setSearchPp(e.target.value)} className="w-full pl-9 pr-3 py-2.5 text-sm font-bold border border-line-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 bg-surface-gray-50 uppercase placeholder:normal-case transition-all" />
                        </div>
                        <button disabled={isAdding} type="submit" className="bg-action-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-lg text-sm font-bold shadow-md transition flex items-center justify-center gap-1 disabled:opacity-70 shrink-0 cursor-pointer">
                            {isAdding ? <Loader2 size={16} className="animate-spin"/> : <Plus size={16}/>} Add
                        </button>
                    </form>
                </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex gap-4 md:gap-6 border-b border-line-gray-200 overflow-x-auto whitespace-nowrap scrollbar-hide mt-2 pb-1">
                <div className="pb-2 px-1 text-xs md:text-sm font-bold uppercase tracking-wider border-b-2 border-blue-600 text-ink-blue-700 cursor-default">
                    Apply Sheet <span className="ml-1 px-2 py-0.5 rounded-full text-xs print:text-[10px] bg-surface-blue-100 text-ink-blue-700">{finalApplyPassports.length}</span>
                </div>
                <Link href="/management/dashboard/issued-visas" className="pb-2 px-1 text-xs md:text-sm font-bold uppercase tracking-wider text-ink-gray-600 hover:text-ink-gray-700 transition-colors cursor-pointer">
                    Issued Visas <span className="ml-1 px-2 py-0.5 rounded-full text-xs print:text-[10px] bg-surface-gray-100 text-ink-gray-500">{issuedPassports.length}</span>
                </Link>
                <Link href="/management/dashboard/delivery-ready-pp" className="pb-2 px-1 text-xs md:text-sm font-bold uppercase tracking-wider text-ink-emerald-600/60 hover:text-ink-emerald-700 transition-colors cursor-pointer">
                    Delivery Ready
                </Link>
                <Link href="/management/dashboard/iqama-pending" className="pb-2 px-1 text-xs md:text-sm font-bold uppercase tracking-wider text-ink-gray-600 hover:text-ink-gray-700 transition-colors cursor-pointer">
                    Iqama Pending <span className="ml-1 px-2 py-0.5 rounded-full text-xs print:text-[10px] bg-surface-gray-100 text-ink-gray-500">{iqamaPassports.length}</span>
                </Link>
                <Link href="/management/dashboard/issued-iqama" className="pb-2 px-1 text-xs md:text-sm font-bold uppercase tracking-wider text-ink-emerald-600/80 hover:text-ink-emerald-700 transition-colors cursor-pointer flex items-center gap-1">
                    Issued Iqama 📑
                </Link>
            </div>
        </div>
      </div>

      <div className="px-4 max-w-7xl mx-auto w-full">
        {loading ? (
             <div className="flex justify-center mt-20"><Loader2 className="animate-spin text-ink-blue-700" size={40}/></div>
        ) : (
            <VisaApplyTable
              data={finalApplyPassports}
              handlers={handlers}
              renderMedicalValidity={renderMedicalValidity}
              availableOffices={availableOffices}
              takamolOptions={takamolOptions}
            />
        )}
      </div>

      <VisaReportPrint
          reportRef={reportRef}
          filteredAndSortedPassports={finalApplyPassports}
          filterStatus={displayFilterStatus}
          selectedCountry={selectedCountry}
          renderMedicalValidity={renderMedicalValidity}
          activeTab="APPLY"
      />
    </div>
  );
}
