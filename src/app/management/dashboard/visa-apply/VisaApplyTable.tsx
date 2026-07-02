"use client";

import { Trash2 } from "lucide-react";

export default function VisaApplyTable({ data, handlers, renderMedicalValidity }: any) {
    const { handleInlineUpdate, handleImportantToggle, handleRemoveFromExcel } = handlers;

    if (data.length === 0) return <div className="text-center py-20 text-gray-400 font-bold">এই ফিল্টারে কোনো ডাটা নেই।</div>;

    return (
        <div className="hidden md:block overflow-x-auto shadow-md rounded-lg border border-gray-300 animate-in fade-in">
            <table className="w-full border-collapse text-left text-sm whitespace-nowrap">
                <thead className="bg-gray-200 text-gray-700 text-[11px] font-black uppercase tracking-wider border-b-2 border-gray-300">
                    <tr>
                        <th className="border border-gray-300 px-2 py-3 text-center w-10">SL</th>
                        <th className="border border-gray-300 px-4 py-3 w-full min-w-[150px]">Candidate</th>
                        <th className="border border-gray-300 px-3 py-3 w-24">Passport</th>
                        <th className="border border-gray-300 px-3 py-3 min-w-[120px]">Staff</th>
                        <th className="border border-gray-300 px-2 py-3 w-32 text-center text-emerald-700">Medical Date</th>
                        <th className="border border-gray-300 px-2 py-3 w-28 text-center text-red-600">Validity</th>
                        <th className="border border-gray-300 px-3 py-3 min-w-[180px]">TAKAMOL</th>
                        <th className="border border-gray-300 px-3 py-3 min-w-[130px]">OFFICE</th>
                        <th className="border border-gray-300 px-3 py-3 min-w-[140px]">Status</th>
                        <th className="border border-gray-300 px-3 py-3 text-center min-w-[140px]">Actions</th>
                    </tr>
                </thead>
                <tbody>
                    {data.map((item: any, index: number) => (
                        // 🚀 Updated: row background changes to light red if on HOLD
                        <tr key={item.id} className={`${item.is_important ? 'bg-red-50 border-red-200' : 'bg-white border-gray-200'} hover:brightness-95 transition-colors border-b`}>
                            <td className="border border-gray-300 px-2 py-2 text-center font-bold text-gray-500">{index + 1}</td>
                            <td className="border border-gray-300 px-4 py-2 font-bold text-gray-800 uppercase">{item.name}</td>
                            <td className="border border-gray-300 px-3 py-2 font-mono font-bold text-blue-700">{item.passport_no}</td>
                            <td className="border border-gray-300 px-3 py-2 font-semibold text-gray-600">{item.staff}</td>
                            
                            <td className="border border-gray-300 p-0">
                                <input type="date" value={item.medical_date ? item.medical_date.split('T')[0] : ""} onChange={(e) => handleInlineUpdate(item.id, 'medical_date', e.target.value)} className="w-full h-full px-2 py-3 bg-transparent outline-none cursor-pointer text-[11px] font-bold text-gray-700 focus:ring-2 focus:ring-emerald-500 text-center" />
                            </td>
                            <td className="border border-gray-300 px-2 py-2 text-center font-bold">
                                {renderMedicalValidity(item.medical_date)}
                            </td>
                            <td className="border border-gray-300 p-0">
                                <select value={item.takamol_status || ""} onChange={(e) => handleInlineUpdate(item.id, 'takamol_status', e.target.value)} className="w-full h-full px-3 py-3 bg-transparent outline-none cursor-pointer text-[11px] font-bold text-gray-700 focus:ring-2 focus:ring-blue-500">
                                    <option value="">Select Takamol</option>
                                    <option value="LOAD-UNLOAD WORKER">LOAD-UNLOAD WORKER</option>
                                    <option value="WAREHOUSE WORKER">WAREHOUSE WORKER</option>
                                    <option value="TRANSPORT CAR WORKER">TRANSPORT CAR WORKER</option>
                                    <option value="PACKAGING WORKER">PACKAGING WORKER</option>
                                </select>
                            </td>
                            <td className="border border-gray-300 p-0">
                                <select value={item.processing_office || "AL ISLAH INT"} onChange={(e) => handleInlineUpdate(item.id, 'processing_office', e.target.value)} className="w-full h-full px-3 py-3 bg-transparent outline-none cursor-pointer text-[11px] font-black text-indigo-700 focus:ring-2 focus:ring-indigo-500">
                                    <option value="AL ISLAH INT">AL ISLAH INT</option>
                                    <option value="REZA VAI">REZA VAI</option>
                                </select>
                            </td>
                            <td className="border border-gray-300 p-0">
                                <select value={item.visa_submission_status || "MOFA DONE"} onChange={(e) => handleInlineUpdate(item.id, 'visa_submission_status', e.target.value)} className="w-full h-full px-3 py-3 bg-transparent outline-none cursor-pointer text-[11px] font-black tracking-wide text-gray-700 focus:ring-2 focus:ring-blue-500">
                                    <option value="MOFA DONE">MOFA DONE</option>
                                    <option value="SEND TO OFFICE">SEND TO OFFICE</option>
                                    <option value="ISSUE VISA">ISSUE VISA</option>
                                </select>
                            </td>
                            <td className="border border-gray-300 p-1.5 text-center">
                                <div className="flex items-center gap-1.5 h-full">
                                    {/* 🚀 Updated: HOLD button logic and styles */}
                                    <button onClick={() => handleImportantToggle(item)} className={`flex-1 py-1.5 rounded text-[9px] font-black uppercase transition-transform active:scale-95 shadow-sm border h-full flex justify-center items-center gap-1 ${item.is_important ? 'bg-red-100 text-red-700 border-red-300' : 'bg-gray-100 text-gray-600 border-gray-200 hover:bg-gray-200'}`}>
                                        {item.is_important ? '🛑 ON HOLD' : '✋ HOLD'}
                                    </button>
                                    <button onClick={() => handleRemoveFromExcel(item)} className="bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 p-1.5 rounded transition-colors h-full flex items-center justify-center">
                                        <Trash2 size={14} />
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