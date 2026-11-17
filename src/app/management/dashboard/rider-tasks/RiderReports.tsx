"use client";

import React from 'react';

export default function RiderReports({
    fitCardReportRef,
    filteredFitCards,
    pendingFitCardValue,
    selectedCountry,brand,license
}: {fitCardReportRef: React.RefObject<HTMLDivElement | null>; filteredFitCards: {id: number | string; name?: string | null; passport_no?: string | null; staff?: string | null}[]; pendingFitCardValue?: number; selectedCountry: string; brand?: string; license?: string}) {

    // 🚀 Chunking Data: প্রতি পেজে ঠিক ২০টি করে লিস্ট রাখার লজিক (For PDF)
    const chunkSize = 20;
    const passportChunks = [];
    for (let i = 0; i < filteredFitCards.length; i += chunkSize) {
        passportChunks.push(filteredFitCards.slice(i, i + chunkSize));
    }

    return (
        <>
            {/* 🌟 ১. A4 PDF PRINTABLE AREA (For "Download PDF" button) */}
            <div className="hidden print:block w-full bg-surface-white text-ink-black font-sans absolute top-0 left-0 z-[9999] p-10 box-border">
               {filteredFitCards.length === 0 ? (
                   <div className="text-center mt-20 font-bold text-xl">No Pending Fit Cards Found.</div>
               ) : (
                   <div className="w-full max-w-[210mm] mx-auto bg-surface-white">

                       {/* Header */}
                       <div className="text-center mb-6 border-b-2 border-black pb-4 shrink-0">
                           <h1 className="text-3xl font-black uppercase tracking-wider">{brand??'AL ISLAH INT.'}</h1>
                           <p className="text-sm font-bold text-ink-gray-600 tracking-widest uppercase">{license??'RL - 1628'}</p>
                           <h2 className="text-lg font-bold text-ink-gray-800 mt-2 bg-surface-gray-100 inline-block px-4 py-1 rounded-lg border border-line-gray-300">
                              Pending Fit Card List ({selectedCountry})
                           </h2>
                       </div>

                       {/* Single Continuous Table */}
                       <table className="w-full border-collapse border border-gray-400 text-sm">
                           <thead className="bg-surface-gray-200" style={{ display: 'table-header-group' }}>
                               <tr>
                                   <th className="border border-gray-400 p-3 text-center w-[8%]">SL</th>
                                   <th className="border border-gray-400 p-3 text-left w-[37%]">Candidate Name</th>
                                   <th className="border border-gray-400 p-3 text-center w-[20%]">Passport No</th>
                                   {/* 🚀 Updated: Changed Mofa No to Staff Name */}
                                   <th className="border border-gray-400 p-3 text-center w-[25%]">Staff Name</th>
                                   <th className="border border-gray-400 p-3 text-center w-[10%]">Marked</th>
                               </tr>
                           </thead>
                           <tbody>
                               {filteredFitCards.map((item, index) => {
                                   return (
                                       <tr key={item.id} className="break-inside-avoid">
                                           <td className="border border-gray-400 py-3 px-2 text-center font-bold text-ink-gray-700">{index + 1}</td>
                                           <td className="border border-gray-400 py-3 px-2 font-black uppercase text-ink-gray-900">{item.name}</td>
                                           <td className="border border-gray-400 py-3 px-2 text-center font-bold text-ink-gray-800">{item.passport_no}</td>
                                           {/* 🚀 Render Staff Name instead of empty space */}
                                           <td className="border border-gray-400 py-3 px-2 text-center font-bold text-ink-gray-800">{item.staff || "-"}</td>
                                           <td className="border border-gray-400 py-3 px-2 text-center"></td>
                                       </tr>
                                   );
                               })}
                           </tbody>
                       </table>

                       {/* Footer */}
                       <div className="mt-8 flex justify-between items-center text-xs font-bold text-ink-gray-500 border-t border-line-gray-300 pt-4">
                           <p>Total Passports: {filteredFitCards.length}</p>
                           <p>Print Date: {new Date().toLocaleDateString('en-GB')}</p>
                       </div>
                   </div>
               )}
            </div>

            {/* 🌟 ২. HIDDEN PNG EXPORT AREA (For WA Reminder Picture) */}
            <div className="absolute left-[-9999px] top-0 pointer-events-none print:hidden">
                <div ref={fitCardReportRef} className="theme-paper w-[1000px] bg-surface-white p-12 font-sans" style={{ width: '1000px', backgroundColor: '#ffffff' }}>
                    <div className="text-center mb-8 border-b-4 border-purple-900 pb-6">
                        <h1 className="text-5xl font-black text-ink-purple-900 uppercase tracking-wider">{brand??'AL ISLAH INT.'}</h1>
                        <p className="text-xl font-bold text-ink-gray-600 mt-2 tracking-widest uppercase">{license??'RL - 1628'}</p>
                        <h2 className="text-2xl font-bold text-ink-gray-800 mt-4 bg-surface-purple-50 inline-block px-6 py-2 rounded-xl border border-line-purple-200">
                            Pending Fit Card Updates ({selectedCountry})
                        </h2>
                    </div>

                    <table className="w-full border-collapse border-2 border-gray-400 mt-4">
                        <thead>
                            <tr className="bg-surface-gray-200 text-ink-gray-900 text-sm uppercase tracking-wider">
                                <th className="border border-gray-400 p-4 text-center font-black w-[60px]">SL</th>
                                <th className="border border-gray-400 p-4 font-black">Candidate Name</th>
                                <th className="border border-gray-400 p-4 font-black w-[180px] text-center">Passport No</th>
                                {/* 🚀 Added Staff Name Column for PNG */}
                                <th className="border border-gray-400 p-4 font-black w-[180px] text-center">Staff Name</th>
                                <th className="border border-gray-400 p-4 font-black text-center w-[150px]">Marked</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredFitCards.map((item, index) => (
                                <tr key={item.id} className={`text-base ${index % 2 === 0 ? 'bg-surface-white' : 'bg-surface-gray-50'}`}>
                                    <td className="border border-line-gray-300 p-4 text-center font-bold text-ink-gray-600">{index + 1}</td>
                                    <td className="border border-line-gray-300 p-4 font-black text-ink-gray-800 uppercase">{item.name}</td>
                                    <td className="border border-line-gray-300 p-4 text-center font-mono font-bold text-ink-blue-700">{item.passport_no}</td>
                                    {/* 🚀 Render Staff Name in PNG */}
                                    <td className="border border-line-gray-300 p-4 text-center font-bold text-ink-gray-700">{item.staff || "-"}</td>
                                    <td className="border border-line-gray-300 p-4 text-center font-black text-ink-purple-700">দ্রুত আপডেট করুণ</td>
                                </tr>
                            ))}
                            {/* 🚀 Updated colSpan to 5 because we added Staff column */}
                            <tr className="bg-surface-purple-50">
                                <td colSpan={5} className="border border-gray-400 p-4 text-center font-black text-[17px] text-ink-purple-900">
                                    ফিট কার্ড আপডেট করে ওয়েবসাইটে আপডেট করার জন্য অনুরধ করা হলো।
                                </td>
                            </tr>
                        </tbody>
                    </table>

                    <div className="mt-10 flex justify-between items-center text-ink-gray-500 font-bold border-t-2 border-line-gray-200 pt-6">
                        <p className="text-lg">Total Records: <span className="text-ink-black font-black">{filteredFitCards.length}</span></p>
                        <div className="text-right">
                            <p>Report Date: {new Date().toLocaleDateString('en-GB')}</p>
                            <p className="text-xs font-semibold mt-1 uppercase tracking-widest text-ink-gray-600">System Generated Report</p>
                        </div>
                    </div>
                </div>
            </div>

            {/* 🚀 CSS Magic to print perfectly continuous tables */}
            <style dangerouslySetInnerHTML={{__html: `
                @media print {
                    @page { size: A4 portrait; margin: 15mm; }
                    body { background: white !important; -webkit-print-color-adjust: exact; }
                    html, body, #__next, main, div { height: auto !important; min-height: 0 !important; overflow: visible !important; background-color: white !important; }
                    .print\\:hidden { display: none !important; }
                    .break-inside-avoid { page-break-inside: avoid; break-inside: avoid; }
                    thead { display: table-header-group; }
                }
            `}} />
        </>
    );
}
