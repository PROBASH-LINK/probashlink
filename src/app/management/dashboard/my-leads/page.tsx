// ফাইল পাথ: src/app/management/dashboard/my-leads/page.tsx
"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import toast, { Toaster } from "react-hot-toast";
import { useCountry } from "@/context/CountryContext";
import { Filter, RefreshCw, Zap, Volume2, VolumeX } from "lucide-react";

// কম্পোনেন্টসমূহ ইমপোর্ট
import SmartCallModal from "@/components/dashboard/my-leads/SmartCallModal";
import { HistoryTimelineModal } from "@/components/dashboard/my-leads/LeadActionModals";
import LeadsListView from "@/components/dashboard/my-leads/LeadsListView";

// =========================================================================
// 🔔 ১০০% মোবাইল ও ডিভাইস ফ্রেন্ডলি সাউন্ড ও ভাইব্রেশন ইঞ্জিন (Web Audio API)
// =========================================================================
const playLeadNotificationSound = () => {
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;

    const ctx = new AudioContextClass();
    if (ctx.state === "suspended") {
      ctx.resume();
    }

    const now = ctx.currentTime;

    // টোন ১ (D5 - 587.33 Hz)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(587.33, now);
    gain1.gain.setValueAtTime(0.4, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.25);

    // টোন ২ (A5 - 880 Hz)
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(880, now + 0.15);
    gain2.gain.setValueAtTime(0.5, now + 0.15);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.15);
    osc2.stop(now + 0.45);

    // টোন ৩ (D6 - 1174.66 Hz - ক্রিস্টাল বেল)
    const osc3 = ctx.createOscillator();
    const gain3 = ctx.createGain();
    osc3.type = "sine";
    osc3.frequency.setValueAtTime(1174.66, now + 0.3);
    gain3.gain.setValueAtTime(0.6, now + 0.3);
    gain3.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);
    osc3.connect(gain3);
    gain3.connect(ctx.destination);
    osc3.start(now + 0.3);
    osc3.stop(now + 1.2);

    // 📳 মোবাইলে ভাইব্রেশন অ্যালার্ট
    if (typeof navigator !== "undefined" && navigator.vibrate) {
      navigator.vibrate([300, 100, 300, 100, 500]);
    }
  } catch (err) {
    console.error("Audio playback error:", err);
  }
};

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

  const [revealedPhones, setRevealedPhones] = useState<Record<number, boolean>>({});

  // অডিও সক্রিয় স্টেট
  const [isAudioUnlocked, setIsAudioUnlocked] = useState(false);

  // মডাল স্টেটস
  const [isCallModalOpen, setIsCallModalOpen] = useState(false);
  const [activeCallLead, setActiveCallLead] = useState<any>(null);

  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [historyLead, setHistoryLead] = useState<any>(null);
  const [historyLogs, setHistoryLogs] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [isReassigningSLA, setIsReassigningSLA] = useState(false);

  const isSuperOrAdmin =
    currentUser?.role === "Admin" ||
    currentUser?.role === "Super Admin" ||
    currentUser?.role === "HR" ||
    currentUser?.role === "Super HR" ||
    currentUser?.username === "AI_Admin" ||
    currentUser?.username === "Shahin";

  const limit = isSuperOrAdmin ? 500 : 50;

  // 🔓 মোবাইলে প্রথম টাচ বা ক্লিকে অডিও পারমিশন আনলক করা
  useEffect(() => {
    const unlockAudioContext = () => {
      try {
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioContextClass) {
          const ctx = new AudioContextClass();
          if (ctx.state === "suspended") {
            ctx.resume();
          }
          setIsAudioUnlocked(true);
        }
      } catch (e) {
        // Ignore
      }
    };

    window.addEventListener("click", unlockAudioContext, { once: true });
    window.addEventListener("touchstart", unlockAudioContext, { once: true });

    return () => {
      window.removeEventListener("click", unlockAudioContext);
      window.removeEventListener("touchstart", unlockAudioContext);
    };
  }, []);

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

    setLoading(false);
  }, [page, searchTerm, selectedCountry, filterStatus, onlyUncalled]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchLeads();
    }, 300);
    return () => clearTimeout(timer);
  }, [fetchLeads, selectedCountry]);

  // 🔄 SLA অটো/ম্যানুয়াল রি-অ্যাসাইন ফাংশন
  const triggerAutoReassignSLA = useCallback(async (targetLeadId?: number) => {
    try {
      setIsReassigningSLA(true);
      const url = targetLeadId 
        ? `/api/cron/reassign-sla?lead_id=${targetLeadId}&t=${Date.now()}`
        : `/api/cron/reassign-sla?t=${Date.now()}`;

      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) return;

      const data = await res.json();
      if (data && data.reassignedCount > 0) {
        toast.success(`⚡ ${data.reassignedCount}টি SLA এক্সপায়ার্ড লিড নতুন স্টাফের কাছে রি-অ্যাসাইন হয়েছে!`, {
          icon: "🔄",
          duration: 4000
        });
        fetchLeads();
      } else if (targetLeadId) {
        toast("কোনো যোগ্য স্টাফ পাওয়া যায়নি অথবা লিডটি অলরেডি কল করা হয়েছে।", { icon: "ℹ️" });
      }
    } catch (e) {
      console.error("Auto SLA trigger error:", e);
    } finally {
      setIsReassigningSLA(false);
    }
  }, [fetchLeads]);

  // ২০ মিনিট পূর্ণ হলে প্রতি ১৫ সেকেন্ডে ব্যাকগ্রাউন্ড চেক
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

  // =========================================================================
  // ⚡ রিয়েল-টাইম লিসেনার (INSERT + UPDATE ইভেন্ট হ্যান্ডলিং)
  // =========================================================================
  useEffect(() => {
    const channel = supabase
      .channel("realtime-leads-channel")
      // ১. একদম নতুন ফ্রেশ লিড আসলে
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "leads" }, (payload) => {
        fetchLeads();
        
        const newLead = payload.new;
        const currentStaffUser = currentUser?.username?.toLowerCase().trim();
        const assignedStaffUser = (newLead?.assigned_to || "").toLowerCase().trim();

        const isMyLead = isSuperOrAdmin || (currentStaffUser && currentStaffUser === assignedStaffUser);

        if (isMyLead) {
          playLeadNotificationSound(); // 🔔 সাউন্ড ও ভাইব্রেশন
          toast.success(`🔔 নতুন লিড এসেছে: ${newLead.name || "Client"}!`, {
            icon: "🔥",
            duration: 6000,
            style: {
              background: "#1e293b",
              color: "#fff",
              fontWeight: "bold",
              border: "2px solid #22c55e"
            }
          });
        }
      })
      // ২. SLA Reset হয়ে লিড রি-অ্যাসাইন হলে (UPDATE ইভেন্ট)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "leads" }, (payload) => {
        fetchLeads();

        const updatedLead = payload.new;
        const currentStaffUser = currentUser?.username?.toLowerCase().trim();
        const assignedStaffUser = (updatedLead?.assigned_to || "").toLowerCase().trim();

        const isMyLead = isSuperOrAdmin || (currentStaffUser && currentStaffUser === assignedStaffUser);
        
        // যদি স্ট্যাটাস New থাকে এবং created_at শেষ ৬০ সেকেন্ডের মধ্যে রিসেট হয়ে থাকে
        const isRecentlyReset = 
          updatedLead?.status === "New" &&
          (Date.now() - new Date(updatedLead.created_at).getTime() < 60000);

        if (isMyLead && isRecentlyReset) {
          playLeadNotificationSound(); // 🔔 সাথে সাথে সাউন্ড ও ভাইব্রেশন বাজবে
          toast.success(`⚡ রি-অ্যাসাইন লিড এসেছে: ${updatedLead.name || "Client"}! (SLA Reset)`, {
            icon: "⚡",
            duration: 6000,
            style: {
              background: "#1e293b",
              color: "#fff",
              fontWeight: "bold",
              border: "2px solid #3b82f6"
            }
          });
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
  }, [fetchLeads, currentUser, isSuperOrAdmin]);

  // ৩০ মিনিট পূর্ণ হলে ব্যাকগ্রাউন্ড রি-অ্যাসাইন চেক
  useEffect(() => {
    const interval = setInterval(() => {
      const hasExpired = leads.some(
        // 🚀 আপডেট: ২০ মিনিটের জায়গায় ৩০ মিনিট (30 * 60 * 1000)
        (l) => l.status === "New" && Date.now() - new Date(l.created_at).getTime() >= 30 * 60 * 1000
      );
      if (hasExpired) {
        triggerAutoReassignSLA();
      }
    }, 15000);

    return () => clearInterval(interval);
  }, [leads, triggerAutoReassignSLA]);
  
  // =========================================================================
  // ⚡ রিয়েল-টাইম লিসেনার + নির্দিষ্ট স্টাফের ফোনে সাউন্ড ও ভাইব্রেশন বাজানো
  // =========================================================================
  useEffect(() => {
    const channel = supabase
      .channel("realtime-leads-channel")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "leads" }, (payload) => {
        fetchLeads();
        
        const newLead = payload.new;
        const currentStaffUser = currentUser?.username?.toLowerCase().trim();
        const assignedStaffUser = (newLead?.assigned_to || "").toLowerCase().trim();

        // 🔔 শুধুমাত্র যে স্টাফের কাছে লিডটি গেছে (অথবা অ্যাডমিনের ফোনে) সাউন্ড বাজবে
        const isMyLead = isSuperOrAdmin || (currentStaffUser && currentStaffUser === assignedStaffUser);

        if (isMyLead) {
          playLeadNotificationSound(); // সাউন্ড ও ভাইব্রেশন প্লে
          toast.success(`🔔 নতুন লিড এসেছে: ${newLead.name || "Client"}!`, {
            icon: "🔥",
            duration: 6000,
            style: {
              background: "#1e293b",
              color: "#fff",
              fontWeight: "bold",
              border: "2px solid #22c55e"
            }
          });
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
  }, [fetchLeads, currentUser, isSuperOrAdmin]);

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

          <div className="flex flex-col sm:flex-row w-full md:w-auto gap-2.5 items-center">
            
            {/* 🔔 ১-ক্লিক অডিও টেস্ট বাটন */}
            <button
              onClick={() => {
                playLeadNotificationSound();
                setIsAudioUnlocked(true);
                toast.success("🔔 অডিও অ্যালার্ট সক্রিয় ও টেস্ট করা হয়েছে!");
              }}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                isAudioUnlocked ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-amber-50 text-amber-700 border border-amber-200 animate-pulse"
              }`}
              title="Click to test & enable lead ringtone"
            >
              {isAudioUnlocked ? <Volume2 size={14} className="text-emerald-600" /> : <VolumeX size={14} className="text-amber-600" />}
              <span>{isAudioUnlocked ? "Sound: Active" : "Enable Sound"}</span>
            </button>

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
        {/* মিসড লিড সেকশন */}
        {isSuperOrAdmin && escalatedLeads.length > 0 && (
          <div className="mb-8 bg-red-50 border-2 border-red-200 rounded-2xl p-4 md:p-6 shadow-sm">
            <div className="flex items-center gap-2 mb-4">
              <span className="text-2xl">⚠️</span>
              <h2 className="text-lg font-black text-red-700 uppercase tracking-wide">Missed Leads (Action Required)</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {escalatedLeads.map((lead, index) => (
                <div key={index} className="bg-white border border-red-100 p-4 rounded-xl shadow-sm hover:shadow-md transition">
                  <h3 className="font-extrabold text-gray-800 uppercase">{lead.full_name}</h3>
                  <p className="text-sm font-mono font-bold text-red-600 mt-1">{lead.phone_number}</p>
                  <select
                    onChange={(e) => assignMissedLead(lead, e.target.value)}
                    className="w-full border border-gray-200 bg-gray-50 p-2 mt-4 rounded-lg text-xs font-bold outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                  >
                    <option value="">+ Assign To Active Staff...</option>
                    {staffList.map((s) => (
                      <option key={s.username} value={s.username}>{s.name}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        )}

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