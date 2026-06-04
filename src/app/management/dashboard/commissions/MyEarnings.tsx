// ফাইল পাথ: src/app/management/dashboard/staff-commission/MyEarnings.tsx
"use client";

import { DollarSign, ArrowDownRight, ArrowUpRight, Calendar } from "lucide-react";

interface MyEarningsProps {
    currentUser: any;
    selectedStaffForAdmin: string | null;
    commissions: any[];
    transactions: any[];
    staffSummary: any[];
    selectedCountry: string;
    setViewMode: (mode: "MY_VIEW" | "ADMIN_VIEW") => void;
    setSelectedStaffForAdmin: (staff: string | null) => void;
}

export default function MyEarnings({
    currentUser,
    selectedStaffForAdmin,
    transactions,
    staffSummary,
    setViewMode,
    setSelectedStaffForAdmin
}: MyEarningsProps) {
    
    const cleanAdminStaff = selectedStaffForAdmin ? selectedStaffForAdmin.trim().toLowerCase() : '';
    const targetStaffSummary = staffSummary.find(s => (s.name || '').trim().toLowerCase() === cleanAdminStaff);
    const cleanAdminUsername = targetStaffSummary?.username?.trim().toLowerCase() || '';

    const displayedTransactions = (currentUser?.role === 'Admin' && selectedStaffForAdmin)
        ? transactions.filter(t => {
             const tName = (t.staff_name || '').trim().toLowerCase();
             return tName === cleanAdminStaff || (cleanAdminUsername && tName === cleanAdminUsername);
          })
        : transactions;

    // 🚀 Simplified Calcuations
    const totalAdvance = displayedTransactions.filter(t => (t.type || '').trim().toUpperCase() === 'ADVANCE').reduce((sum, t) => sum + parseFloat(t.amount || 0), 0);
    const totalAdjusted = displayedTransactions.filter(t => (t.type || '').trim().toUpperCase() === 'ADJUSTMENT').reduce((sum, t) => sum + parseFloat(t.amount || 0), 0);
    
    const currentDue = (currentUser?.role === 'Admin' && selectedStaffForAdmin && targetStaffSummary) 
        ? targetStaffSummary.advances 
        : (totalAdvance - totalAdjusted);

    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4">
            
            {currentUser?.role === 'Admin' && selectedStaffForAdmin && (
                <button onClick={() => {setSelectedStaffForAdmin(null); setViewMode("ADMIN_VIEW")}} className="mb-2 text-sm font-bold text-gray-500 hover:text-black flex items-center gap-2 transition bg-white px-4 py-2 rounded-xl shadow-sm border border-gray-200">
                    ← Back to Team Overview
                </button>
            )}

            {/* 🚀 3 Simple Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6">
                <div className="bg-blue-50 p-6 md:p-8 rounded-[2rem] border border-blue-100 shadow-sm relative overflow-hidden group transition-colors hover:border-blue-200">
                    <div className="absolute right-0 top-0 p-6 opacity-[0.05] text-blue-600 group-hover:scale-110 transition-transform"><ArrowDownRight size={80}/></div>
                    <p className="text-[10px] md:text-xs font-black text-blue-500 uppercase tracking-widest">Total Advance Taken</p>
                    <h3 className="text-3xl md:text-4xl font-black text-blue-700 mt-2 tracking-tight">{totalAdvance.toLocaleString()} <span className="text-lg md:text-xl text-blue-400">৳</span></h3>
                </div>
                
                <div className="bg-emerald-50 p-6 md:p-8 rounded-[2rem] border border-emerald-100 shadow-sm relative overflow-hidden group transition-colors hover:border-emerald-200">
                    <div className="absolute right-0 top-0 p-6 opacity-[0.05] text-emerald-600 group-hover:scale-110 transition-transform"><ArrowUpRight size={80}/></div>
                    <p className="text-[10px] md:text-xs font-black text-emerald-500 uppercase tracking-widest">Total Adjusted</p>
                    <h3 className="text-3xl md:text-4xl font-black text-emerald-700 mt-2 tracking-tight">{totalAdjusted.toLocaleString()} <span className="text-lg md:text-xl text-emerald-400">৳</span></h3>
                </div>

                <div className="bg-red-50 p-6 md:p-8 rounded-[2rem] border border-red-100 shadow-sm relative overflow-hidden group transition-colors hover:border-red-200">
                    <div className="absolute right-0 top-0 p-6 opacity-[0.05] text-red-600 group-hover:scale-110 transition-transform"><DollarSign size={80}/></div>
                    <p className="text-[10px] md:text-xs font-black text-red-500 uppercase tracking-widest">Advance Due</p>
                    <h3 className="text-4xl md:text-5xl font-black text-red-600 mt-2 tracking-tight">{currentDue.toLocaleString()} <span className="text-xl md:text-2xl text-red-400">৳</span></h3>
                </div>
            </div>

            {/* 🚀 Simple Transaction History */}
            <div className="w-full mt-8">
                <h3 className="font-black text-gray-700 uppercase mb-4 pl-1">Transaction History</h3>
                
                {/* Desktop Table View */}
                <div className="hidden md:block bg-white rounded-[2rem] border border-gray-100 overflow-hidden shadow-sm">
                    <div className="max-h-[500px] overflow-y-auto custom-scrollbar">
                        <table className="w-full text-left whitespace-nowrap">
                            <thead className="text-[9px] font-black uppercase text-gray-400 bg-gray-50 sticky top-0 z-10 border-b border-gray-100">
                                <tr>
                                    <th className="px-6 py-5">Date</th>
                                    <th className="px-6 py-5">Details</th>
                                    <th className="px-6 py-5 text-right">Amount</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50 text-sm">
                                {displayedTransactions.length === 0 ? (
                                    <tr><td colSpan={3} className="text-center text-gray-400 text-xs py-10 font-bold uppercase tracking-widest">No transactions yet.</td></tr>
                                ) : (
                                    displayedTransactions.map((t, i) => {
                                        const tType = (t.type || '').trim().toUpperCase();
                                        return (
                                        <tr key={i} className="hover:bg-gray-50/50 transition">
                                            <td className="px-6 py-5 text-[11px] font-bold text-gray-500 whitespace-nowrap flex items-center gap-1.5"><Calendar size={14}/> {t.date}</td>
                                            <td className="px-6 py-5">
                                                <span className={`text-[9px] font-black uppercase tracking-widest px-2.5 py-1 rounded-md border inline-block mb-1.5 ${tType === 'ADVANCE' ? 'bg-red-50 text-red-600 border-red-100' : tType === 'ADJUSTMENT' ? 'bg-blue-50 text-blue-600 border-blue-100' : 'bg-green-50 text-green-700 border-green-100'}`}>{tType}</span>
                                                <p className="text-[11px] text-gray-600 font-bold max-w-[400px] whitespace-normal break-words" title={t.note || "No details"}>{t.note || "No details"}</p>
                                            </td>
                                            <td className="px-6 py-5 text-right font-black text-gray-800 text-lg">{t.amount.toLocaleString()} ৳</td>
                                        </tr>
                                    )})
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Mobile Card View */}
                <div className="md:hidden space-y-3">
                     {displayedTransactions.length === 0 ? <div className="text-center text-gray-400 text-xs py-10 bg-white rounded-[1.5rem] border border-gray-100 shadow-sm font-bold uppercase tracking-widest">No transactions yet.</div> : (
                         displayedTransactions.map((t, i) => {
                             const tType = (t.type || '').trim().toUpperCase();
                             return (
                             <div key={i} className="flex flex-col p-5 bg-white rounded-[1.5rem] border border-gray-100 shadow-sm relative">
                                 <div className="flex justify-between items-start mb-2">
                                     <p className={`text-[9px] font-black tracking-widest uppercase inline-block px-2 py-1 rounded-md border ${tType === 'ADVANCE' ? 'bg-red-50 text-red-600 border-red-100' : tType === 'ADJUSTMENT' ? 'bg-blue-50 text-blue-600 border-blue-100' : 'bg-green-50 text-green-700 border-green-100'}`}>{tType}</p>
                                     <span className="font-black text-gray-800 text-xl">{t.amount.toLocaleString()} ৳</span>
                                 </div>
                                 <p className="text-[10px] font-bold text-gray-400 flex items-center gap-1.5 mb-2"><Calendar size={12}/> {t.date}</p>
                                 <p className="text-xs font-bold text-gray-600 leading-snug break-words">"{t.note || "No details"}"</p>
                             </div>
                         )})
                     )}
                </div>
            </div>
        </div>
    );
}