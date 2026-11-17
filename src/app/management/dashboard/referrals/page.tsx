"use client";

import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { Users, Wallet, CheckCircle, Clock, Search, ArrowRightCircle, DollarSign } from "lucide-react";

type WalletHolder = {id: number; name: string; passport_no: string; wallet_balance: string | number; staff: string};
type ReferralTracker = {id: number; name: string; passport_no: string; paid: string | number; referred_by: number; referral_discount_applied: boolean; referrer_name: string; referrer_passport: string; referrer_staff: string};
type TargetPassport = {id: number; name: string; passport_no: string; due: string | number; amount: string | number};
export default function ReferralTrackerPage() {
  const [activeTab, setActiveTab] = useState("tracker");
  const [trackers, setTrackers] = useState<ReferralTracker[]>([]);
  const [wallets, setWallets] = useState<WalletHolder[]>([]);
  const [loading, setLoading] = useState(true);

  const walletRequest = useRef<{ signature: string; key: string } | null>(null);
  const walletBusy = useRef(false);

  // === NEW: Settlement Modal State ===
  const [isSettleModalOpen, setIsSettleModalOpen] = useState(false);
  const [selectedWalletUser, setSelectedWalletUser] = useState<WalletHolder | null>(null);
  const [settleType, setSettleType] = useState<"CASH_OUT" | "ADJUST_TO_PASSPORT">("CASH_OUT");
  const [settleAmount, setSettleAmount] = useState<string>("");
  const [targetPassportSearch, setTargetPassportSearch] = useState("");
  const [targetPassports, setTargetPassports] = useState<TargetPassport[]>([]);
  const [selectedTargetPassport, setSelectedTargetPassport] = useState<TargetPassport | null>(null);

  const fetchData = () => {

    // 1. Fetch Referees
    return Promise.resolve(supabase
      .from('passport_list')
      .select('id, name, passport_no, paid, referred_by, referral_discount_applied')
      .not('referred_by', 'is', null)
      .order('id', { ascending: false })).then(async ({data: referees}) => {
    setLoading(true);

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
    }).finally(() => setLoading(false));
  };

  useEffect(() => { void fetchData(); }, []);

  // === NEW: Settlement Functions ===
  const openSettleModal = (user: WalletHolder) => {
    setSelectedWalletUser(user);
    setSettleAmount(String(user.wallet_balance)); // Default to full amount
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
    const currentBalance = Number(selectedWalletUser.wallet_balance);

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

    if (walletBusy.current) return;
    const target = settleType === 'ADJUST_TO_PASSPORT' ? selectedTargetPassport?.id ?? null : null;
    const payload = { source_id: selectedWalletUser.id, target_id: target, amount };
    const signature = JSON.stringify(payload);
    if (walletRequest.current?.signature !== signature) {
      walletRequest.current = { signature, key: crypto.randomUUID() };
    }
    walletBusy.current = true;
    try {
      const response = await fetch('/api/finance/wallet', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': walletRequest.current.key },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw Error('WALLET_NOT_SETTLED');
      walletRequest.current = null;
      alert('Settlement Successful!');
      setIsSettleModalOpen(false);
      await fetchData();
    } catch {
      alert('সমন্বয় সম্পন্ন হয়নি। Access ও balance যাচাই করে আবার চেষ্টা করুন।');
    } finally {
      walletBusy.current = false;
    }
  };

  return (
    <div className="w-full min-h-screen bg-surface-gray-50 pb-20 font-sans">

      {/* Header */}
      <div className="bg-surface-white shadow-sm border-b sticky top-0 z-10 px-6 py-5">
        <div className="max-w-[1400px] mx-auto flex flex-col md:flex-row justify-between items-center gap-5">
          <div>
            <p className="text-ink-green-700 text-xs print:text-[10px] uppercase font-black tracking-widest leading-none mb-1.5 flex items-center gap-1">
                <Users size={12}/> Double-Sided Referral
            </p>
            <h1 className="text-2xl md:text-3xl font-black text-ink-black tracking-tight">Referral & Wallet System</h1>
          </div>

          <div className="flex bg-surface-gray-100 p-1.5 rounded-xl border border-line-gray-200">
            <button
              onClick={() => setActiveTab("tracker")}
              className={`px-6 py-2 rounded-lg text-sm font-bold transition-all ${activeTab === "tracker" ? "bg-surface-white text-ink-black shadow-sm" : "text-ink-gray-500 hover:text-ink-black"}`}
            >
              📊 Milestone Tracker
            </button>
            <button
              onClick={() => setActiveTab("wallet")}
              className={`px-6 py-2 rounded-lg text-sm font-bold transition-all flex items-center gap-2 ${activeTab === "wallet" ? "bg-action-green-600 text-white shadow-sm" : "text-ink-gray-500 hover:text-ink-black"}`}
            >
              💳 Digital Wallets <span className="bg-white/20 px-2 py-0.5 rounded-full text-xs print:text-[10px]">{wallets.length}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-[1400px] mx-auto w-full px-4 mt-8">
        {loading ? (
          <div className="text-center py-20 text-ink-gray-600 font-bold uppercase animate-pulse">Syncing Data...</div>
        ) : (
          <>
            {/* ===================== TAB 1: TRACKER ===================== */}
            {activeTab === "tracker" && (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                {trackers.length === 0 && <p className="col-span-3 text-center py-10 text-ink-gray-600 font-bold">No referrals found in the system yet.</p>}

                {trackers.map((item, i) => {
                  const paid = Number(item.paid || 0);
                  const target = 100000;
                  const progress = Math.min(100, (paid / target) * 100);
                  const isDone = item.referral_discount_applied;

                  return (
                    <div key={i} className={`bg-surface-white rounded-2xl p-5 border shadow-sm relative overflow-hidden transition-all hover:shadow-md ${isDone ? 'border-line-green-200 bg-surface-green-50/30' : 'border-line-gray-200'}`}>
                      {isDone && <div className="absolute top-0 right-0 bg-action-green-500 text-white text-xs print:text-[9px] font-black uppercase px-3 py-1 rounded-bl-xl shadow-sm flex items-center gap-1"><CheckCircle size={10}/> Discount Unlocked</div>}

                      <div className="mb-4">
                        <p className="text-xs print:text-[10px] text-ink-gray-600 font-black uppercase tracking-widest mb-1">🤝 Referrer (Gets Discount)</p>
                        <h3 className="text-lg font-black text-ink-black leading-tight uppercase">{item.referrer_name}</h3>
                        <p className="text-xs text-ink-blue-600 font-bold font-mono">PP: {item.referrer_passport} • Ref: {item.referrer_staff}</p>
                      </div>

                      <div className="border-t border-dashed border-line-gray-200 my-4"></div>

                      <div className="mb-5">
                        <p className="text-xs print:text-[10px] text-ink-gray-600 font-black uppercase tracking-widest mb-1">🎁 Referee (Gets Free GAMCA)</p>
                        <h3 className="text-md font-bold text-ink-gray-800 uppercase">{item.name}</h3>
                        <p className="text-xs text-ink-gray-500 font-mono">PP: {item.passport_no}</p>
                      </div>

                      <div className="bg-surface-gray-50 p-4 rounded-xl border border-line-gray-100">
                        <div className="flex justify-between items-end mb-2">
                          <span className="text-xs print:text-[10px] font-black uppercase text-ink-gray-500">Payment Milestone</span>
                          <span className={`text-sm font-black ${isDone ? 'text-ink-green-600' : 'text-ink-blue-600'}`}>{paid.toLocaleString()} / 100,000 ৳</span>
                        </div>
                        <div className="h-2 w-full bg-surface-gray-200 rounded-full overflow-hidden">
                          <div className={`h-full transition-all duration-1000 ${isDone ? 'bg-green-500' : 'bg-blue-500'}`} style={{ width: `${progress}%` }}></div>
                        </div>
                        {!isDone && paid < target && (
                          <p className="text-xs print:text-[10px] text-ink-red-700 font-bold mt-2 flex items-center gap-1"><Clock size={10}/> Needs {(target - paid).toLocaleString()} ৳ more to unlock reward.</p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* ===================== TAB 2: DIGITAL WALLET ===================== */}
            {activeTab === "wallet" && (
              <div className="bg-surface-white rounded-3xl shadow-sm border border-line-gray-200 overflow-hidden">
                <div className="p-6 bg-surface-green-50/50 border-b border-line-gray-200 flex justify-between items-center">
                  <div>
                    <h2 className="text-lg font-black text-ink-gray-800">Available Wallet Balances</h2>
                    <p className="text-xs text-ink-gray-500 font-medium">Excess discount money stored for future use or cash out.</p>
                  </div>
                  <div className="bg-surface-green-100 text-ink-green-800 px-4 py-2 rounded-xl border border-line-green-200 font-black">
                    Total In System: {wallets.reduce((sum, w) => sum + Number(w.wallet_balance), 0).toLocaleString()} ৳
                  </div>
                </div>

                {wallets.length === 0 ? (
                  <div className="py-20 flex flex-col items-center justify-center text-ink-gray-600">
                    <Wallet size={48} className="mb-4 opacity-50"/>
                    <p className="font-bold">No active wallets with positive balance.</p>
                  </div>
                ) : (
                  <table className="w-full text-left">
                    <thead className="bg-surface-gray-50 text-xs print:text-[10px] font-black uppercase text-ink-gray-600 tracking-widest border-b border-line-gray-100">
                      <tr>
                        <th className="px-6 py-4">Client Name & Passport</th>
                        <th className="px-6 py-4">Staff Reference</th>
                        <th className="px-6 py-4 text-right">Wallet Balance</th>
                        <th className="px-6 py-4 text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line-gray-100">
                      {wallets.map(w => (
                        <tr key={w.id} className="hover:bg-surface-gray-50 transition">
                          <td className="px-6 py-4">
                            <p className="font-black text-sm uppercase text-ink-gray-800">{w.name}</p>
                            <p className="text-xs font-mono text-ink-gray-500">🛂 {w.passport_no}</p>
                          </td>
                          <td className="px-6 py-4">
                            <span className="bg-surface-gray-100 px-2 py-1 rounded text-xs font-bold text-ink-gray-600 uppercase">{w.staff}</span>
                          </td>
                          <td className="px-6 py-4 text-right">
                            <span className="text-lg font-black text-ink-green-700 bg-surface-green-50 px-3 py-1 rounded-lg">{Number(w.wallet_balance).toLocaleString()} ৳</span>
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
            <div className="bg-surface-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden">
                <div className="bg-gray-900 p-5 text-white flex justify-between items-center">
                    <div>
                        <p className="text-xs print:text-[10px] font-bold text-ink-gray-400 uppercase tracking-widest">Wallet Settlement</p>
                        <h3 className="text-lg font-bold">{selectedWalletUser.name}</h3>
                    </div>
                    <button onClick={() => setIsSettleModalOpen(false)} className="text-ink-gray-400 hover:text-white">✕</button>
                </div>

                <div className="p-6 space-y-4">
                    <div className="bg-surface-green-50 border border-line-green-200 p-4 rounded-xl text-center">
                        <p className="text-xs font-bold text-ink-green-700 uppercase">Current Balance</p>
                        <p className="text-3xl font-black text-ink-green-700">{Number(selectedWalletUser.wallet_balance).toLocaleString()} ৳</p>
                    </div>

                    <div>
                        <label className="text-xs font-bold text-ink-gray-500 uppercase mb-2 block">Action Type</label>
                        <div className="grid grid-cols-2 gap-3">
                            <button
                                onClick={() => setSettleType("CASH_OUT")}
                                className={`p-3 rounded-xl border font-bold text-xs flex flex-col items-center gap-2 transition-all ${settleType === "CASH_OUT" ? "bg-black text-white border-black" : "bg-surface-white text-ink-gray-500 border-line-gray-200 hover:border-gray-400"}`}
                            >
                                <DollarSign size={20}/> Cash Out (Withdraw)
                            </button>
                            <button
                                onClick={() => setSettleType("ADJUST_TO_PASSPORT")}
                                className={`p-3 rounded-xl border font-bold text-xs flex flex-col items-center gap-2 transition-all ${settleType === "ADJUST_TO_PASSPORT" ? "bg-action-blue-600 text-white border-blue-600" : "bg-surface-white text-ink-gray-500 border-line-gray-200 hover:border-gray-400"}`}
                            >
                                <ArrowRightCircle size={20}/> Transfer to Passport
                            </button>
                        </div>
                    </div>

                    {settleType === "ADJUST_TO_PASSPORT" && (
                        <div className="relative">
                            <label className="text-xs font-bold text-ink-gray-500 uppercase mb-2 block">Search Target Passport (Receiver)</label>
                            <div className="relative">
                                <Search className="absolute left-3 top-3 text-ink-gray-600" size={16}/>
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
                                <div className="absolute w-full mt-1 bg-surface-white border rounded-xl shadow-xl z-20 max-h-40 overflow-y-auto">
                                    {targetPassports.map(p => (
                                        <div key={p.id} onClick={() => {setSelectedTargetPassport(p); setTargetPassports([]); setTargetPassportSearch(`${p.name} (${p.passport_no})`)}} className="p-3 hover:bg-surface-gray-50 cursor-pointer border-b text-sm">
                                            <p className="font-bold">{p.name}</p>
                                            <p className="text-xs text-ink-gray-500">Due: {p.due} ৳</p>
                                        </div>
                                    ))}
                                </div>
                            )}
                            {selectedTargetPassport && (
                                <div className="mt-2 text-xs font-bold text-ink-blue-700 bg-surface-blue-50 p-2 rounded border border-line-blue-100">
                                    Selected: {selectedTargetPassport.name} (Current Due: {selectedTargetPassport.due} ৳)
                                </div>
                            )}
                        </div>
                    )}

                    <div>
                        <label className="text-xs font-bold text-ink-gray-500 uppercase mb-2 block">Amount to Settle</label>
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
                        className="w-full bg-action-green-600 hover:bg-green-700 text-white py-4 rounded-xl font-black uppercase tracking-widest shadow-lg active:scale-95 transition-all mt-4"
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
