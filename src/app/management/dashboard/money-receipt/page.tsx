"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

// --- Number to English Words Converter ---
const toWords = (num: number): string => {
  const first = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const mad = ['', 'Thousand', 'Lakh', 'Crore'];
  
  let word = '';

  const helper = (n: number): string => {
    if (n === 0) return '';
    if (n < 20) return first[n] + ' ';
    if (n < 100) return tens[Math.floor(n / 10)] + ' ' + helper(n % 10);
    return first[Math.floor(n / 100)] + ' Hundred ' + helper(n % 100);
  };

  if (num === 0) return 'Zero';

  let chunks = [];
  chunks.push(num % 1000); // hundreds
  num = Math.floor(num / 1000);
  chunks.push(num % 100); // thousands
  num = Math.floor(num / 100);
  chunks.push(num % 100); // lakhs
  num = Math.floor(num / 100);
  chunks.push(num % 100); // crores

  for (let j = 0; j < chunks.length; j++) {
    let part = helper(chunks[j]);
    if (part) word = part + mad[j] + ' ' + word;
  }

  return word.trim() + " Taka Only";
};

const ITEMS_PER_PAGE = 20;

// Design Colors
const PRIMARY_COLOR_CLASS = "bg-[oklch(0.63_0.19_147.2)]";
const TEXT_COLOR_MAIN = "text-[oklch(0.63_0.19_147.2)]"; 

