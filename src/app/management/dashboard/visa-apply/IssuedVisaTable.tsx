"use client";
import type { VisaPassport, VisaTableHandlers } from './useVisaApplyLogic';
import { derivePassportBalance } from '@/lib/finance/passport-balance';
import {visaCopyStatus} from '@/lib/passports/tracking';
import {useState} from 'react';


import { visaAge, visaAgeLabel, visaAgeNeedsReview } from '@/lib/passports/visa-age';
import { escapeHtml } from "@/lib/security/html";
import { CheckCircle2, Send, User, Calendar } from "lucide-react";
import Swal from "sweetalert2";

export default function IssuedVisaTable({ data, handlers }: {data: VisaPassport[]; handlers: VisaTableHandlers}) {
    const { handleReceivePP, handleInlineUpdate } = handlers;
    const [copyFilter, setCopyFilter] = useState('all');
    const visible = data.filter(row => copyFilter === 'all' || visaCopyStatus(row) === copyFilter);

    const handleMarkDelivered = async (item: VisaPassport) => {
        const { value: selectedDate, isConfirmed } = await Swal.fire({
            title: 'ফ্লাইটের তারিখ নিশ্চিত করুন',
            html: `
              <p class="text-sm text-ink-gray-500 mb-4"><b>${escapeHtml(item.name)}</b> এর ফ্লাইটের সঠিক তারিখটি নির্বাচন করুন।</p>
              <input type="date" id="flight-date" class="w-full p-3 border-2 border-emerald-500 rounded-lg outline-none font-bold text-ink-gray-800" value="${escapeHtml(new Date().toISOString().split('T')[0])}" />
            `,
            icon: 'question',
            showCancelButton: true,
            confirmButtonColor: '#059669',
            cancelButtonColor: '#64748b',
            confirmButtonText: 'Delivered মার্ক করুন',
            cancelButtonText: 'বাতিল',
            preConfirm: () => (document.getElementById('flight-date') as HTMLInputElement).value
        });

        if (isConfirmed && selectedDate) {
            await handleInlineUpdate(item.id, 'flight_date', selectedDate);
            await handleInlineUpdate(item.id, 'is_delivered', true);
        }
    };

    if(data.length === 0) return <div className="text-center py-20 text-ink-gray-600 font-bold mx-4 md:mx-0 bg-surface-white md:bg-transparent rounded-xl md:border-0 border mt-4">No Issued Visas found.</div>;

    return (
        <div className="w-full">
            <label className="mb-3 flex flex-wrap items-center gap-2 text-sm font-medium">
                Visa copy on this list
                <select className="rounded-md border border-line-gray-300 bg-surface-white p-2"
                    value={copyFilter} onChange={event => setCopyFilter(event.target.value)}>
                    <option value="all">All records</option>
                    <option value="pending">Copy pending</option>
                    <option value="recorded">Copy recorded</option>
                    <option value="unavailable">Copy status unavailable</option>
                </select>
            </label>
            {visible.length === 0 && <p role="status" className="my-3 text-sm">No records match this visa copy filter.</p>}
            {/* 💻 DESKTOP VIEW */}
            <div className="hidden md:block overflow-x-auto shadow-md rounded-lg border border-line-blue-200 animate-in fade-in mt-4">
                <table className="w-full border-collapse text-left text-sm whitespace-nowrap">
                    <thead className="bg-surface-blue-50 text-ink-blue-800 font-black text-xs print:text-[10px] uppercase tracking-wider border-b-2 border-line-blue-200">
                        <tr>
                            <th className="border border-line-blue-200 px-4 py-4 text-center w-12">SL</th>
                            <th className="border border-line-blue-200 px-4 py-4 min-w-[200px]">Candidate Details</th>
                            <th className="border border-line-blue-200 px-4 py-4 min-w-[150px]">Staff</th>
                            <th className="border border-line-blue-200 px-4 py-4 text-center w-36">Visa Issue Date</th>
                            <th className="border border-line-blue-200 px-4 py-4 text-center w-32">Days Passed</th>
                            <th className="border border-line-blue-200 px-4 py-4 text-center w-40">Payment Status</th>
                            <th className="border border-line-blue-200 px-4 py-4 text-center w-52">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-line-gray-100 bg-surface-white">
                        {visible.map((item, index) => {
                            const { paid: paidAmount } = derivePassportBalance(item);
                            const age = visaAge(item.visa_issued_date);

                            const isPaymentDue = paidAmount !== null && paidAmount < 50000;
                            const isExpiring = visaAgeNeedsReview(age);

                            return (
                                <tr key={item.id} className="hover:bg-surface-blue-50/30 transition-colors">
                                    <td className="border border-line-blue-100 px-4 py-4 text-center font-bold text-ink-gray-500">{index + 1}</td>
                                    <td className="border border-line-blue-100 px-4 py-4">
                                        <p className="font-black text-ink-gray-800 uppercase">{item.name}</p>
                                        <p className="font-mono font-bold text-ink-blue-700 mt-1">🛂 {item.passport_no}</p>
                                    </td>
                                    <td className="border border-line-blue-100 px-4 py-4 font-bold text-ink-gray-600">{item.staff}</td>

                                    <td className="border border-line-blue-100 px-4 py-4 text-center">
                                        <span className="bg-surface-gray-100 px-3 py-1.5 rounded-lg text-xs print:text-[11px] font-bold text-ink-gray-700">
                                            {item.visa_issued_date ? new Date(item.visa_issued_date).toLocaleDateString('en-GB') : "N/A"}
                                        </span>
                                    </td>

                                    <td className="border border-line-blue-100 px-4 py-4 text-center">
                                        <span className={`px-3 py-1.5 rounded-lg text-xs print:text-[11px] font-black ${isExpiring ? 'bg-surface-red-100 text-ink-red-700 border border-line-red-200' : 'bg-surface-blue-50 text-ink-blue-700'}`}>
                                            {visaAgeLabel(age)}
                                        </span>
                                    </td>

                                    <td className="border border-line-blue-100 px-4 py-4 text-center">
                                        <div className="flex flex-col items-center justify-center gap-1.5 w-full">
                                            <span className="text-xs print:text-[10px] font-black text-ink-emerald-700 uppercase">Paid: {paidAmount?.toLocaleString() ?? '—'} ৳</span>
                                            {isPaymentDue ? (
                                                <span className="text-xs print:text-[9px] font-black text-ink-red-700 bg-surface-red-50 px-2 py-0.5 rounded border border-line-red-200 animate-pulse flex items-center gap-1">⚠️ Payment Due Alert</span>
                                            ) : (
                                                <span className="text-xs print:text-[9px] font-bold text-ink-gray-600 bg-surface-gray-100 px-2 py-0.5 rounded border border-line-gray-200">{paidAmount === null ? 'জমার তথ্য যাচাই প্রয়োজন' : '✅ প্রাথমিক জমা সম্পন্ন'}</span>
                                            )}
                                        </div>
                                    </td>

                                    <td className="border border-line-blue-100 p-2 text-center">
                                        <div className="flex items-center gap-1.5 h-full">
                                            <button onClick={() => handleReceivePP(item)} className="bg-gray-800 hover:bg-black text-white p-2.5 rounded-lg transition-transform active:scale-95 shadow-md flex justify-center items-center" title="Receive PP">
                                                <CheckCircle2 size={16}/>
                                            </button>

                                            <button onClick={() => handleMarkDelivered(item)} className="flex-1 bg-action-emerald-600 hover:bg-emerald-700 text-white py-2.5 rounded-lg text-xs print:text-[10px] font-black uppercase transition-transform active:scale-95 shadow-md flex justify-center items-center gap-1.5">
                                                <Send size={14}/> Delivered
                                            </button>


                                        </div>
                                    </td>
                                </tr>
                            )
                        })}
                    </tbody>
                </table>
            </div>

            {/* 📱 MOBILE VIEW */}
            <div className="md:hidden flex flex-col gap-4 mt-4 animate-in fade-in duration-300">
                {visible.map((item, index) => {
                    const { paid: paidAmount } = derivePassportBalance(item);
                    const age = visaAge(item.visa_issued_date);

                    const isPaymentDue = paidAmount !== null && paidAmount < 50000;
                    const isExpiring = visaAgeNeedsReview(age);

                    return (
                        <div key={`mob-issued-${item.id}`} className={`p-5 rounded-2xl shadow-sm border ${isExpiring ? 'bg-surface-red-50 border-line-red-200' : 'bg-surface-white border-line-blue-100'} relative transition-colors`}>

                            <div className="flex justify-between items-start mb-4 border-b border-line-gray-100 pb-3">
                                <div>
                                    <span className="text-xs print:text-[10px] font-black bg-slate-800 text-white px-2 py-0.5 rounded mr-2 align-middle">#{index + 1}</span>
                                    <span className="font-black text-ink-gray-900 uppercase text-base leading-tight block mt-1">{item.name}</span>
                                </div>
                                <span className="font-mono font-bold text-ink-blue-700 text-xs bg-surface-blue-50 px-2 py-1 rounded border border-line-blue-200 block whitespace-nowrap mt-1">
                                    {item.passport_no}
                                </span>
                            </div>

                            <div className="grid grid-cols-2 gap-3 mb-4 text-xs">
                                <div>
                                    <p className="text-ink-gray-600 text-xs print:text-[9px] uppercase font-bold mb-0.5 flex items-center gap-1"><User size={10}/> Staff</p>
                                    <p className="font-bold text-ink-gray-700">{item.staff}</p>
                                </div>
                                <div>
                                    <p className="text-ink-gray-600 text-xs print:text-[9px] uppercase font-bold mb-0.5 flex items-center gap-1"><Calendar size={10}/> Issue Date</p>
                                    <p className="font-black text-ink-indigo-700">{item.visa_issued_date ? new Date(item.visa_issued_date).toLocaleDateString('en-GB') : "N/A"}</p>
                                </div>
                            </div>

                            <div className="flex justify-between items-center bg-surface-gray-50 p-3 rounded-xl border border-line-gray-100 mb-4">
                                <span className={`text-xs print:text-[10px] font-black ${isExpiring ? 'text-ink-red-600' : 'text-ink-blue-700'}`}>
                                    {visaAgeLabel(age)}
                                </span>
                                <div className="flex flex-col items-end gap-1">
                                    <span className="text-xs print:text-[10px] font-black text-ink-emerald-700">Paid: {paidAmount?.toLocaleString() ?? '—'} ৳</span>
                                    {isPaymentDue && <span className="text-xs print:text-[9px] font-black text-ink-red-700 bg-surface-red-50 px-2 py-0.5 rounded border border-line-red-200 animate-pulse">⚠️ Due Alert</span>}
                                </div>
                            </div>

                            <div className="pt-4 border-t border-dashed border-line-gray-200 flex items-center gap-2">
                                <button onClick={() => handleReceivePP(item)} className="bg-gray-800 hover:bg-black text-white p-3 rounded-xl transition-transform active:scale-95 shadow-md flex justify-center items-center" title="Receive PP">
                                    <CheckCircle2 size={18}/>
                                </button>

                                <button onClick={() => handleMarkDelivered(item)} className="flex-1 bg-action-emerald-600 hover:bg-emerald-700 text-white py-3 rounded-xl text-xs font-black uppercase transition-transform active:scale-95 shadow-md flex justify-center items-center gap-1.5">
                                    <Send size={16}/> Delivered
                                </button>


                            </div>

                        </div>
                    );
                })}
            </div>
        </div>
    );
}
