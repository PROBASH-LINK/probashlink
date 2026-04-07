"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import PrintReceipt from "./PrintReceipt";
import NewReceiptModal from "./NewReceiptModal"; 
import NewTakamolModal from "./NewTakamolModal"; // 🎯 নতুন তাকামুল মোডাল
import { logActivity } from "@/lib/activityLogger";

// PDF Libraries
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

const ITEMS_PER_PAGE = 20; 
const PRIMARY_COLOR_CLASS = "bg-[oklch(0.63_0.19_147.2)]";
const TEXT_COLOR_MAIN = "text-[oklch(0.63_0.19_147.2)]"; 

export default function MoneyReceiptPage() {
  const router = useRouter();
  
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [userRole, setUserRole] = useState("");
  
  // States for General Receipts
  const[receipts, setReceipts] = useState<any[]>([]);
  const [passports, setPassports] = useState<any[]>([]);
  const [page, setPage] = useState(0); 
  const[totalCount, setTotalCount] = useState(0);

  // 🎯 States for Takamol Payments
  const[takamolPayments, setTakamolPayments] = useState<any[]>([]);
  const [takamolPage, setTakamolPage] = useState(0);
  const [takamolTotal, setTakamolTotal] = useState(0);

  const[loading, setLoading] = useState(true);
  const [isLedgerClosed, setIsLedgerClosed] = useState(false);
  
  const [activeTab, setActiveTab] = useState<"GENERAL" | "TAKAMOL">("GENERAL"); // 🎯 নতুন ট্যাব স্টেট

  // Modals
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isTakamolModalOpen, setIsTakamolModalOpen] = useState(false); // 🎯 তাকামুল মোডাল স্টেট
  const [previewAttachment, setPreviewAttachment] = useState<string | null>(null);
  const [printReceipt, setPrintReceipt] = useState<any>(null);

  const[listSearchTerm, setListSearchTerm] = useState(""); 
  const todayDate = new Date().toISOString().split('T')[0];

  useEffect(() => {
    const session = localStorage.getItem("currentUser");
    if (!session) {
      router.replace("/management/login");
      return;
    }
    const user = JSON.parse(session);
    setCurrentUser(user);
    setUserRole(user.role);

    if (user.username === "AC-Minhaj-402" || user.username === "Shahin" || user.role === "Admin") {
        setIsAuthorized(true);
        fetchPassportSearchList(); 
        checkLedgerStatus(); 
    } else {
        router.push("/management/dashboard");
    }
  },[router]);

  const checkLedgerStatus = async () => {
      const { data } = await supabase.from('daily_settlements').select('status').eq('settlement_date', todayDate).maybeSingle();
      if (data && (data.status === 'Pending' || data.status === 'Approved')) {
          setIsLedgerClosed(true);
      } else {
          setIsLedgerClosed(false);
      }
  };

  const fetchPassportSearchList = async () => {
    const { data } = await supabase.from('passport_list').select('id, name, passport_no, unique_id, amount, paid, staff, referred_by, referral_discount_applied, is_free_medical');
    setPassports(data ||[]);
  };

  // 🎯 General Receipts Fetch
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

  // 🎯 Takamol Payments Fetch
  const fetchTakamolData = useCallback(async () => {
    setLoading(true);
    const from = takamolPage * ITEMS_PER_PAGE;
    const to = from + ITEMS_PER_PAGE - 1;

    let query = supabase.from('takamol_payments').select('*', { count: 'exact' });

    if (listSearchTerm) {
        query = query.ilike('title', `%${listSearchTerm}%`);
    }

    const { data, count, error } = await query.order('id', { ascending: false }).range(from, to);

    if (!error) {
      setTakamolPayments(data ||[]);
      setTakamolTotal(count || 0);
    }
    setLoading(false);
  },[takamolPage, listSearchTerm]);

  useEffect(() => {
    if (isAuthorized) {
        if (activeTab === "GENERAL") fetchReceiptData();
        else fetchTakamolData();
    }
  },[fetchReceiptData, fetchTakamolData, isAuthorized, activeTab]);

  const getStaffName = (passportId: number) => {
    const found = passports.find(p => p.id === passportId);
    return found?.staff || "";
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

  const handleDeleteReceipt = async (receipt: any) => {
    if(receipt.date === todayDate && isLedgerClosed) {
         alert("আজকের লেজার ক্লোজ করা হয়েছে! ডিলিট করতে হলে এডমিনকে লেজার Reject করতে হবে।");
         return;
    }
    if(!window.confirm(`Are you sure you want to delete Voucher ${receipt.voucher_no}?`)) return;

    const { data: currentPassport } = await supabase.from('passport_list').select('amount, paid').eq('id', receipt.passport_id).single();
    if(currentPassport) {
        const adjustedPaid = Math.max(0, (currentPassport.paid || 0) - receipt.amount);
        const adjustedDue = (currentPassport.amount || 0) - adjustedPaid;
        await supabase.from('passport_list').update({ paid: adjustedPaid, due: adjustedDue }).eq('id', receipt.passport_id);
    }

    const { error } = await supabase.from('money_receipts').delete().eq('id', receipt.id);

    if(!error) {
        await logActivity('DELETE', 'Money Receipt', `Deleted Receipt ${receipt.voucher_no}`);
        setPrintReceipt(null);
        fetchReceiptData();
        fetchPassportSearchList();
    } else {
        alert("Failed to delete receipt.");
    }
  };

  // 🎯 Delete Takamol Payment
  const handleDeleteTakamol = async (takamol: any) => {
      if(takamol.date === todayDate && isLedgerClosed) {
           alert("আজকের লেজার ক্লোজ করা হয়েছে! ডিলিট করতে হলে এডমিনকে লেজার Reject করতে হবে।");
           return;
      }
      if(!window.confirm(`Are you sure you want to delete Takamol Payment: ${takamol.title}?`)) return;
  
      const { error } = await supabase.from('takamol_payments').delete().eq('id', takamol.id);
  
      if(!error) {
          await logActivity('DELETE', 'Takamol Payment', `Deleted Takamol Payment ${takamol.title}`);
          fetchTakamolData();
      } else {
          alert("Failed to delete takamol payment.");
      }
  };

  if (!isAuthorized) return <div className="p-10 text-center font-bold text-slate-400">Loading...</div>;

  return (
    <div className="w-full min-h-screen bg-[#F8FAFC] text-slate-900 font-sans pb-10">
      
      {/* Header */}
      <div className="bg-white border-b border-slate-200 sticky top-0 z-30 px-4 py-4 print:hidden">
        <div className="max-w-6xl mx-auto flex flex-col gap-4">
            
            <div className="flex flex-col md:flex-row justify-between items-center gap-4">
                <div>
                    <h1 className={`text-xl md:text-2xl font-black tracking-tight ${TEXT_COLOR_MAIN}`}>Accounts Department</h1>
                    <p className="text-[11px] text-slate-500 font-bold uppercase tracking-widest">Al Islah International</p>
                </div>
                <div className="flex w-full md:w-auto gap-2">
                    <input 
                        type="text" 
                        placeholder="Search..." 
                        className="flex-1 md:w-64 bg-slate-100 border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-teal-500 transition-all outline-none font-medium"
                        onChange={(e) => {setListSearchTerm(e.target.value); setPage(0); setTakamolPage(0);}}
                    />
                    
                    {isLedgerClosed ? (
                        <div className="bg-red-50 text-red-600 border border-red-200 px-5 py-2 rounded-xl text-sm font-bold shadow-sm flex items-center gap-2 cursor-not-allowed">
                            🔒 Ledger Closed
                        </div>
                    ) : (
                        activeTab === "GENERAL" ? (
                            <button 
                                onClick={() => setIsModalOpen(true)}
                                className={`${PRIMARY_COLOR_CLASS} text-white px-5 py-2 rounded-xl text-sm font-bold shadow-lg hover:opacity-90 active:scale-95 transition-all`}
                            >
                                + New Receipt
                            </button>
                        ) : (
                            <button 
                                onClick={() => setIsTakamolModalOpen(true)}
                                className="bg-amber-500 text-white px-5 py-2 rounded-xl text-sm font-bold shadow-lg hover:opacity-90 active:scale-95 transition-all"
                            >
                                + Add Takamol
                            </button>
                        )
                    )}
                </div>
            </div>

            {/* 🎯 Tabs Selection */}
            <div className="flex gap-4 border-b border-slate-200">
                <button 
                    onClick={() => setActiveTab("GENERAL")} 
                    className={`pb-3 px-2 text-sm font-bold uppercase tracking-wider border-b-2 transition ${activeTab === 'GENERAL' ? `border-[oklch(0.63_0.19_147.2)] ${TEXT_COLOR_MAIN}` : 'border-transparent text-slate-400 hover:text-slate-600'}`}
                >
                    General Receipts <span className="ml-1 bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full text-[10px]">{totalCount}</span>
                </button>
                <button 
                    onClick={() => setActiveTab("TAKAMOL")} 
                    className={`pb-3 px-2 text-sm font-bold uppercase tracking-wider border-b-2 transition ${activeTab === 'TAKAMOL' ? 'border-amber-500 text-amber-600' : 'border-transparent text-slate-400 hover:text-slate-600'}`}
                >
                    Takamol Payments <span className="ml-1 bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full text-[10px]">{takamolTotal}</span>
                </button>
            </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="max-w-6xl mx-auto px-4 mt-6 print:hidden">
        {loading ? (
            <div className="text-center py-20 text-slate-400 animate-pulse font-bold uppercase text-xs tracking-widest">Synchronizing Data...</div>
        ) : (
            <div className="space-y-4">
                
                {/* ================= GENERAL RECEIPTS TAB ================= */}
                {activeTab === "GENERAL" && (
                    <>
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
                                                <span className="text-base font-black text-slate-900">{item.amount.toLocaleString()} ৳</span>
                                            </td>
                                            <td className="px-6 py-4 text-center">
                                                <button onClick={() => setPrintReceipt(item)} className="p-2 hover:bg-slate-100 rounded-full transition-all">🖨️</button>
                                                {userRole === 'Admin' && (
                                                    <button onClick={() => handleDeleteReceipt(item)} className="p-2 hover:bg-red-50 rounded-full text-red-500 transition-all">🗑️</button>
                                                )}
                                            </td>
                                        </tr>
                                    )})}
                                </tbody>
                            </table>
                        </div>

                        {/* Pagination */}
                        <div className="flex justify-between items-center bg-white p-4 rounded-xl shadow-sm border border-slate-200 mt-4">
                            <button disabled={page === 0} onClick={() => setPage(page - 1)} className="px-4 py-2 bg-slate-100 text-slate-600 hover:bg-slate-200 rounded-lg text-xs font-bold disabled:opacity-50 transition-all">Previous</button>
                            <span className="text-xs font-bold text-slate-500">Page {page + 1}</span>
                            <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage(page + 1)} className="px-4 py-2 bg-slate-100 text-slate-600 hover:bg-slate-200 rounded-lg text-xs font-bold disabled:opacity-50 transition-all">Next</button>
                        </div>
                    </>
                )}

                {/* ================= 🎯 TAKAMOL PAYMENTS TAB ================= */}
                {activeTab === "TAKAMOL" && (
                    <>
                        <div className="hidden md:block bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                            <table className="w-full text-left">
                                <thead className="bg-amber-50 border-b border-amber-100">
                                    <tr>
                                        <th className="px-6 py-4 text-[10px] font-black uppercase text-amber-700 tracking-widest">Date</th>
                                        <th className="px-6 py-4 text-[10px] font-black uppercase text-amber-700 tracking-widest">Title / Details</th>
                                        <th className="px-6 py-4 text-center text-[10px] font-black uppercase text-amber-700 tracking-widest">Total Passports</th>
                                        <th className="px-6 py-4 text-right text-[10px] font-black uppercase text-amber-700 tracking-widest">Total Amount</th>
                                        <th className="px-6 py-4 text-center text-[10px] font-black uppercase text-amber-700 tracking-widest">Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-50">
                                    {takamolPayments.map(item => {
                                        const passList = JSON.parse(item.passports || "[]");
                                        const perPerson = Math.round(item.amount / passList.length);
                                        return (
                                        <tr key={item.id} className="hover:bg-amber-50/30 transition-colors group">
                                            <td className="px-6 py-4 font-bold text-slate-500 text-xs">{item.date}</td>
                                            <td className="px-6 py-4">
                                                <p className="font-bold text-slate-800 text-sm uppercase">{item.title}</p>
                                                <p className="text-[10px] text-slate-400 font-medium mt-0.5">{item.method} • Cost: {perPerson.toLocaleString()} ৳ / person</p>
                                            </td>
                                            <td className="px-6 py-4 text-center">
                                                <div className="group/tooltip relative inline-block">
                                                    <span className="bg-amber-100 text-amber-800 px-3 py-1 rounded-lg text-xs font-black cursor-pointer">
                                                        {passList.length} Persons
                                                    </span>
                                                    {/* Tooltip on Hover */}
                                                    <div className="absolute hidden group-hover/tooltip:block bottom-full left-1/2 -translate-x-1/2 mb-2 w-48 bg-slate-800 text-white text-[10px] rounded-lg p-2 z-10 shadow-xl">
                                                        {passList.map((p:any, i:number) => <div key={i} className="truncate">• {p.name} ({p.passport_no})</div>)}
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-6 py-4 text-right font-black text-slate-900 text-base">
                                                {item.amount.toLocaleString()} ৳
                                            </td>
                                            <td className="px-6 py-4 text-center">
                                                {userRole === 'Admin' && (
                                                    <button onClick={() => handleDeleteTakamol(item)} className="p-2 hover:bg-red-50 rounded-full text-red-500 transition-all">🗑️</button>
                                                )}
                                            </td>
                                        </tr>
                                    )})}
                                </tbody>
                            </table>
                        </div>

                        {/* Pagination */}
                        <div className="flex justify-between items-center bg-white p-4 rounded-xl shadow-sm border border-slate-200 mt-4">
                            <button disabled={takamolPage === 0} onClick={() => setTakamolPage(takamolPage - 1)} className="px-4 py-2 bg-slate-100 text-slate-600 hover:bg-slate-200 rounded-lg text-xs font-bold disabled:opacity-50 transition-all">Previous</button>
                            <span className="text-xs font-bold text-slate-500">Page {takamolPage + 1}</span>
                            <button disabled={(takamolPage + 1) * ITEMS_PER_PAGE >= takamolTotal} onClick={() => setTakamolPage(takamolPage + 1)} className="px-4 py-2 bg-slate-100 text-slate-600 hover:bg-slate-200 rounded-lg text-xs font-bold disabled:opacity-50 transition-all">Next</button>
                        </div>
                    </>
                )}

            </div>
        )}
      </div>

      {/* Modals */}
      {isModalOpen && (
        <NewReceiptModal passports={passports} isLedgerClosed={isLedgerClosed} onClose={() => setIsModalOpen(false)} onSuccess={() => { fetchReceiptData(); fetchPassportSearchList(); }} />
      )}

      {/* 🎯 NEW TAKAMOL MODAL */}
      {isTakamolModalOpen && (
        <NewTakamolModal passports={passports} isLedgerClosed={isLedgerClosed} onClose={() => setIsTakamolModalOpen(false)} onSuccess={() => fetchTakamolData()} />
      )}

      {printReceipt && <PrintReceipt printReceipt={printReceipt} onClose={() => setPrintReceipt(null)} />}
    </div>
  );
}