"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import PrintReceipt from "./PrintReceipt";
import NewReceiptModal from "./NewReceiptModal"; 
import { logActivity } from "@/lib/activityLogger";

// PDF Libraries
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

const ITEMS_PER_PAGE = 20; // পেজে ২০ টি করে ডাটা থাকবে
const PRIMARY_COLOR_CLASS = "bg-[oklch(0.63_0.19_147.2)]";
const TEXT_COLOR_MAIN = "text-[oklch(0.63_0.19_147.2)]"; 

export default function MoneyReceiptPage() {
  const router = useRouter();
  
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [userRole, setUserRole] = useState("");
  const [receipts, setReceipts] = useState<any[]>([]);
  const [passports, setPassports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  
  const[isLedgerClosed, setIsLedgerClosed] = useState(false);
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [previewAttachment, setPreviewAttachment] = useState<string | null>(null);
  const [printReceipt, setPrintReceipt] = useState<any>(null);

  const[listSearchTerm, setListSearchTerm] = useState(""); 
  
  const [page, setPage] = useState(0); 
  const [totalCount, setTotalCount] = useState(0);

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
  }, [page, listSearchTerm]);

  useEffect(() => {
    if (isAuthorized) fetchReceiptData();
  },[fetchReceiptData, isAuthorized]);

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

  // ==========================================
  // === NEW: Beautiful PDF Export Logic ===
  // ==========================================
  const handleDownloadPDF = async () => {
    // PDF এর জন্য ফিল্টার করা সম্পূর্ণ ডাটা আনা হচ্ছে
    let query = supabase.from('money_receipts').select('*').order('id', { ascending: false });
    if (listSearchTerm) {
        query = query.or(`voucher_no.ilike.%${listSearchTerm}%,passport_name.ilike.%${listSearchTerm}%,passport_no.ilike.%${listSearchTerm}%`);
    }

    const { data, error } = await query;
    if (error || !data) {
        alert("Failed to fetch data for PDF.");
        return;
    }

    // A4 সাইজের Landscape পেজ তৈরি
    const doc = new jsPDF("landscape", "mm", "a4");
    const pageWidth = doc.internal.pageSize.getWidth();

    // --- Header Design ---
    doc.setFont("helvetica", "bold");
    doc.setFontSize(22);
    doc.setTextColor(15, 118, 110); // Teal Color Header
    doc.text("AL ISLAH INTERNATIONAL", pageWidth / 2, 20, { align: "center" });

    doc.setFontSize(14);
    doc.setTextColor(100, 100, 100);
    doc.text("Money Receipts Report", pageWidth / 2, 28, { align: "center" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text(`Report Generated On: ${new Date().toLocaleString()}`, pageWidth / 2, 35, { align: "center" });
    if (listSearchTerm) {
        doc.text(`Search Filter: "${listSearchTerm}"`, pageWidth / 2, 40, { align: "center" });
    }

    // --- Table Data Preparation ---
    const tableColumns =["Voucher No", "Date", "Client Name", "Passport No", "Method", "Gross Amt.", "Charge", "Net Amount", "TxID"];
    const tableRows: any[] =[];
    let totalNetAmount = 0;

    data.forEach((item) => {
        tableRows.push([
            item.voucher_no,
            item.date,
            item.passport_name || "-",
            item.passport_no || "-",
            item.method,
            `${item.gross_amount} TK`,
            `${item.charge_amount} TK`,
            `${item.amount} TK`,
            item.transaction_id || "-"
        ]);
        totalNetAmount += parseFloat(item.amount) || 0;
    });

    // Add Total Row at the end
    tableRows.push([
        "", "", "", "", "", "", 
        "TOTAL NET:", 
        `${totalNetAmount.toLocaleString()} TK`, 
        ""
    ]);

    // --- Generate AutoTable ---
    autoTable(doc, {
        head: [tableColumns],
        body: tableRows,
        startY: 45, // টেবিল শুরু হবে ৪৫ mm নিচ থেকে
        theme: 'grid',
        styles: { 
            fontSize: 9, 
            cellPadding: 4,
            font: "helvetica",
        },
        headStyles: { 
            fillColor:[15, 118, 110], // Teal header background
            textColor: 255, 
            fontStyle: 'bold',
            halign: 'center'
        },
        columnStyles: {
            0: { fontStyle: 'bold', textColor: [50, 50, 50] }, // Voucher
            5: { halign: 'right' }, // Gross
            6: { halign: 'right', textColor: [200, 50, 50] }, // Charge
            7: { halign: 'right', fontStyle: 'bold', textColor:[15, 118, 110] } // Net Amount
        },
        didParseCell: function (data) {
            // Highlight the Last 'Total' Row
            if (data.row.index === tableRows.length - 1) {
                data.cell.styles.fontStyle = 'bold';
                data.cell.styles.fillColor =[240, 248, 255]; // Light blue bg for total
                if (data.column.index === 6 || data.column.index === 7) {
                    data.cell.styles.textColor =[15, 118, 110];
                    data.cell.styles.fontSize = 11;
                }
            }
        }
    });

    // Download the PDF
    doc.save(`Money_Receipts_Report_${todayDate}.pdf`);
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
        await logActivity('DELETE', 'Money Receipt', `Deleted Receipt ${receipt.voucher_no} of ${receipt.passport_name} (Amount: ${receipt.amount} ৳)`);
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
                
                {/* === PDF Export Button === */}
                <button 
                    onClick={handleDownloadPDF}
                    className="bg-red-50 border border-red-200 text-red-600 px-4 py-2 rounded-xl text-sm font-bold shadow-sm hover:bg-red-100 active:scale-95 transition-all flex items-center gap-1"
                >
                    📄 PDF Export
                </button>

                {isLedgerClosed ? (
                    <div className="bg-red-50 text-red-600 border border-red-200 px-5 py-2 rounded-xl text-sm font-bold shadow-sm flex items-center gap-2 cursor-not-allowed">
                        🔒 Ledger Closed
                    </div>
                ) : (
                    <button 
                        onClick={() => setIsModalOpen(true)}
                        className={`${PRIMARY_COLOR_CLASS} text-white px-5 py-2 rounded-xl text-sm font-bold shadow-lg hover:opacity-90 active:scale-95 transition-all`}
                    >
                        + New Payment
                    </button>
                )}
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
                                        <span className="text-base font-black text-slate-900">{item.amount.toLocaleString()} ৳</span>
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
                                    <span className="text-lg font-black text-slate-900 block">{item.amount.toLocaleString()} ৳</span>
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

                {/* === Pagination Section === */}
                <div className="flex justify-between items-center bg-white p-4 rounded-xl shadow-sm border border-slate-200 mt-4 print:hidden">
                    <span className="text-xs font-bold text-slate-500">
                        Showing {totalCount === 0 ? 0 : page * ITEMS_PER_PAGE + 1} to {Math.min((page + 1) * ITEMS_PER_PAGE, totalCount)} of {totalCount} entries
                    </span>
                    <div className="flex gap-2">
                        <button
                            disabled={page === 0}
                            onClick={() => setPage(page - 1)}
                            className="px-4 py-2 bg-slate-100 text-slate-600 hover:bg-slate-200 rounded-lg text-xs font-bold disabled:opacity-50 transition-all"
                        >
                            Previous
                        </button>
                        <button
                            disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount}
                            onClick={() => setPage(page + 1)}
                            className="px-4 py-2 bg-slate-100 text-slate-600 hover:bg-slate-200 rounded-lg text-xs font-bold disabled:opacity-50 transition-all"
                        >
                            Next
                        </button>
                    </div>
                </div>
            </div>
        )}
      </div>

      {/* Attachment Preview Modal */}
      {previewAttachment && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm print:hidden" onClick={() => setPreviewAttachment(null)}>
            <div className="bg-white p-2 rounded-xl max-w-4xl max-h-[90vh] overflow-auto relative">
                <button onClick={() => setPreviewAttachment(null)} className="absolute top-2 right-2 bg-red-500 text-white w-8 h-8 rounded-full font-bold shadow-lg z-10">✕</button>
                <img src={previewAttachment} alt="Attachment" className="max-w-full h-auto rounded-lg" />
            </div>
        </div>
      )}

      {/* New Receipt Modal Component */}
      {isModalOpen && (
        <NewReceiptModal 
            passports={passports}
            isLedgerClosed={isLedgerClosed}
            onClose={() => setIsModalOpen(false)}
            onSuccess={() => {
                fetchReceiptData();
                fetchPassportSearchList();
            }}
        />
      )}

      {printReceipt && <PrintReceipt printReceipt={printReceipt} onClose={() => setPrintReceipt(null)} />}
    </div>
  );
}