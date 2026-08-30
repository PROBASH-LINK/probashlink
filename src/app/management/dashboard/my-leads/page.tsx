// ফাইল পাথ: src/app/management/dashboard/my-leads/page.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import toast, { Toaster } from "react-hot-toast"; 
import { useCountry } from "@/context/CountryContext"; 
import { 
  Loader2, X, PhoneCall, Timer, Save, PhoneForwarded, Filter, 
  MessageSquare, Eye, EyeOff, History, Sparkles, Calendar, MapPin, 
  FileText, Flame, AlertTriangle, Clock, Target, Zap, RefreshCw 
} from "lucide-react"; 

// 🎯 ১. কুইক-নোট প্রিসেট ট্যাগ
const QUICK_NOTES = [
  "🛂 পাসপোর্ট বানাচ্ছে",
  "💰 টাকা জোগাড় করছে",
  "🚗 ড্রাইভিং ভিসা আগ্রহী",
  "👨‍👩‍👧 পরিবারের সাথে আলোচনা",
  "🏥 মেডিকেল করতে যাবে",
  "📍 অফিস ভিজিট করবে",
  "📞 পরে কল দিতে বলেছে"
];

export default function MyLeadsPage() {
  const router = useRouter();
  const { selectedCountry } = useCountry();

  const [leads, setLeads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<any>(null);
  
  // ফিল্টার ও পেজিনেশন
  const [searchTerm, setSearchTerm] = useState(""); 
  const [filterStatus, setFilterStatus] = useState("All"); 
  const [page, setPage] = useState(0); 
  const [totalCount, setTotalCount] = useState(0);

  const [escalatedLeads, setEscalatedLeads] = useState<any[]>([]);
  const [staffList, setStaffList] = useState<any[]>([]);

  // 🎯 ৮. দৈনিক টার্গেট ও প্রগ্রেস বার স্টেট (রাত ১২টা - রাত ১২টা সাইকেল)
  const [dailyStats, setDailyStats] = useState({ assignedToday: 0, calledToday: 0, target: 25 });

  // 🎯 ৭. ফোন মাস্কিং স্টেট (Click to Reveal)
  const [revealedPhones, setRevealedPhones] = useState<Record<number, boolean>>({});

  // 🎯 ৬. কল হিস্ট্রি টাইমলাইন মডাল স্টেটস
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [historyLead, setHistoryLead] = useState<any>(null);
  const [historyLogs, setHistoryLogs] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // 🎯 ২. WhatsApp কুইক টেমপ্লেট মডাল স্টেটস
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
  const [templateLead, setTemplateLead] = useState<any>(null);

  // স্মার্ট কল ট্র্যাকার স্টেটস
  const [isCallModalOpen, setIsCallModalOpen] = useState(false);
  const [activeCallLead, setActiveCallLead] = useState<any>(null);
  const [callTimer, setCallTimer] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [callStartTime, setCallStartTime] = useState<number | null>(null);

  const [callStatus, setCallStatus] = useState("Talked Successfully");
  const [callNote, setCallNote] = useState("");
  const [followupDate, setFollowupDate] = useState("");
  const [visitDate, setVisitDate] = useState(""); // 🎯 ৫. অফিস ভিজিট ডেট
  const [isSavingFeedback, setIsSavingFeedback] = useState(false);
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
            const { data } = await supabase
              .from('staff_list')
              .select('name, username, phone, on_ad')
              .eq('on_ad', true);
            if (data) setStaffList(data);
        };
        fetchStaffs();
    }
  }, [router]);

  // লিড ও প্রগ্রেস ফেচিং লজিক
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

    let query = supabase
      .from('leads')
      .select('*', { count: 'estimated' });

    if (selectedCountry && selectedCountry !== "All") {
      query = query.or(`country.eq."${selectedCountry}",target_country.eq."${selectedCountry}",admin.eq."${selectedCountry}",admin.eq."AL ISLAH INT"`);
    }

    if (!isAdminUser && sessionUser.username) {
      query = query.ilike('assigned_to', sessionUser.username);
    }

    if (filterStatus !== "All") {
      query = query.eq('status', filterStatus);
    }

    if (searchTerm.trim()) {
      query = query.or(`name.ilike.%${searchTerm.trim()}%,mobile.ilike.%${searchTerm.trim()}%,city.ilike.%${searchTerm.trim()}%`);
    }

    const { data, count, error } = await query.order('created_at', { ascending: false }).range(from, to);

    if (error) {
        console.error("Fetch Leads Error:", error.message || error);
        setLeads([]);
        setTotalCount(0);
    } else if (data && data.length > 0) {
        const leadIds = data.map(l => l.id);
        const { data: callLogs } = await supabase
            .from('lead_call_logs')
            .select('lead_id, duration_seconds, call_status, note, created_at')
            .in('lead_id', leadIds)
            .order('created_at', { ascending: false });

        const enrichedData = data.map((lead: any) => {
            const latestLog = callLogs?.find((log: any) => log.lead_id === lead.id);
            
            let responseTimeMins = null;
            if (latestLog) {
                const leadTime = new Date(lead.created_at).getTime();
                const callTime = new Date(latestLog.created_at).getTime();
                responseTimeMins = Math.max(0, Math.floor((callTime - leadTime) / 60000));
            }
            
            const isLast24h = (Date.now() - new Date(lead.created_at).getTime()) < (24 * 60 * 60 * 1000);

            return { ...lead, latestLog: latestLog || null, responseTimeMins, isLast24h };
        });

        setLeads(enrichedData);
        setTotalCount(count || 0);
    } else {
        setLeads([]);
        setTotalCount(0);
    }

    // বাংলাদেশ সময় রাত ১২:০০ AM থেকে রাত ১২:০০ AM পর্যন্ত প্রগ্রেস হিসাব
    const dhakaToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
    const startOfDayIso = new Date(`${dhakaToday}T00:00:00+06:00`).toISOString();

    let targetQuery = supabase.from('leads').select('id, status, created_at').gte('created_at', startOfDayIso);
    if (!isAdminUser && sessionUser.username) {
      targetQuery = targetQuery.ilike('assigned_to', sessionUser.username);
    }
    const { data: todayAllLeads } = await targetQuery;

    let callLogQuery = supabase.from('lead_call_logs').select('lead_id, created_at').gte('created_at', startOfDayIso);
    if (!isAdminUser && sessionUser.username) {
      callLogQuery = callLogQuery.ilike('staff_username', sessionUser.username);
    }
    const { data: todayLogs } = await callLogQuery;

    if (todayAllLeads) {
      const assignedToday = todayAllLeads.length;
      const processedLeadIds = new Set<number>();

      todayLogs?.forEach(log => {
        if (log.lead_id) processedLeadIds.add(log.lead_id);
      });

      todayAllLeads.forEach(l => {
        if (l.status !== 'New') processedLeadIds.add(l.id);
      });

      const calledToday = processedLeadIds.size;
      setDailyStats({ 
        assignedToday, 
        calledToday, 
        target: Math.max(assignedToday, 25) 
      });
    }

    setLoading(false);
  }, [page, searchTerm, selectedCountry, filterStatus]);

  useEffect(() => {
    const timer = setTimeout(() => { fetchLeads(); }, 300);
    return () => clearTimeout(timer);
  }, [fetchLeads, selectedCountry]);

  // ⚡ ২০ মিনিট পার হওয়া লিড স্বয়ংক্রিয় ব্যাকগ্রাউন্ড রি-অ্যাসাইন ফাংশন
  const triggerAutoReassignSLA = useCallback(async () => {
    try {
      setIsReassigningSLA(true);
      const res = await fetch(`/api/cron/reassign-sla?t=${Date.now()}`, { cache: 'no-store' });
      const data = await res.json();
      if (data && data.reassignedCount > 0) {
        toast.success(`⚡ ${data.reassignedCount}টি SLA এক্সপায়ার্ড লিড নতুন স্টাফের কাছে রি-অ্যাসাইন হয়েছে!`, { icon: "🔄", duration: 4000 });
        fetchLeads();
      }
    } catch (e) {
      console.error("Auto SLA trigger error:", e);
    } finally {
      setIsReassigningSLA(false);
    }
  }, [fetchLeads]);

  // প্রতি ১৫ সেকেন্ডে ব্যাকগ্রাউন্ডে স্বয়ংক্রিয় রি-অ্যাসাইন চেক
  useEffect(() => {
    const interval = setInterval(() => {
      const hasExpired = leads.some(
        l => l.status === "New" && (Date.now() - new Date(l.created_at).getTime()) >= 20 * 60 * 1000
      );
      if (hasExpired) {
        triggerAutoReassignSLA();
      }
    }, 15000);

    return () => clearInterval(interval);
  }, [leads, triggerAutoReassignSLA]);

  // রিয়েল-টাইম ডাটাবেজ লিসেনার
  useEffect(() => {
    const channel = supabase
      .channel('realtime-leads-channel')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'leads' },
        (payload) => {
          fetchLeads();
          if (payload.eventType === 'INSERT') {
            toast.success("🔔 নতুন লিড এসেছে!", { icon: "🔥", duration: 4000 });
          }
        }
      )
      .subscribe();

    const autoInterval = setInterval(() => { fetchLeads(); }, 25000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(autoInterval);
    };
  }, [fetchLeads]);

  // ম্যাজিক লিংক ডিটেক্টর
  useEffect(() => {
      if (leads.length > 0 && typeof window !== "undefined") {
          const params = new URLSearchParams(window.location.search);
          if (params.get('action') === 'call') {
              const leadId = params.get('id');
              const targetLead = leads.find(l => l.id.toString() === leadId);
              if (targetLead) {
                  openCallModal(targetLead);
              }
          }
      }
  }, [leads]);

  // স্মার্ট কল টাইমার
  useEffect(() => {
      let interval: NodeJS.Timeout;

      if (isTimerRunning && callStartTime) {
          interval = setInterval(() => { 
              setCallTimer(Math.floor((Date.now() - callStartTime) / 1000)); 
          }, 1000);
      }

      const handleVisibilityChange = () => {
          if (document.visibilityState === 'visible' && isTimerRunning) {
              setIsTimerRunning(false);
              setCallStartTime(null);
              toast.success("কল সম্পন্ন হয়েছে!", { icon: "⏱️" });
          }
      };

      if (isTimerRunning) {
          document.addEventListener('visibilitychange', handleVisibilityChange);
      }

      return () => {
          clearInterval(interval);
          document.removeEventListener('visibilitychange', handleVisibilityChange);
      };
  }, [isTimerRunning, callStartTime]);

  const formatTime = (seconds: number) => {
      const m = Math.floor(seconds / 60).toString().padStart(2, '0');
      const s = (seconds % 60).toString().padStart(2, '0');
      return `${m}:${s}`;
  };

  const formatDurationStr = (seconds: number) => {
    if (!seconds) return "0s";
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return m > 0 ? `${m}m ${s}s` : `${s}s`;
  };

  const formatResponseTime = (mins: number) => {
    if (mins < 1) return "Instant (<1m)";
    if (mins < 60) return `${mins} Min`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}h ${m}m`;
  };

  const getResponseColor = (mins: number) => {
      if (mins <= 3) return "text-emerald-600 bg-emerald-50 px-1 rounded font-black";
      if (mins <= 5) return "text-blue-600 bg-blue-50 px-1 rounded font-bold";
      return "text-red-500 bg-red-50 px-1 rounded font-bold";
  };

  // 🎯 ৭. ফোন মাস্কিং ও রিভিল লজিক
  const maskPhone = (phone: string, leadId: number) => {
      if (revealedPhones[leadId]) return phone;
      if (!phone || phone.length < 11) return phone;
      return phone.slice(0, 4) + "***" + phone.slice(-4);
  };

  const togglePhoneReveal = (leadId: number) => {
      setRevealedPhones(prev => ({ ...prev, [leadId]: !prev[leadId] }));
  };

  const cleanPhone = (phone: any) => {
    if (!phone) return "";
    const digitsOnly = String(phone).replace(/\D/g, "");
    if (digitsOnly.startsWith("88")) return "+" + digitsOnly;
    return "+88" + digitsOnly;
  };

  // 🎯 ৪. লাইভ SLA কাউন্টডাউন রেন্ডারার
  const renderSLACountdown = (createdAt: string, status: string) => {
    if (status !== "New") return null;

    const elapsedMins = (Date.now() - new Date(createdAt).getTime()) / (1000 * 60);
    const remainingMins = Math.max(0, Math.round(20 - elapsedMins));

    if (remainingMins === 0) {
      return (
        <button
          onClick={(e) => { e.stopPropagation(); triggerAutoReassignSLA(); }}
          disabled={isReassigningSLA}
          className="text-[9px] font-black bg-red-600 hover:bg-red-700 text-white px-2 py-0.5 rounded-md uppercase animate-pulse flex items-center gap-1 w-fit cursor-pointer shadow-sm"
          title="Click to trigger instant reassignment"
        >
          {isReassigningSLA ? <Loader2 size={10} className="animate-spin" /> : <AlertTriangle size={10} />}
          SLA Expired (Reassign Now)
        </button>
      );
    }

    return (
      <span className={`text-[9px] font-black px-2 py-0.5 rounded-md uppercase flex items-center gap-1 w-fit ${
        remainingMins <= 5 
          ? 'bg-red-500 text-white animate-pulse' 
          : 'bg-amber-100 text-amber-900 border border-amber-300'
      }`}>
        <Clock size={10} /> ⏳ {remainingMins}m বাকি (কল করুন!)
      </span>
    );
  };

  // 🎯 ৬. কল হিস্ট্রি টাইমলাইন ওপেন
  const openHistoryModal = async (lead: any) => {
    setHistoryLead(lead);
    setIsHistoryOpen(true);
    setLoadingHistory(true);
    const { data } = await supabase
      .from('lead_call_logs')
      .select('*')
      .eq('lead_id', lead.id)
      .order('created_at', { ascending: false });
    setHistoryLogs(data || []);
    setLoadingHistory(false);
  };

  // 🎯 ২. WhatsApp কুইক টেমপ্লেট ওপেন ও সেন্ড
  const openTemplateModal = (lead: any) => {
    setTemplateLead(lead);
    setIsTemplateModalOpen(true);
  };

  const sendWhatsAppTemplate = (templateType: string) => {
    if (!templateLead) return;
    const phone = cleanPhone(templateLead.mobile).replace(/\D/g, "");
    const staffName = currentUser?.name || currentUser?.username || "Executive";
    let msg = "";

    if (templateType === "requirements") {
      msg = `আসসালামু আলাইকুম *${templateLead.name}*!\n\n🏢 *AL ISLAH INTERNATIONAL (RL-1628)* থেকে আপনার ভিসা প্রসেসিং এর জন্য প্রয়োজনীয় ডকুমেন্টস:\n\n১. মূল পাসপোর্ট (কমপক্ষে ২ বছর মেয়াদ)\n২. ৪ কপি পাসপোর্ট সাইজ ল্যাব প্রিন্ট ছবি (সাদা ব্যাকগ্রাউন্ড)\n৩. জাতীয় পরিচয়পত্র / জন্মনিবন্ধন কপি\n৪. মেডিকেল ফিটনেস রিপোর্ট\n\nকাগজপত্র রেডি করে আমাদের অফিসে যোগাযোগ করুন।\n\nশুভেচ্ছান্তে,\n*${staffName}*\n📞 ${currentUser?.phone || '01964716016'}`;
    } else if (templateType === "location") {
      msg = `আসসালামু আলাইকুম *${templateLead.name}*!\n\n🏢 *AL ISLAH INTERNATIONAL (RL-1628)*\n\n📍 *আমাদের অফিসের ঠিকানা:*\nআল ইসলাহ ইন্টারন্যাশনাল, স্যুট-৪/এ, পুরানা পল্টন, ঢাকা-১০০০।\n🗺️ *গুগল ম্যাপস লোকেশন:* https://maps.google.com\n\nঅফিসে আসার পূর্বে কল দিয়ে আসবেন:\n👤 *${staffName}* (📞 ${currentUser?.phone || '01964716016'})`;
    } else {
      msg = `আসসালামু আলাইকুম *${templateLead.name}*!\n\n🏢 *AL ISLAH INT.*-এর অধীনে *${templateLead.target_country || 'সৌদি আরব/মালয়েশিয়া'}* ভিসার নতুন সুযোগ চলছে। আকর্ষণীয় বেতন ও দ্রুত প্রসেসিং সুবিধা রয়েছে।\n\nবিস্তারিত জানতে আমাকে WhatsApp-এ মেসেজ দিন বা কল করুন।\n\n👤 *${staffName}* | 📞 ${currentUser?.phone || '01964716016'}`;
    }

    const waUrl = `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
    window.open(waUrl, '_blank');
    setIsTemplateModalOpen(false);
  };

  // স্মার্ট কল মডাল ওপেন
  const openCallModal = (lead: any) => {
      setActiveCallLead(lead);
      setCallTimer(0);
      setIsTimerRunning(false);
      setCallStartTime(null);
      setCallStatus("Talked Successfully");
      setCallNote("");
      setFollowupDate(lead.next_followup_date || "");
      setVisitDate(lead.visit_date || "");
      setIsCallModalOpen(true);
  };

  const handleStartCall = () => {
      setIsTimerRunning(true);
      setCallStartTime(Date.now());
      window.location.href = `tel:${cleanPhone(activeCallLead.mobile)}`;
  };

  const handleStopCall = () => {
      setIsTimerRunning(false);
      setCallStartTime(null);
  };

  // 🎯 ১. কুইক নোট অ্যাড করা
  const addQuickNote = (tag: string) => {
    setCallNote(prev => prev ? `${prev}, ${tag}` : tag);
  };

  // কল ফিডব্যাক সেভ (সুরক্ষিত আপডেট)
  const handleSaveFeedback = async (e: React.FormEvent) => {
      e.preventDefault();
      setIsSavingFeedback(true);
      try {
          await supabase.from('lead_call_logs').insert({
              lead_id: activeCallLead.id,
              staff_username: currentUser.username,
              duration_seconds: callTimer,
              call_status: callStatus,
              note: callNote,
              next_followup_date: followupDate || null,
              country: selectedCountry || "Saudi Arabia"
          });

          // 🎯 ৫. অফিস ভিজিট ডেট সহ লিড আপডেট
          let leadUpdate: any = {
            status: callStatus === "Will Visit Office" ? "Will Visit Office" : callStatus === "Interested" ? "Interested" : callStatus === "Not Interested" ? "Not Interested" : "Contacted",
            next_followup_date: followupDate || null,
          };

          if (callStatus === "Will Visit Office" && visitDate) {
            leadUpdate.visit_date = visitDate;
          }

          await supabase.from('leads').update(leadUpdate).eq('id', activeCallLead.id);

          toast.success("ফিডব্যাক সফলভাবে সংরক্ষণ হয়েছে!");
          setIsCallModalOpen(false);
          fetchLeads(); 

          const url = new URL(window.location.href);
          if (url.searchParams.has('action')) {
              url.searchParams.delete('action');
              url.searchParams.delete('id');
              window.history.replaceState({}, document.title, url.toString());
          }
      } catch (err) {
          toast.error("ফিডব্যাক সংরক্ষণ ব্যর্থ হয়েছে।");
      } finally {
          setIsSavingFeedback(false);
      }
  };

  // 🔧 ফিক্সড: নির্ভুল ও শক্তিশালী স্ট্যাটাস পরিবর্তন
  const handleStatusChange = async (id: number, newStatus: string) => {
    // ১. তাৎক্ষণিক UI আপডেট
    setLeads(prev => prev.map(l => l.id === id ? { ...l, status: newStatus } : l));
    
    try {
      // শুধুমাত্র 'status' আপডেট
      const { error } = await supabase
        .from('leads')
        .update({ status: newStatus })
        .eq('id', id);

      if (error) {
        console.warn("Direct update error, trying API fallback:", error.message);
        
        // ব্যাকআপ: সার্ভার API দিয়ে নিশ্চিত আপডেট
        const res = await fetch('/api/lead/update-status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, status: newStatus })
        });
        const resData = await res.json();
        
        if (!resData.success) {
          toast.error("স্ট্যাটাস আপডেট ব্যর্থ হয়েছে!");
          fetchLeads();
          return;
        }
      }
      
      toast.success(`স্ট্যাটাস '${newStatus}' আপডেট হয়েছে!`);
      setTimeout(() => fetchLeads(), 300);
    } catch (err) {
      console.error("Status change error:", err);
      toast.error("স্ট্যাটাস আপডেট ব্যর্থ হয়েছে!");
      fetchLeads();
    }
  };

  // মিসড লিড অ্যাসাইন (UltraMsg instance165608)
  const assignMissedLead = async (lead: any, staffUsername: string) => {
    if(!staffUsername) return;
    
    const { data: newLead, error } = await supabase.from('leads').insert({
        name: lead.full_name,
        mobile: lead.phone_number,
        city: lead.city || "Not Provided",
        target_country: lead.target_country || lead.city || selectedCountry || "Saudi Arabia",
        source: 'manual_assigned',
        assigned_to: staffUsername,
        status: 'New',
        country: selectedCountry || "Saudi Arabia" 
    }).select().single();

    if (!error && newLead) {
        const updatedEscalated = escalatedLeads.filter(l => l.phone_number !== lead.phone_number);
        setEscalatedLeads(updatedEscalated);
        localStorage.setItem("escalatedLeads", JSON.stringify(updatedEscalated));
        
        toast.success(`সফলভাবে ${staffUsername} কে অ্যাসাইন করা হয়েছে!`);
        fetchLeads(); 

        try {
            const staffData = staffList.find(s => s.username === staffUsername);
            if (staffData?.phone) {
                let phone = staffData.phone.replace(/\D/g, '');
                if (phone.length === 11 && phone.startsWith('01')) phone = '88' + phone;

                const magicLink = `https://www.alislahint.com/management/dashboard/my-leads?action=call&id=${newLead.id}&u=${staffUsername}&key=alislah_auth_1628`;
                const message = `🎯 *New Lead Assigned!*\n\nনতুন লিড এসেছে, দ্রুত কল করুন।\n\n👤 ক্লায়েন্টের নাম: ${lead.full_name}\n📱 মোবাইল: ${lead.phone_number}\n\n🔗 *কল করতে ক্লিক করুন:*\n${magicLink}`;

                const params = new URLSearchParams();
                params.append('token', 'u5vg1nipbiuzwz34'); 
                params.append('to', "+" + phone);
                params.append('body', message);

                await fetch(`https://api.ultramsg.com/instance165608/messages/chat`, { 
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    body: params.toString()
                });
            }
        } catch (err) {
            console.error("WhatsApp error:", err);
        }
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "Verified": return "bg-purple-50 text-purple-700 border-purple-200"; 
      case "New": return "bg-yellow-50 text-yellow-700 border-yellow-200"; 
      case "Contacted": return "bg-blue-50 text-blue-700 border-blue-200";
      case "Interested": return "bg-green-50 text-green-700 border-green-200";
      case "Will Visit Office": return "bg-amber-50 text-amber-700 border-amber-200";
      case "Not Interested": return "bg-red-50 text-red-700 border-red-200";
      default: return "bg-gray-50 text-gray-700 border-gray-200"; 
    }
  };

  const getSourceBadge = (source: string) => {
      switch(source) {
          case 'apply_verified': return <span className="bg-purple-100 text-purple-700 border border-purple-200 px-2 py-0.5 rounded text-[9px] font-bold uppercase">Web Verified</span>;
          case 'paid_leads': return <span className="bg-orange-100 text-orange-700 border border-orange-200 px-2 py-0.5 rounded text-[9px] font-bold uppercase">Paid Ad</span>;
          case 'web': return <span className="bg-emerald-100 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded text-[9px] font-bold uppercase">Organic Web</span>;
          case 'manual_assigned': return <span className="bg-blue-100 text-blue-700 border border-blue-200 px-2 py-0.5 rounded text-[9px] font-bold uppercase">Manual</span>;
          default: return <span className="bg-gray-100 text-gray-700 border border-gray-200 px-2 py-0.5 rounded text-[9px] font-bold uppercase">{source || 'Unknown'}</span>;
      }
  };

  const progressPercent = dailyStats.assignedToday > 0 
    ? Math.min(100, Math.round((dailyStats.calledToday / dailyStats.assignedToday) * 100)) 
    : 0;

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
            
            {/* Search & Filter Bar */}
            <div className="flex flex-col sm:flex-row w-full md:w-auto gap-3">
                <input 
                    type="text" 
                    onChange={(e) => {setSearchTerm(e.target.value); setPage(0);}}
                    placeholder="Search name, mobile, city..." 
                    className="w-full sm:w-56 border bg-gray-50 px-4 py-2 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500 shadow-sm transition-all" 
                />
                
                <div className="relative w-full sm:w-auto">
                    <select 
                        value={filterStatus} 
                        onChange={(e) => {setFilterStatus(e.target.value); setPage(0);}}
                        className="w-full sm:w-48 appearance-none border bg-gray-50 pl-10 pr-4 py-2 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500 shadow-sm transition-all font-bold text-gray-600 cursor-pointer"
                    >
                        <option value="All">🌍 All Leads</option>
                        <option value="New">🆕 New (Not Called)</option>
                        <option value="Contacted">📞 Contacted</option>
                        <option value="Interested">🔥 Interested (Hot)</option>
                        <option value="Will Visit Office">🏢 Will Visit Office</option>
                        <option value="Not Interested">🚫 Not Interested</option>
                        <option value="Verified">✅ Verified</option>
                    </select>
                    <Filter size={16} className="absolute left-3.5 top-2.5 text-gray-400 pointer-events-none" />
                </div>

                <button onClick={fetchLeads} className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl text-sm font-bold shadow-md transition whitespace-nowrap cursor-pointer flex items-center gap-1.5">
                    <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
                </button>
            </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto w-full px-4">
        
        {/* 🎯 ৮. দৈনিক টার্গেট ও প্রগ্রেস বার */}
        <div className="mb-6 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-2xl p-5 shadow-lg relative overflow-hidden">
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
                  ? `⚡ আপনার আজকের আরও ${dailyStats.assignedToday - dailyStats.calledToday}টি লিডে কল/আপডেট দেওয়া বাকি আছে। দ্রুত শেষ করুন!` 
                  : dailyStats.assignedToday === 0
                  ? "☕ আজ (রাত ১২টার পর) এখনো নতুন কোনো লিড আসেনি।"
                  : "🔥 অভিনন্দন! আপনার আজকের (২৪ ঘণ্টার) সমস্ত লিড প্রসেস সম্পন্ন হয়েছে।"}
              </p>
            </div>
            <div className="w-full md:w-64 bg-black/20 p-2.5 rounded-xl">
              <div className="flex justify-between text-xs font-bold mb-1">
                <span>Daily Process Progress</span>
                <span>{progressPercent}%</span>
              </div>
              <div className="w-full bg-white/30 h-3 rounded-full overflow-hidden">
                <div className="bg-white h-full transition-all duration-500 rounded-full" style={{ width: `${progressPercent}%` }}></div>
              </div>
            </div>
          </div>
        </div>

        {/* 🎯 ৬. কল হিস্ট্রি টাইমলাইন মডাল */}
        {isHistoryOpen && historyLead && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm animate-in fade-in">
            <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95">
              <div className="bg-slate-900 p-5 text-white flex justify-between items-center">
                <div>
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Call Logs Timeline</p>
                  <h3 className="font-black text-lg">{historyLead.name}</h3>
                  <p className="text-xs text-blue-400 font-mono">{historyLead.mobile}</p>
                </div>
                <button onClick={() => setIsHistoryOpen(false)} className="p-2 bg-white/10 hover:bg-white/20 rounded-full cursor-pointer"><X size={18}/></button>
              </div>
              <div className="p-6 max-h-[400px] overflow-y-auto space-y-4">
                {loadingHistory ? (
                  <div className="py-10 text-center"><Loader2 className="animate-spin text-blue-600 mx-auto" /></div>
                ) : historyLogs.length === 0 ? (
                  <p className="text-center text-gray-400 font-bold py-10">কোনো পূর্ববর্তী কল হিস্ট্রি পাওয়া যায়নি।</p>
                ) : (
                  historyLogs.map((log, i) => (
                    <div key={i} className="border-l-2 border-blue-500 pl-4 relative pb-2">
                      <div className="w-3 h-3 bg-blue-600 rounded-full absolute -left-[7px] top-1"></div>
                      <div className="flex justify-between items-start">
                        <span className="font-black text-xs text-slate-800">{log.call_status}</span>
                        <span className="text-[10px] text-gray-400 font-mono">{new Date(log.created_at).toLocaleString('en-GB')}</span>
                      </div>
                      <p className="text-[11px] text-gray-500 mt-1">⏱️ Duration: {log.duration_seconds || 0}s • 👤 By: {log.staff_username}</p>
                      {log.note && (
                        <p className="text-xs bg-slate-50 p-2.5 rounded-xl mt-1.5 text-slate-700 font-medium border border-slate-100">
                          📝 {log.note}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* 🎯 ২. WhatsApp কুইক টেমপ্লেট মডাল */}
        {isTemplateModalOpen && templateLead && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm animate-in fade-in">
            <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95">
              <div className="bg-[#25D366] p-5 text-white flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <MessageSquare size={20} />
                  <div>
                    <h3 className="font-black text-lg">Send WhatsApp Template</h3>
                    <p className="text-xs text-emerald-100">{templateLead.name} ({templateLead.mobile})</p>
                  </div>
                </div>
                <button onClick={() => setIsTemplateModalOpen(false)} className="p-2 bg-white/20 hover:bg-white/30 rounded-full cursor-pointer"><X size={18}/></button>
              </div>
              <div className="p-6 space-y-3">
                <p className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-2">Select a Quick Message Template:</p>
                <button 
                  onClick={() => sendWhatsAppTemplate("requirements")}
                  className="w-full text-left p-4 rounded-2xl border-2 border-emerald-100 hover:border-[#25D366] hover:bg-emerald-50/40 transition group cursor-pointer"
                >
                  <div className="font-black text-sm text-slate-800 flex items-center gap-2 group-hover:text-emerald-700">
                    <FileText size={16} className="text-[#25D366]" /> ১. প্রয়োজনীয় কাগজপত্র তালিকা
                  </div>
                  <p className="text-xs text-gray-500 mt-1">পাসপোর্ট, ছবি, এনআইডি ও মেডিকেল রিকোয়ারমেন্টস মেসেজ।</p>
                </button>

                <button 
                  onClick={() => sendWhatsAppTemplate("location")}
                  className="w-full text-left p-4 rounded-2xl border-2 border-emerald-100 hover:border-[#25D366] hover:bg-emerald-50/40 transition group cursor-pointer"
                >
                  <div className="font-black text-sm text-slate-800 flex items-center gap-2 group-hover:text-emerald-700">
                    <MapPin size={16} className="text-[#25D366]" /> ২. অফিস লোকেশন ও আরএল লাইসেন্স
                  </div>
                  <p className="text-xs text-gray-500 mt-1">পুরানা পল্টন অফিসের ঠিকানা, আরএল-১৬২৮ ও গুগল ম্যাপ লিংক।</p>
                </button>

                <button 
                  onClick={() => sendWhatsAppTemplate("offer")}
                  className="w-full text-left p-4 rounded-2xl border-2 border-emerald-100 hover:border-[#25D366] hover:bg-emerald-50/40 transition group cursor-pointer"
                >
                  <div className="font-black text-sm text-slate-800 flex items-center gap-2 group-hover:text-emerald-700">
                    <Sparkles size={16} className="text-[#25D366]" /> ৩. ভিসা অফার ও প্যাকেজ ইনফো
                  </div>
                  <p className="text-xs text-gray-500 mt-1">সৌদি/মালয়েশিয়া কাজের ভিসা ও বেতনের আপডেট তথ্য।</p>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 🚀 স্মার্ট কল মডাল */}
        {isCallModalOpen && activeCallLead && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/90 backdrop-blur-sm animate-in fade-in">
                <div className="bg-white w-full max-w-md rounded-[2rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300">
                    <div className="bg-blue-600 p-6 flex justify-between items-center text-white relative overflow-hidden">
                        <div className="relative z-10">
                            <p className="text-[10px] text-blue-200 font-black uppercase tracking-widest mb-1">Call Feedback Hub</p>
                            <h3 className="font-black text-xl flex items-center gap-2">{activeCallLead.name}</h3>
                            <p className="font-mono text-sm font-bold mt-1 text-blue-100">{activeCallLead.mobile}</p>
                        </div>
                        <button onClick={() => setIsCallModalOpen(false)} className="relative z-10 p-2 bg-white/10 hover:bg-white/20 rounded-full cursor-pointer"><X size={20}/></button>
                    </div>

                    <form onSubmit={handleSaveFeedback} className="p-6">
                        <div className="flex justify-center mb-6">
                            <div className={`flex flex-col items-center justify-center w-32 h-32 rounded-full border-4 transition-all duration-300 ${isTimerRunning ? 'border-red-500 animate-pulse bg-red-50 text-red-600' : 'border-blue-100 bg-blue-50 text-blue-600'}`}>
                                <Timer size={24} className="mb-1" />
                                <span className="text-3xl font-black font-mono tracking-wider">{formatTime(callTimer)}</span>
                                <span className="text-[9px] font-bold uppercase tracking-widest mt-1">Duration</span>
                            </div>
                        </div>

                        <div className="flex gap-3 mb-6">
                            {!isTimerRunning ? (
                                <button type="button" onClick={handleStartCall} className="flex-1 bg-green-500 hover:bg-green-600 text-white py-4 rounded-xl font-black uppercase tracking-widest text-sm shadow-md active:scale-95 transition flex items-center justify-center gap-2 cursor-pointer">
                                    <PhoneCall size={18}/> Start Call
                                </button>
                            ) : (
                                <button type="button" onClick={handleStopCall} className="flex-1 bg-red-500 hover:bg-red-600 text-white py-4 rounded-xl font-black uppercase tracking-widest text-sm shadow-md active:scale-95 transition flex items-center justify-center gap-2 cursor-pointer">
                                    <PhoneForwarded size={18}/> End Call
                                </button>
                            )}
                        </div>

                        <div className="space-y-4">
                            <div>
                                <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1.5 block">Call Response</label>
                                <select 
                                    value={callStatus} 
                                    onChange={(e) => setCallStatus(e.target.value)} 
                                    className="w-full border-2 border-gray-200 p-3 rounded-xl font-bold text-sm outline-none focus:border-blue-500 bg-gray-50 focus:bg-white transition cursor-pointer"
                                >
                                    <option value="Talked Successfully">✅ Talked Successfully</option>
                                    <option value="Interested">🔥 Interested (Hot)</option>
                                    <option value="Will Visit Office">🏢 Will Visit Office</option>
                                    <option value="No Answer">📵 No Answer / Didn't Pick</option>
                                    <option value="Switched Off">📴 Switched Off / Busy</option>
                                    <option value="Call Later">⏳ Call Later</option>
                                    <option value="Not Interested">🚫 Not Interested</option>
                                    <option value="Wrong Number">❓ Wrong Number</option>
                                </select>
                            </div>

                            {/* 🎯 ৫. অফিস ভিজিট ডেট সিলেক্টর */}
                            {callStatus === "Will Visit Office" && (
                              <div className="bg-amber-50 p-3.5 rounded-2xl border-2 border-amber-200 animate-in fade-in">
                                <label className="text-[10px] font-black text-amber-800 uppercase tracking-widest mb-1 block flex items-center gap-1">
                                  <Calendar size={12} /> Office Visit Date (সন্ধ্যা ৬টায় অটো রিমাইন্ডার যাবে)
                                </label>
                                <input 
                                  type="date" 
                                  required
                                  value={visitDate} 
                                  onChange={(e) => setVisitDate(e.target.value)} 
                                  className="w-full border-2 border-amber-300 p-2.5 rounded-xl font-bold text-xs outline-none bg-white text-slate-800"
                                />
                              </div>
                            )}

                            <div>
                                <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1.5 block">Follow-up Date</label>
                                <input 
                                    type="date" 
                                    value={followupDate} 
                                    onChange={(e) => setFollowupDate(e.target.value)} 
                                    className="w-full border-2 border-gray-200 p-3 rounded-xl font-bold text-sm outline-none focus:border-blue-500 bg-gray-50 focus:bg-white transition" 
                                />
                            </div>

                            <div>
                                <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1.5 block">Short Note</label>
                                <input 
                                    type="text" 
                                    value={callNote} 
                                    onChange={(e) => setCallNote(e.target.value)} 
                                    placeholder="কথাবার্তার সারসংক্ষেপ লিখুন..."
                                    className="w-full border-2 border-gray-200 p-3 rounded-xl font-bold text-sm outline-none focus:border-blue-500 bg-gray-50 focus:bg-white transition" 
                                />

                                <div className="flex flex-wrap gap-1.5 mt-2.5">
                                  {QUICK_NOTES.map((tag, i) => (
                                    <button
                                      key={i}
                                      type="button"
                                      onClick={() => addQuickNote(tag)}
                                      className="text-[10px] bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 px-2 py-0.5 rounded-md font-bold transition active:scale-95 cursor-pointer"
                                    >
                                      + {tag}
                                    </button>
                                  ))}
                                </div>
                            </div>
                        </div>

                        <button disabled={isSavingFeedback || isTimerRunning || callTimer === 0} type="submit" className="w-full mt-6 bg-slate-900 hover:bg-black disabled:bg-gray-300 text-white py-4 rounded-xl font-black uppercase tracking-widest text-sm shadow-md active:scale-95 transition flex items-center justify-center gap-2 cursor-pointer">
                            {isSavingFeedback ? <Loader2 className="animate-spin" size={18}/> : <Save size={18}/>} Save Feedback
                        </button>
                    </form>
                </div>
            </div>
        )}

        {/* অ্যাডমিন সেকশন: মিসড লিড */}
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

        {/* মেইন লিডস টেবিল */}
        {loading && leads.length === 0 ? (
             <div className="text-center py-20 text-gray-400 font-bold animate-pulse">OPTIMIZING CALL DATA...</div>
        ) : leads.length === 0 ? (
            <div className="text-center py-20 flex flex-col items-center gap-3 opacity-50 bg-white rounded-3xl border">
                <span className="text-5xl">📭</span>
                <p className="text-gray-500 font-bold text-lg uppercase">কোনো লিড পাওয়া যায়নি!</p>
            </div>
        ) : (
          <>
            <div className="hidden md:block bg-white rounded-2xl shadow-sm border overflow-hidden">
                <table className="w-full text-left text-sm whitespace-nowrap">
                    <thead className="bg-gray-50 text-gray-400 font-bold border-b text-[10px] uppercase tracking-wider">
                        <tr>
                            <th className="px-6 py-4 w-10">SL</th>
                            <th className="px-6 py-4">Client Details</th>
                            <th className="px-6 py-4">Call Info & Notes</th>
                            {(currentUser?.role === "Admin" || currentUser?.role === "HR" || currentUser?.role === "Super Admin" || currentUser?.role === "Super HR") && <th className="px-6 py-4">Assigned</th>}
                            <th className="px-6 py-4 text-center">Status</th>
                            <th className="px-6 py-4 text-center">Quick Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {leads.map((item, index) => (
                            <tr key={item.id} className="hover:bg-blue-50/50 transition">
                                <td className="px-6 py-4 text-gray-300 font-mono font-bold">{(page * limit) + index + 1}</td>
                                
                                <td className="px-6 py-4">
                                    <div className="flex flex-col items-start gap-1">
                                        <div className="flex items-center gap-2">
                                            <span className="font-extrabold text-gray-800 uppercase flex items-center gap-1.5">
                                              {item.name}
                                              <button onClick={() => openHistoryModal(item)} className="text-gray-400 hover:text-blue-600 transition cursor-pointer" title="View Call Timeline">
                                                <History size={14} />
                                              </button>
                                            </span>
                                            {getSourceBadge(item.source)}
                                        </div>

                                        <div className="flex items-center gap-2 mt-0.5">
                                            <span className="text-xs text-blue-600 font-mono font-bold">
                                              {maskPhone(item.mobile, item.id)}
                                            </span>
                                            <button onClick={() => togglePhoneReveal(item.id)} className="text-gray-400 hover:text-slate-700 transition cursor-pointer" title="Reveal Phone">
                                              {revealedPhones[item.id] ? <EyeOff size={13} /> : <Eye size={13} />}
                                            </button>
                                        </div>

                                        {renderSLACountdown(item.created_at, item.status)}

                                        <span className="text-xs text-gray-400 font-semibold">
                                            📅 {new Date(item.created_at).toLocaleDateString()} • 🌍 {item.target_country || item.city || item.country || "Saudi Arabia"}
                                        </span>
                                    </div>
                                </td>

                                <td className="px-6 py-4">
                                    {item.latestLog ? (
                                        <div className="flex flex-col gap-1 text-xs">
                                            <span className="font-bold text-slate-700">Response: {item.latestLog.call_status}</span>
                                            <span className="text-slate-500 font-medium">⏱️ Duration: {formatDurationStr(item.latestLog.duration_seconds)}</span>
                                            <span className="text-slate-500 font-medium">
                                                ⚡ Speed: <span className={getResponseColor(item.responseTimeMins)}>{formatResponseTime(item.responseTimeMins)}</span>
                                            </span>
                                            
                                            {item.next_followup_date && (
                                                <span className="text-orange-600 font-bold">
                                                    📅 Follow-up: {new Date(item.next_followup_date).toLocaleDateString('en-GB')}
                                                </span>
                                            )}

                                            {item.visit_date && (
                                                <span className="text-amber-700 font-bold bg-amber-50 px-2 py-0.5 rounded w-fit">
                                                    🏢 Visit: {new Date(item.visit_date).toLocaleDateString('en-GB')}
                                                </span>
                                            )}

                                            {item.latestLog.note && (
                                                <span className="text-slate-500 truncate max-w-[200px]" title={item.latestLog.note}>📝 Note: {item.latestLog.note}</span>
                                            )}
                                        </div>
                                    ) : (
                                        <span className="text-xs text-slate-400 font-medium">No calls yet</span>
                                    )}
                                </td>

                                {(currentUser?.role === "Admin" || currentUser?.role === "HR" || currentUser?.role === "Super Admin" || currentUser?.role === "Super HR") && (
                                    <td className="px-6 py-4 font-bold text-gray-700 text-xs">
                                        <span className="bg-gray-100 px-2 py-1 rounded">{item.assigned_to}</span>
                                    </td>
                                )}
                                
                                {/* 🔧 ১০০% ফিক্সড স্ট্যাটাস ড্রপডাউন */}
                                <td className="px-6 py-4 text-center">
                                    <select 
                                        value={item.status || "New"} 
                                        onChange={(e) => handleStatusChange(item.id, e.target.value)}
                                        className={`px-3 py-1.5 rounded-full text-[10px] font-black cursor-pointer border shadow-sm outline-none transition ${getStatusColor(item.status)}`}
                                    >
                                        <option value="New">NEW</option>
                                        <option value="Verified">VERIFIED</option>
                                        <option value="Contacted">CALL</option>
                                        <option value="Interested">HOT</option>
                                        <option value="Will Visit Office">OFFICE</option>
                                        <option value="Not Interested">NO</option>
                                    </select>
                                </td>

                                <td className="px-6 py-4 text-center">
                                    <div className="flex justify-center gap-2">
                                        <button onClick={() => openCallModal(item)} className="bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest shadow-md transition flex items-center gap-1.5 active:scale-95 cursor-pointer">
                                            <PhoneCall size={12}/> Call
                                        </button>
                                        
                                        <button onClick={() => openTemplateModal(item)} className="w-8 h-8 flex items-center justify-center bg-emerald-50 text-[#25D366] border border-emerald-200 rounded-xl hover:bg-emerald-100 transition shadow-sm cursor-pointer" title="Send WhatsApp Template">
                                          <MessageSquare size={14} />
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                <div className="flex justify-between items-center bg-gray-50 p-4 border-t">
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Page {page + 1}</span>
                    <div className="flex gap-2">
                        <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="px-4 py-1.5 bg-white border rounded-xl text-xs font-bold disabled:opacity-30 transition hover:bg-gray-50 cursor-pointer">Prev</button>
                        <button disabled={(page + 1) * limit >= totalCount} onClick={() => setPage(p => p + 1)} className="px-4 py-1.5 bg-blue-600 text-white rounded-xl text-xs font-bold disabled:opacity-30 transition hover:bg-blue-700 cursor-pointer">Next</button>
                    </div>
                </div>
            </div>

            {/* Mobile View */}
            <div className="md:hidden space-y-4">
                {leads.map((item) => (
                    <div key={item.id} className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100 relative">
                        <div className="absolute top-4 right-4">
                            <select 
                                value={item.status || "New"} 
                                onChange={(e) => handleStatusChange(item.id, e.target.value)}
                                className={`px-2 py-1 rounded-lg text-[10px] font-black border outline-none ${getStatusColor(item.status)}`}
                            >
                                <option value="New">NEW</option>
                                <option value="Verified">VERIFIED</option>
                                <option value="Contacted">CALL</option>
                                <option value="Interested">HOT</option>
                                <option value="Will Visit Office">OFFICE</option>
                                <option value="Not Interested">NO</option>
                            </select>
                        </div>

                        <div className="mb-4 border-b border-dashed border-gray-200 pb-4">
                            <div className="flex flex-col items-start gap-1 mb-2">
                                {getSourceBadge(item.source)}
                            </div>
                            <h3 className="font-black text-gray-800 uppercase text-lg leading-tight tracking-tight flex items-center gap-2">
                                {item.name}
                                <button onClick={() => openHistoryModal(item)} className="text-gray-400 cursor-pointer">
                                  <History size={14} />
                                </button>
                            </h3>
                            
                            <div className="flex items-center gap-2 mt-1">
                              <p className="text-blue-600 font-mono font-bold text-sm">{maskPhone(item.mobile, item.id)}</p>
                              <button onClick={() => togglePhoneReveal(item.id)} className="text-gray-400 cursor-pointer">
                                {revealedPhones[item.id] ? <EyeOff size={13} /> : <Eye size={13} />}
                              </button>
                            </div>

                            <div className="mt-2">
                              {renderSLACountdown(item.created_at, item.status)}
                            </div>

                            <p className="text-gray-400 text-[10px] font-medium mt-1">
                                📅 {new Date(item.created_at).toLocaleDateString()}
                            </p>
                        </div>
                        
                        <div className="flex justify-between text-[10px] font-bold text-gray-400 uppercase mb-4 px-1">
                             <span>📍 Location: <span className="text-gray-600">{item.target_country || item.city || item.country || "-"}</span></span>
                             <span>👤 User: <span className="text-gray-600">{item.assigned_to}</span></span>
                        </div>

                        {item.latestLog ? (
                            <div className="mb-4 bg-blue-50/50 p-3.5 rounded-2xl border border-blue-100/50">
                                <p className="text-[10px] text-blue-400 font-black uppercase tracking-widest mb-2.5 flex items-center gap-1.5 border-b border-blue-100 pb-1">
                                    <PhoneCall size={12}/> Last Call Details
                                </p>
                                <div className="grid grid-cols-3 gap-y-3 gap-x-2 text-xs font-medium">
                                    <p>
                                        <span className="text-slate-400 block text-[9px] uppercase font-bold mb-0.5">Response</span> 
                                        <span className="font-bold text-slate-800 truncate block pr-2">{item.latestLog.call_status}</span>
                                    </p>
                                    <p className="text-center border-x border-blue-100">
                                        <span className="text-slate-400 block text-[9px] uppercase font-bold mb-0.5">Duration</span> 
                                        <span className="font-bold text-slate-800">{formatDurationStr(item.latestLog.duration_seconds)}</span>
                                    </p>
                                    <p className="text-right">
                                        <span className="text-slate-400 block text-[9px] uppercase font-bold mb-0.5">Speed</span> 
                                        <span className={getResponseColor(item.responseTimeMins)}>{formatResponseTime(item.responseTimeMins)}</span>
                                    </p>
                                    {item.next_followup_date && (
                                        <p className="col-span-3 mt-1">
                                            <span className="text-slate-400 block text-[9px] uppercase font-bold mb-0.5">Follow-up Date</span> 
                                            <span className="font-black text-orange-600 bg-orange-50 px-2 py-0.5 rounded inline-block">📅 {new Date(item.next_followup_date).toLocaleDateString('en-GB')}</span>
                                        </p>
                                    )}
                                </div>
                                {item.latestLog.note && (
                                    <div className="mt-3 text-xs font-medium text-slate-600 bg-white p-2.5 rounded-xl border border-slate-100 flex gap-2 items-start shadow-sm">
                                        <span className="shrink-0 mt-0.5 text-blue-500">📝</span> 
                                        <span>{item.latestLog.note}</span>
                                    </div>
                                )}
                            </div>
                        ) : null}
                        
                        <div className="grid grid-cols-[2fr_1fr] gap-3">
                            <button onClick={() => openCallModal(item)} className="bg-blue-600 text-white py-3 rounded-2xl text-center text-xs font-black shadow-lg shadow-blue-100 flex justify-center items-center gap-2 active:scale-95 transition cursor-pointer">
                                <PhoneCall size={14}/> SMART CALL
                            </button>
                            <button onClick={() => openTemplateModal(item)} className="bg-[#25D366] text-white py-3 rounded-2xl text-center text-xs font-black shadow-lg shadow-green-100 flex justify-center items-center gap-2 active:scale-95 transition cursor-pointer">
                                <MessageSquare size={14}/> WA
                            </button>
                        </div>
                    </div>
                ))}
                
                <div className="flex justify-between items-center px-2 py-4">
                    <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="p-3 bg-white rounded-2xl shadow-sm border disabled:opacity-30 active:scale-95 transition cursor-pointer">⬅️</button>
                    <span className="text-xs font-bold text-gray-500 uppercase tracking-widest">Page {page + 1}</span>
                    <button disabled={(page + 1) * limit >= totalCount} onClick={() => setPage(p => p + 1)} className="p-3 bg-white rounded-2xl shadow-sm border disabled:opacity-30 active:scale-95 transition cursor-pointer">➡️</button>
                </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}