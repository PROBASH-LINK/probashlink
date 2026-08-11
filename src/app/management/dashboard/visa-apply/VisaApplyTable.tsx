"use client";

import { Trash2, User, Activity } from "lucide-react";

export default function VisaApplyTable({ data, handlers, renderMedicalValidity }: any) {
    const { handleInlineUpdate, handleImportantToggle, handleRemoveFromExcel } = handlers;

    if (data.length === 0) return <div className="text-center py-20 text-gray-400 font-bold mx-4 md:mx-0 bg-white md:bg-transparent rounded-xl md:border-0 border mt-4">এই ফিল্টারে কোনো ডাটা নেই।</div>;

    // 🚀 BULLETPROOF Logic: This will perfectly match THAWABET even if there are spaces or dots in the database
    const getOfficeValue = (officeName: string) => {
        if (!officeName) return "AL ISLAH INT";
        const upperOffice = officeName.toUpperCase();
        if (upperOffice.includes("THAWABET") || upperOffice.includes("REZA")) return "THAWABET";
        return "AL ISLAH INT";
    };

    return (
        <div className="w-full">
            {/* 💻 DESKTOP VIEW */}
            <div className="hidden md:block overflow-x-auto shadow-md rounded-lg border border-gray-300 animate-in fade-in mt-4">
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
                                    {/* 🚀 FIXED: Using getOfficeValue() to automatically correct formatting issues */}
                                    <select 
                                        value={getOfficeValue(item.processing_office)} 
                                        onChange={(e) => handleInlineUpdate(item.id, 'processing_office', e.target.value)} 
                                        className="w-full h-full px-3 py-3 bg-transparent outline-none cursor-pointer text-[11px] font-black text-indigo-700 focus:ring-2 focus:ring-indigo-500"
                                    >
                                        <option value="AL ISLAH INT">AL ISLAH INT</option>
                                        <option value="THAWABET">THAWABET</option>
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
                                        <button onClick={() => handleImportantToggle(item)} className={`flex-1 py-1.5 rounded text-[9px] font-black uppercase transition-transform active:scale-95 shadow-sm border h-full flex justify-center items-center gap-1 ${item.is_important ? 'bg-red-100 text-red-700 border-red-300' : 'bg-gray-100 text-gray-600 border-gray-200 hover:bg-gray-200'}`}>
                                            {item.is_important ? '🛑 জরুরী' : '✋ জরুরী'}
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

            {/* 📱 MOBILE VIEW */}
            <div className="md:hidden flex flex-col gap-4 mt-4 animate-in fade-in duration-300">
                {data.map((item: any, index: number) => (
                    <div key={`mob-apply-${item.id}`} className={`p-5 rounded-2xl shadow-sm border ${item.is_important ? 'bg-red-50 border-red-300' : 'bg-white border-gray-200'} relative transition-colors`}>
                        
                        {/* Header: SL, Name, Passport */}
                        <div className="flex justify-between items-start mb-4 border-b border-gray-100 pb-3">
                            <div>
                                <span className="text-[10px] font-black bg-slate-800 text-white px-2 py-0.5 rounded mr-2 align-middle">#{index + 1}</span>
                                <span className="font-black text-gray-900 uppercase text-base leading-tight block mt-1">{item.name}</span>
                            </div>
                            <span className="font-mono font-bold text-blue-700 text-xs bg-blue-50 px-2 py-1 rounded border border-blue-200 block whitespace-nowrap mt-1">
                                {item.passport_no}
                            </span>
                        </div>
                        
                        {/* Details: Staff & Medical Validity */}
                        <div className="grid grid-cols-2 gap-3 mb-4 text-xs">
                            <div>
                                <p className="text-gray-400 text-[9px] uppercase font-bold mb-0.5 flex items-center gap-1"><User size={10}/> Staff</p>
                                <p className="font-bold text-gray-700">{item.staff}</p>
                            </div>
                            <div>
                                <p className="text-gray-400 text-[9px] uppercase font-bold mb-0.5 flex items-center gap-1"><Activity size={10}/> Medical</p>
                                <div className="flex items-center gap-1 mt-0.5">
                                    {renderMedicalValidity(item.medical_date)}
                                </div>
                            </div>
                        </div>

                        {/* Interactive Controls Box */}
                        <div className="space-y-3 bg-gray-50 p-3 rounded-xl border border-gray-100 mb-4">
                            <div className="flex items-center justify-between gap-2">
                                <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest shrink-0 w-16">Date</label>
                                <input type="date" value={item.medical_date ? item.medical_date.split('T')[0] : ""} onChange={(e) => handleInlineUpdate(item.id, 'medical_date', e.target.value)} className="w-full px-2 py-2 border border-gray-300 rounded outline-none text-[11px] font-bold text-gray-700 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 bg-white" />
                            </div>

                            <div className="flex items-center justify-between gap-2">
                                <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest shrink-0 w-16">Takamol</label>
                                <select value={item.takamol_status || ""} onChange={(e) => handleInlineUpdate(item.id, 'takamol_status', e.target.value)} className="w-full px-2 py-2 border border-gray-300 rounded outline-none text-[11px] font-bold text-gray-700 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 bg-white">
                                    <option value="">Select...</option>
                                    <option value="LOAD-UNLOAD WORKER">LOAD-UNLOAD WORKER</option>
                                    <option value="WAREHOUSE WORKER">WAREHOUSE WORKER</option>
                                    <option value="TRANSPORT CAR WORKER">TRANSPORT CAR WORKER</option>
                                    <option value="PACKAGING WORKER">PACKAGING WORKER</option>
                                </select>
                            </div>

                            <div className="flex items-center justify-between gap-2">
                                <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest shrink-0 w-16">Office</label>
                                {/* 🚀 FIXED: Mobile View Also Uses the Robust getOfficeValue Function */}
                                <select 
                                    value={getOfficeValue(item.processing_office)} 
                                    onChange={(e) => handleInlineUpdate(item.id, 'processing_office', e.target.value)} 
                                    className="w-full px-2 py-2 border border-gray-300 rounded outline-none text-[11px] font-black text-indigo-700 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 bg-white"
                                >
                                    <option value="AL ISLAH INT">AL ISLAH INT</option>
                                    <option value="THAWABET">THAWABET</option>
                                </select>
                            </div>

                            <div className="flex items-center justify-between gap-2">
                                <label className="text-[10px] font-bold text-gray-500 uppercase tracking-widest shrink-0 w-16">Status</label>
                                <select value={item.visa_submission_status || "MOFA DONE"} onChange={(e) => handleInlineUpdate(item.id, 'visa_submission_status', e.target.value)} className="w-full px-2 py-2 border border-gray-300 rounded outline-none text-[11px] font-black text-gray-700 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 bg-white">
                                    <option value="MOFA DONE">MOFA DONE</option>
                                    <option value="SEND TO OFFICE">SEND TO OFFICE</option>
                                    <option value="ISSUE VISA">ISSUE VISA</option>
                                </select>
                            </div>
                        </div>
                        
                        {/* Actions */}
                        <div className="pt-3 border-t border-dashed border-gray-200 flex items-center gap-2">
                            <button onClick={() => handleImportantToggle(item)} className={`flex-1 py-3 rounded-xl text-xs font-black uppercase transition-transform active:scale-95 shadow-sm border flex justify-center items-center gap-1.5 ${item.is_important ? 'bg-red-100 text-red-700 border-red-300' : 'bg-gray-100 text-gray-600 border-gray-200 hover:bg-gray-200'}`}>
                                {item.is_important ? '🛑 জরুরী' : '✋ জরুরী'}
                            </button>
                            <button onClick={() => handleRemoveFromExcel(item)} className="bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 p-3 rounded-xl transition-colors flex items-center justify-center shadow-sm">
                                <Trash2 size={18} />
                            </button>
                        </div>

                    </div>
                ))}
            </div>
        </div>
    );
}