"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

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

  // === Pagination State ===
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 20;

  const logoUrl = "/images/logo.png"; 

  // === ১. অথেনটিকেশন ও ডাটা লোড ===
  useEffect(() => {
    const user = JSON.parse(localStorage.getItem("currentUser") || "{}");
    
    // Minhaj অথবা Admin হলে এক্সেস পাবে
    if (user.username === "AC-Minhaj-402" || user.role === "Admin") {
        setIsAuthorized(true);
        fetchInitialData();
    } else {
        router.push("/management/dashboard");
    }
  }, [router]);

  // সার্চ টার্ম পাল্টালে পেজ ১ এ ফেরত যাবে
  useEffect(() => {
    setCurrentPage(1);
  }, [listSearchTerm]);

  const fetchInitialData = async () => {
    setLoading(true);
    const { data: rData } = await supabase.from('money_receipts').select('*').order('id', { ascending: false });
    setReceipts(rData || []);
    const { data: pData } = await supabase.from('passport_list').select('*');
    setPassports(pData || []);
    setFilteredPassports(pData || []);
    setLoading(false);
  };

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
        
        fetchInitialData();
        setIsModalOpen(false);
        setFormData({ date: "", paymentMethod: "Cash", amount: "", note: "" });
        setClientSearchTerm(""); setSelectedPassportInfo(null);
    }
  };

  const numberToWords = (amount: number) => {
    return amount ? `${amount} Taka Only` : "";
  };

  // === Filtering & Pagination Logic ===
  const filteredReceipts = receipts.filter(item => 
    item.voucher_no.toLowerCase().includes(listSearchTerm.toLowerCase()) ||
    item.passport_name.toLowerCase().includes(listSearchTerm.toLowerCase()) ||
    item.passport_no.toLowerCase().includes(listSearchTerm.toLowerCase())
  );

  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentReceipts = filteredReceipts.slice(indexOfFirstItem, indexOfLastItem);
  const totalPages = Math.ceil(filteredReceipts.length / itemsPerPage);

  const handleNextPage = () => {
    if (currentPage < totalPages) setCurrentPage(prev => prev + 1);
  };

  const handlePrevPage = () => {
    if (currentPage > 1) setCurrentPage(prev => prev - 1);
  };

  if (!isAuthorized) return <div className="p-10 text-center text-gray-500">Checking Access...</div>;

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-20 font-sans print:bg-white">
      {/* Header */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-20 px-4 py-4 mb-4 print:hidden">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
            <div className="w-full md:w-auto">
                <p className="text-gray-400 text-[10px] uppercase font-bold tracking-widest mb-1">Accounts Department</p>
                <h1 className="text-xl md:text-2xl font-bold text-gray-800">
                    Money Receipts <span className="bg-green-100 text-green-700 px-2 py-0.5 rounded-full text-xs align-middle ml-1">{receipts.length}</span>
                </h1>
            </div>
            
            <div className="flex flex-col sm:flex-row w-full md:w-auto gap-3">
                <div className="relative w-full sm:w-64">
                    <span className="absolute left-3 top-2.5 text-gray-400">🔍</span>
                    <input 
                        type="text" 
                        value={listSearchTerm}
                        onChange={(e) => setListSearchTerm(e.target.value)}
                        placeholder="Search Voucher, Name..." 
                        className="w-full border bg-gray-50 pl-10 pr-4 py-2 rounded-lg text-sm outline-none focus:ring-2 focus:ring-green-500 transition" 
                    />
                </div>
                <button onClick={() => setIsModalOpen(true)} className="bg-blue-600 text-white px-4 py-2 rounded-lg font-bold hover:bg-blue-700 shadow-lg transition flex items-center justify-center gap-2 text-sm whitespace-nowrap">
                    <span>💰</span> Receive Payment
                </button>
            </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto w-full px-4 print:hidden">
        {loading && <div className="text-center py-20 text-gray-500 animate-pulse">Loading Financial Data...</div>}
        
        {/* === Desktop Table View === */}
        {!loading && (
            <div className="hidden md:block bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm text-gray-600 whitespace-nowrap">
                        <thead className="bg-gray-50 text-gray-800 font-bold border-b text-xs uppercase">
                            <tr>
                                <th className="px-6 py-4 w-10 text-center">SL</th>
                                <th className="px-6 py-4">Voucher No</th>
                                <th className="px-6 py-4">Date</th>
                                <th className="px-6 py-4">Client Name</th>
                                <th className="px-6 py-4 text-center">Method</th>
                                <th className="px-6 py-4 text-right">Amount</th>
                                <th className="px-6 py-4 text-center">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {/* filteredReceipts এর বদলে currentReceipts ব্যবহার করা হয়েছে */}
                            {currentReceipts.map((item, index) => (
                                <tr key={item.id} className="hover:bg-blue-50 transition group">
                                    {/* SL Calculation: (Page-1)*Items + Index + 1 */}
                                    <td className="px-6 py-4 font-bold text-center text-gray-400">{indexOfFirstItem + index + 1}</td>
                                    <td className="px-6 py-4 font-mono font-bold text-blue-600 cursor-pointer" onClick={() => setPrintReceipt(item)}>
                                        {item.voucher_no}
                                    </td>
                                    <td className="px-6 py-4 text-xs text-gray-500 font-bold">{item.date}</td>
                                    <td className="px-6 py-4">
                                        <div className="flex flex-col">
                                            <span className="font-bold text-gray-900 uppercase">{item.passport_name}</span>
                                            <span className="font-mono text-xs text-gray-400">{item.passport_no}</span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        <span className="bg-gray-100 px-2 py-1 rounded text-xs font-bold text-gray-600">{item.method}</span>
                                    </td>
                                    <td className="px-6 py-4 text-right font-bold text-green-600 text-base">
                                        {item.amount.toLocaleString()} ৳
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        <button onClick={() => setPrintReceipt(item)} className="p-2 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-600 hover:text-white transition shadow-sm" title="Print Receipt">
                                            🖨️
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        )}

        {/* === Mobile Card View === */}
        <div className="md:hidden flex flex-col gap-4 mb-4">
            {/* filteredReceipts এর বদলে currentReceipts ব্যবহার করা হয়েছে */}
            {currentReceipts.map((item) => (
                <div key={item.id} className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 relative">
                    <div className="flex justify-between items-start mb-3 border-b pb-2">
                        <div>
                            <span className="text-[10px] text-gray-400 font-bold uppercase block mb-1">Voucher: {item.voucher_no}</span>
                            <h3 className="font-bold text-gray-800 uppercase">{item.passport_name}</h3>
                        </div>
                        <span className="bg-green-100 text-green-700 px-3 py-1 rounded-lg text-sm font-bold">{item.amount} ৳</span>
                    </div>
                    <div className="grid grid-cols-2 gap-3 text-xs text-gray-600 mb-4">
                        <div>
                            <p className="text-gray-400 text-[10px] uppercase font-bold">Passport</p>
                            <p className="font-mono font-bold">{item.passport_no}</p>
                        </div>
                        <div className="text-right">
                            <p className="text-gray-400 text-[10px] uppercase font-bold">Date</p>
                            <p className="font-bold">{item.date}</p>
                        </div>
                    </div>
                    <button onClick={() => setPrintReceipt(item)} className="w-full bg-blue-50 text-blue-600 py-3 rounded-xl font-bold text-sm hover:bg-blue-100 transition flex items-center justify-center gap-2">
                        🖨️ View & Print Receipt
                    </button>
                </div>
            ))}
        </div>

        {/* === Pagination Controls (New) === */}
        {!loading && filteredReceipts.length > 0 && (
          <div className="flex justify-center items-center gap-4 mt-6 mb-10 print:hidden">
            <button
              onClick={handlePrevPage}
              disabled={currentPage === 1}
              className={`px-4 py-2 rounded-lg text-sm font-bold shadow transition ${
                currentPage === 1
                  ? "bg-gray-200 text-gray-400 cursor-not-allowed"
                  : "bg-white text-gray-700 hover:bg-gray-100 border"
              }`}
            >
              Previous
            </button>
            
            <span className="text-sm font-medium text-gray-600">
              Page {currentPage} of {totalPages}
            </span>

            <button
              onClick={handleNextPage}
              disabled={currentPage === totalPages}
              className={`px-4 py-2 rounded-lg text-sm font-bold shadow transition ${
                currentPage === totalPages
                  ? "bg-gray-200 text-gray-400 cursor-not-allowed"
                  : "bg-white text-gray-700 hover:bg-gray-100 border"
              }`}
            >
              Next
            </button>
          </div>
        )}
      </div>

      {/* === Modal Section === */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm print:hidden">
            <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in duration-200">
                <div className="bg-[#0f172a] p-5 text-white flex justify-between items-center">
                    <span className="font-bold uppercase tracking-wide">Add New Payment</span>
                    <button onClick={() => setIsModalOpen(false)} className="bg-white/10 hover:bg-white/20 w-8 h-8 rounded-full flex items-center justify-center transition">✕</button>
                </div>
                
                <form onSubmit={handleSubmit} className="p-6 space-y-5 bg-gray-50">
                    <div className="relative">
                        <label className="text-xs font-bold text-gray-500 uppercase block mb-1">Search Client</label>
                        <input type="text" value={clientSearchTerm} onChange={handleClientSearch} className="w-full border p-3 rounded-lg outline-none focus:ring-2 ring-blue-500 bg-white" placeholder="Type Passport or Name..." />
                        {showDropdown && (
                            <div className="absolute w-full border rounded-lg bg-white max-h-40 overflow-y-auto shadow-xl z-10 mt-1">
                                {filteredPassports.map(p => (
                                    <div key={p.id} onClick={() => selectPassport(p)} className="p-3 hover:bg-blue-50 cursor-pointer border-b last:border-0 text-sm flex justify-between">
                                        <span className="font-bold text-gray-700">{p.passport_no}</span>
                                        <span className="text-gray-500 uppercase text-xs">{p.name}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="text-xs font-bold text-gray-500 uppercase block mb-1">Date</label>
                            <input type="date" required value={formData.date} onChange={(e) => setFormData({...formData, date: e.target.value})} className="w-full border p-3 rounded-lg outline-none focus:ring-2 ring-blue-500 bg-white text-sm"/>
                        </div>
                        <div>
                            <label className="text-xs font-bold text-gray-500 uppercase block mb-1">Method</label>
                            <select value={formData.paymentMethod} onChange={(e) => setFormData({...formData, paymentMethod: e.target.value})} className="w-full border p-3 rounded-lg outline-none bg-white text-sm">
                                <option>Cash</option><option>Bank Transfer</option><option>Cheque</option><option>Bkash/Nagad</option>
                            </select>
                        </div>
                    </div>

                    <div>
                        <label className="text-xs font-bold text-gray-500 uppercase block mb-1">Amount (BDT)</label>
                        <input type="number" required value={formData.amount} onChange={(e) => setFormData({...formData, amount: e.target.value})} className="w-full border p-3 rounded-lg outline-none focus:ring-2 ring-green-500 text-lg font-bold text-green-600" placeholder="0.00"/>
                    </div>

                    <div>
                        <label className="text-xs font-bold text-gray-500 uppercase block mb-1">Attachment (Optional)</label>
                        <input type="file" onChange={handleFileChange} className="w-full text-xs text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"/>
                    </div>

                    <button type="submit" className="w-full bg-blue-600 text-white py-4 rounded-xl font-bold shadow-lg hover:bg-blue-700 transition uppercase tracking-wide text-sm">
                        Confirm Payment
                    </button>
                </form>
            </div>
        </div>
      )}

      {/* === Receipt Print View === */}
      {printReceipt && (
        <div className="fixed inset-0 z-[100] bg-gray-100 flex justify-center items-start overflow-auto py-10 print:p-0 print:bg-white print:fixed print:inset-0">
            <div className="w-full max-w-4xl bg-white p-10 shadow-2xl print:shadow-none print:w-full print:max-w-none relative">
                <div className="absolute top-4 right-4 flex gap-2 print:hidden">
                    <button onClick={() => window.print()} className="bg-blue-600 text-white px-4 py-2 rounded-lg font-bold shadow hover:bg-blue-700 transition">🖨️ Print</button>
                    <button onClick={() => setPrintReceipt(null)} className="bg-gray-200 text-gray-700 px-4 py-2 rounded-lg font-bold hover:bg-gray-300 transition">✕ Close</button>
                </div>
                <div className="border-4 border-double border-gray-300 p-8 h-full">
                    <div className="flex justify-between items-start border-b-2 border-gray-800 pb-6 mb-8">
                        <div className="flex items-center gap-4">
                             <div className="w-16 h-16 bg-blue-900 rounded-full flex items-center justify-center text-white font-bold text-2xl">AI</div>
                             <div>
                                <h1 className="text-3xl font-extrabold text-blue-900 tracking-tight">AL ISLAH INTERNATIONAL</h1>
                                <p className="text-sm text-gray-600">RL-1628 | Your Trusted Partner</p>
                                <p className="text-xs text-gray-500 mt-1">Ka-09, Kuratoli, Khilkhet, Dhaka-1229</p>
                             </div>
                        </div>
                        <div className="text-right">
                            <h2 className="text-2xl font-bold text-gray-800 uppercase bg-gray-100 px-4 py-1 inline-block rounded">Money Receipt</h2>
                            <p className="font-mono text-red-600 font-bold mt-2 text-lg">{printReceipt.voucher_no}</p>
                        </div>
                    </div>
                    <div className="flex justify-between items-end mb-8 text-sm">
                        <div className="w-2/3 space-y-3">
                            <div className="flex">
                                <span className="w-32 font-bold text-gray-500 uppercase">Received From:</span>
                                <span className="font-bold text-gray-800 text-lg uppercase border-b-2 border-gray-300 w-full">{printReceipt.passport_name}</span>
                            </div>
                             <div className="flex">
                                <span className="w-32 font-bold text-gray-500 uppercase">Passport No:</span>
                                <span className="font-mono font-bold text-gray-800 border-b border-gray-300 w-full">{printReceipt.passport_no}</span>
                            </div>
                             <div className="flex">
                                <span className="w-32 font-bold text-gray-500 uppercase">Payment Mode:</span>
                                <span className="font-bold text-gray-800 border-b border-gray-300 w-full">{printReceipt.method || 'Cash'}</span>
                            </div>
                        </div>
                        <div className="text-right">
                             <div className="bg-blue-50 p-3 rounded-lg border border-blue-100">
                                <p className="text-gray-500 text-xs font-bold uppercase mb-1">Receipt Date</p>
                                <p className="font-bold text-gray-800 text-lg">{printReceipt.date}</p>
                             </div>
                        </div>
                    </div>
                    <table className="w-full mb-8 border border-gray-200">
                        <thead>
                            <tr className="bg-gray-100 text-gray-700 uppercase text-xs border-b border-gray-200">
                                <th className="py-3 px-4 text-left border-r">Description / Note</th>
                                <th className="py-3 px-4 text-right w-40">Amount (BDT)</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <td className="py-8 px-4 border-r align-top text-gray-700">
                                    <p className="font-bold mb-1">Service Charge / Processing Fee</p>
                                    <p className="text-sm text-gray-500">{printReceipt.note || "Payment received for visa processing."}</p>
                                </td>
                                <td className="py-8 px-4 text-right align-top font-bold text-xl text-gray-800">
                                    {printReceipt.amount.toLocaleString()} /-
                                </td>
                            </tr>
                            <tr className="border-t border-gray-200 bg-gray-50">
                                <td className="py-3 px-4 text-right font-bold uppercase text-xs text-gray-500">Total Received:</td>
                                <td className="py-3 px-4 text-right font-bold text-lg text-blue-900">{printReceipt.amount.toLocaleString()} /-</td>
                            </tr>
                        </tbody>
                    </table>
                    <div className="mb-16">
                        <span className="font-bold text-gray-500 uppercase text-xs mr-2">In Words:</span>
                        <span className="italic font-bold text-gray-800 border-b border-gray-400 px-2">
                             {numberToWords(printReceipt.amount)}
                        </span>
                    </div>
                    <div className="flex justify-between items-end text-xs uppercase font-bold text-gray-400 mt-auto">
                        <div className="text-center">
                            <div className="w-40 border-b border-dashed border-gray-400 mb-2"></div>
                            <p>Depositor Signature</p>
                        </div>
                        <div className="text-center">
                            <div className="w-40 border-b border-dashed border-gray-400 mb-2"></div>
                            <p>Authorized Signature</p>
                        </div>
                    </div>
                    <div className="mt-8 text-center text-[10px] text-gray-400 border-t pt-2">
                        This is a computer-generated receipt. Errors & Omissions Expected.
                    </div>
                </div>
            </div>
        </div>
      )}
    </div>
  );
}