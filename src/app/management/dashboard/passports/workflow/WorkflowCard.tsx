import type {WorkflowPassport} from './workflow-types';
// ফাইল পাথ: src/app/management/dashboard/passports/workflow/WorkflowCard.tsx
import { derivePassportBalance } from '@/lib/finance/passport-balance';
import { visaAge, visaAgeLabel, visaAgeNeedsReview } from '@/lib/passports/visa-age';
import { CheckCircle, Clock, AlertCircle, RefreshCw, CheckCircle2, MessageCircle } from "lucide-react";
import toast from "react-hot-toast";

export const workflowColumns = [
    { key: "medical_status", label: "Medical", options: ["FIT", "UNFIT", "IN-PROGRESS", "UNDER REVIEW"] },
    { key: "takamol_ticket_status", label: "Takamol Request", options: ["LOAD-UNLOAD WORKER", "WAREHOUSE WORKER", "TRANSPORT CAR WORKER", "PACKAGING WORKER"] },
    { key: "takamol_status", label: "Takamol", options: ["LOAD-UNLOAD WORKER", "WAREHOUSE WORKER", "TRANSPORT CAR WORKER", "PACKAGING WORKER"] },
    { key: "tasheer_status", label: "Tasheer", options: ["MISSED", "DONE"] },
    { key: "police_status", label: "Police Clear", options: ["NO", "YES"] },
    { key: "fit_card_status", label: "Fit Card", options: ["NOT UPDATE", "UPDATED"] },
    { key: "visa_status", label: "Visa", options: ["DONE"] },
    { key: "bmet_training_status", label: "Manpower Request", options: ["DONE"] },
    { key: "bmet_status", label: "Manpower", options: ["COMPLETE"] },
    { key: "ticket_status", label: "Ticket", options: ["BOOKING", "ISSUE"] }
];

