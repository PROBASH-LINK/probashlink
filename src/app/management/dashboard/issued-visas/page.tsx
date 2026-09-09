"use client";

import { useEffect } from "react"; 
import { useVisaApplyLogic } from "../visa-apply/useVisaApplyLogic"; 
import IssuedVisaTable from "../visa-apply/IssuedVisaTable";       
import VisaReportPrint from "../visa-apply/VisaReportPrint";       
import { Search, Loader2, Plus, Building, Download, BellRing, FileCheck2 } from "lucide-react"; 
import { useCountry } from "@/context/CountryContext"; 
import Link from "next/link"; 
import { Toaster } from "react-hot-toast";

export default function IssuedVisasPage() {
  const { selectedCountry } = useCountry(); 
  const { states, setters, handlers } = useVisaApplyLogic(selectedCountry);
  const { loading, searchPp, isAdding, isDownloading, filterOffice, reportRef, filteredApplyPassports, issuedPassports, iqamaPassports, isSendingWA } = states;
  const { setSearchPp, setFilterOffice, setActiveTab } = setters;
  
  const { handleAddPassport, handleDownloadPNG, handleSendManpowerReminder } = handlers;

  useEffect(() => {
      setActiveTab('ISSUED');
  }, [setActiveTab]);

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-24 relative font-sans">
      <Toaster position="top-center" />

      {/* Header Section */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-20 px-4 pt-4 pb-2 mb-4">
        <div className="max-w-7xl mx-auto flex flex-col gap-4">
            
            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-4">
                <div className="w-full lg:w-auto">
                    <p className="text-blue-500 text-[10px] font-bold uppercase tracking-widest flex items-center gap-1"><FileCheck2 size={12}/> Admin Dashboard</p>
                    <h1 className="text-xl md:text-2xl font-extrabold text-gray-800">
                        Issued Visas <span className="text-blue-600 text-lg">({selectedCountry})</span> 📑
                    </h1>
                </div>
                
                <div className="w-full lg:w-auto flex flex-col sm:flex-row flex-wrap gap-2 lg:gap-3">
                    
                    {/* Office Filter */}
                    <div className="relative w-full sm:w-auto">
                        <Building className="absolute left-3 top-1/2 -translate-y-1/2 text-indigo-500" size={16} />
                        <select value={filterOffice} onChange={(e) => setFilterOffice(e.target.value)} className="w-full sm:w-36 pl-9 pr-3 py-2.5 text-sm font-black border border-indigo-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 bg-indigo-50 text-indigo-700 shadow-sm cursor-pointer transition-all">
                            <option value="ALL">ALL OFFICE</option>
                            <option value="AL ISLAH INT">AL ISLAH INT</option>
                            <option value="THAWABET">THAWABET</option>
                        </select>
                    </div>

                    {/* WhatsApp Reminder Button */}
                    <button onClick={handleSendManpowerReminder} disabled={isSendingWA || issuedPassports.length === 0} className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-lg text-sm font-bold shadow-md transition flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0">
                        {isSendingWA ? <Loader2 size={16} className="animate-spin"/> : <BellRing size={16}/>} 
                        <span>Send WA Reminder</span>
                    </button>

                    {/* Download PNG Button */}
                    <button onClick={handleDownloadPNG} disabled={isDownloading || issuedPassports.length === 0} className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-lg text-sm font-bold shadow-md transition flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0">
                        {isDownloading ? <Loader2 size={16} className="animate-spin"/> : <Download size={16}/>} 
                        <span>Download PNG</span>
                    </button>

                    {/* Add Passport Form */}
                    <form onSubmit={handleAddPassport} className="flex gap-2 w-full sm:w-auto mt-2 sm:mt-0">
                        <div className="relative w-full sm:w-48">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                            <input required type="text" placeholder="Passport No..." value={searchPp} onChange={(e) => setSearchPp(e.target.value)} className="w-full pl-9 pr-3 py-2.5 text-sm font-bold border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50 uppercase placeholder:normal-case transition-all" />
                        </div>
                        <button disabled={isAdding} type="submit" className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-lg text-sm font-bold shadow-md transition flex items-center justify-center gap-1 disabled:opacity-70 shrink-0">
                            {isAdding ? <Loader2 size={16} className="animate-spin"/> : <Plus size={16}/>} Add
                        </button>
                    </form>
                </div>
            </div>
            
            {/* 🚀 Navigation Tabs (Issued Iqama লিঙ্ক সহ) */}
            <div className="flex gap-4 md:gap-6 border-b border-gray-200 overflow-x-auto whitespace-nowrap scrollbar-hide mt-2 pb-1">
                <Link href="/management/dashboard/visa-apply" className="pb-2 px-1 text-xs md:text-sm font-bold uppercase tracking-wider text-gray-400 hover:text-gray-700 transition-colors cursor-pointer">
                    Apply Sheet <span className="ml-1 px-2 py-0.5 rounded-full text-[10px] bg-gray-100 text-gray-500">{filteredApplyPassports.length}</span>
                </Link>
                
                <div className="pb-2 px-1 text-xs md:text-sm font-bold uppercase tracking-wider border-b-2 border-blue-600 text-blue-600 cursor-default">
                    Issued Visas <span className="ml-1 px-2 py-0.5 rounded-full text-[10px] bg-blue-100 text-blue-700">{issuedPassports.length}</span>
                </div>
                
                <Link href="/management/dashboard/delivery-ready-pp" className="pb-2 px-1 text-xs md:text-sm font-bold uppercase tracking-wider text-emerald-600/60 hover:text-emerald-700 transition-colors cursor-pointer">
                    Delivery Ready
                </Link>
                
                <Link href="/management/dashboard/iqama-pending" className="pb-2 px-1 text-xs md:text-sm font-bold uppercase tracking-wider text-gray-400 hover:text-gray-700 transition-colors cursor-pointer">
                    Iqama Pending <span className="ml-1 px-2 py-0.5 rounded-full text-[10px] bg-gray-100 text-gray-500">{iqamaPassports.length}</span>
                </Link>

                {/* 🚀 নতুন যুক্ত করা Issued Iqama লিঙ্ক */}
                <Link href="/management/dashboard/issued-iqama" className="pb-2 px-1 text-xs md:text-sm font-bold uppercase tracking-wider text-emerald-600/80 hover:text-emerald-700 transition-colors cursor-pointer flex items-center gap-1">
                    Issued Iqama 📑
                </Link>
            </div>

        </div>
      </div>

      {/* Main Content Area */}
      <div className="px-4 max-w-7xl mx-auto w-full">
        {loading ? (
             <div className="flex justify-center mt-20"><Loader2 className="animate-spin text-blue-600" size={40}/></div>
        ) : (
            <IssuedVisaTable data={issuedPassports} handlers={handlers} />
        )}
      </div>

      {/* Hidden Print Component */}
      <VisaReportPrint 
          reportRef={reportRef} 
          filteredAndSortedPassports={issuedPassports} 
          filterStatus="ISSUE VISA" 
          selectedCountry={selectedCountry} 
          activeTab="ISSUED"
      />
    </div>
  );
}