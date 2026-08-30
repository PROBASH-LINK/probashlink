"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import toast, { Toaster } from "react-hot-toast";
import { useCountry } from "@/context/CountryContext";
import { Filter, RefreshCw, Target, Zap, FileSpreadsheet } from "lucide-react";

// কম্পোনেন্টসমূহ ইমপোর্ট (টেমপ্লেট মডাল রিমুভ করা হয়েছে)
import SmartCallModal from "@/components/dashboard/my-leads/SmartCallModal";
import { HistoryTimelineModal } from "@/components/dashboard/my-leads/LeadActionModals";
import LeadsListView from "@/components/dashboard/my-leads/LeadsListView";

export default function MyLeadsPage() {
  const router = useRouter();
  const { selectedCountry } = useCountry();

  const [leads, setLeads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<any>(null);

  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState("All");
  const [onlyUncalled, setOnlyUncalled] = useState(false);

  const [page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);

  const [escalatedLeads, setEscalatedLeads] = useState<any[]>([]);
  const [staffList, setStaffList] = useState<any[]>([]);

  const [dailyStats, setDailyStats] = useState({ assignedToday: 0, calledToday: 0, target: 25 });
  const [revealedPhones, setRevealedPhones] = useState<Record<number, boolean>>({});

  // মডাল স্টেটস
  const [isCallModalOpen, setIsCallModalOpen] = useState(false);
  const [activeCallLead, setActiveCallLead] = useState<any>(null);

  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [historyLead, setHistoryLead] = useState<any>(null);
  const [historyLogs, setHistoryLogs] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [isEODModalOpen, setIsEODModalOpen] = useState(false);
  const [isReassigningSLA, setIsReassigningSLA] = useState(false);

  const isSuperOrAdmin =
    currentUser?.role === "Admin" ||
    currentUser?.role === "Super Admin" ||
    currentUser?.role === "HR" ||
    currentUser?.role === "Super HR" ||
    currentUser?.username === "AI_Admin" ||
    currentUser?.username === "Shahin";

  const limit = isSuperOrAdmin ? 500 : 50;

  useEffect(() => {
    const session = localStorage.getItem("currentUser");
    if (!session) {
      router.replace("/management/login");
      return;
    }
    const user = JSON.parse(session);
    setCurrentUser(user);

    const isAdminAccess =
      user.role === "Admin" ||
      user.role === "HR" ||
      user.role === "Super Admin" ||
      user.role === "Super HR";

    if (isAdminAccess) {
      const missedLeads = JSON.parse(localStorage.getItem("escalatedLeads") || "[]");
      setEscalatedLeads(missedLeads);

      const fetchStaffs = async () => {
        const { data } = await supabase.from("staff_list").select("name, username, phone, on_ad").eq("on_ad", true);
        if (data) setStaffList(data);
      };
      fetchStaffs();
    }
  }, [router]);

  const fetchLeads = useCallback(async () => {
    setLoading(true);
    const sessionUser = JSON.parse(localStorage.getItem("currentUser") || "{}");

    const isAdminUser =
      sessionUser.role === "Admin" ||
      sessionUser.role === "Super Admin" ||
      sessionUser.role === "HR" ||
      sessionUser.role === "Super HR" ||
      sessionUser.username === "AI_Admin" ||
      sessionUser.username === "Shahin";

    const fetchLimit = isAdminUser ? 500 : 50;
    const from = page * fetchLimit;
    const to = from + fetchLimit - 1;

    let query = supabase.from("leads").select("*", { count: "estimated" });

    if (selectedCountry && selectedCountry !== "All") {
      query = query.or(`country.eq."${selectedCountry}",target_country.eq."${selectedCountry}",admin.eq."${selectedCountry}",admin.eq."AL ISLAH INT"`);
    }

    if (!isAdminUser && sessionUser.username) {
      query = query.ilike("assigned_to", sessionUser.username);
    }

    if (onlyUncalled) {
      query = query.eq("status", "New");
    } else if (filterStatus !== "All") {
      query = query.eq("status", filterStatus);
    }

    if (searchTerm.trim()) {
      query = query.or(`name.ilike.%${searchTerm.trim()}%,mobile.ilike.%${searchTerm.trim()}%,city.ilike.%${searchTerm.trim()}%`);
    }

    const { data, count, error } = await query.order("created_at", { ascending: false }).range(from, to);

    if (error) {
      setLeads([]);
      setTotalCount(0);
    } else if (data && data.length > 0) {
      const leadIds = data.map((l) => l.id);
      const { data: callLogs } = await supabase
        .from("lead_call_logs")
        .select("lead_id, duration_seconds, call_status, note, created_at")
        .in("lead_id", leadIds)
        .order("created_at", { ascending: false });

      const enrichedData = data.map((lead: any) => {
        const latestLog = callLogs?.find((log: any) => log.lead_id === lead.id);

        let responseTimeMins = null;
        if (latestLog) {
          const leadTime = new Date(lead.created_at).getTime();
          const callTime = new Date(latestLog.created_at).getTime();
          responseTimeMins = Math.max(0, Math.floor((callTime - leadTime) / 60000));
        }

        const isLast24h = Date.now() - new Date(lead.created_at).getTime() < 24 * 60 * 60 * 1000;
        return { ...lead, latestLog: latestLog || null, responseTimeMins, isLast24h };
      });

      setLeads(enrichedData);
      setTotalCount(count || 0);
    } else {
      setLeads([]);
      setTotalCount(0);
    }

    // প্রগ্রেস হিসাব (বাংলাদেশ সময় রাত ১২:০০ AM থেকে রাত ১২:০০ AM)
    const dhakaToday = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date());
    const startOfDayIso = new Date(`${dhakaToday}T00:00:00+06:00`).toISOString();

    let targetQuery = supabase.from("leads").select("id, status, created_at").gte("created_at", startOfDayIso);
    if (!isAdminUser && sessionUser.username) {
      targetQuery = targetQuery.ilike("assigned_to", sessionUser.username);
    }
    const { data: todayAllLeads } = await targetQuery;

    let callLogQuery = supabase.from("lead_call_logs").select("lead_id, created_at").gte("created_at", startOfDayIso);
    if (!isAdminUser && sessionUser.username) {
      callLogQuery = callLogQuery.ilike("staff_username", sessionUser.username);
    }
    const { data: todayLogs } = await callLogQuery;

    if (todayAllLeads) {
      const assignedToday = todayAllLeads.length;
      const processedLeadIds = new Set<number>();

      todayLogs?.forEach((log) => {
        if (log.lead_id) processedLeadIds.add(log.lead_id);
      });
      todayAllLeads.forEach((l) => {
        if (l.status !== "New") processedLeadIds.add(l.id);
      });

      const calledToday = processedLeadIds.size;
      setDailyStats({
        assignedToday,
        calledToday,
        target: Math.max(assignedToday, 25)
      });
    }

    setLoading(false);
  }, [page, searchTerm, selectedCountry, filterStatus, onlyUncalled]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchLeads();
    }, 300);
    return () => clearTimeout(timer);
  }, [fetchLeads, selectedCountry]);

  // SLA অটো রি-অ্যাসাইন
  const triggerAutoReassignSLA = useCallback(async () => {
    try {
      setIsReassigningSLA(true);
      const res = await fetch(`/api/cron/reassign-sla?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) return;

      const text = await res.text();
      let data: any = null;
      try {
        data = JSON.parse(text);
      } catch {
        return;
      }

      if (data && data.reassignedCount > 0) {
        toast.success(`⚡ ${data.reassignedCount}টি SLA এক্সপায়ার্ড লিড নতুন স্টাফের কাছে রি-অ্যাসাইন হয়েছে!`, {
          icon: "🔄",
          duration: 4000
        });
        fetchLeads();
      }
    } catch (e) {
      console.error("Auto SLA trigger error:", e);
    } finally {
      setIsReassigningSLA(false);
    }
  }, [fetchLeads]);

  useEffect(() => {
    const interval = setInterval(() => {
      const hasExpired = leads.some(
        (l) => l.status === "New" && Date.now() - new Date(l.created_at).getTime() >= 20 * 60 * 1000
      );
      if (hasExpired) {
        triggerAutoReassignSLA();
      }
    }, 15000);

    return () => clearInterval(interval);
  }, [leads, triggerAutoReassignSLA]);

  // রিয়েলটাইম সাবস্ক্রিপশন
  useEffect(() => {
    const channel = supabase
      .channel("realtime-leads-channel")
      .on("postgres_changes", { event: "*", schema: "public", table: "leads" }, (payload) => {
        fetchLeads();
        if (payload.eventType === "INSERT") {
          toast.success("🔔 নতুন লিড এসেছে!", { icon: "🔥", duration: 4000 });
        }
      })
      .subscribe();

    const autoInterval = setInterval(() => {
      fetchLeads();
    }, 25000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(autoInterval);
    };
  }, [fetchLeads]);

  // ম্যাজিক লিংক ডিটেক্টর
  useEffect(() => {
    if (leads.length > 0 && typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("action") === "call") {
        const leadId = params.get("id");
        const targetLead = leads.find((l) => l.id.toString() === leadId);
        if (targetLead) {
          setActiveCallLead(targetLead);
          setIsCallModalOpen(true);
        }
      }
    }
  }, [leads]);

  const togglePhoneReveal = (leadId: number) => {
    setRevealedPhones((prev) => ({ ...prev, [leadId]: !prev[leadId] }));
  };

  const openHistoryModal = async (lead: any) => {
    setHistoryLead(lead);
    setIsHistoryOpen(true);
    setLoadingHistory(true);
    const { data } = await supabase
      .from("lead_call_logs")
      .select("*")
      .eq("lead_id", lead.id)
      .order("created_at", { ascending: false });
    setHistoryLogs(data || []);
    setLoadingHistory(false);
  };

  const handleStatusChange = async (id: number, newStatus: string) => {
    setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, status: newStatus } : l)));
    try {
      const { error } = await supabase.from("leads").update({ status: newStatus }).eq("id", id);
      if (error) {
        const res = await fetch("/api/lead/update-status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, status: newStatus })
        });
        if (!res.ok) {
          toast.error("স্ট্যাটাস আপডেট ব্যর্থ হয়েছে!");
          fetchLeads();
          return;
        }
      }
      toast.success(`স্ট্যাটাস '${newStatus}' আপডেট হয়েছে!`);
      setTimeout(() => fetchLeads(), 300);
    } catch (err) {
      toast.error("স্ট্যাটাস আপডেট ব্যর্থ হয়েছে!");
      fetchLeads();
    }
  };

  const assignMissedLead = async (lead: any, staffUsername: string) => {
    if (!staffUsername) return;

    const { data: newLead, error } = await supabase
      .from("leads")
      .insert({
        name: lead.full_name,
        mobile: lead.phone_number,
        city: lead.city || "Not Provided",
        target_country: lead.target_country || lead.city || selectedCountry || "Saudi Arabia",
        source: "manual_assigned",
        assigned_to: staffUsername,
        status: "New",
        country: selectedCountry || "Saudi Arabia"
      })
      .select()
      .single();

    if (!error && newLead) {
      const updatedEscalated = escalatedLeads.filter((l) => l.phone_number !== lead.phone_number);
      setEscalatedLeads(updatedEscalated);
      localStorage.setItem("escalatedLeads", JSON.stringify(updatedEscalated));

      toast.success(`সফলভাবে ${staffUsername} কে অ্যাসাইন করা হয়েছে!`);
      fetchLeads();

      try {
        const staffData = staffList.find((s) => s.username === staffUsername);
        if (staffData?.phone) {
          let phone = staffData.phone.replace(/\D/g, "");
          if (phone.length === 11 && phone.startsWith("01")) phone = "88" + phone;

          const magicLink = `https://www.alislahint.com/management/dashboard/my-leads?action=call&id=${newLead.id}&u=${staffUsername}&key=alislah_auth_1628`;
          const message = `🎯 *New Lead Assigned!*\n\nনতুন লিড এসেছে, দ্রুত কল করুন।\n\n👤 ক্লায়েন্টের নাম: ${lead.full_name}\n📱 মোবাইল: ${lead.phone_number}\n\n🔗 *কল করতে ক্লিক করুন:*\n${magicLink}`;

          const params = new URLSearchParams();
          params.append("token", "u5vg1nipbiuzwz34");
          params.append("to", "+" + phone);
          params.append("body", message);

          await fetch(`https://api.ultramsg.com/instance165608/messages/chat`, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: params.toString()
          });
        }
      } catch (err) {
        console.error("WhatsApp error:", err);
      }
    }
  };

  const progressPercent =
    dailyStats.assignedToday > 0 ? Math.min(100, Math.round((dailyStats.calledToday / dailyStats.assignedToday) * 100)) : 0;

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-20 font-sans relative">
      <Toaster position="top-center" />

      {/* Header */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-20 px-4 py-4 mb-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
          <div>
            <p className="text-gray-400 text-[10px] uppercase font-black tracking-widest mb-0.5">Live CRM Calling Hub</p>
            <h1 className="text-xl font-black text-gray-800 flex items-center gap-2">
              My Leads <span className="text-blue-600">({selectedCountry})</span>
              <span className="bg-blue-100 text-blue-600 px-2.5 py-0.5 rounded-full text-xs font-bold">{totalCount}</span>
            </h1>
          </div>

          <div className="flex flex-col sm:flex-row w-full md:w-auto gap-3 items-center">
            <button
              onClick={() => {
                setOnlyUncalled(!onlyUncalled);
                setPage(0);
              }}
              className={`px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer shadow-sm ${
                onlyUncalled
                  ? "bg-amber-500 text-white shadow-amber-200 scale-105"
                  : "bg-white text-slate-700 hover:bg-slate-100 border border-slate-200"
              }`}
            >
              <Zap size={14} className={onlyUncalled ? "text-white" : "text-amber-500"} />
              {onlyUncalled ? "Showing Uncalled Only" : "⚡ Only Uncalled (New)"}
            </button>

            <input
              type="text"
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(0);
              }}
              placeholder="Search name, mobile..."
              className="w-full sm:w-48 border bg-gray-50 px-4 py-2 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500 shadow-sm transition-all"
            />

            <div className="relative w-full sm:w-auto">
              <select
                disabled={onlyUncalled}
                value={filterStatus}
                onChange={(e) => {
                  setFilterStatus(e.target.value);
                  setPage(0);
                }}
                className="w-full sm:w-44 appearance-none border bg-gray-50 pl-9 pr-4 py-2 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500 shadow-sm transition-all font-bold text-gray-600 cursor-pointer disabled:opacity-50"
              >
                <option value="All">🌍 All Leads</option>
                <option value="New">🆕 New</option>
                <option value="Contacted">📞 Contacted</option>
                <option value="Interested">🔥 Interested</option>
                <option value="Will Visit Office">🏢 Office Visit</option>
                <option value="Not Interested">🚫 Not Interested</option>
              </select>
              <Filter size={14} className="absolute left-3 top-3 text-gray-400 pointer-events-none" />
            </div>

            <button
              onClick={fetchLeads}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-xl text-sm font-bold shadow-md transition whitespace-nowrap cursor-pointer flex items-center gap-1.5"
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto w-full px-4">
        {/* দৈনিক টার্গেট প্রগ্রেস বার ও EOD বাটন */}
        <div className="mb-6 bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 text-white rounded-2xl p-5 shadow-lg relative overflow-hidden">
          <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
              <span className="text-xs font-black uppercase tracking-widest bg-white/20 px-2.5 py-1 rounded-md mb-2 inline-flex items-center gap-1.5 w-fit">
                <Target size={14} /> Today's Processing Target (12:00 AM - 12:00 AM)
              </span>
              <h2 className="text-xl font-black">
                {dailyStats.calledToday} / {dailyStats.assignedToday} Leads Processed ({progressPercent}%)
              </h2>
              <p className="text-xs text-blue-100 mt-1">
                {dailyStats.assignedToday - dailyStats.calledToday > 0
                  ? `⚡ আপনার আজকের আরও ${dailyStats.assignedToday - dailyStats.calledToday}টি লিডে কল/আপডেট দেওয়া বাকি আছে।`
                  : "🔥 চমৎকার! আপনার আজকের সমস্ত লিডে কল সম্পন্ন হয়েছে।"}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full md:w-auto">
              <div className="w-full sm:w-56 bg-black/20 p-2.5 rounded-xl">
                <div className="flex justify-between text-xs font-bold mb-1">
                  <span>Daily Progress</span>
                  <span>{progressPercent}%</span>
                </div>
                <div className="w-full bg-white/30 h-2.5 rounded-full overflow-hidden">
                  <div className="bg-white h-full transition-all duration-500 rounded-full" style={{ width: `${progressPercent}%` }}></div>
                </div>
              </div>

              <button
                onClick={() => setIsEODModalOpen(true)}
                className="bg-white hover:bg-slate-100 text-slate-900 px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider shadow-md transition flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap active:scale-95"
              >
                <FileSpreadsheet size={15} className="text-blue-600" /> Submit EOD Report
              </button>
            </div>
          </div>
        </div>

        {/* মেইন লিডস তালিকা */}
        <LeadsListView
          leads={leads}
          loading={loading}
          page={page}
          setPage={setPage}
          limit={limit}
          totalCount={totalCount}
          currentUser={currentUser}
          revealedPhones={revealedPhones}
          togglePhoneReveal={togglePhoneReveal}
          triggerAutoReassignSLA={triggerAutoReassignSLA}
          isReassigningSLA={isReassigningSLA}
          onOpenCall={(lead) => {
            setActiveCallLead(lead);
            setIsCallModalOpen(true);
          }}
          onOpenHistory={openHistoryModal}
          onStatusChange={handleStatusChange}
          escalatedLeads={escalatedLeads}
          staffList={staffList}
          onAssignMissedLead={assignMissedLead}
        />
      </div>

      {/* স্মার্ট কল ফিডব্যাক মডাল */}
      <SmartCallModal
        isOpen={isCallModalOpen}
        onClose={() => setIsCallModalOpen(false)}
        lead={activeCallLead}
        currentUser={currentUser}
        selectedCountry={selectedCountry}
        onSuccess={fetchLeads}
      />

      {/* কল হিস্ট্রি টাইমলাইন মডাল */}
      <HistoryTimelineModal
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        lead={historyLead}
        historyLogs={historyLogs}
        loadingHistory={loadingHistory}
      />
    </div>
  );
}