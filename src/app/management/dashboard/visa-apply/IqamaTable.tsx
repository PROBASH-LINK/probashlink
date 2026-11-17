"use client";

import type { VisaPassport, VisaTableHandlers } from './useVisaApplyLogic';
import { useState } from "react";
import { CheckCircle2, Loader2, User } from "lucide-react";

export default function IqamaTable({ data = [], handlers }: {data: VisaPassport[]; handlers: VisaTableHandlers}) {
    // 🚀 Extracted handleInlineUpdate to manually update flight date
    const { handleSaveIqamaWithWA, handleInlineUpdate } = handlers;

    const [iqamaInputs, setIqamaInputs] = useState<{ [key: number]: string }>({});
    const [loadingId, setLoadingId] = useState<number | null>(null);

    // 🚀 Accurate Color Coded Flight Days Logic
    const calculateFlightDays = (flightDate: string | null) => {
        if (!flightDate) return <span className="text-ink-gray-600 font-bold text-xs print:text-[10px] bg-surface-gray-100 px-2 py-1 rounded">N/A</span>;

        const flight = new Date(flightDate);
        flight.setHours(0, 0, 0, 0);
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const diffTime = today.getTime() - flight.getTime();
        // Math.round is used to avoid Daylight Saving Time (DST) calculation errors
        const days = Math.round(diffTime / (1000 * 60 * 60 * 24));

        if (days >= 75) {
            return <span className="text-xs print:text-[11px] font-black text-white bg-action-red-600 border border-red-700 px-2 py-1 rounded shadow-sm animate-pulse">{days} Days (Alert!)</span>;
        } else if (days >= 45) {
            return <span className="text-xs print:text-[11px] font-black text-ink-red-700 bg-surface-red-100 border border-line-red-300 px-2 py-1 rounded shadow-sm">{days} Days Passed</span>;
        } else if (days >= 20) {
            return <span className="text-xs print:text-[11px] font-black text-ink-orange-700 bg-surface-orange-100 border border-line-orange-300 px-2 py-1 rounded shadow-sm">{days} Days Passed</span>;
        } else {
            return <span className="text-xs print:text-[11px] font-black text-ink-emerald-700 bg-surface-emerald-100 border border-line-emerald-300 px-2 py-1 rounded shadow-sm">{days} Days Passed</span>;
        }
    };

    const handleSaveIqama = async (item: VisaPassport) => {
        const iqamaNo = iqamaInputs[item.id]?.trim();
        if (!iqamaNo) return alert("দয়া করে ইকামা নাম্বার লিখুন!");

        setLoadingId(item.id);
        await handleSaveIqamaWithWA(item, iqamaNo);
        setLoadingId(null);
    };

    if (data.length === 0) return <div className="text-center py-20 text-ink-emerald-700 font-bold bg-surface-emerald-50 rounded-xl mt-4 border border-line-emerald-200 mx-4 md:mx-0">🎉 আলহামদুলিল্লাহ! কোনো পাসপোর্ট ইকামার জন্য পেন্ডিং নেই।</div>;

    return (
        <div className="w-full">
            {/* 💻 DESKTOP VIEW */}
            <div className="hidden md:block overflow-x-auto shadow-md rounded-lg border border-line-red-300 animate-in fade-in mt-4">
                <table className="w-full border-collapse text-left text-sm whitespace-nowrap bg-surface-white">
                    <thead className="bg-surface-red-50 text-ink-red-800 text-xs print:text-[11px] font-black uppercase tracking-wider border-b-2 border-line-red-200">
                        <tr>
                            <th className="border border-line-red-100 px-4 py-4 text-center w-10">SL</th>
                            <th className="border border-line-red-100 px-4 py-4 w-full min-w-[150px]">Candidate Name</th>
                            <th className="border border-line-red-100 px-4 py-4 w-32 text-center">Passport No</th>
                            <th className="border border-line-red-100 px-4 py-4 min-w-[150px]">Assign Person</th>
                            <th className="border border-line-red-100 px-4 py-4 text-center w-36">Flight Days</th>
                            <th className="border border-line-red-100 px-4 py-4 text-center w-64">Enter Iqama Number</th>
                        </tr>
                    </thead>
                    <tbody>
                        {data.map((item, index) => (
                            <tr key={item.id} className="hover:bg-surface-red-50/30 transition-colors border-b border-line-gray-100">
                                <td className="border border-line-gray-200 px-4 py-3 text-center font-bold text-ink-gray-500">{index + 1}</td>
                                <td className="border border-line-gray-200 px-4 py-3 font-bold text-ink-gray-900 uppercase">{item.name}</td>
                                <td className="border border-line-gray-200 px-4 py-3 text-center font-mono font-bold text-ink-blue-700">{item.passport_no}</td>
                                <td className="border border-line-gray-200 px-4 py-3 font-bold text-ink-indigo-700 uppercase">{item.ksa_status_note || "None"}</td>

                                {/* 🚀 Render Days Tag & Manual Date Input */}
                                <td className="border border-line-gray-200 px-4 py-3 text-center">
                                    <div className="flex flex-col items-center gap-1.5">
                                        {calculateFlightDays(item.flight_date)}
                                        <input
                                            type="date"
                                            title="Change Flight Date to adjust days"
                                            value={item.flight_date ? item.flight_date.split('T')[0] : ""}
                                            onChange={(e) => handleInlineUpdate(item.id, 'flight_date', e.target.value)}
                                            className="w-full max-w-[115px] px-1.5 py-1 border border-line-gray-300 rounded text-xs print:text-[9px] font-bold text-ink-gray-600 outline-none focus:border-red-400 focus:ring-1 focus:ring-red-400 cursor-pointer bg-surface-white hover:bg-surface-gray-50 transition"
                                        />
                                    </div>
                                </td>

                                <td className="border border-line-gray-200 p-2 text-center">
                                    <div className="flex items-center gap-2 max-w-[250px] mx-auto">
                                        <input
                                            type="text"
                                            placeholder="Type Iqama No..."
                                            value={iqamaInputs[item.id] || ""}
                                            onChange={(e) => setIqamaInputs({ ...iqamaInputs, [item.id]: e.target.value })}
                                            className="w-full px-3 py-2 border border-line-gray-300 rounded-lg outline-none font-bold text-ink-gray-800 focus:border-red-400 focus:ring-1 focus:ring-red-400"
                                        />
                                        <button
                                            onClick={() => handleSaveIqama(item)}
                                            disabled={loadingId === item.id || !iqamaInputs[item.id]}
                                            className="bg-action-emerald-600 hover:bg-emerald-700 disabled:bg-surface-gray-300 text-white p-2 rounded-lg transition-colors flex items-center justify-center shrink-0"
                                            title="Save Iqama"
                                        >
                                            {loadingId === item.id ? <Loader2 size={18} className="animate-spin"/> : <CheckCircle2 size={18} />}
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
                    <div key={`mob-iqama-${item.id}`} className="bg-surface-white p-5 rounded-2xl shadow-sm border border-line-red-200 relative transition-colors">

                        <div className="flex justify-between items-start mb-4 border-b border-line-gray-100 pb-3">
                            <div>
                                <span className="text-xs print:text-[10px] font-black bg-slate-800 text-white px-2 py-0.5 rounded mr-2 align-middle">#{index + 1}</span>
                                <span className="font-black text-ink-gray-900 uppercase text-base leading-tight block mt-1">{item.name}</span>
                            </div>
                            <span className="font-mono font-bold text-ink-blue-700 text-xs bg-surface-blue-50 px-2 py-1 rounded border border-line-blue-200 block whitespace-nowrap mt-1">
                                {item.passport_no}
                            </span>
                        </div>

                        <div className="flex justify-between items-center bg-surface-gray-50 p-3 rounded-xl border border-line-gray-100 mb-4">
                            <div>
                                <p className="text-ink-gray-600 text-xs print:text-[9px] uppercase font-bold mb-0.5 flex items-center gap-1"><User size={10}/> Assign Person</p>
                                <p className="font-black text-ink-indigo-700 uppercase">{item.ksa_status_note || "None"}</p>
                            </div>

                            {/* 🚀 Render Days Tag & Manual Date Input for Mobile */}
                            <div className="text-right flex flex-col items-end gap-1.5">
                                <p className="text-ink-gray-600 text-xs print:text-[9px] uppercase font-bold mb-0.5">Flight Days</p>
                                <div>{calculateFlightDays(item.flight_date)}</div>
                                <input
                                    type="date"
                                    value={item.flight_date ? item.flight_date.split('T')[0] : ""}
                                    onChange={(e) => handleInlineUpdate(item.id, 'flight_date', e.target.value)}
                                    className="px-1.5 py-1 border border-line-gray-300 rounded text-xs print:text-[9px] font-bold text-ink-gray-600 outline-none focus:border-red-400 focus:ring-1 focus:ring-red-400 cursor-pointer bg-surface-white w-[110px] mt-1"
                                />
                            </div>
                        </div>

                        <div className="pt-4 border-t border-dashed border-line-red-200">
                            <label className="text-xs print:text-[10px] font-bold text-ink-gray-500 uppercase tracking-widest mb-2 block">Enter Iqama Number</label>
                            <div className="flex items-center gap-2 w-full">
                                <input
                                    type="text"
                                    placeholder="Type Iqama No..."
                                    value={iqamaInputs[item.id] || ""}
                                    onChange={(e) => setIqamaInputs({ ...iqamaInputs, [item.id]: e.target.value })}
                                    className="w-full px-4 py-3 border border-line-gray-300 rounded-xl outline-none font-bold text-ink-gray-800 focus:border-red-400 focus:ring-2 focus:ring-red-400 text-sm"
                                />
                                <button
                                    onClick={() => handleSaveIqama(item)}
                                    disabled={loadingId === item.id || !iqamaInputs[item.id]}
                                    className="bg-action-emerald-600 hover:bg-emerald-700 disabled:bg-surface-gray-300 text-white p-3 rounded-xl transition-colors flex items-center justify-center shrink-0 shadow-md active:scale-95"
                                    title="Save Iqama"
                                >
                                    {loadingId === item.id ? <Loader2 size={20} className="animate-spin"/> : <CheckCircle2 size={20} />}
                                </button>
                            </div>
                        </div>

                    </div>
                ))}
            </div>
        </div>
    );
}
