"use client";
import {workflowSource, type WorkflowPassport} from '@/app/management/dashboard/passports/workflow/workflow-types';
import {useCompanyAdminRuntime} from '@/components/company-admin/CompanyAdminRuntime';
import CompanyWorkflow from '@/components/company-admin/CompanyWorkflow';
import PassportTrackingPanel from './PassportTrackingPanel';
import {useStaffPageLanguage} from '@/components/staff-dashboard/StaffRuntime';

import { derivePassportBalance } from '@/lib/finance/passport-balance';
import { visaAge, visaAgeLabel, visaAgeNeedsReview } from '@/lib/passports/visa-age';
import WorkflowModal from "@/app/management/dashboard/passports/workflow/WorkflowModal";
import { Search, Loader2, RefreshCw, CheckCircle, Clock, AlertCircle, CheckCircle2, Download, Wallet, X } from "lucide-react";
import toast from "react-hot-toast";
import { Toaster } from "@/components/theme/ThemedToaster";
import { supabase } from "@/lib/supabase";
import type { useWorkflowPageLogic } from "@/app/management/dashboard/passports/workflow/useWorkflowPageLogic";
import WorkflowReport from "@/app/management/dashboard/passports/workflow/WorkflowReport";

const ITEMS_PER_PAGE = 21;

const workflowColumns = [
  { key: "medical_status" as const, label: "Medical", options: ["FIT", "UNFIT", "IN-PROGRESS", "UNDER REVIEW"] },
  { key: "takamol_ticket_status" as const, label: "Takamol Request", options: ["LOAD-UNLOAD WORKER", "WAREHOUSE WORKER", "TRANSPORT CAR WORKER", "PACKAGING WORKER"] },
  { key: "takamol_status" as const, label: "Takamol", options: ["LOAD-UNLOAD WORKER", "WAREHOUSE WORKER", "TRANSPORT CAR WORKER", "PACKAGING WORKER"] },
  { key: "tasheer_status" as const, label: "Tasheer", options: ["MISSED", "DONE"] },
  { key: "police_status" as const, label: "Police Clear", options: ["NO", "YES"] },
  { key: "fit_card_status" as const, label: "Fit Card", options: ["NOT UPDATE", "UPDATED"] },
  { key: "visa_status" as const, label: "Visa", options: ["DONE"] },
  { key: "bmet_training_status" as const, label: "Manpower Request", options: ["DONE"] },
  { key: "bmet_status" as const, label: "Manpower", options: ["COMPLETE"] },
  { key: "ticket_status" as const, label: "Ticket", options: ["BOOKING", "ISSUE"] },
];

const getStatusStyles = (status: string) => {
  if (!status || status === "Pending") return { bg: "bg-surface-gray-100", border: "border-line-gray-200", text: "text-ink-gray-500", icon: <Clock size={14} className="opacity-50" /> };
  const s = status.toUpperCase();
  if (s.startsWith("SCHEDULED|")) return { bg: "bg-surface-blue-100", border: "border-line-blue-300", text: "text-ink-blue-800", icon: <Clock size={14} className="animate-pulse" /> };
  if (s.startsWith("PASSED") || s.startsWith("DONE") || s.startsWith("COMPLETED") || ["FIT", "YES", "UPDATED", "COMPLETE", "ISSUE", "LOAD-UNLOAD WORKER", "WAREHOUSE WORKER", "TRANSPORT CAR WORKER", "PACKAGING WORKER"].includes(s)) {
      return { bg: "bg-surface-green-100", border: "border-line-green-300", text: "text-ink-green-800", icon: <CheckCircle size={14} /> };
  }
  if (["UNFIT", "FAILED", "MISSED", "NO", "NOT UPDATE"].includes(s)) {
      return { bg: "bg-surface-red-100", border: "border-line-red-300", text: "text-ink-red-700", icon: <AlertCircle size={14} /> };
  }
  if (["BOOKING", "PROCESSING", "IN-PROGRESS", "UNDER REVIEW"].includes(s)) {
      return { bg: "bg-surface-yellow-100", border: "border-line-yellow-300", text: "text-ink-yellow-800", icon: <RefreshCw size={14} className="animate-spin-slow" /> };
  }
  return { bg: "bg-surface-gray-100", border: "border-line-gray-300", text: "text-ink-black", icon: <span className="text-xs print:text-[10px]">●</span> };
};

