"use client";

import { useState } from "react";
import { Lock, Unlock, DollarSign, Briefcase, Calendar } from "lucide-react";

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
    commissions,
    transactions,
    staffSummary,
    selectedCountry,
    setViewMode,
    setSelectedStaffForAdmin
}: MyEarningsProps) {
    
    // Tab State
    const [activeTab, setActiveTab] = useState<"COMMISSIONS" | "TRANSACTIONS">("COMMISSIONS");

    // 🚀 Robust Filtering (Space & Case Insensitive)
    const cleanAdminStaff = selectedStaffForAdmin ? selectedStaffForAdmin.trim().toLowerCase() : '';

    const displayedCommissions = (currentUser?.role === 'Admin' && selectedStaffForAdmin) 
        ? commissions.filter(c => (c.staff_name || '').trim().toLowerCase() === cleanAdminStaff)
        : commissions;

    const displayedTransactions = (currentUser?.role === 'Admin' && selectedStaffForAdmin)
        ? transactions.filter(t => (t.staff_name || '').trim().toLowerCase() === cleanAdminStaff)
        : transactions;

    // Calculate Stats
    const getMyStats = () => {
        if (currentUser?.role === 'Admin' && selectedStaffForAdmin) {
            const s = staffSummary.find(staff => (staff.name || '').trim().toLowerCase() === cleanAdminStaff);
            return s ? { locked: s.locked, advances: s.advances } : { locked: 0, advances: 0 };
        }
        
        const locked = displayedCommissions.filter(c => (c.status || '').trim().toUpperCase() === 'LOCKED').reduce((sum, c) => sum + parseFloat(c.amount || 0), 0);
        
        const rawAdvances = displayedTransactions.filter(t => (t.type || '').trim().toUpperCase() === 'ADVANCE').reduce((sum, t) => sum + parseFloat(t.amount || 0), 0);
        const adjustments = displayedTransactions.filter(t => (t.type || '').trim().toUpperCase() === 'ADJUSTMENT').reduce((sum, t) => sum + parseFloat(t.amount || 0), 0);
        
        const advances = rawAdvances - adjustments;
        return { locked, advances };
    };

    const myStats = getMyStats();

    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4">
            
            {currentUser?.role === 'Admin' && selectedStaffForAdmin && (
                <button onClick={() => {setSelectedStaffForAdmin(null); setViewMode("ADMIN_VIEW")}} className="mb-2 text-sm font-bold text-gray-500 hover:text-black flex items-center gap-2 transition">
                    ← Back to Team Overview
                </button>
            )}

            {/* Mobile Responsive Stats Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 md:gap-6">
                <div className="bg-white p-6 md:p-8 rounded-[2rem] border border-gray-100 shadow-sm relative overflow-hidden group hover:border-gray-300 transition-colors">
                    <div className="absolute right-0 top-0 p-6 opacity-[0.03] group-hover:scale-110 transition-transform"><Lock size={80}/></div>
                    <p className="text-[10px] md:text-xs font-black text-gray-400 uppercase tracking-widest">Locked Potential</p>
                    <h3 className="text-4xl md:text-5xl font-black text-gray-800 mt-2 tracking-tight">{myStats.locked.toLocaleString()} <span className="text-xl md:text-2xl text-gray-400">৳</span></h3>
                </div>
                <div className="bg-red-50 p-6 md:p-8 rounded-[2rem] border border-red-100 shadow-sm relative overflow-hidden group hover:border-red-200 transition-colors">
                    <div className="absolute right-0 top-0 p-6 opacity-[0.05] text-red-600 group-hover:scale-110 transition-transform"><DollarSign size={80}/></div>
                    <p className="text-[10px] md:text-xs font-black text-red-500 uppercase tracking-widest">Advance Due</p>
                    <h3 className="text-4xl md:text-5xl font-black text-red-600 mt-2 tracking-tight">{myStats.advances.toLocaleString()} <span className="text-xl md:text-2xl text-red-400">৳</span></h3>
                </div>
            </div>

            {/* Tab Switcher */}
            <div className="flex bg-gray-200/60 p-1.5 rounded-2xl w-full max-w-md mx-auto md:mx-0 mt-6 mb-2">
                <button 
                    onClick={() => setActiveTab('COMMISSIONS')}
                    className={`flex-1 px-4 py-2.5 text-xs font-black uppercase tracking-widest rounded-xl transition-all ${activeTab === 'COMMISSIONS' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                >
                    Commissions
                </button>
                <button 
                    onClick={() => setActiveTab('TRANSACTIONS')}
                    className={`flex-1 px-4 py-2.5 text-xs font-black uppercase tracking-widest rounded-xl transition-all ${activeTab === 'TRANSACTIONS' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                >
                    Advances
                </button>
            </div>

            {/* Content Area */}
            <div className="w-full">
                
                {/* ---------------- COMMISSION LIST TAB ---------------- */}
                {activeTab === 'COMMISSIONS' && (
                    <div className="space-y-4 animate-in fade-in">
                        <div className="flex items-center justify-between mt-2">
                            <h3 className="font-black text-gray-700 uppercase">Commission History</h3>
                            <span className="text-xs font-bold bg-white px-2 py-1 rounded border text-gray-500">{displayedCommissions.length} Files</span>
                        </div>
                        
                        {/* Desktop Table View */}
                        <div className="hidden md:block bg-white rounded-[2rem] border border-gray-100 overflow-hidden shadow-sm">
                            <div className="max-h-[500px] overflow-y-auto custom-scrollbar">
                                <table className="w-full text-left whitespace-nowrap">
                                    <thead className="text-[9px] font-black uppercase text-gray-400 bg-gray-50 sticky top-0 z-10 border-b border-gray-100">
                                        <tr>
                                            <th className="px-6 py-5">Client</th>
                                            <th className="px-6 py-5">Trade Category</th>
                                            <th className="px-6 py-5 text-right">Amount</th>
                                            <th className="px-6 py-5 text-center">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-50 text-sm">
                                        {displayedCommissions.length === 0 ? (
                                            <tr><td colSpan={4} className="text-center text-gray-400 text-xs py-10 font-bold uppercase tracking-widest">No commissions found.</td></tr>
                                        ) : (
                                            displayedCommissions.map((c, i) => {
                                                const cStatus = (c.status || '').trim().toUpperCase();
                                                return (
                                                <tr key={i} className="hover:bg-gray-50/50 transition">
                                                    <td className="px-6 py-5">
                                                        <p className="font-black text-gray-800 uppercase">{c.passport_list?.name}</p>
                                                        <p className="text-[10px] text-blue-600 font-mono font-bold mt-1 tracking-wider">{c.passport_list?.passport_no}</p>
                                                    </td>
                                                    <td className="px-6 py-5">
                                                        <span className="text-[9px] font-black uppercase tracking-widest text-blue-700 bg-blue-50 px-2.5 py-1 rounded-md border border-blue-100 inline-block">{c.passport_list?.category || "N/A"}</span>
                                                    </td>
                                                    <td className="px-6 py-5 font-black text-gray-900 text-right text-base">{c.amount.toLocaleString()} ৳</td>
                                                    <td className="px-6 py-5 text-center">
                                                        {c.is_paid_to_staff ? (
                                                            <span className="text-[9px] font-black text-gray-500 bg-gray-100 px-3 py-1.5 rounded-lg border border-gray-200">PAID OUT</span>
                                                        ) : cStatus === 'LOCKED' ? (
                                                            <span className="text-[9px] font-black text-gray-500 bg-gray-100 px-3 py-1.5 rounded-lg inline-flex items-center justify-center gap-1 border border-gray-200"><Lock size={12}/> LOCKED</span>
                                                        ) : (
                                                            <span className="text-[9px] font-black text-green-700 bg-green-50 px-3 py-1.5 rounded-lg inline-flex items-center justify-center gap-1 border border-green-200"><Unlock size={12}/> UNLOCKED</span>
                                                        )}
                                                    </td>
                                                </tr>
                                            )})
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {/* Mobile Card View */}
                        <div className="md:hidden space-y-3">
                            {displayedCommissions.length === 0 ? (
                                <div className="text-center text-gray-400 text-xs py-10 bg-white rounded-2xl border font-bold tracking-widest uppercase">No commissions found.</div>
                            ) : (
                                displayedCommissions.map((c, i) => {
                                    const cStatus = (c.status || '').trim().toUpperCase();
                                    return (
                                    <div key={i} className="bg-white p-5 rounded-[1.5rem] border border-gray-100 shadow-sm relative">
                                        <div className="flex justify-between items-start mb-3 border-b border-gray-50 pb-3">
                                            <div>
                                                <h4 className="font-black text-gray-800 uppercase text-base">{c.passport_list?.name}</h4>
                                                <p className="text-[10px] text-blue-600 font-mono font-bold mt-1 tracking-wider">{c.passport_list?.passport_no}</p>
                                            </div>
                                            <span className="font-black text-xl text-gray-800">{c.amount.toLocaleString()} ৳</span>
                                        </div>
                                        <div className="flex flex-wrap gap-2 mb-4">
                                            <span className="text-[9px] font-black text-blue-700 bg-blue-50 border border-blue-100 px-2 py-1 rounded-md uppercase flex items-center gap-1"><Briefcase size={10}/> {c.passport_list?.category || "N/A"}</span>
                                        </div>
                                        <div className="flex justify-between items-center">
                                            <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Status</span>
                                            {c.is_paid_to_staff ? (
                                                <span className="text-[9px] font-black text-gray-500 bg-gray-100 px-2.5 py-1 rounded-md border border-gray-200">PAID OUT</span>
                                            ) : cStatus === 'LOCKED' ? (
                                                <span className="flex items-center gap-1 text-[9px] font-black text-gray-500 bg-gray-100 px-2.5 py-1 rounded-md border border-gray-200"><Lock size={12}/> LOCKED</span>
                                            ) : (
                                                <span className="flex items-center gap-1 text-[9px] font-black text-green-700 bg-green-50 px-2.5 py-1 rounded-md border border-green-200"><Unlock size={12}/> UNLOCKED</span>
                                            )}
                                        </div>
                                    </div>
                                )})
                            )}
                        </div>
                    </div>
                )}

                {/* ---------------- TRANSACTION HISTORY TAB ---------------- */}
                {activeTab === 'TRANSACTIONS' && (
                    <div className="space-y-4 animate-in fade-in">
                        <div className="flex items-center justify-between mt-2">
                            <h3 className="font-black text-gray-700 uppercase">Advance & Payments</h3>
                        </div>
                        
                        {/* Desktop Table View */}
                        <div className="hidden md:block bg-white rounded-[2rem] border border-gray-100 overflow-hidden shadow-sm">
                            <div className="max-h-[500px] overflow-y-auto custom-scrollbar">
                                <table className="w-full text-left whitespace-nowrap">
                                    <thead className="text-[9px] font-black uppercase text-gray-400 bg-gray-50 sticky top-0 z-10 border-b border-gray-100">
                                        <tr>
                                            <th className="px-5 py-5">Date</th>
                                            <th className="px-5 py-5">Details</th>
                                            <th className="px-5 py-5 text-right">Amount</th>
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
                                                    <td className="px-5 py-4 text-[10px] font-bold text-gray-500 whitespace-nowrap flex items-center gap-1.5"><Calendar size={12}/> {t.date}</td>
                                                    <td className="px-5 py-4">
                                                        <span className={`text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-md border inline-block mb-1.5 ${tType === 'ADVANCE' ? 'bg-red-50 text-red-600 border-red-100' : tType === 'ADJUSTMENT' ? 'bg-blue-50 text-blue-600 border-blue-100' : 'bg-green-50 text-green-700 border-green-100'}`}>{tType}</span>
                                                        <p className="text-[10px] text-gray-500 font-bold max-w-[300px] whitespace-normal break-words" title={t.note || "No details"}>{t.note || "No details"}</p>
                                                    </td>
                                                    <td className="px-5 py-4 text-right font-black text-gray-800 text-base">{t.amount.toLocaleString()} ৳</td>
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
                                     <div key={i} className="flex justify-between items-start p-5 bg-white rounded-[1.5rem] border border-gray-100 shadow-sm relative">
                                         <div className="pr-3 flex-1">
                                             <p className={`text-[8px] font-black tracking-widest uppercase inline-block px-2 py-1 rounded-md border mb-2 ${tType === 'ADVANCE' ? 'bg-red-50 text-red-600 border-red-100' : tType === 'ADJUSTMENT' ? 'bg-blue-50 text-blue-600 border-blue-100' : 'bg-green-50 text-green-700 border-green-100'}`}>{tType}</p>
                                             <p className="text-[10px] font-bold text-gray-400 flex items-center gap-1.5"><Calendar size={12}/> {t.date}</p>
                                             <p className="text-[11px] font-bold text-gray-600 mt-2 leading-snug break-words">"{t.note || "No details"}"</p>
                                         </div>
                                         <span className="font-black text-gray-800 text-lg whitespace-nowrap mt-1">{t.amount.toLocaleString()} ৳</span>
                                     </div>
                                 )})
                             )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}