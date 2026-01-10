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
  
  const [searchTerm, setSearchTerm] = useState("");
  const [filteredPassports, setFilteredPassports] = useState<any[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedPassportInfo, setSelectedPassportInfo] = useState<any>(null);

  const [uploadedFile, setUploadedFile] = useState<string | null>(null);
  const [printReceipt, setPrintReceipt] = useState<any>(null);
  const [formData, setFormData] = useState({ date: "", paymentMethod: "Cash", amount: "", note: "" });

  const logoUrl = "/images/logo.png"; 

  useEffect(() => {
    const user = JSON.parse(localStorage.getItem("currentUser") || "{}");
    if (user.username !== "AC-Minhaj-402") {
        router.push("/management/dashboard");
    } else {
        setIsAuthorized(true);
        fetchInitialData();
    }
  }, [router]);

  const fetchInitialData = async () => {
    setLoading(true);
    const { data: rData } = await supabase.from('money_receipts').select('*').order('id', { ascending: false });
    setReceipts(rData || []);
    const { data: pData } = await supabase.from('passport_list').select('*');
    setPassports(pData || []);
    setFilteredPassports(pData || []);
    setLoading(false);
  };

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
        setSearchTerm(""); setSelectedPassportInfo(null);
    }
  };

  if (!isAuthorized) return null;

  return (
    <div className="w-full flex flex-col min-h-screen">
      <div className="bg-white p-4 rounded shadow-sm border mb-6 flex justify-between items-center print:hidden">
        <h1 className="text-xl font-bold">Money Receipt List</h1>
        <button onClick={() => setIsModalOpen(true)} className="bg-blue-600 text-white px-4 py-2 rounded font-bold">+ Add Payment</button>
      </div>

      <div className="bg-white rounded shadow overflow-x-auto print:hidden">
        <table className="w-full text-sm text-left">
            <thead className="bg-gray-50 uppercase font-bold text-xs border-b">
                <tr><th className="p-4">SL</th><th className="p-4">Date</th><th className="p-4">Voucher</th><th className="p-4">Client Name</th><th className="p-4 pr-4 text-right">Amount</th></tr>
            </thead>
            <tbody>
                {receipts.map((item, index) => (
                    <tr key={item.id} className="border-b hover:bg-gray-50">
                        <td className="p-4">{index + 1}</td>
                        <td className="p-4">{item.date}</td>
                        <td className="p-4 font-bold text-blue-600 cursor-pointer" onClick={() => setPrintReceipt(item)}>{item.voucher_no}</td>
                        <td className="p-4 uppercase font-bold">{item.passport_name}</td>
                        <td className="p-4 text-right font-bold text-green-600">{item.amount}</td>
                    </tr>
                ))}
            </tbody>
        </table>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm print:hidden">
            <div className="bg-white w-full max-w-lg rounded-xl shadow-2xl p-6">
                <h2 className="text-lg font-bold mb-4">Add Payment</h2>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <input type="text" value={searchTerm} onChange={handleSearch} className="w-full border p-2 rounded" placeholder="Search Client..." />
                    {showDropdown && (
                        <div className="border rounded bg-white max-h-32 overflow-y-auto">
                            {filteredPassports.map(p => <div key={p.id} onClick={() => selectPassport(p)} className="p-2 hover:bg-gray-50 cursor-pointer border-b text-xs">{p.passport_no} - {p.name}</div>)}
                        </div>
                    )}
                    <div className="grid grid-cols-2 gap-4">
                        <input type="date" required value={formData.date} onChange={(e) => setFormData({...formData, date: e.target.value})} className="border p-2 rounded"/>
                        <select value={formData.paymentMethod} onChange={(e) => setFormData({...formData, paymentMethod: e.target.value})} className="border p-2 rounded"><option>Cash</option><option>Bank</option></select>
                    </div>
                    <input type="number" required value={formData.amount} onChange={(e) => setFormData({...formData, amount: e.target.value})} className="border w-full p-2 rounded" placeholder="Amount (BDT)"/>
                    <button type="submit" className="w-full bg-blue-600 text-white py-3 rounded font-bold">Save Receipt</button>
                    <button type="button" onClick={() => setIsModalOpen(false)} className="w-full text-gray-500">Cancel</button>
                </form>
            </div>
        </div>
      )}

      {printReceipt && (
        <div className="fixed inset-0 z-[100] bg-white flex flex-col p-10 overflow-auto">
            <div className="flex justify-between mb-10 print:hidden">
                <button onClick={() => setPrintReceipt(null)} className="bg-gray-200 px-4 py-2 rounded font-bold">Close</button>
                <button onClick={() => window.print()} className="bg-blue-600 text-white px-6 py-2 rounded font-bold">Print Receipt</button>
            </div>
            <div className="max-w-3xl mx-auto border p-10 w-full">
                <div className="flex justify-between border-b pb-6 mb-6">
                    <div><Image src={logoUrl} alt="Logo" width={150} height={60} /><p className="text-xs text-gray-500 mt-2">Ka-09, Kuratoli, Khilkhet, Dhaka</p></div>
                    <div className="text-right uppercase"><h1 className="text-xl font-bold text-blue-900">Money Receipt</h1><p className="text-xs">Voucher: {printReceipt.voucher_no}</p></div>
                </div>
                <div className="mb-10 text-sm"><p className="text-gray-400 font-bold">Received From:</p><h2 className="text-lg font-bold uppercase">{printReceipt.passport_name}</h2><p>Passport: {printReceipt.passport_no}</p></div>
                <table className="w-full border mb-10 text-sm">
                    <thead><tr className="bg-gray-50 font-bold border-b"><th className="p-3 text-left">Description</th><th className="p-3 text-right">Amount (BDT)</th></tr></thead>
                    {/* এখানে 'item' এর বদলে 'printReceipt' ব্যবহার করে এরর ফিক্স করা হয়েছে */}
                    <tbody><tr><td className="p-3">Payment via {printReceipt.method || 'Cash'} {printReceipt.note && `(${printReceipt.note})`}</td><td className="p-3 text-right font-bold">{printReceipt.amount}</td></tr></tbody>
                </table>
                <div className="flex justify-between mt-20 text-xs border-t pt-4 font-bold text-gray-400"><p>Applicant Signature</p><p>Authorized Signature</p></div>
            </div>
        </div>
      )}
    </div>
  );
}