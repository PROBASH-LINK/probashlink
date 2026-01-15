"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

const ITEMS_PER_PAGE = 20;

export default function MoneyReceiptPage() {
  const router = useRouter();
  
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [receipts, setReceipts] = useState<any[]>([]);
  const [passports, setPassports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  
  const [listSearchTerm, setListSearchTerm] = useState(""); 
  const [clientSearchTerm, setClientSearchTerm] = useState(""); 
  const [filteredPassports, setFilteredPassports] = useState<any[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedPassportInfo, setSelectedPassportInfo] = useState<any>(null);

  const [uploadedFile, setUploadedFile] = useState<string | null>(null);
  const [printReceipt, setPrintReceipt] = useState<any>(null);
  const [formData, setFormData] = useState({ date: "", paymentMethod: "Cash", amount: "", note: "" });

  const [page, setPage] = useState(0); // 0-based for Supabase
  const [totalCount, setTotalCount] = useState(0);

  // ১. অথেনটিকেশন চেক
  useEffect(() => {
    const session = localStorage.getItem("currentUser");
    if (!session) {
      router.replace("/management/login");
      return;
    }
    const user = JSON.parse(session);
    if (user.username === "AC-Minhaj-402" || user.role === "Admin") {
        setIsAuthorized(true);
        fetchPassportSearchList(); // শুধু ড্রপডাউনের জন্য পাসপোর্ট লিস্ট
    } else {
        router.push("/management/dashboard");
    }
  }, [router]);

  // ২. পাসপোর্ট সার্চ লিস্ট (শুধু প্রয়োজনীয় কলাম)
  const fetchPassportSearchList = async () => {
    const { data } = await supabase
      .from('passport_list')
      .select('id, name, passport_no, unique_id, amount, paid');
    setPassports(data || []);
    setFilteredPassports(data || []);
  };

  // ৩. মানি রিসিট ডাটা ফেচিং (Super Fast Server-side Logic)
  const fetchReceiptData = useCallback(async () => {
    setLoading(true);
    const from = page * ITEMS_PER_PAGE;
    const to = from + ITEMS_PER_PAGE - 1;

    // attachment বাদ দিয়ে আনা হচ্ছে যাতে লিস্ট লোডিং ফাস্ট হয়
    let query = supabase
      .from('money_receipts')
      .select('id, voucher_no, date, passport_name, passport_no, method, amount, note', { count: 'exact' });

    if (listSearchTerm) {
        query = query.or(`voucher_no.ilike.%${listSearchTerm}%,passport_name.ilike.%${listSearchTerm}%,passport_no.ilike.%${listSearchTerm}%`);
    }

    const { data, count, error } = await query
      .order('id', { ascending: false })
      .range(from, to);

    if (!error) {
      setReceipts(data || []);
      setTotalCount(count || 0);
    }
    setLoading(false);
  }, [page, listSearchTerm]);

  // Search Debouncing
  useEffect(() => {
    const timer = setTimeout(() => {
        if (isAuthorized) fetchReceiptData();
    }, 400);
    return () => clearTimeout(timer);
  }, [fetchReceiptData, isAuthorized]);

  // ক্লায়েন্ট সার্চ হ্যান্ডলার
  const handleClientSearch = (e: any) => {
    const term = e.target.value.toLowerCase();
    setClientSearchTerm(term);
    setShowDropdown(true);
    const filtered = passports.filter(p => 
        p.name?.toLowerCase().includes(term) || 
        p.passport_no?.toLowerCase().includes(term) || 
        p.unique_id?.toString().includes(term)
    );
    setFilteredPassports(filtered);
  };

  const selectPassport = (passport: any) => {
    setSelectedPassportInfo(passport);
    setClientSearchTerm(`${passport.passport_no} - ${passport.name}`);
    setShowDropdown(false);
  };

  const handleFileChange = (e: any) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => setUploadedFile(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  // পেমেন্ট সাবমিট (আপনার অরিজিনাল লজিক হুবহু রাখা হয়েছে)
  const handleSubmit = async (e: any) => {
    e.preventDefault();
    const amountPaid = parseFloat(formData.amount);
    if (!selectedPassportInfo) return;

    const voucherNo = `MR-${Date.now().toString().slice(-6)}`;

    const { error: rError } = await supabase.from('money_receipts').insert([{
      voucher_no: voucherNo,
      date: formData.date,
      passport_id: selectedPassportInfo.id,
      passport_name: selectedPassportInfo.name,
      passport_no: selectedPassportInfo.passport_no,
      method: formData.paymentMethod,
      amount: amountPaid,
      note: formData.note,
      attachment: uploadedFile
    }]);

    if (!rError) {
        const newPaidTotal = parseFloat(selectedPassportInfo.paid || "0") + amountPaid;
        const newDueTotal = parseFloat(selectedPassportInfo.amount || "0") - newPaidTotal;
        await supabase.from('passport_list').update({ paid: newPaidTotal, due: newDueTotal }).eq('id', selectedPassportInfo.id);
        
        fetchReceiptData();
        fetchPassportSearchList();
        setIsModalOpen(false);
        setFormData({ date: "", paymentMethod: "Cash", amount: "", note: "" });
        setClientSearchTerm(""); setSelectedPassportInfo(null);
    }
  };

  const numberToWords = (amount: number) => {
    return amount ? `${amount} Taka Only` : "";
  };

  if (!isAuthorized) return <div className="p-10 text-center text-gray-500 animate-pulse font-bold">VERIFYING ACCESS...</div>;

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-20 font-sans print:bg-white">
      
      {/* Header */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-20 px-4 py-4 mb-4 print:hidden">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
            <div>
                <p className="text-gray-400 text-[10px] font-bold uppercase tracking-widest leading-none mb-1">Accounts</p>
                <h1 className="text-xl md:text-2xl font-bold text-gray-800">
                    Money Receipts <span className="bg-green-100 text-green-700 px-2 py-0.5 rounded-full text-xs ml-1">{totalCount}</span>
                </h1>
            </div>
            
            <div className="flex flex-col sm:flex-row w-full md:w-auto gap-3">
                <input 
                    type="text" 
                    value={listSearchTerm}
                    onChange={(e) => {setListSearchTerm(e.target.value); setPage(0);}}
                    placeholder="Search Voucher or Client..." 
                    className="flex-1 md:w-64 border bg-gray-50 px-4 py-2 rounded-xl text-sm outline-none focus:ring-2 focus:ring-green-500 shadow-sm transition-all" 
                />
                <button onClick={() => setIsModalOpen(true)} className="bg-blue-600 text-white px-5 py-2 rounded-xl font-bold shadow-lg active:scale-95 transition-all">
                    + Receive Payment
                </button>
            </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto w-full px-4 print:hidden">
        {loading && receipts.length === 0 ? (
            <div className="text-center py-20 text-gray-400 font-bold animate-pulse">OPTIMIZING FINANCIAL DATA...</div>
        ) : (
          <>
            {/* Desktop View */}
            <div className="hidden md:block bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm whitespace-nowrap">
                        <thead className="bg-gray-50 text-gray-400 font-bold border-b text-[10px] uppercase">
                            <tr>
                                <th className="px-6 py-4 w-10 text-center">SL</th>
                                <th className="px-6 py-4">Voucher No</th>
                                <th className="px-6 py-4">Date</th>
                                <th className="px-6 py-4">Client Details</th>
                                <th className="px-6 py-4 text-center">Method</th>
                                <th className="px-6 py-4 text-right">Amount</th>
                                <th className="px-6 py-4 text-center">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {receipts.map((item, index) => (
                                <tr key={item.id} className="hover:bg-blue-50/50 transition">
                                    <td className="px-6 py-4 text-gray-300 font-mono font-bold text-center">{(page * ITEMS_PER_PAGE) + index + 1}</td>
                                    <td className="px-6 py-4 font-mono font-bold text-blue-600 cursor-pointer" onClick={() => setPrintReceipt(item)}>
                                        {item.voucher_no}
                                    </td>
                                    <td className="px-6 py-4 text-xs text-gray-500 font-bold">{item.date}</td>
                                    <td className="px-6 py-4">
                                        <div className="flex flex-col">
                                            <span className="font-extrabold text-gray-800 uppercase leading-tight">{item.passport_name}</span>
                                            <span className="text-[11px] text-gray-400 font-mono">{item.passport_no}</span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        <span className="bg-gray-100 px-3 py-1 rounded-full text-[10px] font-bold text-gray-600 border border-gray-200">{item.method}</span>
                                    </td>
                                    <td className="px-6 py-4 text-right font-black text-green-600 text-base">
                                        {item.amount.toLocaleString()} ৳
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        <button onClick={() => setPrintReceipt(item)} className="p-2 bg-blue-50 text-blue-600 rounded-full hover:bg-blue-600 hover:text-white transition shadow-sm">🖨️</button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <div className="flex justify-between items-center bg-gray-50 p-4 border-t">
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Showing {receipts.length} of {totalCount}</span>
                    <div className="flex gap-2">
                        <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="px-4 py-1.5 bg-white border border-gray-200 rounded-xl text-xs font-bold disabled:opacity-30 transition">Prev</button>
                        <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage(p => p + 1)} className="px-4 py-1.5 bg-blue-600 text-white rounded-xl text-xs font-bold shadow-md disabled:opacity-30 transition">Next</button>
                    </div>
                </div>
            </div>

            {/* Mobile View */}
            <div className="md:hidden space-y-4">
                {receipts.map((item) => (
                    <div key={item.id} className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100 relative animate-in fade-in slide-in-from-bottom-2">
                        <div className="flex justify-between items-start mb-3 border-b border-dashed border-gray-100 pb-2">
                            <div>
                                <span className="text-[10px] text-gray-400 font-bold uppercase block mb-1">#{item.voucher_no}</span>
                                <h3 className="font-black text-gray-800 uppercase tracking-tight">{item.passport_name}</h3>
                            </div>
                            <span className="bg-green-100 text-green-700 px-3 py-1 rounded-lg text-sm font-black">{item.amount} ৳</span>
                        </div>
                        <div className="flex justify-between text-[10px] font-bold text-gray-400 uppercase mb-4">
                             <span>Date: {item.date}</span>
                             <span>Mode: {item.method}</span>
                        </div>
                        <button onClick={() => setPrintReceipt(item)} className="w-full bg-blue-50 text-blue-600 py-3 rounded-2xl font-black text-xs hover:bg-blue-100 transition shadow-sm active:scale-95">VIEW & PRINT RECEIPT 🖨️</button>
                    </div>
                ))}
            </div>
          </>
        )}
      </div>

      {/* Modal - Add New (ডিজাইন আগের মতোই) */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto">
            <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden my-auto animate-in zoom-in duration-200">
                <div className="bg-[#0f172a] p-6 text-white flex justify-between items-center">
                    <span className="font-bold uppercase tracking-widest text-sm">Add New Payment</span>
                    <button onClick={() => setIsModalOpen(false)} className="w-10 h-10 bg-white/10 rounded-full flex items-center justify-center transition">✕</button>
                </div>
                <form onSubmit={handleSubmit} className="p-8 space-y-5 bg-gray-50 max-h-[75vh] overflow-y-auto">
                    <div className="relative">
                        <label className="text-[10px] font-bold text-gray-400 uppercase mb-1 block">Client Selection</label>
                        <input type="text" value={clientSearchTerm} onChange={handleClientSearch} className="w-full border border-gray-200 p-4 rounded-2xl outline-none focus:ring-4 focus:ring-blue-500/10 bg-white shadow-sm" placeholder="Search by Passport or Name..." />
                        {showDropdown && (
                            <div className="absolute w-full border border-gray-100 rounded-2xl bg-white max-h-48 overflow-y-auto shadow-2xl z-10 mt-2">
                                {filteredPassports.map(p => (
                                    <div key={p.id} onClick={() => selectPassport(p)} className="p-4 hover:bg-blue-50 cursor-pointer border-b border-gray-50 flex justify-between items-center transition-all">
                                        <span className="font-black text-gray-700 font-mono">{p.passport_no}</span>
                                        <span className="text-gray-400 uppercase text-[10px] font-bold">{p.name}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <input type="date" required value={formData.date} onChange={(e) => setFormData({...formData, date: e.target.value})} className="border-gray-200 border p-4 rounded-2xl bg-white shadow-sm font-bold text-gray-700"/>
                        <select value={formData.paymentMethod} onChange={(e) => setFormData({...formData, paymentMethod: e.target.value})} className="border-gray-200 border p-4 rounded-2xl bg-white shadow-sm font-bold text-gray-700">
                            <option>Cash</option><option>Bank Transfer</option><option>Cheque</option><option>Bkash/Nagad</option>
                        </select>
                    </div>
                    <input type="number" required value={formData.amount} onChange={(e) => setFormData({...formData, amount: e.target.value})} className="w-full border-gray-200 border p-5 rounded-2xl text-2xl font-black text-green-600 bg-white shadow-sm" placeholder="0.00 ৳"/>
                    <input type="text" value={formData.note} onChange={(e) => setFormData({...formData, note: e.target.value})} className="w-full border-gray-200 border p-4 rounded-2xl bg-white shadow-sm" placeholder="Any note (Optional)"/>
                    <button type="submit" className="w-full bg-blue-600 text-white py-5 rounded-[2rem] font-black shadow-xl shadow-blue-200 hover:bg-blue-700 transition uppercase tracking-widest text-xs active:scale-95">Confirm & Save Receipt</button>
                </form>
            </div>
        </div>
      )}

      {/* Print View (হুবহু আগের ডিজাইন) */}
      {printReceipt && (
        <div className="fixed inset-0 z-[100] bg-gray-100 flex justify-center items-start overflow-auto py-10 print:p-0 print:bg-white print:fixed print:inset-0">
            <div className="w-full max-w-4xl bg-white p-10 shadow-2xl print:shadow-none relative">
                <div className="absolute top-4 right-4 flex gap-2 print:hidden">
                    <button onClick={() => window.print()} className="bg-blue-600 text-white px-5 py-2 rounded-xl font-bold shadow-lg">🖨️ Print</button>
                    <button onClick={() => setPrintReceipt(null)} className="bg-gray-200 text-gray-700 px-5 py-2 rounded-xl font-bold">✕ Close</button>
                </div>
                {/* অরিজিনাল প্রিন্ট ফরম্যাট হুবহু রাখা হয়েছে */}
                <div className="border-8 border-double border-gray-300 p-10">
                    <div className="flex justify-between items-center border-b-4 border-blue-900 pb-8 mb-10">
                         <div>
                            <h1 className="text-4xl font-black text-blue-900 tracking-tighter uppercase">AL ISLAH INTERNATIONAL</h1>
                            <p className="text-gray-600 font-bold uppercase tracking-widest text-sm mt-1">RL-1628 | Your Trusted Partner</p>
                         </div>
                         <div className="text-right">
                            <h2 className="text-2xl font-black text-white bg-blue-900 px-6 py-2 rounded-lg inline-block uppercase">Money Receipt</h2>
                            <p className="font-mono text-red-600 font-black mt-3 text-xl">{printReceipt.voucher_no}</p>
                         </div>
                    </div>
                    <div className="space-y-6 text-lg">
                        <p className="border-b-2 border-dashed border-gray-300 pb-2">Received From: <span className="font-black uppercase ml-4">{printReceipt.passport_name}</span></p>
                        <p className="border-b-2 border-dashed border-gray-300 pb-2">Passport No: <span className="font-mono font-black ml-4 tracking-widest">{printReceipt.passport_no}</span></p>
                        <p className="border-b-2 border-dashed border-gray-300 pb-2">Payment of: <span className="italic ml-4">{printReceipt.note || "Visa Processing/Service Charge"}</span></p>
                        <div className="flex justify-between items-center py-6">
                            <div className="bg-gray-100 p-6 rounded-2xl border-2 border-gray-300">
                                <span className="text-3xl font-black text-blue-900">৳ {printReceipt.amount.toLocaleString()} /-</span>
                            </div>
                            <div className="text-right">
                                <p className="text-gray-400 font-bold uppercase text-xs">Date of Issue</p>
                                <p className="text-xl font-black text-gray-800">{printReceipt.date}</p>
                            </div>
                        </div>
                        <p className="italic font-bold text-gray-600 border-l-4 border-blue-900 pl-4 py-2 bg-blue-50">In Words: {numberToWords(printReceipt.amount)}</p>
                    </div>
                    <div className="flex justify-between items-end mt-24">
                        <div className="text-center w-64 border-t-2 border-gray-400 pt-2 uppercase font-black text-[10px] text-gray-500">Depositor Signature</div>
                        <div className="text-center w-64 border-t-2 border-gray-400 pt-2 uppercase font-black text-[10px] text-gray-500">Authorized Signature</div>
                    </div>
                </div>
            </div>
        </div>
      )}
    </div>
  );
}