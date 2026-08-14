"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import toast, { Toaster } from "react-hot-toast";
import Swal from "sweetalert2";
import { 
  Loader2, 
  Search, 
  CheckCircle2, 
  Building, 
  User, 
  DollarSign, 
  Wallet, 
  Lock, 
  Trash2, 
  CalendarDays,
  Eye,
  X,
  CreditCard,
  TrendingUp
} from "lucide-react";

export default function KafalaServicesPage() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [requests, setRequests] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  
  // কস্ট এডিটিং স্টেট
  const [editingCostId, setEditingCostId] = useState<string | null>(null);
  const [tempCost, setTempCost] = useState("");

  // ভিউ মোডাল স্টেট
  const [viewingItem, setViewingItem] = useState<any>(null);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);

  const [currentUser, setCurrentUser] = useState<any>(null);

  // 🔄 ksa_customer_list থেকে Kafala Services ডাটা ফেচ করা
  const fetchRequests = useCallback(async () => {
    setLoading(true);
    const session = JSON.parse(localStorage.getItem("ksaUser") || localStorage.getItem("currentUser") || "{}");
    setCurrentUser(session);

    const { data, error } = await supabase
      .from('ksa_customer_list')
      .select('*')
      .eq('service_type', 'Kafala Services')
      .order('created_at', { ascending: false });

    if (!error && data) {
      setRequests(data.filter(r => r.is_hidden_kafala !== true));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  // 🔒 অ্যাডমিন চেক লজিক
  const isAdmin = useMemo(() => {
    const role = currentUser?.role?.toUpperCase();
    return role === "ADMIN" || role === "BRANCH MANAGER" || currentUser?.username === "admin" || currentUser?.username === "Shahin";
  }, [currentUser]);

  // 🔄 স্ট্যাটাস পরিবর্তন (Completed হলে লক হবে)
  const handleStatusChange = async (id: string, newStatus: string) => {
    if (newStatus === "Completed" && !isAdmin) {
      toast.error("শুধুমাত্র অ্যাডমিন ফাইল Completed করতে পারবেন!");
      return;
    }

    setRequests(prev => prev.map(r => r.id === id ? { ...r, status: newStatus } : r));
    const { error } = await supabase
      .from('ksa_customer_list')
      .update({ status: newStatus, updated_at: new Date().toISOString() })
      .eq('id', id);

    if (error) {
      toast.error("Failed to update status!");
    } else {
      toast.success(newStatus === "Completed" ? "File Completed & Locked 🔒" : `Status updated to ${newStatus}`);
    }
  };

  // 💰 Update Cost সেভ করা
  const handleCostSave = async (id: string) => {
    const costValue = parseFloat(tempCost || "0");
    setRequests(prev => prev.map(r => r.id === id ? { ...r, gov_fee: costValue } : r));
    
    setEditingCostId(null);
    setTempCost("");

    const { error } = await supabase
      .from('ksa_customer_list')
      .update({ 
        gov_fee: costValue, // gov_fee কলামেই Update Cost সেভ হচ্ছে
        updated_at: new Date().toISOString() 
      })
      .eq('id', id);

    if (error) toast.error("Failed to save cost!");
    else toast.success("Cost updated successfully!");
  };

  // 🚀 গ্লোবাল হাইড/রিমুভ লজিক
  const hideItem = async (id: string) => {
    const confirm = await Swal.fire({
      title: 'Remove Kafala Record?',
      text: "এটি পেজ থেকে রিমুভ হয়ে যাবে কিন্তু ডাটাবেজে সুরক্ষিত থাকবে!",
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#9ca3af',
      confirmButtonText: 'Yes, remove it!'
    });

    if (confirm.isConfirmed) {
      setRequests(prev => prev.filter(r => r.id !== id));
      const { error } = await supabase
        .from('ksa_customer_list')
        .update({ is_hidden_kafala: true })
        .eq('id', id);
      
      if (error) toast.error("Failed to remove!");
      else toast.success("Record removed from page!");
    }
  };

  // 🔍 সার্চ ও ফিল্টারিং
  const filteredRequests = useMemo(() => {
    let filtered = requests;

    if (statusFilter !== "All") {
      filtered = filtered.filter(r => (r.status || "Pending") === statusFilter);
    }

    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter(r => 
        r.customer_name?.toLowerCase().includes(term) || 
        r.passport_no?.toLowerCase().includes(term) ||
        r.iqama_or_cr?.toLowerCase().includes(term) ||
        r.custom_id?.toLowerCase().includes(term) ||
        r.assigned_staff?.toLowerCase().includes(term)
      );
    }

    return filtered;
  }, [requests, searchTerm, statusFilter]);

  // 📅 তারিখ অনুযায়ী গ্রুপিং
  const groupedRequests = useMemo(() => {
    const groups: Record<string, any[]> = {};
    filteredRequests.forEach(req => {
      const dateStr = req.created_at ? req.created_at.split('T')[0] : "N/A";
      if (!groups[dateStr]) groups[dateStr] = [];
      groups[dateStr].push(req);
    });

    return Object.keys(groups).sort((a, b) => {
      if (a === "N/A") return 1;
      if (b === "N/A") return -1;
      return new Date(b).getTime() - new Date(a).getTime();
    }).map(date => ({
      date,
      items: groups[date]
    }));
  }, [filteredRequests]);

  // 📊 সামারি ক্যালকুলেশন (Company Profit = Total Amount - Update Cost)
  const totalReceived = filteredRequests.reduce((sum, r) => sum + parseFloat(r.paid_amount || 0), 0);
  const totalCost = filteredRequests.reduce((sum, r) => sum + parseFloat(r.gov_fee || 0), 0);
  const totalPackageAmount = filteredRequests.reduce((sum, r) => sum + parseFloat(r.total_amount || 0), 0);
  const totalCompanyProfit = totalPackageAmount - totalCost;

  const getStatusColor = (status: string) => {
    switch(status) {
      case 'Completed': return 'bg-emerald-100 text-emerald-700 border-emerald-200';
      case 'Processing': return 'bg-blue-100 text-blue-700 border-blue-200';
      default: return 'bg-orange-100 text-orange-700 border-orange-200'; 
    }
  };

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-20 font-sans relative">
      <Toaster position="top-center" />

      {/* 🌟 Top Header */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-20 px-4 py-4 mb-6">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
          <div>
            <p className="text-indigo-600 text-[10px] uppercase font-black tracking-widest mb-1 flex items-center gap-1">
              <Building size={12}/> Kafala Management Desk
            </p>
            <h1 className="text-2xl font-black text-gray-800 flex items-center gap-2">
              Kafala Services <span className="text-indigo-600 text-lg">(Saudi Arabia)</span>
            </h1>
          </div>
          
          <div className="flex flex-col sm:flex-row w-full lg:w-auto gap-3">
            <div className="relative w-full sm:w-60">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
              <input 
                type="text" 
                placeholder="Search ID, Name, Iqama..." 
                value={searchTerm} 
                onChange={(e) => setSearchTerm(e.target.value)} 
                className="w-full pl-9 pr-3 py-2.5 text-sm font-bold border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 bg-gray-50 transition-all" 
              />
            </div>

            <div className="flex bg-gray-100 p-1.5 rounded-xl w-full sm:w-auto">
              <button onClick={() => setStatusFilter('All')} className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-bold transition-all ${statusFilter === 'All' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'}`}>All</button>
              <button onClick={() => setStatusFilter('Pending')} className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-bold transition-all ${statusFilter === 'Pending' ? 'bg-white text-orange-600 shadow-sm' : 'text-gray-500'}`}>Pending</button>
              <button onClick={() => setStatusFilter('Processing')} className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-bold transition-all ${statusFilter === 'Processing' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500'}`}>Processing</button>
              <button onClick={() => setStatusFilter('Completed')} className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-bold transition-all ${statusFilter === 'Completed' ? 'bg-white text-emerald-600 shadow-sm' : 'text-gray-500'}`}>Completed</button>
            </div>
          </div>
        </div>
      </div>

      {/* 📊 4 Top Financial Summary Cards */}
      <div className="max-w-7xl mx-auto w-full px-4 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
          
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-200 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Total Candidates</p>
              <h3 className="text-2xl font-black text-gray-800">{filteredRequests.length}</h3>
            </div>
            <div className="w-10 h-10 rounded-full bg-gray-50 flex items-center justify-center text-gray-500"><User size={20}/></div>
          </div>

          <div className="bg-white p-5 rounded-2xl shadow-sm border border-indigo-200 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold text-indigo-600 uppercase tracking-widest">Total Fee Received</p>
              <h3 className="text-2xl font-black text-indigo-700">{totalReceived.toLocaleString()} SAR</h3>
            </div>
            <div className="w-10 h-10 rounded-full bg-indigo-50 flex items-center justify-center text-indigo-600"><Wallet size={20}/></div>
          </div>

          <div className="bg-white p-5 rounded-2xl shadow-sm border border-orange-200 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold text-orange-500 uppercase tracking-widest">Total Cost</p>
              <h3 className="text-2xl font-black text-orange-700">{totalCost.toLocaleString()} SAR</h3>
            </div>
            <div className="w-10 h-10 rounded-full bg-orange-50 flex items-center justify-center text-orange-600"><DollarSign size={20}/></div>
          </div>

          <div className="bg-slate-900 p-5 rounded-2xl shadow-lg border border-slate-800 flex items-center justify-between relative overflow-hidden">
            <div className="absolute right-[-20px] top-[-20px] bg-emerald-500 w-24 h-24 rounded-full blur-3xl opacity-20"></div>
            <div className="relative z-10">
              <p className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest flex items-center gap-1">
                <TrendingUp size={12}/> Company Profit
              </p>
              <h3 className="text-2xl font-black text-white">{totalCompanyProfit.toLocaleString()} SAR</h3>
              <p className="text-[10px] text-gray-400 mt-0.5">Total: {totalPackageAmount.toLocaleString()} SAR</p>
            </div>
          </div>
        </div>

        {/* 📑 Data List */}
        {loading ? (
          <div className="flex flex-col items-center justify-center h-64 text-indigo-600">
            <Loader2 className="animate-spin mb-3" size={32} />
            <span className="text-xs font-bold uppercase tracking-widest">Loading Kafala Records...</span>
          </div>
        ) : groupedRequests.length === 0 ? (
          <div className="text-center py-20 bg-white rounded-[2rem] border border-dashed border-gray-300 text-gray-400 shadow-sm">
            <p className="font-bold uppercase tracking-widest text-sm">No Kafala Records Found.</p>
          </div>
        ) : (
          <div className="space-y-10">
            {groupedRequests.map((group) => (
              <div key={group.date}>
                {/* 📅 Date Header Pill */}
                <div className="flex items-center gap-3 mb-4 pl-1">
                  <span className="bg-indigo-100 text-indigo-700 border border-indigo-200 px-4 py-1.5 rounded-lg text-xs font-black uppercase tracking-widest flex items-center gap-2 shadow-sm">
                    <CalendarDays size={14}/> {group.date === "N/A" ? "No Date Provided" : new Date(group.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                  </span>
                  <span className="text-gray-400 font-bold text-xs uppercase tracking-widest bg-white border border-gray-200 px-2 py-1 rounded-md">{group.items.length} Records</span>
                </div>

                {/* 💻 Desktop Table View */}
                <div className="hidden md:block bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                  <table className="w-full text-left text-sm whitespace-nowrap">
                    <thead className="bg-gray-50 text-gray-500 font-black border-b border-gray-200 uppercase text-[10px] tracking-widest">
                      <tr>
                        <th className="px-6 py-4 w-10 text-center">SL</th>
                        <th className="px-6 py-4">Candidate & Staff</th>
                        <th className="px-6 py-4">Kafala Category</th>
                        <th className="px-6 py-4 text-center">Financials (SAR)</th>
                        <th className="px-6 py-4 text-center">Update Cost</th>
                        <th className="px-6 py-4 text-center">Progress Status</th>
                        <th className="px-6 py-4 text-center w-24">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {group.items.map((req, index) => {
                        const total = parseFloat(req.total_amount || 0);
                        const cost = parseFloat(req.gov_fee || 0);
                        const companyProfit = total - cost; // Total - Update Cost = Company Profit
                        const progress = req.status || "Pending";
                        const isLocked = progress === 'Completed';

                        return (
                          <tr key={req.id} className="hover:bg-indigo-50/30 transition duration-150">
                            <td className="px-6 py-4 text-center text-gray-400 font-mono font-bold text-xs">{index + 1}</td>
                            
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-[10px] font-black bg-indigo-100 text-indigo-900 px-2 py-0.5 rounded border border-indigo-200">
                                  {req.custom_id || `KSA-${req.id.slice(-3)}`}
                                </span>
                                <p className="font-black text-gray-800 uppercase">{req.customer_name}</p>
                              </div>
                              <p className="font-mono text-[10px] font-bold text-indigo-600 mt-1">🪪 IQ: {req.iqama_or_cr || "N/A"} {req.passport_no && `| 🛂 PP: ${req.passport_no}`}</p>
                              <p className="text-[9px] font-bold text-gray-500 uppercase mt-0.5 flex items-center gap-1"><User size={10}/> {req.assigned_staff || "Unassigned"}</p>
                            </td>
                            
                            <td className="px-6 py-4">
                              <span className="inline-block bg-indigo-50 text-indigo-800 border border-indigo-200 px-3 py-1.5 rounded-lg text-xs font-bold max-w-[220px] truncate" title={req.category_name}>
                                🏷️ {req.category_name}
                              </span>
                            </td>
                            
                            {/* Financials Column: Total, Cost, Company Profit */}
                            <td className="px-6 py-4 text-center">
                              <div className="flex flex-col items-center gap-0.5 text-[10px] font-black uppercase tracking-wide">
                                <span className="text-blue-600">Total: {total.toLocaleString()} SAR</span>
                                <span className="text-orange-600">Cost: {cost.toLocaleString()} SAR</span>
                                <span className={`border-t border-gray-200 pt-0.5 mt-0.5 w-28 text-center ${companyProfit >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                                  Profit: {companyProfit.toLocaleString()} SAR
                                </span>
                              </div>
                            </td>
                            
                            {/* Update Cost Column */}
                            <td className="px-6 py-4 text-center">
                              {isLocked ? (
                                <div className="flex items-center justify-center text-emerald-600 bg-emerald-50 px-3 py-1.5 rounded border border-emerald-200 text-[9px] font-black uppercase tracking-widest gap-1 w-24 mx-auto">
                                  <Lock size={12}/> Locked
                                </div>
                              ) : editingCostId === req.id ? (
                                <div className="flex items-center justify-center gap-1">
                                  <input 
                                    type="number" 
                                    value={tempCost} 
                                    onChange={(e) => setTempCost(e.target.value)} 
                                    className="w-20 px-2 py-1 border border-indigo-300 rounded outline-none text-xs font-bold focus:ring-2 focus:ring-indigo-500 text-center bg-indigo-50"
                                    placeholder="Cost..."
                                  />
                                  <button onClick={() => handleCostSave(req.id)} className="bg-emerald-500 hover:bg-emerald-600 text-white p-1 rounded shadow-sm transition"><CheckCircle2 size={16}/></button>
                                </div>
                              ) : (
                                <button 
                                  onClick={() => { setEditingCostId(req.id); setTempCost(req.gov_fee?.toString() || ""); }}
                                  className="text-[10px] font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded border border-indigo-200 transition shadow-sm uppercase w-24 mx-auto block"
                                >
                                  {cost > 0 ? `${cost} SAR` : 'Update Cost'}
                                </button>
                              )}
                            </td>
                            
                            {/* Progress Status (Only Admin can set Completed, locks automatically) */}
                            <td className="px-6 py-4 text-center">
                              <select 
                                value={progress}
                                disabled={isLocked}
                                onChange={(e) => handleStatusChange(req.id, e.target.value)}
                                className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest border outline-none shadow-sm transition-colors ${getStatusColor(progress)} ${isLocked ? 'cursor-not-allowed opacity-80' : 'cursor-pointer'}`}
                              >
                                <option value="Pending">Pending</option>
                                <option value="Processing">Processing</option>
                                {(isAdmin || progress === 'Completed') && (
                                  <option value="Completed">Completed</option>
                                )}
                              </select>
                            </td>

                            {/* Action Buttons */}
                            <td className="px-6 py-4 text-center">
                              <div className="flex items-center justify-center gap-1.5">
                                <button 
                                  onClick={() => { setViewingItem(req); setIsViewModalOpen(true); }}
                                  className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 p-2 rounded-lg transition shadow-sm border border-indigo-200" 
                                  title="View Details & Documents"
                                >
                                  <Eye size={15} />
                                </button>
                                
                                {isAdmin && (
                                  <button 
                                    onClick={() => hideItem(req.id)} 
                                    className="bg-red-50 hover:bg-red-100 text-red-500 p-2 rounded-lg transition shadow-sm border border-red-200" 
                                    title="Remove from page"
                                  >
                                    <Trash2 size={15} />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* 📱 Mobile Card View */}
                <div className="md:hidden flex flex-col gap-4">
                  {group.items.map((req, index) => {
                    const total = parseFloat(req.total_amount || 0);
                    const cost = parseFloat(req.gov_fee || 0);
                    const companyProfit = total - cost;
                    const progress = req.status || "Pending";
                    const isLocked = progress === 'Completed';

                    return (
                      <div key={req.id} className="bg-white p-5 rounded-2xl shadow-sm border border-gray-200 relative space-y-3">
                        
                        <div className="flex justify-between items-start border-b border-gray-100 pb-3">
                          <div>
                            <span className="text-[10px] font-black bg-slate-800 text-white px-2 py-0.5 rounded align-middle mr-2">#{index + 1}</span>
                            <span className="font-mono text-[10px] font-black bg-indigo-100 text-indigo-800 px-1.5 py-0.5 rounded mr-1">
                              {req.custom_id || `KSA-${req.id.slice(-3)}`}
                            </span>
                            <span className="font-black text-gray-800 uppercase text-sm align-middle">{req.customer_name}</span>
                            <p className="font-mono text-[10px] font-bold text-indigo-600 mt-1">🪪 IQ: {req.iqama_or_cr || "N/A"}</p>
                          </div>
                          <select 
                            value={progress}
                            disabled={isLocked}
                            onChange={(e) => handleStatusChange(req.id, e.target.value)}
                            className={`px-2 py-1 rounded text-[9px] font-black uppercase tracking-widest border outline-none ${getStatusColor(progress)} ${isLocked ? 'cursor-not-allowed opacity-80' : 'cursor-pointer'}`}
                          >
                            <option value="Pending">PENDING</option>
                            <option value="Processing">PROCESSING</option>
                            {(isAdmin || progress === 'Completed') && (
                              <option value="Completed">COMPLETED</option>
                            )}
                          </select>
                        </div>

                        <div>
                          <p className="text-[9px] text-gray-400 uppercase font-bold mb-1 flex items-center gap-1"><User size={10}/> Staff: {req.assigned_staff || "Unassigned"}</p>
                          <span className="inline-block mt-0.5 px-2.5 py-1 rounded text-[9px] font-black uppercase tracking-widest bg-indigo-50 text-indigo-700 border border-indigo-200">
                            🏷️ {req.category_name}
                          </span>
                        </div>

                        {/* Financial Box with Profit */}
                        <div className="flex justify-between items-center bg-gray-50 p-3 rounded-xl border border-gray-100">
                          <div className="flex flex-col text-[10px] font-black uppercase">
                            <span className="text-blue-600">Total: {total.toLocaleString()} SAR</span>
                            <span className="text-orange-600 mt-0.5">Cost: {cost.toLocaleString()} SAR</span>
                          </div>
                          <div className="text-right">
                            <p className="text-[9px] text-gray-400 font-bold uppercase mb-0.5">Company Profit</p>
                            <span className={`text-base font-black ${companyProfit >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                              {companyProfit.toLocaleString()} SAR
                            </span>
                          </div>
                        </div>

                        {/* Cost & Lock Actions */}
                        <div className="border-t border-dashed border-gray-200 pt-3 flex justify-between items-center">
                          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Update Cost:</p>
                          
                          <div className="flex items-center gap-2">
                            {isLocked ? (
                              <span className="text-[9px] font-black text-emerald-600 bg-emerald-50 px-2.5 py-1.5 rounded border border-emerald-200 uppercase tracking-widest flex items-center gap-1">
                                <Lock size={12}/> Locked
                              </span>
                            ) : editingCostId === req.id ? (
                              <div className="flex items-center gap-1">
                                <input 
                                  type="number" value={tempCost} onChange={(e) => setTempCost(e.target.value)} 
                                  className="w-24 px-2 py-1.5 border border-indigo-300 rounded outline-none text-xs font-bold text-center bg-indigo-50" placeholder="0"
                                />
                                <button onClick={() => handleCostSave(req.id)} className="bg-emerald-500 text-white p-1.5 rounded"><CheckCircle2 size={16}/></button>
                              </div>
                            ) : (
                              <button 
                                onClick={() => { setEditingCostId(req.id); setTempCost(req.gov_fee?.toString() || ""); }}
                                className="text-[10px] font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded border border-indigo-200 transition uppercase"
                              >
                                {cost > 0 ? `${cost} SAR` : 'Update Cost'}
                              </button>
                            )}

                            <button 
                              onClick={() => { setViewingItem(req); setIsViewModalOpen(true); }}
                              className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 p-2 rounded-lg transition shadow-sm border border-indigo-200"
                            >
                              <Eye size={15}/>
                            </button>
                            
                            {isAdmin && (
                              <button onClick={() => hideItem(req.id)} className="bg-red-50 hover:bg-red-100 text-red-500 p-2 rounded-lg transition shadow-sm ml-1">
                                <Trash2 size={15}/>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 👁️ View Modal (Documents & Full File Details) */}
      {isViewModalOpen && viewingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white w-full max-w-xl rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 max-h-[90vh] flex flex-col">
            <div className="bg-indigo-700 px-6 py-4 flex justify-between items-center text-white">
              <div>
                <span className="text-[10px] font-mono bg-white/20 text-white px-2 py-0.5 rounded font-bold">
                  {viewingItem.custom_id || "Kafala File"}
                </span>
                <h3 className="font-black text-lg uppercase mt-1">{viewingItem.customer_name}</h3>
              </div>
              <button onClick={() => setIsViewModalOpen(false)} className="p-1 rounded-full hover:bg-white/20 transition">
                <X size={22}/>
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto custom-scrollbar">
              <div className="grid grid-cols-2 gap-3 text-xs bg-gray-50 p-4 rounded-2xl border border-gray-100">
                <div><span className="text-gray-400 block font-bold">Iqama / CR:</span> <strong className="text-gray-900">{viewingItem.iqama_or_cr || "N/A"}</strong></div>
                <div><span className="text-gray-400 block font-bold">Passport No:</span> <strong className="text-gray-900">{viewingItem.passport_no || "N/A"}</strong></div>
                <div><span className="text-gray-400 block font-bold">Mobile Phone:</span> <strong className="text-gray-900">{viewingItem.customer_phone || "N/A"}</strong></div>
                <div><span className="text-gray-400 block font-bold">WhatsApp:</span> <strong className="text-emerald-700">{viewingItem.whatsapp || "N/A"}</strong></div>
                <div><span className="text-gray-400 block font-bold">Assigned Staff:</span> <strong className="text-blue-600">{viewingItem.assigned_staff || "N/A"}</strong></div>
                <div><span className="text-gray-400 block font-bold">Progress:</span> <strong className="text-indigo-600">{viewingItem.status || "Pending"}</strong></div>
                <div className="col-span-2"><span className="text-gray-400 block font-bold">Kafala Category:</span> <strong className="text-indigo-700">{viewingItem.category_name}</strong></div>
              </div>

              {/* Financial Box */}
              <div className="grid grid-cols-3 gap-2 text-center bg-indigo-50 border border-indigo-200 text-indigo-900 p-3.5 rounded-2xl">
                <div><span className="text-[9px] text-gray-500 font-bold block">Total Amount</span><strong className="text-sm">{viewingItem.total_amount || 0} SAR</strong></div>
                <div><span className="text-[9px] text-orange-600 font-bold block">Cost</span><strong className="text-sm text-orange-600">{viewingItem.gov_fee || 0} SAR</strong></div>
                <div><span className="text-[9px] text-emerald-700 font-bold block">Company Profit</span><strong className="text-sm text-emerald-600">{(Number(viewingItem.total_amount || 0) - Number(viewingItem.gov_fee || 0)).toLocaleString()} SAR</strong></div>
              </div>

              {/* Attached Documents Preview */}
              <div className="space-y-3 pt-2">
                <h4 className="text-xs font-black uppercase text-gray-600">Attached Documents</h4>
                <div className="grid grid-cols-2 gap-3">
                  <div className="border border-gray-200 rounded-xl p-3 text-center bg-gray-50">
                    <p className="text-[11px] font-bold text-gray-700 mb-2">Passport Copy</p>
                    {viewingItem.passport_copy_url ? (
                      <a href={viewingItem.passport_copy_url} target="_blank" rel="noreferrer" className="text-xs font-bold text-indigo-600 underline">
                        📄 View Passport
                      </a>
                    ) : (
                      <span className="text-[10px] text-gray-400">No Copy Uploaded</span>
                    )}
                  </div>

                  <div className="border border-gray-200 rounded-xl p-3 text-center bg-gray-50">
                    <p className="text-[11px] font-bold text-gray-700 mb-2">Iqama Copy</p>
                    {viewingItem.iqama_copy_url ? (
                      <a href={viewingItem.iqama_copy_url} target="_blank" rel="noreferrer" className="text-xs font-bold text-indigo-600 underline">
                        📄 View Iqama
                      </a>
                    ) : (
                      <span className="text-[10px] text-gray-400">No Copy Uploaded</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}