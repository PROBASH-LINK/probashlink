// ফাইল পাথ: src/app/management/dashboard/passports/workflow/WorkflowReport.tsx
import React from 'react';

// 🚀 Perfect Calendar Day Difference Logic
const getCalendarDays = (dateStr: string) => {
    if (!dateStr) return 0;
    const start = new Date(dateStr);
    const today = new Date();
    const startUtc = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
    const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
    const days = Math.floor((todayUtc - startUtc) / 86400000);
    return days > 0 ? days : 0;
};

export default function WorkflowReport({ displayPassports, issuedFilter, assignedFilter, selectedCountry, reportRef }: any) {
  return (
    <div className="absolute left-[-9999px] top-0 pointer-events-none">
        <div ref={reportRef} className="w-[1200px] bg-white p-12 font-sans" style={{ width: '1200px', backgroundColor: '#ffffff' }}>
            <div className="text-center mb-8 border-b-4 border-blue-900 pb-6">
                <h1 className="text-5xl font-black text-blue-900 uppercase tracking-wider">AL ISLAH INT.</h1>
                <p className="text-xl font-bold text-gray-600 mt-2 tracking-widest uppercase">RL - 1628</p>
                <h2 className="text-2xl font-bold text-gray-800 mt-4 bg-gray-100 inline-block px-6 py-2 rounded-xl border border-gray-200">
                    Workflow Status: <span className="text-blue-700">{issuedFilter.replace('_', ' ')}</span> ({selectedCountry})
                </h2>
            </div>
            
            <table className="w-full border-collapse border-2 border-gray-400">
                <thead>
                    <tr className="bg-gray-200 text-gray-900 text-sm uppercase tracking-wider">
                        <th className="border border-gray-400 p-4 text-center font-black">SL</th>
                        <th className="border border-gray-400 p-4 font-black">Candidate Name</th>
                        <th className="border border-gray-400 p-4 font-black">Passport No</th>
                        
                        {issuedFilter === 'DUE' || issuedFilter === 'EXPIRE' ? (
                            <>
                                <th className="border border-gray-400 p-4 font-black text-orange-700">Passed Days</th>
                                <th className="border border-gray-400 p-4 font-black text-emerald-600">Paid Amount</th>
                                {issuedFilter === 'EXPIRE' && <th className="border border-gray-400 p-4 font-black text-red-700">Days Left</th>}
                            </>
                        ) : issuedFilter === 'ALL_VISAS' ? (
                            <>
                                <th className="border border-gray-400 p-4 font-black">Staff Name</th>
                                <th className="border border-gray-400 p-4 font-black text-purple-700">Manpower</th>
                                <th className="border border-gray-400 p-4 font-black text-orange-700">Passed Days</th>
                            </>
                        ) : (
                            <>
                                <th className="border border-gray-400 p-4 font-black">Staff Name</th>
                                <th className="border border-gray-400 p-4 font-black">Assigned To</th>
                                {/* 🚀 New Iqama Header */}
                                <th className="border border-gray-400 p-4 font-black text-center">Iqama</th>
                                <th className="border border-gray-400 p-4 font-black">Status</th>
                                <th className="border border-gray-400 p-4 font-black">STAY IN</th>
                            </>
                        )}
                    </tr>
                </thead>
                <tbody>
                    {displayPassports.map((item: any, index: number) => {
                        const paidAmount = (item.amount || 0) - (item.due || 0);
                        let daysPassed = 0;
                        if (item.visa_issued_date) {
                            daysPassed = Math.floor(Math.abs(Date.now() - new Date(item.visa_issued_date).getTime()) / (1000 * 60 * 60 * 24));
                        }
                        const daysLeft = 90 - daysPassed;

                        let stayInText = "-";
                        const ksaStatus = item.ksa_status || "In Room";

                        if (ksaStatus === 'In Room') {
                            stayInText = item.in_room_date ? `${getCalendarDays(item.in_room_date)} Days` : `0 Days`;
                        } else if (ksaStatus === 'In Work') {
                            stayInText = item.in_work_date ? `${getCalendarDays(item.in_work_date)} Days` : `0 Days`;
                        }

                        return (
                        <tr key={item.id} className={`text-base ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
                            <td className="border border-gray-300 p-4 text-center font-bold text-gray-600">{index + 1}</td>
                            <td className="border border-gray-300 p-4 font-black text-gray-800 uppercase">
                                {item.name}
                                {issuedFilter === 'COMPLETE' && (
                                    <>
                                        <br/>
                                        <span className="text-xs text-blue-600">[{item.category || "N/A"}]</span>
                                    </>
                                )}
                            </td>
                            <td className="border border-gray-300 p-4 font-mono font-bold text-blue-700">{item.passport_no}</td>
                            
                            {issuedFilter === 'DUE' || issuedFilter === 'EXPIRE' ? (
                                <>
                                    <td className="border border-gray-300 p-4 font-black text-orange-600">{daysPassed} Days</td>
                                    <td className="border border-gray-300 p-4 font-black text-emerald-600">{paidAmount.toLocaleString()} ৳</td>
                                    {issuedFilter === 'EXPIRE' && <td className="border border-gray-300 p-4 font-black text-red-600">{daysLeft > 0 ? `${daysLeft} days` : 'Expired'}</td>}
                                </>
                            ) : issuedFilter === 'ALL_VISAS' ? (
                                <>
                                    <td className="border border-gray-300 p-4 font-bold text-gray-700">{item.staff}</td>
                                    <td className="border border-gray-300 p-4 font-black text-purple-700">{item.bmet_status === 'COMPLETE' ? 'COMPLETE' : 'PENDING'}</td>
                                    <td className="border border-gray-300 p-4 font-black text-orange-600">{daysPassed} Days</td>
                                </>
                            ) : (
                                <>
                                    <td className="border border-gray-300 p-4 font-bold text-gray-700">{item.staff}</td>
                                    <td className="border border-gray-300 p-4 font-black text-indigo-800">{item.ksa_status_note || "-"}</td>
                                    
                                    {/* 🚀 New Iqama Column Logic */}
                                    <td className="border border-gray-300 p-4 font-bold text-center">
                                        {item.iqama_no ? (
                                            <span className="text-emerald-700">{item.iqama_no}</span>
                                        ) : (
                                            <span className="text-orange-600">⚠️ Iqama Pending</span>
                                        )}
                                    </td>

                                    <td className="border border-gray-300 p-4 font-bold text-gray-800">
                                        {ksaStatus}
                                    </td>
                                    <td className={`border border-gray-300 p-4 font-black ${ksaStatus === 'In Work' ? 'text-green-700' : 'text-blue-700'}`}>
                                        {stayInText}
                                    </td>
                                </>
                            )}
                        </tr>
                    )})}
                </tbody>
            </table>

            <div className="mt-10 flex justify-between items-center text-gray-500 font-bold border-t-2 border-gray-200 pt-6">
                <p className="text-lg">Total Records: <span className="text-black font-black">{displayPassports.length}</span></p>
                <div className="text-right">
                    <p>Date: {new Date().toLocaleDateString('en-GB')}</p>
                    <p className="text-xs font-semibold mt-1 uppercase tracking-widest text-gray-400">System Generated Report</p>
                </div>
            </div>
        </div>
    </div>
  );
}