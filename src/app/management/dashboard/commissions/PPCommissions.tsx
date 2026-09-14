"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import toast from "react-hot-toast";
import Swal from "sweetalert2";
import { 
  CheckSquare, Square, Send, Loader2, User, 
  CheckCircle2, AlertCircle, RefreshCw, ArrowLeft, Search
} from "lucide-react";

interface PPCommissionsProps {
  currentUser: any;
  selectedStaffForAdmin: string | null;
  selectedCountry: string;
  staffSummary: any[];
  setViewMode: (mode: "ADMIN_VIEW" | "PP_COMMISSIONS") => void;
  setSelectedStaffForAdmin: (staff: string | null) => void;
  onRefreshParent: () => void;
}

export default function PPCommissions({
  currentUser,
  selectedStaffForAdmin,
  selectedCountry,
  staffSummary,
  setViewMode,
  setSelectedStaffForAdmin,
  onRefreshParent,
}: PPCommissionsProps) {
  const isAdmin = currentUser?.role === "Admin";

  // 🚀 ডিফল্টভাবে "ALL" (সব স্টাফের পাসপোর্ট) সিলেক্ট থাকবে
  const [activeStaff, setActiveStaff] = useState<string>(
    selectedStaffForAdmin || (isAdmin ? "ALL" : currentUser?.name || "")
  );

  const [commissions, setCommissions] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [filterType, setFilterType] = useState<"UNPAID" | "PAID" | "ALL">("UNPAID");
  const [searchTerm, setSearchTerm] = useState("");
  const [isProcessingPay, setIsProcessingPay] = useState(false);

  useEffect(() => {
    if (selectedStaffForAdmin) {
      setActiveStaff(selectedStaffForAdmin);
    } else if (isAdmin && !selectedStaffForAdmin) {
      setActiveStaff("ALL");
    }
  }, [selectedStaffForAdmin, isAdmin]);

  // 🔄 পাসপোর্ট কমিশন ডাটা ফেচিং লজিক
  const fetchStaffCommissions = useCallback(async () => {
    setLoading(true);
    try {
      let query = supabase
        .from("staff_commissions")
        .select(`
          id,
          passport_id,
          staff_name,
          amount,
          status,
          is_paid_to_staff,
          created_at,
          passport_list!inner(name, passport_no, category, country, status)
        `)
        .eq("passport_list.country", selectedCountry);

      // 🚀 যদি নির্দিষ্ট স্টাফ সিলেক্ট থাকে তবে ফিল্টার হবে, "ALL" হলে সবারটা আসবে
      if (activeStaff && activeStaff !== "ALL") {
        query = query.or(`staff_name.ilike.%${activeStaff}%,staff_name.eq."${activeStaff}"`);
      }

      const { data, error } = await query.order("id", { ascending: false });

      if (error) throw error;
      setCommissions(data || []);
      setSelectedIds([]);
    } catch (err: any) {
      console.error(err);
      toast.error("কমিশন ডাটা লোড করা যায়নি!");
    } finally {
      setLoading(false);
    }
  }, [activeStaff, selectedCountry]);

  useEffect(() => {
    fetchStaffCommissions();
  }, [fetchStaffCommissions]);

  // ফিল্টার ও সার্চ লজিক
  const filteredCommissions = useMemo(() => {
    return commissions.filter((c) => {
      if (filterType === "UNPAID" && c.is_paid_to_staff) return false;
      if (filterType === "PAID" && !c.is_paid_to_staff) return false;

      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        const pp = c.passport_list?.passport_no?.toLowerCase() || "";
        const name = c.passport_list?.name?.toLowerCase() || "";
        const staff = (c.staff_name || "").toLowerCase();
        return pp.includes(term) || name.includes(term) || staff.includes(term);
      }
      return true;
    });
  }, [commissions, filterType, searchTerm]);

  // একক পাসপোর্ট সিলেক্ট/আনসিলেক্ট
  const toggleSelect = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  // সব আনপেইড পাসপোর্ট একসাথে সিলেক্ট/আনসিলেক্ট
  const toggleSelectAll = () => {
    const payableItems = filteredCommissions.filter((c) => !c.is_paid_to_staff);
    if (selectedIds.length === payableItems.length && payableItems.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(payableItems.map((c) => c.id));
    }
  };

  // সিলেক্ট করা পাসপোর্টের মোট টাকা
  const selectedTotalAmount = useMemo(() => {
    return commissions
      .filter((c) => selectedIds.includes(c.id))
      .reduce((sum, c) => sum + (parseFloat(c.amount) || 0), 0);
  }, [selectedIds, commissions]);

  // 🚀 পেইড বাটন ক্লিক হ্যান্ডলার ও স্বয়ংক্রিয় WhatsApp মেসেজ পাঠানো
  const handleMarkAsPaid = async () => {
    if (selectedIds.length === 0) {
      toast.error("অনুগ্রহ করে অন্তত একটি পাসপোর্ট সিলেক্ট করুন!");
      return;
    }

    const selectedItems = commissions.filter((c) => selectedIds.includes(c.id));

    // স্টাফ অনুযায়ী গ্রুপ করা (একসাথে একাধিক স্টাফের পাসপোর্ট সিলেক্ট করলেও আলাদা মেসেজ যাবে)
    const staffGroupMap: Record<string, any[]> = {};
    selectedItems.forEach((item) => {
      const sName = item.staff_name || "Office Staff";
      if (!staffGroupMap[sName]) staffGroupMap[sName] = [];
      staffGroupMap[sName].push(item);
    });

    const confirm = await Swal.fire({
      title: "কমিশন পরিশোধ নিশ্চিত করুন?",
      html: `
        <div class="text-left text-sm space-y-2 p-3 bg-slate-50 rounded-2xl border border-slate-200">
          <p>📄 মোট পাসপোর্ট: <b>${selectedItems.length} টি</b></p>
          <p>👥 অন্তর্ভুক্ত স্টাফ: <b>${Object.keys(staffGroupMap).join(", ")}</b></p>
          <p class="text-base text-emerald-700 font-black">💰 মোট প্রদেয় কমিশন: ${selectedTotalAmount.toLocaleString()} ৳</p>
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

    setIsProcessingPay(true);
    const toastId = toast.loading("পেমেন্ট আপডেট ও WhatsApp মেসেজ পাঠানো হচ্ছে...");

    try {
      // ১. staff_commissions এ is_paid_to_staff = true করা
      const { error: commError } = await supabase
        .from("staff_commissions")
        .update({ is_paid_to_staff: true })
        .in("id", selectedIds);

      if (commError) throw commError;

      // ২. প্রত্যেক স্টাফের জন্য আলাদা ট্রানজেকশন এন্ট্রি ও মেসেজ পাঠানো
      for (const [staffName, pList] of Object.entries(staffGroupMap)) {
        const staffTotal = pList.reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0);
        const detailsList = pList
          .map((p) => `${p.passport_list?.name} (${p.passport_list?.passport_no})`)
          .join(", ");

        await supabase.from("staff_transactions").insert([
          {
            staff_name: staffName,
            type: "COMMISSION",
            amount: staffTotal,
            note: `Commission Paid for ${pList.length} Passports: ${detailsList}`,
            country: selectedCountry,
            date: new Date().toISOString().split("T")[0],
          },
        ]);

        // স্টাফের WhatsApp-এ মেসেজ পাঠানো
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
            .map((p, idx) => `${idx + 1}️⃣ ${p.passport_list?.name} (${p.passport_list?.passport_no}) ➔ ${Number(p.amount).toLocaleString()} ৳`)
            .join("\n") + (pList.length > 6 ? `\n...এবং আরও ${pList.length - 6}টি` : "");

          const waMsg = `🎉 *কমিশন পেমেন্ট সম্পন্ন!* 💼\n\n👤 প্রিয় *${staffObj.name || staffName}*,\nআপনার একাউন্টে *${pList.length}টি* ফাইলের কমিশন সফলভাবে পরিশোধ করা হয়েছে। ✅\n\n💰 *মোট পেমেন্ট:* *${staffTotal.toLocaleString()} ৳*\n📍 *দেশ:* ${selectedCountry}\n\n📄 *পাসপোর্ট বিবরণী:*\n${passportListText}\n\nধন্যবাদ,\n🏢 *AL ISLAH INTERNATIONAL (RL-1628)*`;

          const params = new URLSearchParams();
          params.append("token", "j4wmrhbthtv5m0w5");
          params.append("to", "+" + cleanPhone);
          params.append("body", waMsg);

          await fetch("https://api.ultramsg.com/instance165313/messages/chat", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: params.toString(),
          }).catch((err) => console.error("UltraMsg Error:", err));
        }
      }

      toast.success("পেমেন্ট সম্পন্ন হয়েছে এবং সংশ্লিষ্ট স্টাফদের WhatsApp নোটিফিকেশন পাঠানো হয়েছে!", {
        id: toastId,
        duration: 4000,
      });

      setSelectedIds([]);
      fetchStaffCommissions();
      onRefreshParent();
    } catch (err: any) {
      console.error(err);
      toast.error(`ব্যর্থ হয়েছে: ${err.message || "সার্ভার এরর"}`, { id: toastId });
    } finally {
      setIsProcessingPay(false);
    }
  };

  const unpaidItemsCount = filteredCommissions.filter((c) => !c.is_paid_to_staff).length;

  return (
    <div className="space-y-5 animate-in fade-in duration-300">
      
      {/* 🧭 Top Bar & Staff Selector */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-4">
        <div className="flex items-center gap-3">
          {isAdmin && (
            <button
              onClick={() => {
                setSelectedStaffForAdmin(null);
                setViewMode("ADMIN_VIEW");
              }}
              className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition cursor-pointer shrink-0"
              title="Back to Admin Overview"
            >
              <ArrowLeft size={18} />
            </button>
          )}

          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-purple-600">Passport Commissions</p>
            <h2 className="text-lg sm:text-xl font-black text-slate-800 flex items-center gap-2 mt-0.5">
              <span>💼</span> {activeStaff === "ALL" ? "All Staff Passports (সকল স্টাফ)" : `${activeStaff}'s Passports`}
            </h2>
          </div>
        </div>

        {/* 🚀 স্টাফ সিলেক্টর ড্রপডাউন (ডিফল্ট: All Staffs) */}
        {isAdmin && (
          <div className="flex items-center gap-2">
            <User size={16} className="text-slate-400 shrink-0 hidden sm:inline" />
            <select
              value={activeStaff}
              onChange={(e) => {
                setActiveStaff(e.target.value);
                setSelectedStaffForAdmin(e.target.value === "ALL" ? null : e.target.value);
              }}
              className="w-full sm:w-64 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-black text-slate-800 outline-none focus:ring-2 focus:ring-purple-500 cursor-pointer shadow-xs"
            >
              <option value="ALL">👥 সকল স্টাফ (All Staffs)</option>
              {staffSummary.map((s, i) => (
                <option key={i} value={s.name}>
                  👤 {s.name} (Due: {s.advances || 0} ৳)
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* 🔍 Search & Filters Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="পাসপোর্ট নং, প্রার্থী বা স্টাফের নাম..."
            className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-purple-500"
          />
        </div>

        <div className="flex gap-2 items-center flex-wrap">
          <div className="flex bg-slate-100 p-1 rounded-xl">
            <button
              onClick={() => setFilterType("UNPAID")}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition cursor-pointer ${
                filterType === "UNPAID" ? "bg-white text-purple-700 shadow-xs" : "text-slate-500"
              }`}
            >
              বকেয়া কমিশন ({commissions.filter((c) => !c.is_paid_to_staff).length})
            </button>
            <button
              onClick={() => setFilterType("PAID")}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition cursor-pointer ${
                filterType === "PAID" ? "bg-white text-emerald-600 shadow-xs" : "text-slate-500"
              }`}
            >
              পেইড ({commissions.filter((c) => c.is_paid_to_staff).length})
            </button>
            <button
              onClick={() => setFilterType("ALL")}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition cursor-pointer ${
                filterType === "ALL" ? "bg-white text-slate-800 shadow-xs" : "text-slate-500"
              }`}
            >
              সকল ({commissions.length})
            </button>
          </div>

          <button
            onClick={fetchStaffCommissions}
            className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition cursor-pointer"
            title="Refresh"
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {/* 🚀 ফ্লোটিং অ্যাকশন বার (সিলেক্ট করার পর দেখাবে) */}
      {selectedIds.length > 0 && (
        <div className="sticky top-20 z-20 bg-slate-900 text-white p-4 rounded-2xl shadow-xl flex flex-col sm:flex-row justify-between items-center gap-3 border border-slate-800 animate-in slide-in-from-top-2">
          <div className="flex items-center gap-3 text-center sm:text-left">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-black">
              {selectedIds.length}
            </div>
            <div>
              <p className="text-xs font-bold text-slate-300">
                সিলেক্ট করা পাসপোর্ট: <span className="text-white font-black">{selectedIds.length} টি</span>
              </p>
              <p className="text-sm sm:text-base font-black text-emerald-400">
                মোট প্রদেয়: {selectedTotalAmount.toLocaleString()} ৳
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
              onClick={handleMarkAsPaid}
              disabled={isProcessingPay}
              className="flex-1 sm:flex-none px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs sm:text-sm font-black uppercase tracking-wider shadow-lg transition flex items-center justify-center gap-2 active:scale-95 cursor-pointer disabled:opacity-50"
            >
              {isProcessingPay ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
              পেইড করুন & WA পাঠান ({selectedTotalAmount.toLocaleString()} ৳)
            </button>
          </div>
        </div>
      )}

      {/* 📋 পাসপোর্ট টেবিল */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-2 text-purple-600">
            <Loader2 className="animate-spin" size={32} />
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">পাসপোর্ট ডাটা লোড হচ্ছে...</span>
          </div>
        ) : filteredCommissions.length === 0 ? (
          <div className="py-20 text-center text-slate-400 text-xs font-bold uppercase tracking-widest p-6">
            কোনো পাসপোর্ট কমিশন রেকর্ড পাওয়া যায়নি।
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs whitespace-nowrap border-collapse">
              <thead className="bg-slate-50 text-slate-500 font-black text-[10px] uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3.5 text-center w-12">
                    <button
                      onClick={toggleSelectAll}
                      className="p-1 rounded hover:bg-slate-200 transition cursor-pointer"
                      title="Select All Unpaid"
                    >
                      {selectedIds.length === unpaidItemsCount && unpaidItemsCount > 0 ? (
                        <CheckSquare size={16} className="text-purple-600" />
                      ) : (
                        <Square size={16} className="text-slate-400" />
                      )}
                    </button>
                  </th>
                  <th className="px-4 py-3.5">ক্যান্ডিডেট নাম</th>
                  <th className="px-4 py-3.5">পাসপোর্ট নং</th>
                  {/* 👤 স্টাফের কলাম (সকল স্টাফের জন্য সবসময় দৃশ্যমান) */}
                  <th className="px-4 py-3.5">স্টাফ (Staff)</th>
                  <th className="px-4 py-3.5">ট্রেড / ভিসা</th>
                  <th className="px-4 py-3.5 text-right">কমিশন টাকা</th>
                  <th className="px-4 py-3.5 text-center">স্ট্যাটাস</th>
                  <th className="px-4 py-3.5 text-center">পেমেন্ট অবস্থা</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-semibold">
                {filteredCommissions.map((item) => {
                  const isSelected = selectedIds.includes(item.id);
                  const isPaid = item.is_paid_to_staff;
                  const isUnlocked = item.status === "UNLOCKED";
                  const staffName = item.staff_name || item.passport_list?.staff || "N/A";

                  return (
                    <tr
                      key={item.id}
                      onClick={() => !isPaid && toggleSelect(item.id)}
                      className={`transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-purple-50/70"
                          : isPaid
                          ? "bg-emerald-50/20 text-slate-500"
                          : "hover:bg-slate-50/80"
                      }`}
                    >
                      <td className="px-4 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          disabled={isPaid}
                          onChange={() => toggleSelect(item.id)}
                          className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500 cursor-pointer disabled:opacity-30"
                        />
                      </td>

                      <td className="px-4 py-3">
                        <p className="font-black text-slate-900 uppercase text-xs">
                          {item.passport_list?.name || "N/A"}
                        </p>
                      </td>

                      <td className="px-4 py-3 font-mono font-bold text-blue-700">
                        🛂 {item.passport_list?.passport_no || "N/A"}
                      </td>

                      {/* 👤 স্টাফের নাম */}
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 text-slate-800 font-bold bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">
                          <User size={12} className="text-purple-600" />
                          {staffName}
                        </span>
                      </td>

                      <td className="px-4 py-3">
                        <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[10px] uppercase font-bold">
                          {item.passport_list?.category || "N/A"}
                        </span>
                      </td>

                      <td className="px-4 py-3 text-right font-black text-sm text-slate-900 font-mono">
                        {Number(item.amount || 0).toLocaleString()} ৳
                      </td>

                      <td className="px-4 py-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-wider ${
                            isUnlocked
                              ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                              : "bg-amber-100 text-amber-800 border border-amber-200"
                          }`}
                        >
                          {item.status || "LOCKED"}
                        </span>
                      </td>

                      <td className="px-4 py-3 text-center">
                        {isPaid ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-black text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-full border border-emerald-300">
                            <CheckCircle2 size={12} /> PAID
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-black text-rose-600 bg-rose-50 px-2.5 py-1 rounded-full border border-rose-200">
                            <AlertCircle size={12} /> UNPAID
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