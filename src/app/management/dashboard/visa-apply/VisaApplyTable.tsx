// ফাইল পাথ: src/app/management/dashboard/visa-apply/VisaApplyTable.tsx
"use client";

import type { VisaPassport, VisaTableHandlers } from './useVisaApplyLogic';
import { useState, useEffect } from "react";
import { User, Activity } from "lucide-react";
import { supabase } from "@/lib/supabase";

export default function VisaApplyTable({
    data,
    handlers,
    renderMedicalValidity,
    availableOffices = [],
    takamolOptions = []
}: {data: VisaPassport[]; handlers: VisaTableHandlers; renderMedicalValidity: (date: string | null) => React.ReactNode; availableOffices?: string[]; takamolOptions?: string[]}) {
    const { handleInlineUpdate, handleImportantToggle, } = handlers;

    const [fetchedOffices, setOfficeList] = useState<string[]>([]);
    const officeList = availableOffices.length ? availableOffices : fetchedOffices;
    const [fetchedTakamol, setTakamolList] = useState<string[]>([]);
    const takamolList = takamolOptions.length ? takamolOptions : fetchedTakamol;

    // 🚀 প্রপ্স আপডেট হলে কিংবা না থাকলে ডাটাবেজ থেকে স্বয়ংক্রিয়ভাবে লোড করা
    useEffect(() => {
        if (!availableOffices.length) {
            supabase
                .from("processing_offices")
                .select("name")
                .eq("status", "Active")
                .order("serial_no", { ascending: true })
                .then(({ data: offices }) => {
                    if (offices && offices.length > 0) setOfficeList(offices.map(o => o.name));
                    else setOfficeList(["AL ISLAH INT", "THAWABET"]);
                });
        }
    }, [availableOffices]);

    useEffect(() => {
        if (!takamolOptions.length) {
            supabase
                .from("takamol_categories")
                .select("name")
                .eq("status", "Active")
                .order("id", { ascending: true })
                .then(({ data: categories }) => {
                    if (categories && categories.length > 0) setTakamolList(categories.map(c => c.name));
                    else setTakamolList([
                        "LOAD-UNLOAD WORKER",
                        "WAREHOUSE WORKER",
                        "TRANSPORT CAR WORKER",
                        "PACKAGING WORKER"
                    ]);
                });
        }
    }, [takamolOptions]);

    if (data.length === 0) return <div className="text-center py-20 text-ink-gray-600 font-bold mx-4 md:mx-0 bg-surface-white md:bg-transparent rounded-xl md:border-0 border mt-4">এই ফিল্টারে কোনো ডাটা নেই।</div>;

    const getOfficeValue = (officeName: string | null) => {
        if (!officeName) return officeList[0] || "AL ISLAH INT";
        const matched = officeList.find(o => o.toLowerCase() === officeName.toLowerCase());
        return matched || officeName.toUpperCase();
    };

    return (
        <div className="w-full">
            {/* 💻 DESKTOP VIEW */}
            <div className="hidden md:block overflow-x-auto shadow-md rounded-lg border border-line-gray-300 animate-in fade-in mt-4">
                <table className="w-full border-collapse text-left text-sm whitespace-nowrap">
                    <thead className="bg-surface-gray-200 text-ink-gray-700 text-xs print:text-[11px] font-black uppercase tracking-wider border-b-2 border-line-gray-300">
                        <tr>
                            <th className="border border-line-gray-300 px-2 py-3 text-center w-10">SL</th>
                            <th className="border border-line-gray-300 px-4 py-3 w-full min-w-[150px]">Candidate</th>
                            <th className="border border-line-gray-300 px-3 py-3 w-24">Passport</th>
                            <th className="border border-line-gray-300 px-3 py-3 min-w-[120px]">Staff</th>
                            <th className="border border-line-gray-300 px-2 py-3 w-32 text-center text-ink-emerald-700">Medical Date</th>
                            <th className="border border-line-gray-300 px-2 py-3 w-28 text-center text-ink-red-700">Validity</th>
                            <th className="border border-line-gray-300 px-3 py-3 min-w-[180px]">TAKAMOL</th>
                            <th className="border border-line-gray-300 px-3 py-3 min-w-[130px]">OFFICE</th>
                            <th className="border border-line-gray-300 px-3 py-3 min-w-[140px]">Status</th>
                            <th className="border border-line-gray-300 px-3 py-3 text-center min-w-[140px]">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {data.map((item, index) => (
                            <tr key={item.id} className={`${item.is_important ? 'bg-surface-red-50 border-line-red-200' : 'bg-surface-white border-line-gray-200'} hover:brightness-95 transition-colors border-b`}>
                                <td className="border border-line-gray-300 px-2 py-2 text-center font-bold text-ink-gray-500">{index + 1}</td>
                                <td className="border border-line-gray-300 px-4 py-2 font-bold text-ink-gray-800 uppercase">{item.name}</td>
                                <td className="border border-line-gray-300 px-3 py-2 font-mono font-bold text-ink-blue-700">{item.passport_no}</td>
                                <td className="border border-line-gray-300 px-3 py-2 font-semibold text-ink-gray-600">{item.staff}</td>

                                <td className="border border-line-gray-300 p-0">
                                    <input type="date" value={item.medical_date ? item.medical_date.split('T')[0] : ""} onChange={(e) => handleInlineUpdate(item.id, 'medical_date', e.target.value)} className="w-full h-full px-2 py-3 bg-transparent outline-none cursor-pointer text-xs print:text-[11px] font-bold text-ink-gray-700 focus:ring-2 focus:ring-emerald-500 text-center" />
                                </td>
                                <td className="border border-line-gray-300 px-2 py-2 text-center font-bold">
                                    {renderMedicalValidity(item.medical_date)}
                                </td>

                                {/* 🚀 ডাইনামিক তাকামুল সিলেক্টর (ডেস্কটপ) */}
                                <td className="border border-line-gray-300 p-0">
                                    <select
                                        value={item.takamol_status || ""}
                                        onChange={(e) => handleInlineUpdate(item.id, 'takamol_status', e.target.value)}
                                        className="w-full h-full px-3 py-3 bg-transparent outline-none cursor-pointer text-xs print:text-[11px] font-bold text-ink-gray-700 focus:ring-2 focus:ring-blue-500"
                                    >
                                        <option value="">Select Takamol</option>
                                        {takamolList.map((tName) => (
                                            <option key={tName} value={tName}>{tName}</option>
                                        ))}
                                    </select>
                                </td>

                                {/* 🚀 ডাইনামিক অফিস সিলেক্টর (ডেস্কটপ) */}
                                <td className="border border-line-gray-300 p-0">
                                    <select
                                        value={getOfficeValue(item.processing_office)}
                                        onChange={(e) => handleInlineUpdate(item.id, 'processing_office', e.target.value)}
                                        className="w-full h-full px-3 py-3 bg-transparent outline-none cursor-pointer text-xs print:text-[11px] font-black text-ink-indigo-700 focus:ring-2 focus:ring-indigo-500"
                                    >
                                        {officeList.map((offName) => (
                                            <option key={offName} value={offName}>{offName}</option>
                                        ))}
                                    </select>
                                </td>

                                <td className="border border-line-gray-300 p-0">
                                    <select value={item.visa_submission_status || "MOFA DONE"} onChange={(e) => handleInlineUpdate(item.id, 'visa_submission_status', e.target.value)} className="w-full h-full px-3 py-3 bg-transparent outline-none cursor-pointer text-xs print:text-[11px] font-black tracking-wide text-ink-gray-700 focus:ring-2 focus:ring-blue-500">
                                        <option value="MOFA DONE">MOFA DONE</option>
                                        <option value="SEND TO OFFICE">SEND TO OFFICE</option>
                                        <option value="ISSUE VISA">ISSUE VISA</option>
                                    </select>
                                </td>
                                <td className="border border-line-gray-300 p-1.5 text-center">
                                    <div className="flex items-center gap-1.5 h-full">
                                        <button onClick={() => handleImportantToggle(item)} className={`flex-1 py-1.5 rounded text-xs print:text-[9px] font-black uppercase transition-transform active:scale-95 shadow-sm border h-full flex justify-center items-center gap-1 cursor-pointer ${item.is_important ? 'bg-surface-red-100 text-ink-red-700 border-line-red-300' : 'bg-surface-gray-100 text-ink-gray-600 border-line-gray-200 hover:bg-surface-gray-200'}`}>
                                            {item.is_important ? '🛑 জরুরী' : '✋ জরুরী'}
                                        </button>

                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* 📱 MOBILE VIEW */}
            <div className="md:hidden flex flex-col gap-4 mt-4 animate-in fade-in duration-300">
                {data.map((item, index) => (
                    <div key={`mob-apply-${item.id}`} className={`p-5 rounded-2xl shadow-sm border ${item.is_important ? 'bg-surface-red-50 border-line-red-300' : 'bg-surface-white border-line-gray-200'} relative transition-colors`}>

                        {/* Header: SL, Name, Passport */}
                        <div className="flex justify-between items-start mb-4 border-b border-line-gray-100 pb-3">
                            <div>
                                <span className="text-xs print:text-[10px] font-black bg-slate-800 text-white px-2 py-0.5 rounded mr-2 align-middle">#{index + 1}</span>
                                <span className="font-black text-ink-gray-900 uppercase text-base leading-tight block mt-1">{item.name}</span>
                            </div>
                            <span className="font-mono font-bold text-ink-blue-700 text-xs bg-surface-blue-50 px-2 py-1 rounded border border-line-blue-200 block whitespace-nowrap mt-1">
                                {item.passport_no}
                            </span>
                        </div>

                        {/* Details: Staff & Medical Validity */}
                        <div className="grid grid-cols-2 gap-3 mb-4 text-xs">
                            <div>
                                <p className="text-ink-gray-600 text-xs print:text-[9px] uppercase font-bold mb-0.5 flex items-center gap-1"><User size={10}/> Staff</p>
                                <p className="font-bold text-ink-gray-700">{item.staff}</p>
                            </div>
                            <div>
                                <p className="text-ink-gray-600 text-xs print:text-[9px] uppercase font-bold mb-0.5 flex items-center gap-1"><Activity size={10}/> Medical</p>
                                <div className="flex items-center gap-1 mt-0.5">
                                    {renderMedicalValidity(item.medical_date)}
                                </div>
                            </div>
                        </div>

                        {/* Interactive Controls Box */}
                        <div className="space-y-3 bg-surface-gray-50 p-3 rounded-xl border border-line-gray-100 mb-4">
                            <div className="flex items-center justify-between gap-2">
                                <label className="text-xs print:text-[10px] font-bold text-ink-gray-500 uppercase tracking-widest shrink-0 w-16">Date</label>
                                <input type="date" value={item.medical_date ? item.medical_date.split('T')[0] : ""} onChange={(e) => handleInlineUpdate(item.id, 'medical_date', e.target.value)} className="w-full px-2 py-2 border border-line-gray-300 rounded outline-none text-xs print:text-[11px] font-bold text-ink-gray-700 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 bg-surface-white" />
                            </div>

                            {/* 🚀 ডাইনামিক তাকামুল সিলেক্টর (মোবাইল) */}
                            <div className="flex items-center justify-between gap-2">
                                <label className="text-xs print:text-[10px] font-bold text-ink-gray-500 uppercase tracking-widest shrink-0 w-16">Takamol</label>
                                <select
                                    value={item.takamol_status || ""}
                                    onChange={(e) => handleInlineUpdate(item.id, 'takamol_status', e.target.value)}
                                    className="w-full px-2 py-2 border border-line-gray-300 rounded outline-none text-xs print:text-[11px] font-bold text-ink-gray-700 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 bg-surface-white"
                                >
                                    <option value="">Select...</option>
                                    {takamolList.map((tName) => (
                                        <option key={tName} value={tName}>{tName}</option>
                                    ))}
                                </select>
                            </div>

                            {/* 🚀 ডাইনামিক অফিস সিলেক্টর (মোবাইল) */}
                            <div className="flex items-center justify-between gap-2">
                                <label className="text-xs print:text-[10px] font-bold text-ink-gray-500 uppercase tracking-widest shrink-0 w-16">Office</label>
                                <select
                                    value={getOfficeValue(item.processing_office)}
                                    onChange={(e) => handleInlineUpdate(item.id, 'processing_office', e.target.value)}
                                    className="w-full px-2 py-2 border border-line-gray-300 rounded outline-none text-xs print:text-[11px] font-black text-ink-indigo-700 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 bg-surface-white"
                                >
                                    {officeList.map((offName) => (
                                        <option key={offName} value={offName}>{offName}</option>
                                    ))}
                                </select>
                            </div>

                            <div className="flex items-center justify-between gap-2">
                                <label className="text-xs print:text-[10px] font-bold text-ink-gray-500 uppercase tracking-widest shrink-0 w-16">Status</label>
                                <select value={item.visa_submission_status || "MOFA DONE"} onChange={(e) => handleInlineUpdate(item.id, 'visa_submission_status', e.target.value)} className="w-full px-2 py-2 border border-line-gray-300 rounded outline-none text-xs print:text-[11px] font-black text-ink-gray-700 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 bg-surface-white">
                                    <option value="MOFA DONE">MOFA DONE</option>
                                    <option value="SEND TO OFFICE">SEND TO OFFICE</option>
                                    <option value="ISSUE VISA">ISSUE VISA</option>
                                </select>
                            </div>
                        </div>

                        {/* Actions */}
                        <div className="pt-3 border-t border-dashed border-line-gray-200 flex items-center gap-2">
                            <button onClick={() => handleImportantToggle(item)} className={`flex-1 py-3 rounded-xl text-xs font-black uppercase transition-transform active:scale-95 shadow-sm border flex justify-center items-center gap-1.5 cursor-pointer ${item.is_important ? 'bg-surface-red-100 text-ink-red-700 border-line-red-300' : 'bg-surface-gray-100 text-ink-gray-600 border-line-gray-200 hover:bg-surface-gray-200'}`}>
                                {item.is_important ? '🛑 জরুরী' : '✋ জরুরী'}
                            </button>

                        </div>

                    </div>
                ))}
            </div>
        </div>
    );
}