export const getStatusStyles = (status: string) => {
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

export const formatDisplayStatus = (status: string) => {
    if (status?.startsWith("SCHEDULED|")) return "SCHEDULED";
    if (status?.startsWith("DONE|")) return "DONE";
    if (status?.startsWith("COMPLETED|")) return "COMPLETED";
    return status || "PENDING";
};

export default function WorkflowCard({ item, canEdit, currentUser, setModalConfig, setWaModalConfig, handleDelivered, handleQuickStatusUpdate, onOpenCostModal }: {item: WorkflowPassport; canEdit: boolean; currentUser?: {name?: string; role?: string} | null; setModalConfig: (config: {isOpen: boolean; passport: WorkflowPassport; editingField: string; currentStatus: string}) => void; setWaModalConfig: (config: {isOpen: boolean; item: WorkflowPassport}) => void; handleDelivered: (id: number, name: string) => unknown; handleQuickStatusUpdate: (id: number, value: string) => unknown; onOpenCostModal: (item: WorkflowPassport) => unknown}) {

    // 🚀 Determine if current user is Mjalam securely
    const user = currentUser || JSON.parse(typeof window !== 'undefined' ? localStorage.getItem("currentUser") || "{}" : "{}");
    const isMjalam = user?.name?.toLowerCase() === 'mjalam' || false /* username exceptions removed */;

    const completedCount = workflowColumns.filter(c => {
        const val = String(item[c.key] || "").toUpperCase();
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
        <div className={`bg-surface-white rounded-2xl shadow-sm border overflow-hidden hover:shadow-lg transition-shadow duration-300 relative ${isExpiringSoon ? 'border-red-400' : showWarning ? 'border-orange-400' : isFullyCompleted ? 'border-green-400' : 'border-line-gray-200'}`}>
            {isFullyCompleted && (
                <div className="absolute top-3 right-3 bg-action-green-600 text-white text-xs print:text-[9px] px-2 py-1 rounded-md font-black uppercase shadow-md z-20 flex items-center gap-1">
                    <CheckCircle size={10}/> Processing checklist complete
                </div>
            )}

            <div className="p-5 border-b border-line-gray-200 bg-surface-gray-50">
                <h3 className="font-black text-ink-black text-lg uppercase tracking-tight">{item.name}</h3>
                <div className="flex justify-between items-end mt-1">
                    <div>
                        <p className="text-ink-blue-700 font-mono font-bold text-sm tracking-widest">🛂 {item.passport_no}</p>
                        <p className="text-xs print:text-[10px] font-bold text-ink-gray-500 uppercase mt-1 border-t border-line-gray-100 pt-1 flex items-center flex-wrap gap-x-2 gap-y-1">
                            <span>Staff: <span className="text-ink-gray-700">{item.staff}</span></span>
                            {item.ksa_status_note && <span className="border-l border-line-gray-300 pl-2">Assign: <span className="text-ink-indigo-600">{item.ksa_status_note}</span></span>}
                        </p>
                        {item.ksa_status_note && (
                            <div className="mt-2 flex items-center gap-1.5">
                                <span className="text-xs print:text-[9px] font-black text-ink-gray-600 uppercase tracking-widest">Status:</span>
                                <select
                                    value={item.ksa_status || "In Room"}
                                    onChange={(e) => handleQuickStatusUpdate(item.id, e.target.value)}
                                    className={`text-xs print:text-[9px] font-black uppercase border rounded px-1.5 py-0.5 outline-none cursor-pointer shadow-sm ${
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
                            </div>
                        )}
                    </div>

                    <div className="text-right border-l border-line-gray-200 pl-3 flex flex-col justify-center">
                        {item.visa_status === 'DONE' && item.status !== 'Delivered' && (
                            <p className="text-xs print:text-[10px] font-black text-ink-indigo-600 uppercase tracking-widest mb-2">📅 {visaAgeLabel(age)}{visaAgeNeedsReview(age) ? ' · Check actual expiry' : ''}</p>
                        )}
                        <button
                            onClick={() => onOpenCostModal(item)}
                            className="text-xs print:text-[10px] font-black text-ink-indigo-700 bg-surface-indigo-50 border border-line-indigo-200 hover:bg-surface-indigo-100 py-1 px-2 rounded mb-1.5 transition active:scale-95 shadow-sm uppercase tracking-widest"
                        >
                            💰 Cost
                        </button>

                        <p className="text-xs print:text-[10px] font-black text-ink-emerald-700 uppercase tracking-widest">💰 Paid: {paidAmount === null ? '—' : paidAmount.toLocaleString('en-US')} ৳</p>
                        <p className={`text-xs print:text-[10px] font-black uppercase tracking-widest mt-0.5 ${balance.receivable !== null && balance.receivable > 0 ? 'text-ink-red-500' : 'text-ink-gray-600'}`}>Due: {balance.receivable === null ? '—' : balance.receivable.toLocaleString('en-US')} ৳</p>
                    </div>
                </div>
            </div>

            <div role="progressbar" aria-label="Pre-departure processing checklist" aria-valuenow={completedCount} aria-valuemin={0} aria-valuemax={workflowColumns.length} aria-valuetext={`${completedCount} of ${workflowColumns.length} processing steps`} className="h-1.5 w-full bg-surface-gray-200">
                <div className={`h-full transition-all duration-500 ${isFullyCompleted ? 'bg-green-500' : 'bg-blue-500'}`} style={{ width: `${progressPercentage}%` }}></div>
            </div>

            <div className="p-5 grid grid-cols-2 gap-3">
                {workflowColumns.map((col, i) => {
                    let styles = getStatusStyles(String(item[col.key] || ""));

                    if (col.key === 'visa_status' && item.visa_status === 'DONE') {
                        if (isExpiringSoon) styles = { bg: "bg-red-500", border: "border-red-600", text: "text-white", icon: <AlertCircle size={14} className="animate-pulse" /> };
                        else if (showWarning) styles = { bg: "bg-orange-500", border: "border-orange-600", text: "text-white", icon: <AlertCircle size={14} className="animate-pulse" /> };
                    }

                    // 🚀 Permission checking logic
                    let hasPermission = false;
                    if (col.key === 'fit_card_status') {
                        hasPermission = currentUser?.role === 'Admin';
                    } else {
                        hasPermission = canEdit || col.key === 'bmet_training_status';
                    }

                    if (isMjalam) {
                        hasPermission = col.key === 'fit_card_status';
                    }

                    const currentVal = String(item[col.key] || "").toUpperCase();
                    const isLocked = currentVal !== "" &&
                                     currentVal !== "PENDING" &&
                                     currentVal !== "NOT UPDATE" &&
                                     currentVal !== "BOOKING" &&
                                     currentVal !== "IN-PROGRESS" &&
                                     currentVal !== "UNDER REVIEW";

                    if (isLocked) {
                        hasPermission = false;
                    }

                    // 🚀 NEW LOGIC: Block "Takamol" eval tab if "Takamol Request" is not submitted
                    let isTakamolBlocked = false;
                    if (col.key === 'takamol_status') {
                        const ticketStatus = (item.takamol_ticket_status || "").trim().toUpperCase();
                        if (!ticketStatus || ticketStatus === "PENDING" || ticketStatus === "NULL" || ticketStatus === "NOT UPDATE") {
                            isTakamolBlocked = true;
                            hasPermission = false;
                        }
                    }

                    // 🚀 Style Generator
                    let btnClasses = `w-full py-2.5 px-2 rounded-xl text-xs print:text-[10px] font-black uppercase transition-all border flex items-center justify-between ${styles.bg} ${styles.border} ${styles.text} `;

                    if (hasPermission && !isTakamolBlocked) {
                        btnClasses += 'hover:brightness-95 active:scale-95 cursor-pointer hover:border-black';
                    } else if (isTakamolBlocked) {
                        // Looks disabled but remains clickable to trigger the error toast
                        btnClasses += 'opacity-70 grayscale-[30%] cursor-pointer hover:border-red-400';
                    } else {
                        btnClasses += 'opacity-70 grayscale-[30%] cursor-not-allowed';
                    }

                    return (
                        <div key={i} className="flex flex-col gap-1.5 relative group">
                            <div className="flex justify-between items-center pr-1">
                                <span className={`text-xs print:text-[10px] uppercase font-black tracking-wider pl-1 ${col.key === 'bmet_training_status' || col.key === 'takamol_ticket_status' ? 'text-ink-purple-600' : 'text-ink-gray-500'}`}>{col.label}</span>
                            </div>

                            {/* 🚀 Click Handler strictly checks blocking first */}
                            <button
                                onClick={(e) => {
                                    e.preventDefault();
                                    if (isTakamolBlocked) {
                                        toast.error("লকড! প্রথমে 'Takamol Request' সাবমিট করুন।", { id: `tk-err-${item.id}` });
                                        return;
                                    }
                                    if (!hasPermission) {
                                        toast.error("আপনার এই অপশনটি আপডেট করার পারমিশন নেই।", { id: `perm-err-${item.id}` });
                                        return;
                                    }
                                    setModalConfig({ isOpen: true, passport: item, editingField: col.key, currentStatus: String(item[col.key] || "") });
                                }}
                                className={btnClasses}
                            >
                                <span className="truncate pr-1">{formatDisplayStatus(String(item[col.key] || ""))}</span>
                                {styles.icon}
                            </button>
                        </div>
                    )
                })}
            </div>

            {item.visa_status === 'DONE' && (
                <div className="px-5 pb-5 pt-0 flex gap-2">
                    <button onClick={() => setWaModalConfig({isOpen: true, item})} className="flex-1 bg-surface-orange-50 hover:bg-surface-orange-100 text-ink-orange-700 border border-line-orange-200 py-3 rounded-xl text-xs print:text-[10px] font-black uppercase tracking-widest transition flex justify-center items-center gap-1.5 shadow-sm active:scale-95 cursor-pointer">
                        <MessageCircle size={14}/> Send Alert
                    </button>
                    {item.status !== 'Delivered' ? (
                        <button onClick={() => handleDelivered(item.id, item.name)} className="flex-1 bg-gray-800 hover:bg-black text-white py-3 rounded-xl text-xs print:text-[10px] font-black uppercase tracking-widest transition shadow-md flex justify-center items-center gap-1.5 active:scale-95 cursor-pointer">
                            <CheckCircle2 size={14}/> Delivered
                        </button>
                    ) : (
                        <div className="flex-1 bg-surface-emerald-50 text-ink-emerald-700 border border-line-emerald-200 py-3 rounded-xl text-xs print:text-[10px] font-black uppercase tracking-widest flex justify-center items-center gap-1.5 shadow-sm cursor-not-allowed">
                            📦 {item.category || "Complete"} (Delivered)
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
