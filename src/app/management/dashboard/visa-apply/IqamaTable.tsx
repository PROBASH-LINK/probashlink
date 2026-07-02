"use client";

import { useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";

export default function IqamaTable({ data = [], handlers }: any) {
    // 🚀 Updated: Pull handleSaveIqamaWithWA from handlers
    const { handleSaveIqamaWithWA } = handlers;
    
    const [iqamaInputs, setIqamaInputs] = useState<{ [key: number]: string }>({});
    const [loadingId, setLoadingId] = useState<number | null>(null);

    const calculateFlightDays = (flightDate: string) => {
        if (!flightDate) return <span className="text-gray-400">N/A</span>;
        const diffTime = new Date().getTime() - new Date(flightDate).getTime();
        const days = Math.floor(diffTime / (1000 * 60 * 60 * 24));
        return <span className="text-orange-600 font-black">{days} Days</span>;
    };

    const handleSaveIqama = async (item: any) => {
        const iqamaNo = iqamaInputs[item.id]?.trim();
        if (!iqamaNo) return alert("দয়া করে ইকামা নাম্বার লিখুন!");

        setLoadingId(item.id);
        // 🚀 Call the new WhatsApp integrated function
        await handleSaveIqamaWithWA(item, iqamaNo);
        setLoadingId(null);
    };

    if (data.length === 0) return <div className="text-center py-20 text-emerald-600 font-bold bg-emerald-50 rounded-xl mt-4 border border-emerald-200">🎉 আলহামদুলিল্লাহ! কোনো পাসপোর্ট ইকামার জন্য পেন্ডিং নেই।</div>;

    return (
        <div className="hidden md:block overflow-x-auto shadow-md rounded-lg border border-red-300 animate-in fade-in">
            <table className="w-full border-collapse text-left text-sm whitespace-nowrap bg-white">
                <thead className="bg-red-50 text-red-800 text-[11px] font-black uppercase tracking-wider border-b-2 border-red-200">
                    <tr>
                        <th className="border border-red-100 px-4 py-4 text-center w-10">SL</th>
                        <th className="border border-red-100 px-4 py-4 w-full min-w-[150px]">Candidate Name</th>
                        <th className="border border-red-100 px-4 py-4 w-32 text-center">Passport No</th>
                        <th className="border border-red-100 px-4 py-4 min-w-[150px]">Assign Person</th>
                        <th className="border border-red-100 px-4 py-4 text-center w-28">Flight Days</th>
                        <th className="border border-red-100 px-4 py-4 text-center w-64">Enter Iqama Number</th>
                    </tr>
                </thead>
                <tbody>
                    {data.map((item: any, index: number) => (
                        <tr key={item.id} className="hover:bg-red-50/30 transition-colors border-b border-gray-100">
                            <td className="border border-gray-200 px-4 py-3 text-center font-bold text-gray-500">{index + 1}</td>
                            <td className="border border-gray-200 px-4 py-3 font-bold text-gray-900 uppercase">{item.name}</td>
                            <td className="border border-gray-200 px-4 py-3 text-center font-mono font-bold text-blue-700">{item.passport_no}</td>
                            <td className="border border-gray-200 px-4 py-3 font-bold text-indigo-700 uppercase">{item.ksa_status_note || "None"}</td>
                            <td className="border border-gray-200 px-4 py-3 text-center bg-orange-50/50">
                                {calculateFlightDays(item.flight_date)}
                            </td>
                            <td className="border border-gray-200 p-2 text-center">
                                <div className="flex items-center gap-2 max-w-[250px] mx-auto">
                                    <input 
                                        type="text" 
                                        placeholder="Type Iqama No..." 
                                        value={iqamaInputs[item.id] || ""} 
                                        onChange={(e) => setIqamaInputs({ ...iqamaInputs, [item.id]: e.target.value })}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none font-bold text-gray-800 focus:border-red-400 focus:ring-1 focus:ring-red-400" 
                                    />
                                    <button 
                                        onClick={() => handleSaveIqama(item)} 
                                        disabled={loadingId === item.id || !iqamaInputs[item.id]}
                                        className="bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-300 text-white p-2 rounded-lg transition-colors flex items-center justify-center shrink-0"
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
    );
}