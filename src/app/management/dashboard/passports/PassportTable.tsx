import { Lock } from "lucide-react";

export default function PassportTable({
    passports,
    totalCount,
    page,
    setPage,
    ITEMS_PER_PAGE,
    currentUser,
    isNewEntry,
    handleOpenCosting,
    handleViewScan,
    handleApplyVisa,
    handleLockedVisaClick,
    handleOpenEdit
}: any) {
    return (
        <>
            {/* Desktop View Table */}
            <div className="hidden md:block bg-white rounded-2xl shadow-sm border overflow-hidden">
                <table className="w-full text-left text-sm whitespace-nowrap">
                    <thead className="bg-gray-50 text-gray-400 font-bold border-b text-[10px] uppercase">
                        <tr>
                            <th className="px-6 py-4">ID & Category</th>
                            <th className="px-6 py-4">Name & Passport</th>
                            <th className="px-6 py-4">Date & Staff</th>
                            <th className="px-6 py-4 text-center">Status & Total</th>
                            <th className="px-6 py-4 text-center">Paid & Due</th>
                            <th className="px-6 py-4 text-center">Action</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {passports.map((item: any) => {
                            const amount = item.amount || 0;
                            const due = item.due || 0;
                            const paid = Math.max(0, amount - due);

                            return (
                                <tr key={item.id} className="hover:bg-blue-50/50 transition">
                                    <td className="px-6 py-4">
                                        <div className="flex flex-col">
                                            <span className="font-bold text-blue-600 font-mono text-sm flex items-center">
                                                #{item.unique_id}
                                                {isNewEntry(item.unique_id) && <span className="text-red-500 text-[10px] ml-1 font-black tracking-wider">-NEW</span>}
                                            </span>
                                            <span className="text-[10px] text-gray-400 font-bold uppercase mt-0.5">{item.category}</span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex flex-col">
                                            <span className="font-extrabold text-gray-800 uppercase flex items-center gap-2">
                                                {item.name}
                                                {item.is_free_medical && <span className="text-[9px] bg-green-100 text-green-700 px-1.5 py-0.5 rounded border border-green-200">🎁 Free GAMCA</span>}
                                            </span>
                                            <span className="text-xs text-gray-400 font-mono">🛂 {item.passport_no}</span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex flex-col">
                                            <span className="font-semibold text-gray-700">{item.date}</span>
                                            <span className="text-[10px] text-gray-500 font-bold bg-gray-100 inline-block px-2 py-0.5 rounded mt-1 w-fit">{item.staff}</span>
                                        </div>
                                    </td>

                                    <td className="px-6 py-4 text-center">
                                        <div className="flex flex-col items-center justify-center gap-1.5 w-full max-w-[130px] mx-auto">
                                            <span className={`text-[9px] font-bold px-2 py-0.5 rounded uppercase border w-full text-center ${
                                                item.status === 'Visa Requested' ? 'bg-orange-100 text-orange-700 border-orange-200' : 
                                                (item.status === 'Visa Issued' || item.status === 'Delivered') ? 'bg-green-100 text-green-700 border-green-200' :
                                                item.status === 'Active' ? 'bg-blue-100 text-blue-700 border-blue-200' : 'bg-gray-100 text-gray-600 border-gray-200'
                                            }`}>
                                                {item.status}
                                            </span>
                                            <span className="text-[10px] font-black text-slate-600 uppercase tracking-wider bg-slate-50 px-2 py-0.5 rounded border border-slate-100 w-full text-center">
                                                T: {amount.toLocaleString()} ৳
                                            </span>
                                        </div>
                                    </td>

                                    <td className="px-6 py-4 text-center">
                                        <div className="flex flex-col justify-center gap-1.5 w-full max-w-[120px] mx-auto">
                                            <div className="flex justify-between items-center text-[10px] font-black uppercase">
                                                <span className="text-gray-400">Paid:</span>
                                                <span className="text-green-600">{paid.toLocaleString()} ৳</span>
                                            </div>
                                            <div className="flex justify-between items-center text-[10px] font-black uppercase border-t border-dashed border-gray-200 pt-1">
                                                <span className="text-gray-400">Due:</span>
                                                <span className={due > 0 ? "text-red-500" : "text-gray-400"}>{due > 0 ? `${due.toLocaleString()} ৳` : '0 ৳'}</span>
                                            </div>
                                        </div>
                                    </td>

                                    <td className="px-6 py-4 text-center">
                                        <div className="flex justify-center gap-2">
                                            {(currentUser?.role === 'Admin' || currentUser?.name === 'Shahin HR') && (
                                                <button onClick={() => handleOpenCosting(item)} className="w-8 h-8 flex items-center justify-center bg-green-50 text-green-600 rounded-full hover:bg-green-100 transition border border-green-200 shadow-sm" title="Costing & Profit">
                                                    💰
                                                </button>
                                            )}

                                            <button onClick={() => handleViewScan(item.id)} className="w-8 h-8 flex items-center justify-center bg-gray-100 rounded-full hover:bg-gray-200 transition shadow-sm" title="View Scan">👁️</button>
                                            
                                            {(item.status === 'Active' || item.status === 'Pending') && (
                                                item.takamol_status === 'PASSED' ? (
                                                    <button onClick={() => handleApplyVisa(item)} className="px-3 h-8 flex items-center justify-center bg-indigo-50 text-indigo-600 text-[10px] uppercase font-bold rounded-full hover:bg-indigo-100 transition shadow-sm border border-indigo-100">
                                                        ✈️ Apply Visa
                                                    </button>
                                                ) : (
                                                    <button onClick={handleLockedVisaClick} className="px-3 h-8 flex items-center justify-center bg-gray-100 text-gray-400 text-[10px] uppercase font-bold rounded-full cursor-not-allowed border border-gray-200 gap-1.5 shadow-sm" title="Takamol Pending">
                                                        <Lock size={12}/> Locked
                                                    </button>
                                                )
                                            )}

                                            {(currentUser?.role === 'Admin' || currentUser?.role === 'HR') && (
                                                <button onClick={() => handleOpenEdit(item)} className="w-8 h-8 flex items-center justify-center bg-blue-50 text-blue-600 rounded-full hover:bg-blue-100 transition shadow-sm" title="Edit">✏️</button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
                <div className="flex justify-between items-center bg-gray-50 p-4 border-t">
                    <p className="text-[10px] font-bold text-gray-400 uppercase">Records: {totalCount}</p>
                    <div className="flex gap-2">
                        <button disabled={page === 0} onClick={() => setPage((p: number) => p - 1)} className="px-4 py-1.5 bg-white border rounded-xl text-xs font-bold disabled:opacity-30 shadow-sm transition active:scale-95">Prev</button>
                        <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage((p: number) => p + 1)} className="px-4 py-1.5 bg-blue-600 text-white rounded-xl text-xs font-bold disabled:opacity-30 shadow-sm transition active:scale-95">Next</button>
                    </div>
                </div>
            </div>

            {/* Mobile View */}
            <div className="md:hidden space-y-4">
                {passports.map((item: any) => {
                    const amount = item.amount || 0;
                    const due = item.due || 0;
                    const paid = Math.max(0, amount - due);

                    return (
                        <div key={item.id} className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 relative">
                            <div className="flex justify-between items-start mb-2">
                                <span className="text-blue-600 font-mono font-bold text-[11px] bg-blue-50 px-2.5 py-1 rounded-md flex items-center">
                                    #{item.unique_id}
                                    {isNewEntry(item.unique_id) && <span className="text-red-500 text-[8px] ml-1 font-black tracking-wider">-NEW</span>}
                                </span>
                                <div className="flex items-center gap-2">
                                    {(currentUser?.role === 'Admin' || currentUser?.name === 'Shahin HR') && (
                                        <button onClick={() => handleOpenCosting(item)} className="flex items-center gap-1 text-[9px] bg-green-50 text-green-700 font-bold px-2 py-1 rounded uppercase border border-green-200">
                                            💰 Cost
                                        </button>
                                    )}
                                    <span className={`text-[9px] font-bold px-2 py-0.5 rounded uppercase border ${
                                        item.status === 'Visa Requested' ? 'bg-orange-100 text-orange-700 border-orange-200' : 
                                        (item.status === 'Visa Issued' || item.status === 'Delivered') ? 'bg-green-100 text-green-700 border-green-200' :
                                        item.status === 'Active' ? 'bg-blue-100 text-blue-700 border-blue-200' : 'bg-gray-100 text-gray-600 border-gray-200'
                                    }`}>
                                        {item.status}
                                    </span>
                                </div>
                            </div>
                            <h3 className="font-black text-gray-800 uppercase text-lg leading-tight mb-4 flex items-center gap-2 mt-2">
                                {item.name}
                                {item.is_free_medical && <span className="text-[9px] bg-green-100 text-green-700 px-1.5 py-0.5 rounded border border-green-200">🎁 Free GAMCA</span>}
                            </h3>
                            <div className="grid grid-cols-2 gap-y-4 gap-x-2 text-xs border-t border-dashed pt-4">
                                <div>
                                    <p className="text-gray-400 text-[9px] uppercase font-bold mb-1">Passport No</p>
                                    <p className="font-semibold text-gray-700">🛂 {item.passport_no}</p>
                                </div>
                                <div>
                                    <p className="text-gray-400 text-[9px] uppercase font-bold mb-1">Category</p>
                                    <p className="font-extrabold text-indigo-600 uppercase">{item.category}</p>
                                </div>
                            </div>
                            
                            <div className="mt-4 p-3 bg-gray-50 rounded-xl border border-gray-100 flex justify-between items-center">
                                <span className="text-[11px] font-black px-2.5 py-1 rounded-md border text-green-700 bg-green-50 border-green-200 uppercase">
                                    PAID: {paid.toLocaleString()} ৳
                                </span>
                                <span className={`text-[11px] font-black px-2.5 py-1 rounded-md border uppercase ${due > 0 ? "text-red-600 bg-red-50 border-red-100" : "text-gray-500 bg-gray-100 border-gray-200"}`}>
                                    {due > 0 ? `DUE: ${due.toLocaleString()} ৳` : 'NO DUE'}
                                </span>
                            </div>

                            <div className="grid grid-cols-2 gap-2 mt-4">
                                <button onClick={() => handleViewScan(item.id)} className="col-span-1 py-3 bg-gray-100 rounded-xl text-[11px] font-bold text-gray-600 active:scale-95 transition">Scan 👁️</button>
                                
                                {(currentUser?.role === 'Admin' || currentUser?.role === 'HR') ? (
                                    <button onClick={() => handleOpenEdit(item)} className="col-span-1 py-3 bg-blue-100 rounded-xl text-[11px] font-bold text-blue-700 active:scale-95 transition">Edit ✏️</button>
                                ) : (
                                    <div className="col-span-1"></div>
                                )}

                                {(item.status === 'Active' || item.status === 'Pending') && (
                                    item.takamol_status === 'PASSED' ? (
                                        <button onClick={() => handleApplyVisa(item)} className="col-span-2 mt-1 py-3.5 bg-indigo-600 rounded-xl text-[12px] font-black tracking-wider text-white shadow-lg active:scale-95 transition border border-indigo-700 flex justify-center items-center gap-2">
                                            ✈️ APPLY VISA NOW
                                        </button>
                                    ) : (
                                        <button onClick={handleLockedVisaClick} className="col-span-2 mt-1 py-3.5 bg-gray-100 rounded-xl text-[12px] font-black tracking-wider text-gray-400 shadow-sm transition border border-gray-200 flex justify-center items-center gap-2 cursor-not-allowed">
                                            <Lock size={16}/> VISA LOCKED (TAKAMOL PENDING)
                                        </button>
                                    )
                                )}

                                {item.status === 'Visa Requested' && (
                                    <div className="col-span-2 mt-1 py-3 bg-orange-50 rounded-xl text-[11px] font-black text-orange-600 text-center border border-orange-100 flex justify-center items-center gap-2">
                                        ⏳ SENT TO ADMIN FOR PROCESSING
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })}
                
                <div className="flex justify-between items-center bg-white p-4 rounded-2xl border border-gray-100 shadow-sm mt-4">
                    <button disabled={page === 0} onClick={() => setPage((p: number) => p - 1)} className="px-5 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold disabled:opacity-30">Prev</button>
                    <p className="text-[10px] font-bold text-gray-400 uppercase">Pg {page + 1}</p>
                    <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage((p: number) => p + 1)} className="px-5 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold disabled:opacity-30">Next</button>
                </div>
            </div>
        </>
    );
}