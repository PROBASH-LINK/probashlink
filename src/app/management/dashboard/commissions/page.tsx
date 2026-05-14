// ফাইল পাথ: src/app/management/dashboard/commissions/page.tsx
"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { User, DollarSign, Lock, Unlock, TrendingUp, PlusCircle, AlertTriangle, CheckSquare, Calendar, Briefcase } from "lucide-react";
import { logActivity } from "@/lib/activityLogger";
import { toast } from "sonner"; 
import { useCountry } from "@/context/CountryContext"; // 🚀 ১. গ্লোবাল দেশ ইম্পোর্ট

export default function StaffCommissionPage() {
  const { selectedCountry } = useCountry(); // 🚀 ২. টগলে সিলেক্ট করা দেশ

  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<any>(null);
  
  // Data States
  const [commissions, setCommissions] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [staffSummary, setStaffSummary] = useState<any[]>([]);
  
  // View Control
  const [viewMode, setViewMode] = useState<"MY_VIEW" | "ADMIN_VIEW">("MY_VIEW");
  const [selectedStaffForAdmin, setSelectedStaffForAdmin] = useState<string | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [trxType, setTrxType] = useState<"ADVANCE" | "COMMISSION" | "ADJUSTMENT">("ADVANCE");
  const [trxAmount, setTrxAmount] = useState("");
  const [trxNote, setTrxNote] = useState("");
  const [targetStaff, setTargetStaff] = useState("");

  // Payable Commissions State
  const [payableCommissions, setPayableCommissions] = useState<any[]>([]);
  const [selectedCommIds, setSelectedCommIds] = useState<number[]>([]);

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
  }, [selectedCountry]); // 🚀 দেশ পরিবর্তন হলে ডেটা রিফ্রেশ হবে

  const fetchData = async (user: any) => {
    setLoading(true);
    
    // 1. Fetch Commissions (With Category) 
    // 🚀 ৩. country ফিল্টার যুক্ত করা হলো
    let commQuery = supabase.from('staff_commissions')
        .select('*, passport_list!inner(name, passport_no, category, country)')
        .eq('passport_list.country', selectedCountry) // 🚀 Magic Filter!
        .order('id', {ascending: false});
        
    if (user.role !== 'Admin') {
        commQuery = commQuery.ilike('staff_name', user.name);
    }
    const { data: commData } = await commQuery;
    setCommissions(commData || []);

    // 2. Fetch Transactions
    // 🚀 Transaction টেবিলেও country ফিল্টার
    let trxQuery = supabase.from('staff_transactions')
        .select('*')
        .eq('country', selectedCountry) // 🚀 Magic Filter!
        .order('date', {ascending: false});
    if (user.role !== 'Admin') {
        trxQuery = trxQuery.ilike('staff_name', user.name);
    }
    const { data: trxData } = await trxQuery;
    setTransactions(trxData || []);

    // 3. Admin Summary Calculation
    if (user.role === 'Admin') {
        const { data: allStaff } = await supabase.from('staff_list').select('name');
        
        // 🚀 Admin summary র জন্যও ফিল্টার করা ডাটা
        const { data: allComms } = await supabase.from('staff_commissions')
            .select('*, passport_list!inner(country)')
            .eq('passport_list.country', selectedCountry);
            
        const { data: allTrxs } = await supabase.from('staff_transactions')
            .select('*')
            .eq('country', selectedCountry);

        if (allStaff && allComms && allTrxs) {
            const summary = allStaff.map(s => {
                const myComms = allComms.filter((c:any) => c.staff_name === s.name);
                const myTrxs = allTrxs.filter((t:any) => t.staff_name === s.name);
                
                const locked = myComms.filter((c:any) => c.status === 'LOCKED').reduce((sum:number, c:any) => sum + parseFloat(c.amount), 0);
                const unlocked = myComms.filter((c:any) => c.status === 'UNLOCKED').reduce((sum:number, c:any) => sum + parseFloat(c.amount), 0);
                
                const rawAdvances = myTrxs.filter((t:any) => t.type === 'ADVANCE').reduce((sum:number, t:any) => sum + parseFloat(t.amount), 0);
                const adjustments = myTrxs.filter((t:any) => t.type === 'ADJUSTMENT').reduce((sum:number, t:any) => sum + parseFloat(t.amount), 0);
                const advances = rawAdvances - adjustments;

                const payments = myTrxs.filter((t:any) => t.type === 'PAYMENT' || t.type === 'COMMISSION').reduce((sum:number, t:any) => sum + parseFloat(t.amount), 0);
                
                const netPayable = unlocked - (advances + payments);

                return { name: s.name, locked, unlocked, advances, payments, netPayable };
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
          .eq('passport_list.country', selectedCountry); // 🚀 
      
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
    
    let finalNote = trxNote;
    let transactionType = trxType; 

    if (trxType === 'COMMISSION') {
        if (selectedCommIds.length === 0) {
            alert("Please select at least one passport.");
            return;
        }
        
        const selectedPassports = payableCommissions.filter(c => selectedCommIds.includes(c.id));
        const details = selectedPassports
            .map(p => `${p.passport_list?.name} (${p.passport_list?.passport_no})`)
            .join(", ");
        
        finalNote = `Commission Paid for ${selectedCommIds.length} Files: ${details}. ${trxNote}`.trim();
        
        await supabase.from('staff_commissions')
            .update({ is_paid_to_staff: true })
            .in('id', selectedCommIds);
    } else if (trxType === 'ADJUSTMENT') {
        finalNote = `Adjustment (Deducted from Advance): ${trxNote}`.trim();
    }
    
    await supabase.from('staff_transactions').insert([{
        staff_name: targetStaff,
        type: transactionType,
        amount: parseFloat(trxAmount),
        note: finalNote,
        country: selectedCountry // 🚀 Transactions টেবিলে country সেভ হবে
    }]);

    await logActivity('FINANCE', transactionType, `Processed ${transactionType} of ${trxAmount}৳ for ${targetStaff} in ${selectedCountry}`);
    
    // ==========================================
    // WHATSAPP NOTIFICATION LOGIC START
    // ==========================================
    try {
        const { data: staffData } = await supabase
            .from('staff_list') 
            .select('phone') 
            .eq('name', targetStaff) 
            .maybeSingle();

        let staffPhone = staffData?.phone;

        if (staffPhone) {
            let cleanPhone = staffPhone.replace(/\D/g, ''); 
            if (cleanPhone.length === 11 && cleanPhone.startsWith('01')) {
                cleanPhone = '88' + cleanPhone;
            }

            let typeBangla = "";
            if (transactionType === 'ADVANCE') typeBangla = "অ্যাডভান্স (Advance)";
            else if (transactionType === 'COMMISSION') typeBangla = "কমিশন পেমেন্ট (Commission Payout)";
            else if (transactionType === 'ADJUSTMENT') typeBangla = "অ্যাডজাস্টমেন্ট (Adjustment)";

            const staffSummaryData = staffSummary.find(s => s.name === targetStaff);
            let currentNetPayable = staffSummaryData ? staffSummaryData.netPayable : 0;
            let amountVal = parseFloat(trxAmount);

            let newNetPayable = currentNetPayable;
            if (trxType === 'ADVANCE') newNetPayable -= amountVal;
            else if (trxType === 'COMMISSION') newNetPayable -= amountVal;
            else if (trxType === 'ADJUSTMENT') newNetPayable += amountVal; 

            let dueText = "";
            if (newNetPayable < 0) {
                dueText = `স্টাফের ডিউ: ${Math.abs(newNetPayable).toLocaleString()} ৳`;
            } else if (newNetPayable > 0) {
                dueText = `কোম্পানির ডিউ (স্টাফ পাবে): ${newNetPayable.toLocaleString()} ৳`;
            } else {
                dueText = `0 ৳`;
            }

            // 🚀 মেসেজেও দেশের নাম যুক্ত করা হলো
            const messageBody = `💳 *অ্যাকাউন্ট আপডেট (${selectedCountry})*\n\nপ্রিয় ${targetStaff},\nআপনার স্টাফ অ্যাকাউন্টে একটি নতুন ট্রানজেকশন আপডেট করা হয়েছে।\n\n📌 ধরন: ${typeBangla}\n💵 টাকার পরিমাণ: ${amountVal.toLocaleString()} ৳\n📊 মোট ডিউ এর পরিমাণ: ${dueText}\n📝 বিস্তারিত: ${finalNote || "N/A"}\n\nAL ISLAH INTERNATIONAL (RL-1628)`;

            await fetch('/api/send-whatsapp', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    phone: cleanPhone,
                    message: messageBody,
                    target: 'staff'
                })
            });
        }
    } catch (error) {
        console.error("WhatsApp notification error:", error);
    }
    // ==========================================
    // WHATSAPP NOTIFICATION LOGIC END
    // ==========================================

    setIsModalOpen(false);
    setTrxAmount(""); setTrxNote(""); setSelectedCommIds([]);
    fetchData(currentUser);
    toast.success("Transaction History Updated Successfully!");
  };

  const getMyStats = () => {
      if (currentUser?.role === 'Admin' && selectedStaffForAdmin) {
          const s = staffSummary.find(staff => staff.name === selectedStaffForAdmin);
          return s ? { locked: s.locked, unlocked: s.unlocked, advances: s.advances, payments: s.payments, netBalance: s.netPayable } 
                   : { locked: 0, unlocked: 0, advances: 0, payments: 0, netBalance: 0 };
      }
      const locked = commissions.filter(c => c.status === 'LOCKED').reduce((sum, c) => sum + parseFloat(c.amount), 0);
      const unlocked = commissions.filter(c => c.status === 'UNLOCKED').reduce((sum, c) => sum + parseFloat(c.amount), 0);
      
      const rawAdvances = transactions.filter(t => t.type === 'ADVANCE').reduce((sum, t) => sum + parseFloat(t.amount), 0);
      const adjustments = transactions.filter(t => t.type === 'ADJUSTMENT').reduce((sum, t) => sum + parseFloat(t.amount), 0);
      const advances = rawAdvances - adjustments;

      const payments = transactions.filter(t => t.type === 'PAYMENT' || t.type === 'COMMISSION').reduce((sum, t) => sum + parseFloat(t.amount), 0);
      const netBalance = unlocked - (advances + payments);
      return { locked, unlocked, advances, payments, netBalance };
  };

  const myStats = getMyStats();

  return (
    <div className="w-full min-h-screen bg-gray-50 pb-20 font-sans">
      
      {/* Header */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-10 px-4 py-4 md:px-6 md:py-5">
        <div className="max-w-[1400px] mx-auto flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <p className="text-purple-600 text-[10px] uppercase font-black tracking-widest leading-none mb-1.5 flex items-center gap-1">
                <TrendingUp size={12}/> Earnings & Finance
            </p>
            {/* 🚀 ৪. হেডারে সিলেক্টেড দেশ শো করা হলো */}
            <h1 className="text-2xl font-black text-black tracking-tight">Commission Dashboard <span className="text-blue-600 text-lg">({selectedCountry})</span></h1>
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
        
        {/* ================= ADMIN VIEW ================= */}
        {viewMode === 'ADMIN_VIEW' && !selectedStaffForAdmin && (
            <div className="space-y-6">
                 <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
                    <h2 className="text-lg font-black uppercase text-gray-700">Staff & HR Performance</h2>
                    <button onClick={() => {setTargetStaff(""); setTrxType("ADVANCE"); setIsModalOpen(true)}} className="w-full md:w-auto bg-blue-600 text-white px-5 py-3 rounded-xl text-xs font-bold shadow-lg flex justify-center items-center gap-2 hover:bg-blue-700 transition active:scale-95">
                        <PlusCircle size={16}/> Give Advance / Commission
                    </button>
                 </div>

                 {/* Desktop Table View for Admin */}
                 <div className="hidden md:block bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                     <table className="w-full text-left whitespace-nowrap">
                         <thead className="bg-gray-50 text-gray-500 font-bold border-b text-[10px] uppercase">
                             <tr>
                                 <th className="px-6 py-4">Staff Name</th>
                                 <th className="px-6 py-4 text-center">Unlocked Earned</th>
                                 <th className="px-6 py-4 text-center">Taken Advance</th>
                                 <th className="px-6 py-4 text-center">Locked Potential</th>
                                 <th className="px-6 py-4 text-center">Net Balance</th>
                                 <th className="px-6 py-4 text-center">Status</th>
                             </tr>
                         </thead>
                         <tbody className="divide-y divide-gray-100 text-sm">
                             {staffSummary.length === 0 ? (
                                 <tr><td colSpan={6} className="text-center py-10 text-gray-400">No data available for {selectedCountry}</td></tr>
                             ) : (
                                 staffSummary.map((staff, i) => (
                                     <tr key={i} onClick={() => {setSelectedStaffForAdmin(staff.name); setViewMode("MY_VIEW")}} className="hover:bg-blue-50/50 transition cursor-pointer">
                                         <td className="px-6 py-4 font-black text-gray-800">{staff.name}</td>
                                         <td className="px-6 py-4 text-center font-bold text-gray-800">{staff.unlocked.toLocaleString()} ৳</td>
                                         <td className="px-6 py-4 text-center font-bold text-red-500">-{staff.advances.toLocaleString()} ৳</td>
                                         <td className="px-6 py-4 text-center">
                                             <span className="text-[10px] font-black text-gray-500 bg-gray-100 px-2 py-1 rounded inline-flex items-center gap-1">
                                                 <Lock size={10} /> {staff.locked.toLocaleString()} ৳
                                             </span>
                                         </td>
                                         <td className="px-6 py-4 text-center font-black">
                                             <span className={staff.netPayable >= 0 ? 'text-green-600' : 'text-red-600'}>{staff.netPayable.toLocaleString()} ৳</span>
                                         </td>
                                         <td className="px-6 py-4 text-center">
                                             <span className={`px-3 py-1 rounded-lg text-[10px] uppercase tracking-wider font-black ${staff.netPayable >= 0 ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`}>
                                                 {staff.netPayable >= 0 ? 'Payable' : 'Due'}
                                             </span>
                                         </td>
                                     </tr>
                                 ))
                             )}
                         </tbody>
                     </table>
                 </div>

                 {/* Mobile Card View for Admin */}
                 <div className="md:hidden grid grid-cols-1 gap-4">
                    {staffSummary.map((staff, i) => (
                        <div key={i} className="bg-white p-5 rounded-2xl shadow-sm border border-gray-200 active:scale-95 transition-transform cursor-pointer" onClick={() => {setSelectedStaffForAdmin(staff.name); setViewMode("MY_VIEW")}}>
                            <div className="flex justify-between items-start mb-4">
                                <div>
                                    <h3 className="font-black text-lg text-gray-800">{staff.name}</h3>
                                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Tap to details</p>
                                </div>
                                <div className={`px-3 py-1 rounded-lg text-[10px] uppercase font-black ${staff.netPayable >= 0 ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`}>
                                    {staff.netPayable >= 0 ? 'Payable' : 'Due'}
                                </div>
                            </div>
                            
                            <div className="space-y-2 bg-gray-50 p-3 rounded-xl">
                                <div className="flex justify-between text-sm">
                                    <span className="text-gray-500 text-xs font-bold uppercase">Unlocked</span>
                                    <span className="font-bold text-gray-800">{staff.unlocked.toLocaleString()} ৳</span>
                                </div>
                                <div className="flex justify-between text-sm">
                                    <span className="text-gray-500 text-xs font-bold uppercase">Taken Adv.</span>
                                    <span className="font-bold text-red-500">-{staff.advances.toLocaleString()} ৳</span>
                                </div>
                                <div className="border-t border-gray-200 pt-2 mt-2 flex justify-between text-base">
                                    <span className="font-black text-gray-700">Net Balance</span>
                                    <span className={`font-black ${staff.netPayable >= 0 ? 'text-green-600' : 'text-red-600'}`}>{staff.netPayable.toLocaleString()} ৳</span>
                                </div>
                            </div>

                            <div className="mt-3 text-center">
                                <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest bg-gray-100 py-1.5 rounded-lg flex items-center justify-center gap-1">
                                    <Lock size={10} /> Potential (Locked): {staff.locked.toLocaleString()} ৳
                                </p>
                            </div>
                        </div>
                    ))}
                 </div>
            </div>
        )}

        {/* ================= MY VIEW ================= */}
        {viewMode === 'MY_VIEW' && (
            <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4">
                
                {currentUser?.role === 'Admin' && selectedStaffForAdmin && (
                    <button onClick={() => {setSelectedStaffForAdmin(null); setViewMode("ADMIN_VIEW")}} className="mb-2 text-sm font-bold text-gray-500 hover:text-black flex items-center gap-2">
                        ← Back to Team Overview
                    </button>
                )}

                {/* Mobile Responsive Stats Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
                    <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm relative overflow-hidden">
                        <div className="absolute right-0 top-0 p-3 opacity-10"><Lock size={40}/></div>
                        <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Locked Potential</p>
                        <h3 className="text-2xl font-black text-gray-400 mt-1">{myStats.locked.toLocaleString()} ৳</h3>
                    </div>
                    <div className="bg-white p-5 rounded-2xl border border-green-100 shadow-sm relative overflow-hidden">
                        <div className="absolute right-0 top-0 p-3 opacity-10 text-green-600"><Unlock size={40}/></div>
                        <p className="text-[10px] font-black text-green-600 uppercase tracking-widest">Total Earned</p>
                        <h3 className="text-2xl font-black text-green-600 mt-1">{myStats.unlocked.toLocaleString()} ৳</h3>
                    </div>
                    <div className="bg-white p-5 rounded-2xl border border-red-100 shadow-sm relative overflow-hidden">
                        <div className="absolute right-0 top-0 p-3 opacity-10 text-red-600"><DollarSign size={40}/></div>
                        <p className="text-[10px] font-black text-red-500 uppercase tracking-widest">Advance / Paid</p>
                        <h3 className="text-2xl font-black text-red-500 mt-1">{(myStats.advances + myStats.payments).toLocaleString()} ৳</h3>
                    </div>
                    <div className="bg-gradient-to-br from-black to-gray-800 text-white p-5 rounded-2xl shadow-lg relative overflow-hidden">
                         <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Net Payable Balance</p>
                         <h3 className="text-3xl font-black mt-1 text-white">{myStats.netBalance.toLocaleString()} ৳</h3>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* ---------------- COMMISSION LIST ---------------- */}
                    <div className="lg:col-span-2 space-y-4 order-2 lg:order-1">
                         <div className="flex items-center justify-between">
                            <h3 className="font-black text-gray-700 uppercase">Commission History</h3>
                            <span className="text-xs font-bold bg-white px-2 py-1 rounded border text-gray-500">{commissions.length}</span>
                        </div>
                        
                        {/* Desktop Table View for Commissions */}
                        <div className="hidden md:block bg-white rounded-3xl border border-gray-200 overflow-hidden shadow-sm">
                            <div className="max-h-[500px] overflow-y-auto">
                                <table className="w-full text-left whitespace-nowrap">
                                    <thead className="text-[9px] font-black uppercase text-gray-400 bg-gray-50 sticky top-0 z-10 border-b border-gray-100">
                                        <tr>
                                            <th className="px-5 py-3">Client</th>
                                            <th className="px-5 py-3">Trade Category</th>
                                            <th className="px-5 py-3 text-right">Amount</th>
                                            <th className="px-5 py-3 text-center">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100 text-sm">
                                        {commissions.length === 0 ? (
                                            <tr><td colSpan={4} className="text-center text-gray-400 text-xs py-10">No commissions found for {selectedCountry}.</td></tr>
                                        ) : (
                                            commissions.map((c, i) => (
                                                <tr key={i} className="hover:bg-gray-50 transition">
                                                    <td className="px-5 py-3">
                                                        <p className="font-bold text-gray-800 uppercase">{c.passport_list?.name}</p>
                                                        <p className="text-[10px] text-gray-500 font-mono mt-0.5">{c.passport_list?.passport_no}</p>
                                                    </td>
                                                    <td className="px-5 py-3">
                                                        <span className="text-[10px] font-bold uppercase tracking-wide text-blue-600 bg-blue-50 px-2 py-1 rounded inline-block">{c.passport_list?.category || "N/A"}</span>
                                                    </td>
                                                    <td className="px-5 py-3 font-bold text-gray-700 text-right">{c.amount} ৳</td>
                                                    <td className="px-5 py-3 text-center">
                                                        {c.is_paid_to_staff ? (
                                                            <span className="text-[10px] font-black text-gray-500 bg-gray-100 px-2 py-1 rounded">PAID OUT</span>
                                                        ) : c.status === 'LOCKED' ? (
                                                            <span className="text-[10px] font-black text-gray-500 bg-gray-100 px-2 py-1 rounded inline-flex items-center justify-center gap-1"><Lock size={10}/> LOCKED</span>
                                                        ) : (
                                                            <span className="text-[10px] font-black text-green-600 bg-green-50 px-2 py-1 rounded inline-flex items-center justify-center gap-1"><Unlock size={10}/> UNLOCKED</span>
                                                        )}
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {/* Mobile Card View for Commissions */}
                        <div className="md:hidden space-y-3">
                            {commissions.length === 0 ? (
                                <div className="text-center text-gray-400 text-xs py-10 bg-white rounded-2xl border">No commissions found.</div>
                            ) : (
                                commissions.map((c, i) => (
                                    <div key={i} className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm relative">
                                        <div className="flex justify-between items-start mb-2">
                                            <div>
                                                <h4 className="font-black text-gray-800 uppercase text-sm">{c.passport_list?.name}</h4>
                                                <p className="text-[10px] text-gray-400 font-mono mt-0.5">{c.passport_list?.passport_no}</p>
                                            </div>
                                            <span className="font-black text-lg text-gray-800">{c.amount} ৳</span>
                                        </div>
                                        <div className="flex flex-wrap gap-2 mb-3">
                                            <span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-2 py-1 rounded uppercase flex items-center gap-1"><Briefcase size={10}/> {c.passport_list?.category || "N/A"}</span>
                                        </div>
                                        <div className="border-t pt-3 flex justify-between items-center">
                                            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Status</span>
                                            {c.is_paid_to_staff ? (
                                                <span className="text-[10px] font-black text-gray-400 bg-gray-100 px-2 py-1 rounded">PAID OUT</span>
                                            ) : c.status === 'LOCKED' ? (
                                                <span className="flex items-center gap-1 text-[10px] font-black text-gray-400 bg-gray-100 px-2 py-1 rounded"><Lock size={10}/> LOCKED</span>
                                            ) : (
                                                <span className="flex items-center gap-1 text-[10px] font-black text-green-600 bg-green-50 px-2 py-1 rounded"><Unlock size={10}/> UNLOCKED</span>
                                            )}
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>

                    {/* ---------------- TRANSACTION HISTORY ---------------- */}
                    <div className="space-y-4 order-1 lg:order-2">
                        <h3 className="font-black text-gray-700 uppercase">Advance & Payments</h3>
                        
                        {/* Desktop Table View for Transactions */}
                        <div className="hidden md:block bg-white rounded-3xl border border-gray-200 overflow-hidden shadow-sm">
                            <div className="max-h-[500px] overflow-y-auto">
                                <table className="w-full text-left whitespace-nowrap">
                                    <thead className="text-[9px] font-black uppercase text-gray-400 bg-gray-50 sticky top-0 z-10 border-b border-gray-100">
                                        <tr>
                                            <th className="px-4 py-3">Date</th>
                                            <th className="px-4 py-3">Details</th>
                                            <th className="px-4 py-3 text-right">Amount</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100 text-sm">
                                        {transactions.length === 0 ? (
                                            <tr><td colSpan={3} className="text-center text-gray-400 text-xs py-10">No transactions yet.</td></tr>
                                        ) : (
                                            transactions.map((t, i) => (
                                                <tr key={i} className="hover:bg-gray-50 transition">
                                                    <td className="px-4 py-3 text-[10px] font-bold text-gray-500 whitespace-nowrap flex items-center gap-1"><Calendar size={12}/> {t.date}</td>
                                                    <td className="px-4 py-3">
                                                        <span className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded inline-block mb-1 ${t.type === 'ADVANCE' ? 'bg-red-50 text-red-500' : t.type === 'ADJUSTMENT' ? 'bg-blue-50 text-blue-600' : 'bg-green-50 text-green-600'}`}>{t.type}</span>
                                                        <p className="text-[10px] text-gray-500 max-w-xs whitespace-normal break-words" title={t.note || "No details"}>{t.note || "No details"}</p>
                                                    </td>
                                                    <td className="px-4 py-3 text-right font-bold text-gray-800">{t.amount} ৳</td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {/* Mobile Card View for Transactions */}
                        <div className="md:hidden space-y-3">
                             {transactions.length === 0 ? <div className="text-center text-gray-400 text-xs py-10 bg-white rounded-2xl border border-gray-100 shadow-sm">No transactions yet.</div> : (
                                 transactions.map((t, i) => (
                                     <div key={i} className="flex justify-between items-start p-4 bg-white rounded-2xl border border-gray-100 shadow-sm relative">
                                         <div className="pr-2 flex-1">
                                             <p className={`text-[10px] font-black uppercase inline-block px-1.5 py-0.5 rounded mb-1 ${t.type === 'ADVANCE' ? 'bg-red-50 text-red-500' : t.type === 'ADJUSTMENT' ? 'bg-blue-50 text-blue-600' : 'bg-green-50 text-green-600'}`}>{t.type}</p>
                                             <p className="text-[10px] font-bold text-gray-400 flex items-center gap-1"><Calendar size={10}/> {t.date}</p>
                                             <p className="text-[11px] text-gray-600 mt-2 leading-snug break-words">"{t.note || "No details"}"</p>
                                         </div>
                                         <span className="font-bold text-gray-800 text-sm whitespace-nowrap mt-1">{t.amount} ৳</span>
                                     </div>
                                 ))
                             )}
                        </div>
                    </div>
                </div>
            </div>
        )}
      </div>

      {/* ================= TRANSACTION MODAL ================= */}
      {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-sm">
              <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl p-6 animate-in zoom-in max-h-[90vh] overflow-y-auto">
                  <h3 className="font-black text-lg mb-4">New Transaction <span className="text-blue-600 text-sm">({selectedCountry})</span></h3>
                  <div className="space-y-4">
                      <div>
                          <label className="text-xs font-bold text-gray-400 uppercase">Select Staff</label>
                          <select 
                            value={targetStaff} 
                            onChange={(e) => {
                                setTargetStaff(e.target.value); 
                                if(trxType === 'COMMISSION') fetchPayableCommissions(e.target.value);
                            }} 
                            className="w-full border p-3 rounded-xl font-bold text-sm mt-1 outline-none focus:ring-2 focus:ring-black cursor-pointer bg-gray-50 hover:bg-white transition"
                          >
                              <option value="">Choose Staff...</option>
                              {staffSummary.map((s,i) => <option key={i} value={s.name}>{s.name}</option>)}
                          </select>
                      </div>
                      
                      <div className="grid grid-cols-3 gap-2">
                        <button 
                            onClick={() => {setTrxType("ADVANCE"); setTrxAmount("");}} 
                            className={`py-3 text-[10px] font-black rounded-xl border ${trxType==='ADVANCE'?'bg-red-500 text-white':'bg-white'}`}>
                            ADVANCE
                        </button>
                        <button 
                            onClick={() => {setTrxType("COMMISSION"); setTrxAmount(""); if(targetStaff) fetchPayableCommissions(targetStaff);}} 
                            className={`py-3 text-[10px] font-black rounded-xl border ${trxType==='COMMISSION'?'bg-green-600 text-white':'bg-white'}`}>
                            PAY CASH
                        </button>
                        <button 
                            onClick={() => {setTrxType("ADJUSTMENT"); setTrxAmount("");}} 
                            className={`py-3 text-[10px] font-black rounded-xl border ${trxType==='ADJUSTMENT'?'bg-blue-600 text-white':'bg-white'}`}>
                            ADJUST
                        </button>
                    </div>

                      {trxType === 'COMMISSION' ? (
                          <div className="bg-gray-50 border border-gray-200 rounded-xl p-4">
                              <label className="text-xs font-bold text-gray-500 uppercase mb-2 block">Select Unpaid Unlocked Passports</label>
                              {targetStaff ? (
                                  payableCommissions.length === 0 ? (
                                      <p className="text-sm text-red-500 font-bold text-center py-4">No unlocked commissions available in {selectedCountry}.</p>
                                  ) : (
                                      <div className="space-y-2 max-h-40 overflow-y-auto pr-1 scrollbar-hide">
                                          {payableCommissions.map(comm => (
                                              <div key={comm.id} onClick={() => toggleCommissionSelect(comm.id, comm.amount)} className={`p-3 rounded-lg border cursor-pointer flex justify-between items-center transition-all ${selectedCommIds.includes(comm.id) ? 'bg-green-50 border-green-300' : 'bg-white border-gray-200 hover:bg-gray-50'}`}>
                                                  <div className="flex items-center gap-3">
                                                      <div className={`w-5 h-5 rounded border flex items-center justify-center transition-colors ${selectedCommIds.includes(comm.id) ? 'bg-green-600 border-green-600' : 'border-gray-300 bg-white'}`}>
                                                          {selectedCommIds.includes(comm.id) && <CheckSquare size={14} className="text-white"/>}
                                                      </div>
                                                      <div>
                                                          <p className="font-bold text-xs uppercase text-gray-800">{comm.passport_list?.name}</p>
                                                          <p className="text-[10px] text-gray-500 font-mono">{comm.passport_list?.passport_no}</p>
                                                      </div>
                                                  </div>
                                                  <span className="font-black text-sm text-gray-800">{comm.amount} ৳</span>
                                              </div>
                                          ))}
                                      </div>
                                  )
                              ) : (
                                  <p className="text-xs text-gray-400 text-center py-2">Select a staff first to view list.</p>
                              )}
                          </div>
                      ) : null}

                      <div>
                          <label className="text-xs font-bold text-gray-400 uppercase">Total Amount</label>
                          <input 
                            type="number" 
                            value={trxAmount} 
                            onChange={(e) => setTrxAmount(e.target.value)} 
                            readOnly={trxType === 'COMMISSION'}
                            className={`w-full border p-3 rounded-xl font-black text-lg mt-1 outline-none focus:ring-2 focus:ring-black transition ${trxType === 'COMMISSION' ? 'bg-gray-100 text-gray-500 cursor-not-allowed' : 'bg-white text-gray-800'}`} 
                            placeholder="0.00 ৳"
                          />
                      </div>
                      <div>
                          <label className="text-xs font-bold text-gray-400 uppercase">Note / Reason</label>
                          <input type="text" value={trxNote} onChange={(e) => setTrxNote(e.target.value)} className="w-full border p-3 rounded-xl text-sm font-medium mt-1 outline-none focus:ring-2 focus:ring-black bg-gray-50 hover:bg-white transition" placeholder="Optional details..."/>
                      </div>

                      <div className="pt-2">
                          <button onClick={handleTransaction} className="w-full bg-black hover:bg-gray-800 text-white py-4 rounded-xl font-black uppercase tracking-widest shadow-lg active:scale-95 transition-all">Confirm Transaction</button>
                          <button onClick={() => setIsModalOpen(false)} className="w-full text-gray-400 py-4 text-xs font-bold hover:text-black transition">Cancel</button>
                      </div>
                  </div>
              </div>
          </div>
      )}
    </div>
  );
}