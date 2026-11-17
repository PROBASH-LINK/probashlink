"use client";

import { useState, useEffect, useCallback } from "react";
import {loadVerifiedProfile} from "@/lib/security/browser-session";
import { supabase } from "@/lib/supabase";
import toast from "react-hot-toast";
import { Toaster } from "@/components/theme/ThemedToaster";
import {
  Loader2,
  X,
  PhoneCall,
  Timer,
  Save,
  PhoneForwarded,
  Filter,
  Search,
  User,
  Layers,
  Calendar,
  Building,
  Plane,
  FileText,
  ShieldCheck
} from "lucide-react";

type CallLog = {lead_id:number;duration_seconds:number;call_status:string;note:string;created_at:string};
type KsaLead = {id:number;created_at:string;name:string;mobile:string;service_category:string;service_type:string;source:string;assigned_to:string;status:string;next_followup_date:string|null;latestLog?:CallLog|null;responseTimeMins?:number|null};
type KsaStaff = {name:string;role:string;phone?:string};

export default function KsaMyLeadsPage() {

  const [leads, setLeads] = useState<KsaLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<{name?:string;role?:string}|null>(null);

  // 🟢 Filters
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState("All");
  const [filterSource, setFilterSource] = useState("All");

  const [page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);

  const [staffList, setStaffList] = useState<KsaStaff[]>([]);

  // 🚀 Smart Call Tracker States
  const [isCallModalOpen, setIsCallModalOpen] = useState(false);
  const [activeCallLead, setActiveCallLead] = useState<KsaLead|null>(null);
  const [callTimer, setCallTimer] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [callStartTime, setCallStartTime] = useState<number | null>(null);

  const [callStatus, setCallStatus] = useState("Talked Successfully");
  const [callNote, setCallNote] = useState("");
  const [followupDate, setFollowupDate] = useState("");
  const [isSavingFeedback, setIsSavingFeedback] = useState(false);

  const limit = 50;

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      const profile = await loadVerifiedProfile("ksa", {signal:controller.signal});
      const {data,error} = await supabase.from('ksa_branch_staff_list').select('name, role, phone').eq('status','Active').abortSignal(controller.signal);
      if(error) throw error;
      return {profile,staff:data ?? []};
    };
    load().then(({profile,staff}) => { if(!controller.signal.aborted) {setCurrentUser(profile); setStaffList(staff);} })
      .catch(() => { if(!controller.signal.aborted) toast.error("Unable to load your verified profile."); });
    return () => controller.abort();
  }, []);

  // 🔄 ksa_leads টেবিল থেকে ডাটা এবং লেটেস্ট কল হিস্ট্রি ফেচ
  const fetchLeads = useCallback(async (signal?:AbortSignal) => {
    try {
    setLoading(true);
    const sessionUser = await loadVerifiedProfile("ksa", {signal});
    if(signal?.aborted) return;

    const from = page * limit;
    const to = from + limit - 1;

    let query = supabase
      .from('ksa_leads')
      .select('id, created_at, name, mobile, service_category, service_type, source, assigned_to, status, next_followup_date', { count: 'exact' });

    // সাধারণ স্টাফ হলে শুধু তার লিড দেখাবে (এডমিন/ম্যানেজার সব দেখতে পারবে)
    const role = sessionUser?.role?.toUpperCase();
    if (role !== "ADMIN" && role !== "BRANCH MANAGER") {
      if(!sessionUser?.name) throw new Error('ACCESS_DENIED');
      query = query.eq('assigned_to', sessionUser.name);
    }

    if (searchTerm) {
      query = query.or(`name.ilike.%${searchTerm}%,mobile.ilike.%${searchTerm}%,service_type.ilike.%${searchTerm}%`);
    }

    if (filterStatus !== "All") {
      query = query.eq('status', filterStatus);
    }

    if (filterSource !== "All") {
      query = query.eq('source', filterSource);
    }

    query = query.order('created_at', { ascending: false }).range(from, to);
    const {data,count,error} = await (signal ? query.abortSignal(signal) : query);
    if(signal?.aborted) return;
    if(error) throw error;

    if (!error && data && data.length > 0) {
      const leadIds = data.map(l => l.id);
      const { data: callLogs, error: callError } = await supabase
        .from('ksa_lead_call_logs')
        .select('lead_id, duration_seconds, call_status, note, created_at')
        .in('lead_id', leadIds)
        .order('created_at', { ascending: false });

      if(callError) throw callError;
      const enrichedData = data.map((lead: KsaLead) => {
        const latestLog = callLogs?.find((log: CallLog) => log.lead_id === lead.id);

        let responseTimeMins = null;
        if (latestLog) {
          const leadTime = new Date(lead.created_at).getTime();
          const callTime = new Date(latestLog.created_at).getTime();
          responseTimeMins = Math.max(0, Math.floor((callTime - leadTime) / 60000));
        }

        return { ...lead, latestLog: latestLog || null, responseTimeMins };
      });

      if(signal?.aborted) return;
      setLeads(enrichedData);
      setTotalCount(count || 0);
    } else {
      setLeads([]);
      setTotalCount(0);
    }
    } catch { if(!signal?.aborted) {setLeads([]); setTotalCount(0); toast.error("Unable to load leads.");} }
    finally { if(!signal?.aborted) setLoading(false); }
  }, [page, searchTerm, filterStatus, filterSource]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => { void fetchLeads(controller.signal); }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [fetchLeads]);

  // 🚀 Smart Call Timer Engine (ট্যাব পরিবর্তন হলে অটো এন্ড হবে)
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
        toast.success("কল অটোমেটিক এন্ড হয়েছে!", { icon: "⏱️" });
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
    if (mins <= 3) return "text-ink-emerald-600 bg-surface-emerald-50 px-1 rounded font-black";
    if (mins <= 5) return "text-ink-blue-600 bg-surface-blue-50 px-1 rounded font-bold";
    return "text-ink-red-500 bg-surface-red-50 px-1 rounded font-bold";
  };

  const cleanPhone = (phone: string | number | null | undefined) => {
    if (!phone) return "";
    const digitsOnly = String(phone).replace(/\D/g, "");
    if (digitsOnly.startsWith("88")) return "+" + digitsOnly;
    return "+88" + digitsOnly;
  };

  // 🚀 Smart Call Modal
  const openCallModal = (lead: KsaLead) => {
    setActiveCallLead(lead);
    setCallTimer(0);
    setIsTimerRunning(false);
    setCallStartTime(null);
    setCallStatus("Talked Successfully");
    setCallNote("");
    setFollowupDate("");
    setIsCallModalOpen(true);
  };

  const handleStartCall = () => {
    if(!activeCallLead) return;
    setIsTimerRunning(true);
    setCallStartTime(Date.now());
    window.location.href = `tel:${cleanPhone(activeCallLead.mobile)}`;
  };

  const handleStopCall = () => {
    setIsTimerRunning(false);
    setCallStartTime(null);
  };

  const handleSaveFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if(!activeCallLead) return;
    setIsSavingFeedback(true);
    try {
      await supabase.from('ksa_lead_call_logs').insert({
        lead_id: activeCallLead.id,
        staff_name: currentUser?.name || "KSA Staff",
        duration_seconds: callTimer,
        call_status: callStatus,
        note: callNote,
        next_followup_date: followupDate || null
      });

      const leadUpdate: {next_followup_date?:string;status?:string} = {};
      if (followupDate) leadUpdate.next_followup_date = followupDate;

      if (callStatus === "Interested" || callStatus === "Will Visit Office") leadUpdate.status = "Interested";
      else if (callStatus === "Not Interested") leadUpdate.status = "Not Interested";
      else leadUpdate.status = "Contacted";

      await supabase.from('ksa_leads').update(leadUpdate).eq('id', activeCallLead.id);

      toast.success("Feedback Saved Successfully!");
      setIsCallModalOpen(false);
      fetchLeads();
    } catch {
      toast.error("Failed to save feedback.");
    } finally {
      setIsSavingFeedback(false);
    }
  };

  const handleStatusChange = async (id: number, newStatus: string) => {
    setLeads(prev => prev.map(l => l.id === id ? { ...l, status: newStatus } : l));
    await supabase.from('ksa_leads').update({ status: newStatus }).eq('id', id);
    toast.success("Status Updated!");
  };

  // স্টাফকে লিড অ্যাসাইন করা
  const handleAssignStaff = async (leadId: number, staffName: string) => {
    setLeads(prev => prev.map(l => l.id === leadId ? { ...l, assigned_to: staffName } : l));
    await supabase.from('ksa_leads').update({ assigned_to: staffName }).eq('id', leadId);
    toast.success(`Assigned to ${staffName}!`);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "New": return "bg-surface-yellow-50 text-ink-yellow-700 border-line-yellow-200";
      case "Contacted": return "bg-surface-blue-50 text-ink-blue-700 border-line-blue-200";
      case "Interested": return "bg-surface-green-50 text-ink-green-700 border-line-green-200";
      case "Not Interested": return "bg-surface-red-50 text-ink-red-700 border-line-red-200";
      case "Converted": return "bg-surface-emerald-100 text-ink-emerald-800 border-line-emerald-300";
      default: return "bg-surface-gray-50 text-ink-gray-700 border-line-gray-200";
    }
  };

  const getSourceBadge = (source: string, category: string) => {
    switch(source) {
      case '/ksa/visa':
        return (
          <span className="bg-surface-purple-100 text-ink-purple-700 border border-line-purple-200 px-2 py-0.5 rounded text-xs print:text-[9px] font-bold uppercase tracking-wider flex items-center gap-1">
            <ShieldCheck size={10}/> Visa Landing
          </span>
        );
      case '/ksa/exit':
        return (
          <span className="bg-surface-orange-100 text-ink-orange-700 border border-line-orange-200 px-2 py-0.5 rounded text-xs print:text-[9px] font-bold uppercase tracking-wider flex items-center gap-1">
            <Plane size={10}/> Exit Landing
          </span>
        );
      case '/ksa/jajo':
        return (
          <span className="bg-surface-blue-100 text-ink-blue-700 border border-line-blue-200 px-2 py-0.5 rounded text-xs print:text-[9px] font-bold uppercase tracking-wider flex items-center gap-1">
            <FileText size={10}/> Jawazat Landing
          </span>
        );
      default:
        return <span className="bg-surface-gray-100 text-ink-gray-700 border border-line-gray-200 px-2 py-0.5 rounded text-xs print:text-[9px] font-bold uppercase">{category || 'Web Lead'}</span>;
    }
  };

  const role = currentUser?.role?.toUpperCase();
  const isAdmin = role === "ADMIN" || role === "BRANCH MANAGER";

  return (
    <div className="w-full flex flex-col min-h-screen bg-surface-gray-50 pb-20 font-sans relative">
      <Toaster position="top-center" />

      {/* Header */}
      <div className="bg-surface-white shadow-sm border-b sticky top-0 z-20 px-4 py-4 mb-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
          <div>
            <p className="text-ink-teal-700 text-xs print:text-[10px] uppercase font-bold tracking-widest mb-1 flex items-center gap-1">
              <PhoneCall size={12}/> KSA Web Inquiries
            </p>
            <h1 className="text-xl font-extrabold text-ink-gray-800 flex items-center gap-2">
              My Leads <span className="text-ink-teal-700">(KSA Applications)</span>
              <span className="bg-surface-teal-100 text-ink-teal-700 px-2.5 py-0.5 rounded-full text-xs font-mono">{totalCount}</span>
            </h1>
          </div>

          {/* Search & Filters */}
          <div className="flex flex-col sm:flex-row w-full md:w-auto gap-2.5">
            <div className="relative w-full sm:w-56">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-gray-600" size={15} />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => { setSearchTerm(e.target.value); setPage(0); }}
                placeholder="Search name, phone..."
                className="w-full pl-9 pr-3 py-2 text-xs font-bold border border-line-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 bg-surface-gray-50"
              />
            </div>

            {/* Source Filter */}
            <select
              value={filterSource}
              onChange={(e) => { setFilterSource(e.target.value); setPage(0); }}
              className="border bg-surface-gray-50 px-3 py-2 rounded-xl text-xs outline-none focus:ring-2 focus:ring-teal-500 font-bold text-ink-gray-600 cursor-pointer"
            >
              <option value="All">🌐 All Sources</option>
              <option value="/ksa/visa">🛂 Visa (/ksa/visa)</option>
              <option value="/ksa/exit">✈️ Exit (/ksa/exit)</option>
              <option value="/ksa/jajo">📄 Jawazat (/ksa/jajo)</option>
            </select>

            {/* Status Filter */}
            <select
              value={filterStatus}
              onChange={(e) => { setFilterStatus(e.target.value); setPage(0); }}
              className="border bg-surface-gray-50 px-3 py-2 rounded-xl text-xs outline-none focus:ring-2 focus:ring-teal-500 font-bold text-ink-gray-600 cursor-pointer"
            >
              <option value="All">All Statuses</option>
              <option value="New">🆕 New Lead</option>
              <option value="Contacted">📞 Contacted</option>
              <option value="Interested">🔥 Interested (Hot)</option>
              <option value="Not Interested">🚫 Not Interested</option>
              <option value="Converted">✅ Converted</option>
            </select>

            <button onClick={() => void fetchLeads()} className="bg-action-teal-600 hover:bg-teal-700 text-white px-4 py-2 rounded-xl text-xs font-bold shadow transition whitespace-nowrap">
              🔄 Refresh
            </button>
          </div>
        </div>
      </div>

      {/* 🚀 SMART CALL MODAL */}
      {isCallModalOpen && activeCallLead && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/90 backdrop-blur-sm animate-in fade-in">
          <div className="bg-surface-white w-full max-w-md rounded-[2rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300">
            <div className="bg-teal-700 p-6 flex justify-between items-center text-white relative overflow-hidden">
              <div className="relative z-10">
                <p className="text-xs print:text-[10px] text-teal-200 font-black uppercase tracking-widest mb-1">KSA Call Tracker</p>
                <h3 className="font-black text-xl">{activeCallLead.name}</h3>
                <p className="font-mono text-xs font-bold mt-1 text-teal-100">{activeCallLead.mobile}</p>
                <p className="text-xs print:text-[10px] text-teal-200 mt-0.5">Service: {activeCallLead.service_type || activeCallLead.service_category}</p>
              </div>
              <button onClick={() => setIsCallModalOpen(false)} className="relative z-10 p-2 bg-white/10 hover:bg-white/20 rounded-full transition"><X size={20}/></button>
            </div>

            <form onSubmit={handleSaveFeedback} className="p-6">
              <div className="flex justify-center mb-5">
                <div className={`flex flex-col items-center justify-center w-28 h-28 rounded-full border-4 transition-all duration-300 ${isTimerRunning ? 'border-red-500 animate-pulse bg-surface-red-50 text-ink-red-600' : 'border-line-teal-100 bg-surface-teal-50 text-ink-teal-700'}`}>
                  <Timer size={22} className="mb-0.5" />
                  <span className="text-2xl font-black font-mono tracking-wider">{formatTime(callTimer)}</span>
                  <span className="text-xs print:text-[8px] font-bold uppercase tracking-widest mt-0.5">Duration</span>
                </div>
              </div>

              <div className="flex gap-3 mb-5">
                {!isTimerRunning ? (
                  <button type="button" onClick={handleStartCall} className="flex-1 bg-action-green-500 hover:bg-action-green-600 text-white py-3 rounded-xl font-black uppercase tracking-widest text-xs shadow-md active:scale-95 transition flex items-center justify-center gap-2">
                    <PhoneCall size={16}/> Start Call
                  </button>
                ) : (
                  <button type="button" onClick={handleStopCall} className="flex-1 bg-action-red-500 hover:bg-action-red-600 text-white py-3 rounded-xl font-black uppercase tracking-widest text-xs shadow-md active:scale-95 transition flex items-center justify-center gap-2">
                    <PhoneForwarded size={16}/> End Call
                  </button>
                )}
              </div>

              <div className="space-y-3.5">
                <div>
                  <label className="text-xs print:text-[10px] font-black text-ink-gray-500 uppercase tracking-widest mb-1 block">Call Response</label>
                  <select
                    value={callStatus}
                    onChange={(e) => setCallStatus(e.target.value)}
                    className="w-full border-2 border-line-gray-200 p-2.5 rounded-xl font-bold text-xs outline-none focus:border-teal-500 bg-surface-gray-50"
                  >
                    <option value="Talked Successfully">✅ Talked Successfully</option>
                    <option value="Interested">🔥 Interested (Hot)</option>
                    <option value="Will Visit Office">🏢 Will Visit Office</option>
                    <option value="No Answer">📵 No Answer / Didn&apos;t Pick</option>
                    <option value="Switched Off">📴 Switched Off / Busy</option>
                    <option value="Call Later">⏳ Call Later</option>
                    <option value="Not Interested">🚫 Not Interested</option>
                    <option value="Wrong Number">❓ Wrong Number</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs print:text-[10px] font-black text-ink-gray-500 uppercase tracking-widest mb-1 block">Follow-up Date (Optional)</label>
                  <input
                    type="date"
                    value={followupDate}
                    onChange={(e) => setFollowupDate(e.target.value)}
                    className="w-full border-2 border-line-gray-200 p-2 rounded-xl font-bold text-xs outline-none focus:border-teal-500 bg-surface-gray-50"
                  />
                </div>

                <div>
                  <label className="text-xs print:text-[10px] font-black text-ink-gray-500 uppercase tracking-widest mb-1 block">Short Note</label>
                  <input
                    type="text"
                    value={callNote}
                    onChange={(e) => setCallNote(e.target.value)}
                    placeholder="Customer feedback / requirements..."
                    className="w-full border-2 border-line-gray-200 p-2.5 rounded-xl font-bold text-xs outline-none focus:border-teal-500 bg-surface-gray-50"
                  />
                </div>
              </div>

              <button disabled={isSavingFeedback || isTimerRunning || callTimer === 0} type="submit" className="w-full mt-5 bg-slate-900 hover:bg-black disabled:bg-surface-gray-300 text-white py-3.5 rounded-xl font-black uppercase tracking-widest text-xs shadow-md transition flex items-center justify-center gap-2">
                {isSavingFeedback ? <Loader2 className="animate-spin" size={16}/> : <Save size={16}/>} Save Feedback
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Main Leads View */}
      <div className="max-w-7xl mx-auto w-full px-4">
        {loading && leads.length === 0 ? (
          <div className="text-center py-20 text-ink-gray-600 font-bold animate-pulse">CONNECTING KSA LEADS...</div>
        ) : leads.length === 0 ? (
          <div className="text-center py-20 flex flex-col items-center gap-3 bg-surface-white rounded-3xl border border-line-gray-200 p-8 shadow-sm">
            <span className="text-4xl">📭</span>
            <p className="text-ink-gray-500 font-bold text-sm uppercase tracking-wide">কোনো লিড পাওয়া যায়নি!</p>
            <p className="text-xs text-ink-gray-600">নতুন আবেদন আসলে সাথে সাথে এই পেজে চলে আসবে।</p>
          </div>
        ) : (
          <>
            {/* 💻 Desktop Table View */}
            <div className="hidden md:block bg-surface-white rounded-2xl shadow-sm border overflow-hidden">
              <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="bg-surface-gray-50 text-ink-gray-600 font-bold border-b text-xs print:text-[10px] uppercase tracking-wider">
                  <tr>
                    <th className="px-6 py-4 w-10">SL</th>
                    <th className="px-6 py-4">Client & Inquired Service</th>
                    <th className="px-6 py-4">Call Info & Notes</th>
                    <th className="px-6 py-4">Assigned Staff</th>
                    <th className="px-6 py-4 text-center">Status</th>
                    <th className="px-6 py-4 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-gray-100">
                  {leads.map((item, index) => (
                    <tr key={item.id} className="hover:bg-surface-teal-50/40 transition">
                      <td className="px-6 py-4 text-ink-gray-600 font-mono font-bold text-xs">{(page * limit) + index + 1}</td>

                      <td className="px-6 py-4">
                        <div className="flex flex-col items-start gap-1">
                          <div className="flex items-center gap-2">
                            <span className="font-extrabold text-ink-gray-900 uppercase">{item.name}</span>
                            {getSourceBadge(item.source, item.service_category)}
                          </div>
                          <div className="flex items-center gap-2 mt-0.5">
                            <span className="text-xs text-ink-teal-700 font-mono font-bold">📱 {item.mobile}</span>
                          </div>
                          <span className="text-xs print:text-[11px] font-bold text-ink-gray-600 bg-surface-gray-100 px-2 py-0.5 rounded">
                            💼 {item.service_type || item.service_category}
                          </span>
                        </div>
                      </td>

                      <td className="px-6 py-4">
                        {item.latestLog ? (
                          <div className="flex flex-col gap-1 text-xs">
                            <span className="font-bold text-ink-slate-800">Response: {item.latestLog.call_status}</span>
                            <span className="text-ink-slate-500 text-xs print:text-[11px]">⏱️ Duration: {formatDurationStr(item.latestLog.duration_seconds)}</span>
                            <span className="text-ink-slate-500 text-xs print:text-[11px]">
                              ⚡ Speed: <span className={getResponseColor(item.responseTimeMins ?? 0)}>{formatResponseTime(item.responseTimeMins ?? 0)}</span>
                            </span>
                            {item.next_followup_date && (
                              <span className="text-ink-orange-700 font-bold text-xs print:text-[10px]">
                                📅 Follow-up: {new Date(item.next_followup_date).toLocaleDateString('en-GB')}
                              </span>
                            )}
                            {item.latestLog.note && (
                              <span className="text-ink-slate-500 truncate max-w-[200px] text-xs print:text-[11px]" title={item.latestLog.note}>
                                📝 {item.latestLog.note}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-ink-slate-600 font-medium">No calls yet</span>
                        )}
                      </td>

                      <td className="px-6 py-4">
                        {isAdmin ? (
                          <select
                            value={item.assigned_to || ""}
                            onChange={(e) => handleAssignStaff(item.id, e.target.value)}
                            className="border border-line-gray-200 bg-surface-gray-50 px-2.5 py-1 rounded-lg text-xs font-bold text-ink-gray-700 outline-none"
                          >
                            <option value="">Unassigned</option>
                            {staffList.map((s, i) => (
                              <option key={i} value={s.name}>{s.name}</option>
                            ))}
                          </select>
                        ) : (
                          <span className="bg-surface-gray-100 text-ink-gray-700 px-2 py-1 rounded text-xs font-bold">
                            {item.assigned_to || "Unassigned"}
                          </span>
                        )}
                      </td>

                      <td className="px-6 py-4 text-center">
                        <select
                          value={item.status || "New"}
                          onChange={(e) => handleStatusChange(item.id, e.target.value)}
                          className={`px-3 py-1 rounded-full text-xs print:text-[10px] font-black cursor-pointer border shadow-sm outline-none transition ${getStatusColor(item.status)}`}
                        >
                          <option value="New">NEW</option>
                          <option value="Contacted">CONTACTED</option>
                          <option value="Interested">HOT</option>
                          <option value="Not Interested">NO</option>
                          <option value="Converted">CONVERTED</option>
                        </select>
                      </td>

                      <td className="px-6 py-4 text-center">
                        <div className="flex justify-center gap-2">
                          <button onClick={() => openCallModal(item)} className="bg-action-teal-600 hover:bg-teal-700 text-white px-3.5 py-1.5 rounded-lg text-xs print:text-[10px] font-black uppercase tracking-wider shadow-sm transition flex items-center gap-1.5">
                            <PhoneCall size={12}/> Call
                          </button>
                          <a href={`https://wa.me/${cleanPhone(item.mobile)}`} target="_blank" rel="noreferrer" className="w-7 h-7 flex items-center justify-center bg-surface-green-50 text-ink-green-700 border border-line-green-200 rounded-full hover:bg-surface-green-100 transition shadow-sm text-xs font-bold" title="WhatsApp Message">
                            💬
                          </a>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="flex justify-between items-center bg-surface-gray-50 p-4 border-t">
                <span className="text-xs print:text-[10px] font-bold text-ink-gray-600 uppercase tracking-widest">Page {page + 1}</span>
                <div className="flex gap-2">
                  <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="px-3.5 py-1.5 bg-surface-white border rounded-xl text-xs font-bold disabled:opacity-30 transition">Prev</button>
                  <button disabled={(page + 1) * limit >= totalCount} onClick={() => setPage(p => p + 1)} className="px-3.5 py-1.5 bg-action-teal-600 text-white rounded-xl text-xs font-bold disabled:opacity-30 transition">Next</button>
                </div>
              </div>
            </div>

            {/* 📱 Mobile View */}
            <div className="md:hidden space-y-4">
              {leads.map((item) => (
                <div key={item.id} className="bg-surface-white p-5 rounded-3xl shadow-sm border border-line-gray-100 relative space-y-3">
                  <div className="flex justify-between items-start border-b border-line-gray-100 pb-3">
                    <div>
                      <div className="mb-1">{getSourceBadge(item.source, item.service_category)}</div>
                      <h3 className="font-black text-ink-gray-800 uppercase text-base">{item.name}</h3>
                      <p className="text-ink-teal-700 font-mono font-bold text-xs mt-0.5">📱 {item.mobile}</p>
                    </div>
                    <select
                      value={item.status || "New"}
                      onChange={(e) => handleStatusChange(item.id, e.target.value)}
                      className={`px-2 py-1 rounded-lg text-xs print:text-[10px] font-black border outline-none ${getStatusColor(item.status)}`}
                    >
                      <option value="New">NEW</option>
                      <option value="Contacted">CALL</option>
                      <option value="Interested">HOT</option>
                      <option value="Not Interested">NO</option>
                      <option value="Converted">CONVERTED</option>
                    </select>
                  </div>

                  <div className="text-xs bg-surface-gray-50 p-2.5 rounded-xl text-ink-gray-600">
                    <p>💼 Service: <strong className="text-ink-gray-900">{item.service_type || item.service_category}</strong></p>
                    <p className="text-xs print:text-[10px] text-ink-gray-600 mt-1">📅 Date: {new Date(item.created_at).toLocaleDateString()}</p>
                  </div>

                  {item.latestLog && (
                    <div className="bg-surface-teal-50/50 p-3 rounded-xl border border-line-teal-100 text-xs text-ink-slate-700 space-y-1">
                      <div className="flex justify-between">
                        <span>Response: <strong>{item.latestLog.call_status}</strong></span>
                        <span>⏱️ {formatDurationStr(item.latestLog.duration_seconds)}</span>
                      </div>
                      {item.latestLog.note && <p className="text-xs print:text-[11px] text-ink-slate-500">📝 {item.latestLog.note}</p>}
                    </div>
                  )}

                  <div className="grid grid-cols-[2fr_1fr] gap-2 pt-1">
                    <button onClick={() => openCallModal(item)} className="bg-action-teal-600 text-white py-2.5 rounded-xl text-center text-xs font-black shadow flex justify-center items-center gap-2">
                      <PhoneCall size={14}/> SMART CALL
                    </button>
                    <a href={`https://wa.me/${cleanPhone(item.mobile)}`} target="_blank" rel="noreferrer" className="bg-[#087f5b] text-white py-2.5 rounded-xl text-center text-xs font-black shadow flex justify-center items-center gap-1">
                      WA 💬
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
