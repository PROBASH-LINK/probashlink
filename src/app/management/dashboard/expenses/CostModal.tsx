"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import toast from "react-hot-toast";
import { Calculator, ArrowRight, X, Loader2, CheckCircle2 } from "lucide-react";

export default function CostModal({ isOpen, onClose, passport, existingCost, selectedCountry, onSuccess }: any) {
    const [isSaving, setIsSaving] = useState(false);

    const [workVisaCost, setWorkVisaCost] = useState<number | string>("");
    const [visaProcessingCost, setVisaProcessingCost] = useState<number | string>("");
    const [ticketCost, setTicketCost] = useState<number | string>("");
    const [staffCommission, setStaffCommission] = useState<number | string>("");
    const [jobArrangementCost, setJobArrangementCost] = useState<number | string>("");
    const [kafeelRefund, setKafeelRefund] = useState<number | string>("");

    useEffect(() => {
        if (isOpen) {
            setWorkVisaCost(existingCost?.work_visa_cost || "");
            setVisaProcessingCost(existingCost?.visa_processing_cost || "");
            setTicketCost(existingCost?.ticket_cost || "");
            setStaffCommission(existingCost?.staff_commission || "");
            setJobArrangementCost(existingCost?.job_arrangement_cost || "");
            setKafeelRefund(existingCost?.kafeel_refund || "");
        }
    }, [isOpen, existingCost]);

    if (!isOpen || !passport) return null;

    const liveTotalCost = (parseFloat(workVisaCost.toString()) || 0) + (parseFloat(visaProcessingCost.toString()) || 0) + (parseFloat(ticketCost.toString()) || 0) + (parseFloat(staffCommission.toString()) || 0) + (parseFloat(jobArrangementCost.toString()) || 0) + (parseFloat(kafeelRefund.toString()) || 0);
    const livePaidAmount = parseFloat(passport.paid || "0");
    const liveProfit = livePaidAmount - liveTotalCost;

    const handleSaveCosts = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);
        const sessionUser = JSON.parse(localStorage.getItem("currentUser") || "{}");

        const payload = {
            passport_id: passport.id,
            work_visa_cost: parseFloat(workVisaCost.toString()) || 0,
            visa_processing_cost: parseFloat(visaProcessingCost.toString()) || 0,
            ticket_cost: parseFloat(ticketCost.toString()) || 0,
            staff_commission: parseFloat(staffCommission.toString()) || 0,
            job_arrangement_cost: parseFloat(jobArrangementCost.toString()) || 0,
            kafeel_refund: parseFloat(kafeelRefund.toString()) || 0,
            total_cost: liveTotalCost,
            gross_profit: liveProfit,
            country: selectedCountry,
            updated_by: sessionUser.name || "Admin"
        };

        try {
            if (existingCost?.id) {
                await supabase.from('passport_costs').update(payload).eq('id', existingCost.id);
            } else {
                await supabase.from('passport_costs').insert([payload]);
            }
            toast.success("হিসাব সফলভাবে সেভ হয়েছে!");
            onSuccess(); // Refresh Data in Parent
            onClose();
        } catch (error) {
            toast.error("Error saving costs!");
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm animate-in fade-in">
            <div className="bg-white w-full max-w-2xl rounded-[2rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">
                
                {/* Modal Header */}
                <div className="bg-emerald-600 p-6 flex justify-between items-center text-white shrink-0 relative overflow-hidden">
                    <div className="absolute -right-4 -top-4 w-32 h-32 bg-white/10 rounded-full blur-2xl"></div>
                    <div className="relative z-10">
                        <h3 className="font-black text-lg uppercase tracking-widest flex items-center gap-2">
                            <Calculator size={20}/> Cost Setup & Profit
                        </h3>
                        <p className="text-xs text-emerald-100 font-bold mt-1 uppercase tracking-wider">
                            {passport.name} ({passport.passport_no})
                        </p>
                    </div>
                    <button onClick={onClose} className="relative z-10 p-2 bg-white/10 hover:bg-white/20 rounded-full transition"><X size={20}/></button>
                </div>

                {/* Modal Body */}
                <div className="p-6 md:p-8 overflow-y-auto flex-1 custom-scrollbar">
                    <div className="bg-gray-50 border border-gray-200 rounded-2xl p-5 mb-6 flex flex-wrap justify-between items-center gap-4">
                        <div>
                            <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1">Total Paid by Client</p>
                            <p className="text-2xl font-black text-blue-600">{livePaidAmount.toLocaleString()} ৳</p>
                        </div>
                        <ArrowRight className="hidden md:block text-gray-300"/>
                        <div className="text-right">
                            <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1">Net Profit (Live)</p>
                            <p className={`text-3xl font-black ${liveProfit >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                                {liveProfit > 0 ? '+' : ''}{liveProfit.toLocaleString()} ৳
                            </p>
                        </div>
                    </div>

                    <form id="costForm" onSubmit={handleSaveCosts} className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div className="space-y-1.5">
                            <label className="text-[11px] font-black text-gray-600 uppercase tracking-widest ml-1">১. ভিসা খরচ (Visa Cost)</label>
                            <div className="relative flex items-center">
                                <span className="absolute left-4 text-gray-400 font-black">৳</span>
                                <input type="number" value={workVisaCost} onChange={(e) => setWorkVisaCost(e.target.value)} className="w-full border-2 border-gray-200 py-3 pl-9 pr-4 rounded-xl outline-none focus:border-emerald-500 focus:bg-emerald-50/30 font-bold text-gray-800 transition-all" placeholder="0" />
                            </div>
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-[11px] font-black text-gray-600 uppercase tracking-widest ml-1">২. প্রসেসিং খরচ (Processing)</label>
                            <div className="relative flex items-center">
                                <span className="absolute left-4 text-gray-400 font-black">৳</span>
                                <input type="number" value={visaProcessingCost} onChange={(e) => setVisaProcessingCost(e.target.value)} className="w-full border-2 border-gray-200 py-3 pl-9 pr-4 rounded-xl outline-none focus:border-emerald-500 focus:bg-emerald-50/30 font-bold text-gray-800 transition-all" placeholder="0" />
                            </div>
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-[11px] font-black text-gray-600 uppercase tracking-widest ml-1">৩. টিকেট খরচ (Ticket)</label>
                            <div className="relative flex items-center">
                                <span className="absolute left-4 text-gray-400 font-black">৳</span>
                                <input type="number" value={ticketCost} onChange={(e) => setTicketCost(e.target.value)} className="w-full border-2 border-gray-200 py-3 pl-9 pr-4 rounded-xl outline-none focus:border-emerald-500 focus:bg-emerald-50/30 font-bold text-gray-800 transition-all" placeholder="0" />
                            </div>
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-[11px] font-black text-gray-600 uppercase tracking-widest ml-1">৪. স্টাফ কমিশন (Commission)</label>
                            <div className="relative flex items-center">
                                <span className="absolute left-4 text-gray-400 font-black">৳</span>
                                <input type="number" value={staffCommission} onChange={(e) => setStaffCommission(e.target.value)} className="w-full border-2 border-gray-200 py-3 pl-9 pr-4 rounded-xl outline-none focus:border-emerald-500 focus:bg-emerald-50/30 font-bold text-gray-800 transition-all" placeholder="0" />
                            </div>
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-[11px] font-black text-gray-600 uppercase tracking-widest ml-1">৫. কাজের খরচ (Work Cost)</label>
                            <div className="relative flex items-center">
                                <span className="absolute left-4 text-gray-400 font-black">৳</span>
                                <input type="number" value={jobArrangementCost} onChange={(e) => setJobArrangementCost(e.target.value)} className="w-full border-2 border-gray-200 py-3 pl-9 pr-4 rounded-xl outline-none focus:border-emerald-500 focus:bg-emerald-50/30 font-bold text-gray-800 transition-all" placeholder="0" />
                            </div>
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-[11px] font-black text-gray-600 uppercase tracking-widest ml-1">৬. কাফেলার টাকা ফেরত (Refund)</label>
                            <div className="relative flex items-center">
                                <span className="absolute left-4 text-gray-400 font-black">৳</span>
                                <input type="number" value={kafeelRefund} onChange={(e) => setKafeelRefund(e.target.value)} className="w-full border-2 border-gray-200 py-3 pl-9 pr-4 rounded-xl outline-none focus:border-emerald-500 focus:bg-emerald-50/30 font-bold text-gray-800 transition-all" placeholder="0" />
                            </div>
                        </div>
                    </form>
                </div>
                
                {/* Modal Footer */}
                <div className="p-6 border-t border-gray-100 bg-white shrink-0 flex justify-end gap-3">
                    <button type="button" onClick={onClose} className="px-6 py-3 rounded-xl font-bold text-gray-500 hover:bg-gray-100 transition">Cancel</button>
                    <button form="costForm" disabled={isSaving} type="submit" className="bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-400 text-white px-8 py-3 rounded-xl font-black uppercase tracking-widest text-xs flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-all">
                        {isSaving ? <Loader2 className="animate-spin" size={16}/> : <><CheckCircle2 size={16}/> SAVE COSTS</>}
                    </button>
                </div>
            </div>
        </div>
    );
}