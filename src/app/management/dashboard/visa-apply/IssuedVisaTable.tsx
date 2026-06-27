// ফাইল পাথ: src/app/management/dashboard/visa-apply/IssuedVisaTable.tsx
import { CheckCircle2, Trash2 } from "lucide-react";

export default function IssuedVisaTable({ data, handlers }: any) {
    const { handleReceivePP, handleRemoveFromExcel } = handlers;

    if(data.length === 0) return <div className="text-center py-20 text-gray-400 font-bold">No Issued Visas found.</div>;

    return (
        <div className="hidden md:block overflow-x-auto shadow-md rounded-lg border border-blue-200 animate-in fade-in">
            <table className="w-full border-collapse text-left text-sm whitespace-nowrap">
                <thead className="bg-blue-50 text-blue-800 font-black text-[10px] uppercase tracking-wider border-b-2 border-blue-200">
                    <tr>
                        <th className="border border-blue-200 px-4 py-4 text-center w-12">SL</th>
                        <th className="border border-blue-200 px-4 py-4 min-w-[200px]">Candidate Details</th>
                        <th className="border border-blue-200 px-4 py-4 min-w-[150px]">Staff</th>
                        <th className="border border-blue-200 px-4 py-4 text-center w-36">Visa Issue Date</th>
                        <th className="border border-blue-200 px-4 py-4 text-center w-32">Days Passed</th>
                        <th className="border border-blue-200 px-4 py-4 text-center w-40">Payment Status</th>
                        <th className="border border-blue-200 px-4 py-4 text-center w-40">Actions</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 bg-white">
                    {data.map((item: any, index: number) => {
                        const paidAmount = (item.amount || 0) - (item.due || 0);
                        let daysPassed = 0;
                        if (item.visa_issued_date) {
                            const diffTime = Math.abs(new Date().getTime() - new Date(item.visa_issued_date).getTime());
                            daysPassed = Math.floor(diffTime / (1000 * 60 * 60 * 24));
                        }
                        
                        // 🚀 Automation Checkers
                        const isPaymentDue = daysPassed >= 0 && paidAmount < 50000;
                        const isExpiring = daysPassed >= 75;

                        return (
                            <tr key={item.id} className="hover:bg-blue-50/30 transition-colors">
                                <td className="border border-blue-100 px-4 py-4 text-center font-bold text-gray-500">{index + 1}</td>
                                <td className="border border-blue-100 px-4 py-4">
                                    <p className="font-black text-gray-800 uppercase">{item.name}</p>
                                    <p className="font-mono font-bold text-blue-600 mt-1">🛂 {item.passport_no}</p>
                                </td>
                                <td className="border border-blue-100 px-4 py-4 font-bold text-gray-600">{item.staff}</td>
                                
                                <td className="border border-blue-100 px-4 py-4 text-center">
                                    <span className="bg-gray-100 px-3 py-1.5 rounded-lg text-[11px] font-bold text-gray-700">
                                        {item.visa_issued_date ? new Date(item.visa_issued_date).toLocaleDateString('en-GB') : "N/A"}
                                    </span>
                                </td>
                                
                                <td className="border border-blue-100 px-4 py-4 text-center">
                                    <span className={`px-3 py-1.5 rounded-lg text-[11px] font-black ${isExpiring ? 'bg-red-100 text-red-700 border border-red-200' : 'bg-blue-50 text-blue-700'}`}>
                                        {daysPassed} Days
                                    </span>
                                </td>

                                <td className="border border-blue-100 px-4 py-4 text-center">
                                    <div className="flex flex-col items-center justify-center gap-1.5 w-full">
                                        <span className="text-[10px] font-black text-emerald-600 uppercase">Paid: {paidAmount.toLocaleString()} ৳</span>
                                        {isPaymentDue ? (
                                            <span className="text-[9px] font-black text-red-600 bg-red-50 px-2 py-0.5 rounded border border-red-200 animate-pulse flex items-center gap-1">⚠️ Payment Due Alert</span>
                                        ) : (
                                            <span className="text-[9px] font-bold text-gray-400 bg-gray-100 px-2 py-0.5 rounded border border-gray-200">✅ Clear</span>
                                        )}
                                    </div>
                                </td>

                                <td className="border border-blue-100 p-2 text-center">
                                    <div className="flex items-center gap-1.5 h-full">
                                        <button onClick={() => handleReceivePP(item)} className="flex-1 bg-gray-800 hover:bg-black text-white py-2 rounded-lg text-[10px] font-black uppercase transition-transform active:scale-95 shadow-md flex justify-center items-center gap-1.5">
                                            <CheckCircle2 size={14}/> Receive PP
                                        </button>
                                        <button onClick={() => handleRemoveFromExcel(item)} className="bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 p-2 rounded-lg transition-colors flex items-center justify-center">
                                            <Trash2 size={16} />
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        )
                    })}
                </tbody>
            </table>
        </div>
    );
}