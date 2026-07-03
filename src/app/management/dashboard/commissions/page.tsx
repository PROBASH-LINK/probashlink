"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { User, DollarSign, TrendingUp, PlusCircle, CheckSquare, X, Download, BellRing, Loader2 } from "lucide-react"; 
import { logActivity } from "@/lib/activityLogger";
import { toast } from "sonner"; 
import { useCountry } from "@/context/CountryContext"; 
import MyEarnings from "./MyEarnings"; 
import { toPng } from 'html-to-image';

export default function StaffCommissionPage() {
  const { selectedCountry } = useCountry(); 

  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<any>(null);
  
  const [commissions, setCommissions] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [staffSummary, setStaffSummary] = useState<any[]>([]);
  
  const [viewMode, setViewMode] = useState<"MY_VIEW" | "ADMIN_VIEW">("MY_VIEW");
  const [selectedStaffForAdmin, setSelectedStaffForAdmin] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [trxType, setTrxType] = useState<"ADVANCE" | "COMMISSION" | "ADJUSTMENT">("ADVANCE");
  const [trxAmount, setTrxAmount] = useState("");
  const [trxNote, setTrxNote] = useState("");
  const [targetStaff, setTargetStaff] = useState("");

  const [payableCommissions, setPayableCommissions] = useState<any[]>([]);
  const [selectedCommIds, setSelectedCommIds] = useState<number[]>([]);
  const [isSendingWA, setIsSendingWA] = useState(false); // 🚀 Added for WA Loading State

  useEffect(() => {
    const session = localStorage.getItem("currentUser");
    if (session) {
        const user = JSON.parse(session);
        setCurrentUser(user);
        if(user.role === 'Admin') {
            setViewMode("ADMIN_VIEW");
        } else {
            setViewMode("MY_VIEW");
        }
        fetchData(user);
    }
  }, [selectedCountry]); 

  const fetchData = async (user: any) => {
    setLoading(true);
    
    let commQuery = supabase.from('staff_commissions')
        .select('*, passport_list!inner(name, passport_no, category, country)')
        .eq('passport_list.country', selectedCountry) 
        .order('id', {ascending: false});
        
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
        .order('date', {ascending: false});
        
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
            .order('date', {ascending: false});

        if (allStaff && allTrxs) {
            const summary = allStaff.map(s => {
                const cleanName = (s.name || '').trim().toLowerCase();
                const cleanUser = (s.username || '').trim().toLowerCase();
                
                const myTrxs = allTrxs.filter((t:any) => {
                    const tN = (t.staff_name || '').trim().toLowerCase();
                    return tN.includes(cleanName) || tN.includes(cleanUser) || tN === cleanName || tN === cleanUser;
                });
                
                const rawAdvances = myTrxs.filter((t:any) => (t.type || '').trim().toUpperCase() === 'ADVANCE').reduce((sum:number, t:any) => sum + parseFloat(t.amount || 0), 0);
                const adjustments = myTrxs.filter((t:any) => (t.type || '').trim().toUpperCase() === 'ADJUSTMENT').reduce((sum:number, t:any) => sum + parseFloat(t.amount || 0), 0);
                
                const advances = rawAdvances - adjustments;

                return { name: s.name, username: s.username, totalAdvance: rawAdvances, totalAdjusted: adjustments, advances };
            });
            setStaffSummary(summary);
        }
    }
    setLoading(false);
  };

  const fetchPayableCommissions = async (staffName: string) => {
      const { data } = await supabase.from('staff_commissions')
          .select('*, passport_list!inner(name, passport_no, country)')
          .eq('staff_name', staffName)
          .eq('status', 'UNLOCKED')
          .eq('is_paid_to_staff', false)
          .eq('passport_list.country', selectedCountry); 
      
      setPayableCommissions(data || []);
      setSelectedCommIds([]);
      setTrxAmount("");
  };

  const toggleCommissionSelect = (id: number, amount: number) => {
      let newIds = [...selectedCommIds];
      let currentTotal = parseFloat(trxAmount || "0");

      if (newIds.includes(id)) {
          newIds = newIds.filter(cid => cid !== id);
          currentTotal -= amount;
      } else {
          newIds.push(id);
          currentTotal += amount;
      }
      
      setSelectedCommIds(newIds);
      setTrxAmount(currentTotal.toString());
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
        let adjustAmount = 0;
        let cashAmount = 0;
        let newAdvanceDue = advanceDue;

        if (trxType === 'COMMISSION') {
            if (selectedCommIds.length === 0) {
                toast.error("Please select at least one passport.");
                return;
            }
            
            const selectedPassports = payableCommissions.filter(c => selectedCommIds.includes(c.id));
            const details = selectedPassports
                .map(p => `${p.passport_list?.name} (${p.passport_list?.passport_no})`)
                .join(", ");
            
            let baseNote = trxNote ? ` - ${trxNote}` : "";
            
            const trxInserts = [];

            if (advanceDue > 0) {
                adjustAmount = Math.min(advanceDue, totalAmount);
                cashAmount = totalAmount - adjustAmount;
                newAdvanceDue = advanceDue - adjustAmount;

                if (adjustAmount > 0) {
                    trxInserts.push({
                        staff_name: targetStaff,
                        type: 'ADJUSTMENT',
                        amount: adjustAmount,
                        note: `Auto-adjusted from Commission for ${selectedCommIds.length} Files: ${details}${baseNote}`.trim(),
                        country: selectedCountry
                    });
                }

                if (cashAmount > 0) {
                    trxInserts.push({
                        staff_name: targetStaff,
                        type: 'COMMISSION',
                        amount: cashAmount,
                        note: `Cash Paid for remaining Commission of ${selectedCommIds.length} Files: ${details}${baseNote}`.trim(),
                        country: selectedCountry
                    });
                }
            } else {
                cashAmount = totalAmount;
                trxInserts.push({
                    staff_name: targetStaff,
                    type: 'COMMISSION',
                    amount: cashAmount,
                    note: `Commission Paid for ${selectedCommIds.length} Files: ${details}${baseNote}`.trim(),
                    country: selectedCountry
                });
            }
            
            if (trxInserts.length > 0) {
                const { error: trxError } = await supabase.from('staff_transactions').insert(trxInserts);
                if (trxError) throw new Error("Transaction DB Error: " + trxError.message);
            }
            
            const { error: commError } = await supabase.from('staff_commissions')
                .update({ is_paid_to_staff: true })
                .in('id', selectedCommIds);
            
            if (commError) throw new Error("Commission DB Error: " + commError.message);
                
            await logActivity('FINANCE', 'COMMISSION_PAYOUT', `Processed Commission of ${totalAmount}৳ for ${targetStaff}`);
            
        } else {
            let finalNote = trxNote;
            if (trxType === 'ADJUSTMENT') {
                finalNote = `Adjustment (Deducted from Advance): ${trxNote}`.trim();
                newAdvanceDue = advanceDue - totalAmount;
            } else if (trxType === 'ADVANCE') {
                newAdvanceDue = advanceDue + totalAmount;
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
        }
        
        const { data: staffData } = await supabase
            .from('staff_list') 
            .select('phone') 
            .eq('name', targetStaff) 
            .maybeSingle();

        if (staffData?.phone) {
            let cleanPhone = staffData.phone.replace(/\D/g, ''); 
            if (cleanPhone.length === 11 && cleanPhone.startsWith('01')) cleanPhone = '88' + cleanPhone;

            let messageBody = "";
            if (trxType === 'COMMISSION') {
                messageBody = `💳 *অ্যাকাউন্ট আপডেট (${selectedCountry})*\n\n👤 স্টাফ: *${targetStaff}*\n\nআপনার স্টাফ অ্যাকাউন্টে কমিশন পেমেন্ট আপডেট করা হয়েছে।\n\n💰 মোট বিল/কমিশন: *${totalAmount.toLocaleString()} ৳*\n`;
                
                if (adjustAmount > 0) messageBody += `📉 পূর্বের অ্যাডভান্স থেকে সমন্বয়: *${adjustAmount.toLocaleString()} ৳*\n`;
                if (cashAmount > 0) messageBody += `💵 ক্যাশ প্রদান করা হয়েছে: *${cashAmount.toLocaleString()} ৳*\n`;
                
                messageBody += `\n🚨 বর্তমান অ্যাডভান্স ডিউ: *${newAdvanceDue.toLocaleString()} ৳*\n📝 বিস্তারিত: কমিশন পেমেন্ট সম্পন্ন হয়েছে।\n\n🏢 AL ISLAH INT. RL-1628`;
            } else {
                let typeBangla = trxType === 'ADVANCE' ? "অ্যাডভান্স গ্রহণ (Advance)" : "অ্যাডজাস্টমেন্ট (Adjustment)";
                messageBody = `💳 *অ্যাকাউন্ট আপডেট (${selectedCountry})*\n\n👤 স্টাফ: *${targetStaff}*\n\nআপনার স্টাফ অ্যাকাউন্টে একটি নতুন ট্রানজেকশন আপডেট করা হয়েছে।\n\n📌 ধরন: *${typeBangla}*\n💵 টাকার পরিমাণ: *${totalAmount.toLocaleString()} ৳*\n\n🚨 বর্তমান অ্যাডভান্স ডিউ: *${newAdvanceDue.toLocaleString()} ৳*\n📝 বিস্তারিত: ${trxNote || "N/A"}\n\n🏢 AL ISLAH INT. RL-1628`;
            }

            const params = new URLSearchParams();
            params.append('token', 'j4wmrhbthtv5m0w5'); 
            params.append('to', "+" + cleanPhone);
            params.append('body', messageBody);

            await fetch(`https://api.ultramsg.com/instance165313/messages/chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: params.toString()
            }).catch(() => {});
        }

        setIsModalOpen(false);
        setTrxAmount(""); setTrxNote(""); setSelectedCommIds([]);
        fetchData(currentUser); 
        toast.success("Transaction Completed Successfully!");
        
    } catch (error: any) {
        toast.error(error.message || "Failed to process transaction");
        console.error("System Error:", error);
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

  // 🚀 NEW: Send WA Reminder to Staff with Due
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
          confirmButtonColor: "#f97316", // Orange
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

  return (
    <div className="w-full min-h-screen bg-gray-50 pb-20 font-sans">
      
      {/* Hidden Print Area for PNG Generation */}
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
                      {staffSummary.filter(s => s.advances > 0).length === 0 ? (
                          <tr><td colSpan={3} className="text-center p-6 text-gray-400 font-bold uppercase tracking-widest text-xs">No active advances found.</td></tr>
                      ) : (
                          staffSummary.filter(s => s.advances > 0).map((s, i) => {
                              const latestNote = transactions.find(t => {
                                  const tType = (t.type || '').trim().toUpperCase();
                                  const tName = (t.staff_name || '').trim().toLowerCase();
                                  return (tName === s.name.trim().toLowerCase() || tName === s.username?.trim().toLowerCase()) && (tType === 'ADVANCE' || tType === 'ADJUSTMENT');
                              })?.note || "N/A";
                              return (
                                  <tr key={i} className="text-gray-800">
                                      <td className="p-3 border border-gray-200 font-bold uppercase">{s.name}</td>
                                      <td className="p-3 border border-gray-200 text-right font-black text-red-600">{s.advances.toLocaleString()} ৳</td>
                                      <td className="p-3 border border-gray-200 text-[11px] text-gray-600 leading-snug whitespace-normal break-words">{latestNote}</td>
                                  </tr>
                              );
                          })
                      )}
                  </tbody>
              </table>
              <div className="text-center mt-6">
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">AL ISLAH INTERNATIONAL (RL-1628)</p>
              </div>
          </div>
      </div>

      <div className="bg-white shadow-sm border-b sticky top-0 z-10 px-4 py-4 md:px-6 md:py-5">
        <div className="max-w-[1400px] mx-auto flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <p className="text-purple-600 text-[10px] uppercase font-black tracking-widest leading-none mb-1.5 flex items-center gap-1">
                <TrendingUp size={12}/> Finance & Advance
            </p>
            <h1 className="text-2xl font-black text-black tracking-tight">Staff Commissions <span className="text-blue-600 text-lg">({selectedCountry})</span></h1>
          </div>
          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
              {currentUser?.role !== 'Admin' && (
                  <div className="bg-blue-50 px-3 py-2 rounded-lg border border-blue-100 flex items-center gap-2 w-full md:w-auto">
                      <User size={14} className="text-blue-600"/>
                      <span className="text-xs font-bold text-blue-700">Account: {currentUser?.name}</span>
                  </div>
              )}
              {currentUser?.role === 'Admin' && (
                <div className="flex bg-gray-100 p-1 rounded-lg w-full md:w-auto">
                    <button onClick={() => {setViewMode("ADMIN_VIEW"); setSelectedStaffForAdmin(null);}} className={`flex-1 md:flex-none px-4 py-2 text-xs font-bold rounded-md transition ${viewMode === 'ADMIN_VIEW' ? 'bg-black text-white' : 'text-gray-500'}`}>Admin Overview</button>
                    <button onClick={() => setViewMode("MY_VIEW")} className={`flex-1 md:flex-none px-4 py-2 text-xs font-bold rounded-md transition ${viewMode === 'MY_VIEW' ? 'bg-black text-white' : 'text-gray-500'}`}>My Earnings</button>
                </div>
              )}
          </div>
        </div>
      </div>

      <div className="max-w-[1400px] mx-auto w-full px-4 mt-6">
        
        {viewMode === 'ADMIN_VIEW' && !selectedStaffForAdmin && (
            <div className="space-y-6">
                 <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
                    <h2 className="text-lg font-black uppercase text-gray-700">Advance Balances</h2>
                    <div className="flex flex-col sm:flex-row w-full md:w-auto gap-2">
                        
                        {/* 🚀 NEW: WA Reminder Button */}
                        <button onClick={handleSendDueReminders} disabled={isSendingWA} className="w-full sm:w-auto bg-orange-500 text-white px-5 py-3 rounded-xl text-xs font-bold shadow-lg flex justify-center items-center gap-2 hover:bg-orange-600 disabled:opacity-50 transition active:scale-95">
                            {isSendingWA ? <Loader2 size={16} className="animate-spin"/> : <BellRing size={16}/>} WA Reminder
                        </button>
                        
                        <button onClick={downloadReportPNG} className="w-full sm:w-auto bg-slate-800 text-white px-5 py-3 rounded-xl text-xs font-bold shadow-lg flex justify-center items-center gap-2 hover:bg-slate-900 transition active:scale-95">
                            <Download size={16}/> Download PNG
                        </button>
                        <button onClick={() => {setTargetStaff(""); setTrxType("ADVANCE"); setIsModalOpen(true)}} className="w-full sm:w-auto bg-blue-600 text-white px-5 py-3 rounded-xl text-xs font-bold shadow-lg flex justify-center items-center gap-2 hover:bg-blue-700 transition active:scale-95">
                            <PlusCircle size={16}/> Give Advance / Adjust
                        </button>
                    </div>
                 </div>

                 <div className="hidden md:block bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                     <table className="w-full text-left whitespace-nowrap">
                         <thead className="bg-gray-50 text-gray-500 font-bold border-b text-[10px] uppercase">
                             <tr>
                                 <th className="px-6 py-4">Staff Name</th>
                                 <th className="px-6 py-4 text-center">Total Advance Taken</th>
                                 <th className="px-6 py-4 text-center">Total Adjusted</th>
                                 <th className="px-6 py-4 text-center">Advance Due</th>
                                 <th className="px-6 py-4 text-center">Status</th>
                             </tr>
                         </thead>
                         <tbody className="divide-y divide-gray-100 text-sm">
                             {staffSummary.length === 0 ? (
                                 <tr><td colSpan={5} className="text-center py-10 text-gray-400">No data available for {selectedCountry}</td></tr>
                             ) : (
                                 staffSummary.map((staff, i) => (
                                     <tr key={i} onClick={() => {setSelectedStaffForAdmin(staff.name); setViewMode("MY_VIEW")}} className="hover:bg-blue-50/50 transition cursor-pointer">
                                         <td className="px-6 py-4 font-black text-gray-800">{staff.name}</td>
                                         <td className="px-6 py-4 text-center">
                                             <span className="text-[10px] font-black text-blue-700 bg-blue-50 px-3 py-1.5 rounded-lg border border-blue-200">
                                                 {staff.totalAdvance.toLocaleString()} ৳
                                             </span>
                                         </td>
                                         <td className="px-6 py-4 text-center">
                                             <span className="text-[10px] font-black text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200">
                                                 {staff.totalAdjusted.toLocaleString()} ৳
                                             </span>
                                         </td>
                                         <td className="px-6 py-4 text-center font-black text-red-600 text-base">
                                             {staff.advances.toLocaleString()} ৳
                                         </td>
                                         <td className="px-6 py-4 text-center">
                                             <span className={`px-4 py-1.5 rounded-lg text-[10px] uppercase tracking-widest font-black ${staff.advances > 0 ? 'bg-red-50 text-red-600 border border-red-100' : 'bg-gray-100 text-gray-500 border border-gray-200'}`}>
                                                 {staff.advances > 0 ? 'Has Advance' : 'Clear'}
                                             </span>
                                         </td>
                                     </tr>
                                 ))
                             )}
                         </tbody>
                     </table>
                 </div>

                 <div className="md:hidden grid grid-cols-1 gap-4">
                    {staffSummary.map((staff, i) => (
                        <div key={i} className="bg-white p-5 rounded-3xl shadow-sm border border-gray-200 active:scale-95 transition-transform cursor-pointer relative overflow-hidden" onClick={() => {setSelectedStaffForAdmin(staff.name); setViewMode("MY_VIEW")}}>
                            <div className="flex justify-between items-start mb-4">
                                <div>
                                    <h3 className="font-black text-xl text-gray-800 uppercase">{staff.name}</h3>
                                    <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mt-1">Tap to details</p>
                                </div>
                                <div className={`px-3 py-1 rounded-md text-[9px] uppercase tracking-widest font-black ${staff.advances > 0 ? 'bg-red-50 text-red-600 border border-red-100' : 'bg-gray-100 text-gray-500 border border-gray-200'}`}>
                                    {staff.advances > 0 ? 'Has Advance' : 'Clear'}
                                </div>
                            </div>
                            <div className="flex gap-3">
                                <div className="flex-1 bg-red-50 border border-red-100 p-4 rounded-2xl flex flex-col justify-center items-center">
                                    <DollarSign size={20} className="text-red-400 mb-1"/>
                                    <p className="text-[10px] font-black text-red-500 uppercase tracking-widest mb-0.5">Advance Due</p>
                                    <span className="font-black text-red-600 text-xl">{staff.advances.toLocaleString()} ৳</span>
                                </div>
                            </div>
                        </div>
                    ))}
                 </div>
            </div>
        )}

        {viewMode === 'MY_VIEW' && (
            <MyEarnings 
                currentUser={currentUser}
                selectedStaffForAdmin={selectedStaffForAdmin}
                commissions={commissions}
                transactions={transactions}
                staffSummary={staffSummary}
                selectedCountry={selectedCountry}
                setViewMode={setViewMode}
                setSelectedStaffForAdmin={setSelectedStaffForAdmin}
            />
        )}
      </div>

      {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-sm animate-in fade-in duration-200">
              <div className="bg-white w-full max-w-lg rounded-[2rem] shadow-2xl p-6 md:p-8 animate-in zoom-in-95 max-h-[90vh] overflow-y-auto custom-scrollbar">
                  <div className="flex justify-between items-center mb-6 border-b border-gray-100 pb-4">
                      <h3 className="font-black text-xl text-gray-800 uppercase tracking-tight">New Transaction <span className="text-blue-600 text-base">({selectedCountry})</span></h3>
                      <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-red-500 bg-gray-50 hover:bg-red-50 p-2 rounded-full transition"><X size={20}/></button>
                  </div>

                  <div className="space-y-5">
                      <div>
                          <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1.5 block">Select Staff <span className="text-red-500">*</span></label>
                          <select 
                            value={targetStaff} 
                            onChange={(e) => {
                                setTargetStaff(e.target.value); 
                                if(trxType === 'COMMISSION') fetchPayableCommissions(e.target.value);
                            }} 
                            className="w-full border-2 border-gray-200 p-3.5 rounded-xl font-bold text-sm outline-none focus:border-blue-500 bg-gray-50 focus:bg-white transition cursor-pointer"
                          >
                              <option value="">Choose Staff...</option>
                              {staffSummary.map((s,i) => <option key={i} value={s.name}>{s.name}</option>)}
                          </select>
                      </div>
                      
                      <div className="grid grid-cols-3 gap-3">
                        <button 
                            onClick={() => {setTrxType("ADVANCE"); setTrxAmount("");}} 
                            className={`py-3.5 text-[10px] font-black rounded-xl border-2 transition uppercase tracking-widest ${trxType==='ADVANCE'?'bg-red-600 text-white border-red-600 shadow-md':'bg-white text-gray-500 border-gray-200 hover:border-red-300'}`}>
                            ADVANCE
                        </button>
                        <button 
                            onClick={() => {setTrxType("COMMISSION"); setTrxAmount(""); if(targetStaff) fetchPayableCommissions(targetStaff);}} 
                            className={`py-3.5 text-[10px] font-black rounded-xl border-2 transition uppercase tracking-widest ${trxType==='COMMISSION'?'bg-green-600 text-white border-green-600 shadow-md':'bg-white text-gray-500 border-gray-200 hover:border-green-300'}`}>
                            PAY CASH
                        </button>
                        <button 
                            onClick={() => {setTrxType("ADJUSTMENT"); setTrxAmount("");}} 
                            className={`py-3.5 text-[10px] font-black rounded-xl border-2 transition uppercase tracking-widest ${trxType==='ADJUSTMENT'?'bg-blue-600 text-white border-blue-600 shadow-md':'bg-white text-gray-500 border-gray-200 hover:border-blue-300'}`}>
                            ADJUST
                        </button>
                    </div>

                      {trxType === 'COMMISSION' ? (
                          <div className="bg-gray-50 border border-gray-200 rounded-2xl p-5">
                              <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-3 block">Select Unpaid Passports</label>
                              {targetStaff ? (
                                  payableCommissions.length === 0 ? (
                                      <div className="text-center py-6 bg-white rounded-xl border border-dashed border-gray-200">
                                          <p className="text-xs text-red-500 font-bold uppercase tracking-widest">No unlocked commissions</p>
                                          <p className="text-[10px] text-gray-400 mt-1">Found in {selectedCountry}</p>
                                      </div>
                                  ) : (
                                      <div className="space-y-2 max-h-48 overflow-y-auto pr-1 custom-scrollbar">
                                          {payableCommissions.map(comm => (
                                              <div key={comm.id} onClick={() => toggleCommissionSelect(comm.id, comm.amount)} className={`p-4 rounded-xl border-2 cursor-pointer flex justify-between items-center transition-all ${selectedCommIds.includes(comm.id) ? 'bg-green-50 border-green-400 shadow-sm' : 'bg-white border-gray-100 hover:border-gray-300'}`}>
                                                  <div className="flex items-center gap-3">
                                                      <div className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-colors ${selectedCommIds.includes(comm.id) ? 'bg-green-600 border-green-600' : 'border-gray-300 bg-white'}`}>
                                                          {selectedCommIds.includes(comm.id) && <CheckSquare size={14} className="text-white"/>}
                                                      </div>
                                                      <div>
                                                          <p className="font-black text-xs uppercase text-gray-800">{comm.passport_list?.name}</p>
                                                          <p className="text-[10px] text-blue-600 font-mono font-bold mt-0.5">{comm.passport_list?.passport_no}</p>
                                                      </div>
                                                  </div>
                                                  <span className="font-black text-sm text-gray-900">{comm.amount} ৳</span>
                                              </div>
                                          ))}
                                      </div>
                                  )
                              ) : (
                                  <p className="text-xs font-bold text-gray-400 text-center py-6 bg-white border border-dashed rounded-xl">Select a staff first to view list.</p>
                              )}
                          </div>
                      ) : null}

                      <div>
                          <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1.5 block">Total Amount <span className="text-red-500">*</span></label>
                          <input 
                            type="number" 
                            value={trxAmount} 
                            onChange={(e) => setTrxAmount(e.target.value)} 
                            readOnly={trxType === 'COMMISSION'}
                            className={`w-full border-2 p-3.5 rounded-xl font-black text-xl outline-none focus:border-blue-500 transition ${trxType === 'COMMISSION' ? 'bg-gray-100 border-gray-200 text-gray-500 cursor-not-allowed shadow-inner' : 'bg-gray-50 border-gray-200 focus:bg-white text-gray-800 shadow-sm'}`} 
                            placeholder="0.00 ৳"
                          />
                          
                          {trxType === 'COMMISSION' && targetStaff && parseFloat(trxAmount || "0") > 0 && (
                              (() => {
                                  const staffInfo = staffSummary.find(s => s.name === targetStaff);
                                  const adv = staffInfo ? staffInfo.advances : 0;
                                  const tot = parseFloat(trxAmount || "0");
                                  const adjust = Math.min(adv, tot);
                                  const cash = tot - adjust;
                                  
                                  if (adv > 0) {
                                      return (
                                          <div className="mt-3 text-[11px] font-bold text-red-600 bg-red-50 p-3 rounded-xl border border-red-100 flex flex-col gap-1 shadow-sm">
                                              <span>⚠️ Staff has Advance: {adv.toLocaleString()} ৳</span>
                                              <span className="text-gray-600">📉 Auto Adjusting: {adjust.toLocaleString()} ৳</span>
                                              {cash > 0 && <span className="text-green-700">💵 Net Cash Payout: {cash.toLocaleString()} ৳</span>}
                                          </div>
                                      );
                                  }
                                  return null;
                              })()
                          )}
                      </div>
                      
                      <div>
                          <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1.5 block">Note / Reason</label>
                          <input type="text" value={trxNote} onChange={(e) => setTrxNote(e.target.value)} className="w-full border-2 border-gray-200 p-3.5 rounded-xl text-sm font-bold outline-none focus:border-blue-500 bg-gray-50 focus:bg-white transition shadow-sm" placeholder="Write specific details here..."/>
                      </div>

                      <div className="pt-4 border-t border-gray-100">
                          <button onClick={handleTransaction} className="w-full bg-slate-900 hover:bg-black text-white py-4 rounded-xl font-black uppercase tracking-widest shadow-lg active:scale-95 transition-all text-sm">Confirm Transaction</button>
                      </div>
                  </div>
              </div>
          </div>
      )}
    </div>
  );
}