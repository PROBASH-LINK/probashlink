"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";

export default function MoneyReceiptPage() {
  const router = useRouter();
  
  // === সিকিউরিটি চেক ===
  useEffect(() => {
    const user = JSON.parse(localStorage.getItem("currentUser") || "{}");
    // যদি স্পেশাল ইউজার না হয়, বের করে দেওয়া হবে
    if (user.username !== "AC-Minhaj-402") {
        alert("⛔ Access Denied: Authorized Personnel Only!");
        router.push("/management/dashboard");
    }
  }, [router]);
  
  // ... (বাকি কোড আগের মতোই থাকবে, কপি করে বসিয়ে দিন) ...
  // নিচে আগের পুরো ফাইলটির কোড আবার দিচ্ছি যাতে কনফিউশন না হয়:

  // === স্টেটস ===
  const [receipts, setReceipts] = useState<any[]>([]);
  const [passports, setPassports] = useState<any[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [filteredPassports, setFilteredPassports] = useState<any[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedPassportInfo, setSelectedPassportInfo] = useState<any>(null);
  const [uploadedFile, setUploadedFile] = useState<string | null>(null);
  const [printReceipt, setPrintReceipt] = useState<any>(null);
  const [formData, setFormData] = useState({ date: "", paymentMethod: "Cash", amount: "", note: "" });

  const logoUrl = "/images/logo.png"; 

  useEffect(() => {
    const storedReceipts = localStorage.getItem("moneyReceiptList");
    if (storedReceipts) setReceipts(JSON.parse(storedReceipts));
    const storedPassports = localStorage.getItem("passportList");
    if (storedPassports) {
        const parsedPassports = JSON.parse(storedPassports);
        setPassports(parsedPassports);
        setFilteredPassports(parsedPassports);
    }
  }, []);

  const handleSearch = (e: any) => {
    const term = e.target.value.toLowerCase();
    setSearchTerm(term);
    setShowDropdown(true);
    const filtered = passports.filter(p => p.name?.toLowerCase().includes(term) || p.passportNo?.toLowerCase().includes(term) || (p.uniqueId && p.uniqueId.toString().includes(term)));
    setFilteredPassports(filtered);
  };

  const selectPassport = (passport: any) => {
    setSelectedPassportInfo(passport);
    setSearchTerm(`${passport.passportNo} - ${passport.name}`);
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

  const handleSubmit = (e: any) => {
    e.preventDefault();
    const amountPaid = parseFloat(formData.amount);
    if (!selectedPassportInfo) { alert("Select passport first."); return; }
    if (amountPaid <= 0) { alert("Amount must be greater than 0"); return; }

    const newReceipt = {
      id: Date.now(),
      voucherNo: `MR-${2026}${receipts.length + 1}`,
      date: formData.date,
      passportName: selectedPassportInfo.name,
      passportNo: selectedPassportInfo.passportNo,
      paymentMethod: formData.paymentMethod,
      amount: amountPaid,
      note: formData.note,
      attachment: uploadedFile
    };

    const updatedReceipts = [newReceipt, ...receipts];
    setReceipts(updatedReceipts);
    localStorage.setItem("moneyReceiptList", JSON.stringify(updatedReceipts));

    const updatedPassports = passports.map((p) => {
        if (p.id === selectedPassportInfo.id) {
            const currentPaid = parseFloat(p.paid) || 0;
            const currentTotal = parseFloat(p.amount) || 0;
            const newPaid = currentPaid + amountPaid;
            const newDue = currentTotal - newPaid;
            return { ...p, paid: newPaid.toString(), due: newDue.toString() };
        }
        return p;
    });

    setPassports(updatedPassports);
    localStorage.setItem("passportList", JSON.stringify(updatedPassports));
    setFormData({ date: "", paymentMethod: "Cash", amount: "", note: "" });
    setSearchTerm(""); setSelectedPassportInfo(null); setUploadedFile(null); setIsModalOpen(false);
    alert("Payment Added!");
  };

  const openAddModal = () => {
    const today = new Date().toISOString().split('T')[0];
    setFormData({ date: today, paymentMethod: "Cash", amount: "", note: "" });
    setSelectedPassportInfo(null); setSearchTerm(""); setUploadedFile(null); setIsModalOpen(true);
  };
  
  const handlePrint = () => window.print();

  return (
    <div className="w-full flex flex-col min-h-screen">
      <div className="mb-6 hidden print:hidden"><p className="text-gray-500 text-xs mb-1">Dashboard / Money Receipt</p><h1 className="text-xl font-bold text-gray-800">Money Receipt List ({receipts.length})</h1></div>
      <div className="bg-white p-4 rounded-t-lg shadow-sm border border-gray-200 border-b-0 flex justify-end items-center gap-2 print:hidden"><button onClick={openAddModal} className="bg-blue-600 text-white px-4 py-2 rounded text-sm font-bold hover:bg-blue-700 transition">+ Add Payment</button></div>
      <div className="bg-white rounded-b-lg shadow-sm border border-gray-200 overflow-x-auto pb-20 print:hidden">
        <table className="w-full text-left text-sm text-gray-600 whitespace-nowrap">
            <thead className="bg-gray-50 text-gray-800 font-semibold border-b border-gray-200 uppercase text-xs">
                <tr>
                    <th className="px-4 py-3 border-r text-center">SL</th><th className="px-4 py-3 border-r">Date</th><th className="px-4 py-3 border-r">Voucher</th><th className="px-4 py-3 border-r">Name</th><th className="px-4 py-3 border-r">Passport No</th><th className="px-4 py-3 border-r">Method</th><th className="px-4 py-3 border-r text-right">Amount</th><th className="px-4 py-3 border-r text-center">Receipt</th>
                </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
                {receipts.length === 0 ? ( <tr><td colSpan={8} className="text-center py-10 text-gray-400">No receipts found.</td></tr> ) : (
                    receipts.map((item, index) => (
                        <tr key={item.id} className="hover:bg-blue-50 transition duration-150 text-xs">
                            <td className="px-4 py-3 border-r border-gray-100 text-center font-bold">{index + 1}</td>
                            <td className="px-4 py-3 border-r border-gray-100">{item.date}</td>
                            <td className="px-4 py-3 border-r border-gray-100"><button onClick={() => setPrintReceipt(item)} className="text-blue-600 font-mono font-bold hover:underline">{item.voucherNo}</button></td>
                            <td className="px-4 py-3 border-r border-gray-100 font-bold uppercase">{item.passportName}</td>
                            <td className="px-4 py-3 border-r border-gray-100">{item.passportNo}</td>
                            <td className="px-4 py-3 border-r border-gray-100">{item.paymentMethod}</td>
                            <td className="px-4 py-3 border-r border-gray-100 text-right font-bold text-green-600">{item.amount}</td>
                            <td className="px-4 py-3 border-r border-gray-100 text-center">{item.attachment ? <a href={item.attachment} download={`Receipt_${item.voucherNo}`} className="text-xs bg-gray-200 px-2 py-1 rounded hover:bg-gray-300">📎 Download</a> : <span className="text-gray-400">-</span>}</td>
                        </tr>
                    ))
                )}
            </tbody>
        </table>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm print:hidden">
            <div className="bg-white w-full max-w-lg rounded-xl shadow-2xl relative overflow-hidden">
                <div className="bg-blue-600 p-4 flex justify-between items-center text-white"><h2 className="text-lg font-bold">Add Money Receipt</h2><button onClick={() => setIsModalOpen(false)} className="w-8 h-8 rounded-full hover:bg-blue-700">✕</button></div>
                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    <div className="relative">
                        <label className="block text-xs font-bold text-gray-700 mb-1">Search Passport</label>
                        <input type="text" value={searchTerm} onChange={handleSearch} onFocus={() => setShowDropdown(true)} className="w-full px-4 py-2 border border-blue-300 rounded focus:ring-2 focus:ring-blue-500 outline-none text-sm" placeholder="Type name or number..." />
                        {showDropdown && searchTerm && (
                            <div className="absolute z-10 w-full bg-white border border-gray-200 max-h-40 overflow-y-auto shadow-lg rounded-b-lg top-full left-0">
                                {filteredPassports.map((p) => (
                                    <div key={p.id} onClick={() => selectPassport(p)} className="px-4 py-2 hover:bg-blue-50 cursor-pointer text-sm border-b border-gray-50"><p className="font-bold text-gray-800">{p.passportNo} - {p.name}</p><p className="text-xs text-gray-500">ID: {p.uniqueId}</p></div>
                                ))}
                            </div>
                        )}
                    </div>
                    {selectedPassportInfo && (<div className="bg-yellow-50 border border-yellow-200 p-3 rounded text-xs flex justify-between"><p>Total: <strong>{selectedPassportInfo.amount}</strong></p><p className="text-green-600">Paid: <strong>{selectedPassportInfo.paid}</strong></p><p className="text-red-600">Due: <strong>{selectedPassportInfo.due}</strong></p></div>)}
                    <div className="grid grid-cols-2 gap-4">
                        <div><label className="block text-xs font-bold text-gray-700 mb-1">Date</label><input type="date" name="date" required value={formData.date} onChange={(e) => setFormData({...formData, date: e.target.value})} className="w-full px-3 py-2 border rounded text-sm"/></div>
                        <div><label className="block text-xs font-bold text-gray-700 mb-1">Method</label><select name="paymentMethod" value={formData.paymentMethod} onChange={(e) => setFormData({...formData, paymentMethod: e.target.value})} className="w-full px-3 py-2 border rounded text-sm bg-white"><option>Cash</option><option>Bank Transfer</option><option>Bkash/Nagad</option></select></div>
                    </div>
                    <div><label className="block text-xs font-bold text-gray-700 mb-1">Amount (BDT)</label><input type="number" name="amount" required value={formData.amount} onChange={(e) => setFormData({...formData, amount: e.target.value})} className="w-full px-3 py-2 border rounded text-sm" placeholder="e.g. 50000"/></div>
                    <div><label className="block text-xs font-bold text-gray-700 mb-1">Upload Receipt</label><input type="file" accept="image/*,application/pdf" onChange={handleFileChange} className="w-full text-sm text-gray-500"/></div>
                    <div><label className="block text-xs font-bold text-gray-700 mb-1">Note</label><input type="text" name="note" value={formData.note} onChange={(e) => setFormData({...formData, note: e.target.value})} className="w-full px-3 py-2 border rounded text-sm"/></div>
                    <button type="submit" className="w-full bg-blue-600 text-white py-2 rounded font-bold hover:bg-blue-700 transition shadow-md mt-2">Save Payment</button>
                </form>
            </div>
        </div>
      )}
      {/* Invoice Modal same as before */}
      {printReceipt && (
        <div className="fixed inset-0 z-[100] bg-white flex flex-col overflow-auto p-4 sm:p-10">
            <div className="flex justify-between items-center sm:max-w-2xl mx-auto w-full mb-6 print:hidden">
                <button onClick={() => setPrintReceipt(null)} className="bg-gray-200 px-4 py-2 rounded hover:bg-gray-300">Cancel</button>
                <button onClick={handlePrint} className="bg-blue-600 text-white px-6 py-2 rounded font-bold hover:bg-blue-700">Print / Download PDF</button>
            </div>
            <div className="w-full max-w-3xl mx-auto border border-gray-300 p-10 bg-white shadow-none sm:shadow-lg print:shadow-none print:border-none">
                <div className="flex justify-between items-start border-b pb-6 mb-6">
                    <div><Image src={logoUrl} alt="Logo" width={150} height={60} className="object-contain" /><p className="mt-2 text-sm text-gray-500 w-64">Ka-09, Kuratoli, Khilkhet, Dhaka, Bangladesh 1229</p><p className="text-sm text-gray-500">Phone: 09647-160160</p></div>
                    <div className="text-right"><h1 className="text-3xl font-extrabold text-blue-900 uppercase">Money Receipt</h1><p className="text-gray-600 mt-1">Voucher No: <span className="font-mono font-bold text-black">{printReceipt.voucherNo}</span></p><p className="text-gray-600">Date: {printReceipt.date}</p></div>
                </div>
                <div className="mb-8"><p className="text-sm text-gray-500 uppercase font-bold mb-2">Received From:</p><h2 className="text-xl font-bold text-gray-800 uppercase">{printReceipt.passportName}</h2><p className="text-gray-700">Passport No: <span className="font-mono font-bold">{printReceipt.passportNo}</span></p></div>
                <table className="w-full mb-8 border-collapse"><thead><tr className="bg-gray-100 text-gray-700 text-sm uppercase"><th className="py-3 px-4 text-left border">Description</th><th className="py-3 px-4 text-right border">Amount (BDT)</th></tr></thead><tbody><tr><td className="py-4 px-4 border text-gray-700">Payment Received via {printReceipt.paymentMethod}{printReceipt.note && <div className="text-xs text-gray-500 mt-1">Note: {printReceipt.note}</div>}</td><td className="py-4 px-4 border text-right font-bold text-lg">{printReceipt.amount}</td></tr></tbody></table>
                <div className="flex justify-between items-end mt-16 print:mt-24"><div className="text-center"><div className="border-t border-gray-400 w-40 mb-2"></div><p className="text-xs text-gray-500">Customer Signature</p></div><div className="text-center"><div className="border-t border-gray-400 w-40 mb-2"></div><p className="text-xs text-gray-500">Authorized Signature</p></div></div>
                <div className="mt-10 text-center text-xs text-gray-400 border-t pt-4">Thank you for your business. | AL ISLAH INT.</div>
            </div>
        </div>
      )}
    </div>
  );
}