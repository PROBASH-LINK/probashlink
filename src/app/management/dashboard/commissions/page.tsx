"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { 
  User, DollarSign, TrendingUp, PlusCircle, CheckSquare, X, 
  Download, BellRing, Loader2, ArrowDownRight, ArrowUpRight 
} from "lucide-react"; 
import { logActivity } from "@/lib/activityLogger";
import { toast } from "sonner"; 
import { useCountry } from "@/context/CountryContext"; 
import PPCommissions from "./PPCommissions"; 
import UnlockedCommissions from "./UnlockedCommissions"; // 🚀 নতুন কম্পোনেন্ট ইম্পোর্ট
import { toPng } from 'html-to-image';
import Swal from "sweetalert2";

export default function StaffCommissionPage() {
  const { selectedCountry } = useCountry(); 

  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<any>(null);
  
  const [commissions, setCommissions] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [staffSummary, setStaffSummary] = useState<any[]>([]);
  
  // 🚀 নতুন ৪টি ভিউ মোড
  const [viewMode, setViewMode] = useState<"ADMIN_VIEW" | "PP_COMMISSIONS" | "UNLOCKED" | "PAID_PP">("ADMIN_VIEW");
  const [selectedStaffForAdmin, setSelectedStaffForAdmin] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [trxType, setTrxType] = useState<"ADVANCE" | "COMMISSION" | "ADJUSTMENT">("ADVANCE");
  const [trxAmount, setTrxAmount] = useState("");
  const [trxNote, setTrxNote] = useState("");
  const [targetStaff, setTargetStaff] = useState("");

  const [payableCommissions, setPayableCommissions] = useState<any[]>([]);
  const [selectedCommIds, setSelectedCommIds] = useState<number[]>([]);
  const [isSendingWA, setIsSendingWA] = useState(false);

  useEffect(() => {
    const session = localStorage.getItem("currentUser");
    if (session) {
        const user = JSON.parse(session);
        setCurrentUser(user);
        if (user.role === 'Admin') {
            setViewMode("ADMIN_VIEW");
        } else {
            setViewMode("PP_COMMISSIONS");
        }
        fetchData(user);
    }
  }, [selectedCountry]); 

  const fetchData = async (user: any) => {
    setLoading(true);
    
    let commQuery = supabase.from('staff_commissions')
        .select('*, passport_list!inner(name, passport_no, category, country)')
        .eq('passport_list.country', selectedCountry) 
        .order('id', { ascending: false });
        
    if (user.role !== 'Admin') {
        const n = (user.name || '').trim();
        const u = (user.username || '').trim();
        commQuery = commQuery.or(`staff_name.ilike.%${n}%,staff_name.ilike.%${u}%`);
    }
    const { data: commData } = await commQuery;
    setCommissions(commData || []);

    let trxQuery = supabase.from('staff_transactions')
        .select('*')
        .eq('country', selectedCountry) 
        .order('date', { ascending: false });
        
    if (user.role !== 'Admin') {
        const n = (user.name || '').trim();
        const u = (user.username || '').trim();
        trxQuery = trxQuery.or(`staff_name.ilike.%${n}%,staff_name.ilike.%${u}%`);
    }
    const { data: trxData } = await trxQuery;
    setTransactions(trxData || []);

    if (user.role === 'Admin') {
        const { data: allStaff } = await supabase.from('staff_list').select('name, username');
        
        const { data: allTrxs } = await supabase.from('staff_transactions')
            .select('*')
            .eq('country', selectedCountry)
            .order('date', { ascending: false });

        if (allStaff && allTrxs) {
            const summary = allStaff.map(s => {
                const cleanName = (s.name || '').trim().toLowerCase();
                const cleanUser = (s.username || '').trim().toLowerCase();
                
                const myTrxs = allTrxs.filter((t: any) => {
                    const tN = (t.staff_name || '').trim().toLowerCase();
                    return tN.includes(cleanName) || tN.includes(cleanUser) || tN === cleanName || tN === cleanUser;
                });
                
                const rawAdvances = myTrxs.filter((t: any) => (t.type || '').trim().toUpperCase() === 'ADVANCE').reduce((sum: number, t: any) => sum + parseFloat(t.amount || 0), 0);
                const adjustments = myTrxs.filter((t: any) => (t.type || '').trim().toUpperCase() === 'ADJUSTMENT').reduce((sum: number, t: any) => sum + parseFloat(t.amount || 0), 0);
                
                const advances = rawAdvances - adjustments;

                return { name: s.name, username: s.username, totalAdvance: rawAdvances, totalAdjusted: adjustments, advances };
            });
            setStaffSummary(summary);
        }
    }
    setLoading(false);
  };

  const handleTransaction = async () => {
    if (!trxAmount || !targetStaff) return;
    
    const totalAmount = Math.round(parseFloat(trxAmount));
    if (isNaN(totalAmount) || totalAmount <= 0) {
        toast.error("Please enter a valid amount.");
        return;
    }
    
    const staffSummaryData = staffSummary.find(s => s.name === targetStaff);
    let advanceDue = staffSummaryData ? staffSummaryData.advances : 0;

    if (trxType === 'ADJUSTMENT' && totalAmount > advanceDue) {
        toast.error(`Adjustment failed! You cannot adjust more than the current Advance Due (${advanceDue.toLocaleString()} ৳).`);
        return;
    }

    try {
        let finalNote = trxNote;
        if (trxType === 'ADJUSTMENT') {
            finalNote = `Adjustment (Deducted from Advance): ${trxNote}`.trim();
        }
        
        const { error: trxError } = await supabase.from('staff_transactions').insert([{
            staff_name: targetStaff,
            type: trxType,
            amount: totalAmount,
            note: finalNote,
            country: selectedCountry
        }]);
        
        if (trxError) throw new Error("Transaction DB Error: " + trxError.message);

        await logActivity('FINANCE', trxType, `Processed ${trxType} of ${totalAmount}৳ for ${targetStaff}`);
        
        setIsModalOpen(false);
        setTrxAmount(""); setTrxNote(""); setSelectedCommIds([]);
        fetchData(currentUser); 
        toast.success("Transaction Completed Successfully!");
    } catch (error: any) {
        toast.error(error.message || "Failed to process transaction");
    }
  };

  const downloadReportPNG = async () => {
    const element = document.getElementById('advance-report-png');
    if (!element) return;
    try {
        toast.loading("Generating PNG Image...");
        const dataUrl = await toPng(element, { quality: 1, pixelRatio: 2, backgroundColor: "#ffffff" });
        const link = document.createElement('a');
        link.download = `Advance_Report_${selectedCountry}_${new Date().toISOString().split('T')[0]}.png`;
        link.href = dataUrl;
        link.click();
        toast.dismiss();
        toast.success("Image Downloaded Successfully!");
    } catch (error) {
        toast.dismiss();
        toast.error("Failed to generate PNG");
    }
  };

  const handleSendDueReminders = async () => {
      const staffsWithDue = staffSummary.filter(s => s.advances > 0);
      if (staffsWithDue.length === 0) {
          toast.error("No staff has any Advance Due to send reminder.");
          return;
      }

      const confirm = await Swal.fire({
          title: "Send Due Reminders?",
          text: `Are you sure you want to send WhatsApp reminders to ${staffsWithDue.length} staff members?`,
          icon: "warning",
          showCancelButton: true,
          confirmButtonColor: "#f97316",
          cancelButtonColor: "#6b7280",
          confirmButtonText: "Yes, Send Alert!"
      });

      if (!confirm.isConfirmed) return;

      setIsSendingWA(true);
      toast.loading("Sending Reminders to staff...", { id: "wa-reminders" });

      try {
          const names = staffsWithDue.map(s => s.name);
          const { data: staffPhones } = await supabase.from('staff_list').select('name, phone').in('name', names);

          let sentCount = 0;
          if (staffPhones && staffPhones.length > 0) {
              for (const staff of staffsWithDue) {
                  const dbStaff = staffPhones.find(s => s.name === staff.name);
                  if (dbStaff && dbStaff.phone) {
                      let cleanPhone = dbStaff.phone.replace(/\D/g, ''); 
                      if (cleanPhone.length === 11 && cleanPhone.startsWith('01')) cleanPhone = '88' + cleanPhone;

                      const messageBody = `🔔 *অ্যাডভান্স ডিউ রিমাইন্ডার*\n\nপ্রিয় *${staff.name}*,\nঅফিসে আপনার বর্তমান অ্যাডভান্স ডিউ রয়েছে: *${staff.advances.toLocaleString()} ৳*\n\n🙏 দয়া করে দ্রুত আপনার বকেয়া অ্যাডভান্স সমন্বয় করার ব্যবস্থা গ্রহণ করুন।\n\n🤝 ধন্যবাদ,\n🏢 AL ISLAH INT. (RL-1628)`;

                      const params = new URLSearchParams();
                      params.append('token', 'j4wmrhbthtv5m0w5'); 
                      params.append('to', "+" + cleanPhone);
                      params.append('body', messageBody);

                      await fetch(`https://api.ultramsg.com/instance165313/messages/chat`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                          body: params.toString()
                      });
                      sentCount++;
                  }
              }
          }
          toast.success(`সফলভাবে ${sentCount} জনকে রিমাইন্ডার পাঠানো হয়েছে!`, { id: "wa-reminders" });
      } catch (error) {
          toast.error("Failed to send WhatsApp Reminders!", { id: "wa-reminders" });
      } finally {
          setIsSendingWA(false);
      }
  };

  const totalAdminAdvance = staffSummary.reduce((sum, s) => sum + (s.totalAdvance || 0), 0);
  const totalAdminAdjusted = staffSummary.reduce((sum, s) => sum + (s.totalAdjusted || 0), 0);
  const totalAdminDue = staffSummary.reduce((sum, s) => sum + (s.advances || 0), 0);

  return (
    <div className="w-full min-h-screen bg-gray-50 pb-20 font-sans">
      
      {/* Hidden Print Area */}
      <div className="absolute top-[-10000px] left-[-10000px]">
          <div id="advance-report-png" className="bg-white p-8 w-[800px] flex flex-col gap-4 font-sans border shadow-sm">
              <div className="text-center border-b border-gray-200 pb-4">
                  <h2 className="text-2xl font-black text-gray-800 uppercase tracking-widest">Advance Due Report</h2>
                  <p className="text-gray-500 font-bold mt-1">Country: {selectedCountry}</p>
                  <p className="text-xs text-gray-400 mt-1">Generated Date: {new Date().toLocaleDateString('en-GB')}</p>
              </div>
              <table className="w-full text-left border-collapse border border-gray-200 mt-2">
                  <thead>
                      <tr className="bg-gray-100 text-gray-600 text-[11px] uppercase tracking-widest">
                          <th className="p-3 border border-gray-200 font-black">Staff Name</th>
                          <th className="p-3 border border-gray-200 font-black text-right w-[150px]">Advance Due</th>
                          <th className="p-3 border border-gray-200 font-black w-[350px]">📝 বিস্তারিত (Details)</th>
                      </tr>
                  </thead>
                  <tbody className="text-sm">
                      {staffSummary.filter(s => s.advances > 0).map((s, i) => (
                          <tr key={i} className="text-gray-800">
                              <td className="p-3 border border-gray-200 font-bold uppercase">{s.name}</td>
                              <td className="p-3 border border-gray-200 text-right font-black text-red-600">{s.advances.toLocaleString()} ৳</td>
                              <td className="p-3 border border-gray-200 text-[11px] text-gray-600 leading-snug whitespace-normal break-words">Due Pending</td>
                          </tr>
                      ))}
                  </tbody>
              </table>
          </div>
      </div>

      {/* Header & Tabs */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-30 px-4 py-4 md:px-6 md:py-4">
        <div className="max-w-[1400px] mx-auto flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <p className="text-purple-600 text-[10px] uppercase font-black tracking-widest leading-none mb-1 flex items-center gap-1">
                <TrendingUp size={12}/> Finance & Commissions
            </p>
            <h1 className="text-2xl font-black text-black tracking-tight">Staff Commissions <span className="text-blue-600 text-lg">({selectedCountry})</span></h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
              {currentUser?.role === 'Admin' ? (
                <div className="flex bg-gray-100 p-1 rounded-xl w-full md:w-auto overflow-x-auto scrollbar-hide">
                    {/* 🚀 ১. কালারফুল Admin Overview */}
                    <button 
                      onClick={() => { setViewMode("ADMIN_VIEW"); setSelectedStaffForAdmin(null); }} 
                      className={`flex-1 md:flex-none px-3.5 py-2 text-xs font-black rounded-lg transition cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                        viewMode === 'ADMIN_VIEW' 
                          ? 'bg-blue-600 text-white shadow-sm' 
                          : 'text-blue-700 hover:bg-blue-50'
                      }`}
                    >
                      📊 Admin Overview
                    </button>

                    {/* 🚀 ২. কালারফুল PP Commissions */}
                    <button 
                      onClick={() => { setViewMode("PP_COMMISSIONS"); setSelectedStaffForAdmin(null); }} 
                      className={`flex-1 md:flex-none px-3.5 py-2 text-xs font-black rounded-lg transition cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                        viewMode === 'PP_COMMISSIONS' 
                          ? 'bg-purple-600 text-white shadow-sm' 
                          : 'text-purple-700 hover:bg-purple-50'
                      }`}
                    >
                      💼 PP Commissions
                    </button>

                    {/* 🚀 ৩. UNLOCKED */}
                    <button 
                      onClick={() => setViewMode("UNLOCKED")} 
                      className={`flex-1 md:flex-none px-3.5 py-2 text-xs font-black rounded-lg transition cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                        viewMode === 'UNLOCKED' 
                          ? 'bg-orange-500 text-white shadow-sm' 
                          : 'text-orange-600 hover:bg-orange-50'
                      }`}
                    >
                      🔓 UNLOCKED
                    </button>

                    {/* 🚀 ৪. PAID PP */}
                    <button 
                      onClick={() => setViewMode("PAID_PP")} 
                      className={`flex-1 md:flex-none px-3.5 py-2 text-xs font-black rounded-lg transition cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                        viewMode === 'PAID_PP' 
                          ? 'bg-emerald-600 text-white shadow-sm' 
                          : 'text-emerald-700 hover:bg-emerald-50'
                      }`}
                    >
                      ✅ PAID PP
                    </button>
                </div>
              ) : (
                <div className="bg-blue-50 px-3.5 py-2 rounded-xl border border-blue-100 flex items-center gap-2">
                    <User size={14} className="text-blue-600"/>
                    <span className="text-xs font-bold text-blue-700">Account: {currentUser?.name}</span>
                </div>
              )}
          </div>
        </div>
      </div>

      <div className="max-w-[1400px] mx-auto w-full px-4 mt-6">
        
        {/* ১. ADMIN OVERVIEW */}
        {viewMode === 'ADMIN_VIEW' && (
            <div className="space-y-6">
                 {/* ৩টি কম্প্যাক্ট ছোট কার্ড */}
                 <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div className="bg-white p-4 rounded-2xl border border-blue-100 shadow-xs flex items-center justify-between">
                      <div>
                        <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total Advance Taken</p>
                        <h4 className="text-xl sm:text-2xl font-black text-blue-700 mt-0.5 tracking-tight">
                          {totalAdminAdvance.toLocaleString()} <span className="text-xs font-bold text-blue-400">৳</span>
                        </h4>
                      </div>
                      <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                        <ArrowDownRight size={20} />
                      </div>
                    </div>

                    <div className="bg-white p-4 rounded-2xl border border-emerald-100 shadow-xs flex items-center justify-between">
                      <div>
                        <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total Adjusted</p>
                        <h4 className="text-xl sm:text-2xl font-black text-emerald-700 mt-0.5 tracking-tight">
                          {totalAdminAdjusted.toLocaleString()} <span className="text-xs font-bold text-emerald-400">৳</span>
                        </h4>
                      </div>
                      <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
                        <ArrowUpRight size={20} />
                      </div>
                    </div>

                    <div className="bg-rose-50/40 p-4 rounded-2xl border border-rose-200 shadow-xs flex items-center justify-between">
                      <div>
                        <p className="text-[10px] font-black uppercase tracking-wider text-rose-500">Advance Due</p>
                        <h4 className="text-xl sm:text-2xl font-black text-rose-600 mt-0.5 tracking-tight">
                          {totalAdminDue.toLocaleString()} <span className="text-xs font-bold text-rose-400">৳</span>
                        </h4>
                      </div>
                      <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center font-bold">
                        <DollarSign size={20} />
                      </div>
                    </div>
                 </div>

                 {/* Action Buttons Bar */}
                 <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 pt-2">
                    <h2 className="text-sm font-black uppercase tracking-wider text-gray-700">Staff Advance Balances</h2>
                    <div className="flex flex-col sm:flex-row w-full md:w-auto gap-2">
                        <button onClick={handleSendDueReminders} disabled={isSendingWA} className="w-full sm:w-auto bg-orange-500 text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-sm flex justify-center items-center gap-1.5 hover:bg-orange-600 disabled:opacity-50 transition active:scale-95 cursor-pointer">
                            {isSendingWA ? <Loader2 size={14} className="animate-spin"/> : <BellRing size={14}/>} WA Reminder
                        </button>
                        <button onClick={downloadReportPNG} className="w-full sm:w-auto bg-slate-800 text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-sm flex justify-center items-center gap-1.5 hover:bg-slate-900 transition active:scale-95 cursor-pointer">
                            <Download size={14}/> Download PNG
                        </button>
                        <button onClick={() => { setTargetStaff(""); setTrxType("ADVANCE"); setIsModalOpen(true); }} className="w-full sm:w-auto bg-blue-600 text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow-md flex justify-center items-center gap-1.5 hover:bg-blue-700 transition active:scale-95 cursor-pointer">
                            <PlusCircle size={14}/> Give Advance / Adjust
                        </button>
                    </div>
                 </div>

                 {/* Desktop Table */}
                 <div className="hidden md:block bg-white rounded-2xl shadow-xs border border-gray-200 overflow-hidden">
                     <table className="w-full text-left whitespace-nowrap">
                         <thead className="bg-gray-50 text-gray-500 font-bold border-b text-[10px] uppercase tracking-wider">
                             <tr>
                                 <th className="px-6 py-3.5">Staff Name</th>
                                 <th className="px-6 py-3.5 text-center">Total Advance Taken</th>
                                 <th className="px-6 py-3.5 text-center">Total Adjusted</th>
                                 <th className="px-6 py-3.5 text-center">Advance Due</th>
                                 <th className="px-6 py-3.5 text-center">Action</th>
                             </tr>
                         </thead>
                         <tbody className="divide-y divide-gray-100 text-sm">
                             {staffSummary.map((staff, i) => (
                                 <tr 
                                   key={i} 
                                   onClick={() => { setSelectedStaffForAdmin(staff.name); setViewMode("PP_COMMISSIONS"); }} 
                                   className="hover:bg-blue-50/40 transition cursor-pointer"
                                 >
                                     <td className="px-6 py-4 font-black text-gray-800">{staff.name}</td>
                                     <td className="px-6 py-4 text-center">
                                         <span className="text-[11px] font-black text-blue-700 bg-blue-50 px-3 py-1 rounded-lg border border-blue-200">
                                             {staff.totalAdvance.toLocaleString()} ৳
                                         </span>
                                     </td>
                                     <td className="px-6 py-4 text-center">
                                         <span className="text-[11px] font-black text-emerald-700 bg-emerald-50 px-3 py-1 rounded-lg border border-emerald-200">
                                             {staff.totalAdjusted.toLocaleString()} ৳
                                         </span>
                                     </td>
                                     <td className="px-6 py-4 text-center font-black text-red-600 text-base">
                                         {staff.advances.toLocaleString()} ৳
                                     </td>
                                     <td className="px-6 py-4 text-center">
                                         <button 
                                           onClick={(e) => {
                                             e.stopPropagation();
                                             setSelectedStaffForAdmin(staff.name);
                                             setViewMode("PP_COMMISSIONS");
                                           }}
                                           className="px-3.5 py-1.5 rounded-lg text-xs font-black uppercase text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 transition cursor-pointer"
                                         >
                                           View Passports →
                                         </button>
                                     </td>
                                 </tr>
                             ))}
                         </tbody>
                     </table>
                 </div>

                 {/* Mobile Cards */}
                 <div className="md:hidden grid grid-cols-1 gap-3">
                    {staffSummary.map((staff, i) => (
                        <div 
                          key={i} 
                          className="bg-white p-4 rounded-2xl shadow-xs border border-gray-200 active:scale-95 transition-transform cursor-pointer" 
                          onClick={() => { setSelectedStaffForAdmin(staff.name); setViewMode("PP_COMMISSIONS"); }}
                        >
                            <div className="flex justify-between items-start mb-2">
                                <div>
                                    <h3 className="font-black text-base text-gray-800 uppercase">{staff.name}</h3>
                                    <p className="text-[10px] text-blue-600 font-bold mt-0.5">ক্লিক করে পাসপোর্ট দেখুন →</p>
                                </div>
                                <span className={`px-2.5 py-0.5 rounded text-[9px] uppercase tracking-wider font-black ${staff.advances > 0 ? 'bg-red-50 text-red-600 border border-red-200' : 'bg-gray-100 text-gray-500'}`}>
                                    {staff.advances > 0 ? 'Due' : 'Clear'}
                                </span>
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-xs mt-3 bg-gray-50 p-2.5 rounded-xl border border-gray-100">
                                <div>
                                  <span className="text-[9px] text-gray-400 block uppercase">Advance Taken</span>
                                  <strong className="text-blue-700">{staff.totalAdvance.toLocaleString()} ৳</strong>
                                </div>
                                <div>
                                  <span className="text-[9px] text-gray-400 block uppercase">Due Balance</span>
                                  <strong className="text-red-600 text-sm">{staff.advances.toLocaleString()} ৳</strong>
                                </div>
                            </div>
                        </div>
                    ))}
                 </div>
            </div>
        )}

        {/* ২. PP COMMISSIONS VIEW */}
        {viewMode === 'PP_COMMISSIONS' && (
            <PPCommissions 
                currentUser={currentUser}
                selectedStaffForAdmin={selectedStaffForAdmin}
                selectedCountry={selectedCountry}
                staffSummary={staffSummary}
                setViewMode={setViewMode as any}
                setSelectedStaffForAdmin={setSelectedStaffForAdmin}
                onRefreshParent={() => fetchData(currentUser)}
            />
        )}

        {/* 🚀 ৩. UNLOCKED TAB VIEW */}
        {viewMode === 'UNLOCKED' && (
            <UnlockedCommissions 
                mode="UNLOCKED"
                selectedCountry={selectedCountry}
                currentUser={currentUser}
                onRefreshParent={() => fetchData(currentUser)}
            />
        )}

        {/* 🚀 ৪. PAID PP TAB VIEW */}
        {viewMode === 'PAID_PP' && (
            <UnlockedCommissions 
                mode="PAID_PP"
                selectedCountry={selectedCountry}
                currentUser={currentUser}
                onRefreshParent={() => fetchData(currentUser)}
            />
        )}
      </div>

      {/* Transaction Modal */}
      {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs animate-in fade-in">
              <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl p-6 animate-in zoom-in-95 max-h-[90vh] overflow-y-auto">
                  <div className="flex justify-between items-center mb-5 border-b border-gray-100 pb-3">
                      <h3 className="font-black text-lg text-gray-800 uppercase tracking-tight">
                        New Transaction <span className="text-blue-600 text-sm">({selectedCountry})</span>
                      </h3>
                      <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-red-500 p-1.5 rounded-full cursor-pointer"><X size={18}/></button>
                  </div>

                  <div className="space-y-4">
                      <div>
                          <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1.5 block">Select Staff <span className="text-red-500">*</span></label>
                          <select 
                            value={targetStaff} 
                            onChange={(e) => setTargetStaff(e.target.value)} 
                            className="w-full border-2 border-gray-200 p-3 rounded-xl font-bold text-xs outline-none focus:border-blue-500 bg-gray-50 cursor-pointer"
                          >
                              <option value="">Choose Staff...</option>
                              {staffSummary.map((s, i) => <option key={i} value={s.name}>{s.name}</option>)}
                          </select>
                      </div>
                      
                      <div className="grid grid-cols-2 gap-3">
                        <button 
                            onClick={() => { setTrxType("ADVANCE"); setTrxAmount(""); }} 
                            className={`py-3 text-[10px] font-black rounded-xl border-2 transition uppercase tracking-widest cursor-pointer ${trxType==='ADVANCE'?'bg-red-600 text-white border-red-600 shadow-md':'bg-white text-gray-500 border-gray-200 hover:border-red-300'}`}>
                            ADVANCE (অ্যাডভান্স)
                        </button>
                        <button 
                            onClick={() => { setTrxType("ADJUSTMENT"); setTrxAmount(""); }} 
                            className={`py-3 text-[10px] font-black rounded-xl border-2 transition uppercase tracking-widest cursor-pointer ${trxType==='ADJUSTMENT'?'bg-blue-600 text-white border-blue-600 shadow-md':'bg-white text-gray-500 border-gray-200 hover:border-blue-300'}`}>
                            ADJUST (সমন্বয়)
                        </button>
                    </div>

                      <div>
                          <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1.5 block">Amount (টাকার পরিমাণ) <span className="text-red-500">*</span></label>
                          <input 
                            type="number" 
                            value={trxAmount} 
                            onChange={(e) => setTrxAmount(e.target.value)} 
                            className="w-full border-2 border-gray-200 p-3 rounded-xl font-black text-lg outline-none focus:border-blue-500 bg-gray-50 focus:bg-white text-gray-800" 
                            placeholder="0 ৳"
                          />
                      </div>
                      
                      <div>
                          <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1.5 block">Note / Reason (বিবরণ)</label>
                          <input 
                            type="text" 
                            value={trxNote} 
                            onChange={(e) => setTrxNote(e.target.value)} 
                            className="w-full border-2 border-gray-200 p-3 rounded-xl text-xs font-bold outline-none focus:border-blue-500 bg-gray-50 focus:bg-white text-gray-800" 
                            placeholder="বিস্তারিত লিখুন..."
                          />
                      </div>

                      <div className="pt-3 border-t border-gray-100">
                          <button onClick={handleTransaction} className="w-full bg-slate-900 hover:bg-black text-white py-3.5 rounded-xl font-black uppercase tracking-widest text-xs shadow-md active:scale-95 transition cursor-pointer">
                            Confirm Transaction
                          </button>
                      </div>
                  </div>
              </div>
          </div>
      )}
    </div>
  );
}