// ফাইল পাথ: src/app/management/dashboard/expenses/page.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activityLogger";
import { Loader2, DollarSign, TrendingDown, TrendingUp, Plus, X, Calendar, FileText, Briefcase, CheckCircle2, Wallet } from "lucide-react";
import toast, { Toaster } from "react-hot-toast";
import { useCountry } from "@/context/CountryContext"; // 🚀 ১. গ্লোবাল দেশ ইম্পোর্ট

// 🎯 Expense Categories Updated
const EXPENSE_CATEGORIES =[
  "Facebook Ads", "Office Rent", "Staff Salary", 
  "Food Cost", "Daily Expense", "Others Expense"
];

export default function ProfitAndLossDashboard() {
  const { selectedCountry } = useCountry(); // 🚀 ২. টগলে সিলেক্ট করা দেশ
  
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<any>(null);
  
  const[expenses, setExpenses] = useState<any[]>([]);
  const[fileProfits, setFileProfits] = useState<any[]>([]);
  
  const[totalCashCollection, setTotalCashCollection] = useState(0); 
  const[totalGrossProfit, setTotalGrossProfit] = useState(0);
  const [totalExpense, setTotalExpense] = useState(0);
  
  const[isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // 🎯 Form States for Office Expense
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [amount, setAmount] = useState("");
  const[note, setNote] = useState("");

  // 🎯 Filter State (বর্তমান মাসের ডিফল্ট)
  const currentMonthValue = new Date().toISOString().slice(0, 7); 
  const[selectedMonth, setSelectedMonth] = useState(currentMonthValue);

  useEffect(() => {
    const session = localStorage.getItem("currentUser");
    if (!session) {
      window.location.href = "/management/login";
      return;
    }
    const user = JSON.parse(session);
    // শুধু Admin এবং Shahin এই পেজ দেখতে পারবে
    if (user.role !== "Admin" && user.username !== "Shahin") {
        window.location.href = "/management/dashboard";
        return;
    }
    setCurrentUser(user);
    // 🚀 ইনিশিয়াল লোড
  },[]);

  // 🚀 ৩. Fetch Data Function (with Country Filter)
  const fetchDashboardData = useCallback(async (monthStr: string, countryFilter: string) => {
    setLoading(true);
    try {
        const startDate = `${monthStr}-01T00:00:00.000Z`;
        const nextMonth = new Date(new Date(startDate).setMonth(new Date(startDate).getMonth() + 1));
        const endDate = nextMonth.toISOString();

        // ==========================================
        // 💰 ১. Monthly Cash Collection (From Money Receipts)
        // ==========================================
        const { data: cashData } = await supabase
            .from('money_receipts')
            .select('amount')
            .gte('date', `${monthStr}-01`)
            .lte('date', `${monthStr}-31`)
            .eq('country', countryFilter); // 🚀 Filter 1
            
        const calcCash = cashData ? cashData.reduce((sum, item) => sum + parseFloat(item.amount || 0), 0) : 0;
        setTotalCashCollection(calcCash);

        // ==========================================
        // 📈 ২. Gross File Profit (Paid Amount - Total Cost)
        // ==========================================
        const { data: costsData } = await supabase
            .from('passport_costs')
            .select('*')
            .gte('updated_at', startDate)
            .lt('updated_at', endDate)
            .eq('country', countryFilter) // 🚀 Filter 2
            .order('updated_at', { ascending: false });

        let grossProfitSum = 0;
        const mergedProfits: any[] =[];

        if (costsData && costsData.length > 0) {
            const passportIds = costsData.map(c => c.passport_id);
            
            // 🚀 পাসপোর্ট টেবিল থেকে ক্যান্ডিডেটদের নাম, পাসপোর্ট নাম্বার, পেইড অ্যামাউন্ট এবং স্টাফ আনা
            const { data: passportsData } = await supabase
                .from('passport_list')
                .select('id, name, passport_no, amount, paid, status, staff') 
                .in('id', passportIds);

            const passportMap: any = {};
            if (passportsData) {
                passportsData.forEach(p => { passportMap[p.id] = p; });
            }

            costsData.forEach(cost => {
                const paidAmount = parseFloat(passportMap[cost.passport_id]?.paid || 0);
                const totalCost = parseFloat(cost.total_cost || 0);
                const fileStatus = passportMap[cost.passport_id]?.status || "Active";
                
                const fileProfit = paidAmount - totalCost;
                grossProfitSum += fileProfit;

                mergedProfits.push({
                    ...cost,
                    name: passportMap[cost.passport_id]?.name || "Unknown",
                    passport_no: passportMap[cost.passport_id]?.passport_no || "N/A",
                    staff: passportMap[cost.passport_id]?.staff || "N/A",
                    status: fileStatus,
                    paidAmount: paidAmount,
                    calculatedProfit: fileProfit
                });
            });
        }
        
        setFileProfits(mergedProfits);
        setTotalGrossProfit(grossProfitSum);

        // ==========================================
        // 💸 ৩. Office Expenses
        // ==========================================
        const { data: expenseData } = await supabase
            .from('expenses')
            .select('*')
            .gte('date', `${monthStr}-01`)
            .lte('date', `${monthStr}-31`)
            .eq('country', countryFilter) // 🚀 Filter 3
            .order('date', { ascending: false });

        if (expenseData) {
            setExpenses(expenseData);
            const calcExpense = expenseData.reduce((sum, item) => sum + parseFloat(item.amount || 0), 0);
            setTotalExpense(calcExpense);
        } else {
            setExpenses([]);
            setTotalExpense(0);
        }

    } catch (error) {
        console.error("Error fetching data", error);
    }
    setLoading(false);
  }, []);

  // 🚀 ৪. দেশ বা মাস পরিবর্তন হলে ডাটা রিফ্রেশ হবে
  useEffect(() => {
      fetchDashboardData(selectedMonth, selectedCountry);
  }, [selectedCountry, selectedMonth, fetchDashboardData]);

  const handleMonthChange = (e: any) => {
      setSelectedMonth(e.target.value);
  };

  const handleAddExpense = async (e: React.FormEvent) => {
      e.preventDefault();
      setSubmitting(true);
      
      const insertData = {
          date,
          category,
          amount: parseFloat(amount),
          note,
          added_by: currentUser?.name || "Admin",
          country: selectedCountry // 🚀 ৫. সেভ করার সময় দেশ সেভ হবে
      };

      const { error } = await supabase.from('expenses').insert([insertData]);

      if (!error) {
          toast.success(`Expense added for ${selectedCountry}!`);
          await logActivity('INSERT', 'Expense', `Added new expense: ${category} (${amount} ৳) in ${selectedCountry}`);
          
          setIsModalOpen(false);
          setAmount("");
          setNote("");
          fetchDashboardData(selectedMonth, selectedCountry);
      } else {
          toast.error("Failed to add expense.");
      }
      setSubmitting(false);
  };

  const handleDeleteExpense = async (id: number, amount: number, cat: string) => {
      if(!confirm("Are you sure you want to delete this expense record?")) return;

      const { error } = await supabase.from('expenses').delete().eq('id', id);
      if (!error) {
          toast.success("Expense deleted successfully!");
          await logActivity('DELETE', 'Expense', `Deleted expense: ${cat} (${amount} ৳) from ${selectedCountry}`);
          fetchDashboardData(selectedMonth, selectedCountry);
      }
  };

  if (loading && expenses.length === 0 && fileProfits.length === 0) {
      return <div className="h-screen flex items-center justify-center bg-gray-50"><Loader2 className="animate-spin text-blue-600" size={50}/></div>;
  }

  // 🎯 আসল নিট লাভ = (ফাইলের মোট লাভ) - (অফিস খরচ)
  const netProfit = totalGrossProfit - totalExpense;

  return (
    <div className="w-full flex flex-col min-h-screen bg-[#F0F2F5] pb-20 font-sans relative">
      <Toaster position="top-center" />

      {/* Header */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-20 px-4 py-4 mb-6">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
            <div>
                <p className="text-gray-400 text-[10px] uppercase font-bold tracking-widest mb-1">Financial Overview</p>
                <h1 className="text-2xl font-extrabold text-gray-800 flex items-center gap-2">
                    {/* 🚀 ৬. হেডারে দেশ শো করানো হলো */}
                    <Briefcase className="text-blue-600"/> Master P&L Dashboard <span className="text-blue-600 text-lg">({selectedCountry})</span>
                </h1>
            </div>
            
            <div className="flex items-center gap-3 w-full md:w-auto">
                <input 
                    type="month" 
                    value={selectedMonth}
                    onChange={handleMonthChange}
                    className="border border-gray-300 bg-gray-50 px-4 py-2 rounded-xl text-sm font-bold text-gray-700 outline-none focus:ring-2 focus:ring-blue-500 shadow-sm cursor-pointer"
                />
                <button 
                    onClick={() => setIsModalOpen(true)}
                    className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl text-sm font-bold shadow-lg transition flex items-center gap-2 active:scale-95 whitespace-nowrap"
                >
                    <Plus size={18} /> Add Expense
                </button>
            </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto w-full px-4">
          
          {/* ==========================================
              📊 4 SMART STATS CARDS
              ========================================== */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
              
              {/* 🎯 Cash Collection Card (Money Receipts) */}
              <div className="bg-white rounded-3xl p-5 border border-gray-100 shadow-sm relative overflow-hidden group hover:shadow-md transition-all">
                  <div className="flex items-center gap-3 mb-2">
                      <div className="bg-indigo-100 text-indigo-600 p-2 rounded-xl"><Wallet size={18}/></div>
                      <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Monthly Cash In</span>
                  </div>
                  <h2 className="text-3xl font-black text-indigo-700 mt-2">{totalCashCollection.toLocaleString()} <span className="text-sm text-gray-400">৳</span></h2>
                  <p className="text-[9px] text-gray-400 font-bold uppercase mt-2">Total Receipts Cut this Month</p>
              </div>

              {/* Total Gross Profit Card */}
              <div className="bg-white rounded-3xl p-5 border border-gray-100 shadow-sm relative overflow-hidden group hover:shadow-md transition-all">
                  <div className="flex items-center gap-3 mb-2">
                      <div className="bg-green-100 text-green-600 p-2 rounded-xl"><TrendingUp size={18}/></div>
                      <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">File Profit (WIP)</span>
                  </div>
                  <h2 className={`text-3xl font-black mt-2 ${totalGrossProfit < 0 ? 'text-red-500' : 'text-gray-800'}`}>
                    {totalGrossProfit.toLocaleString()} <span className="text-sm text-gray-400">৳</span>
                  </h2>
                  <p className="text-[9px] text-gray-400 font-bold uppercase mt-2">From {fileProfits.length} Updated Files</p>
              </div>

              {/* Total Expense Card */}
              <div className="bg-white rounded-3xl p-5 border border-gray-100 shadow-sm relative overflow-hidden group hover:shadow-md transition-all">
                  <div className="flex items-center gap-3 mb-2">
                      <div className="bg-red-100 text-red-600 p-2 rounded-xl"><TrendingDown size={18}/></div>
                      <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Office Expenses</span>
                  </div>
                  <h2 className="text-3xl font-black text-gray-800 mt-2">{totalExpense.toLocaleString()} <span className="text-sm text-gray-400">৳</span></h2>
                  <p className="text-[9px] text-gray-400 font-bold uppercase mt-2">Fixed Monthly Overheads</p>
              </div>

              {/* Net Profit Card */}
              <div className="bg-gradient-to-br from-slate-900 to-black rounded-3xl p-5 border border-slate-800 shadow-xl relative overflow-hidden group hover:shadow-2xl transition-all">
                  <div className="absolute -right-10 -top-10 w-32 h-32 bg-blue-600/20 rounded-full blur-2xl pointer-events-none"></div>
                  <div className="flex items-center gap-3 mb-2 relative z-10">
                      <div className="bg-blue-600/30 text-blue-400 p-2 rounded-xl border border-blue-500/50"><DollarSign size={18}/></div>
                      <span className="text-[10px] font-black text-blue-200 uppercase tracking-widest">Actual Net Profit</span>
                  </div>
                  <h2 className={`text-4xl font-black mt-2 tracking-tight relative z-10 ${netProfit < 0 ? 'text-red-400' : 'text-white'}`}>
                      {netProfit.toLocaleString()} <span className="text-base text-slate-500 font-normal">৳</span>
                  </h2>
                  <p className="text-[9px] text-slate-400 font-bold uppercase mt-2 relative z-10">File Profit - Office Expense</p>
              </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-10">
              {/* ==========================================
                  💰 TABLE 1: GROSS PROFIT BREAKDOWN
                  ========================================== */}
              <div className="bg-white rounded-3xl shadow-sm border border-gray-200 overflow-hidden w-full flex flex-col h-[500px]">
                  <div className="p-5 border-b border-gray-50 flex justify-between items-center bg-green-50/30 shrink-0">
                      <h2 className="text-xs font-black text-green-700 uppercase tracking-widest flex items-center gap-2"><FileText size={16}/> File Profitability (WIP)</h2>
                  </div>
                  <div className="overflow-y-auto flex-1 p-2">
                      <table className="w-full text-left text-sm whitespace-nowrap">
                          <thead className="bg-white text-gray-400 font-black border-b border-gray-100 text-[10px] uppercase tracking-widest sticky top-0 z-10">
                              <tr>
                                  <th className="px-4 py-3">Client Details</th>
                                  <th className="px-4 py-3">Staff Status</th> 
                                  <th className="px-4 py-3 text-right">Cash In vs Cost</th>
                                  <th className="px-4 py-3 text-right">Running Profit</th>
                              </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-50">
                              {fileProfits.length === 0 ? (
                                  <tr><td colSpan={4} className="p-10 text-center text-gray-400 font-black tracking-widest uppercase text-xs">No costing data recorded for this month.</td></tr>
                              ) : fileProfits.map((item, index) => {
                                  // 🎯 Status Badge Logic
                                  const isDelivered = item.status === 'Delivered';
                                  
                                  return (
                                  <tr key={index} className="hover:bg-green-50/30 transition duration-150">
                                      <td className="px-4 py-3">
                                          <p className="font-black text-gray-800 uppercase text-xs truncate max-w-[130px]">{item.name}</p>
                                          <p className="text-[10px] font-bold text-gray-500 mt-0.5 font-mono">🛂 {item.passport_no}</p>
                                      </td>

                                      <td className="px-4 py-3">
                                          <p className="font-black text-indigo-600 uppercase text-[10px] truncate max-w-[120px]">{item.staff}</p>
                                          <span className={`mt-1 inline-block text-[8px] font-bold px-1.5 py-0.5 rounded uppercase border ${isDelivered ? 'bg-green-100 text-green-700 border-green-200' : 'bg-yellow-100 text-yellow-700 border-yellow-200'}`}>
                                              {isDelivered ? '✅ Finished' : '⏳ Running'}
                                          </span>
                                      </td>

                                      <td className="px-4 py-3 text-right">
                                          <p className="text-xs font-bold text-blue-600">Paid: {item.paidAmount.toLocaleString()} ৳</p>
                                          <p className="text-[10px] text-red-500 font-bold mt-0.5">Cost: -{parseFloat(item.total_cost).toLocaleString()} ৳</p>
                                      </td>
                                      <td className="px-4 py-3 text-right">
                                          <span className={`text-sm font-black px-2 py-1 rounded-md border ${item.calculatedProfit >= 0 ? 'text-green-600 bg-green-50 border-green-100' : 'text-red-600 bg-red-50 border-red-100'}`}>
                                              {item.calculatedProfit > 0 ? '+' : ''}{item.calculatedProfit.toLocaleString()} ৳
                                          </span>
                                      </td>
                                  </tr>
                              )})}
                          </tbody>
                      </table>
                  </div>
              </div>

              {/* ==========================================
                  💸 TABLE 2: OFFICE EXPENSES
                  ========================================== */}
              <div className="bg-white rounded-3xl shadow-sm border border-gray-200 overflow-hidden w-full flex flex-col h-[500px]">
                  <div className="p-5 border-b border-gray-50 flex justify-between items-center bg-red-50/30 shrink-0">
                      <h2 className="text-xs font-black text-red-700 uppercase tracking-widest flex items-center gap-2"><TrendingDown size={16}/> Monthly Expenses</h2>
                  </div>
                  <div className="overflow-y-auto flex-1 p-2">
                      <table className="w-full text-left text-sm whitespace-nowrap">
                          <thead className="bg-white text-gray-400 font-black border-b border-gray-100 text-[10px] uppercase tracking-widest sticky top-0 z-10">
                              <tr>
                                  <th className="px-4 py-3">Date & Cat.</th>
                                  <th className="px-4 py-3 text-right">Amount</th>
                                  <th className="px-4 py-3 text-center">X</th>
                              </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-50">
                              {expenses.length === 0 ? (
                                  <tr><td colSpan={3} className="p-10 text-center text-gray-400 font-black tracking-widest uppercase text-xs">No expenses recorded in this month.</td></tr>
                              ) : expenses.map((item) => (
                                  <tr key={item.id} className="hover:bg-red-50/30 transition duration-150">
                                      <td className="px-4 py-3">
                                          <p className="font-black text-gray-800 uppercase text-[10px]">{item.category}</p>
                                          <p className="text-[9px] text-gray-400 font-bold mt-0.5">{item.date}</p>
                                      </td>
                                      <td className="px-4 py-3 text-right">
                                          <span className="text-sm font-black text-red-600">-{item.amount.toLocaleString()} ৳</span>
                                      </td>
                                      <td className="px-4 py-3 text-center">
                                          <button onClick={() => handleDeleteExpense(item.id, item.amount, item.category)} className="text-gray-400 hover:text-red-500 transition-colors">
                                              <X size={16}/>
                                          </button>
                                      </td>
                                  </tr>
                              ))}
                          </tbody>
                      </table>
                  </div>
              </div>
          </div>
      </div>

      {/* ==========================================
          🎯 ADD NEW EXPENSE MODAL
          ========================================== */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300">
                <div className="bg-slate-900 p-6 flex justify-between items-center text-white">
                    <h3 className="font-black text-sm uppercase tracking-widest flex items-center gap-2">
                        <TrendingDown size={18} className="text-red-400"/> Record Expense <span className="text-blue-400">({selectedCountry})</span>
                    </h3>
                    <button onClick={() => setIsModalOpen(false)} className="hover:text-red-400 transition"><X size={20}/></button>
                </div>
                <form onSubmit={handleAddExpense} className="p-6 md:p-8 space-y-5">
                    
                    <div className="space-y-1.5">
                        <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Expense Category *</label>
                        <select required value={category} onChange={(e) => setCategory(e.target.value)} className="w-full border-2 border-gray-100 p-3.5 rounded-2xl bg-gray-50 focus:bg-white font-bold text-gray-700 outline-none cursor-pointer transition text-sm">
                            {EXPENSE_CATEGORIES.map((c, i) => <option key={i} value={c}>{c}</option>)}
                        </select>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Amount (BDT) *</label>
                            <input required type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full border-2 border-gray-100 p-3.5 rounded-2xl outline-none focus:border-red-500 bg-gray-50 focus:bg-white transition font-black text-red-600 text-lg placeholder-gray-300" placeholder="0" />
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">Date *</label>
                            <input required type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full border-2 border-gray-100 p-3.5 rounded-2xl outline-none focus:border-blue-500 bg-gray-50 focus:bg-white transition font-bold text-gray-700 text-sm cursor-pointer" />
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Notes / Description</label>
                        <input type="text" value={note} onChange={(e) => setNote(e.target.value)} className="w-full border-2 border-gray-100 p-3.5 rounded-2xl outline-none focus:border-blue-500 bg-gray-50 focus:bg-white transition font-bold text-gray-700 text-sm" placeholder="Any specific details..." />
                    </div>

                    <button disabled={submitting} type="submit" className="w-full bg-red-600 text-white py-4 mt-2 rounded-2xl font-black shadow-lg shadow-red-200 hover:bg-red-700 transition uppercase tracking-widest text-xs active:scale-95 flex justify-center items-center gap-2 disabled:opacity-50">
                        {submitting ? <Loader2 className="animate-spin" size={18}/> : "SAVE EXPENSE"}
                    </button>
                </form>
            </div>
        </div>
      )}

    </div>
  );
}