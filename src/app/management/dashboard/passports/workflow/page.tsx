// ফাইল পাথ: src/app/management/dashboard/passports/workflow/page.tsx
"use client";

import dynamic from "next/dynamic";
import { Search, Loader2, RefreshCw, CheckCircle, Clock, AlertCircle, CheckCircle2, MessageCircle, Download, Wallet, X, Plus } from "lucide-react";
import toast, { Toaster } from "react-hot-toast"; 
import { supabase } from "@/lib/supabase"; 
import { useWorkflowPageLogic } from "./useWorkflowPageLogic";
import WorkflowReport from "./WorkflowReport";

const WorkflowModal = dynamic(() => import('./WorkflowModal'), { ssr: false });
const ITEMS_PER_PAGE = 21; 

const workflowColumns = [
  { key: "medical_status", label: "Medical", options: ["FIT", "UNFIT", "IN-PROGRESS", "UNDER REVIEW"] }, 
  { key: "takamol_ticket_status", label: "Takamol Ticket", options: ["LOAD-UNLOAD WORKER", "WAREHOUSE WORKER", "TRANSPORT CAR WORKER", "PACKAGING WORKER"] },
  { key: "takamol_status", label: "Takamol", options: ["LOAD-UNLOAD WORKER", "WAREHOUSE WORKER", "TRANSPORT CAR WORKER", "PACKAGING WORKER"] }, 
  { key: "tasheer_status", label: "Tasheer", options: ["MISSED", "DONE"] },
  { key: "police_status", label: "Police Clear", options: ["NO", "YES"] },
  { key: "fit_card_status", label: "Fit Card", options: ["NOT UPDATE", "UPDATED"] },
  { key: "visa_status", label: "Visa", options: ["DONE"] },
  { key: "bmet_training_status", label: "Training & Finger", options: ["DONE"] }, 
  { key: "bmet_status", label: "Manpower", options: ["COMPLETE"] }, 
  { key: "ticket_status", label: "Ticket", options: ["BOOKING", "ISSUE"] },
];

const getStatusStyles = (status: string) => {
  if (!status || status === "Pending") return { bg: "bg-gray-100", border: "border-gray-200", text: "text-gray-500", icon: <Clock size={14} className="opacity-50" /> };
  const s = status.toUpperCase();
  if (s.startsWith("SCHEDULED|")) return { bg: "bg-blue-100", border: "border-blue-300", text: "text-blue-800", icon: <Clock size={14} className="animate-pulse" /> };
  if (s.startsWith("PASSED") || s.startsWith("DONE") || s.startsWith("COMPLETED") || ["FIT", "YES", "UPDATED", "COMPLETE", "ISSUE", "LOAD-UNLOAD WORKER", "WAREHOUSE WORKER", "TRANSPORT CAR WORKER", "PACKAGING WORKER"].includes(s)) {
      return { bg: "bg-green-100", border: "border-green-300", text: "text-green-800", icon: <CheckCircle size={14} /> };
  }
  if (["UNFIT", "FAILED", "MISSED", "NO", "NOT UPDATE"].includes(s)) {
      return { bg: "bg-red-100", border: "border-red-300", text: "text-red-700", icon: <AlertCircle size={14} /> };
  }
  if (["BOOKING", "PROCESSING", "IN-PROGRESS", "UNDER REVIEW"].includes(s)) {
      return { bg: "bg-yellow-100", border: "border-yellow-300", text: "text-yellow-800", icon: <RefreshCw size={14} className="animate-spin-slow" /> };
  }
  return { bg: "bg-gray-100", border: "border-gray-300", text: "text-black", icon: <span className="text-[10px]">●</span> };
};

const formatDisplayStatus = (status: string) => {
    if (status?.startsWith("SCHEDULED|")) return "SCHEDULED";
    if (status?.startsWith("DONE|")) return "DONE"; 
    if (status?.startsWith("COMPLETED|")) return "COMPLETED"; 
    return status || "PENDING";
};

