"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { Users, Wallet, CheckCircle, Clock, Search, ArrowRightCircle, DollarSign } from "lucide-react";
import { logActivity } from "@/lib/activityLogger";

export default function ReferralTrackerPage() {
  const [activeTab, setActiveTab] = useState("tracker");
  const [trackers, setTrackers] = useState<any[]>([]);
  const [wallets, setWallets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // === NEW: Settlement Modal State ===
  const [isSettleModalOpen, setIsSettleModalOpen] = useState(false);
  const [selectedWalletUser, setSelectedWalletUser] = useState<any>(null);
  const [settleType, setSettleType] = useState<"CASH_OUT" | "ADJUST_TO_PASSPORT">("CASH_OUT");
  const [settleAmount, setSettleAmount] = useState<string>("");
  const [targetPassportSearch, setTargetPassportSearch] = useState("");
  const [targetPassports, setTargetPassports] = useState<any[]>([]);
  const [selectedTargetPassport, setSelectedTargetPassport] = useState<any>(null);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    
    // 1. Fetch Referees
    const { data: referees } = await supabase
      .from('passport_list')
      .select('id, name, passport_no, paid, referred_by, referral_discount_applied')
      .not('referred_by', 'is', null)
      .order('id', { ascending: false });

    // 2. Fetch Referrers & Wallet Holders
    const { data: referrers } = await supabase
      .from('passport_list')
      .select('id, name, passport_no, wallet_balance, staff')
      .or('wallet_balance.gt.0, id.in.(' + (referees?.map(r => r.referred_by).join(',') || '0') + ')');

    if (referees && referrers) {
      // Map Tracker Data
      const trackerData = referees.map(referee => {
        const referrer = referrers.find(r => r.id === referee.referred_by);
        return {
          ...referee,
          referrer_name: referrer?.name || "Unknown",
          referrer_passport: referrer?.passport_no || "",
          referrer_staff: referrer?.staff || ""
        };
      });
      setTrackers(trackerData);

      // Map Wallet Data (Only > 0)
      const walletData = referrers.filter(r => parseFloat(r.wallet_balance) > 0);
      setWallets(walletData);
    }
    setLoading(false);
  };

  // === NEW: Settlement Functions ===
  const openSettleModal = (user: any) => {
    setSelectedWalletUser(user);
    setSettleAmount(user.wallet_balance); // Default to full amount
    setSettleType("CASH_OUT");
    setSelectedTargetPassport(null);
    setTargetPassportSearch("");
    setIsSettleModalOpen(true);
  };

  const searchTargetPassport = async (term: string) => {
    setTargetPassportSearch(term);
    if (term.length > 2) {
        const { data } = await supabase.from('passport_list')
            .select('id, name, passport_no, due, amount')
            .or(`name.ilike.%${term}%,passport_no.ilike.%${term}%`)
            .limit(5);
        setTargetPassports(data || []);
    } else {
        setTargetPassports([]);
    }
  };

  const handleSettleSubmit = async () => {
    if (!selectedWalletUser || !settleAmount) return;

    const amount = parseFloat(settleAmount);
    const currentBalance = parseFloat(selectedWalletUser.wallet_balance);

    if (amount <= 0 || amount > currentBalance) {
        alert("Invalid Amount! Cannot exceed wallet balance.");
        return;
    }

    if (settleType === "ADJUST_TO_PASSPORT" && !selectedTargetPassport) {
        alert("Please select a target passport to transfer balance.");
        return;
    }

    const confirmMsg = settleType === "CASH_OUT" 
        ? `Are you sure you want to CASH OUT ${amount} ৳ for ${selectedWalletUser.name}?`
        : `Are you sure you want to TRANSFER ${amount} ৳ from ${selectedWalletUser.name} to ${selectedTargetPassport?.name}?`;

    if (!window.confirm(confirmMsg)) return;

    // 1. Deduct from Wallet
    const newWalletBalance = currentBalance - amount;
    await supabase.from('passport_list').update({ wallet_balance: newWalletBalance }).eq('id', selectedWalletUser.id);

    // 2. Process Action
    if (settleType === "CASH_OUT") {
        await logActivity('WALLET', 'Cash Out', `Cashed out ${amount} ৳ from wallet of ${selectedWalletUser.name}`);
    } else {
        // Add to target passport (Reduce Due, Increase Paid)
        // Note: We are strictly adjusting Due here.
        const targetNewPaid = (selectedTargetPassport.paid || 0) + amount; // Assuming paid logic exists or just reducing due
        const targetNewDue = parseFloat(selectedTargetPassport.due) - amount;
        
        // We update amount/due. Usually we update 'paid' too if trackable, but mainly Due matters.
        // Let's assume we reduce Due directly.
        await supabase.from('passport_list').update({ due: targetNewDue }).eq('id', selectedTargetPassport.id);
        
        await logActivity('WALLET', 'Transfer', `Transferred ${amount} ৳ from wallet of ${selectedWalletUser.name} to ${selectedTargetPassport.name}`);
    }

    alert("Settlement Successful!");
    setIsSettleModalOpen(false);
    fetchData(); // Refresh data
  };

  return (
    <div className="w-full min-h-screen bg-gray-50 pb-20 font-sans">
      
      {/* Header */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-10 px-6 py-5">
        <div className="max-w-[1400px] mx-auto flex flex-col md:flex-row justify-between items-center gap-5">
          <div>
            <p className="text-green-600 text-[10px] uppercase font-black tracking-widest leading-none mb-1.5 flex items-center gap-1">
                <Users size={12}/> Double-Sided Referral
            </p>
            <h1 className="text-2xl md:text-3xl font-black text-black tracking-tight">Referral & Wallet System</h1>
          </div>
          
          <div className="flex bg-gray-100 p-1.5 rounded-xl border border-gray-200">
            <button 
              onClick={() => setActiveTab("tracker")}
              className={`px-6 py-2 rounded-lg text-sm font-bold transition-all ${activeTab === "tracker" ? "bg-white text-black shadow-sm" : "text-gray-500 hover:text-black"}`}
            >
              📊 Milestone Tracker
            </button>
            <button 
              onClick={() => setActiveTab("wallet")}
              className={`px-6 py-2 rounded-lg text-sm font-bold transition-all flex items-center gap-2 ${activeTab === "wallet" ? "bg-green-600 text-white shadow-sm" : "text-gray-500 hover:text-black"}`}
            >
              💳 Digital Wallets <span className="bg-white/20 px-2 py-0.5 rounded-full text-[10px]">{wallets.length}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-[1400px] mx-auto w-full px-4 mt-8">
        {loading ? (
          <div className="text-center py-20 text-gray-400 font-bold uppercase animate-pulse">Syncing Data...</div>
        ) : (
          <>
            {/* ===================== TAB 1: TRACKER ===================== */}
            {activeTab === "tracker" && (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                {trackers.length === 0 && <p className="col-span-3 text-center py-10 text-gray-400 font-bold">No referrals found in the system yet.</p>}
                
                {trackers.map((item, i) => {
                  const paid = parseFloat(item.paid || 0);
                  const target = 100000;
                  const progress = Math.min(100, (paid / target) * 100);
                  const isDone = item.referral_discount_applied;

                  return (
                    <div key={i} className={`bg-white rounded-2xl p-5 border shadow-sm relative overflow-hidden transition-all hover:shadow-md ${isDone ? 'border-green-200 bg-green-50/30' : 'border-gray-200'}`}>
                      {isDone && <div className="absolute top-0 right-0 bg-green-500 text-white text-[9px] font-black uppercase px-3 py-1 rounded-bl-xl shadow-sm flex items-center gap-1"><CheckCircle size={10}/> Discount Unlocked</div>}
                      
                      <div className="mb-4">
                        <p className="text-[10px] text-gray-400 font-black uppercase tracking-widest mb-1">🤝 Referrer (Gets Discount)</p>
                        <h3 className="text-lg font-black text-black leading-tight uppercase">{item.referrer_name}</h3>
                        <p className="text-xs text-blue-600 font-bold font-mono">PP: {item.referrer_passport} • Ref: {item.referrer_staff}</p>
                      </div>

                      <div className="border-t border-dashed border-gray-200 my-4"></div>

                      <div className="mb-5">
                        <p className="text-[10px] text-gray-400 font-black uppercase tracking-widest mb-1">🎁 Referee (Gets Free GAMCA)</p>
                        <h3 className="text-md font-bold text-gray-800 uppercase">{item.name}</h3>
                        <p className="text-xs text-gray-500 font-mono">PP: {item.passport_no}</p>
                      </div>

                      <div className="bg-gray-50 p-4 rounded-xl border border-gray-100">
                        <div className="flex justify-between items-end mb-2">
                          <span className="text-[10px] font-black uppercase text-gray-500">Payment Milestone</span>
                          <span className={`text-sm font-black ${isDone ? 'text-green-600' : 'text-blue-600'}`}>{paid.toLocaleString()} / 100,000 ৳</span>
                        </div>
                        <div className="h-2 w-full bg-gray-200 rounded-full overflow-hidden">
                          <div className={`h-full transition-all duration-1000 ${isDone ? 'bg-green-500' : 'bg-blue-500'}`} style={{ width: `${progress}%` }}></div>
                        </div>
                        {!isDone && paid < target && (
                          <p className="text-[10px] text-red-500 font-bold mt-2 flex items-center gap-1"><Clock size={10}/> Needs {(target - paid).toLocaleString()} ৳ more to unlock reward.</p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* ===================== TAB 2: DIGITAL WALLET ===================== */}
            {activeTab === "wallet" && (
              <div className="bg-white rounded-3xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="p-6 bg-green-50/50 border-b border-gray-200 flex justify-between items-center">
                  <div>
                    <h2 className="text-lg font-black text-gray-800">Available Wallet Balances</h2>
                    <p className="text-xs text-gray-500 font-medium">Excess discount money stored for future use or cash out.</p>
                  </div>
                  <div className="bg-green-100 text-green-800 px-4 py-2 rounded-xl border border-green-200 font-black">
                    Total In System: {wallets.reduce((sum, w) => sum + parseFloat(w.wallet_balance), 0).toLocaleString()} ৳
                  </div>
                </div>

                {wallets.length === 0 ? (
                  <div className="py-20 flex flex-col items-center justify-center text-gray-400">
                    <Wallet size={48} className="mb-4 opacity-50"/>
                    <p className="font-bold">No active wallets with positive balance.</p>
                  </div>
                ) : (
                  <table className="w-full text-left">
                    <thead className="bg-gray-50 text-[10px] font-black uppercase text-gray-400 tracking-widest border-b border-gray-100">
                      <tr>
                        <th className="px-6 py-4">Client Name & Passport</th>
                        <th className="px-6 py-4">Staff Reference</th>
                        <th className="px-6 py-4 text-right">Wallet Balance</th>
                        <th className="px-6 py-4 text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {wallets.map(w => (
                        <tr key={w.id} className="hover:bg-gray-50 transition">
                          <td className="px-6 py-4">
                            <p className="font-black text-sm uppercase text-gray-800">{w.name}</p>
                            <p className="text-xs font-mono text-gray-500">🛂 {w.passport_no}</p>
                          </td>
                          <td className="px-6 py-4">
                            <span className="bg-gray-100 px-2 py-1 rounded text-xs font-bold text-gray-600 uppercase">{w.staff}</span>
                          </td>
                          <td className="px-6 py-4 text-right">
                            <span className="text-lg font-black text-green-600 bg-green-50 px-3 py-1 rounded-lg">{parseFloat(w.wallet_balance).toLocaleString()} ৳</span>
                          </td>
                          <td className="px-6 py-4 text-center">
                            <button 
                                onClick={() => openSettleModal(w)}
                                className="bg-black hover:bg-gray-800 text-white text-xs font-bold px-4 py-2 rounded-lg transition-all shadow-sm active:scale-95"
                            >
                              Settle / Adjust File
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* ===================== SETTLE MODAL ===================== */}
      {isSettleModalOpen && selectedWalletUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in zoom-in duration-200">
            <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden">
                <div className="bg-gray-900 p-5 text-white flex justify-between items-center">
                    <div>
                        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Wallet Settlement</p>
                        <h3 className="text-lg font-bold">{selectedWalletUser.name}</h3>
                    </div>
                    <button onClick={() => setIsSettleModalOpen(false)} className="text-gray-400 hover:text-white">✕</button>
                </div>
                
                <div className="p-6 space-y-4">
                    <div className="bg-green-50 border border-green-200 p-4 rounded-xl text-center">
                        <p className="text-xs font-bold text-green-600 uppercase">Current Balance</p>
                        <p className="text-3xl font-black text-green-700">{parseFloat(selectedWalletUser.wallet_balance).toLocaleString()} ৳</p>
                    </div>

                    <div>
                        <label className="text-xs font-bold text-gray-500 uppercase mb-2 block">Action Type</label>
                        <div className="grid grid-cols-2 gap-3">
                            <button 
                                onClick={() => setSettleType("CASH_OUT")}
                                className={`p-3 rounded-xl border font-bold text-xs flex flex-col items-center gap-2 transition-all ${settleType === "CASH_OUT" ? "bg-black text-white border-black" : "bg-white text-gray-500 border-gray-200 hover:border-gray-400"}`}
                            >
                                <DollarSign size={20}/> Cash Out (Withdraw)
                            </button>
                            <button 
                                onClick={() => setSettleType("ADJUST_TO_PASSPORT")}
                                className={`p-3 rounded-xl border font-bold text-xs flex flex-col items-center gap-2 transition-all ${settleType === "ADJUST_TO_PASSPORT" ? "bg-blue-600 text-white border-blue-600" : "bg-white text-gray-500 border-gray-200 hover:border-gray-400"}`}
                            >
                                <ArrowRightCircle size={20}/> Transfer to Passport
                            </button>
                        </div>
                    </div>

                    {settleType === "ADJUST_TO_PASSPORT" && (
                        <div className="relative">
                            <label className="text-xs font-bold text-gray-500 uppercase mb-2 block">Search Target Passport (Receiver)</label>
                            <div className="relative">
                                <Search className="absolute left-3 top-3 text-gray-400" size={16}/>
                                <input 
                                    type="text" 
                                    placeholder="Name or Passport No..." 
                                    value={targetPassportSearch}
                                    onChange={(e) => searchTargetPassport(e.target.value)}
                                    className="w-full pl-10 pr-4 py-3 border rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500"
                                />
                            </div>
                            {/* Dropdown */}
                            {targetPassports.length > 0 && (
                                <div className="absolute w-full mt-1 bg-white border rounded-xl shadow-xl z-20 max-h-40 overflow-y-auto">
                                    {targetPassports.map(p => (
                                        <div key={p.id} onClick={() => {setSelectedTargetPassport(p); setTargetPassports([]); setTargetPassportSearch(`${p.name} (${p.passport_no})`)}} className="p-3 hover:bg-gray-50 cursor-pointer border-b text-sm">
                                            <p className="font-bold">{p.name}</p>
                                            <p className="text-xs text-gray-500">Due: {p.due} ৳</p>
                                        </div>
                                    ))}
                                </div>
                            )}
                            {selectedTargetPassport && (
                                <div className="mt-2 text-xs font-bold text-blue-600 bg-blue-50 p-2 rounded border border-blue-100">
                                    Selected: {selectedTargetPassport.name} (Current Due: {selectedTargetPassport.due} ৳)
                                </div>
                            )}
                        </div>
                    )}

                    <div>
                        <label className="text-xs font-bold text-gray-500 uppercase mb-2 block">Amount to Settle</label>
                        <input 
                            type="number" 
                            value={settleAmount}
                            onChange={(e) => setSettleAmount(e.target.value)}
                            max={selectedWalletUser.wallet_balance}
                            className="w-full p-3 border rounded-xl text-lg font-black outline-none focus:ring-2 focus:ring-black"
                        />
                    </div>

                    <button 
                        onClick={handleSettleSubmit}
                        className="w-full bg-green-600 hover:bg-green-700 text-white py-4 rounded-xl font-black uppercase tracking-widest shadow-lg active:scale-95 transition-all mt-4"
                    >
                        Confirm Transaction
                    </button>
                </div>
            </div>
        </div>
      )}

    </div>
  );
}