import {workflowPassport} from './workflow-types';
// ফাইল পাথ: src/app/management/dashboard/passports/workflow/WorkflowReport.tsx
import { derivePassportBalance } from '@/lib/finance/passport-balance';
import { visaAge, visaAgeLabel, visaAgeNeedsReview } from '@/lib/passports/visa-age';
import React from 'react';
import Image from 'next/image';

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

export default function WorkflowReport({ displayPassports, issuedFilter, assignedFilter, selectedCountry, reportRef, brand, page = 0, totalCount, searchTerm = '' }: {displayPassports: Record<string, unknown>[]; issuedFilter: string; assignedFilter?: string; selectedCountry: string; reportRef: React.RefObject<HTMLDivElement | null>; brand?: {logo?: string; name: string; affiliation?: string; license?: string}; page?: number; totalCount?: number; searchTerm?: string}) {
  return (
    <div className="absolute left-[-9999px] top-0 pointer-events-none">
        <div ref={reportRef} className="theme-paper w-[1200px] bg-surface-white p-12 font-sans" style={{ width: '1200px', backgroundColor: '#ffffff' }}>
            <div className="text-center mb-8 border-b-4 border-blue-900 pb-6">
                {brand?.logo&&<Image src={brand.logo} alt={brand.name} width={110} height={110} unoptimized loading="eager" style={{width:110,height:110,objectFit:'contain',background:'#fff',margin:'0 auto 18px'}}/>}
                <h1 className="text-5xl font-black text-ink-blue-900 uppercase tracking-wider">{brand?.name ?? 'AL ISLAH INT.'}</h1>
                <p className="text-xl font-bold text-ink-gray-600 mt-2 tracking-widest uppercase">{brand?.affiliation ?? brand?.license ?? 'RL - 1628'}</p>
                <h2 className="text-2xl font-bold text-ink-gray-800 mt-4 bg-surface-gray-100 inline-block px-6 py-2 rounded-xl border border-line-gray-200">
                    Workflow Status: <span className="text-ink-blue-700">{issuedFilter === 'EXPIRE' ? 'REVIEW VISA AGE (75+ DAYS)' : issuedFilter.replace('_', ' ')}</span> ({selectedCountry})
                </h2>
                <p className="text-base font-bold text-ink-gray-700 mt-3">Current page only · Page {page + 1} · {displayPassports.length} rows{Number.isSafeInteger(totalCount) ? ` · ${totalCount} matched records` : ''}</p>
                {searchTerm && <p className="text-sm text-ink-gray-600">Search: {searchTerm}</p>}
            </div>

            <table className="w-full border-collapse border-2 border-gray-400">
                <thead>
                    <tr className="bg-surface-gray-200 text-ink-gray-900 text-sm uppercase tracking-wider">
                        <th className="border border-gray-400 p-4 text-center font-black">SL</th>
                        <th className="border border-gray-400 p-4 font-black">Candidate Name</th>
                        <th className="border border-gray-400 p-4 font-black">Passport No</th>

                        {issuedFilter === 'DUE' || issuedFilter === 'EXPIRE' ? (
                            <>
                                <th className="border border-gray-400 p-4 font-black text-ink-orange-700">Time since issue</th>
                                <th className="border border-gray-400 p-4 font-black text-ink-emerald-700">Paid Amount</th>
                                {issuedFilter === 'EXPIRE' && <th className="border border-gray-400 p-4 font-black text-ink-red-700">Validity review</th>}
                            </>
                        ) : issuedFilter === 'ALL_VISAS' ? (
                            <>
                                <th className="border border-gray-400 p-4 font-black">Staff Name</th>
                                <th className="border border-gray-400 p-4 font-black text-ink-purple-700">Manpower</th>
                                <th className="border border-gray-400 p-4 font-black text-ink-orange-700">Time since issue</th>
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
                    {displayPassports.map(workflowPassport).map((item, index) => {
                        const balance = derivePassportBalance(item);
                      const paidAmount = balance.paid;
                        const age = visaAge(item.visa_issued_date);
                        

                        let stayInText = "-";
                        const ksaStatus = item.ksa_status || "In Room";

                        if (ksaStatus === 'In Room') {
                            stayInText = item.in_room_date ? `${getCalendarDays(item.in_room_date)} Days` : `0 Days`;
                        } else if (ksaStatus === 'In Work') {
                            stayInText = item.in_work_date ? `${getCalendarDays(item.in_work_date)} Days` : `0 Days`;
                        }

                        return (
                        <tr key={item.id} className={`text-base ${index % 2 === 0 ? 'bg-surface-white' : 'bg-surface-gray-50'}`}>
                            <td className="border border-line-gray-300 p-4 text-center font-bold text-ink-gray-600">{index + 1}</td>
                            <td className="border border-line-gray-300 p-4 font-black text-ink-gray-800 uppercase">
                                {item.name}
                                {issuedFilter === 'COMPLETE' && (
                                    <>
                                        <br/>
                                        <span className="text-xs text-ink-blue-600">[{item.category || "N/A"}]</span>
                                    </>
                                )}
                            </td>
                            <td className="border border-line-gray-300 p-4 font-mono font-bold text-ink-blue-700">{item.passport_no}</td>

                            {issuedFilter === 'DUE' || issuedFilter === 'EXPIRE' ? (
                                <>
                                    <td className="border border-line-gray-300 p-4 font-black text-ink-orange-600">{visaAgeLabel(age)}</td>
                                    <td className="border border-line-gray-300 p-4 font-black text-ink-emerald-600">{paidAmount === null ? '—' : paidAmount.toLocaleString('en-US')} ৳</td>
                                    {issuedFilter === 'EXPIRE' && <td className="border border-line-gray-300 p-4 font-black text-ink-red-600">{visaAgeNeedsReview(age) ? '75+ days since issue; check actual expiry' : 'Review issue date'}</td>}
                                </>
                            ) : issuedFilter === 'ALL_VISAS' ? (
                                <>
                                    <td className="border border-line-gray-300 p-4 font-bold text-ink-gray-700">{item.staff}</td>
                                    <td className="border border-line-gray-300 p-4 font-black text-ink-purple-700">{item.bmet_status === 'COMPLETE' ? 'COMPLETE' : 'PENDING'}</td>
                                    <td className="border border-line-gray-300 p-4 font-black text-ink-orange-600">{visaAgeLabel(age)}</td>
                                </>
                            ) : (
                                <>
                                    <td className="border border-line-gray-300 p-4 font-bold text-ink-gray-700">{item.staff}</td>
                                    <td className="border border-line-gray-300 p-4 font-black text-ink-indigo-800">{item.ksa_status_note || "-"}</td>

                                    {/* 🚀 New Iqama Column Logic */}
                                    <td className="border border-line-gray-300 p-4 font-bold text-center">
                                        {item.iqama_no ? (
                                            <span className="text-ink-emerald-700">{item.iqama_no}</span>
                                        ) : (
                                            <span className="text-ink-orange-600">⚠️ Iqama Pending</span>
                                        )}
                                    </td>

                                    <td className="border border-line-gray-300 p-4 font-bold text-ink-gray-800">
                                        {ksaStatus}
                                    </td>
                                    <td className={`border border-line-gray-300 p-4 font-black ${ksaStatus === 'In Work' ? 'text-ink-green-700' : 'text-ink-blue-700'}`}>
                                        {stayInText}
                                    </td>
                                </>
                            )}
                        </tr>
                    )})}
                </tbody>
            </table>

            <div className="mt-10 flex justify-between items-center text-ink-gray-500 font-bold border-t-2 border-line-gray-200 pt-6">
                <p className="text-lg">Rows on this page: <span className="text-ink-black font-black">{displayPassports.length}</span></p>
                <div className="text-right">
                    <p>Date: {new Date().toLocaleDateString('en-GB')}</p>
                    <p className="text-xs font-semibold mt-1 uppercase tracking-widest text-ink-gray-600">System Generated Report</p>
                </div>
            </div>
        </div>
    </div>
  );
}
