import type { VisaPassport } from './useVisaApplyLogic';
import React from 'react';

export default function VisaReportPrint({
    reportRef,
    filteredAndSortedPassports = [],
    filterStatus,
    selectedCountry,
    renderMedicalValidity,
    activeTab = 'APPLY'
}: {reportRef: React.RefObject<HTMLDivElement | null>; filteredAndSortedPassports?: VisaPassport[]; filterStatus: string; selectedCountry: string; renderMedicalValidity?: (date: string | null) => React.ReactNode; activeTab?: "APPLY" | "ISSUED" | "IQAMA"}) {

  const calculateFlightDays = (flightDate: string | null) => {
      if (!flightDate) return <span className="text-ink-gray-600">N/A</span>;

      const flight = new Date(flightDate);
      flight.setHours(0, 0, 0, 0);
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const diffTime = today.getTime() - flight.getTime();
      const days = Math.round(diffTime / (1000 * 60 * 60 * 24));

      if (days >= 75) {
          return <span className="text-ink-red-600 font-black">{days} Days (Alert!)</span>;
      } else if (days >= 45) {
          return <span className="text-ink-red-500 font-black">{days} Days Passed</span>;
      } else if (days >= 20) {
          return <span className="text-ink-orange-500 font-black">{days} Days Passed</span>;
      } else {
          return <span className="text-ink-emerald-600 font-black">{days} Days Passed</span>;
      }
  };

  return (
    <div className="absolute left-[-9999px] top-0 pointer-events-none">

        {/* 🌟 1. MAIN COMPLETE REPORT (For Download PNG) */}
        <div ref={reportRef} className="theme-paper w-[1200px] bg-surface-white p-12 font-sans" style={{ width: '1200px', backgroundColor: '#ffffff' }}>
            <div className="text-center mb-8 border-b-4 border-blue-900 pb-6">
                <h1 className="text-5xl font-black text-ink-blue-900 uppercase tracking-wider">AL ISLAH INT.</h1>
                <p className="text-xl font-bold text-ink-gray-600 mt-2 tracking-widest uppercase">RL - 1628</p>
                <h2 className="text-2xl font-bold text-ink-gray-800 mt-4 bg-surface-gray-100 inline-block px-6 py-2 rounded-xl border border-line-gray-200">
                    {activeTab === 'IQAMA' ? 'Pending Iqama List' : `Visa Processing Status: ${filterStatus}`} ({selectedCountry})
                </h2>
                {activeTab === 'IQAMA' && (
                    <p className="text-ink-red-700 font-bold mt-2 text-lg">দয়া করে উপরের লিস্টের ইকামা গুলো দ্রুত দেওয়ার ব্যবস্থা করুন।</p>
                )}
            </div>

            <table className="w-full border-collapse border-2 border-gray-400">
                <thead>
                    {activeTab === 'IQAMA' ? (
                        <tr className="bg-surface-gray-200 text-ink-gray-900 text-sm uppercase tracking-wider">
                            <th className="border border-gray-400 p-4 text-center font-black w-[60px]">SL</th>
                            <th className="border border-gray-400 p-4 font-black">Candidate Name</th>
                            <th className="border border-gray-400 p-4 font-black w-[200px]">Passport No</th>
                            <th className="border border-gray-400 p-4 font-black text-center w-[180px]">Flight Days</th>
                            <th className="border border-gray-400 p-4 font-black text-center w-[250px]">Iqama Number</th>
                        </tr>
                    ) : (
                        <tr className="bg-surface-gray-200 text-ink-gray-900 text-sm uppercase tracking-wider">
                            <th className="border border-gray-400 p-4 text-center font-black w-[60px]">SL</th>
                            <th className="border border-gray-400 p-4 font-black">Candidate Name</th>
                            <th className="border border-gray-400 p-4 font-black w-[160px]">Passport No</th>
                            <th className="border border-gray-400 p-4 font-black w-[250px]">{activeTab === 'ISSUED' ? 'Staff' : 'Takamol Trade'}</th>
                            {activeTab === 'APPLY' && <th className="border border-gray-400 p-4 font-black text-center w-[180px]">Validity</th>}
                            {activeTab === 'ISSUED' && <th className="border border-gray-400 p-4 font-black text-center w-[180px]">Visa Issue Date</th>}
                            <th className="border border-gray-400 p-4 font-black w-[180px]">Status</th>
                        </tr>
                    )}
                </thead>
                <tbody>
                    {(filteredAndSortedPassports || []).map((item, index) => {
                        const rowBg = item.is_important ? 'bg-surface-red-50' : (index % 2 === 0 ? 'bg-surface-white' : 'bg-surface-gray-50');

                        return activeTab === 'IQAMA' ? (
                            <tr key={item.id} className={`text-base ${rowBg}`}>
                                <td className="border border-line-gray-300 p-4 text-center font-bold text-ink-gray-600">{index + 1}</td>
                                <td className="border border-line-gray-300 p-4 font-black text-ink-gray-800 uppercase">{item.name}</td>
                                <td className="border border-line-gray-300 p-4 font-mono font-bold text-ink-blue-700">{item.passport_no}</td>
                                <td className="border border-line-gray-300 p-4 text-center">{calculateFlightDays(item.flight_date)}</td>
                                <td className="border border-line-gray-300 p-4 text-center font-bold text-gray-300 border-dashed border-2"></td>
                            </tr>
                        ) : (
                            <tr key={item.id} className={`text-base ${rowBg}`}>
                                <td className="border border-line-gray-300 p-4 text-center font-bold text-ink-gray-600">{index + 1}</td>
                                <td className="border border-line-gray-300 p-4 font-black text-ink-gray-800 uppercase flex items-center gap-3">
                                    {item.name}
                                    {/* 🚀 UPDATE: HOLD Button text changed to জরুরী */}
                                    {item.is_important && <span className="text-[12px] bg-surface-red-100 text-ink-red-700 px-2 py-1 rounded border border-line-red-300 font-black tracking-widest whitespace-nowrap">🛑 জরুরী</span>}
                                </td>
                                <td className="border border-line-gray-300 p-4 font-mono font-bold text-ink-blue-700">{item.passport_no}</td>

                                {activeTab === 'ISSUED' ? (
                                    <td className="border border-line-gray-300 p-4 font-bold text-ink-gray-700">{item.staff || "-"}</td>
                                ) : (
                                    <td className="border border-line-gray-300 p-4 font-bold text-ink-gray-700">{item.takamol_status || "-"}</td>
                                )}

                                {activeTab === 'APPLY' && (
                                    <td className="border border-line-gray-300 p-4 text-center font-bold">
                                        {renderMedicalValidity?.(item.medical_date)}
                                    </td>
                                )}
                                {activeTab === 'ISSUED' && (
                                    <td className="border border-line-gray-300 p-4 text-center font-bold text-ink-indigo-700">
                                        {item.visa_issued_date ? new Date(item.visa_issued_date).toLocaleDateString('en-GB') : "N/A"}
                                    </td>
                                )}

                                <td className={`border border-line-gray-300 p-4 font-black ${item.visa_submission_status === 'ISSUE VISA' ? 'text-ink-blue-700' : 'text-ink-gray-800'}`}>
                                    {item.visa_submission_status || "MOFA DONE"}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>

            <div className="mt-10 flex justify-between items-center text-ink-gray-500 font-bold border-t-2 border-line-gray-200 pt-6">
                <p className="text-lg">Total Records: <span className="text-ink-black font-black">{(filteredAndSortedPassports || []).length}</span></p>
                <div className="text-right">
                    <p>Date: {new Date().toLocaleDateString('en-GB')}</p>
                    <p className="text-xs font-semibold mt-1 uppercase tracking-widest text-ink-gray-600">System Generated Report</p>
                </div>
            </div>
        </div>

    </div>
  );
}
