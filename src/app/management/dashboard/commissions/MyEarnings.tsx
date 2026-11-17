// ফাইল পাথ: src/app/management/dashboard/staff-commission/MyEarnings.tsx
"use client";

import { DollarSign, ArrowDownRight, ArrowUpRight, Calendar } from "lucide-react";

import type {CommissionUser,CommissionRow,CommissionStaff} from './types';
interface MyEarningsProps {
    currentUser: CommissionUser;
    selectedStaffForAdmin: string | null;
    commissions: CommissionRow[];
    transactions: {staff_name?:string|null;type?:string|null;amount:string|number;date?:string|null;note?:string|null}[];
    staffSummary: CommissionStaff[];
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
    const totalAdvance = displayedTransactions.filter(t => (t.type || '').trim().toUpperCase() === 'ADVANCE').reduce((sum, t) => sum + parseFloat(String(t.amount || 0)), 0);
    const totalAdjusted = displayedTransactions.filter(t => (t.type || '').trim().toUpperCase() === 'ADJUSTMENT').reduce((sum, t) => sum + parseFloat(String(t.amount || 0)), 0);

    const currentDue = (currentUser?.role === 'Admin' && selectedStaffForAdmin && targetStaffSummary)
        ? targetStaffSummary.advances
        : (totalAdvance - totalAdjusted);

    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4">

            {currentUser?.role === 'Admin' && selectedStaffForAdmin && (
                <button onClick={() => {setSelectedStaffForAdmin(null); setViewMode("ADMIN_VIEW")}} className="mb-2 text-sm font-bold text-ink-gray-500 hover:text-ink-black flex items-center gap-2 transition bg-surface-white px-4 py-2 rounded-xl shadow-sm border border-line-gray-200">
                    ← Back to Team Overview
                </button>
            )}

            {/* 🚀 3 Simple Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6">
                <div className="bg-surface-blue-50 p-6 md:p-8 rounded-[2rem] border border-line-blue-100 shadow-sm relative overflow-hidden group transition-colors hover:border-line-blue-200">
                    <div className="absolute right-0 top-0 p-6 opacity-[0.05] text-ink-blue-700 group-hover:scale-110 transition-transform"><ArrowDownRight size={80}/></div>
                    <p className="text-xs print:text-[10px] md:text-xs font-black text-ink-blue-700 uppercase tracking-widest">Total Advance Taken</p>
                    <h3 className="text-3xl md:text-4xl font-black text-ink-blue-700 mt-2 tracking-tight">{totalAdvance.toLocaleString()} <span className="text-lg md:text-xl text-ink-blue-700">৳</span></h3>
                </div>

                <div className="bg-surface-emerald-50 p-6 md:p-8 rounded-[2rem] border border-line-emerald-100 shadow-sm relative overflow-hidden group transition-colors hover:border-line-emerald-200">
                    <div className="absolute right-0 top-0 p-6 opacity-[0.05] text-ink-emerald-700 group-hover:scale-110 transition-transform"><ArrowUpRight size={80}/></div>
                    <p className="text-xs print:text-[10px] md:text-xs font-black text-ink-emerald-700 uppercase tracking-widest">Total Adjusted</p>
                    <h3 className="text-3xl md:text-4xl font-black text-ink-emerald-700 mt-2 tracking-tight">{totalAdjusted.toLocaleString()} <span className="text-lg md:text-xl text-ink-emerald-700">৳</span></h3>
                </div>

                <div className="bg-surface-red-50 p-6 md:p-8 rounded-[2rem] border border-line-red-100 shadow-sm relative overflow-hidden group transition-colors hover:border-line-red-200">
                    <div className="absolute right-0 top-0 p-6 opacity-[0.05] text-ink-red-700 group-hover:scale-110 transition-transform"><DollarSign size={80}/></div>
                    <p className="text-xs print:text-[10px] md:text-xs font-black text-ink-red-700 uppercase tracking-widest">Advance Due</p>
                    <h3 className="text-4xl md:text-5xl font-black text-ink-red-700 mt-2 tracking-tight">{currentDue.toLocaleString()} <span className="text-xl md:text-2xl text-ink-red-700">৳</span></h3>
                </div>
            </div>

            {/* 🚀 Simple Transaction History */}
            <div className="w-full mt-8">
                <h3 className="font-black text-ink-gray-700 uppercase mb-4 pl-1">Transaction History</h3>

