"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import PrintReceipt from "./PrintReceipt"; // আমরা যে নতুন ফাইলটি বানালাম সেটি ইম্পোর্ট করা হলো

const ITEMS_PER_PAGE = 20;
const PRIMARY_COLOR_CLASS = "bg-[oklch(0.63_0.19_147.2)]";
const TEXT_COLOR_MAIN = "text-[oklch(0.63_0.19_147.2)]"; 

export default function MoneyReceiptPage() {
  const router = useRouter();
  
  const[isAuthorized, setIsAuthorized] = useState(false);
  const [userRole, setUserRole] = useState("");
  const[receipts, setReceipts] = useState<any[]>([]);
  const [passports, setPassports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Modals state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const[previewAttachment, setPreviewAttachment] = useState<string | null>(null);
  const [printReceipt, setPrintReceipt] = useState<any>(null);

  const [listSearchTerm, setListSearchTerm] = useState(""); 
  const[clientSearchTerm, setClientSearchTerm] = useState(""); 
  const [filteredPassports, setFilteredPassports] = useState<any[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const[selectedPassportInfo, setSelectedPassportInfo] = useState<any>(null);
  const [uploadedFile, setUploadedFile] = useState<string | null>(null);
  
  // === Form Data Updated with Gross, Charge, and TrxID ===
  const [formData, setFormData] = useState({ 
      date: new Date().toISOString().split('T')[0], 
      paymentMethod: "Cash", 
      grossAmount: "", 
      chargeAmount: "",
      transactionId: "",
      note: "" 
  });

  const [page, setPage] = useState(0); 
  const [totalCount, setTotalCount] = useState(0);

  // Auth Check
  useEffect(() => {
    const session = localStorage.getItem("currentUser");
    if (!session) {
      router.replace("/management/login");
      return;
    }
    const user = JSON.parse(session);
    setUserRole(user.role);

    if (user.username === "AC-Minhaj-402" || user.username === "Shahin" || user.role === "Admin") {
        setIsAuthorized(true);
        fetchPassportSearchList(); 
    } else {
        router.push("/management/dashboard");
    }
  }, [router]);

  const fetchPassportSearchList = async () => {
    const { data } = await supabase.from('passport_list').select('id, name, passport_no, unique_id, amount, paid, due, staff');
    setPassports(data ||[]);
  };

  const fetchReceiptData = useCallback(async () => {
    setLoading(true);
    const from = page * ITEMS_PER_PAGE;
    const to = from + ITEMS_PER_PAGE - 1;

    let query = supabase.from('money_receipts').select('*', { count: 'exact' });

    if (listSearchTerm) {
        query = query.or(`voucher_no.ilike.%${listSearchTerm}%,passport_name.ilike.%${listSearchTerm}%,passport_no.ilike.%${listSearchTerm}%`);
    }

    const { data, count, error } = await query.order('id', { ascending: false }).range(from, to);

    if (!error) {
      setReceipts(data ||[]);
      setTotalCount(count || 0);
    }
    setLoading(false);
  },[page, listSearchTerm]);

  useEffect(() => {
    if (isAuthorized) fetchReceiptData();
  },[fetchReceiptData, isAuthorized]);

  const handleClientSearch = (e: any) => {
    const term = e.target.value.toLowerCase(); 
    setClientSearchTerm(e.target.value); 
    setShowDropdown(true);
    
    const filtered = passports.filter(p => 
        (p.name && p.name.toLowerCase().includes(term)) || 
        (p.passport_no && p.passport_no.toLowerCase().includes(term)) ||
        (p.unique_id && String(p.unique_id).toLowerCase().includes(term)) ||
        (p.staff && p.staff.toLowerCase().includes(term))
    );
    setFilteredPassports(filtered);
  };

  const selectPassport = (passport: any) => {
    setSelectedPassportInfo(passport);
    setClientSearchTerm(`${passport.name} (ID: ${passport.unique_id || 'N/A'})`);
    setShowDropdown(false);
  };

  const getStaffName = (passportId: number) => {
    const found = passports.find(p => p.id === passportId);
    return found?.staff || "";
  };

  const handleFileChange = (e: any) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => setUploadedFile(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  const handleDownloadAttachment = (attachmentStr: string, voucherNo: string) => {
    if (!attachmentStr) return;
    const link = document.createElement("a");
    link.href = attachmentStr;
    link.download = `Voucher-${voucherNo}-Attachment`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const generateVoucherNo = async () => {
    const { data: lastReceipt } = await supabase
        .from('money_receipts')
        .select('voucher_no')
        .order('id', { ascending: false })
        .limit(1)
        .single();
    
    let nextId = 1001;
    if (lastReceipt && lastReceipt.voucher_no) {
        const parts = lastReceipt.voucher_no.split('-');
        if (parts.length === 2 && !isNaN(parseInt(parts[1]))) {
            nextId = parseInt(parts[1]) + 1;
        }
    }
    return `MR-${nextId}`;
  };

  // === Submit Handler with Duplicate Check & Charge Logic ===
  const handleSubmit = async (e: any) => {
    e.preventDefault();
    if (!selectedPassportInfo) return;

    const grossAmount = parseFloat(formData.grossAmount) || 0;
    const chargeAmount = parseFloat(formData.chargeAmount) || 0;
    const netAmount = grossAmount - chargeAmount; // Net Received

    if (netAmount <= 0) {
        alert("Net amount must be greater than 0");
        return;
    }

    // Duplicate Check Logic
    if (formData.paymentMethod !== "Cash" && formData.transactionId) {
        const { data: existingTrx } = await supabase
            .from('money_receipts')
            .select('voucher_no')
            .eq('transaction_id', formData.transactionId.trim())
            .maybeSingle();
        
        if (existingTrx) {
            alert(`এলার্ট! এই স্লিপ/TrxID টি আগে একবার ব্যবহার করা হয়েছে (Voucher: ${existingTrx.voucher_no} এ)। ডুপ্লিকেট পেমেন্ট নেওয়া যাবে না!`);
            return; 
        }
    } else if (formData.paymentMethod !== "Cash" && !formData.transactionId) {
        alert("Transaction ID or Slip Number is required for Bank/Online payments.");
        return;
    }

    const voucherNo = await generateVoucherNo();

    const { error: rError } = await supabase.from('money_receipts').insert([{
      voucher_no: voucherNo,
      date: formData.date,
      passport_id: selectedPassportInfo.id,
      passport_name: selectedPassportInfo.name,
      passport_no: selectedPassportInfo.passport_no,
      method: formData.paymentMethod,
      gross_amount: grossAmount,
      charge_amount: chargeAmount,
      amount: netAmount, 
      transaction_id: formData.transactionId.trim(),
      note: formData.note,
      attachment: uploadedFile
    }]);

    if (!rError) {
        // Passport list due/paid update
        const newPaidTotal = parseFloat(selectedPassportInfo.paid || "0") + netAmount;
        const newDueTotal = parseFloat(selectedPassportInfo.amount || "0") - newPaidTotal;
        await supabase.from('passport_list').update({ paid: newPaidTotal, due: newDueTotal }).eq('id', selectedPassportInfo.id);
        
        fetchReceiptData();
        fetchPassportSearchList();
        setIsModalOpen(false);
        setFormData({ date: new Date().toISOString().split('T')[0], paymentMethod: "Cash", grossAmount: "", chargeAmount: "", transactionId: "", note: "" });
        setClientSearchTerm(""); setSelectedPassportInfo(null); setUploadedFile(null);
    } else {
        alert("Error saving receipt.");
    }
  };

  const handleDeleteReceipt = async (receipt: any) => {
    if(!window.confirm(`Are you sure you want to delete Voucher ${receipt.voucher_no}? This will adjust the client's balance.`)) return;

    const { data: currentPassport } = await supabase.from('passport_list').select('amount, paid').eq('id', receipt.passport_id).single();

    if(currentPassport) {
        const adjustedPaid = Math.max(0, (currentPassport.paid || 0) - receipt.amount);
        const adjustedDue = (currentPassport.amount || 0) - adjustedPaid;
        await supabase.from('passport_list').update({ paid: adjustedPaid, due: adjustedDue }).eq('id', receipt.passport_id);
    }

    const { error } = await supabase.from('money_receipts').delete().eq('id', receipt.id);

    if(!error) {
        setPrintReceipt(null);
        fetchReceiptData();
        fetchPassportSearchList();
    } else {
        alert("Failed to delete receipt.");
    }
  };

  if (!isAuthorized) return <div className="p-10 text-center font-bold text-slate-400">Loading...</div>;

  return (
    <div className="w-full min-h-screen bg-[#F8FAFC] text-slate-900 font-sans pb-10">
      
      {/* Header */}
      <div className="bg-white border-b border-slate-200 sticky top-0 z-30 px-4 py-4 print:hidden">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
            <div>
                <h1 className={`text-xl md:text-2xl font-black tracking-tight ${TEXT_COLOR_MAIN}`}>Money Receipts</h1>
                <p className="text-[11px] text-slate-500 font-bold uppercase tracking-widest">Al Islah International Accounts</p>
            </div>
            <div className="flex w-full md:w-auto gap-2">
                <input 
                    type="text" 
                    placeholder="Search receipts..." 
                    className="flex-1 md:w-64 bg-slate-100 border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-teal-500 transition-all outline-none font-medium"
                    onChange={(e) => {setListSearchTerm(e.target.value); setPage(0);}}
                />
                <button 
                    onClick={() => setIsModalOpen(true)}
                    className={`${PRIMARY_COLOR_CLASS} text-white px-5 py-2 rounded-xl text-sm font-bold shadow-lg hover:opacity-90 active:scale-95 transition-all`}
                >
                    + New Payment
                </button>
            </div>
        </div>
      </div>

      {/* List Container */}
      <div className="max-w-6xl mx-auto px-4 mt-6 print:hidden">
        {loading ? (
            <div className="text-center py-20 text-slate-400 animate-pulse font-bold uppercase text-xs tracking-widest">Synchronizing Data...</div>
        ) : (
            <div className="space-y-4">
                <div className="hidden md:block bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                    <table className="w-full text-left">
                        <thead className="bg-slate-50 border-b border-slate-100">
                            <tr>
                                <th className="px-6 py-4 text-[10px] font-black uppercase text-slate-400 tracking-widest">Voucher</th>
                                <th className="px-6 py-4 text-[10px] font-black uppercase text-slate-400 tracking-widest">Client</th>
                                <th className="px-6 py-4 text-[10px] font-black uppercase text-slate-400 tracking-widest">Date/Method</th>
                                <th className="px-6 py-4 text-right text-[10px] font-black uppercase text-slate-400 tracking-widest">Amount</th>
                                <th className="px-6 py-4 text-center text-[10px] font-black uppercase text-slate-400 tracking-widest">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                            {receipts.map(item => {
                                const staffName = getStaffName(item.passport_id);
                                return (
                                <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                                    <td className="px-6 py-4">
                                        <p className={`font-mono font-bold ${TEXT_COLOR_MAIN} text-sm`}>{item.voucher_no}</p>
                                        {staffName && <p className="text-[10px] text-slate-400 uppercase font-bold mt-1 tracking-wider">{staffName}</p>}
                                    </td>
                                    <td className="px-6 py-4">
                                        <p className="font-bold text-slate-800 text-sm uppercase">{item.passport_name}</p>
                                        <p className="text-[11px] text-slate-500 font-mono">{item.passport_no}</p>
                                    </td>
                                    <td className="px-6 py-4">
                                        <p className="text-xs font-bold text-slate-600">{item.date}</p>
                                        <p className="text-[10px] font-black text-slate-400 uppercase">{item.method}</p>
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        <span className="text-base font-black text-slate-900">{item.amount?.toLocaleString()} ৳</span>
                                        {item.charge_amount > 0 && (
                                            <p className="text-[10px] text-red-500 font-bold mt-0.5">Charge: -{item.charge_amount} ৳</p>
                                        )}
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex justify-center items-center gap-2">
                                            <button onClick={() => setPrintReceipt(item)} title="Print Receipt" className={`p-2 hover:bg-slate-100 rounded-full ${TEXT_COLOR_MAIN} transition-all`}>🖨️</button>
                                            {item.attachment ? (
                                                <>
                                                    <button onClick={() => setPreviewAttachment(item.attachment)} title="View Attachment" className="p-2 hover:bg-slate-100 rounded-full text-blue-500 transition-all">👁️</button>
                                                    <button onClick={() => handleDownloadAttachment(item.attachment, item.voucher_no)} title="Download Attachment" className="p-2 hover:bg-slate-100 rounded-full text-teal-600 transition-all">📥</button>
                                                </>
                                            ) : <span className="w-16"></span>}
                                            {userRole === 'Admin' && (
                                                <button onClick={() => handleDeleteReceipt(item)} title="Delete Receipt" className="p-2 hover:bg-red-50 rounded-full text-red-500 transition-all">🗑️</button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            )})}
                        </tbody>
                    </table>
                </div>

                {/* Mobile View */}
                <div className="md:hidden space-y-3">
                    {receipts.map(item => {
                         const staffName = getStaffName(item.passport_id);
                         return (
                        <div key={item.id} className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                            <div className="flex justify-between items-start mb-2">
                                <div>
                                    <span className={`text-[10px] font-black ${TEXT_COLOR_MAIN} font-mono block`}>{item.voucher_no}</span>
                                    {staffName && <span className="text-[9px] text-slate-400 uppercase font-bold tracking-wider">{staffName}</span>}
                                </div>
                                <span className="text-xs font-bold text-slate-400">{item.date}</span>
                            </div>
                            <h3 className="font-bold text-slate-800 uppercase text-sm mb-1">{item.passport_name}</h3>
                            <div className="flex justify-between items-end mb-3">
                                <div>
                                    <span className="text-[10px] bg-slate-100 px-2 py-0.5 rounded font-bold text-slate-500 uppercase block w-max">{item.method}</span>
                                    {item.transaction_id && <span className="text-[9px] text-slate-400 mt-1 block">TxID: {item.transaction_id}</span>}
                                </div>
                                <div className="text-right">
                                    <span className="text-lg font-black text-slate-900 block">{item.amount?.toLocaleString()} ৳</span>
                                    {item.charge_amount > 0 && <span className="text-[9px] text-red-500 font-bold block">Charge: -{item.charge_amount} ৳</span>}
                                </div>
                            </div>
                            <div className="grid grid-cols-4 gap-2 border-t pt-3">
                                <button onClick={() => setPrintReceipt(item)} className="p-2 bg-slate-50 rounded text-center text-sm">🖨️</button>
                                {item.attachment ? (
                                    <>
                                        <button onClick={() => setPreviewAttachment(item.attachment)} className="p-2 bg-slate-50 rounded text-center text-sm">👁️</button>
                                        <button onClick={() => handleDownloadAttachment(item.attachment, item.voucher_no)} className="p-2 bg-slate-50 rounded text-center text-sm">📥</button>
                                    </>
                                ) : <div className="col-span-2"></div>}
                                {userRole === 'Admin' && (
                                    <button onClick={() => handleDeleteReceipt(item)} className="p-2 bg-red-50 text-red-500 rounded text-center text-sm">🗑️</button>
                                )}
                            </div>
                        </div>
                    )})}
                </div>

                {/* === Pagination Controls === */}
                {totalCount > ITEMS_PER_PAGE && (
                    <div className="bg-white p-4 rounded-xl border border-slate-200 flex justify-between items-center shadow-sm">
                        <p className="text-xs font-bold text-slate-500">
                            Showing {page * ITEMS_PER_PAGE + 1} to {Math.min((page + 1) * ITEMS_PER_PAGE, totalCount)} of {totalCount}
                        </p>
                        <div className="flex gap-2">
                            <button onClick={() => setPage(p => p - 1)} disabled={page === 0} className="px-4 py-2 bg-slate-100 rounded-lg text-xs font-bold text-slate-600 disabled:opacity-50 hover:bg-slate-200 transition">
                                Previous
                            </button>
                            <button onClick={() => setPage(p => p + 1)} disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} className="px-4 py-2 bg-slate-100 rounded-lg text-xs font-bold text-slate-600 disabled:opacity-50 hover:bg-slate-200 transition">
                                Next
                            </button>
                        </div>
                    </div>
                )}
            </div>
        )}
      </div>

      {/* Attachment Preview Modal */}
      {previewAttachment && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm print:hidden" onClick={() => setPreviewAttachment(null)}>
            <div className="bg-white p-2 rounded-xl max-w-4xl max-h-[90vh] overflow-auto relative">
                <button onClick={() => setPreviewAttachment(null)} className="absolute top-2 right-2 bg-red-500 text-white w-8 h-8 rounded-full font-bold shadow-lg z-10">✕</button>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={previewAttachment} alt="Attachment" className="max-w-full h-auto rounded-lg" />
            </div>
        </div>
      )}

      {/* Modal - Add New Receipt */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto print:hidden">
            <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in duration-200 my-auto">
                <div className={`${PRIMARY_COLOR_CLASS} p-6 text-white flex justify-between items-center`}>
                    <span className="font-bold uppercase text-xs tracking-[0.2em]">New Money Receipt</span>
                    <button onClick={() => setIsModalOpen(false)} className="text-white/70 hover:text-white transition">✕</button>
                </div>
                <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
                    <div className="relative">
                        <label className="text-xs font-black text-slate-400 uppercase mb-2 block">Search Client (ID/Name/Passport/Staff)</label>
                        <input type="text" value={clientSearchTerm} onChange={handleClientSearch} required placeholder="Type to search..." className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl text-lg font-black text-slate-800 outline-none focus:ring-2 focus:ring-teal-500 placeholder:font-medium placeholder:text-slate-300" />
                        {showDropdown && filteredPassports.length > 0 && (
                            <div className="absolute w-full mt-1 bg-white border rounded-xl shadow-xl z-20 max-h-40 overflow-y-auto">
                                {filteredPassports.map(p => (
                                    <div key={p.id} onClick={() => selectPassport(p)} className="p-4 hover:bg-slate-50 cursor-pointer border-b last:border-0">
                                        <p className="font-bold text-sm uppercase">{p.name}</p>
                                        <div className="flex justify-between items-end mt-1">
                                            <p className="text-[11px] text-slate-500 font-mono">PP: {p.passport_no}</p>
                                            {p.staff && <p className="text-[11px] font-bold text-blue-600 uppercase bg-blue-50 px-2 py-0.5 rounded mx-2">Staff: {p.staff}</p>}
                                            <p className="text-[11px] text-teal-600 font-mono font-bold">ID: {p.unique_id}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                    
                    {selectedPassportInfo && (
                        <div className="bg-yellow-50 border border-yellow-200 p-3 rounded-xl text-xs flex justify-between items-center">
                            <span className="text-slate-600">Current Due:</span>
                            <span className="text-red-600 font-black text-sm">{selectedPassportInfo.due} BDT</span>
                        </div>
                    )}

                    <div className="grid grid-cols-2 gap-4">
                        <div>
                             <label className="text-xs font-black text-slate-400 uppercase mb-2 block">Date</label>
                             <input type="date" value={formData.date} onChange={(e) => setFormData({...formData, date: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl text-lg font-black text-slate-800" />
                        </div>
                        <div>
                            <label className="text-xs font-black text-slate-400 uppercase mb-2 block">Method</label>
                            <select value={formData.paymentMethod} onChange={(e) => setFormData({...formData, paymentMethod: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl text-lg font-black text-slate-800 outline-none focus:ring-2 focus:ring-teal-500">
                                <option>Cash</option>
                                <option>Dutch Bangla Bank</option>
                                <option>Islami Bank</option>
                                <option>BRAC Bank</option>      {/* নতুন যোগ করা হলো */}
                                <option>Sonali Bank</option>    {/* নতুন যোগ করা হলো */}
                                <option>Nagad/Bkash/Rocket</option>
                            </select>
                        </div>
                    </div>

                    {formData.paymentMethod !== "Cash" && (
                        <div>
                            <label className="text-xs font-black text-slate-400 uppercase mb-2 block flex items-center gap-1">
                                Transaction ID / Slip No <span className="text-red-500">*</span>
                            </label>
                            <input type="text" required placeholder="e.g. TXN987654321" value={formData.transactionId} onChange={(e) => setFormData({...formData, transactionId: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl text-sm font-bold text-slate-800 outline-none focus:ring-2 focus:ring-teal-500" />
                        </div>
                    )}

                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                        <div className="grid grid-cols-2 gap-4 items-center">
                            <label className="text-xs font-black text-slate-500 uppercase">Gross Amount (Sent)</label>
                            <input type="number" required placeholder="0.00" value={formData.grossAmount} onChange={(e) => setFormData({...formData, grossAmount: e.target.value})} className="w-full bg-white border border-slate-300 p-2 rounded-lg text-sm font-bold text-slate-900 outline-none focus:border-teal-500 text-right" />
                        </div>
                        <div className="grid grid-cols-2 gap-4 items-center">
                            <label className="text-xs font-black text-slate-500 uppercase">Bank/Online Charge</label>
                            <input type="number" placeholder="0.00" value={formData.chargeAmount} onChange={(e) => setFormData({...formData, chargeAmount: e.target.value})} className="w-full bg-white border border-slate-300 p-2 rounded-lg text-sm font-bold text-red-500 outline-none focus:border-teal-500 text-right" />
                        </div>
                        <div className="grid grid-cols-2 gap-4 items-center pt-2 border-t border-slate-200">
                            <label className="text-xs font-black text-teal-600 uppercase">Net Amount Received</label>
                            <div className="w-full bg-teal-50 border border-teal-200 p-2 rounded-lg text-lg font-black text-teal-700 text-right">
                                {(parseFloat(formData.grossAmount || "0") - parseFloat(formData.chargeAmount || "0")).toLocaleString()} ৳
                            </div>
                        </div>
                    </div>

                    <div>
                        <label className="text-xs font-black text-slate-400 uppercase mb-2 block">Note / Remarks</label>
                        <textarea placeholder="Write a note..." value={formData.note} onChange={(e) => setFormData({...formData, note: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl text-sm font-bold text-slate-700 h-20 outline-none focus:ring-2 focus:ring-teal-500" />
                    </div>

                    <div className="border-2 border-dashed border-slate-200 p-4 rounded-xl text-center bg-slate-50 relative hover:bg-slate-100 transition">
                        <input type="file" onChange={handleFileChange} className="absolute inset-0 opacity-0 cursor-pointer" />
                        <span className="text-xs font-bold text-slate-500 uppercase">{uploadedFile ? "✅ File Attached" : "📁 Upload Attachment (Slip)"}</span>
                    </div>

                    <button type="submit" className={`w-full mt-2 ${PRIMARY_COLOR_CLASS} text-white py-4 rounded-xl font-black text-sm uppercase tracking-widest shadow-lg active:scale-[0.98] transition-all`}>Confirm & Save Payment</button>
                </form>
            </div>
        </div>
      )}

      {/* --- Print Receipt Integration --- */}
      {printReceipt && <PrintReceipt printReceipt={printReceipt} onClose={() => setPrintReceipt(null)} />}

    </div>
  );
}