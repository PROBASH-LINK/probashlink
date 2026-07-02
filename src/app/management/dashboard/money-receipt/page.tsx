"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import PrintReceipt from "./PrintReceipt";
import NewReceiptModal from "./NewReceiptModal"; 
import { logActivity } from "@/lib/activityLogger";
import { useCountry } from "@/context/CountryContext"; 
import { Eye, Printer, Trash2, CheckCircle, XCircle } from "lucide-react"; 

const ITEMS_PER_PAGE = 20; 
const PRIMARY_COLOR_CLASS = "bg-[#059669]";
const TEXT_COLOR_MAIN = "text-[#059669]"; 

export default function MoneyReceiptPage() {
  const router = useRouter();
  const { selectedCountry } = useCountry(); 
  
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [userRole, setUserRole] = useState("");
  
  // States for General Receipts
  const [receipts, setReceipts] = useState<any[]>([]);
  const [passports, setPassports] = useState<any[]>([]);
  const [page, setPage] = useState(0); 
  const [totalCount, setTotalCount] = useState(0);

  const [loading, setLoading] = useState(true);
  const [isLedgerClosed, setIsLedgerClosed] = useState(false);

  // Modals
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [printReceipt, setPrintReceipt] = useState<any>(null);

  const [listSearchTerm, setListSearchTerm] = useState(""); 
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
    } else {
        router.push("/management/dashboard");
    }
  }, [router]);

  const checkLedgerStatus = useCallback(async () => {
      const { data } = await supabase.from('daily_settlements')
          .select('status')
          .eq('settlement_date', todayDate)
          .eq('country', selectedCountry) 
          .maybeSingle();

      if (data && (data.status === 'Pending' || data.status === 'Approved')) {
          setIsLedgerClosed(true);
      } else {
          setIsLedgerClosed(false);
      }
  }, [selectedCountry, todayDate]);

  const fetchPassportSearchList = useCallback(async () => {
    const { data } = await supabase.from('passport_list')
        .select('id, name, passport_no, unique_id, amount, paid, staff, referred_by, referral_discount_applied, is_free_medical')
        .eq('country', selectedCountry); 
        
    setPassports(data ||[]);
  }, [selectedCountry]);

  // General Receipts Fetch
  const fetchReceiptData = useCallback(async () => {
    setLoading(true);
    const from = page * ITEMS_PER_PAGE;
    const to = from + ITEMS_PER_PAGE - 1;

    let query = supabase.from('money_receipts')
        .select('*', { count: 'exact' })
        .eq('country', selectedCountry); 

    if (listSearchTerm) {
        query = query.or(`voucher_no.ilike.%${listSearchTerm}%,passport_name.ilike.%${listSearchTerm}%,passport_no.ilike.%${listSearchTerm}%`);
    }

    const { data, count, error } = await query.order('id', { ascending: false }).range(from, to);

    if (!error) {
      setReceipts(data ||[]);
      setTotalCount(count || 0);
    }
    setLoading(false);
  }, [page, listSearchTerm, selectedCountry]); 

  useEffect(() => {
    if (isAuthorized) {
        checkLedgerStatus();
        fetchPassportSearchList(); 
        fetchReceiptData();
    }
  }, [fetchReceiptData, fetchPassportSearchList, checkLedgerStatus, isAuthorized, selectedCountry]); 

  const getStaffName = (passportId: number) => {
    const found = passports.find(p => p.id === passportId);
    return found?.staff || "";
  };

  // 🚀 এডমিন এপ্রুভ লজিক
  const handleApproveReceipt = async (receipt: any) => {
      if(!window.confirm(`Are you sure you want to Approve payment for ${receipt.voucher_no}?`)) return;
      
      try {
          // 1. Update Receipt Status
          await supabase.from('money_receipts').update({ status: 'Approved' }).eq('id', receipt.id);

          // 2. Fetch Latest Passport Data
          const { data: currentPassport } = await supabase.from('passport_list').select('*').eq('id', receipt.passport_id).single();
          if(!currentPassport) return alert("Passport info not found.");

          // 3. Calculate New Paid & Due
          const newPaidTotal = parseFloat(currentPassport.paid || "0") + receipt.amount;
          const newDueTotal = parseFloat(currentPassport.amount || "0") - newPaidTotal;
          await supabase.from('passport_list').update({ paid: newPaidTotal, due: newDueTotal }).eq('id', receipt.passport_id);
          
          await logActivity('UPDATE', 'Money Receipt', `Admin Approved Receipt ${receipt.voucher_no} (Amount: ${receipt.amount} ৳)`);

          // 4. Send Staff WhatsApp Message
          if (currentPassport.staff) {
            try {
                const { data: staffData } = await supabase.from('staff_list').select('phone').eq('name', currentPassport.staff).maybeSingle();
                if (staffData?.phone) {
                    let cleanPhone = staffData.phone.replace(/\D/g, ''); 
                    if (cleanPhone.length === 11 && cleanPhone.startsWith('01')) cleanPhone = '88' + cleanPhone;
                    const chargeDisplay = receipt.charge_amount > 0 ? `\n🏦 Bank Charge: ${receipt.charge_amount.toLocaleString()} ৳` : '';
                    const messageBody = `💳 *Payment Confirmation*\n\nPayment for candidate *${currentPassport.name}* (PP: ${currentPassport.passport_no}) has been successfully credited and Approved by Admin.\n\n🧾 Voucher No: ${receipt.voucher_no}${chargeDisplay}\n💵 Amount: ${receipt.amount.toLocaleString()} ৳\n📌 Total Paid: ${newPaidTotal.toLocaleString()} ৳\n📍 Country: ${receipt.country}\n\nThank You.\nAL ISLAH INTERNATIONAL (RL-1628)`;

                    await fetch('/api/send-whatsapp', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ phone: cleanPhone, message: messageBody })
                    });
                }
            } catch (error) { console.error("Staff WhatsApp error:", error); }
          }

          // 5. Referral System Logic
          if (currentPassport.referred_by && !currentPassport.referral_discount_applied && newPaidTotal >= 100000) {
            const { data: referrer } = await supabase.from('passport_list').select('id, name, amount, due, wallet_balance').eq('id', currentPassport.referred_by).single();
            const { count: refCount } = await supabase.from('passport_list').select('id', { count: 'exact', head: true }).eq('referred_by', currentPassport.referred_by).eq('referral_discount_applied', true);
            
            let discountAmount = 10000;
            if (refCount !== null && refCount >= 4) discountAmount = 15000;

            if (referrer) {
                const currentDue = parseFloat(referrer.due || "0");
                const currentAmount = parseFloat(referrer.amount || "0");
                const currentWallet = parseFloat(referrer.wallet_balance || "0");
                let appliedDiscount = discountAmount, addedToWallet = 0;

                if (discountAmount > currentDue) {
                    addedToWallet = discountAmount - currentDue;
                    appliedDiscount = currentDue; 
                }

                await supabase.from('passport_list').update({ amount: currentAmount - appliedDiscount, due: currentDue - appliedDiscount, wallet_balance: currentWallet + addedToWallet }).eq('id', referrer.id);
                await supabase.from('passport_list').update({ referral_discount_applied: true }).eq('id', currentPassport.id);
                await logActivity('UPDATE', 'Referral Reward', `Applied ${appliedDiscount}৳ discount & added ${addedToWallet}৳ to Wallet for ${referrer.name}`);
                alert(`🎉 Referral Milestone Reached!\n\n1,00,000 ৳ deposited by ${currentPassport.name}.\nDiscount Applied for Referrer: ${referrer.name}`);
            }
          }

          // 6. Commission Logic
          if (newDueTotal <= 0) {
            const { data: commInfo } = await supabase.from('staff_commissions').select('*').eq('passport_id', currentPassport.id).eq('status', 'LOCKED').maybeSingle();
            if (commInfo) {
                await supabase.from('staff_commissions').update({ status: 'UNLOCKED' }).eq('id', commInfo.id);
                await logActivity('UPDATE', 'Staff Commission', `Unlocked ${commInfo.amount}৳ commission for ${commInfo.staff_name}`);
                alert(`🎉 STAFF REWARD UNLOCKED!\nCommission is now available for ${commInfo.staff_name}.`);
            }
          }

          fetchReceiptData();
          fetchPassportSearchList();
          alert("Successfully Approved!");
      } catch(err) {
          console.error(err);
          alert("Error Approving Receipt");
      }
  };

  // 🚀 এডমিন রিজেক্ট লজিক
  const handleRejectReceipt = async (receipt: any) => {
      if(!window.confirm(`Are you sure you want to REJECT this pending payment?`)) return;
      await supabase.from('money_receipts').update({ status: 'Rejected' }).eq('id', receipt.id);
      await logActivity('UPDATE', 'Money Receipt', `Admin Rejected Pending Receipt ${receipt.voucher_no}`);
      fetchReceiptData();
  };

  const handleDeleteReceipt = async (receipt: any) => {
    if(receipt.date === todayDate && isLedgerClosed) {
         alert("আজকের লেজার ক্লোজ করা হয়েছে! ডিলিট করতে হলে এডমিনকে লেজার Reject করতে হবে।");
         return;
    }
    if(!window.confirm(`Are you sure you want to delete Voucher ${receipt.voucher_no}?`)) return;

    // 🚀 Status Approved থাকলেই শুধুমাত্র পাসপোর্টের টাকা মাইনাস হবে।
    if(receipt.status === 'Approved') {
        const { data: currentPassport } = await supabase.from('passport_list').select('amount, paid').eq('id', receipt.passport_id).single();
        if(currentPassport) {
            const adjustedPaid = Math.max(0, (currentPassport.paid || 0) - receipt.amount);
            const adjustedDue = (currentPassport.amount || 0) - adjustedPaid;
            await supabase.from('passport_list').update({ paid: adjustedPaid, due: adjustedDue }).eq('id', receipt.passport_id);
        }
    }

    const { error } = await supabase.from('money_receipts').delete().eq('id', receipt.id);

    if(!error) {
        await logActivity('DELETE', 'Money Receipt', `Deleted Receipt ${receipt.voucher_no} (${selectedCountry})`);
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
        <div className="max-w-6xl mx-auto flex flex-col gap-4">
            
            <div className="flex flex-col md:flex-row justify-between items-center gap-4">
                <div>
                    <h1 className={`text-xl md:text-2xl font-black tracking-tight ${TEXT_COLOR_MAIN}`}>Accounts Department <span className="text-slate-800 text-lg">({selectedCountry})</span></h1>
                    <p className="text-[11px] text-slate-500 font-bold uppercase tracking-widest">Al Islah International</p>
                </div>
                <div className="flex w-full md:w-auto gap-2">
                    <input 
                        type="text" 
                        placeholder="Search Receipts..." 
                        className="flex-1 md:w-64 bg-slate-100 border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-teal-500 transition-all outline-none font-medium"
                        onChange={(e) => {setListSearchTerm(e.target.value); setPage(0);}}
                    />
                    
                    {isLedgerClosed ? (
                        <div className="bg-red-50 text-red-600 border border-red-200 px-5 py-2 rounded-xl text-sm font-bold shadow-sm flex items-center gap-2 cursor-not-allowed">
                            🔒 Ledger Closed
                        </div>
                    ) : (
                        <button 
                            onClick={() => setIsModalOpen(true)}
                            className={`${PRIMARY_COLOR_CLASS} text-white px-5 py-2 rounded-xl text-sm font-bold shadow-lg hover:opacity-90 active:scale-95 transition-all`}
                        >
                            + New Receipt
                        </button>
                    )}
                </div>
            </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="max-w-6xl mx-auto px-4 mt-6 print:hidden">
        {loading ? (
            <div className="text-center py-20 text-slate-400 animate-pulse font-bold uppercase text-xs tracking-widest">Synchronizing Data...</div>
        ) : (
            <div className="space-y-4">
                {/* Desktop Table View */}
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
                            {receipts.length === 0 ? (
                                <tr><td colSpan={5} className="text-center py-10 text-slate-400 font-bold">No receipts found for {selectedCountry}.</td></tr>
                            ) : receipts.map(item => {
                                const staffName = getStaffName(item.passport_id);
                                return (
                                <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                                    <td className="px-6 py-4">
                                        <div className="flex flex-col gap-1">
                                            <p className={`font-mono font-bold ${TEXT_COLOR_MAIN} text-sm`}>{item.voucher_no}</p>
                                            {/* Status Badge */}
                                            {(!item.status || item.status === 'Approved') ? (
                                                <span className="w-fit text-[9px] bg-green-100 text-green-700 px-2 py-0.5 rounded font-black border border-green-200">✅ APPROVED</span>
                                            ) : item.status === 'Pending' ? (
                                                <span className="w-fit text-[9px] bg-orange-100 text-orange-700 px-2 py-0.5 rounded font-black border border-orange-200 animate-pulse">⏳ PENDING</span>
                                            ) : (
                                                <span className="w-fit text-[9px] bg-red-100 text-red-700 px-2 py-0.5 rounded font-black border border-red-200">❌ REJECTED</span>
                                            )}
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <p className="font-bold text-slate-800 text-sm uppercase">{item.passport_name}</p>
                                        <div className="flex gap-2 items-center mt-1">
                                            <p className="text-[11px] text-slate-500 font-mono">{item.passport_no}</p>
                                            {staffName && <p className="text-[9px] text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded font-bold uppercase tracking-wider">{staffName}</p>}
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <p className="text-xs font-bold text-slate-600">{item.date}</p>
                                        <div className="flex items-center gap-2 mt-0.5">
                                            <span className="text-[10px] font-black text-slate-400 uppercase">{item.method}</span>
                                            {item.attachment_url && (
                                                <a href={item.attachment_url} target="_blank" rel="noopener noreferrer" className="text-[9px] font-black text-blue-600 uppercase flex items-center gap-1 hover:underline bg-blue-50 px-1.5 py-0.5 rounded">
                                                    <Eye size={12}/> View Slip
                                                </a>
                                            )}
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        <span className="text-base font-black text-slate-900">{item.amount.toLocaleString()} ৳</span>
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        <div className="flex justify-center items-center gap-2">
                                            
                                            {/* Admin Approval Actions for Pending Receipts */}
                                            {userRole === 'Admin' && item.status === 'Pending' && (
                                                <>
                                                    <button onClick={() => handleApproveReceipt(item)} className="p-2 text-green-500 hover:text-green-700 hover:bg-green-50 rounded-lg transition-all" title="Approve Payment">
                                                        <CheckCircle size={18}/>
                                                    </button>
                                                    <button onClick={() => handleRejectReceipt(item)} className="p-2 text-orange-500 hover:text-orange-700 hover:bg-orange-50 rounded-lg transition-all" title="Reject Payment">
                                                        <XCircle size={18}/>
                                                    </button>
                                                </>
                                            )}

                                            <button onClick={() => setPrintReceipt(item)} className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-all" title="Print Receipt">
                                                <Printer size={16}/>
                                            </button>
                                            {userRole === 'Admin' && (
                                                <button onClick={() => handleDeleteReceipt(item)} className="p-2 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all" title="Delete Receipt">
                                                    <Trash2 size={16}/>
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
                    {receipts.length === 0 ? (
                        <div className="text-center py-10 bg-white rounded-2xl border text-slate-400">No receipts found.</div>
                    ) : receipts.map(item => {
                        const staffName = getStaffName(item.passport_id);
                        return (
                            <div key={item.id} className="bg-white p-4 rounded-xl shadow-sm border border-slate-200">
                                <div className="flex justify-between items-start mb-2 border-b pb-2">
                                    <div>
                                        <div className="flex gap-2 items-center">
                                            <p className={`font-mono font-black ${TEXT_COLOR_MAIN} text-sm`}>{item.voucher_no}</p>
                                            {(!item.status || item.status === 'Approved') ? (
                                                <span className="text-[8px] bg-green-100 text-green-700 px-1.5 py-0.5 rounded font-black">✅ APPROVED</span>
                                            ) : item.status === 'Pending' ? (
                                                <span className="text-[8px] bg-orange-100 text-orange-700 px-1.5 py-0.5 rounded font-black">⏳ PENDING</span>
                                            ) : (
                                                <span className="text-[8px] bg-red-100 text-red-700 px-1.5 py-0.5 rounded font-black">❌ REJECTED</span>
                                            )}
                                        </div>
                                        <p className="text-xs text-slate-500 font-bold mt-1">{item.date}</p>
                                    </div>
                                    <span className="text-lg font-black text-slate-900">{item.amount.toLocaleString()} ৳</span>
                                </div>
                                <div>
                                    <p className="font-bold text-slate-800 text-sm uppercase">{item.passport_name}</p>
                                    <div className="flex gap-2 items-center mt-0.5">
                                        <p className="text-xs text-slate-500 font-mono">{item.passport_no}</p>
                                        {staffName && <p className="text-[9px] text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded font-bold uppercase">{staffName}</p>}
                                    </div>
                                </div>
                                <div className="flex justify-between items-center mt-3 pt-3 border-t">
                                    <div className="flex gap-2">
                                        {userRole === 'Admin' && item.status === 'Pending' && (
                                            <>
                                                <button onClick={() => handleApproveReceipt(item)} className="px-2 py-1.5 bg-green-50 text-green-600 hover:bg-green-100 rounded-lg text-xs font-bold transition-all">
                                                    <CheckCircle size={14}/>
                                                </button>
                                                <button onClick={() => handleRejectReceipt(item)} className="px-2 py-1.5 bg-orange-50 text-orange-600 hover:bg-orange-100 rounded-lg text-xs font-bold transition-all">
                                                    <XCircle size={14}/>
                                                </button>
                                            </>
                                        )}
                                        <button onClick={() => setPrintReceipt(item)} className="px-3 py-1.5 bg-slate-100 rounded-lg text-xs font-bold transition-all flex items-center gap-1">
                                            <Printer size={14}/> Print
                                        </button>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        {item.attachment_url && (
                                            <a href={item.attachment_url} target="_blank" rel="noopener noreferrer" className="text-[10px] font-black text-blue-600 uppercase flex items-center gap-1 hover:underline">
                                                <Eye size={12}/> Slip
                                            </a>
                                        )}
                                        <span className="text-[10px] font-black text-slate-400 uppercase bg-slate-100 px-2 py-0.5 rounded">{item.method}</span>
                                    </div>
                                </div>
                            </div>
                        )
                    })}
                </div>

                {/* Pagination */}
                <div className="flex justify-between items-center bg-white p-4 rounded-xl shadow-sm border border-slate-200 mt-4">
                    <button disabled={page === 0} onClick={() => setPage(page - 1)} className="px-4 py-2 bg-slate-100 text-slate-600 hover:bg-slate-200 rounded-lg text-xs font-bold disabled:opacity-50 transition-all">Previous</button>
                    <span className="text-xs font-bold text-slate-500">Page {page + 1} of {Math.ceil(totalCount / ITEMS_PER_PAGE) || 1}</span>
                    <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage(page + 1)} className="px-4 py-2 bg-slate-100 text-slate-600 hover:bg-slate-200 rounded-lg text-xs font-bold disabled:opacity-50 transition-all">Next</button>
                </div>
            </div>
        )}
      </div>

      {/* Modals */}
      {isModalOpen && (
        <NewReceiptModal 
            passports={passports} 
            isLedgerClosed={isLedgerClosed} 
            onClose={() => setIsModalOpen(false)} 
            onSuccess={() => { fetchReceiptData(); fetchPassportSearchList(); }} 
            selectedCountry={selectedCountry} 
        />
      )}

      {printReceipt && <PrintReceipt printReceipt={printReceipt} onClose={() => setPrintReceipt(null)} />}
    </div>
  );
}