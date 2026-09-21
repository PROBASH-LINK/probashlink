// ফাইল পাথ: src/app/management/dashboard/passports/workflow/WorkflowCard.tsx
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

export const formatDisplayStatus = (status: string) => {
    if (status?.startsWith("SCHEDULED|")) return "SCHEDULED";
    if (status?.startsWith("DONE|")) return "DONE"; 
    if (status?.startsWith("COMPLETED|")) return "COMPLETED"; 
    return status || "PENDING";
};

export default function WorkflowCard({ item, canEdit, currentUser, setModalConfig, setWaModalConfig, handleDelivered, handleQuickStatusUpdate, onOpenCostModal }: any) {
    
    // 🚀 Determine if current user is Mjalam securely
    const user = currentUser || JSON.parse(typeof window !== 'undefined' ? localStorage.getItem("currentUser") || "{}" : "{}");
    const isMjalam = user?.name?.toLowerCase() === 'mjalam' || user?.username?.toLowerCase() === 'mjalam';
    
    const completedCount = workflowColumns.filter(c => {
        const val = item[c.key]?.toUpperCase() || "";
        return val.startsWith("PASSED") || val.startsWith("DONE") || val.startsWith("COMPLETED") || ["FIT", "YES", "UPDATED", "COMPLETE", "ISSUE", "LOAD-UNLOAD WORKER", "WAREHOUSE WORKER", "TRANSPORT CAR WORKER", "PACKAGING WORKER"].includes(val);
    }).length;
    
    const progressPercentage = (completedCount / workflowColumns.length) * 100;
    const isFullyCompleted = progressPercentage === 100;

    const paidAmount = (item.amount || 0) - (item.due || 0);
    let daysPassed = 0;
    if (item.visa_issued_date) daysPassed = Math.floor(Math.abs(Date.now() - new Date(item.visa_issued_date).getTime()) / (1000 * 60 * 60 * 24));
    
    const showWarning = item.visa_status === 'DONE' && item.status !== 'Delivered' && daysPassed >= 3 && paidAmount < 50000;
    const isExpiringSoon = item.visa_status === 'DONE' && item.status !== 'Delivered' && daysPassed >= 75;

    return (
        <div className={`bg-white rounded-2xl shadow-sm border overflow-hidden hover:shadow-lg transition-shadow duration-300 relative ${isExpiringSoon ? 'border-red-400' : showWarning ? 'border-orange-400' : isFullyCompleted ? 'border-green-400' : 'border-gray-200'}`}>
            {isFullyCompleted && (
                <div className="absolute top-3 right-3 bg-green-600 text-white text-[9px] px-2 py-1 rounded-md font-black uppercase shadow-md z-20 flex items-center gap-1">
                    <CheckCircle size={10}/> 100% Done
                </div>
            )}

            <div className="p-5 border-b border-gray-200 bg-gray-50">
                <h3 className="font-black text-black text-lg uppercase tracking-tight">{item.name}</h3>
                <div className="flex justify-between items-end mt-1">
                    <div>
                        <p className="text-blue-700 font-mono font-bold text-sm tracking-widest">🛂 {item.passport_no}</p>
                        <p className="text-[10px] font-bold text-gray-500 uppercase mt-1 border-t border-gray-100 pt-1 flex items-center flex-wrap gap-x-2 gap-y-1">
                            <span>Staff: <span className="text-gray-700">{item.staff}</span></span>
                            {item.ksa_status_note && <span className="border-l border-gray-300 pl-2">Assign: <span className="text-indigo-600">{item.ksa_status_note}</span></span>}
                        </p>
                        {item.ksa_status_note && (
                            <div className="mt-2 flex items-center gap-1.5">
                                <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Status:</span>
                                <select 
                                    value={item.ksa_status || "In Room"}
                                    onChange={(e) => handleQuickStatusUpdate(item.id, e.target.value)}
                                    className={`text-[9px] font-black uppercase border rounded px-1.5 py-0.5 outline-none cursor-pointer shadow-sm ${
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
                            </div>
                        )}
                    </div>
                    
                    <div className="text-right border-l border-gray-200 pl-3 flex flex-col justify-center">
                        {item.visa_issued_date && item.visa_status === 'DONE' && item.status !== 'Delivered' && (
                            <p className="text-[10px] font-black text-indigo-600 uppercase tracking-widest mb-2">📅 Passed: {daysPassed} Days</p>
                        )}
                        <button 
                            onClick={() => onOpenCostModal(item)}
                            className="text-[10px] font-black text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 py-1 px-2 rounded mb-1.5 transition active:scale-95 shadow-sm uppercase tracking-widest"
                        >
                            💰 Cost
                        </button>

                        <p className="text-[10px] font-black text-emerald-600 uppercase tracking-widest">💰 Paid: {paidAmount} ৳</p>
                        <p className={`text-[10px] font-black uppercase tracking-widest mt-0.5 ${item.due > 0 ? 'text-red-500' : 'text-gray-400'}`}>Due: {item.due} ৳</p>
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

                    const currentVal = (item[col.key] || "").toUpperCase();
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
                    let btnClasses = `w-full py-2.5 px-2 rounded-xl text-[10px] font-black uppercase transition-all border flex items-center justify-between ${styles.bg} ${styles.border} ${styles.text} `;
                    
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
                                <span className={`text-[10px] uppercase font-black tracking-wider pl-1 ${col.key === 'bmet_training_status' || col.key === 'takamol_ticket_status' ? 'text-purple-600' : 'text-gray-500'}`}>{col.label}</span>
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
                                    setModalConfig({ isOpen: true, passport: item, editingField: col.key, currentStatus: item[col.key] });
                                }}
                                className={btnClasses}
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
                    <button onClick={() => setWaModalConfig({isOpen: true, item})} className="flex-1 bg-orange-50 hover:bg-orange-100 text-orange-600 border border-orange-200 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition flex justify-center items-center gap-1.5 shadow-sm active:scale-95 cursor-pointer">
                        <MessageCircle size={14}/> Send Alert
                    </button>
                    {item.status !== 'Delivered' ? (
                        <button onClick={() => handleDelivered(item.id, item.name)} className="flex-1 bg-gray-800 hover:bg-black text-white py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition shadow-md flex justify-center items-center gap-1.5 active:scale-95 cursor-pointer">
                            <CheckCircle2 size={14}/> Delivered
                        </button>
                    ) : (
                        <div className="flex-1 bg-emerald-50 text-emerald-600 border border-emerald-200 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest flex justify-center items-center gap-1.5 shadow-sm cursor-not-allowed">
                            📦 {item.category || "Complete"} (Delivered)
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}