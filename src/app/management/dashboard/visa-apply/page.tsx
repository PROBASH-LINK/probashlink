"use client";

import { useState } from "react"; 
import { useVisaApplyLogic } from "./useVisaApplyLogic";
import VisaApplyTable from "./VisaApplyTable";
import IssuedVisaTable from "./IssuedVisaTable";
import IqamaTable from "./IqamaTable"; 
import VisaReportPrint from "./VisaReportPrint";
import { Search, Loader2, Plus, Building, Filter, Download, BellRing, Users } from "lucide-react"; // 🚀 Added Users icon
import { useCountry } from "@/context/CountryContext"; 
import Link from "next/link"; 
import { Toaster } from "react-hot-toast";

export default function VisaApplyExcelPage() {
  const { selectedCountry } = useCountry(); 
  const { states, setters, handlers } = useVisaApplyLogic(selectedCountry);
  const { loading, searchPp, isAdding, isDownloading, filterOffice, filterStatus, reportRef, activeTab, filteredApplyPassports, issuedPassports, iqamaPassports, isSendingWA } = states;
  const { setSearchPp, setFilterOffice, setFilterStatus, setActiveTab } = setters;
  
  // 🚀 Pull handleSendApplyStaffReminder
  const { handleAddPassport, handleAddIqamaPassport, handleDownloadPNG, handleSendIqamaReminder, handleSendManpowerReminder, handleSendApplyReminder, handleSendApplyStaffReminder } = handlers;

  const [takamolFilter, setTakamolFilter] = useState("ALL");

  const finalApplyPassports = filteredApplyPassports.filter((p: any) => {
      if (takamolFilter === "ALL") return true;
      if (p.takamol_status && typeof p.takamol_status === 'string') {
          return p.takamol_status.toUpperCase().includes(takamolFilter);
      }
      return false;
  });

  const renderMedicalValidity = (medicalDate: string) => {
      if (!medicalDate) return <span className="text-[10px] text-gray-400 font-bold">N/A</span>;
      const medDate = new Date(medicalDate);
      const expiryDate = new Date(medDate.getTime() + 88 * 24 * 60 * 60 * 1000);
      const today = new Date();
      today.setHours(0, 0, 0, 0); 
      const diffTime = expiryDate.getTime() - today.getTime();
      const daysLeft = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      if (daysLeft >= 15) return <span className="text-[10px] font-black text-emerald-600 bg-emerald-50 px-2 py-1 rounded border border-emerald-200">{daysLeft} Days Left</span>;
      if (daysLeft > 0 && daysLeft < 15) return <span className="text-[10px] font-black text-red-600 bg-red-50 px-2 py-1 rounded border border-red-200">{daysLeft} Days Left</span>;
      if (daysLeft === 0) return <span className="text-[10px] font-black text-red-600 bg-red-50 px-2 py-1 rounded border border-red-200">Expires Today</span>;
      return <span className="text-[10px] font-black text-white bg-red-500 px-2 py-1 rounded shadow-sm">Expired</span>;
  };

  const displayFilterStatus = activeTab === 'APPLY' 
    ? `${filterStatus}${takamolFilter !== "ALL" ? ` | TAKAMOL: ${takamolFilter}` : ""}` 
    : 'ISSUE VISA';

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-24 relative font-sans">
      <Toaster position="top-center" />

      <div className="bg-white shadow-sm border-b sticky top-0 z-20 px-4 pt-4 pb-2 mb-4">
        <div className="max-w-7xl mx-auto flex flex-col gap-4">
            
            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-4">
                
                <div className="w-full lg:w-auto">
                    <p className="text-gray-400 text-[10px] font-bold uppercase tracking-widest">Admin Dashboard</p>
                    <h1 className="text-xl md:text-2xl font-extrabold text-gray-800">
                        Visa Application Sheet <span className="text-blue-600 text-lg">({selectedCountry})</span> 📑
                    </h1>
                </div>
                
                <div className="w-full lg:w-auto flex flex-col sm:flex-row flex-wrap gap-2 lg:gap-3">
                    
                    <div className="relative w-full sm:w-auto">
                        <Building className="absolute left-3 top-1/2 -translate-y-1/2 text-indigo-500" size={16} />
                        <select value={filterOffice} onChange={(e) => setFilterOffice(e.target.value)} className="w-full sm:w-36 pl-9 pr-3 py-2.5 text-sm font-black border border-indigo-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 bg-indigo-50 text-indigo-700 shadow-sm cursor-pointer transition-all">
                            <option value="ALL">ALL OFFICE</option>
                            <option value="AL ISLAH INT">AL ISLAH INT</option>
                            <option value="REZA VAI">REZA VAI</option>
                        </select>
                    </div>

                    {activeTab === 'APPLY' && (
                        <>
                            <div className="relative w-full sm:w-auto flex-1 md:flex-none">
                                <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-blue-500" size={16} />
                                <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="w-full sm:w-44 pl-9 pr-3 py-2.5 text-sm font-black border border-blue-200 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 bg-blue-50 text-blue-700 shadow-sm cursor-pointer transition-all">
                                    <option value="SEND TO OFFICE">SEND TO OFFICE</option>
                                    <option value="MOFA DONE">MOFA DONE</option>
                                    <option value="IMPORTANT">⭐ IMPORTANT</option>
                                    <option value="ALL">ALL DATA</option>
                                </select>
                            </div>

                            <div className="relative w-full sm:w-auto flex-1 md:flex-none">
                                <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-teal-500" size={16} />
                                <select value={takamolFilter} onChange={(e) => setTakamolFilter(e.target.value)} className="w-full sm:w-52 pl-9 pr-3 py-2.5 text-sm font-black border border-teal-200 rounded-lg outline-none focus:ring-2 focus:ring-teal-500 bg-teal-50 text-teal-700 shadow-sm cursor-pointer transition-all">
                                    <option value="ALL">ALL TAKAMOL</option>
                                    <option value="LOAD-UNLOAD WORKER">LOAD-UNLOAD</option>
                                    <option value="WAREHOUSE WORKER">WAREHOUSE</option>
                                    <option value="TRANSPORT CAR WORKER">TRANSPORT CAR</option>
                                    <option value="PACKAGING WORKER">PACKAGING</option>
                                </select>
                            </div>
                        </>
                    )}

                    {activeTab === 'APPLY' && (
                        <>
                            {/* HQ Reminder Button */}
                            <button onClick={() => handleSendApplyReminder(finalApplyPassports)} disabled={isSendingWA || finalApplyPassports.length === 0} className="w-full sm:w-auto bg-indigo-500 hover:bg-indigo-600 text-white px-4 py-2.5 rounded-lg text-sm font-bold shadow-md transition flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0">
                                {isSendingWA ? <Loader2 size={16} className="animate-spin"/> : <BellRing size={16}/>} 
                                <span>WA HQ</span> Reminder
                            </button>

                            {/* 🚀 NEW: Staff WA Reminder Button */}
                            <button onClick={() => handleSendApplyStaffReminder(finalApplyPassports)} disabled={isSendingWA || finalApplyPassports.length === 0} className="w-full sm:w-auto bg-purple-600 hover:bg-purple-700 text-white px-4 py-2.5 rounded-lg text-sm font-bold shadow-md transition flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0">
                                {isSendingWA ? <Loader2 size={16} className="animate-spin"/> : <Users size={16}/>} 
                                <span>WA Staff</span> Reminder
                            </button>
                        </>
                    )}

                    {activeTab === 'ISSUED' && (
                        <button onClick={handleSendManpowerReminder} disabled={isSendingWA || issuedPassports.length === 0} className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-lg text-sm font-bold shadow-md transition flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0">
                            {isSendingWA ? <Loader2 size={16} className="animate-spin"/> : <BellRing size={16}/>} 
                            <span>Send WA Reminder</span>
                        </button>
                    )}

                    {activeTab === 'IQAMA' && (
                        <button onClick={handleSendIqamaReminder} disabled={isSendingWA || iqamaPassports.length === 0} className="w-full sm:w-auto bg-orange-500 hover:bg-orange-600 text-white px-4 py-2.5 rounded-lg text-sm font-bold shadow-md transition flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0">
                            {isSendingWA ? <Loader2 size={16} className="animate-spin"/> : <BellRing size={16}/>} 
                            <span>Send WA Reminder</span>
                        </button>
                    )}

                    <button onClick={handleDownloadPNG} disabled={isDownloading || (activeTab === 'APPLY' ? finalApplyPassports.length === 0 : activeTab === 'ISSUED' ? issuedPassports.length === 0 : iqamaPassports.length === 0)} className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-lg text-sm font-bold shadow-md transition flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0">
                        {isDownloading ? <Loader2 size={16} className="animate-spin"/> : <Download size={16}/>} 
                        <span>Download PNG</span>
                    </button>

                    <form onSubmit={activeTab === 'IQAMA' ? handleAddIqamaPassport : handleAddPassport} className="flex gap-2 w-full sm:w-auto mt-2 sm:mt-0">
                        <div className="relative w-full sm:w-48">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                            <input required type="text" placeholder={activeTab === 'IQAMA' ? "Add Old PP..." : "Passport No..."} value={searchPp} onChange={(e) => setSearchPp(e.target.value)} className="w-full pl-9 pr-3 py-2.5 text-sm font-bold border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50 uppercase placeholder:normal-case transition-all" />
                        </div>
                        <button disabled={isAdding} type="submit" className={`${activeTab === 'IQAMA' ? 'bg-red-500 hover:bg-red-600' : 'bg-blue-600 hover:bg-blue-700'} text-white px-4 py-2.5 rounded-lg text-sm font-bold shadow-md transition flex items-center justify-center gap-1 disabled:opacity-70 shrink-0`}>
                            {isAdding ? <Loader2 size={16} className="animate-spin"/> : <Plus size={16}/>} 
                            {activeTab === 'IQAMA' ? 'Old PP' : 'Add'}
                        </button>
                    </form>
                </div>
            </div>
            
            <div className="flex gap-4 md:gap-6 border-b border-gray-200 overflow-x-auto whitespace-nowrap scrollbar-hide mt-2 pb-1">
                <div onClick={() => setActiveTab('APPLY')} className={`pb-2 px-1 text-xs md:text-sm font-bold uppercase tracking-wider cursor-pointer transition-colors ${activeTab === 'APPLY' ? 'border-b-2 border-blue-600 text-blue-600' : 'text-gray-400 hover:text-gray-700'}`}>
                    Apply Sheet <span className={`ml-1 px-2 py-0.5 rounded-full text-[10px] ${activeTab === 'APPLY' ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-500'}`}>{finalApplyPassports.length}</span>
                </div>
                <div onClick={() => setActiveTab('ISSUED')} className={`pb-2 px-1 text-xs md:text-sm font-bold uppercase tracking-wider cursor-pointer transition-colors ${activeTab === 'ISSUED' ? 'border-b-2 border-blue-600 text-blue-600' : 'text-gray-400 hover:text-gray-700'}`}>
                    Issued Visas <span className={`ml-1 px-2 py-0.5 rounded-full text-[10px] ${activeTab === 'ISSUED' ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-500'}`}>{issuedPassports.length}</span>
                </div>
                <Link href="/management/dashboard/delivery-ready-pp" className="pb-2 px-1 text-xs md:text-sm font-bold uppercase tracking-wider text-emerald-600/60 hover:text-emerald-700 transition-colors cursor-pointer">
                    Delivery Ready
                </Link>
                <div onClick={() => setActiveTab('IQAMA')} className={`pb-2 px-1 text-xs md:text-sm font-bold uppercase tracking-wider cursor-pointer transition-colors ${activeTab === 'IQAMA' ? 'border-b-2 border-red-500 text-red-600' : 'text-gray-400 hover:text-gray-700'}`}>
                    Iqama Pending <span className={`ml-1 px-2 py-0.5 rounded-full text-[10px] ${activeTab === 'IQAMA' ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-500'}`}>{iqamaPassports.length}</span>
                </div>
            </div>

        </div>
      </div>

      <div className="px-4 max-w-7xl mx-auto w-full">
        {loading ? (
             <div className="flex justify-center mt-20"><Loader2 className="animate-spin text-blue-600" size={40}/></div>
        ) : (
            <>
                {activeTab === 'APPLY' && <VisaApplyTable data={finalApplyPassports} handlers={handlers} renderMedicalValidity={renderMedicalValidity} />}
                {activeTab === 'ISSUED' && <IssuedVisaTable data={issuedPassports} handlers={handlers} />}
                {activeTab === 'IQAMA' && <IqamaTable data={iqamaPassports} handlers={handlers} />}
            </>
        )}
      </div>

      <VisaReportPrint 
          reportRef={reportRef} 
          filteredAndSortedPassports={activeTab === 'APPLY' ? finalApplyPassports : activeTab === 'ISSUED' ? issuedPassports : iqamaPassports} 
          filterStatus={displayFilterStatus} 
          selectedCountry={selectedCountry} 
          renderMedicalValidity={renderMedicalValidity} 
          activeTab={activeTab}
      />
    </div>
  );
}