const formatDisplayStatus = (status: string) => {
    if (status?.startsWith("SCHEDULED|")) return "SCHEDULED";
    if (status?.startsWith("DONE|")) return "DONE";
    if (status?.startsWith("COMPLETED|")) return "COMPLETED";
    return status || "PENDING";
};

const renderStayInDays = (item: {ksa_status?:string|null;in_room_date?:string|null;in_work_date?:string|null}) => {
    if (item.ksa_status === 'In Room' && item.in_room_date) {
        const start = new Date(item.in_room_date);
        const today = new Date();
        const days = Math.floor((Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) - Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())) / 86400000);
        return <span className="text-xs print:text-[9px] font-black text-ink-blue-700 bg-surface-blue-50 px-1.5 py-0.5 rounded border border-line-blue-200">{days > 0 ? days : 0} Days</span>;
    }
    if (item.ksa_status === 'In Work' && item.in_work_date) {
        const start = new Date(item.in_work_date);
        const today = new Date();
        const days = Math.floor((Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) - Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())) / 86400000);
        return <span className="text-xs print:text-[9px] font-black text-ink-green-700 bg-surface-green-50 px-1.5 py-0.5 rounded border border-line-green-200">{days > 0 ? days : 0} Days</span>;
    }
    return null;
};

import type {OperationsAdapter} from '@/lib/companies/srp-operations';
export default function WorkflowView({model,readOnly=false,error,onRetry,brand,workspace,policeStatus}:{model:ReturnType<typeof useWorkflowPageLogic>;readOnly?:boolean;error?:string;onRetry?:()=>void;brand?:{name:string;license:string;affiliation?:string;logo?:string};workspace?:OperationsAdapter;policeStatus?:(item:WorkflowPassport)=>React.ReactNode}) {
  const companyAdmin=useCompanyAdminRuntime();
  const trackingLanguage=useStaffPageLanguage('en');
  if(companyAdmin?.profile.role==='Admin')return <CompanyWorkflow model={model} policeStatus={policeStatus} readOnly={readOnly} error={error} onRetry={onRetry} workspace={workspace}/>;
  const {states,setters,handlers}=model;
  const {
      currentUser, loading, searchTerm, selectedStaff, staffList, issuedFilter,
      page, totalCount, canEdit, modalConfig, displayPassports, selectedCountry, isDownloading, reportRef,
      costModalConfig, jobCost, otherCost, savingCost
  } = states;
  const { setSearchTerm, setSelectedStaff, setIssuedFilter, setPage, setModalConfig, setCostModalConfig, setJobCost, setOtherCost } = setters;
  const { handleDelivered, handleUpdateOptimistic, handleQuickStatusUpdate, handleDownloadPNG, handleOpenCostModal, handleSaveCosting } = handlers;

  return (
    <div className="w-full flex flex-col min-h-screen bg-surface-gray-50 pb-20 font-sans text-ink-black tracking-wide">
      <Toaster position="top-center" />

      <div className="bg-surface-white shadow-sm border-b sticky top-0 z-30 px-6 py-5">
        <div className="max-w-[1400px] mx-auto flex flex-col lg:flex-row justify-between items-start lg:items-center gap-5">
          <div>
            <h1 className="text-2xl md:text-3xl font-black text-ink-black tracking-tight">Passport Processing <span className="text-ink-blue-700 text-xl">({selectedCountry})</span></h1>
          </div>

          <div className="w-full lg:w-auto flex flex-col sm:flex-row flex-wrap gap-3">
              <select value={issuedFilter} onChange={(e) => {setIssuedFilter(e.target.value); setPage(0);}} className="w-full sm:w-auto px-4 py-3 bg-surface-white border border-line-gray-300 rounded-xl text-sm outline-none focus:ring-2 focus:ring-black shadow-sm font-bold text-ink-gray-700 cursor-pointer">
                  <option value="ALL_PASSPORT">📋 All Passports</option>
                  <option value="ALL_VISAS">✈️ All Visas</option>
                  <option value="DUE">⚠️ Due Visas (Payment &lt; 50k)</option>
                  <option value="EXPIRE">⚠️ Review Visa Age (75+ Days)</option>
                  <option value="COMPLETE">✅ Complete (Delivered)</option>
              </select>

              <div className="relative w-full sm:w-64">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-gray-500" size={18} />
                  <input type="text" value={searchTerm} onChange={(e) => {setSearchTerm(e.target.value); setPage(0);}} placeholder="Search passports..." className="w-full border border-line-gray-300 bg-surface-gray-100 pl-12 pr-4 py-3 rounded-xl text-sm outline-none focus:ring-2 focus:ring-black focus:bg-surface-white shadow-sm font-bold text-ink-black" />
              </div>

              <button onClick={handleDownloadPNG} disabled={isDownloading || loading || Boolean(error) || displayPassports.length === 0} className="bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-3 rounded-xl text-sm font-bold shadow-md transition flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0">
                  {isDownloading ? <Loader2 size={16} className="animate-spin"/> : <Download size={16}/>} Download page PNG
              </button>
              {!loading && !error && <p className="w-full text-xs text-ink-gray-600">PNG: current page {page + 1} only · {displayPassports.length} rows · {totalCount} matched records</p>}
          </div>
        </div>
      </div>

      <div className="max-w-[1400px] mx-auto w-full px-4 mt-8">
        <div hidden={Boolean(error) || loading}>
          <PassportTrackingPanel rows={displayPassports.map(row => row[workflowSource])}
            country={selectedCountry} language={trackingLanguage} currentPage initiallyOpen={currentUser?.role === 'Staff'}/>
        </div>
        {error ? <div role="alert"><p>{error}</p><button onClick={onRetry}>Try again</button></div> : loading && displayPassports.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-ink-black"><Loader2 className="animate-spin mb-3 text-ink-blue-700" size={40} /></div>
        ) : displayPassports.length === 0 ? (
            <div className="text-center py-20 bg-surface-white rounded-3xl border border-line-gray-200 shadow-sm">
                <p className="text-ink-gray-600 font-black tracking-widest uppercase">No data found in this filter.</p>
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

                      const balance = derivePassportBalance(item);
                      const paidAmount = balance.paid;
                      const age = visaAge(item.visa_issued_date);
                      const daysPassed = age.state === 'valid' ? age.elapsedDays : null;
                      const showWarning = item.visa_status === 'DONE' && item.status !== 'Delivered' && daysPassed !== null && daysPassed >= 3 && paidAmount !== null && paidAmount < 50000;
                      const isExpiringSoon = item.visa_status === 'DONE' && item.status !== 'Delivered' && visaAgeNeedsReview(age);

                      return (
                      <div key={item.id} className={`bg-surface-white rounded-2xl shadow-sm border overflow-hidden hover:shadow-lg transition-shadow duration-300 relative ${isExpiringSoon ? 'border-red-400' : showWarning ? 'border-orange-400' : isFullyCompleted ? 'border-green-400' : 'border-line-gray-200'}`}>

                        {isFullyCompleted && (
                            <div className="absolute top-3 right-3 bg-action-green-600 text-white text-xs print:text-[9px] px-2 py-1 rounded-md font-black uppercase shadow-md z-20 flex items-center gap-1">
                                <CheckCircle size={10}/> Processing checklist complete
                            </div>
                        )}

                        <div className="p-5 border-b border-line-gray-200 bg-surface-gray-50">
                            <h3 className="font-black text-ink-black text-lg uppercase tracking-tight">{item.name}</h3>
                            <div className="flex justify-between items-end mt-1">
                                <div className="w-full">
                                    <div className="flex items-center gap-2">
                                        <p className="text-ink-blue-700 font-mono font-bold text-sm tracking-widest">🛂 {item.passport_no}</p>

                                        {item.ksa_status_note && (
                                            item.iqama_no ? (
                                                <span className="text-xs print:text-[9px] font-black bg-surface-emerald-100 text-ink-emerald-700 px-1.5 py-0.5 rounded border border-line-emerald-200 flex items-center gap-1">✅ {item.iqama_no}</span>
                                            ) : (
                                                <span className="text-xs print:text-[9px] font-black bg-surface-orange-100 text-ink-orange-700 px-1.5 py-0.5 rounded border border-line-orange-200 flex items-center gap-1">⚠️ Iqama Pending</span>
                                            )
                                        )}
                                    </div>

                                    <p className="text-xs print:text-[10px] font-black text-ink-purple-700 uppercase tracking-widest mt-1 bg-surface-purple-100/50 inline-block px-2 py-0.5 rounded border border-line-purple-200">
                                        💼 {item.category || "N/A"}
                                    </p>

                                    <p className="text-xs print:text-[10px] font-bold text-ink-gray-500 uppercase mt-1.5 border-t border-line-gray-100 pt-1.5 flex items-center flex-wrap gap-x-2 gap-y-1">
                                        <span>Staff: <span className="text-ink-gray-700">{item.staff}</span></span>
                                        <span className="border-l border-line-gray-300 pl-2 flex items-center gap-1">
                                            Assign:
                                            {/* 🚀 UPDATED: Changed SUBHAN to RASHAD in Inline Assign */}
                                            <select
                                                disabled={readOnly||!!workspace&&!canEdit}
                                                value={item.ksa_status_note || ""}
                                                onChange={async (e) => {
                                                    if(readOnly)return;
                                                    const val = e.target.value;
                                                    if(!workspace)handleUpdateOptimistic(item.id, 'ksa_status_note', val);
                                                    if(workspace){try{const record=await workspace.read('passport',item.id);await workspace.workflow(record.passport,{ksa_status_note:val});handleUpdateOptimistic(item.id,'ksa_status_note',val);}catch(e){toast.error(e instanceof Error?e.message:'Assignment was not saved.');}return;}
                                                    const { error } = await supabase.from('passport_list').update({ ksa_status_note: val }).eq('id', item.id);
                                                    if (error) {
                                                        toast.error("Failed to assign!");
                                                    } else {
                                                        toast.success("Assigned successfully!", { position: 'bottom-right', duration: 1500 });
                                                    }
                                                }}
                                                className="text-ink-indigo-600 bg-transparent outline-none cursor-pointer font-bold focus:ring-1 focus:ring-line-indigo-300 rounded px-1"
                                            >
                                                <option value="">+ Assign</option>
                                                {workspace?staffList.map(s=><option key={s} value={s}>{s}</option>):<><option value="RASHAD">RASHAD</option><option value="SANY">SANY</option><option value="SAWON">SAWON</option><option value="MEHEDI">MEHEDI</option></>}
                                            </select>
                                        </span>
                                    </p>

                                    {item.ksa_status_note && (
                                        <div className="mt-2 flex items-center gap-1.5">
                                            <span className="text-xs print:text-[9px] font-black text-ink-gray-600 uppercase tracking-widest">Status:</span>
                                            <select
                                                disabled={readOnly||!!workspace&&!canEdit}
                                                value={item.ksa_status || "In Room"}
                                                onChange={(e) => handleQuickStatusUpdate(item.id, e.target.value)}
                                                className={`text-xs print:text-[9px] font-black uppercase border rounded px-1.5 py-0.5 outline-none cursor-pointer transition shadow-sm ${
                                                    item.ksa_status === 'In Work' ? 'bg-surface-blue-100 text-ink-blue-700 border-line-blue-200' :
                                                    item.ksa_status === 'Kafela Done' ? 'bg-surface-green-100 text-ink-green-700 border-line-green-200' :
                                                    item.ksa_status === 'Settlement' ? 'bg-surface-purple-100 text-ink-purple-700 border-line-purple-200' :
                                                    'bg-surface-gray-200 text-ink-gray-600 border-line-gray-300'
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
                                </div>
                                <div className="text-right border-l border-line-gray-200 pl-3 flex flex-col justify-center items-end">
                                    {item.visa_status === 'DONE' && item.status !== 'Delivered' && (
                                        <p className="text-xs print:text-[10px] font-black text-ink-indigo-600 uppercase tracking-widest mb-1.5">📅 {visaAgeLabel(age)}{visaAgeNeedsReview(age) ? ' · Check actual expiry' : ''}</p>
                                    )}
                                    {item.ksa_status_note && (
                                        <>
                                            <button
                                                disabled={readOnly} onClick={() => handleOpenCostModal(item)}
                                                className="text-xs print:text-[10px] font-black text-ink-indigo-700 bg-surface-indigo-50 border border-line-indigo-200 hover:bg-surface-indigo-100 py-1 px-2 rounded mb-1.5 transition active:scale-95 shadow-sm uppercase tracking-widest flex items-center gap-1"
                                            >
                                                <Wallet size={12}/> Cost
                                            </button>
                                            <p className="text-xs print:text-[10px] font-black text-ink-emerald-700 uppercase tracking-widest">💰 Paid: {paidAmount === null ? '—' : paidAmount.toLocaleString('en-US')} ৳</p>
                                        </>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div role="progressbar" aria-label="Pre-departure processing checklist" aria-valuenow={completedCount} aria-valuemin={0} aria-valuemax={workflowColumns.length} aria-valuetext={`${completedCount} of ${workflowColumns.length} processing steps`} className="h-1.5 w-full bg-surface-gray-200">
                            <div className={`h-full transition-all duration-500 ${isFullyCompleted ? 'bg-green-500' : 'bg-blue-500'}`} style={{ width: `${progressPercentage}%` }}></div>
                        </div>

                        <div className="p-5 grid grid-cols-2 gap-3">
                          {workflowColumns.map((col, i) => {
                            if(col.key==='police_status'&&policeStatus)return <label key={col.key} className="flex flex-col gap-1.5"><span>{col.label}</span>{policeStatus(item)}</label>;
                            let styles = getStatusStyles(item[col.key]);

                            if (col.key === 'visa_status' && item.visa_status === 'DONE') {
                                if (isExpiringSoon) styles = { bg: "bg-red-500", border: "border-red-600", text: "text-white", icon: <AlertCircle size={14} className="animate-pulse" /> };
                                else if (showWarning) styles = { bg: "bg-orange-500", border: "border-orange-600", text: "text-white", icon: <AlertCircle size={14} className="animate-pulse" /> };
                            }

                            let hasPermission = false;
                            if (col.key === 'fit_card_status') {
                                hasPermission = currentUser?.role === 'Admin';
                            } else {
                                hasPermission = canEdit;
                            }

                            const currentVal = (item[col.key] || "").toUpperCase();
                            const isLocked = currentVal !== "" &&
                                             currentVal !== "PENDING" &&
                                             currentVal !== "NOT UPDATE" &&
                                             currentVal !== "BOOKING" &&
                                             currentVal !== "IN-PROGRESS" &&
                                             currentVal !== "UNDER REVIEW";

                            const canReopen = currentUser?.role === 'Admin' || col.key === 'visa_status' || currentVal.startsWith('SCHEDULED|') || currentVal.startsWith('FAILED') || ['MISSED', 'UNFIT', 'NO'].includes(currentVal);
                            if (isLocked && !canReopen) {
                                hasPermission = false;
                            }

                            return (
                              <div key={i} className="flex flex-col gap-1.5 relative group">
                                <div className="flex justify-between items-center pr-1">
                                    <span className={`text-xs print:text-[10px] uppercase font-black tracking-wider pl-1 ${col.key === 'bmet_training_status' || col.key === 'takamol_ticket_status' ? 'text-ink-purple-600' : 'text-ink-gray-500'}`}>{col.label}</span>
                                </div>
                                <button
                                  type="button"
                                  aria-haspopup="dialog"
                                  onClick={() => setModalConfig({ isOpen: true, passport: item, editingField: col.key, currentStatus: item[col.key] })}
                                  disabled={readOnly || !hasPermission}
                                  title={hasPermission ? `Update ${col.label}` : canEdit ? "Completed stage — contact Admin to correct it" : "View only — Admin or HR access required"}
                                  className={`w-full py-2.5 px-2 rounded-xl text-xs print:text-[10px] font-black uppercase transition-all border flex items-center justify-between ${styles.bg} ${styles.border} ${styles.text} ${hasPermission ? 'hover:brightness-95 active:scale-95 cursor-pointer hover:border-black' : 'cursor-not-allowed opacity-70 grayscale-[30%]'}`}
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
                                    <button disabled={readOnly} onClick={() => handleDelivered(item.id, item.name)} className="w-full bg-gray-800 hover:bg-black text-white py-3 rounded-xl text-xs print:text-[10px] font-black uppercase tracking-widest transition shadow-md flex justify-center items-center gap-1.5 active:scale-95">
                                        <CheckCircle2 size={14}/> Delivered
                                    </button>
                                ) : (
                                    <div className="w-full bg-surface-emerald-50 text-ink-emerald-700 border border-line-emerald-200 py-3 rounded-xl text-xs print:text-[10px] font-black uppercase tracking-widest flex justify-center items-center gap-1.5 shadow-sm">
                                        📦 {item.category || "Complete"} (Delivered)
                                    </div>
                                )}
                            </div>
                        )}

                      </div>
                    )})}
                </div>

            <div className="flex justify-between items-center bg-surface-white p-5 rounded-2xl border border-line-gray-200 shadow-sm mt-8 mb-10">
                <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="px-6 py-2.5 bg-surface-gray-100 border border-line-gray-300 rounded-xl text-sm font-black text-ink-black disabled:opacity-40 hover:bg-surface-gray-200 transition shadow-sm">Previous</button>
                <div className="text-center"><span className="text-sm font-black text-ink-black block">Page {page + 1}</span><span className="text-xs print:text-[10px] font-bold text-ink-gray-500 uppercase tracking-widest">Total: {totalCount}</span></div>
                <button disabled={loading || Boolean(error) || (page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage(p => p + 1)} className="px-8 py-2.5 bg-black text-white rounded-xl text-sm font-black disabled:opacity-40 hover:bg-gray-900 transition shadow-md">Next</button>
            </div>
          </>
        )}
      </div>

      {!readOnly && modalConfig.isOpen && (
          <WorkflowModal
              workspace={workspace}
              isOpen={modalConfig.isOpen} onClose={() => setModalConfig({...modalConfig, isOpen: false})}
              onSuccess={handleUpdateOptimistic} passport={modalConfig.passport}
              editingField={modalConfig.editingField} currentStatus={modalConfig.currentStatus}
              selectedCountry={selectedCountry} workflowColumns={workflowColumns}
          />
      )}

      {/* COST SETUP MODAL */}
      {!readOnly && costModalConfig?.isOpen && costModalConfig.item && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
              <div className="bg-surface-white w-full max-w-sm rounded-[2rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
                  <div className="bg-action-indigo-600 p-6 flex justify-between items-center text-white relative overflow-hidden">
                      <div className="absolute -right-4 -top-4 w-24 h-24 bg-white/10 rounded-full blur-xl"></div>
                      <div className="relative z-10">
                          <h3 className="font-black text-sm uppercase tracking-widest flex items-center gap-2">
                              <Wallet size={18}/> Work Costs Setup
                          </h3>
                          <p className="text-xs print:text-[10px] text-indigo-200 font-bold mt-1 uppercase tracking-wider">
                              {costModalConfig.item.name} ({selectedCountry})
                          </p>
                      </div>
                      <button onClick={() => setCostModalConfig({isOpen: false, item: null})} className="relative z-10 p-2 bg-white/10 hover:bg-white/20 rounded-full transition"><X size={18}/></button>
                  </div>

                  <form onSubmit={handleSaveCosting} className="p-7 space-y-6">
                      <div className="space-y-5">
                          <div className="relative">
                              <label className="text-xs print:text-[10px] font-black text-ink-red-700 uppercase tracking-widest mb-2 block ml-1">Cost 1 (Job Arrangement)</label>
                              <div className="relative flex items-center">
                                  <span className="absolute left-4 text-ink-red-700 font-black">৳</span>
                                  <input type="number" value={jobCost} onChange={(e) => setJobCost(e.target.value)} className="w-full border-2 border-line-red-100 py-3.5 pl-8 pr-4 rounded-2xl outline-none focus:border-red-400 focus:bg-surface-white font-black text-ink-red-700 bg-surface-red-50/50 transition-all text-lg" placeholder="0" />
                              </div>
                          </div>
                          <div className="relative">
                              <label className="text-xs print:text-[10px] font-black text-ink-orange-700 uppercase tracking-widest mb-2 block ml-1">Cost 2 (Other Misc.)</label>
                              <div className="relative flex items-center">
                                  <span className="absolute left-4 text-ink-orange-700 font-black">৳</span>
                                  <input type="number" value={otherCost} onChange={(e) => setOtherCost(e.target.value)} className="w-full border-2 border-line-orange-100 py-3.5 pl-8 pr-4 rounded-2xl outline-none focus:border-orange-400 focus:bg-surface-white font-black text-ink-orange-700 bg-surface-orange-50/50 transition-all text-lg" placeholder="0" />
                              </div>
                          </div>
                      </div>

                      <button disabled={savingCost} type="submit" className="w-full bg-action-indigo-600 hover:bg-indigo-700 disabled:bg-gray-600 text-white py-4 rounded-2xl font-black uppercase tracking-widest text-xs flex items-center justify-center gap-2 shadow-xl shadow-line-indigo-200 active:scale-95 transition-all">
                          {savingCost ? <Loader2 className="animate-spin" size={18}/> : <><CheckCircle2 size={18}/> SAVE COSTS</>}
                      </button>
                  </form>
              </div>
          </div>
      )}

      <WorkflowReport brand={brand} displayPassports={displayPassports} issuedFilter={issuedFilter} assignedFilter="ALL" selectedCountry={selectedCountry} reportRef={reportRef} page={page} totalCount={totalCount} searchTerm={searchTerm} />
    </div>
  );
}
