// ফাইল পাথ: src/app/management/dashboard/passports/PassportTable.tsx
import { derivePassportBalance } from '@/lib/finance/passport-balance';
import type {Dispatch,SetStateAction}from 'react';
import type {PassportRecord as PassportTableRow} from '@/components/passports/passport-types';
type PassportTableProps={language?:'bn'|'en';passports:PassportTableRow[];totalCount:number;page:number;setPage:Dispatch<SetStateAction<number>>;ITEMS_PER_PAGE:number;currentUser?:{role?:string;name?:string};handleOpenCosting?:(passport:PassportTableRow)=>void;handleViewDetails?:(passport:PassportTableRow)=>void;handleViewScan?:(id:number)=>void;handleOpenEdit?:(passport:PassportTableRow)=>void;isNewEntry?:unknown};

export default function PassportTable({
    language='en',
    passports,
    totalCount,
    page,
    setPage,
    ITEMS_PER_PAGE,
    currentUser,
    handleOpenCosting,
    handleViewScan,
    handleOpenEdit,
    handleViewDetails
}: PassportTableProps) {

    const t=(bn:string,en:string)=>language==='bn'?bn:en;

    // 🚀 ফিক্সড লজিক: ১ জুন বা তার পরের এন্ট্রি এবং ID 1231 থেকে শুরু
    const checkIsNew = (uniqueId: unknown, dateString: unknown) => {
        if (!uniqueId || !dateString) return false;

        const numOnly = String(uniqueId).replace(/\D/g, '');
        if (!numOnly) return false;

        const numId = parseInt(numOnly, 10);
        const entryDate = new Date(String(dateString));
        const targetDate = new Date('2026-06-01'); // ১ জুন ২০২৬

        // 🚀 শর্ত: তারিখ ১ জুন বা তার পর হতে হবে, এবং ID 1231 বা তার বেশি হতে হবে
        return entryDate >= targetDate && numId >= 1231;
    };

    return (
        <>
            {/* Desktop View Table */}
            <div className={`hidden md:block bg-surface-white rounded-2xl shadow-sm border ${currentUser?.role==='Staff'?'overflow-x-auto':'overflow-hidden'}`}>
                <table className="w-full text-left text-sm whitespace-nowrap">
                    <thead className="bg-surface-gray-50 text-ink-gray-600 font-bold border-b text-xs print:text-[10px] uppercase">
                        <tr>
                            <th className="px-6 py-4">{t('আইডি ও ক্যাটাগরি','ID & Category')}</th>
                            <th className="px-6 py-4">{t('নাম ও পাসপোর্ট','Name & Passport')}</th>
                            <th className="px-6 py-4">{t('তারিখ ও স্টাফ','Date & Staff')}</th>
                            <th className="px-6 py-4 text-center">{t('স্ট্যাটাস ও মোট','Status & Total')}</th>
                            <th className="px-6 py-4 text-center">{t('পরিশোধ ও বাকি','Paid & Due')}</th>
                            <th className="px-6 py-4 text-center">{t('করণীয়','Action')}</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-line-gray-100">
                        {passports.map(item => {
                            const { amount, paid, receivable: due } = derivePassportBalance(item);

                            return (
                                <tr key={item.id} className="hover:bg-surface-blue-50/50 transition">
                                    <td className="px-6 py-4">
                                        <div className="flex flex-col">
                                            <span className="font-bold text-ink-blue-700 font-mono text-sm flex items-center">
                                                #{item.unique_id}
                                                {/* 🚀 Updated NEW Logic with Date */}
                                                {checkIsNew(item.unique_id, item.date) && <span className="text-ink-red-700 text-xs print:text-[10px] ml-1 font-black tracking-wider">-NEW</span>}
                                            </span>
                                            <span className="text-xs print:text-[10px] text-ink-gray-600 font-bold uppercase mt-0.5">{item.category}</span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex flex-col">
                                            <span className="font-extrabold text-ink-gray-800 uppercase flex items-center gap-2">
                                                {item.name}
                                                {item.is_free_medical && <span className="text-xs print:text-[9px] bg-surface-green-100 text-ink-green-700 px-1.5 py-0.5 rounded border border-line-green-200">🎁 Free GAMCA</span>}
                                            </span>
                                            <span className="text-xs text-ink-gray-600 font-mono">🛂 {item.passport_no}</span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex flex-col">
                                            <span className="font-semibold text-ink-gray-700">{item.date}</span>
                                            <span className="text-xs print:text-[10px] text-ink-gray-500 font-bold bg-surface-gray-100 inline-block px-2 py-0.5 rounded mt-1 w-fit">{item.staff}</span>
                                        </div>
                                    </td>

                                    <td className="px-6 py-4 text-center">
                                        <div className="flex flex-col items-center justify-center gap-1.5 w-full max-w-[130px] mx-auto">
                                            <span className={`text-xs print:text-[9px] font-bold px-2 py-0.5 rounded uppercase border w-full text-center ${
                                                item.status === 'Visa Requested' ? 'bg-surface-orange-100 text-ink-orange-700 border-line-orange-200' :
                                                (item.status === 'Visa Issued' || item.status === 'Delivered') ? 'bg-surface-green-100 text-ink-green-700 border-line-green-200' :
                                                item.status === 'Active' ? 'bg-surface-blue-100 text-ink-blue-700 border-line-blue-200' : 'bg-surface-gray-100 text-ink-gray-600 border-line-gray-200'
                                            }`}>
                                                {item.status}
                                            </span>
                                            <span className="text-xs print:text-[10px] font-black text-ink-slate-600 uppercase tracking-wider bg-surface-slate-50 px-2 py-0.5 rounded border border-line-slate-100 w-full text-center">
                                                T: {amount?.toLocaleString() ?? '—'} ৳
                                            </span>
                                        </div>
                                    </td>

                                    <td className="px-6 py-4 text-center">
                                        <div className="flex flex-col justify-center gap-1.5 w-full max-w-[120px] mx-auto">
                                            <div className="flex justify-between items-center text-xs print:text-[10px] font-black uppercase">
                                                <span className="text-ink-gray-600">Paid:</span>
                                                <span className="text-ink-green-700">{paid?.toLocaleString() ?? '—'} ৳</span>
                                            </div>
                                            <div className="flex justify-between items-center text-xs print:text-[10px] font-black uppercase border-t border-dashed border-line-gray-200 pt-1">
                                                <span className="text-ink-gray-600">Due:</span>
                                                <span className={(due ?? 0) > 0 ? "text-ink-red-500" : "text-ink-gray-600"}>{(due ?? 0) > 0 ? `${due?.toLocaleString()} ৳` : due === null ? '—' : '0 ৳'}</span>
                                            </div>
                                        </div>
                                    </td>

                                    <td className="px-6 py-4 text-center">
                                        <div className="flex justify-center gap-2">
                                            {handleViewScan && <button onClick={() => handleViewScan(item.id)} className="w-8 h-8 flex items-center justify-center bg-surface-gray-100 rounded-full hover:bg-surface-gray-200 transition shadow-sm" title="View Scan">👁️</button>}
                                            {handleViewDetails && <button type="button" onClick={() => handleViewDetails(item)} aria-label={`View registration details for ${item.name}`} className="px-2 h-8 text-xs font-bold bg-surface-blue-50 text-ink-blue-700 rounded-lg" title="Registration details">Details</button>}

                                            {handleOpenEdit && (currentUser?.role === 'Admin' || currentUser?.role === 'HR' || currentUser?.role === 'Operations') && (
                                                <button onClick={() => handleOpenEdit(item)} aria-label={`Edit passport information for ${item.name}`} className="w-8 h-8 flex items-center justify-center bg-surface-blue-50 text-ink-blue-700 rounded-full hover:bg-surface-blue-100 transition shadow-sm" title="Edit">✏️</button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
                <div className="flex justify-between items-center bg-surface-gray-50 p-4 border-t">
                    <p className="text-xs print:text-[10px] font-bold text-ink-gray-600 uppercase">Records: {totalCount}</p>
                    <div className="flex gap-2">
                        <button disabled={page === 0} onClick={() => setPage((p: number) => p - 1)} className="px-4 py-1.5 bg-surface-white border rounded-xl text-xs font-bold disabled:opacity-30 shadow-sm transition active:scale-95">Prev</button>
                        <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage((p: number) => p + 1)} className="px-4 py-1.5 bg-action-blue-600 text-white rounded-xl text-xs font-bold disabled:opacity-30 shadow-sm transition active:scale-95">{t('পরের পাতা','Next')}</button>
                    </div>
                </div>
            </div>

            {/* Mobile View */}
            <div className="md:hidden space-y-4">
                {passports.map(item => {
                    const { paid, receivable: due } = derivePassportBalance(item);

                    return (
                        <div key={item.id} className="bg-surface-white p-5 rounded-2xl shadow-sm border border-line-gray-100 relative">
                            <div className="flex justify-between items-start mb-2">
                                <span className="text-ink-blue-700 font-mono font-bold text-xs print:text-[11px] bg-surface-blue-50 px-2.5 py-1 rounded-md flex items-center">
                                    #{item.unique_id}
                                    {/* 🚀 Updated NEW Logic with Date */}
                                    {checkIsNew(item.unique_id, item.date) && <span className="text-ink-red-700 text-xs print:text-[8px] ml-1 font-black tracking-wider">-NEW</span>}
                                </span>
                                <div className="flex items-center gap-2">
                                    {typeof handleOpenCosting==='function'&&(currentUser?.role === 'Admin' || currentUser?.name === 'Shahin HR') && (
                                        <button onClick={() => handleOpenCosting(item)} className="flex items-center gap-1 text-xs print:text-[9px] bg-surface-green-50 text-ink-green-700 font-bold px-2 py-1 rounded uppercase border border-line-green-200">
                                            💰 Cost
                                        </button>
                                    )}
                                    <span className={`text-xs print:text-[9px] font-bold px-2 py-0.5 rounded uppercase border ${
                                        item.status === 'Visa Requested' ? 'bg-surface-orange-100 text-ink-orange-700 border-line-orange-200' :
                                        (item.status === 'Visa Issued' || item.status === 'Delivered') ? 'bg-surface-green-100 text-ink-green-700 border-line-green-200' :
                                        item.status === 'Active' ? 'bg-surface-blue-100 text-ink-blue-700 border-line-blue-200' : 'bg-surface-gray-100 text-ink-gray-600 border-line-gray-200'
                                    }`}>
                                        {item.status}
                                    </span>
                                </div>
                            </div>
                            <h3 className="font-black text-ink-gray-800 uppercase text-lg leading-tight mb-4 flex items-center gap-2 mt-2">
                                {item.name}
                                {item.is_free_medical && <span className="text-xs print:text-[9px] bg-surface-green-100 text-ink-green-700 px-1.5 py-0.5 rounded border border-line-green-200">🎁 Free GAMCA</span>}
                            </h3>
                            <div className="grid grid-cols-2 gap-y-4 gap-x-2 text-xs border-t border-dashed pt-4">
                                <div>
                                    <p className="text-ink-gray-600 text-xs print:text-[9px] uppercase font-bold mb-1">Passport No</p>
                                    <p className="font-semibold text-ink-gray-700">🛂 {item.passport_no}</p>
                                </div>
                                <div>
                                    <p className="text-ink-gray-600 text-xs print:text-[9px] uppercase font-bold mb-1">Category</p>
                                    <p className="font-extrabold text-ink-indigo-600 uppercase">{item.category}</p>
                                </div>
                            </div>

                            <div className="mt-4 p-3 bg-surface-gray-50 rounded-xl border border-line-gray-100 flex justify-between items-center">
                                <span className="text-xs print:text-[11px] font-black px-2.5 py-1 rounded-md border text-ink-green-700 bg-surface-green-50 border-line-green-200 uppercase">
                                    PAID: {paid?.toLocaleString() ?? '—'} ৳
                                </span>
                                <span className={`text-xs print:text-[11px] font-black px-2.5 py-1 rounded-md border uppercase ${(due ?? 0) > 0 ? "text-ink-red-600 bg-surface-red-50 border-line-red-100" : "text-ink-gray-500 bg-surface-gray-100 border-line-gray-200"}`}>
                                    {(due ?? 0) > 0 ? `DUE: ${due?.toLocaleString()} ৳` : due === null ? '—' : 'NO DUE'}
                                </span>
                            </div>

                            <div className="grid grid-cols-2 gap-2 mt-4">
                                {handleViewScan && <button onClick={() => handleViewScan(item.id)} className="col-span-1 py-3 bg-surface-gray-100 rounded-xl text-xs print:text-[11px] font-bold text-ink-gray-600 active:scale-95 transition">Scan 👁️</button>}
                                {handleViewDetails && <button type="button" onClick={() => handleViewDetails(item)} aria-label={`View registration details for ${item.name}`} className="py-3 bg-surface-blue-50 text-ink-blue-700 rounded-xl text-xs font-bold">Details</button>}

                                {handleOpenEdit && (currentUser?.role === 'Admin' || currentUser?.role === 'HR' || currentUser?.role === 'Operations') ? (
                                    <button onClick={() => handleOpenEdit(item)} aria-label={`Edit passport information for ${item.name}`} className="col-span-1 py-3 bg-surface-blue-100 rounded-xl text-xs print:text-[11px] font-bold text-ink-blue-700 active:scale-95 transition">Edit ✏️</button>
                                ) : (
                                    <div className="col-span-1"></div>
                                )}
                            </div>
                        </div>
                    );
                })}

                <div className="flex justify-between items-center bg-surface-white p-4 rounded-2xl border border-line-gray-100 shadow-sm mt-4">
                    <button disabled={page === 0} onClick={() => setPage((p: number) => p - 1)} className="px-5 py-2 bg-surface-gray-50 border border-line-gray-200 rounded-xl text-xs font-bold disabled:opacity-30">Prev</button>
                    <p className="text-xs print:text-[10px] font-bold text-ink-gray-600 uppercase">Pg {page + 1}</p>
                    <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage((p: number) => p + 1)} className="px-5 py-2 bg-action-blue-600 text-white rounded-xl text-xs font-bold disabled:opacity-30">{t('পরের পাতা','Next')}</button>
                </div>
            </div>
        </>
    );
}