const renderStayInDays = (item: any) => {
    if (item.ksa_status === 'In Room' && item.in_room_date) {
        const start = new Date(item.in_room_date);
        const today = new Date();
        const days = Math.floor((Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) - Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())) / 86400000);
        return <span className="text-[9px] font-black text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">{days > 0 ? days : 0} Days</span>;
    }
    if (item.ksa_status === 'In Work' && item.in_work_date) {
        const start = new Date(item.in_work_date);
        const today = new Date();
        const days = Math.floor((Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) - Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())) / 86400000);
        return <span className="text-[9px] font-black text-green-600 bg-green-50 px-1.5 py-0.5 rounded border border-green-200">{days > 0 ? days : 0} Days</span>;
    }
    return null;
};

export default function PassportWorkflowPage() {
  const { states, setters, handlers } = useWorkflowPageLogic();
  const { 
      currentUser, loading, searchTerm, selectedStaff, staffList, issuedFilter, assignedFilter, ksaStatusFilter, 
      page, totalCount, canEdit, modalConfig, displayPassports, selectedCountry, isDownloading, reportRef,
      costModalConfig, jobCost, otherCost, savingCost, isOldPassModalOpen, newOldPass, addingOldPass 
  } = states;
  const { setSearchTerm, setSelectedStaff, setIssuedFilter, setAssignedFilter, setKsaStatusFilter, setPage, setModalConfig, setCostModalConfig, setJobCost, setOtherCost, setIsOldPassModalOpen, setNewOldPass } = setters;
  const { handleDelivered, handleUpdateOptimistic, handleQuickStatusUpdate, handleDownloadPNG, handleOpenCostModal, handleSaveCosting, handleAddOldPassport, handleUpdateIqama } = handlers;

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-20 font-sans text-black tracking-wide">
      <Toaster position="top-center" />
      
      <div className="bg-white shadow-sm border-b sticky top-0 z-30 px-6 py-5">
        <div className="max-w-[1400px] mx-auto flex flex-col lg:flex-row justify-between items-start lg:items-center gap-5">
          <div>
            <p className="text-blue-600 text-[10px] uppercase font-black tracking-widest leading-none mb-1.5 flex items-center gap-1">
                <RefreshCw size={12}/> Workflow Tracker
            </p>
            <h1 className="text-2xl md:text-3xl font-black text-black tracking-tight">Passport Processing <span className="text-blue-600 text-xl">({selectedCountry})</span></h1>
          </div>
          
          <div className="w-full lg:w-auto flex flex-col sm:flex-row flex-wrap gap-3">
              <select value={issuedFilter} onChange={(e) => {setIssuedFilter(e.target.value); setPage(0);}} className="w-full sm:w-auto px-4 py-3 bg-white border border-gray-300 rounded-xl text-sm outline-none focus:ring-2 focus:ring-black shadow-sm font-bold text-gray-700 cursor-pointer">
                  <option value="ALL_PASSPORT">📋 All Passports</option>
                  <option value="ALL_VISAS">✈️ All Visas</option>
                  <option value="DUE">⚠️ Due Visas (Payment &lt; 50k)</option>
                  <option value="EXPIRE">🚨 Expire Visas (&gt; 75 Days)</option>
                  <option value="COMPLETE">✅ Complete (Delivered)</option>
              </select>

              <select value={assignedFilter} onChange={(e) => {setAssignedFilter(e.target.value); setPage(0);}} className="w-full sm:w-auto px-4 py-3 bg-white border border-gray-300 rounded-xl text-sm outline-none focus:ring-2 focus:ring-black shadow-sm font-bold text-gray-700 cursor-pointer">
                  <option value="ALL">👤 All Assigned</option>
                  <option value="SUBHAN">SUBHAN</option>
                  <option value="SANY">SANY</option>
                  <option value="SAWON">SAWON</option>
                  <option value="MEHEDI">MEHEDI</option>
              </select>

              <select value={ksaStatusFilter} onChange={(e) => {setKsaStatusFilter(e.target.value); setPage(0);}} className="w-full sm:w-auto px-4 py-3 bg-white border border-gray-300 rounded-xl text-sm outline-none focus:ring-2 focus:ring-black shadow-sm font-bold text-gray-700 cursor-pointer">
                  <option value="ALL_STATUS">🌍 All Status</option>
                  <option value="In Room">🏨 In Room</option>
                  <option value="In Work">👷 In Work</option>
                  <option value="Kafela Done">✅ Kafela Done</option>
                  <option value="Settlement">🤝 Settlement</option>
              </select>

              <div className="relative w-full sm:w-64">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" size={18} />
                  <input type="text" value={searchTerm} onChange={(e) => {setSearchTerm(e.target.value); setPage(0);}} placeholder="Search passports..." className="w-full border border-gray-300 bg-gray-100 pl-12 pr-4 py-3 rounded-xl text-sm outline-none focus:ring-2 focus:ring-black focus:bg-white shadow-sm font-bold text-black" />
              </div>

              <button onClick={handleDownloadPNG} disabled={isDownloading || displayPassports.length === 0} className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-3 rounded-xl text-sm font-bold shadow-md transition flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0">
                  {isDownloading ? <Loader2 size={16} className="animate-spin"/> : <Download size={16}/>} Download PNG
              </button>
              
              <button onClick={() => setIsOldPassModalOpen(true)} className="bg-slate-800 hover:bg-black text-white px-4 py-3 rounded-xl text-sm font-bold shadow-md transition flex items-center justify-center gap-1.5 shrink-0">
                  <Plus size={16}/> Add Old Passport
              </button>
          </div>
        </div>
      </div>

      <div className="max-w-[1400px] mx-auto w-full px-4 mt-8">
        {loading && displayPassports.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-black"><Loader2 className="animate-spin mb-3 text-blue-600" size={40} /></div>
        ) : displayPassports.length === 0 ? (
            <div className="text-center py-20 bg-white rounded-3xl border border-gray-200 shadow-sm">
                <p className="text-gray-400 font-black tracking-widest uppercase">No data found in this filter.</p>
            </div>
        ) : (
            <>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {displayPassports.map((item) => {
                      const completedCount = workflowColumns.filter(c => {
                          const val = item[c.key]?.toUpperCase() || "";
                          return val.startsWith("PASSED") || val.startsWith("DONE") || val.startsWith("COMPLETED") || ["FIT", "YES", "UPDATED", "COMPLETE", "ISSUE", "LOAD-UNLOAD WORKER", "WAREHOUSE WORKER", "TRANSPORT CAR WORKER", "PACKAGING WORKER"].includes(val);
                      }).length;
                      const progressPercentage = (completedCount / workflowColumns.length) * 100;
                      const isFullyCompleted = progressPercentage === 100;

                      const paidAmount = (item.amount || 0) - (item.due || 0);
                      let daysPassed = 0;
                      if (item.visa_issued_date) {
                          daysPassed = Math.floor(Math.abs(Date.now() - new Date(item.visa_issued_date).getTime()) / (1000 * 60 * 60 * 24));
                      }
                      const showWarning = item.visa_status === 'DONE' && item.status !== 'Delivered' && daysPassed >= 3 && paidAmount < 50000;
                      const isExpiringSoon = item.visa_status === 'DONE' && item.status !== 'Delivered' && daysPassed >= 75;

                      return (
                      <div key={item.id} className={`bg-white rounded-2xl shadow-sm border overflow-hidden hover:shadow-lg transition-shadow duration-300 relative ${isExpiringSoon ? 'border-red-400' : showWarning ? 'border-orange-400' : isFullyCompleted ? 'border-green-400' : 'border-gray-200'}`}>
                        
                        {isFullyCompleted && (
                            <div className="absolute top-3 right-3 bg-green-600 text-white text-[9px] px-2 py-1 rounded-md font-black uppercase shadow-md z-20 flex items-center gap-1">
                                <CheckCircle size={10}/> 100% Done
                            </div>
                        )}

                        <div className="p-5 border-b border-gray-200 bg-gray-50">
                            <h3 className="font-black text-black text-lg uppercase tracking-tight">{item.name}</h3>
                            <div className="flex justify-between items-end mt-1">
                                <div className="w-full">
                                    <div className="flex items-center gap-2">
                                        <p className="text-blue-700 font-mono font-bold text-sm tracking-widest">🛂 {item.passport_no}</p>
                                        
                                        {/* 🚀 Iqama Badge (Only if Assigned) */}
                                        {item.ksa_status_note && (
                                            item.iqama_no ? (
                                                <span className="text-[9px] font-black bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded border border-emerald-200 flex items-center gap-1">✅ {item.iqama_no}</span>
                                            ) : (
                                                <span className="text-[9px] font-black bg-orange-100 text-orange-700 px-1.5 py-0.5 rounded border border-orange-200 flex items-center gap-1">⚠️ Iqama Pending</span>
                                            )
                                        )}
                                    </div>
                                    
                                    <p className="text-[10px] font-black text-purple-700 uppercase tracking-widest mt-1 bg-purple-100/50 inline-block px-2 py-0.5 rounded border border-purple-200">
                                        💼 {item.category || "N/A"}
                                    </p>
                                    
                                    <p className="text-[10px] font-bold text-gray-500 uppercase mt-1.5 border-t border-gray-100 pt-1.5 flex items-center flex-wrap gap-x-2 gap-y-1">
                                        <span>Staff: <span className="text-gray-700">{item.staff}</span></span>
                                        {/* 🚀 Assign Dropdown (Only if Already Assigned from Ticket or Add Old Modal) */}
                                        {item.ksa_status_note && (
                                            <span className="border-l border-gray-300 pl-2 flex items-center gap-1">
                                                Assign: 
                                                <select 
                                                    value={item.ksa_status_note || ""}
                                                    onChange={async (e) => {
                                                        const val = e.target.value;
                                                        handleUpdateOptimistic(item.id, 'ksa_status_note', val);
                                                        const { error } = await supabase.from('passport_list').update({ ksa_status_note: val }).eq('id', item.id);
                                                        if (error) {
                                                            toast.error("Failed to assign!");
                                                        } else {
                                                            toast.success("Assigned successfully!", { position: 'bottom-right', duration: 1500 });
                                                        }
                                                    }}
                                                    className="text-indigo-600 bg-transparent outline-none cursor-pointer font-bold focus:ring-1 focus:ring-indigo-300 rounded px-1"
                                                >
                                                    <option value="">+ Assign</option>
                                                    <option value="SUBHAN">SUBHAN</option>
                                                    <option value="SANY">SANY</option>
                                                    <option value="SAWON">SAWON</option>
                                                    <option value="MEHEDI">MEHEDI</option>
                                                </select>
                                            </span>
                                        )}
                                    </p>
                                    
                                    {/* Status Section */}
                                    {item.ksa_status_note && (
                                        <div className="mt-2 flex items-center gap-1.5">
                                            <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Status:</span>
                                            <select 
                                                value={item.ksa_status || "In Room"}
                                                onChange={(e) => handleQuickStatusUpdate(item.id, e.target.value)}
                                                className={`text-[9px] font-black uppercase border rounded px-1.5 py-0.5 outline-none cursor-pointer transition shadow-sm ${
                                                    item.ksa_status === 'In Work' ? 'bg-blue-100 text-blue-700 border-blue-200' :
                                                    item.ksa_status === 'Kafela Done' ? 'bg-green-100 text-green-700 border-green-200' :
                                                    item.ksa_status === 'Settlement' ? 'bg-purple-100 text-purple-700 border-purple-200' :
                                                    'bg-gray-200 text-gray-600 border-gray-300'
                                                }`}
                                            >
                                                <option value="In Room">In Room</option>
                                                <option value="In Work">In Work</option>
                                                <option value="Kafela Done">Kafela Done</option>
                                                <option value="Settlement">Settlement</option>
                                            </select>

                                            {renderStayInDays(item)}
                                        </div>
                                    )}

                                    {/* 🚀 IQAMA NUMBER INPUT SECTION (Only if Assigned) */}
                                    {item.ksa_status_note && (
                                        <div className="mt-2 pt-2 border-t border-gray-100">
                                            {!item.iqama_no ? (
                                                <div className="flex items-center gap-2">
                                                    <input 
                                                        type="text" 
                                                        id={`iqama-${item.id}`}
                                                        placeholder="Enter Iqama No..." 
                                                        className="w-full max-w-[150px] border border-gray-300 bg-white text-gray-800 text-[10px] font-bold px-2 py-1 rounded outline-none focus:border-blue-500 shadow-sm"
                                                    />
                                                    <button 
                                                        onClick={() => {
                                                            const val = (document.getElementById(`iqama-${item.id}`) as HTMLInputElement)?.value;
                                                            if(val) handleUpdateIqama(item.id, val, item.ksa_status_note, item.name, item.passport_no);
                                                            else toast.error("Please enter Iqama Number!");
                                                        }}
                                                        className="bg-blue-600 hover:bg-blue-700 text-white px-2.5 py-1 rounded text-[10px] font-black transition shadow-sm"
                                                    >
                                                        Save Iqama
                                                    </button>
                                                </div>
                                            ) : (
                                                <div className="flex items-center gap-2">
                                                    <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest">💳 Iqama No:</span>
                                                    <span className="text-[11px] font-black text-emerald-700 tracking-wider">
                                                        {item.iqama_no}
                                                    </span>
                                                    <button 
                                                        onClick={() => {
                                                            const newVal = prompt("Edit Iqama Number:", item.iqama_no);
                                                            if(newVal && newVal !== item.iqama_no) {
                                                                handleUpdateIqama(item.id, newVal, item.ksa_status_note, item.name, item.passport_no);
                                                            }
                                                        }}
                                                        className="text-[9px] text-blue-500 hover:text-blue-700 underline ml-2"
                                                    >
                                                        Edit
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                                <div className="text-right border-l border-gray-200 pl-3 flex flex-col justify-center items-end">
                                    {item.visa_issued_date && item.visa_status === 'DONE' && item.status !== 'Delivered' && (
                                        <p className="text-[10px] font-black text-indigo-600 uppercase tracking-widest mb-1.5">📅 Passed: {daysPassed} Days</p>
                                    )}
                                    {/* 🚀 Cost & Paid Amount (Only if Assigned) */}
                                    {item.ksa_status_note && (
                                        <>
                                            <button 
                                                onClick={() => handleOpenCostModal(item)}
                                                className="text-[10px] font-black text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 py-1 px-2 rounded mb-1.5 transition active:scale-95 shadow-sm uppercase tracking-widest flex items-center gap-1"
                                            >
                                                <Wallet size={12}/> Cost
                                            </button>
                                            <p className="text-[10px] font-black text-emerald-600 uppercase tracking-widest">💰 Paid: {paidAmount} ৳</p>
                                        </>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="h-1.5 w-full bg-gray-200">
                            <div className={`h-full transition-all duration-500 ${isFullyCompleted ? 'bg-green-500' : 'bg-blue-500'}`} style={{ width: `${progressPercentage}%` }}></div>
                        </div>

                        <div className="p-5 grid grid-cols-2 gap-3">
                          {workflowColumns.map((col, i) => {
                            let styles = getStatusStyles(item[col.key]);
                            
                            if (col.key === 'visa_status' && item.visa_status === 'DONE') {
                                if (isExpiringSoon) styles = { bg: "bg-red-500", border: "border-red-600", text: "text-white", icon: <AlertCircle size={14} className="animate-pulse" /> };
                                else if (showWarning) styles = { bg: "bg-orange-500", border: "border-orange-600", text: "text-white", icon: <AlertCircle size={14} className="animate-pulse" /> };
                            }

                            let hasPermission = false;
                            if (col.key === 'fit_card_status') {
                                hasPermission = currentUser?.role === 'Admin' || currentUser?.username === 'Mjalam' || currentUser?.name === 'Mjalam';
                            } else {
                                hasPermission = canEdit || col.key === 'bmet_training_status';
                            }

                            return (
                              <div key={i} className="flex flex-col gap-1.5 relative group">
                                <div className="flex justify-between items-center pr-1">
                                    <span className={`text-[10px] uppercase font-black tracking-wider pl-1 ${col.key === 'bmet_training_status' ? 'text-purple-600' : 'text-gray-500'}`}>{col.label}</span>
                                </div>
                                <button 
                                  onClick={() => hasPermission && setModalConfig({ isOpen: true, passport: item, editingField: col.key, currentStatus: item[col.key] })}
                                  disabled={!hasPermission}
                                  className={`w-full py-2.5 px-2 rounded-xl text-[10px] font-black uppercase transition-all border flex items-center justify-between ${styles.bg} ${styles.border} ${styles.text} ${hasPermission ? 'hover:brightness-95 active:scale-95 cursor-pointer hover:border-black' : 'cursor-not-allowed opacity-70 grayscale-[30%]'}`}
                                >
                                  <span className="truncate pr-1">{formatDisplayStatus(item[col.key])}</span>
                                  {styles.icon}
                                </button>
                              </div>
                            )
                          })}
                        </div>

                        {item.visa_status === 'DONE' && (
                            <div className="px-5 pb-5 pt-0 flex gap-2">
                                {item.status !== 'Delivered' ? (
                                    <button onClick={() => handleDelivered(item.id, item.name)} className="w-full bg-gray-800 hover:bg-black text-white py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition shadow-md flex justify-center items-center gap-1.5 active:scale-95">
                                        <CheckCircle2 size={14}/> Delivered
                                    </button>
                                ) : (
                                    <div className="w-full bg-emerald-50 text-emerald-600 border border-emerald-200 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest flex justify-center items-center gap-1.5 shadow-sm">
                                        📦 {item.category || "Complete"} (Delivered)
                                    </div>
                                )}
                            </div>
                        )}

                      </div>
                    )})}
                </div>

            <div className="flex justify-between items-center bg-white p-5 rounded-2xl border border-gray-200 shadow-sm mt-8 mb-10">
                <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="px-6 py-2.5 bg-gray-100 border border-gray-300 rounded-xl text-sm font-black text-black disabled:opacity-40 hover:bg-gray-200 transition shadow-sm">Previous</button>
                <div className="text-center"><span className="text-sm font-black text-black block">Page {page + 1}</span><span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Total: {totalCount}</span></div>
                <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount || issuedFilter !== 'ALL_PASSPORT' || assignedFilter !== 'ALL' || ksaStatusFilter !== 'ALL_STATUS' || searchTerm !== ''} onClick={() => setPage(p => p + 1)} className="px-8 py-2.5 bg-black text-white rounded-xl text-sm font-black disabled:opacity-40 hover:bg-gray-900 transition shadow-md">Next</button>
            </div>
          </>
        )}
      </div>

      {modalConfig.isOpen && (
          <WorkflowModal 
              isOpen={modalConfig.isOpen} onClose={() => setModalConfig({...modalConfig, isOpen: false})}
              onSuccess={handleUpdateOptimistic} passport={modalConfig.passport}
              editingField={modalConfig.editingField} currentStatus={modalConfig.currentStatus}
              selectedCountry={selectedCountry} workflowColumns={workflowColumns} 
          />
      )}

      {/* 🚀 COST SETUP MODAL */}
      {costModalConfig?.isOpen && costModalConfig.item && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
              <div className="bg-white w-full max-w-sm rounded-[2rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
                  <div className="bg-indigo-600 p-6 flex justify-between items-center text-white relative overflow-hidden">
                      <div className="absolute -right-4 -top-4 w-24 h-24 bg-white/10 rounded-full blur-xl"></div>
                      <div className="relative z-10">
                          <h3 className="font-black text-sm uppercase tracking-widest flex items-center gap-2">
                              <Wallet size={18}/> Work Costs Setup
                          </h3>
                          <p className="text-[10px] text-indigo-200 font-bold mt-1 uppercase tracking-wider">
                              {costModalConfig.item.name} ({selectedCountry})
                          </p>
                      </div>
                      <button onClick={() => setCostModalConfig({isOpen: false, item: null})} className="relative z-10 p-2 bg-white/10 hover:bg-white/20 rounded-full transition"><X size={18}/></button>
                  </div>

                  <form onSubmit={handleSaveCosting} className="p-7 space-y-6">
                      <div className="space-y-5">
                          <div className="relative">
                              <label className="text-[10px] font-black text-red-500 uppercase tracking-widest mb-2 block ml-1">Cost 1 (Job Arrangement)</label>
                              <div className="relative flex items-center">
                                  <span className="absolute left-4 text-red-400 font-black">৳</span>
                                  <input type="number" value={jobCost} onChange={(e) => setJobCost(e.target.value)} className="w-full border-2 border-red-100 py-3.5 pl-8 pr-4 rounded-2xl outline-none focus:border-red-400 focus:bg-white font-black text-red-600 bg-red-50/50 transition-all text-lg" placeholder="0" />
                              </div>
                          </div>
                          <div className="relative">
                              <label className="text-[10px] font-black text-orange-500 uppercase tracking-widest mb-2 block ml-1">Cost 2 (Other Misc.)</label>
                              <div className="relative flex items-center">
                                  <span className="absolute left-4 text-orange-400 font-black">৳</span>
                                  <input type="number" value={otherCost} onChange={(e) => setOtherCost(e.target.value)} className="w-full border-2 border-orange-100 py-3.5 pl-8 pr-4 rounded-2xl outline-none focus:border-orange-400 focus:bg-white font-black text-orange-600 bg-orange-50/50 transition-all text-lg" placeholder="0" />
                              </div>
                          </div>
                      </div>

                      <button disabled={savingCost} type="submit" className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-400 text-white py-4 rounded-2xl font-black uppercase tracking-widest text-xs flex items-center justify-center gap-2 shadow-xl shadow-indigo-200 active:scale-95 transition-all">
                          {savingCost ? <Loader2 className="animate-spin" size={18}/> : <><CheckCircle2 size={18}/> SAVE COSTS</>}
                      </button>
                  </form>
              </div>
          </div>
      )}

      {/* 🚀 OLD PASSPORT MODAL */}
      {isOldPassModalOpen && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
              <div className="bg-white w-full max-w-sm rounded-[2rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
                  <div className="bg-slate-800 p-6 flex justify-between items-center text-white">
                      <div>
                          <h3 className="font-black text-sm uppercase tracking-widest flex items-center gap-2">
                              ➕ Add Old Passport
                          </h3>
                      </div>
                      <button onClick={() => setIsOldPassModalOpen(false)} className="hover:text-red-400 transition"><X size={18}/></button>
                  </div>
                  <form onSubmit={handleAddOldPassport} className="p-7 space-y-4">
                      <div>
                          <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1 block">Candidate Name</label>
                          <input required type="text" value={newOldPass.name} onChange={e => setNewOldPass({...newOldPass, name: e.target.value})} className="w-full border-2 border-gray-200 p-3 rounded-xl outline-none focus:border-slate-500 font-bold" />
                      </div>
                      <div>
                          <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1 block">Passport No</label>
                          <input required type="text" value={newOldPass.passport_no} onChange={e => setNewOldPass({...newOldPass, passport_no: e.target.value})} className="w-full border-2 border-gray-200 p-3 rounded-xl outline-none focus:border-slate-500 font-bold uppercase" />
                      </div>
                      <div>
                          <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1 block">Staff Name</label>
                          <select required value={newOldPass.staff} onChange={e => setNewOldPass({...newOldPass, staff: e.target.value})} className="w-full border-2 border-gray-200 p-3 rounded-xl outline-none focus:border-slate-500 font-bold">
                              <option value="">Select Staff...</option>
                              {staffList.map((s: string) => <option key={s} value={s}>{s}</option>)}
                          </select>
                      </div>
                      <div>
                          <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1 block">Trade / Category</label>
                          <input type="text" value={newOldPass.category} onChange={e => setNewOldPass({...newOldPass, category: e.target.value})} className="w-full border-2 border-gray-200 p-3 rounded-xl outline-none focus:border-slate-500 font-bold" placeholder="e.g. CLEANER" />
                      </div>
                      {/* 🚀 New Assign To (Optional) Field in Old Passport Modal */}
                      <div>
                          <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1 block">Assign To (Optional)</label>
                          <select value={newOldPass.ksa_status_note} onChange={e => setNewOldPass({...newOldPass, ksa_status_note: e.target.value})} className="w-full border-2 border-gray-200 p-3 rounded-xl outline-none focus:border-slate-500 font-bold text-indigo-700">
                              <option value="">None</option>
                              <option value="SUBHAN">SUBHAN</option>
                              <option value="SANY">SANY</option>
                              <option value="SAWON">SAWON</option>
                              <option value="MEHEDI">MEHEDI</option>
                          </select>
                      </div>
                      <div className="pt-2">
                          <button disabled={addingOldPass} type="submit" className="w-full bg-slate-800 hover:bg-black text-white py-3.5 rounded-xl font-black uppercase tracking-widest text-xs flex justify-center items-center gap-2 transition disabled:opacity-50">
                              {addingOldPass ? <Loader2 size={16} className="animate-spin" /> : "Save Old Passport"}
                          </button>
                      </div>
                  </form>
              </div>
          </div>
      )}

      <WorkflowReport displayPassports={displayPassports} issuedFilter={issuedFilter} assignedFilter={assignedFilter} selectedCountry={selectedCountry} reportRef={reportRef} />
    </div>
  );
}