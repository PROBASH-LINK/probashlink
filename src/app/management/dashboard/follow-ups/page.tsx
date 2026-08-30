// ফাইল পাথ: src/app/management/dashboard/follow-ups/page.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import toast, { Toaster } from "react-hot-toast"; 
import { useCountry } from "@/context/CountryContext"; 
import { 
  Loader2, X, PhoneCall, Timer, Save, PhoneForwarded, 
  CalendarClock, Edit2, Check, Flame, AlertTriangle, Clock, Calendar, Sparkles 
} from "lucide-react"; 

// 🎯 নতুন ও আপডেটেড কুইক-নোট ট্যাগ
const QUICK_NOTES = [
  { label: "🛂 পাসপোর্ট বানাচ্ছে", color: "bg-blue-50 text-blue-700 border-blue-200" },
  { label: "💰 টাকা জোগাড় করছে", color: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  { label: "🚗 ড্রাইভিং ভিসা আগ্রহী", color: "bg-purple-50 text-purple-700 border-purple-200" },
  { label: "📍 অফিস ভিজিট করবে", color: "bg-amber-50 text-amber-700 border-amber-200" },
  { label: "🏥 মেডিকেল করতে যাবে", color: "bg-teal-50 text-teal-700 border-teal-200" },
  { label: "👨‍👩‍👧 পরিবারের সাথে আলোচনা", color: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  { label: "📞 পরে কল দিতে বলেছে", color: "bg-sky-50 text-sky-700 border-sky-200" },
  { label: "🚫 যাবে না", color: "bg-rose-50 text-rose-700 border-rose-200" },
  { label: "📴 ফোন বন্ধ", color: "bg-orange-50 text-orange-700 border-orange-200" },
  { label: "❓ ভুলে নাম্বার আসছে", color: "bg-red-50 text-red-700 border-red-200" }
];

export default function FollowUpsPage() {
  const router = useRouter();
  const { selectedCountry } = useCountry();

  const [leads, setLeads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<any>(null);
  
  const [searchTerm, setSearchTerm] = useState(""); 
  const [filterDate, setFilterDate] = useState("Today"); 
  const [tabCounts, setTabCounts] = useState({ today: 0, overdue: 0, upcoming: 0, all: 0 });

  const [page, setPage] = useState(0); 
  const [totalCount, setTotalCount] = useState(0);
  const limit = 50;

  const [isCallModalOpen, setIsCallModalOpen] = useState(false);
  const [activeCallLead, setActiveCallLead] = useState<any>(null);
  const [callTimer, setCallTimer] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [callStartTime, setCallStartTime] = useState<number | null>(null);

  const [callStatus, setCallStatus] = useState("Talked Successfully");
  const [callNote, setCallNote] = useState("");
  const [followupDate, setFollowupDate] = useState("");
  const [visitDate, setVisitDate] = useState("");
  const [isSavingFeedback, setIsSavingFeedback] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDate, setEditDate] = useState("");
  const [editStatus, setEditStatus] = useState("");
  const [editNote, setEditNote] = useState("");
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  useEffect(() => {
    const session = localStorage.getItem("currentUser");
    if (!session) {
      router.replace("/management/login");
      return;
    }
    setCurrentUser(JSON.parse(session));
  }, [router]);

  const getTodayStr = () => {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
  };

  const fetchFollowUps = useCallback(async () => {
    setLoading(true);
    const sessionUser = JSON.parse(localStorage.getItem("currentUser") || "{}");
    const todayStr = getTodayStr();
    
    const from = page * limit;
    const to = from + limit - 1;

    let query = supabase
      .from('leads')
      .select('id, created_at, name, mobile, city, assigned_to, status, next_followup_date, visit_date, target_country', { count: 'estimated' })
      .not('next_followup_date', 'is', null);

    if (selectedCountry && selectedCountry !== "All") {
      query = query.or(`country.eq."${selectedCountry}",target_country.eq."${selectedCountry}",admin.eq."${selectedCountry}",admin.eq."AL ISLAH INT"`);
    }

    if (sessionUser.role !== "Admin" && sessionUser.role !== "HR" && sessionUser.role !== "Super Admin" && sessionUser.role !== "Super HR") {
      if (sessionUser.username) {
        query = query.ilike('assigned_to', sessionUser.username);
      }
    }

    if (searchTerm.trim()) {
      query = query.or(`name.ilike.%${searchTerm.trim()}%,mobile.ilike.%${searchTerm.trim()}%,city.ilike.%${searchTerm.trim()}%`);
    }

    if (filterDate === "Today") {
      query = query.eq('next_followup_date', todayStr);
    } else if (filterDate === "Overdue") {
      query = query.lt('next_followup_date', todayStr);
    } else if (filterDate === "Upcoming") {
      query = query.gt('next_followup_date', todayStr);
    }

    const { data, count, error } = await query.order('next_followup_date', { ascending: true }).range(from, to);

    if (!error && data && data.length > 0) {
        const leadIds = data.map(l => l.id);
        const { data: callLogs } = await supabase
            .from('lead_call_logs')
            .select('id, lead_id, duration_seconds, call_status, note, created_at, staff_username')
            .in('lead_id', leadIds)
            .order('created_at', { ascending: false });

        const enrichedData = data.map((lead: any) => {
            const latestLog = callLogs?.find((log: any) => log.lead_id === lead.id);
            return { ...lead, latestLog: latestLog || null };
        });

        setLeads(enrichedData);
        setTotalCount(count || 0);
    } else {
        setLeads([]);
        setTotalCount(0);
    }

    let countQuery = supabase.from('leads').select('next_followup_date').not('next_followup_date', 'is', null);
    if (selectedCountry && selectedCountry !== "All") {
      countQuery = countQuery.or(`country.eq."${selectedCountry}",target_country.eq."${selectedCountry}",admin.eq."${selectedCountry}",admin.eq."AL ISLAH INT"`);
    }
    if (sessionUser.role !== "Admin" && sessionUser.role !== "HR" && sessionUser.role !== "Super Admin" && sessionUser.role !== "Super HR" && sessionUser.username) {
      countQuery = countQuery.ilike('assigned_to', sessionUser.username);
    }
    const { data: allFollows } = await countQuery;
    if (allFollows) {
      const today = allFollows.filter(l => l.next_followup_date === todayStr).length;
      const overdue = allFollows.filter(l => l.next_followup_date < todayStr).length;
      const upcoming = allFollows.filter(l => l.next_followup_date > todayStr).length;
      const all = allFollows.length;
      setTabCounts({ today, overdue, upcoming, all });
    }

    setLoading(false);
  }, [page, searchTerm, selectedCountry, filterDate]);

  useEffect(() => {
    const timer = setTimeout(() => { fetchFollowUps(); }, 350);
    return () => clearTimeout(timer);
  }, [fetchFollowUps, selectedCountry]);

  useEffect(() => {
      let interval: NodeJS.Timeout;
      if (isTimerRunning && callStartTime) {
          interval = setInterval(() => { setCallTimer(Math.floor((Date.now() - callStartTime) / 1000)); }, 1000);
      }
      const handleVisibilityChange = () => {
          if (document.visibilityState === 'visible' && isTimerRunning) {
              setIsTimerRunning(false);
              setCallStartTime(null);
              toast.success("কল সম্পন্ন হয়েছে!", { icon: "⏱️" });
          }
      };
      if (isTimerRunning) document.addEventListener('visibilitychange', handleVisibilityChange);
      return () => {
          clearInterval(interval);
          document.removeEventListener('visibilitychange', handleVisibilityChange);
      };
  }, [isTimerRunning, callStartTime]);

  const formatTime = (s: number) => `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;
  
  const cleanPhone = (phone: any) => {
    if (!phone) return "";
    const digits = String(phone).replace(/\D/g, "");
    if (digits.startsWith("88")) return "+" + digits;
    return "+88" + digits;
  };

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

  const addQuickNote = (tagText: string) => {
    setCallNote(prev => prev ? `${prev}, ${tagText}` : tagText);
  };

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

          let leadUpdate: any = {
            status: callStatus === "Will Visit Office" ? "Will Visit Office" : callStatus === "Interested" ? "Interested" : "Contacted",
            next_followup_date: followupDate || null,
          };

          if (callStatus === "Will Visit Office" && visitDate) {
            leadUpdate.visit_date = visitDate;
          }

          await supabase.from('leads').update(leadUpdate).eq('id', activeCallLead.id);

          toast.success("ফলো-আপ সফলভাবে সংরক্ষণ হয়েছে!");
          setIsCallModalOpen(false);
          fetchFollowUps(); 
      } catch (err) {
          toast.error("সংরক্ষণ করতে ব্যর্থ হয়েছে।");
      } finally {
          setIsSavingFeedback(false);
      }
  };

  const startEditing = (item: any) => {
      setEditingId(item.id);
      setEditDate(item.next_followup_date || "");
      setEditStatus(item.latestLog?.call_status || "");
      setEditNote(item.latestLog?.note || "");
  };

  const cancelEditing = () => setEditingId(null);

  const saveEditing = async (leadId: number, logId?: number) => {
      setIsSavingEdit(true);
      try {
          if (editDate) {
              await supabase.from('leads').update({ next_followup_date: editDate }).eq('id', leadId);
          }
          if (logId && (editStatus || editNote)) {
              await supabase.from('lead_call_logs').update({ 
                  call_status: editStatus, 
                  note: editNote 
              }).eq('id', logId);
          }
          toast.success("আপডেট সম্পন্ন হয়েছে!");
          setEditingId(null);
          fetchFollowUps();
      } catch (err) {
          toast.error("আপডেট ফেইল হয়েছে।");
      } finally {
          setIsSavingEdit(false);
      }
  };

  const getFollowupBadge = (dateStr: string) => {
      const today = getTodayStr();
      if (dateStr === today) return <span className="bg-orange-100 text-orange-700 px-2.5 py-1 rounded-full text-[10px] font-black uppercase flex items-center gap-1 animate-pulse"><Flame size={12}/> Call Today</span>;
      if (dateStr < today) return <span className="bg-red-100 text-red-700 px-2.5 py-1 rounded-full text-[10px] font-black uppercase flex items-center gap-1"><AlertTriangle size={12}/> Overdue</span>;
      return <span className="bg-blue-100 text-blue-700 px-2.5 py-1 rounded-full text-[10px] font-black uppercase flex items-center gap-1"><Clock size={12}/> Upcoming</span>;
  };

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-20 font-sans relative">
      <Toaster position="top-center" />

      {/* Header */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-20 px-4 py-4 mb-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
            <div>
                <p className="text-orange-500 text-[10px] uppercase font-black tracking-widest mb-0.5">Scheduled Call CRM</p>
                <h1 className="text-xl font-black text-gray-800 flex items-center gap-2">
                    Follow-ups Pipeline <span className="text-orange-600">({selectedCountry})</span>
                    <span className="bg-orange-100 text-orange-600 px-2.5 py-0.5 rounded-full text-xs font-bold">{totalCount}</span>
                </h1>
            </div>
            
            <div className="flex flex-col sm:flex-row w-full md:w-auto gap-3">
                <input 
                    type="text" 
                    onChange={(e) => {setSearchTerm(e.target.value); setPage(0);}}
                    placeholder="Search name, mobile..." 
                    className="w-full sm:w-56 border bg-gray-50 px-4 py-2 rounded-xl text-sm outline-none focus:ring-2 focus:ring-orange-500 shadow-sm transition-all" 
                />
                
                <button onClick={fetchFollowUps} className="bg-slate-900 hover:bg-black text-white px-5 py-2.5 rounded-xl text-sm font-bold shadow-md transition whitespace-nowrap cursor-pointer">
                    🔄 Refresh
                </button>
            </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto w-full px-4">
        
        {/* ৩. ডেডিকেটেড ফিল্টার কাউন্টার ট্যাব */}
        <div className="flex flex-wrap gap-2.5 mb-6 border-b border-gray-200 pb-3">
          {[
            { id: "Today", label: "🔥 Today's Calls", count: tabCounts.today, color: "text-orange-600" },
            { id: "Overdue", label: "🚨 Missed / Overdue", count: tabCounts.overdue, color: "text-red-600" },
            { id: "Upcoming", label: "⏳ Upcoming", count: tabCounts.upcoming, color: "text-blue-600" },
            { id: "All", label: "📅 All Follow-ups", count: tabCounts.all, color: "text-gray-600" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => { setFilterDate(tab.id); setPage(0); }}
              className={`px-4 py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer ${
                filterDate === tab.id
                  ? 'bg-orange-500 text-white shadow-md shadow-orange-200 scale-105'
                  : 'bg-white text-gray-700 hover:bg-gray-100 border border-gray-200 shadow-sm'
              }`}
            >
              {tab.label}
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                filterDate === tab.id 
                  ? 'bg-white text-orange-600' 
                  : 'bg-gray-100 ' + tab.color
              }`}>
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* 🚀 মোবাইল ফ্রেন্ডলি ও কালারফুল স্মার্ট কল মডাল */}
        {isCallModalOpen && activeCallLead && (
            <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/80 backdrop-blur-md transition-all animate-in fade-in">
                <div className="bg-white w-full sm:max-w-lg rounded-t-[2.5rem] sm:rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col max-h-[94vh] sm:max-h-[90vh] border border-slate-100 animate-in slide-in-from-bottom-6 sm:zoom-in-95 duration-300">
                    
                    {/* হেডার */}
                    <div className="bg-gradient-to-r from-orange-500 via-amber-500 to-orange-600 p-5 sm:p-6 text-white shrink-0 relative overflow-hidden">
                        <div className="flex justify-between items-start relative z-10">
                            <div>
                                <span className="text-[10px] bg-white/20 text-orange-100 font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full inline-block mb-1.5">
                                  📞 Follow-up Call Tracker
                                </span>
                                <h3 className="font-black text-xl sm:text-2xl leading-tight truncate max-w-[240px] sm:max-w-[320px]">{activeCallLead.name}</h3>
                                <p className="font-mono text-xs sm:text-sm font-bold text-orange-100 mt-0.5">📱 {activeCallLead.mobile}</p>
                            </div>
                            <button onClick={() => setIsCallModalOpen(false)} className="p-2 bg-white/20 hover:bg-white/30 rounded-full transition active:scale-90 cursor-pointer">
                              <X size={20}/>
                            </button>
                        </div>
                    </div>

                    {/* স্ক্রোলিং ফর্ম বডি */}
                    <form onSubmit={handleSaveFeedback} className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1 overscroll-contain">
                        <div className="flex justify-center my-1">
                            <div className={`flex flex-col items-center justify-center w-28 h-28 sm:w-32 sm:h-32 rounded-full border-4 transition-all duration-300 shadow-inner ${isTimerRunning ? 'border-red-500 bg-red-50 text-red-600 animate-pulse shadow-red-200' : 'border-orange-100 bg-orange-50 text-orange-500 shadow-orange-100'}`}>
                                <Timer size={22} className="mb-0.5 opacity-80" />
                                <span className="text-2xl sm:text-3xl font-black font-mono">{formatTime(callTimer)}</span>
                                <span className="text-[8px] sm:text-[9px] font-black uppercase tracking-widest opacity-70 mt-0.5">
                                  {isTimerRunning ? "Calling..." : "Duration"}
                                </span>
                            </div>
                        </div>

                        <div className="flex gap-2">
                            {!isTimerRunning ? (
                                <button type="button" onClick={handleStartCall} className="w-full bg-gradient-to-r from-emerald-500 to-green-600 text-white py-3.5 sm:py-4 rounded-2xl font-black uppercase tracking-wider text-xs sm:text-sm shadow-lg shadow-emerald-500/25 active:scale-[0.98] transition flex items-center justify-center gap-2 cursor-pointer">
                                    <PhoneCall size={18}/> Start Call (ডায়াল করুন)
                                </button>
                            ) : (
                                <button type="button" onClick={handleStopCall} className="w-full bg-gradient-to-r from-rose-500 to-red-600 text-white py-3.5 sm:py-4 rounded-2xl font-black uppercase tracking-wider text-xs sm:text-sm shadow-lg shadow-red-500/25 active:scale-[0.98] transition flex items-center justify-center gap-2 cursor-pointer">
                                    <PhoneForwarded size={18}/> End Call (কল শেষ করুন)
                                </button>
                            )}
                        </div>

                        <div className="space-y-1">
                            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1 block">Call Response (কথোপকথনের ফলাফল)</label>
                            <select value={callStatus} onChange={(e) => setCallStatus(e.target.value)} className="w-full border-2 border-slate-200 p-3.5 rounded-2xl font-bold text-sm outline-none focus:border-orange-500 bg-slate-50 focus:bg-white transition cursor-pointer text-slate-800">
                                <option value="Talked Successfully">✅ Talked Successfully (সফল কথা হয়েছে)</option>
                                <option value="Interested">🔥 Interested (আগ্রহী / Hot Lead)</option>
                                <option value="Will Visit Office">🏢 Will Visit Office (অফিসে আসবে)</option>
                                <option value="No Answer">📵 No Answer (কল ধরেনি)</option>
                                <option value="Call Later">⏳ Call Later (পরে কথা বলবে)</option>
                                <option value="Not Interested">🚫 Not Interested (আগ্রহী নয়)</option>
                            </select>
                        </div>

                        {callStatus === "Will Visit Office" && (
                          <div className="bg-amber-50 p-4 rounded-2xl border-2 border-amber-200 animate-in fade-in space-y-1">
                            <label className="text-[10px] font-black text-amber-800 uppercase tracking-widest block flex items-center gap-1.5">
                              <Calendar size={13} /> Office Visit Date (অফিস আসার তারিখ)
                            </label>
                            <input 
                              type="date" 
                              required
                              value={visitDate} 
                              onChange={(e) => setVisitDate(e.target.value)} 
                              className="w-full border-2 border-amber-300 p-3 rounded-xl font-bold text-sm outline-none bg-white text-slate-800 cursor-pointer"
                            />
                          </div>
                        )}

                        <div className="space-y-1">
                            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1 block">Next Follow-up Date (পরবর্তী কলের তারিখ)</label>
                            <input type="date" value={followupDate} onChange={(e) => setFollowupDate(e.target.value)} className="w-full border-2 border-slate-200 p-3 rounded-2xl font-bold text-sm outline-none focus:border-orange-500 bg-slate-50 focus:bg-white transition text-slate-800 cursor-pointer" />
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1 block">Short Note & Quick Presets (মন্তব্য ও ট্যাগ)</label>
                            <input type="text" value={callNote} onChange={(e) => setCallNote(e.target.value)} placeholder="কথাবার্তার সারসংক্ষেপ লিখুন..." className="w-full border-2 border-slate-200 p-3.5 rounded-2xl font-bold text-sm outline-none focus:border-orange-500 bg-slate-50 focus:bg-white transition text-slate-800" />
                            
                            <div className="pt-1">
                              <p className="text-[9px] font-black text-slate-400 uppercase tracking-wider mb-1.5 ml-1 flex items-center gap-1">
                                <Sparkles size={11} className="text-amber-500" /> ১-ক্লিক রেডিমেড ট্যাগ যুক্ত করুন:
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {QUICK_NOTES.map((tag, i) => (
                                  <button
                                    key={i}
                                    type="button"
                                    onClick={() => addQuickNote(tag.label)}
                                    className={`text-[11px] px-2.5 py-1 rounded-xl font-bold border transition-all active:scale-90 shadow-sm cursor-pointer ${tag.color}`}
                                  >
                                    + {tag.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                        </div>

                        <div className="pt-3 pb-1">
                          <button disabled={isSavingFeedback || isTimerRunning || callTimer === 0} type="submit" className="w-full bg-slate-900 hover:bg-black disabled:bg-slate-300 text-white py-4 rounded-2xl font-black uppercase tracking-wider text-sm shadow-xl shadow-slate-900/20 active:scale-[0.98] transition flex items-center justify-center gap-2 cursor-pointer">
                              {isSavingFeedback ? <Loader2 className="animate-spin" size={18}/> : <Save size={18}/>} Save Feedback (সংরক্ষণ করুন)
                          </button>
                        </div>
                    </form>
                </div>
            </div>
        )}

        {/* মেইন টেবিল */}
        {loading && leads.length === 0 ? (
             <div className="text-center py-20 text-gray-400 font-bold animate-pulse">FINDING SCHEDULED CALLS...</div>
        ) : leads.length === 0 ? (
            <div className="text-center py-20 flex flex-col items-center gap-3 opacity-50 bg-white rounded-3xl border">
                <span className="text-5xl">🎉</span>
                <p className="text-gray-500 font-bold text-lg uppercase">কোনো পেন্ডিং ফলো-আপ নেই!</p>
            </div>
        ) : (
          <>
            <div className="hidden md:block bg-white rounded-2xl shadow-sm border overflow-hidden">
                <table className="w-full text-left text-sm whitespace-nowrap">
                    <thead className="bg-gray-50 text-gray-400 font-bold border-b text-[10px] uppercase tracking-wider">
                        <tr>
                            <th className="px-6 py-4">Client Details</th>
                            <th className="px-6 py-4">Schedule Status</th>
                            <th className="px-6 py-4">Last Note / Call</th>
                            <th className="px-6 py-4 text-center">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {leads.map((item) => (
                            <tr key={item.id} className="hover:bg-orange-50/40 transition relative group">
                                <td className="px-6 py-4">
                                    <div className="flex flex-col items-start gap-1">
                                        <span className="font-extrabold text-gray-800 uppercase">{item.name}</span>
                                        <span className="text-xs text-blue-600 font-mono font-bold">{item.mobile}</span>
                                        <span className="text-[10px] text-gray-400 font-bold">Assigned: {item.assigned_to} • 🌍 {item.target_country || 'Saudi Arabia'}</span>
                                    </div>
                                </td>

                                <td className="px-6 py-4">
                                    {editingId === item.id ? (
                                        <input 
                                            type="date" 
                                            value={editDate} 
                                            onChange={(e) => setEditDate(e.target.value)} 
                                            className="border-2 border-orange-300 p-1.5 rounded-lg text-xs font-bold outline-none focus:border-orange-500"
                                        />
                                    ) : (
                                        <div className="flex flex-col gap-1 items-start">
                                            <span className="font-black text-slate-800">
                                                📅 {new Date(item.next_followup_date).toLocaleDateString('en-GB')}
                                            </span>
                                            {getFollowupBadge(item.next_followup_date)}
                                        </div>
                                    )}
                                </td>

                                <td className="px-6 py-4">
                                    {editingId === item.id && item.latestLog ? (
                                        <div className="flex flex-col gap-2">
                                            <select value={editStatus} onChange={(e) => setEditStatus(e.target.value)} className="border-2 border-orange-300 p-1.5 rounded-lg text-xs font-bold outline-none">
                                                <option value="Talked Successfully">Talked Successfully</option>
                                                <option value="Interested">Interested (Hot)</option>
                                                <option value="Will Visit Office">Will Visit Office</option>
                                                <option value="No Answer">No Answer / Didn't Pick</option>
                                                <option value="Call Later">Call Later</option>
                                                <option value="Not Interested">Not Interested</option>
                                            </select>
                                            <input type="text" value={editNote} onChange={(e) => setEditNote(e.target.value)} className="border-2 border-orange-300 p-1.5 rounded-lg text-xs font-bold outline-none w-[200px]" placeholder="Edit note..." />
                                        </div>
                                    ) : item.latestLog ? (
                                        <div className="flex flex-col gap-1 text-xs">
                                            <span className="font-bold text-slate-700">Call: {item.latestLog.call_status}</span>
                                            {item.latestLog.note && <span className="text-slate-500 truncate max-w-[220px]" title={item.latestLog.note}>📝 {item.latestLog.note}</span>}
                                        </div>
                                    ) : (
                                        <span className="text-xs text-slate-400 font-medium">No previous calls</span>
                                    )}
                                </td>

                                <td className="px-6 py-4 text-center">
                                    {editingId === item.id ? (
                                        <div className="flex justify-center gap-2">
                                            <button disabled={isSavingEdit} onClick={() => saveEditing(item.id, item.latestLog?.id)} className="bg-emerald-500 hover:bg-emerald-600 text-white p-2 rounded-lg shadow-sm transition active:scale-95">
                                                {isSavingEdit ? <Loader2 size={16} className="animate-spin"/> : <Check size={16}/>}
                                            </button>
                                            <button onClick={cancelEditing} className="bg-red-50 text-red-500 hover:bg-red-100 p-2 rounded-lg transition active:scale-95">
                                                <X size={16}/>
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="flex justify-center gap-2 items-center">
                                            <button onClick={() => openCallModal(item)} className="bg-orange-500 hover:bg-orange-600 text-white px-3.5 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest shadow-md transition flex items-center gap-1.5 active:scale-95 cursor-pointer">
                                                <PhoneCall size={12}/> Call
                                            </button>
                                            
                                            <a href={`https://wa.me/${cleanPhone(item.mobile)}`} target="_blank" className="w-8 h-8 flex items-center justify-center bg-green-50 text-[#25D366] border border-green-200 rounded-xl hover:bg-green-100 transition shadow-sm" title="Message on WhatsApp">
                                                💬
                                            </a>

                                            <button onClick={() => startEditing(item)} className="p-1.5 bg-gray-100 hover:bg-blue-100 text-gray-500 hover:text-blue-600 rounded-xl transition opacity-0 group-hover:opacity-100 cursor-pointer" title="Edit Date/Status">
                                                <Edit2 size={14}/>
                                            </button>
                                        </div>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* Mobile Cards View */}
            <div className="md:hidden space-y-4">
                {leads.map((item) => (
                    <div className="bg-white p-5 rounded-3xl shadow-sm border border-orange-100 relative" key={item.id}>
                        <div className="flex justify-between items-start mb-3 border-b border-dashed border-gray-200 pb-3">
                            <div>
                                <h3 className="font-black text-gray-800 uppercase text-base">{item.name}</h3>
                                <p className="text-blue-600 font-mono font-bold text-xs mt-0.5">{item.mobile}</p>
                            </div>
                            <div>{getFollowupBadge(item.next_followup_date)}</div>
                        </div>

                        {item.latestLog && (
                            <div className="mb-4 text-xs font-medium bg-slate-50 p-3 rounded-2xl border border-slate-100">
                                <p className="font-bold text-slate-700 mb-0.5">Last Call: {item.latestLog.call_status}</p>
                                {item.latestLog.note && <p className="text-slate-500">📝 {item.latestLog.note}</p>}
                            </div>
                        )}

                        <div className="grid grid-cols-[2fr_1fr] gap-2">
                            <button onClick={() => openCallModal(item)} className="bg-orange-500 text-white py-3 rounded-2xl text-center text-xs font-black shadow-md flex justify-center items-center gap-2 active:scale-95 transition">
                                <PhoneCall size={14}/> CALL NOW
                            </button>
                            <a href={`https://wa.me/${cleanPhone(item.mobile)}`} target="_blank" className="bg-[#25D366] text-white py-3 rounded-2xl text-center text-xs font-black shadow-md flex justify-center items-center gap-1.5 active:scale-95 transition">
                                💬 WA
                            </a>
                        </div>
                    </div>
                ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}