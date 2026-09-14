"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import toast, { Toaster } from "react-hot-toast";
import Swal from "sweetalert2";
import { 
  CheckSquare, Square, Send, Loader2, User, Search, 
  RefreshCw, CheckCircle2, AlertCircle, Filter, DollarSign, 
  PackageCheck, FileText, Check
} from "lucide-react";

interface UnlockedCommissionsProps {
  mode: "UNLOCKED" | "PAID_PP";
  selectedCountry: string;
  currentUser: any;
  onRefreshParent: () => void;
}

export default function UnlockedCommissions({
  mode,
  selectedCountry,
  currentUser,
  onRefreshParent,
}: UnlockedCommissionsProps) {
  const [loading, setLoading] = useState(true);
  const [passportsWithComms, setPassportsWithComms] = useState<any[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]); // commission IDs or passport IDs
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedStaffFilter, setSelectedStaffFilter] = useState("ALL");
  const [conditionFilter, setConditionFilter] = useState("ALL");
  const [isPaying, setIsPaying] = useState(false);

  // 🔄 ডাটা ফেচিং লজিক
  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      // ১. passport_list থেকে প্রয়োজনীয় সব পাসপোর্ট আনা
      const { data: ppList, error: ppErr } = await supabase
        .from("passport_list")
        .select(`
          id, name, passport_no, staff, category, amount, paid, due, 
          status, is_pp_received, is_delivered, iqama_no, country, date
        `)
        .eq("country", selectedCountry)
        .order("id", { ascending: false });

      if (ppErr) throw ppErr;

      // ২. staff_commissions টেবিল থেকে সব কমিশন ডাটা আনা
      const { data: commList, error: commErr } = await supabase
        .from("staff_commissions")
        .select("id, passport_id, staff_name, amount, status, is_paid_to_staff, created_at")
        .order("id", { ascending: false });

      if (commErr) throw commErr;

      const commMap = new Map();
      (commList || []).forEach((c) => {
        commMap.set(c.passport_id, c);
      });

      // ৩. ৩টি শর্ত অনুযায়ী ফিল্টারিং
      const qualified = (ppList || []).filter((p) => {
        const paidAmount = parseFloat(p.paid || 0) || (parseFloat(p.amount || 0) - parseFloat(p.due || 0));
        
        const isOver200k = paidAmount >= 200000;
        const isDeliveryReady = p.is_pp_received === true && p.status !== "Delivered";
        const hasIqama = p.iqama_no && p.iqama_no.trim() !== "" && p.iqama_no !== "null";
        const isIqamaPending = (p.is_delivered === true || p.status === "Delivered") && !hasIqama;

        return isOver200k || isDeliveryReady || isIqamaPending;
      });

      // ৪. এনরিচ করা ডাটা (কমিশন ও কোয়ালিফিকেশন ট্যাগ সহ)
      const enriched = qualified.map((p) => {
        const comm = commMap.get(p.id);
        const paidAmount = parseFloat(p.paid || 0) || (parseFloat(p.amount || 0) - parseFloat(p.due || 0));

        const isOver200k = paidAmount >= 200000;
        const isDeliveryReady = p.is_pp_received === true && p.status !== "Delivered";
        const hasIqama = p.iqama_no && p.iqama_no.trim() !== "" && p.iqama_no !== "null";
        const isIqamaPending = (p.is_delivered === true || p.status === "Delivered") && !hasIqama;

        // ডিফল্ট কমিশন ৩০,০০০ টাকা (যদি আগে সেভ না থাকে)
        const commissionAmount = comm?.amount ? parseFloat(comm.amount) : 30000;
        const isPaid = comm?.is_paid_to_staff === true;

        return {
          ...p,
          commId: comm?.id || null,
          commissionAmount,
          isPaid,
          isOver200k,
          isDeliveryReady,
          isIqamaPending,
          paidAmount,
        };
      });

      setPassportsWithComms(enriched);
      setSelectedIds([]);
    } catch (err: any) {
      console.error(err);
      toast.error("ডাটা লোড করতে সমস্যা হয়েছে!");
    } finally {
      setLoading(false);
    }
  }, [selectedCountry]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // ফিল্টার করা ডাটা (UNLOCKED বনাম PAID_PP)
  const displayedItems = useMemo(() => {
    return passportsWithComms.filter((item) => {
      // মোড ফিল্টার
      if (mode === "UNLOCKED" && item.isPaid) return false;
      if (mode === "PAID_PP" && !item.isPaid) return false;

      // স্টাফ ফিল্টার
      if (selectedStaffFilter !== "ALL" && item.staff !== selectedStaffFilter) return false;

      // শর্ত ফিল্টার
      if (conditionFilter === "OVER_200K" && !item.isOver200k) return false;
      if (conditionFilter === "DELIVERY_READY" && !item.isDeliveryReady) return false;
      if (conditionFilter === "IQAMA_PENDING" && !item.isIqamaPending) return false;

      // সার্চ ফিল্টার
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        const pp = (item.passport_no || "").toLowerCase();
        const name = (item.name || "").toLowerCase();
        const staff = (item.staff || "").toLowerCase();
        return pp.includes(term) || name.includes(term) || staff.includes(term);
      }

      return true;
    });
  }, [passportsWithComms, mode, selectedStaffFilter, conditionFilter, searchTerm]);

  // ইউনিক স্টাফদের লিস্ট (ড্রপডাউনের জন্য)
  const staffOptions = useMemo(() => {
    const set = new Set<string>();
    passportsWithComms.forEach((p) => {
      if (p.staff) set.add(p.staff);
    });
    return Array.from(set).sort();
  }, [passportsWithComms]);

  // চেকবক্স সিলেকশন লজিক
  const toggleSelect = (passportId: number) => {
    setSelectedIds((prev) =>
      prev.includes(passportId) ? prev.filter((id) => id !== passportId) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === displayedItems.length && displayedItems.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(displayedItems.map((item) => item.id));
    }
  };

  // নির্বাচিত মোট কমিশন টাকা
  const selectedTotalCommission = useMemo(() => {
    return displayedItems
      .filter((item) => selectedIds.includes(item.id))
      .reduce((sum, item) => sum + item.commissionAmount, 0);
  }, [displayedItems, selectedIds]);

  // 🚀 PAID বাটনে ক্লিক হ্যান্ডলার (Database Update + WhatsApp Message + Move to PAID PP)
  const handlePayCommissions = async () => {
    if (selectedIds.length === 0) {
      toast.error("অনুগ্রহ করে অন্তত একটি পাসপোর্ট সিলেক্ট করুন!");
      return;
    }

    const selectedPassports = displayedItems.filter((item) => selectedIds.includes(item.id));

    // স্টাফ অনুযায়ী গ্রুপ করা (যাতে আলাদা স্টাফকে আলাদা WhatsApp মেসেজ যায়)
    const staffGroupMap: Record<string, any[]> = {};
    selectedPassports.forEach((item) => {
      const sName = item.staff || "Office Staff";
      if (!staffGroupMap[sName]) staffGroupMap[sName] = [];
      staffGroupMap[sName].push(item);
    });

    const confirm = await Swal.fire({
      title: "কমিশন পরিশোধ নিশ্চিত করুন?",
      html: `
        <div class="text-left text-sm space-y-2 p-3 bg-slate-50 rounded-2xl border border-slate-200">
          <p>📄 মোট পাসপোর্ট সংখ্যা: <b>${selectedPassports.length} টি</b></p>
          <p>👥 অন্তর্ভুক্ত স্টাফ: <b>${Object.keys(staffGroupMap).join(", ")}</b></p>
          <p class="text-base text-emerald-700 font-black">💰 মোট প্রদেয় কমিশন: ${selectedTotalCommission.toLocaleString()} ৳</p>
          <p class="text-xs text-slate-500 mt-1">* পেমেন্ট সম্পন্ন হলে এই পাসপোর্টগুলো স্বয়ংক্রিয়ভাবে 'PAID PP' ট্যাবে চলে যাবে।</p>
        </div>
      `,
      icon: "question",
      showCancelButton: true,
      confirmButtonColor: "#059669",
      cancelButtonColor: "#64748b",
      confirmButtonText: "হ্যাঁ, পেইড করুন ও WhatsApp পাঠান ✅",
      cancelButtonText: "বাতিল",
    });

    if (!confirm.isConfirmed) return;

    setIsPaying(true);
    const toastId = toast.loading("পেমেন্ট আপডেট ও WhatsApp মেসেজ পাঠানো হচ্ছে...");

    try {
      // ১. ডাটাবেজ আপডেট (staff_commissions নিশ্চিত করা ও is_paid_to_staff = true করা)
      for (const item of selectedPassports) {
        if (item.commId) {
          await supabase
            .from("staff_commissions")
            .update({ is_paid_to_staff: true, status: "UNLOCKED" })
            .eq("id", item.commId);
        } else {
          // যদি আগে রো না থাকে তবে নতুন ইনসার্ট
          await supabase.from("staff_commissions").insert([
            {
              passport_id: item.id,
              staff_name: item.staff || "Office Staff",
              amount: item.commissionAmount,
              status: "UNLOCKED",
              is_paid_to_staff: true,
              country: selectedCountry,
            },
          ]);
        }
      }

      // ২. স্টাফ অনুযায়ী staff_transactions এ এন্ট্রি ও WhatsApp মেসেজ পাঠানো
      for (const [staffName, pList] of Object.entries(staffGroupMap)) {
        const staffTotal = pList.reduce((sum, p) => sum + p.commissionAmount, 0);
        const details = pList.map((p) => `${p.name} (${p.passport_no})`).join(", ");

        // ট্রানজেকশন ইনসার্ট
        await supabase.from("staff_transactions").insert([
          {
            staff_name: staffName,
            type: "COMMISSION",
            amount: staffTotal,
            note: `Commission Paid for ${pList.length} Passports: ${details}`,
            country: selectedCountry,
            date: new Date().toISOString().split("T")[0],
          },
        ]);

        // স্টাফের ফোন নম্বর এনে WhatsApp পাঠানো
        const { data: staffObj } = await supabase
          .from("staff_list")
          .select("phone, name")
          .or(`name.eq."${staffName}",username.eq."${staffName}"`)
          .maybeSingle();

        if (staffObj?.phone) {
          let cleanPhone = staffObj.phone.replace(/\D/g, "");
          if (cleanPhone.length === 11 && cleanPhone.startsWith("01")) {
            cleanPhone = "88" + cleanPhone;
          }

          const passportListText = pList
            .slice(0, 6)
            .map((p, idx) => `${idx + 1}️⃣ ${p.name} (${p.passport_no}) ➔ ${Number(p.commissionAmount).toLocaleString()} ৳`)
            .join("\n") + (pList.length > 6 ? `\n...এবং আরও ${pList.length - 6}টি` : "");

          const waMsg = `🎉 *কমিশন পেমেন্ট সফল!* 💼\n\n👤 প্রিয় *${staffObj.name || staffName}*,\nআপনার একাউন্টে *${pList.length}টি* পাসপোর্টের কমিশন পরিশোধ করা হয়েছে। ✅\n\n💰 *মোট পেমেন্ট:* *${staffTotal.toLocaleString()} ৳*\n📍 *দেশ:* ${selectedCountry}\n\n📄 *পাসপোর্ট তালিকা:*\n${passportListText}\n\n📌 *এই রেকর্ডগুলো আপনার ড্যাশবোর্ডের PAID PP ট্যাবে যুক্ত হয়েছে।*\n\nধন্যবাদ,\n🏢 *AL ISLAH INTERNATIONAL (RL-1628)*`;

          const params = new URLSearchParams();
          params.append("token", "j4wmrhbthtv5m0w5");
          params.append("to", "+" + cleanPhone);
          params.append("body", waMsg);

          await fetch("https://api.ultramsg.com/instance165313/messages/chat", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: params.toString(),
          }).catch((e) => console.error("UltraMsg Error:", e));
        }
      }

      toast.success("পাসপোর্টগুলো পেইড হয়েছে এবং PAID PP ট্যাবে পাঠানো হয়েছে!", {
        id: toastId,
        duration: 4000,
      });

      setSelectedIds([]);
      fetchData();
      onRefreshParent();
    } catch (err: any) {
      console.error(err);
      toast.error(`পেমেন্ট সম্পন্ন হতে সমস্যা হয়েছে: ${err.message}`, { id: toastId });
    } finally {
      setIsPaying(false);
    }
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-300">
      <Toaster position="top-center" />

      {/* 🧭 Header & Control Filters */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4">
        <div>
          <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
            {mode === "UNLOCKED" ? "Commission Eligibility Engine" : "Paid Passports Archive"}
          </p>
          <h2 className="text-lg sm:text-xl font-black text-slate-800 flex items-center gap-2 mt-0.5">
            {mode === "UNLOCKED" ? (
              <>
                <span className="text-orange-500">🔓</span> UNLOCKED Passports
              </>
            ) : (
              <>
                <span className="text-emerald-600">✅</span> PAID PP Passports
              </>
            )}
            <span className={`text-xs px-2.5 py-0.5 rounded-full font-mono font-bold ${
              mode === "UNLOCKED" ? "bg-orange-100 text-orange-700" : "bg-emerald-100 text-emerald-800"
            }`}>
              {displayedItems.length}
            </span>
          </h2>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Staff Filter */}
          <div className="relative flex-1 sm:flex-none">
            <select
              value={selectedStaffFilter}
              onChange={(e) => setSelectedStaffFilter(e.target.value)}
              className="w-full sm:w-48 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-black text-slate-800 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="ALL">সকল স্টাফ ({staffOptions.length})</option>
              {staffOptions.map((s, i) => (
                <option key={i} value={s}>{s}</option>
              ))}
            </select>
          </div>

          {/* Condition Filter */}
          <div className="relative flex-1 sm:flex-none">
            <select
              value={conditionFilter}
              onChange={(e) => setConditionFilter(e.target.value)}
              className="w-full sm:w-48 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-black text-slate-800 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="ALL">সকল ক্যাটাগরি</option>
              <option value="OVER_200K">💰 পেমেন্ট &gt; ২ লাখ</option>
              <option value="DELIVERY_READY">📦 Delivery Ready</option>
              <option value="IQAMA_PENDING">📑 Iqama Pending</option>
            </select>
          </div>

          <button
            onClick={fetchData}
            className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition cursor-pointer"
            title="Refresh"
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {/* 🔍 Search Input */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-2">
        <Search size={16} className="text-slate-400 ml-2" />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="পাসপোর্ট নম্বর, ক্যান্ডিডেট নাম বা স্টাফের নাম দিয়ে সার্চ করুন..."
          className="w-full bg-transparent text-xs sm:text-sm font-bold outline-none text-slate-800 placeholder:text-slate-400"
        />
      </div>

      {/* 🚀 Sticky Bottom Payout Bar (Only in UNLOCKED mode when passports are selected) */}
      {mode === "UNLOCKED" && selectedIds.length > 0 && (
        <div className="sticky top-20 z-20 bg-slate-900 text-white p-4 rounded-2xl shadow-xl flex flex-col sm:flex-row justify-between items-center gap-3 border border-slate-800 animate-in slide-in-from-top-2">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-black">
              {selectedIds.length}
            </div>
            <div>
              <p className="text-xs font-bold text-slate-300">
                সিলেক্ট করা পাসপোর্ট: <span className="text-white font-black">{selectedIds.length} টি</span>
              </p>
              <p className="text-sm sm:text-base font-black text-emerald-400">
                মোট প্রদেয় কমিশন: {selectedTotalCommission.toLocaleString()} ৳
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              onClick={() => setSelectedIds([])}
              className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold transition cursor-pointer"
            >
              বাতিল
            </button>

            <button
              onClick={handlePayCommissions}
              disabled={isPaying}
              className="flex-1 sm:flex-none px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs sm:text-sm font-black uppercase tracking-wider shadow-lg transition flex items-center justify-center gap-2 active:scale-95 cursor-pointer disabled:opacity-50"
            >
              {isPaying ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
              PAID করুন & WhatsApp পাঠান ({selectedTotalCommission.toLocaleString()} ৳)
            </button>
          </div>
        </div>
      )}

      {/* 📋 Data Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-2 text-blue-600">
            <Loader2 className="animate-spin" size={32} />
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">ডাটা প্রসেস হচ্ছে...</span>
          </div>
        ) : displayedItems.length === 0 ? (
          <div className="py-20 text-center text-slate-400 text-xs font-bold uppercase tracking-widest p-6">
            {mode === "UNLOCKED"
              ? "কোনো আনলকড পাসপোর্ট পাওয়া যায়নি।"
              : "এখনো কোনো পেইড পাসপোর্ট রেকর্ড নেই।"}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs whitespace-nowrap border-collapse">
              <thead className="bg-slate-50 text-slate-500 font-black text-[10px] uppercase tracking-wider border-b border-slate-200">
                <tr>
                  {mode === "UNLOCKED" && (
                    <th className="px-4 py-3.5 text-center w-12">
                      <button
                        onClick={toggleSelectAll}
                        className="p-1 rounded hover:bg-slate-200 transition cursor-pointer"
                        title="Select All"
                      >
                        {selectedIds.length === displayedItems.length && displayedItems.length > 0 ? (
                          <CheckSquare size={16} className="text-blue-600" />
                        ) : (
                          <Square size={16} className="text-slate-400" />
                        )}
                      </button>
                    </th>
                  )}
                  <th className="px-4 py-3.5">ক্যান্ডিডেট নাম</th>
                  <th className="px-4 py-3.5">পাসপোর্ট নং</th>
                  <th className="px-4 py-3.5">স্টাফ নাম (Staff)</th>
                  <th className="px-4 py-3.5">ট্রেড / ভিসা</th>
                  <th className="px-4 py-3.5 text-center">যোগ্যতার কারণ (Reason)</th>
                  <th className="px-4 py-3.5 text-right">কমিশন টাকা</th>
                  <th className="px-4 py-3.5 text-center">অবস্থা (Action)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-semibold">
                {displayedItems.map((item) => {
                  const isSelected = selectedIds.includes(item.id);

                  return (
                    <tr
                      key={item.id}
                      onClick={() => mode === "UNLOCKED" && toggleSelect(item.id)}
                      className={`transition-colors ${
                        mode === "UNLOCKED" ? "cursor-pointer" : ""
                      } ${
                        isSelected
                          ? "bg-blue-50/70"
                          : item.isPaid
                          ? "bg-emerald-50/25"
                          : "hover:bg-slate-50/80"
                      }`}
                    >
                      {mode === "UNLOCKED" && (
                        <td className="px-4 py-3 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelect(item.id)}
                            className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                          />
                        </td>
                      )}

                      <td className="px-4 py-3">
                        <p className="font-black text-slate-900 uppercase text-xs">{item.name}</p>
                        <span className="text-[10px] text-slate-400">Total: {Number(item.amount || 0).toLocaleString()} ৳</span>
                      </td>

                      <td className="px-4 py-3 font-mono font-bold text-blue-700">
                        🛂 {item.passport_no}
                      </td>

                      {/* 👤 স্টাফের নাম */}
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 text-slate-800 font-bold bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">
                          <User size={12} className="text-blue-600" />
                          {item.staff || "Unassigned"}
                        </span>
                      </td>

                      <td className="px-4 py-3">
                        <span className="bg-slate-50 text-slate-700 px-2 py-0.5 rounded text-[10px] uppercase font-bold border border-slate-100">
                          {item.category || "N/A"}
                        </span>
                      </td>

                      {/* 🏷️ ৩টি শর্তের কালারফুল ব্যাজ */}
                      <td className="px-4 py-3 text-center">
                        <div className="flex items-center justify-center gap-1.5 flex-wrap">
                          {item.isOver200k && (
                            <span className="bg-emerald-100 text-emerald-800 border border-emerald-300 text-[9px] font-black px-2 py-0.5 rounded-md">
                              💰 Paid {Number(item.paidAmount).toLocaleString()}৳ (&gt;2L)
                            </span>
                          )}
                          {item.isDeliveryReady && (
                            <span className="bg-blue-100 text-blue-800 border border-blue-300 text-[9px] font-black px-2 py-0.5 rounded-md">
                              📦 Delivery Ready
                            </span>
                          )}
                          {item.isIqamaPending && (
                            <span className="bg-orange-100 text-orange-800 border border-orange-300 text-[9px] font-black px-2 py-0.5 rounded-md">
                              📑 Iqama Pending
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3 text-right font-black text-sm text-emerald-700 font-mono">
                        {Number(item.commissionAmount).toLocaleString()} ৳
                      </td>

                      <td className="px-4 py-3 text-center">
                        {mode === "UNLOCKED" ? (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedIds([item.id]);
                              handlePayCommissions();
                            }}
                            className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-black transition active:scale-95 shadow-xs cursor-pointer inline-flex items-center gap-1"
                          >
                            <Check size={13} /> PAID করুন
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-black text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-full border border-emerald-300">
                            <CheckCircle2 size={12} /> PAID & ARCHIVED
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}