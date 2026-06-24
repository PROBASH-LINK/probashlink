// ফাইল পাথ: src/app/management/dashboard/visa-apply/VisaReportPrint.tsx
import React from 'react';

export default function VisaReportPrint({ 
    reportRef, 
    filteredAndSortedPassports, 
    filterStatus, 
    selectedCountry, 
    renderMedicalValidity 
}: any) {
  return (
    <div className="absolute left-[-9999px] top-0 pointer-events-none">
        <div ref={reportRef} className="w-[1200px] bg-white p-12 font-sans" style={{ width: '1200px', backgroundColor: '#ffffff' }}>
            <div className="text-center mb-8 border-b-4 border-blue-900 pb-6">
                <h1 className="text-5xl font-black text-blue-900 uppercase tracking-wider">AL ISLAH INT.</h1>
                <p className="text-xl font-bold text-gray-600 mt-2 tracking-widest uppercase">RL - 1628</p>
                <h2 className="text-2xl font-bold text-gray-800 mt-4 bg-gray-100 inline-block px-6 py-2 rounded-xl border border-gray-200">
                    Visa Processing Status: <span className="text-blue-700">{filterStatus}</span> ({selectedCountry})
                </h2>
            </div>
            
            <table className="w-full border-collapse border-2 border-gray-400">
                <thead>
                    <tr className="bg-gray-200 text-gray-900 text-sm uppercase tracking-wider">
                        <th className="border border-gray-400 p-4 text-center font-black w-[60px]">SL</th>
                        <th className="border border-gray-400 p-4 font-black">Candidate Name</th>
                        <th className="border border-gray-400 p-4 font-black w-[160px]">Passport No</th>
                        <th className="border border-gray-400 p-4 font-black w-[250px]">Takamol Trade</th>
                        
                        {filterStatus !== 'ISSUE VISA' && (
                            <th className="border border-gray-400 p-4 font-black text-center w-[180px]">Validity</th>
                        )}
                        
                        <th className="border border-gray-400 p-4 font-black w-[180px]">Status</th>
                    </tr>
                </thead>
                <tbody>
                    {filteredAndSortedPassports.map((item: any, index: number) => (
                        <tr key={item.id} className={`text-base ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
                            <td className="border border-gray-300 p-4 text-center font-bold text-gray-600">{index + 1}</td>
                            <td className="border border-gray-300 p-4 font-black text-gray-800 uppercase">{item.name}</td>
                            <td className="border border-gray-300 p-4 font-mono font-bold text-blue-700">{item.passport_no}</td>
                            <td className="border border-gray-300 p-4 font-bold text-gray-700">{item.takamol_status || "-"}</td>
                            
                            {filterStatus !== 'ISSUE VISA' && (
                                <td className="border border-gray-300 p-4 text-center font-bold">
                                    {renderMedicalValidity(item.medical_date)}
                                </td>
                            )}

                            <td className={`border border-gray-300 p-4 font-black ${item.visa_submission_status === 'ISSUE VISA' ? 'text-blue-700' : 'text-gray-800'}`}>
                                {item.visa_submission_status || "MOFA DONE"}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>

            <div className="mt-10 flex justify-between items-center text-gray-500 font-bold border-t-2 border-gray-200 pt-6">
                <p className="text-lg">Total Records: <span className="text-black font-black">{filteredAndSortedPassports.length}</span></p>
                <div className="text-right">
                    <p>Date: {new Date().toLocaleDateString('en-GB')}</p>
                    <p className="text-xs font-semibold mt-1 uppercase tracking-widest text-gray-400">System Generated Report</p>
                </div>
            </div>
        </div>
    </div>
  );
}