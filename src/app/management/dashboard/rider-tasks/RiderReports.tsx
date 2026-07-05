"use client";

import React from 'react';

export default function RiderReports({
    fitCardReportRef,
    filteredFitCards,
    pendingFitCardValue,
    selectedCountry,
    displayTasks,
    activeTab
}: any) {
    
    // 🚀 Chunking Data: প্রতি পেজে ঠিক ২০টি করে লিস্ট রাখার লজিক
    const chunkSize = 20;
    const taskChunks = [];
    for (let i = 0; i < displayTasks.length; i += chunkSize) {
        taskChunks.push(displayTasks.slice(i, i + chunkSize));
    }

    return (
        <>
            {/* 🌟 ১. A4 PDF PRINTABLE AREA (For "Download PDF" button) */}
            <div className="hidden print:block w-full bg-white text-black font-sans absolute top-0 left-0 z-[9999]">
               {taskChunks.map((chunk, pageIndex) => (
                   <div key={pageIndex} className="w-[210mm] h-[297mm] mx-auto p-10 box-border page-break-after-always relative">
                       
                       {/* Header */}
                       <div className="text-center mb-6 border-b-2 border-black pb-4">
                           <h1 className="text-3xl font-black uppercase tracking-wider">AL ISLAH INT.</h1>
                           <p className="text-sm font-bold text-gray-600 tracking-widest uppercase">RL - 1628</p>
                           <h2 className="text-lg font-bold text-gray-800 mt-2 bg-gray-100 inline-block px-4 py-1 rounded-lg border border-gray-300">
                              Rider Settlement Report ({selectedCountry})
                           </h2>
                           <p className="mt-1 text-sm font-bold text-gray-500 uppercase tracking-widest">Status: {activeTab}</p>
                       </div>

                       {/* Table (20 Items Per Page) */}
                       <table className="w-full border-collapse border border-gray-400 text-xs">
                           <thead className="bg-gray-200">
                               <tr>
                                   <th className="border border-gray-400 p-3 text-center w-[40px]">SL</th>
                                   <th className="border border-gray-400 p-3 w-[150px]">Staff Name</th>
                                   <th className="border border-gray-400 p-3 w-[120px]">Task Type</th>
                                   <th className="border border-gray-400 p-3">Description / Passport Details</th>
                                   <th className="border border-gray-400 p-3 text-center w-[90px]">Date</th>
                                   <th className="border border-gray-400 p-3 text-right w-[90px]">Amount</th>
                               </tr>
                           </thead>
                           <tbody>
                               {chunk.map((item: any, i: number) => {
                                   const globalIndex = pageIndex * chunkSize + i + 1;
                                   return (
                                       <tr key={item.id}>
                                           <td className="border border-gray-400 p-3 text-center font-bold text-gray-600">{globalIndex}</td>
                                           <td className="border border-gray-400 p-3 font-black uppercase text-gray-800">{item.staff_name}</td>
                                           <td className="border border-gray-400 p-3 font-bold text-gray-700">{item.task_type}</td>
                                           <td className="border border-gray-400 p-3 text-gray-800 font-medium">{item.description}</td>
                                           <td className="border border-gray-400 p-3 text-center font-bold text-gray-600">{new Date(item.created_at).toLocaleDateString('en-GB')}</td>
                                           <td className="border border-gray-400 p-3 text-right font-black text-gray-900">{item.amount} ৳</td>
                                       </tr>
                                   );
                               })}
                           </tbody>
                       </table>

                       {/* Total Amount (Shows only on the last page) */}
                       {pageIndex === taskChunks.length - 1 && (
                           <div className="mt-4 flex justify-end">
                               <div className="bg-gray-100 border border-gray-400 px-6 py-3 flex gap-6 items-center rounded">
                                   <span className="font-bold uppercase text-gray-700">Total Amount:</span>
                                   <span className="text-xl font-black text-slate-900">
                                       {displayTasks.reduce((sum: number, t: any) => sum + parseFloat(t.amount || 0), 0).toLocaleString()} ৳
                                   </span>
                               </div>
                           </div>
                       )}

                       {/* Footer / Page Number */}
                       <div className="absolute bottom-10 left-10 right-10 flex justify-between items-center text-[10px] font-bold text-gray-500 border-t border-gray-300 pt-3">
                           <p>Total Records: {displayTasks.length}</p>
                           <p>Report Date: {new Date().toLocaleDateString('en-GB')}</p>
                           <p>Page {pageIndex + 1} of {taskChunks.length}</p>
                       </div>
                   </div>
               ))}
            </div>

            {/* 🌟 ২. HIDDEN FIT CARD PNG EXPORT AREA (For WA Reminder) */}
            <div className="absolute left-[-9999px] top-0 pointer-events-none print:hidden">
                <div ref={fitCardReportRef} className="w-[1000px] bg-white p-12 font-sans" style={{ width: '1000px', backgroundColor: '#ffffff' }}>
                    <div className="text-center mb-8 border-b-4 border-purple-900 pb-6">
                        <h1 className="text-5xl font-black text-purple-900 uppercase tracking-wider">AL ISLAH INT.</h1>
                        <p className="text-xl font-bold text-gray-600 mt-2 tracking-widest uppercase">RL - 1628</p>
                        <h2 className="text-2xl font-bold text-gray-800 mt-4 bg-purple-50 inline-block px-6 py-2 rounded-xl border border-purple-200">
                            Pending Fit Card Updates ({selectedCountry})
                        </h2>
                    </div>
                    
                    <table className="w-full border-collapse border-2 border-gray-400 mt-4">
                        <thead>
                            <tr className="bg-gray-200 text-gray-900 text-sm uppercase tracking-wider">
                                <th className="border border-gray-400 p-4 text-center font-black w-[60px]">SL</th>
                                <th className="border border-gray-400 p-4 font-black">Candidate Name</th>
                                <th className="border border-gray-400 p-4 font-black w-[200px] text-center">Passport No</th>
                                <th className="border border-gray-400 p-4 font-black text-center w-[150px]">Reward</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredFitCards.map((item: any, index: number) => (
                                <tr key={item.id} className={`text-base ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
                                    <td className="border border-gray-300 p-4 text-center font-bold text-gray-600">{index + 1}</td>
                                    <td className="border border-gray-300 p-4 font-black text-gray-800 uppercase">{item.name}</td>
                                    <td className="border border-gray-300 p-4 text-center font-mono font-bold text-blue-700">{item.passport_no}</td>
                                    <td className="border border-gray-300 p-4 text-center font-black text-purple-700">500 ৳</td>
                                </tr>
                            ))}
                            <tr className="bg-purple-50">
                                <td colSpan={3} className="border border-gray-400 p-4 text-right font-black uppercase text-purple-900">Total Pending Value</td>
                                <td className="border border-gray-400 p-4 text-center font-black text-xl text-purple-900">
                                    {pendingFitCardValue.toLocaleString()} ৳
                                </td>
                            </tr>
                        </tbody>
                    </table>

                    <div className="mt-10 flex justify-between items-center text-gray-500 font-bold border-t-2 border-gray-200 pt-6">
                        <p className="text-lg">Total Records: <span className="text-black font-black">{filteredFitCards.length}</span></p>
                        <div className="text-right">
                            <p>Report Date: {new Date().toLocaleDateString('en-GB')}</p>
                            <p className="text-xs font-semibold mt-1 uppercase tracking-widest text-gray-400">System Generated Report</p>
                        </div>
                    </div>
                </div>
            </div>

            {/* 🚀 CSS Magic to print only the PDF section nicely */}
            <style dangerouslySetInnerHTML={{__html: `
                @media print {
                    @page { size: A4 portrait; margin: 0; }
                    body * { visibility: hidden; }
                    .print\\:block, .print\\:block * { visibility: visible; }
                    .print\\:block { position: absolute; left: 0; top: 0; width: 100%; }
                    .page-break-after-always { page-break-after: always; break-after: page; }
                }
            `}} />
        </>
    );
}