                {/* Desktop Table View */}
                <div className="hidden md:block bg-surface-white rounded-[2rem] border border-line-gray-100 overflow-hidden shadow-sm">
                    <div className="max-h-[500px] overflow-y-auto custom-scrollbar">
                        <table className="w-full text-left whitespace-nowrap">
                            <thead className="text-xs print:text-[9px] font-black uppercase text-ink-gray-600 bg-surface-gray-50 sticky top-0 z-10 border-b border-line-gray-100">
                                <tr>
                                    <th className="px-6 py-5">Date</th>
                                    <th className="px-6 py-5">Details</th>
                                    <th className="px-6 py-5 text-right">Amount</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-line-gray-50 text-sm">
                                {displayedTransactions.length === 0 ? (
                                    <tr><td colSpan={3} className="text-center text-ink-gray-600 text-xs py-10 font-bold uppercase tracking-widest">No transactions yet.</td></tr>
                                ) : (
                                    displayedTransactions.map((t, i) => {
                                        const tType = (t.type || '').trim().toUpperCase();
                                        return (
                                        <tr key={i} className="hover:bg-surface-gray-50/50 transition">
                                            <td className="px-6 py-5 text-xs print:text-[11px] font-bold text-ink-gray-500 whitespace-nowrap flex items-center gap-1.5"><Calendar size={14}/> {t.date}</td>
                                            <td className="px-6 py-5">
                                                <span className={`text-xs print:text-[9px] font-black uppercase tracking-widest px-2.5 py-1 rounded-md border inline-block mb-1.5 ${tType === 'ADVANCE' ? 'bg-surface-red-50 text-ink-red-600 border-line-red-100' : tType === 'ADJUSTMENT' ? 'bg-surface-blue-50 text-ink-blue-600 border-line-blue-100' : 'bg-surface-green-50 text-ink-green-700 border-line-green-100'}`}>{tType}</span>
                                                <p className="text-xs print:text-[11px] text-ink-gray-600 font-bold max-w-[400px] whitespace-normal break-words" title={t.note || "No details"}>{t.note || "No details"}</p>
                                            </td>
                                            <td className="px-6 py-5 text-right font-black text-ink-gray-800 text-lg">{t.amount.toLocaleString()} ৳</td>
                                        </tr>
                                    )})
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Mobile Card View */}
                <div className="md:hidden space-y-3">
                     {displayedTransactions.length === 0 ? <div className="text-center text-ink-gray-600 text-xs py-10 bg-surface-white rounded-[1.5rem] border border-line-gray-100 shadow-sm font-bold uppercase tracking-widest">No transactions yet.</div> : (
                         displayedTransactions.map((t, i) => {
                             const tType = (t.type || '').trim().toUpperCase();
                             return (
                             <div key={i} className="flex flex-col p-5 bg-surface-white rounded-[1.5rem] border border-line-gray-100 shadow-sm relative">
                                 <div className="flex justify-between items-start mb-2">
                                     <p className={`text-xs print:text-[9px] font-black tracking-widest uppercase inline-block px-2 py-1 rounded-md border ${tType === 'ADVANCE' ? 'bg-surface-red-50 text-ink-red-600 border-line-red-100' : tType === 'ADJUSTMENT' ? 'bg-surface-blue-50 text-ink-blue-600 border-line-blue-100' : 'bg-surface-green-50 text-ink-green-700 border-line-green-100'}`}>{tType}</p>
                                     <span className="font-black text-ink-gray-800 text-xl">{t.amount.toLocaleString()} ৳</span>
                                 </div>
                                 <p className="text-xs print:text-[10px] font-bold text-ink-gray-600 flex items-center gap-1.5 mb-2"><Calendar size={12}/> {t.date}</p>
                                 <p className="text-xs font-bold text-ink-gray-600 leading-snug break-words">&quot;{t.note || "No details"}&quot;</p>
                             </div>
                         )})
                     )}
                </div>
            </div>
        </div>
    );
}