export default function MoneyReceiptPage() {
  const router = useRouter();
  
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [userRole, setUserRole] = useState("");
  const [receipts, setReceipts] = useState<any[]>([]);
  const [passports, setPassports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Modals state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [previewAttachment, setPreviewAttachment] = useState<string | null>(null);

  const [listSearchTerm, setListSearchTerm] = useState(""); 
  const [clientSearchTerm, setClientSearchTerm] = useState(""); 
  const [filteredPassports, setFilteredPassports] = useState<any[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedPassportInfo, setSelectedPassportInfo] = useState<any>(null);

  const [uploadedFile, setUploadedFile] = useState<string | null>(null);
  const [printReceipt, setPrintReceipt] = useState<any>(null);
  const [formData, setFormData] = useState({ date: new Date().toISOString().split('T')[0], paymentMethod: "Cash", amount: "", note: "" });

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

    if (user.username === "Shahin" || user.role === "Admin") {
        setIsAuthorized(true);
        fetchPassportSearchList(); 
    } else {
        router.push("/management/dashboard");
    }
  }, [router]);

  const fetchPassportSearchList = async () => {
    // staff কলাম সিলেক্ট করা আছে
    const { data } = await supabase.from('passport_list').select('id, name, passport_no, unique_id, amount, paid, staff');
    setPassports(data || []);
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
      setReceipts(data || []);
      setTotalCount(count || 0);
    }
    setLoading(false);
  }, [page, listSearchTerm]);

  useEffect(() => {
    if (isAuthorized) fetchReceiptData();
  }, [fetchReceiptData, isAuthorized]);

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

  // Helper to get staff name from passport list using ID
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

  const handleSubmit = async (e: any) => {
    e.preventDefault();
    if (!selectedPassportInfo || !formData.amount) return;

    const amountPaid = parseFloat(formData.amount);
    const voucherNo = await generateVoucherNo();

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
        setFormData({ date: new Date().toISOString().split('T')[0], paymentMethod: "Cash", amount: "", note: "" });
        setClientSearchTerm(""); setSelectedPassportInfo(null); setUploadedFile(null);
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
      
      <style jsx global>{`
        @media print {
          @page { margin: 0; size: auto; }
          body { -webkit-print-color-adjust: exact; }
        }
      `}</style>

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
                                        {/* --- পরিবর্তন: Voucher এর নিচে স্টাফ নাম --- */}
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
                                        <span className="text-base font-black text-slate-900">{item.amount.toLocaleString()} ৳</span>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex justify-center items-center gap-2">
                                            <button 
                                                onClick={() => setPrintReceipt(item)} 
                                                title="Print Receipt"
                                                className={`p-2 hover:bg-slate-100 rounded-full ${TEXT_COLOR_MAIN} transition-all`}
                                            >
                                                🖨️
                                            </button>
                                            {item.attachment ? (
                                                <>
                                                    <button 
                                                        onClick={() => setPreviewAttachment(item.attachment)}
                                                        title="View Attachment"
                                                        className="p-2 hover:bg-slate-100 rounded-full text-blue-500 transition-all"
                                                    >
                                                        👁️
                                                    </button>
                                                    <button 
                                                        onClick={() => handleDownloadAttachment(item.attachment, item.voucher_no)}
                                                        title="Download Attachment"
                                                        className="p-2 hover:bg-slate-100 rounded-full text-teal-600 transition-all"
                                                    >
                                                        📥
                                                    </button>
                                                </>
                                            ) : <span className="w-16"></span>}
                                            
                                            {/* Delete Button - Only for Admin */}
                                            {userRole === 'Admin' && (
                                                <button 
                                                    onClick={() => handleDeleteReceipt(item)}
                                                    title="Delete Receipt"
                                                    className="p-2 hover:bg-red-50 rounded-full text-red-500 transition-all"
                                                >
                                                    🗑️
                                                </button>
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
                                    {/* --- পরিবর্তন: মোবাইল ভিউতে Voucher এর নিচে স্টাফ নাম --- */}
                                    {staffName && <span className="text-[9px] text-slate-400 uppercase font-bold tracking-wider">{staffName}</span>}
                                </div>
                                <span className="text-xs font-bold text-slate-400">{item.date}</span>
                            </div>
                            <h3 className="font-bold text-slate-800 uppercase text-sm mb-1">{item.passport_name}</h3>
                            <div className="flex justify-between items-center mb-3">
                                <span className="text-[10px] bg-slate-100 px-2 py-0.5 rounded font-bold text-slate-500 uppercase">{item.method}</span>
                                <span className="text-lg font-black text-slate-900">{item.amount.toLocaleString()} ৳</span>
                            </div>
                            <div className="grid grid-cols-4 gap-2 border-t pt-3">
                                <button onClick={() => setPrintReceipt(item)} className="p-2 bg-slate-50 rounded text-center text-sm">🖨️</button>
                                {item.attachment ? (
                                    <>
                                        <button onClick={() => setPreviewAttachment(item.attachment)} className="p-2 bg-slate-50 rounded text-center text-sm">👁️</button>
                                        <button onClick={() => handleDownloadAttachment(item.attachment, item.voucher_no)} className="p-2 bg-slate-50 rounded text-center text-sm">📥</button>
                                    </>
                                ) : <div className="col-span-2"></div>}
                                
                                {/* Delete Button - Only for Admin */}
                                {userRole === 'Admin' && (
                                    <button onClick={() => handleDeleteReceipt(item)} className="p-2 bg-red-50 text-red-500 rounded text-center text-sm">🗑️</button>
                                )}
                            </div>
                        </div>
                    )})}
                </div>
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
            <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in duration-200">
                <div className={`${PRIMARY_COLOR_CLASS} p-6 text-white flex justify-between items-center`}>
                    <span className="font-bold uppercase text-xs tracking-[0.2em]">New Money Receipt</span>
                    <button onClick={() => setIsModalOpen(false)} className="text-white/70 hover:text-white transition">✕</button>
                </div>
                <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
                    <div className="relative">
                        <label className="text-xs font-black text-slate-400 uppercase mb-2 block">Search Client (ID/Name/Passport/Staff)</label>
                        <input 
                            type="text" 
                            value={clientSearchTerm} 
                            onChange={handleClientSearch} 
                            required 
                            placeholder="Type to search..." 
                            className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl text-lg font-black text-slate-800 outline-none focus:ring-2 focus:ring-teal-500 placeholder:font-medium placeholder:text-slate-300" 
                        />
                        {showDropdown && filteredPassports.length > 0 && (
                            <div className="absolute w-full mt-1 bg-white border rounded-xl shadow-xl z-20 max-h-40 overflow-y-auto">
                                {filteredPassports.map(p => (
                                    <div key={p.id} onClick={() => selectPassport(p)} className="p-4 hover:bg-slate-50 cursor-pointer border-b last:border-0">
                                        <p className="font-bold text-sm uppercase">{p.name}</p>
                                        <div className="flex justify-between items-end mt-1">
                                            <p className="text-[11px] text-slate-500 font-mono">PP: {p.passport_no}</p>
                                            
                                            {/* Staff Name in Dropdown */}
                                            {p.staff && (
                                                <p className="text-[11px] font-bold text-blue-600 uppercase bg-blue-50 px-2 py-0.5 rounded mx-2">
                                                    Staff: {p.staff}
                                                </p>
                                            )}

                                            <p className="text-[11px] text-teal-600 font-mono font-bold">ID: {p.unique_id}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                             <label className="text-xs font-black text-slate-400 uppercase mb-2 block">Date</label>
                             <input type="date" value={formData.date} onChange={(e) => setFormData({...formData, date: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl text-lg font-black text-slate-800" />
                        </div>
                        <div>
                            <label className="text-xs font-black text-slate-400 uppercase mb-2 block">Method</label>
                            <select value={formData.paymentMethod} onChange={(e) => setFormData({...formData, paymentMethod: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl text-lg font-black text-slate-800">
                                <option>Cash</option>
                                <option>Dutch Bangla Bank</option>
                                <option>Islami Bank</option>
                                <option>Nagad/Bkash</option>
                            </select>
                        </div>
                    </div>
                    <div>
                        <label className="text-xs font-black text-slate-400 uppercase mb-2 block">Amount Received</label>
                        <input type="number" placeholder="0.00" value={formData.amount} onChange={(e) => setFormData({...formData, amount: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl text-2xl font-black text-slate-900 outline-none focus:ring-2 focus:ring-teal-500" required />
                        {formData.amount && <p className="text-[10px] font-bold text-slate-500 mt-2 italic px-1">{toWords(Number(formData.amount))}</p>}
                    </div>
                    <div>
                        <label className="text-xs font-black text-slate-400 uppercase mb-2 block">Note / Remarks</label>
                        <textarea placeholder="Write a note..." value={formData.note} onChange={(e) => setFormData({...formData, note: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl text-lg font-bold text-slate-700 h-24" />
                    </div>
                    <div className="border-2 border-dashed border-slate-200 p-6 rounded-xl text-center bg-slate-50 relative hover:bg-slate-100 transition">
                        <input type="file" onChange={handleFileChange} className="absolute inset-0 opacity-0 cursor-pointer" />
                        <span className="text-sm font-bold text-slate-500 uppercase">{uploadedFile ? "✅ File Attached" : "📁 Click to Upload Attachment"}</span>
                    </div>
                    <button type="submit" className={`w-full ${PRIMARY_COLOR_CLASS} text-white py-5 rounded-2xl font-black text-base uppercase tracking-widest shadow-xl active:scale-[0.98] transition-all`}>Confirm & Save</button>
                </form>
            </div>
        </div>
      )}

      {/* --- Print Receipt Preview --- */}
      {printReceipt && (
        <div className="fixed inset-0 z-[200] bg-white/90 backdrop-blur-sm flex justify-center items-start overflow-y-auto print:fixed print:inset-0 print:bg-white print:p-0 print:block">
            {/* Fix: Added padding top to reveal buttons */}
            <div className="w-full h-full md:h-auto overflow-x-auto flex justify-center items-start p-4 pt-20 md:p-10 md:pt-24">
                <div className="w-[850px] min-w-[850px] bg-white relative p-6 md:p-10 animate-in fade-in duration-300 shadow-2xl print:w-[100%] print:min-w-0 print:max-w-none print:p-8 print:shadow-none print:m-0 print:static">
                    
                    <div className="absolute -top-14 right-0 flex gap-2 print:hidden z-50">
                        <button onClick={() => window.print()} className="bg-blue-600 text-white px-4 py-2 rounded-lg font-bold shadow-md hover:bg-blue-700 transition">Download PDF</button>
                        <button onClick={() => window.print()} className={`${PRIMARY_COLOR_CLASS} text-white px-4 py-2 rounded-lg font-bold shadow-md hover:opacity-90 transition`}>Print</button>
                        <button onClick={() => setPrintReceipt(null)} className="bg-slate-200 text-slate-600 px-4 py-2 rounded-lg font-bold hover:bg-slate-300 transition">Close</button>
                    </div>

                    {/* Receipt Body */}
                    <div className="bg-white relative p-8 font-serif border border-slate-300 print:border-none print:p-0 text-black">
                        <div className="absolute top-0 left-0 w-32 h-32 overflow-hidden print:block">
                            <div className={`w-4 h-[120px] ${PRIMARY_COLOR_CLASS} absolute left-0 top-0 print:print-color-adjust-exact`}></div>
                            <div className={`h-4 w-[120px] ${PRIMARY_COLOR_CLASS} absolute left-0 top-0 print:print-color-adjust-exact`}></div>
                        </div>
                        <div className="absolute top-0 right-0 w-8 h-32 overflow-hidden print:block">
                            <div className={`w-2 h-[80px] ${PRIMARY_COLOR_CLASS} absolute right-0 top-10 print:print-color-adjust-exact`}></div>
                        </div>
                        <div className="flex justify-between items-start mb-6 pl-6 relative z-10 print:flex print:flex-row">
                            <div className="pt-4 flex flex-col items-center">
                                <h1 className="text-6xl font-sans font-black tracking-tighter text-black leading-none">
                                    <span className="text-[#00AEEF] print:text-[#00AEEF]">AL</span> <span className="text-[#ED1C24] print:text-[#ED1C24]">ISLAH</span>
                                </h1>
                                <p className="text-sm font-bold tracking-widest uppercase text-black mt-1 text-center w-full">INTERNATIONAL RL-1628</p>
                            </div>
                            <div className="text-right pt-2 text-sm leading-relaxed text-black">
                                <h2 className="text-2xl font-bold text-[#ED1C24] uppercase mb-1 print:text-[#ED1C24]">AL ISLAH INT</h2>
                                <p className="font-semibold text-black">KA-9, KURATOLI</p>
                                <p className="font-semibold text-black">KHILKHET, DHAKA-1229</p>
                                <p className="text-black underline font-semibold">info@alislahint.com</p>
                                <p className="font-bold text-black">09647-160160</p>
                            </div>
                        </div>
                        <div className="flex justify-center mb-8 relative z-10">
                            <div className={`${PRIMARY_COLOR_CLASS} text-white px-12 py-2 rounded-full shadow-sm border-2 border-white outline outline-1 outline-[oklch(0.63_0.19_147.2)] print:print-color-adjust-exact`}>
                                <h2 className="text-xl font-bold uppercase tracking-widest text-white">Money Receipt</h2>
                            </div>
                        </div>
                        <div className="space-y-6 px-4 relative z-10 text-base font-medium text-black">
                            <div className="flex justify-between items-end">
                                <div className="flex items-end gap-2 w-1/3">
                                    <span className="whitespace-nowrap font-bold text-black">Reg. No.</span>
                                    <div className="border-b-2 border-dotted border-black flex-1 text-center font-mono font-bold text-black">{printReceipt.voucher_no}</div>
                                </div>
                                <div className="flex items-end gap-2 w-1/3 justify-end">
                                    <span className="whitespace-nowrap font-bold text-black">Date :</span>
                                    <div className="border-b-2 border-dotted border-black w-32 text-center font-bold text-black">{printReceipt.date}</div>
                                </div>
                            </div>
                            <div className="flex items-end gap-2">
                                <span className="whitespace-nowrap font-bold text-black">Received with thanks from</span>
                                <div className="border-b-2 border-dotted border-black flex-1 px-4 font-bold uppercase text-lg text-black">{printReceipt.passport_name}</div>
                            </div>
                            <div className="flex items-end gap-2">
                                <span className="whitespace-nowrap font-bold text-black">Amount of pay</span>
                                <div className="border-b-2 border-dotted border-black flex-1 px-4 italic font-bold text-black">{toWords(printReceipt.amount)}</div>
                            </div>
                            <div className="flex items-center gap-4 py-2 text-sm text-black">
                                <div className="flex items-center gap-2">
                                    <span className="whitespace-nowrap font-bold text-black">Note Pay</span>
                                    <div className="w-6 h-6 border-2 border-black flex items-center justify-center font-bold text-black">{printReceipt.method === 'Cash' ? '✓' : ''}</div>
                                </div>
                                <div className="flex items-center gap-2 ml-4">
                                    <span className="whitespace-nowrap font-bold text-black">Cheque</span>
                                    <div className="w-6 h-6 border-2 border-black flex items-center justify-center font-bold text-black">{printReceipt.method !== 'Cash' ? '✓' : ''}</div>
                                </div>
                                <div className="flex items-end gap-2 flex-1">
                                    <span className="whitespace-nowrap ml-2 font-bold text-black">Bank</span>
                                    <div className="border-b-2 border-dotted border-black flex-1 text-center text-xs font-bold text-black">{printReceipt.method !== 'Cash' ? printReceipt.method : ''}</div>
                                </div>
                                <div className="flex items-end gap-2">
                                    <span className="whitespace-nowrap font-bold text-black">Date</span>
                                    <div className="border-b-2 border-dotted border-black w-24 text-center text-xs font-bold text-black">{printReceipt.date}</div>
                                </div>
                            </div>
                            <div className="flex justify-between items-end">
                                <div className="flex items-end gap-2 flex-1 w-full">
                                    <span className="whitespace-nowrap font-bold text-black">For the purpose of</span>
                                    <div className="border-b-2 border-dotted border-black flex-1 px-2 text-sm font-bold text-black">
                                        Visa Processing {printReceipt.passport_no ? `(PP: ${printReceipt.passport_no})` : ''}
                                    </div>
                                </div>
                            </div>
                            <div className="flex items-center mt-6">
                                <span className="font-bold mr-2 text-black">Pay</span>
                                <div className="border-[3px] border-black px-6 py-2 min-w-[200px] text-xl font-black bg-white text-black">
                                    ৳ {printReceipt.amount.toLocaleString()} /-
                                </div>
                            </div>
                        </div>
                        <div className="mt-24 px-4 flex justify-between items-end relative z-10 pb-8">
                            <div className="text-center">
                                <div className="w-40 border-t-2 border-black mb-1"></div>
                                <p className="text-sm font-bold text-black">Received by</p>
                            </div>
                            <div className="text-center">
                                <div className="w-40 border-t-2 border-black mb-1"></div>
                                <p className="text-sm font-bold text-black">Authorized Signature</p>
                            </div>
                        </div>
                        <div className="absolute bottom-0 left-0 right-0 h-4 flex print:h-4">
                            <div className={`w-1/3 ${PRIMARY_COLOR_CLASS} print:print-color-adjust-exact`}></div>
                            <div className="w-1/3 bg-slate-700 print:bg-slate-700 print:print-color-adjust-exact"></div>
                            <div className="w-1/3 bg-[#ED1C24] print:bg-[#ED1C24] print:print-color-adjust-exact"></div>
                        </div>
                        <div className={`absolute bottom-4 left-0 w-0 h-0 border-l-[50px] border-l-[oklch(0.63_0.19_147.2)] border-t-[30px] border-t-transparent border-b-[0px] border-b-transparent print:print-color-adjust-exact`}></div>
                    </div>
                </div>
            </div>
        </div>
      )}
    </div>
  );
}