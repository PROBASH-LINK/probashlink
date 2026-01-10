"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase"; // Supabase ইম্পোর্ট

export default function MoneyReceiptPage() {
  const router = useRouter();
  const [isAuthorized, setIsAuthorized] = useState(false);
  
  // === স্টেটস ===
  const [receipts, setReceipts] = useState<any[]>([]);
  const [passports, setPassports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  
  // সার্চ এবং সিলেকশন স্টেট
  const [searchTerm, setSearchTerm] = useState("");
  const [filteredPassports, setFilteredPassports] = useState<any[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedPassportInfo, setSelectedPassportInfo] = useState<any>(null);

  const [uploadedFile, setUploadedFile] = useState<string | null>(null);
  const [printReceipt, setPrintReceipt] = useState<any>(null);
  const [formData, setFormData] = useState({ date: "", paymentMethod: "Cash", amount: "", note: "" });

  const logoUrl = "/images/logo.png"; 

  // === ১. সিকিউরিটি চেক এবং ডাটা লোড ===
  useEffect(() => {
    const user = JSON.parse(localStorage.getItem("currentUser") || "{}");
    if (user.username !== "AC-Minhaj-402") {
        alert("⛔ Access Denied: Authorized Personnel Only!");
        router.push("/management/dashboard");
    } else {
        setIsAuthorized(true);
        fetchInitialData();
    }
  }, [router]);

  const fetchInitialData = async () => {
    setLoading(true);
    
    // রিসিট লিস্ট আনা
    const { data: rData } = await supabase.from('money_receipts').select('*').order('id', { ascending: false });
    setReceipts(rData || []);

    // পাসপোর্ট লিস্ট আনা (সার্চের জন্য)
    const { data: pData } = await supabase.from('passport_list').select('*');
    setPassports(pData || []);
    setFilteredPassports(pData || []);

    setLoading(false);
  };

  // === ২. সার্চ হ্যান্ডলার ===
  const handleSearch = (e: any) => {
    const term = e.target.value.toLowerCase();
    setSearchTerm(term);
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
    setSearchTerm(`${passport.passport_no} - ${passport.name}`);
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

  // === ৩. সাবমিট হ্যান্ডলার (Database Logic) ===
  const handleSubmit = async (e: any) => {
    e.preventDefault();
    const amountPaid = parseFloat(formData.amount);

    if (!selectedPassportInfo) { alert("Select passport first."); return; }
    if (amountPaid <= 0) { alert("Amount must be greater than 0"); return; }

    const voucherNo = `MR-${2026}${receipts.length + 1}`;

    // A. ডাটাবেসে মানি রিসিট সেভ করা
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

    if (rError) {
        alert("Error saving receipt: " + rError.message);
        return;
    }

    // B. পাসপোর্ট টেবিল আপডেট (Paid এবং Due ক্যালকুলেশন)
    const newPaidTotal = parseFloat(selectedPassportInfo.paid || "0") + amountPaid;
    const newDueTotal = parseFloat(selectedPassportInfo.amount || "0") - newPaidTotal;

    const { error: pError } = await supabase
        .from('passport_list')
        .update({ 
            paid: newPaidTotal, 
            due: newDueTotal 
        })
        .eq('id', selectedPassportInfo.id);

    if (pError) {
        alert("Receipt saved, but Passport update failed: " + pError.message);
    } else {
        alert("Payment Successful! Passport records updated.");
        fetchInitialData(); // ডাটা রিফ্রেশ
        setIsModalOpen(false);
        // রিসেট ফর্ম
        setFormData({ date: "", paymentMethod: "Cash", amount: "", note: "" });
        setSearchTerm(""); setSelectedPassportInfo(null); setUploadedFile(null);
    }
  };

  const openAddModal = () => {
    const today = new Date().toISOString().split('T')[0];
    setFormData({ date: today, paymentMethod: "Cash", amount: "", note: "" });
    setSelectedPassportInfo(null); setSearchTerm(""); setUploadedFile(null); setIsModalOpen(true);
  };
  
  const handlePrint = () => window.print();

  if (!isAuthorized) return null;

  return (
    <div className="w-full flex flex-col min-h-screen">
      <div className="mb-6 hidden print:hidden">
        <p className="text-gray-500 text-xs mb-1">Dashboard / Money Receipt</p>
        <h1 className="text-xl font-bold text-gray-800">Money Receipt List ({receipts.length})</h1>
      </div>

      <div className="bg-white p-4 rounded-t-lg shadow-sm border border-gray-200 border-b-0 flex justify-end items-center gap-2 print:hidden">
        <button onClick={openAddModal} className="bg-blue-600 text-white px-4 py-2 rounded text-sm font-bold hover:bg-blue-700 transition">+ Add Payment</button>
      </div>

      <div className="bg-white rounded-b-lg shadow-sm border border-gray-200 overflow-x-auto pb-20 print:hidden text-center">
        {loading ? (
            <div className="p-10 text-gray-400">Loading Receipts...</div>
        ) : (
            <table className="w-full text-sm text-gray-600 whitespace-nowrap">
                <thead className="bg-gray-50 text-gray-800 font-bold border-b uppercase text-xs">
                    <tr>
                        <th className="px-4 py-3 border-r">SL</th>
                        <th className="px-4 py-3 border-r">Date</th>
                        <th className="px-4 py-3 border-r">Voucher</th>
                        <th className="px-4 py-3 border-r">Client Name</th>
                        <th className="px-4 py-3 border-r">Passport No</th>
                        <th className="px-4 py-3 border-r text-right pr-4">Amount</th>
                        <th className="px-4 py-3 border-r text-center">Receipt</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                    {receipts.map((item, index) => (
                        <tr key={item.id} className="hover:bg-blue-50 transition duration-150 text-xs">
                            <td className="px-4 py-3 border-r">{index + 1}</td>
                            <td className="px-4 py-3 border-r">{item.date}</td>
                            <td className="px-4 py-3 border-r">
                                <button onClick={() => setPrintReceipt(item)} className="text-blue-600 font-mono font-bold hover:underline">
                                    {item.voucher_no}
                                </button>
                            </td>
                            <td className="px-4 py-3 border-r font-bold uppercase text-left pl-4">{item.passport_name}</td>
                            <td className="px-4 py-3 border-r font-mono">{item.passport_no}</td>
                            <td className="px-4 py-3 border-r text-right font-bold text-green-600 pr-4">{item.amount}</td>
                            <td className="px-4 py-3 border-r text-center">
                                {item.attachment ? <a href={item.attachment} download className="text-xs bg-gray-100 px-2 py-1 rounded">📎 Down.</a> : "-"}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        )}
      </div>

      {/* === ADD MODAL === */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm print:hidden">
            <div className="bg-white w-full max-w-lg rounded-xl shadow-2xl relative overflow-hidden">
                <div className="bg-blue-600 p-4 flex justify-between items-center text-white"><h2 className="text-lg font-bold">New Money Receipt</h2><button onClick={() => setIsModalOpen(false)}>✕</button></div>
                <form onSubmit={handleSubmit} className="p-6 space-y-4 text-sm">
                    <div className="relative">
                        <label className="block text-xs font-bold text-gray-700 mb-1 uppercase">Search Passport</label>
                        <input type="text" value={searchTerm} onChange={handleSearch} onFocus={() => setShowDropdown(true)} className="w-full px-4 py-2 border border-blue-300 rounded outline-none focus:ring-2 focus:ring-blue-500" placeholder="Type Name or Passport..." />
                        {showDropdown && searchTerm && (
                            <div className="absolute z-10 w-full bg-white border shadow-lg rounded-b-lg top-full max-h-40 overflow-y-auto">
                                {filteredPassports.map((p) => (
                                    <div key={p.id} onClick={() => selectPassport(p)} className="px-4 py-2 hover:bg-blue-50 cursor-pointer border-b border-gray-50">
                                        <p className="font-bold">{p.passport_no} - {p.name}</p>
                                        <p className="text-[10px] text-gray-500 uppercase">ID: {p.unique_id} | Due: {p.due}</p>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                    {selectedPassportInfo && (<div className="bg-yellow-50 border border-yellow-200 p-3 rounded text-xs flex justify-between font-bold">
                        <span>Due: <span className="text-red-600">{selectedPassportInfo.due}</span></span>
                        <span>Total: {selectedPassportInfo.amount}</span>
                    </div>)}
                    <div className="grid grid-cols-2 gap-4">
                        <input type="date" required value={formData.date} onChange={(e) => setFormData({...formData, date: e.target.value})} className="border p-2 rounded"/>
                        <select value={formData.paymentMethod} onChange={(e) => setFormData({...formData, paymentMethod: e.target.value})} className="border p-2 rounded bg-white">
                            <option>Cash</option><option>Bank Transfer</option><option>Bkash/Nagad</option>
                        </select>
                    </div>
                    <input type="number" required value={formData.amount} onChange={(e) => setFormData({...formData, amount: e.target.value})} className="border w-full p-2 rounded" placeholder="Amount (BDT) *"/>
                    <input type="file" accept="image/*,application/pdf" onChange={handleFileChange} className="w-full text-xs text-gray-500"/>
                    <input type="text" value={formData.note} onChange={(e) => setFormData({...formData, note: e.target.value})} className="border w-full p-2 rounded" placeholder="Note (Optional)"/>
                    <button type="submit" className="w-full bg-blue-600 text-white py-3 rounded font-bold shadow-lg">UPDATE & SAVE</button>
                </form>
            </div>
        </div>
      )}

      {/* === PRINT INVOICE MODAL (Same as before) === */}
      {printReceipt && (
        <div className="fixed inset-0 z-[100] bg-white flex flex-col overflow-auto p-4 sm:p-10">
            <div className="flex justify-between items-center sm:max-w-2xl mx-auto w-full mb-6 print:hidden">
                <button onClick={() => setPrintReceipt(null)} className="bg-gray-200 px-4 py-2 rounded">Cancel</button>
                <button onClick={handlePrint} className="bg-blue-600 text-white px-6 py-2 rounded font-bold">Print Receipt</button>
            </div>
            <div className="w-full max-w-3xl mx-auto border p-10 bg-white print:border-none">
                <div className="flex justify-between items-start border-b pb-6 mb-6">
                    <div><Image src={logoUrl} alt="Logo" width={150} height={60} className="object-contain" /><p className="mt-2 text-xs text-gray-500">Ka-09, Kuratoli, Khilkhet, Dhaka, 1229</p></div>
                    <div className="text-right uppercase"><h1 className="text-2xl font-extrabold text-blue-900">Money Receipt</h1><p className="text-xs">Voucher: <strong>{printReceipt.voucher_no}</strong></p><p className="text-xs">Date: {printReceipt.date}</p></div>
                </div>
                <div className="mb-8"><p className="text-xs font-bold text-gray-400 uppercase">Received From:</p><h2 className="text-xl font-bold uppercase">{printReceipt.passport_name}</h2><p className="text-sm">Passport: <strong>{printReceipt.passport_no}</strong></p></div>
                <table className="w-full border text-sm mb-10">
                    <thead className="bg-gray-50"><tr><th className="p-3 text-left border">Description</th><th className="p-3 text-right border">Amount (BDT)</th></tr></thead>
                    <tbody><tr><td className="p-4 border">Payment via {item?.method || 'Cash'} {printReceipt.note && `(${printReceipt.note})`}</td><td className="p-4 border text-right font-bold text-lg">{printReceipt.amount}</td></tr></tbody>
                </table>
                <div className="flex justify-between mt-20"><div className="border-t w-40 text-center text-xs pt-2">Customer Signature</div><div className="border-t w-40 text-center text-xs pt-2">Authorized Signature</div></div>
            </div>
        </div>
      )}
    </div>
  );
}