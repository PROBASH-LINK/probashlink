"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import toast, { Toaster } from "react-hot-toast";
import Swal from "sweetalert2";
import { useCountry } from "@/context/CountryContext";
import { DollarSign, Loader2, Search, Plus, CheckCircle2, Calculator, TrendingUp, PieChart, Lock, LockKeyhole, Calendar, Receipt, Trash2 } from "lucide-react";

// 🚀 CostModal ইম্পোর্ট করা হলো
import CostModal from "./CostModal";

const getCurrentMonthString = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export default function ExpensesAndProfitPage() {
  const router = useRouter();
  const { selectedCountry } = useCountry();

  const [loading, setLoading] = useState(true);
  const [passports, setPassports] = useState<any[]>([]);
  const [costsData, setCostsData] = useState<Record<number, any>>({});
  const [officeExpenses, setOfficeExpenses] = useState<any[]>([]); 
  
  const [activeTab, setActiveTab] = useState<"PASSPORTS" | "EXPENSES">("PASSPORTS"); 

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonthString()); 

  const [manualPp, setManualPp] = useState("");
  const [isAdding, setIsAdding] = useState(false);

  // Office Expense Form States
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().split('T')[0]);
  const [expenseAmount, setExpenseAmount] = useState("");
  const [expenseNote, setExpenseNote] = useState("");
  const [isAddingExpense, setIsAddingExpense] = useState(false);

  // Modal States
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedPassport, setSelectedPassport] = useState<any>(null);

  const monthOptions = useMemo(() => {
      const months = [];
      const currentYear = new Date().getFullYear();
      for (let y = currentYear - 1; y <= currentYear + 1; y++) {
          for (let m = 0; m < 12; m++) {
              const d = new Date(y, m, 1);
              const val = `${y}-${String(m + 1).padStart(2, '0')}`;
              const label = d.toLocaleString('en-US', { month: 'short', year: 'numeric' });
              months.push({ value: val, label });
          }
      }
      return months.reverse(); 
  }, []);

  const fetchFinanceData = useCallback(async () => {
    setLoading(true);
    const session = JSON.parse(localStorage.getItem("currentUser") || "{}");
    if (session?.role !== "Admin" && session?.username !== "Shahin") {
        router.replace("/management/dashboard");
        return;
    }

    const { data: ppData } = await supabase
      .from('passport_list')
      .select('id, name, passport_no, staff, amount, paid, due, status, country')
      .eq('country', selectedCountry)
      .eq('status', 'Delivered');

    if (ppData) setPassports(ppData);

    if (ppData && ppData.length > 0) {
        const ids = ppData.map(p => p.id);
        const { data: cData } = await supabase.from('passport_costs').select('*').in('passport_id', ids);
        
        if (cData) {
            const costMap: Record<number, any> = {};
            cData.forEach(c => costMap[c.passport_id] = c);
            setCostsData(costMap);
        }
    }

    const { data: expData } = await supabase
        .from('office_expenses')
        .select('*')
        .eq('country', selectedCountry)
        .order('expense_date', { ascending: false });
        
    if (expData) setOfficeExpenses(expData);

    setLoading(false);
  }, [selectedCountry, router]);

  useEffect(() => {
      fetchFinanceData();
  }, [fetchFinanceData]);

  const handleAddExpense = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!expenseAmount || !expenseNote) return toast.error("Please fill all fields!");
      
      setIsAddingExpense(true);
      const sessionUser = JSON.parse(localStorage.getItem("currentUser") || "{}");

      try {
          const { error } = await supabase.from('office_expenses').insert({
              expense_date: expenseDate,
              amount: parseFloat(expenseAmount),
              note: expenseNote,
              country: selectedCountry,
              added_by: sessionUser.name || "Admin"
          });
          if (error) throw error;
          toast.success("অফিস খরচ সফলভাবে যুক্ত হয়েছে!");
          setExpenseAmount("");
          setExpenseNote("");
          fetchFinanceData();
      } catch (err) { toast.error("Error adding expense!"); } 
      finally { setIsAddingExpense(false); }
  };

  const handleDeleteExpense = async (id: number) => {
      const confirm = await Swal.fire({
          title: 'খরচ মুছবেন?', text: "এই খরচটি ডিলিট করলে লাভের হিসাব পরিবর্তন হয়ে যাবে!",
          icon: 'warning', showCancelButton: true, confirmButtonColor: '#ef4444', confirmButtonText: 'হ্যাঁ, মুছুন'
      });
      if (confirm.isConfirmed) {
          try {
              await supabase.from('office_expenses').delete().eq('id', id);
              toast.success("খরচ মুছে ফেলা হয়েছে!");
              fetchFinanceData();
          } catch (err) { toast.error("Failed to delete!"); }
      }
  };

  const handleDeletePassport = async (id: number, name: string) => {
      const confirm = await Swal.fire({
          title: 'পাসপোর্ট ডিলেট করবেন?',
          text: `আপনি কি নিশ্চিত যে ${name} এর সম্পূর্ণ ডাটা মুছে ফেলতে চান? এটি আর ফিরিয়ে আনা যাবে না!`,
          icon: 'warning',
          showCancelButton: true,
          confirmButtonColor: '#ef4444',
          cancelButtonColor: '#6b7280',
          confirmButtonText: 'হ্যাঁ, ডিলেট করুন'
      });

      if (confirm.isConfirmed) {
          toast.loading("Deleting...", { id: "delete" });
          try {
              await supabase.from('passport_costs').delete().eq('passport_id', id);
              const { error } = await supabase.from('passport_list').delete().eq('id', id);
              
              if (error) {
                  await supabase.from('passport_list').update({ status: 'Visa Issued', is_pp_received: false }).eq('id', id);
                  toast.success("পাসপোর্টটি এই লিস্ট থেকে সরিয়ে দেওয়া হয়েছে!", { id: "delete" });
              } else {
                  toast.success("পাসপোর্ট সম্পূর্ণ ডিলেট করা হয়েছে!", { id: "delete" });
              }
              
              fetchFinanceData();
          } catch (err: any) {
              toast.error("ডিলেট করতে সমস্যা হয়েছে!", { id: "delete" });
          }
      }
  };

  const handleAddManualPassport = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!manualPp.trim()) return toast.error("পাসপোর্ট নাম্বার লিখুন!");

      setIsAdding(true);
      const ppNo = manualPp.trim().toUpperCase();

      try {
          const { data: ppData, error: ppError } = await supabase.from('passport_list').select('id, name, status').eq('passport_no', ppNo).eq('country', selectedCountry).maybeSingle();

          if (ppError) throw ppError;
          if (!ppData) { toast.error("এই পাসপোর্টটি পাওয়া যায়নি!"); setIsAdding(false); return; }
          if (ppData.status === 'Delivered') { toast.error("এটি ইতিমধ্যেই এই লিস্টে আছে!"); setIsAdding(false); setManualPp(""); return; }

          await supabase.from('passport_list').update({ status: 'Delivered', is_pp_received: true }).eq('id', ppData.id);
          toast.success(`${ppData.name} কে সফলভাবে অ্যাড করা হয়েছে!`);
          setManualPp(""); fetchFinanceData();
      } catch (error: any) { toast.error("সার্ভার এরর!"); } 
      finally { setIsAdding(false); }
  };

  const handleMarkAsFinal = async (id: number, name: string) => {
      const costRecord = costsData[id];
      if (!costRecord) return toast.error("হিসাব মার্ক করার আগে দয়া করে 'Setup Cost' সম্পূর্ণ করুন!");

      const confirm = await Swal.fire({
          title: 'হিসাব ফাইনাল করবেন?',
          text: `আপনি কি নিশ্চিত যে ${name} এর খরচের হিসাব ফাইনাল (Marked) করতে চান? একবার Marked হয়ে গেলে এই লাভ/খরচ আর পরিবর্তন করা যাবে না!`,
          icon: 'warning', showCancelButton: true, confirmButtonColor: '#059669', confirmButtonText: 'হ্যাঁ, Marked করুন'
      });

      if (confirm.isConfirmed) {
          toast.loading("Locking record...", { id: "lock" });
          try {
              await supabase.from('passport_costs').update({ is_locked: true }).eq('id', costRecord.id);
              toast.success("হিসাব সফলভাবে Marked (লক) করা হয়েছে!", { id: "lock" });
              setCostsData(prev => ({ ...prev, [id]: { ...prev[id], is_locked: true } }));
          } catch (err: any) { toast.error("মার্ক করতে সমস্যা হয়েছে!", { id: "lock" }); }
      }
  };

  const openCostModal = (passport: any) => {
      setSelectedPassport(passport);
      setIsModalOpen(true);
  };

  const filteredPassports = useMemo(() => {
      let result = [...passports];

      if (searchTerm) {
          const term = searchTerm.toLowerCase();
          result = result.filter(p => p.name?.toLowerCase().includes(term) || p.passport_no?.toLowerCase().includes(term));
      } else {
          if (selectedMonth !== "ALL") {
              result = result.filter(p => {
                  const costRecordDate = costsData[p.id]?.created_at;
                  if (costRecordDate) return costRecordDate.startsWith(selectedMonth);
                  return selectedMonth === getCurrentMonthString();
              });
          }
      }

      result.sort((a, b) => {
          const aLocked = costsData[a.id]?.is_locked ? 1 : 0;
          const bLocked = costsData[b.id]?.is_locked ? 1 : 0;
          if (aLocked !== bLocked) return aLocked - bLocked; 
          return b.id - a.id; 
      });

      return result;
  }, [passports, searchTerm, selectedMonth, costsData]);

  const filteredExpenses = useMemo(() => {
      let result = [...officeExpenses];
      if (selectedMonth !== "ALL" && !searchTerm) {
          result = result.filter(e => e.expense_date?.startsWith(selectedMonth));
      }
      return result;
  }, [officeExpenses, selectedMonth, searchTerm]);

  const summary = useMemo(() => {
      let totalPaid = 0;
      let totalGrossProfit = 0;
      let calculatedCount = 0;

      filteredPassports.forEach(p => {
          totalPaid += parseFloat(p.paid || "0");
          const cost = costsData[p.id];
          if (cost) {
              totalGrossProfit += parseFloat(cost.gross_profit || "0");
              calculatedCount++;
          }
      });

      const totalOfficeExpense = filteredExpenses.reduce((sum, e) => sum + parseFloat(e.amount || 0), 0);
      const totalNetProfit = totalGrossProfit - totalOfficeExpense;
      const averageProfit = calculatedCount > 0 ? Math.round(totalNetProfit / calculatedCount) : 0;

      return { totalPaid, totalOfficeExpense, totalNetProfit, averageProfit, calculatedCount };
  }, [filteredPassports, filteredExpenses, costsData]);

  return (
    <div className="w-full min-h-screen bg-gray-50 pb-20 font-sans relative">
      <Toaster position="top-center" />

      {/* Header */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-20 px-4 py-4 mb-6">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
            <div className="w-full md:w-auto">
                <p className="text-emerald-600 text-[10px] uppercase font-bold tracking-widest mb-1 flex items-center gap-1"><DollarSign size={12}/> Finance & Accounting</p>
                <h1 className="text-2xl font-black text-gray-800 flex items-center gap-2">
                    Profit & Expenses <span className="text-emerald-600 text-lg">({selectedCountry})</span>
                </h1>
            </div>
            
            <div className="flex flex-col sm:flex-row w-full md:w-auto gap-3">
                <div className="relative w-full sm:w-56">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                    <input 
                        type="text" placeholder="Global Search (PP or Name)..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} 
                        className={`w-full pl-9 pr-3 py-2.5 text-sm font-bold border rounded-xl outline-none focus:ring-2 transition-all ${searchTerm ? 'bg-white border-blue-400 ring-2 ring-blue-100' : 'bg-gray-50 border-gray-200 focus:ring-emerald-500'}`} 
                    />
                </div>

                <div className="relative w-full sm:w-48">
                    <Calendar className={`absolute left-3 top-1/2 -translate-y-1/2 ${searchTerm ? 'text-gray-400' : 'text-emerald-600'}`} size={16} />
                    <select
                        value={selectedMonth}
                        onChange={(e) => setSelectedMonth(e.target.value)}
                        disabled={!!searchTerm}
                        className={`w-full pl-9 pr-3 py-2.5 text-sm font-black border rounded-xl outline-none transition-all uppercase cursor-pointer shadow-sm ${searchTerm ? 'bg-gray-100 border-gray-200 text-gray-400 cursor-not-allowed' : 'border-emerald-200 focus:ring-2 focus:ring-emerald-500 bg-emerald-50 text-emerald-700'}`}
                    >
                        <option value="ALL">🗓️ ALL MONTHS</option>
                        {monthOptions.map(m => (
                            <option key={m.value} value={m.value}>{m.label}</option>
                        ))}
                    </select>
                </div>
            </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto w-full px-4">
        
        {/* Summary Cards Section */}
        {!loading && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 mb-6 animate-in fade-in slide-in-from-bottom-4">
                <div className="bg-blue-50 border border-blue-200 p-4 md:p-5 rounded-2xl shadow-sm relative overflow-hidden">
                    <DollarSign className="absolute -right-4 -top-4 text-blue-500 opacity-10 w-24 h-24" />
                    <p className="text-[9px] md:text-[10px] font-black text-blue-600 uppercase tracking-widest mb-1">Total Collection</p>
                    <h3 className="text-xl md:text-2xl font-black text-blue-800">{summary.totalPaid.toLocaleString()} ৳</h3>
                </div>

                <div className="bg-orange-50 border border-orange-200 p-4 md:p-5 rounded-2xl shadow-sm relative overflow-hidden">
                    <Receipt className="absolute -right-4 -top-4 text-orange-500 opacity-10 w-24 h-24" />
                    <p className="text-[9px] md:text-[10px] font-black text-orange-600 uppercase tracking-widest mb-1">Office Expenses</p>
                    <h3 className="text-xl md:text-2xl font-black text-orange-800">-{summary.totalOfficeExpense.toLocaleString()} ৳</h3>
                </div>
                
                <div className="bg-emerald-50 border border-emerald-200 p-4 md:p-5 rounded-2xl shadow-sm relative overflow-hidden">
                    <TrendingUp className="absolute -right-4 -top-4 text-emerald-500 opacity-10 w-24 h-24" />
                    <p className="text-[9px] md:text-[10px] font-black text-emerald-600 uppercase tracking-widest mb-1">Total Net Profit</p>
                    <h3 className="text-xl md:text-2xl font-black text-emerald-800">{summary.totalNetProfit.toLocaleString()} ৳</h3>
                </div>

                <div className="bg-purple-50 border border-purple-200 p-4 md:p-5 rounded-2xl shadow-sm relative overflow-hidden">
                    <PieChart className="absolute -right-4 -top-4 text-purple-500 opacity-10 w-24 h-24" />
                    <p className="text-[9px] md:text-[10px] font-black text-purple-600 uppercase tracking-widest mb-1">Avg Profit (Per PP)</p>
                    <h3 className="text-xl md:text-2xl font-black text-purple-800">{summary.averageProfit.toLocaleString()} ৳</h3>
                </div>
            </div>
        )}

        {/* TABS: Passports vs Office Expenses */}
        <div className="flex bg-gray-100 p-1.5 rounded-xl w-full md:w-max mb-6 flex-wrap sm:flex-nowrap">
            <button onClick={() => setActiveTab('PASSPORTS')} className={`flex-1 md:flex-none px-6 py-2.5 rounded-lg text-xs font-black uppercase tracking-widest transition-all ${activeTab === 'PASSPORTS' ? 'bg-white text-emerald-700 shadow-sm' : 'text-gray-500 hover:text-gray-800'}`}>
                🛂 Passports
            </button>
            <button onClick={() => setActiveTab('EXPENSES')} className={`flex-1 md:flex-none px-6 py-2.5 rounded-lg text-xs font-black uppercase tracking-widest transition-all ${activeTab === 'EXPENSES' ? 'bg-white text-orange-700 shadow-sm' : 'text-gray-500 hover:text-gray-800'}`}>
                🧾 Office Expenses
            </button>
        </div>

        {/* =========================================================================
            TAB 1: PASSPORTS LIST
        ========================================================================= */}
        {activeTab === 'PASSPORTS' && (
            loading ? (
                <div className="flex justify-center py-20"><Loader2 className="animate-spin text-emerald-600" size={40}/></div>
            ) : filteredPassports.length === 0 ? (
                <div className="text-center py-20 text-gray-400 font-bold uppercase tracking-widest text-sm bg-white rounded-[2rem] border border-dashed border-gray-200 shadow-sm">
                    {searchTerm ? "No passport found globally." : "No accounts data found for this month."}
                </div>
            ) : (
                <>
                    {/* 💻 DESKTOP VIEW */}
                    <div className="hidden md:block bg-white rounded-[2rem] shadow-sm border border-gray-200 overflow-hidden">
                        <table className="w-full text-left text-sm whitespace-nowrap">
                            <thead className="bg-gray-50 text-gray-500 font-black text-[10px] uppercase tracking-wider border-b border-gray-200">
                                <tr>
                                    <th className="px-6 py-4 text-center w-12">SL</th>
                                    <th className="px-6 py-4">Client Details</th>
                                    <th className="px-6 py-4">Staff</th>
                                    <th className="px-6 py-4 text-center">Paid Amount</th>
                                    <th className="px-6 py-4 text-center">Gross Profit</th>
                                    <th className="px-6 py-4 text-center w-56">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {filteredPassports.map((item, index) => {
                                    const costData = costsData[item.id];
                                    const isCalculated = !!costData;
                                    const isLocked = costData?.is_locked;
                                    const paidAmt = parseFloat(item.paid || "0");
                                    const monthStr = costData?.created_at ? new Date(costData.created_at).toLocaleString('en-US', { month: 'short', year: 'numeric' }) : new Date().toLocaleString('en-US', { month: 'short', year: 'numeric' });
                                    
                                    return (
                                    <tr key={item.id} className={`${isLocked ? 'bg-gray-50/50 opacity-80' : 'hover:bg-emerald-50/30'} transition-colors`}>
                                        <td className="px-6 py-4 text-center font-bold text-gray-400">{index + 1}</td>
                                        <td className="px-6 py-4">
                                            <div className="flex items-center gap-2">
                                                <p className={`font-black uppercase text-base ${isLocked ? 'text-gray-600' : 'text-gray-800'}`}>{item.name}</p>
                                                <span className="text-[8px] bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded font-black uppercase">📅 {monthStr}</span>
                                            </div>
                                            <p className="font-mono font-bold text-emerald-600 mt-0.5">🛂 {item.passport_no}</p>
                                        </td>
                                        <td className="px-6 py-4 font-bold text-gray-600">{item.staff}</td>
                                        
                                        <td className="px-6 py-4 text-center">
                                            <span className={`text-[11px] font-black px-3 py-1.5 rounded-lg border ${isLocked ? 'bg-gray-100 text-gray-500 border-gray-200' : 'text-blue-700 bg-blue-50 border-blue-200'}`}>
                                                {paidAmt.toLocaleString()} ৳
                                            </span>
                                        </td>

                                        <td className="px-6 py-4 text-center">
                                            {isCalculated ? (
                                                <span className={`text-sm font-black px-3 py-1.5 rounded-lg border ${costData.gross_profit >= 0 ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-red-50 text-red-700 border-red-200'}`}>
                                                    {costData.gross_profit > 0 ? '+' : ''}{costData.gross_profit.toLocaleString()} ৳
                                                </span>
                                            ) : (
                                                <span className="text-[10px] font-bold text-orange-500 bg-orange-50 border border-orange-200 px-2 py-1 rounded">Pending Setup</span>
                                            )}
                                        </td>

                                        <td className="px-6 py-4 text-center">
                                            <div className="flex items-center gap-2">
                                                <button 
                                                    onClick={() => openCostModal(item)} 
                                                    disabled={isLocked}
                                                    className={`flex-1 py-2.5 rounded-xl text-[10px] font-black uppercase transition-transform shadow-sm flex justify-center items-center gap-1.5 ${isLocked ? 'bg-gray-100 text-gray-400 border border-gray-200 cursor-not-allowed' : isCalculated ? 'bg-white border-2 border-emerald-500 text-emerald-600 hover:bg-emerald-50 active:scale-95' : 'bg-slate-900 hover:bg-black text-white active:scale-95'}`}
                                                >
                                                    {isLocked ? <><Lock size={14}/> Locked</> : <><Calculator size={14}/> {isCalculated ? 'Edit Costs' : 'Setup Cost'}</>}
                                                </button>
                                                
                                                {isCalculated && !isLocked && (
                                                    <button 
                                                        onClick={() => handleMarkAsFinal(item.id, item.name)} 
                                                        className="bg-indigo-50 hover:bg-indigo-100 text-indigo-600 border border-indigo-200 p-2.5 rounded-xl transition-colors flex items-center justify-center shadow-sm"
                                                        title="Mark as Final (Lock)"
                                                    >
                                                        <CheckCircle2 size={16} />
                                                    </button>
                                                )}
                                                {isLocked && (
                                                    <button 
                                                        disabled
                                                        className="bg-green-100 text-green-700 border border-green-200 p-2.5 rounded-xl flex items-center justify-center shadow-sm cursor-not-allowed"
                                                    >
                                                        <LockKeyhole size={16} />
                                                    </button>
                                                )}
                                                <button 
                                                    onClick={() => handleDeletePassport(item.id, item.name)} 
                                                    className="bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 p-2.5 rounded-xl transition-colors flex items-center justify-center shadow-sm"
                                                    title="Delete Passport completely"
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                )})}
                            </tbody>
                        </table>
                    </div>

                    {/* 📱 MOBILE VIEW */}
                    <div className="md:hidden flex flex-col gap-4 animate-in fade-in duration-300">
                        {filteredPassports.map((item, index) => {
                            const costData = costsData[item.id];
                            const isCalculated = !!costData;
                            const isLocked = costData?.is_locked;
                            const paidAmt = parseFloat(item.paid || "0");
                            const monthStr = costData?.created_at ? new Date(costData.created_at).toLocaleString('en-US', { month: 'short', year: 'numeric' }) : new Date().toLocaleString('en-US', { month: 'short', year: 'numeric' });

                            return (
                            <div key={`mob-cost-${item.id}`} className={`bg-white p-5 rounded-3xl shadow-sm border ${isLocked ? 'border-gray-200 opacity-90' : 'border-emerald-100'} relative transition-colors`}>
                                <div className="flex justify-between items-start mb-4 border-b border-gray-100 pb-3">
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <span className="text-[10px] font-black bg-slate-800 text-white px-2 py-0.5 rounded align-middle">#{index + 1}</span>
                                            <span className={`font-black uppercase text-base leading-tight block mt-1 ${isLocked ? 'text-gray-600' : 'text-gray-900'}`}>{item.name}</span>
                                        </div>
                                        <div className="flex items-center gap-2 mt-1.5">
                                            <span className="font-mono font-bold text-emerald-700 text-xs bg-emerald-50 px-2 py-1 rounded border border-emerald-200 block whitespace-nowrap mt-1">
                                                {item.passport_no}
                                            </span>
                                            <span className="text-[9px] bg-blue-100 text-blue-700 px-1.5 py-1 rounded font-black uppercase">📅 {monthStr}</span>
                                        </div>
                                    </div>
                                </div>
                                
                                <div className="flex justify-between items-center bg-gray-50 p-3 rounded-xl border border-gray-100 mb-4">
                                    <div>
                                        <p className="text-gray-400 text-[9px] uppercase font-bold mb-0.5">Paid Amount</p>
                                        <p className="font-black text-blue-700">{paidAmt.toLocaleString()} ৳</p>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-gray-400 text-[9px] uppercase font-bold mb-0.5">Gross Profit</p>
                                        {isCalculated ? (
                                            <p className={`font-black ${costData.gross_profit >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                                                {costData.gross_profit > 0 ? '+' : ''}{costData.gross_profit.toLocaleString()} ৳
                                            </p>
                                        ) : (
                                            <p className="text-[10px] font-bold text-orange-500 bg-orange-100 px-2 py-0.5 rounded inline-block">Pending</p>
                                        )}
                                    </div>
                                </div>
                                
                                <div className="flex items-center gap-2">
                                    <button 
                                        onClick={() => openCostModal(item)} 
                                        disabled={isLocked}
                                        className={`flex-1 py-3.5 rounded-xl text-xs font-black uppercase tracking-widest shadow-sm flex justify-center items-center gap-2 transition border-2 ${isLocked ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed' : isCalculated ? 'bg-white border-emerald-500 text-emerald-600 hover:bg-emerald-50 active:scale-95' : 'bg-slate-900 border-slate-900 text-white active:scale-95'}`}
                                    >
                                        {isLocked ? <><Lock size={16}/> Locked</> : <><Calculator size={16}/> {isCalculated ? 'Edit Costs' : 'Setup Cost'}</>}
                                    </button>

                                    {isCalculated && !isLocked && (
                                        <button 
                                            onClick={() => handleMarkAsFinal(item.id, item.name)} 
                                            className="bg-indigo-50 hover:bg-indigo-100 text-indigo-600 border border-indigo-200 p-3.5 rounded-xl transition-colors flex items-center justify-center shadow-sm"
                                            title="Mark as Final (Lock)"
                                        >
                                            <CheckCircle2 size={18} />
                                        </button>
                                    )}
                                    {isLocked && (
                                        <button 
                                            disabled
                                            className="bg-green-100 text-green-700 border border-green-200 p-3.5 rounded-xl flex items-center justify-center shadow-sm cursor-not-allowed"
                                        >
                                            <LockKeyhole size={18} />
                                        </button>
                                    )}
                                    <button 
                                        onClick={() => handleDeletePassport(item.id, item.name)} 
                                        className="bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 p-3.5 rounded-xl transition-colors flex items-center justify-center shadow-sm"
                                    >
                                        <Trash2 size={18} />
                                    </button>
                                </div>
                            </div>
                        )})}
                    </div>
                </>
            )
        )}

        {/* =========================================================================
            TAB 2: OFFICE EXPENSES
        ========================================================================= */}
        {activeTab === 'EXPENSES' && (
            <div className="animate-in fade-in slide-in-from-right-4 duration-300">
                
                <div className="bg-orange-50 border border-orange-200 p-6 rounded-[2rem] shadow-sm mb-6 flex flex-col md:flex-row gap-4 justify-between items-start md:items-center">
                    <div>
                        <h2 className="text-lg font-black text-orange-800 uppercase tracking-widest flex items-center gap-2"><Receipt size={18}/> Add Office Expense</h2>
                        <p className="text-[10px] font-bold text-orange-600 mt-1">Record miscellaneous office expenses for the selected month.</p>
                    </div>
                    
                    <form onSubmit={handleAddExpense} className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
                        <input 
                            type="date" 
                            required
                            value={expenseDate}
                            onChange={(e) => setExpenseDate(e.target.value)}
                            className="w-full sm:w-auto px-4 py-3 border border-orange-200 rounded-xl font-bold text-gray-700 outline-none focus:border-orange-500 bg-white"
                        />
                        <input 
                            type="text" 
                            required
                            placeholder="Expense Reason"
                            value={expenseNote}
                            onChange={(e) => setExpenseNote(e.target.value)}
                            className="w-full sm:w-auto px-4 py-3 border border-orange-200 rounded-xl font-bold text-gray-700 outline-none focus:border-orange-500 bg-white placeholder:font-medium"
                        />
                        <div className="relative w-full sm:w-32">
                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-orange-400 font-black">৳</span>
                            <input 
                                type="number" 
                                required
                                placeholder="Amount"
                                value={expenseAmount}
                                onChange={(e) => setExpenseAmount(e.target.value)}
                                className="w-full pl-8 pr-4 py-3 border border-orange-200 rounded-xl font-black text-orange-700 outline-none focus:border-orange-500 bg-white"
                            />
                        </div>
                        <button 
                            type="submit" 
                            disabled={isAddingExpense}
                            className="bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white px-6 py-3 rounded-xl font-black uppercase tracking-widest transition flex items-center justify-center gap-2 shadow-md w-full sm:w-auto"
                        >
                            {isAddingExpense ? <Loader2 size={16} className="animate-spin"/> : <Plus size={16}/>} Add
                        </button>
                    </form>
                </div>

                <div className="bg-white rounded-[2rem] shadow-sm border border-gray-200 overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm whitespace-nowrap min-w-[600px]">
                            <thead className="bg-gray-50 text-gray-500 font-black text-[10px] uppercase tracking-wider border-b border-gray-200">
                                <tr>
                                    <th className="px-6 py-4 w-12 text-center">SL</th>
                                    <th className="px-6 py-4 w-32">Date</th>
                                    <th className="px-6 py-4">Expense Details</th>
                                    <th className="px-6 py-4">Added By</th>
                                    <th className="px-6 py-4 text-right w-40">Amount</th>
                                    <th className="px-6 py-4 text-center w-20">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {filteredExpenses.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} className="text-center py-20 text-gray-400 font-bold uppercase tracking-widest text-sm">
                                            No office expenses recorded for this month.
                                        </td>
                                    </tr>
                                ) : (
                                    filteredExpenses.map((exp, index) => (
                                        <tr key={exp.id} className="hover:bg-orange-50/30 transition-colors">
                                            <td className="px-6 py-4 text-center font-bold text-gray-400">{index + 1}</td>
                                            <td className="px-6 py-4 font-bold text-gray-600">{new Date(exp.expense_date).toLocaleDateString('en-GB')}</td>
                                            <td className="px-6 py-4 font-black text-gray-800 whitespace-normal break-words">{exp.note}</td>
                                            <td className="px-6 py-4 text-xs font-bold text-gray-500">{exp.added_by}</td>
                                            <td className="px-6 py-4 text-right font-black text-orange-700 text-base">{parseFloat(exp.amount).toLocaleString()} ৳</td>
                                            <td className="px-6 py-4 text-center">
                                                <button 
                                                    onClick={() => handleDeleteExpense(exp.id)}
                                                    className="bg-red-50 hover:bg-red-100 text-red-600 p-2.5 rounded-xl transition shadow-sm"
                                                >
                                                    <Trash2 size={16}/>
                                                </button>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

            </div>
        )}

      </div>

      <CostModal 
          isOpen={isModalOpen} 
          onClose={() => setIsModalOpen(false)} 
          passport={selectedPassport} 
          existingCost={selectedPassport ? costsData[selectedPassport.id] : null} 
          selectedCountry={selectedCountry} 
          onSuccess={fetchFinanceData} 
      />
    </div>
  );
}