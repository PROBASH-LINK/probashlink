// ফাইল পাথ: src/app/management/dashboard/follow-ups/page.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import toast, { Toaster } from "react-hot-toast"; 
import { useCountry } from "@/context/CountryContext"; 
import { Loader2, X, PhoneCall, Timer, Save, PhoneForwarded, CalendarClock, Edit2, Check } from "lucide-react"; 

export default function FollowUpsPage() {
  const router = useRouter();
  const { selectedCountry } = useCountry();

  const [leads, setLeads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<any>(null);
  
  // Filters
  const [searchTerm, setSearchTerm] = useState(""); 
  const [filterDate, setFilterDate] = useState("Today"); 
  
  const [page, setPage] = useState(0); 
  const [totalCount, setTotalCount] = useState(0);
  const limit = 50;

  // Smart Call Tracker States
  const [isCallModalOpen, setIsCallModalOpen] = useState(false);
  const [activeCallLead, setActiveCallLead] = useState<any>(null);
  const [callTimer, setCallTimer] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [callStartTime, setCallStartTime] = useState<number | null>(null);

  const [callStatus, setCallStatus] = useState("Talked Successfully");
  const [callNote, setCallNote] = useState("");
  const [followupDate, setFollowupDate] = useState("");
  const [isSavingFeedback, setIsSavingFeedback] = useState(false);

  // 🚀 Inline Edit States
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

  // Fetch Follow-up Leads
  const fetchFollowUps = useCallback(async () => {
    setLoading(true);
    const sessionUser = JSON.parse(localStorage.getItem("currentUser") || "{}");
    
    const from = page * limit;
    const to = from + limit - 1;

    const todayStr = new Date(new Date().getTime() + (6 * 60 * 60 * 1000)).toISOString().split('T')[0];

    let query = supabase
      .from('leads')
      .select('id, created_at, name, mobile, city, assigned_to, status, next_followup_date', { count: 'estimated' })
      .not('next_followup_date', 'is', null)
      .eq('country', selectedCountry); 

    if (sessionUser.role !== "Admin" && sessionUser.role !== "HR") {
      query = query.eq('assigned_to', sessionUser.username);
    }

    if (searchTerm) {
        query = query.or(`name.ilike.%${searchTerm}%,mobile.ilike.%${searchTerm}%,city.ilike.%${searchTerm}%`);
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
            .select('id, lead_id, duration_seconds, call_status, note, created_at')
            .in('lead_id', leadIds)
            .order('created_at', { ascending: false });

        const enrichedData = data.map((lead: any) => {
            const latestLog = callLogs?.find((log: any) => log.lead_id === lead.id);
            return { ...lead, latestLog: latestLog || null };
        });

        setLeads(enrichedData);
        setTotalCount(count || 0);
    } else if (!error) {
        setLeads([]);
        setTotalCount(0);
    }
    setLoading(false);
  }, [page, searchTerm, selectedCountry, filterDate]);

  useEffect(() => {
    const timer = setTimeout(() => { fetchFollowUps(); }, 400);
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
              toast.success("কল অটোমেটিক এন্ড হয়েছে!", { icon: "⏱️" });
          }
      };
      if (isTimerRunning) document.addEventListener('visibilitychange', handleVisibilityChange);
      return () => {
          clearInterval(interval);
          document.removeEventListener('visibilitychange', handleVisibilityChange);
      };
  }, [isTimerRunning, callStartTime]);

  const formatTime = (s: number) => `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;
  const cleanPhone = (phone: any) => phone ? "+88" + String(phone).replace(/\D/g, "").slice(-11) : "";

  // 🚀 Inline Edit Controls
  const startEditing = (item: any) => {
      setEditingId(item.id);
      setEditDate(item.next_followup_date || "");
      setEditStatus(item.latestLog?.call_status || "");
      setEditNote(item.latestLog?.note || "");
  };

  const cancelEditing = () => {
      setEditingId(null);
  };

  const saveEditing = async (leadId: number, logId?: number) => {
      setIsSavingEdit(true);
      try {
          // ১. লিড টেবিল আপডেট
          if (editDate) {
              await supabase.from('leads').update({ next_followup_date: editDate }).eq('id', leadId);
          }
          
          // ২. কল লগ আপডেট (যদি আগে থেকে কল লগ থাকে)
          if (logId && (editStatus || editNote)) {
              await supabase.from('lead_call_logs').update({ 
                  call_status: editStatus, 
                  note: editNote 
              }).eq('id', logId);
          }

          toast.success("Data updated successfully!");
          setEditingId(null);
          fetchFollowUps(); // ডাটা রিফ্রেশ
      } catch (err) {
          toast.error("Failed to update data.");
      } finally {
          setIsSavingEdit(false);
      }
  };

  const openCallModal = (lead: any) => {
      setActiveCallLead(lead);
      setCallTimer(0);
      setIsTimerRunning(false);
      setCallStartTime(null);
      setCallStatus("Talked Successfully");
      setCallNote("");
      setFollowupDate(lead.next_followup_date || "");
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
              country: selectedCountry
          });

          let leadUpdate: any = {};
          if (followupDate) leadUpdate.next_followup_date = followupDate;
          
          if (callStatus === "Interested" || callStatus === "Will Visit Office") leadUpdate.status = "Interested";
          else if (callStatus === "Not Interested") leadUpdate.status = "Not Interested";
          else leadUpdate.status = "Contacted";

          await supabase.from('leads').update(leadUpdate).eq('id', activeCallLead.id);

          toast.success("Follow-up Saved Successfully!");
          setIsCallModalOpen(false);
          fetchFollowUps(); 
      } catch (err) {
          toast.error("Failed to save feedback.");
      } finally {
          setIsSavingFeedback(false);
      }
  };

  const getFollowupBadge = (dateStr: string) => {
      const today = new Date(new Date().getTime() + (6 * 60 * 60 * 1000)).toISOString().split('T')[0];
      if (dateStr === today) return <span className="bg-orange-100 text-orange-700 px-2 py-1 rounded text-[10px] font-black uppercase animate-pulse">🔥 Call Today</span>;
      if (dateStr < today) return <span className="bg-red-100 text-red-700 px-2 py-1 rounded text-[10px] font-black uppercase">🚨 Overdue</span>;
      return <span className="bg-blue-100 text-blue-700 px-2 py-1 rounded text-[10px] font-black uppercase">⏳ Upcoming</span>;
  };

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-20 font-sans relative">
      <Toaster position="top-center" />

      {/* Header */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-20 px-4 py-4 mb-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
            <div>
                <p className="text-orange-500 text-[10px] uppercase font-bold tracking-widest mb-1">Scheduled Calls</p>
                <h1 className="text-xl font-extrabold text-gray-800 flex items-center gap-2">
                    Follow-ups <span className="text-orange-600">({selectedCountry})</span>
                    <span className="bg-orange-100 text-orange-600 px-2 py-0.5 rounded-full text-xs">{totalCount}</span>
                </h1>
            </div>
            
            <div className="flex flex-col sm:flex-row w-full md:w-auto gap-3">
                <input 
                    type="text" 
                    onChange={(e) => {setSearchTerm(e.target.value); setPage(0);}}
                    placeholder="Search client name or mobile..." 
                    className="w-full sm:w-48 border bg-gray-50 px-4 py-2 rounded-xl text-sm outline-none focus:ring-2 focus:ring-orange-500 shadow-sm transition-all" 
                />
                
                {/* 🟢 Follow-up Filter */}
                <div className="relative w-full sm:w-auto">
                    <select 
                        value={filterDate} 
                        onChange={(e) => {setFilterDate(e.target.value); setPage(0);}}
                        className="w-full sm:w-40 appearance-none border bg-orange-50 pl-10 pr-4 py-2 rounded-xl text-sm outline-none focus:ring-2 focus:ring-orange-500 shadow-sm transition-all font-black text-orange-700 cursor-pointer"
                    >
                        <option value="All">📅 All Follow-ups</option>
                        <option value="Today">🔥 Today's Call</option>
                        <option value="Overdue">🚨 Missed / Overdue</option>
                        <option value="Upcoming">⏳ Upcoming</option>
                    </select>
                    <CalendarClock size={16} className="absolute left-3.5 top-2.5 text-orange-500 pointer-events-none" />
                </div>

                <button onClick={fetchFollowUps} className="bg-slate-900 hover:bg-black text-white px-5 py-2.5 rounded-xl text-sm font-bold shadow-lg transition whitespace-nowrap">
                    🔄 Refresh
                </button>
            </div>
        </div>
      </div>

      {/* 🚀 SMART CALL MODAL */}
      {isCallModalOpen && activeCallLead && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/90 backdrop-blur-sm animate-in fade-in">
              <div className="bg-white w-full max-w-md rounded-[2rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300">
                  <div className="bg-orange-500 p-6 flex justify-between items-center text-white relative overflow-hidden">
                      <div className="absolute -right-4 -top-4 w-32 h-32 bg-white/10 rounded-full blur-2xl"></div>
                      <div className="relative z-10">
                          <p className="text-[10px] text-orange-100 font-black uppercase tracking-widest mb-1">Follow-up Call</p>
                          <h3 className="font-black text-xl flex items-center gap-2">
                              {activeCallLead.name}
                          </h3>
                          <p className="font-mono text-sm font-bold mt-1 text-orange-100">{activeCallLead.mobile}</p>
                      </div>
                      <button onClick={() => setIsCallModalOpen(false)} className="relative z-10 p-2 bg-white/10 hover:bg-white/20 rounded-full transition"><X size={20}/></button>
                  </div>

                  <form onSubmit={handleSaveFeedback} className="p-6">
                      <div className="flex justify-center mb-6">
                          <div className={`flex flex-col items-center justify-center w-32 h-32 rounded-full border-4 transition-all duration-300 ${isTimerRunning ? 'border-red-500 animate-pulse bg-red-50 text-red-600' : 'border-orange-100 bg-orange-50 text-orange-500'}`}>
                              <Timer size={24} className="mb-1" />
                              <span className="text-3xl font-black font-mono tracking-wider">{formatTime(callTimer)}</span>
                              <span className="text-[9px] font-bold uppercase tracking-widest mt-1">Duration</span>
                          </div>
                      </div>

                      <div className="flex gap-3 mb-6">
                          {!isTimerRunning ? (
                              <button type="button" onClick={handleStartCall} className="flex-1 bg-green-500 hover:bg-green-600 text-white py-4 rounded-xl font-black uppercase tracking-widest text-sm shadow-md active:scale-95 transition flex items-center justify-center gap-2">
                                  <PhoneCall size={18}/> Start Call
                              </button>
                          ) : (
                              <button type="button" onClick={handleStopCall} className="flex-1 bg-red-500 hover:bg-red-600 text-white py-4 rounded-xl font-black uppercase tracking-widest text-sm shadow-md active:scale-95 transition flex items-center justify-center gap-2">
                                  <PhoneForwarded size={18}/> End Call
                              </button>
                          )}
                      </div>

                      <div className="space-y-4">
                          <div>
                              <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1.5 block">Call Response</label>
                              <select value={callStatus} onChange={(e) => setCallStatus(e.target.value)} className="w-full border-2 border-gray-200 p-3 rounded-xl font-bold text-sm outline-none focus:border-orange-500 bg-gray-50 focus:bg-white transition">
                                  <option value="Talked Successfully">✅ Talked Successfully</option>
                                  <option value="Interested">🔥 Interested (Hot)</option>
                                  <option value="Will Visit Office">🏢 Will Visit Office</option>
                                  <option value="No Answer">📵 No Answer / Didn't Pick</option>
                                  <option value="Call Later">⏳ Call Later</option>
                                  <option value="Not Interested">🚫 Not Interested</option>
                              </select>
                          </div>

                          <div>
                              <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1.5 block">Next Follow-up Date (Optional)</label>
                              <input type="date" value={followupDate} onChange={(e) => setFollowupDate(e.target.value)} className="w-full border-2 border-gray-200 p-3 rounded-xl font-bold text-sm outline-none focus:border-orange-500 bg-gray-50 focus:bg-white transition" />
                          </div>

                          <div>
                              <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1.5 block">Short Note</label>
                              <input type="text" value={callNote} onChange={(e) => setCallNote(e.target.value)} placeholder="What did they say today?" className="w-full border-2 border-gray-200 p-3 rounded-xl font-bold text-sm outline-none focus:border-orange-500 bg-gray-50 focus:bg-white transition" />
                          </div>
                      </div>

                      <button disabled={isSavingFeedback || isTimerRunning || callTimer === 0} type="submit" className="w-full mt-6 bg-slate-900 hover:bg-black disabled:bg-gray-300 text-white py-4 rounded-xl font-black uppercase tracking-widest text-sm shadow-md active:scale-95 transition flex items-center justify-center gap-2">
                          {isSavingFeedback ? <Loader2 className="animate-spin" size={18}/> : <Save size={18}/>} Save Follow-up
                      </button>
                  </form>
              </div>
          </div>
      )}

      <div className="max-w-7xl mx-auto w-full px-4">
        {loading && leads.length === 0 ? (
             <div className="text-center py-20 text-gray-400 font-bold animate-pulse">FINDING FOLLOW-UPS...</div>
        ) : leads.length === 0 ? (
            <div className="text-center py-20 flex flex-col items-center gap-3 opacity-50">
                <span className="text-5xl">🎉</span>
                <p className="text-gray-500 font-bold text-lg uppercase">You have no pending follow-ups!</p>
            </div>
        ) : (
          <>
            {/* Desktop View */}
            <div className="hidden md:block bg-white rounded-2xl shadow-sm border overflow-hidden">
                <table className="w-full text-left text-sm whitespace-nowrap">
                    <thead className="bg-gray-50 text-gray-400 font-bold border-b text-[10px] uppercase tracking-wider">
                        <tr>
                            <th className="px-6 py-4">Client Details</th>
                            <th className="px-6 py-4">Schedule</th>
                            <th className="px-6 py-4">Last Interaction</th>
                            <th className="px-6 py-4 text-center">Action</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {leads.map((item) => (
                            <tr key={item.id} className="hover:bg-orange-50/50 transition relative group">
                                <td className="px-6 py-4">
                                    <div className="flex flex-col items-start gap-1">
                                        <span className="font-extrabold text-gray-800 uppercase">{item.name}</span>
                                        <span className="text-[11px] text-blue-600 font-bold">{item.mobile}</span>
                                        <span className="text-[10px] text-gray-400 font-bold">Assigned: {item.assigned_to}</span>
                                    </div>
                                </td>

                                {/* 🚀 Schedule / Date Column */}
                                <td className="px-6 py-4">
                                    {editingId === item.id ? (
                                        <div className="flex items-center gap-2">
                                            <input 
                                                type="date" 
                                                value={editDate} 
                                                onChange={(e) => setEditDate(e.target.value)} 
                                                className="border-2 border-orange-300 p-1.5 rounded-lg text-xs font-bold outline-none focus:border-orange-500"
                                            />
                                        </div>
                                    ) : (
                                        <div className="flex flex-col gap-1 items-start">
                                            <span className="font-black text-slate-800">
                                                📅 {new Date(item.next_followup_date).toLocaleDateString('en-GB')}
                                            </span>
                                            {getFollowupBadge(item.next_followup_date)}
                                        </div>
                                    )}
                                </td>

                                {/* 🚀 Last Interaction / Call Status Column */}
                                <td className="px-6 py-4">
                                    {editingId === item.id && item.latestLog ? (
                                        <div className="flex flex-col gap-2">
                                            <select 
                                                value={editStatus} 
                                                onChange={(e) => setEditStatus(e.target.value)} 
                                                className="border-2 border-orange-300 p-1.5 rounded-lg text-xs font-bold outline-none focus:border-orange-500"
                                            >
                                                <option value="Talked Successfully">Talked Successfully</option>
                                                <option value="Interested">Interested (Hot)</option>
                                                <option value="Will Visit Office">Will Visit Office</option>
                                                <option value="No Answer">No Answer / Didn't Pick</option>
                                                <option value="Call Later">Call Later</option>
                                                <option value="Not Interested">Not Interested</option>
                                            </select>
                                            <input 
                                                type="text" 
                                                value={editNote} 
                                                onChange={(e) => setEditNote(e.target.value)} 
                                                className="border-2 border-orange-300 p-1.5 rounded-lg text-xs font-bold outline-none focus:border-orange-500 w-[200px]"
                                                placeholder="Write a note..."
                                            />
                                        </div>
                                    ) : item.latestLog ? (
                                        <div className="flex flex-col gap-1 text-xs">
                                            <span className="font-bold text-slate-700">Call: {item.latestLog.call_status}</span>
                                            {item.latestLog.note && <span className="text-slate-500 truncate max-w-[200px]" title={item.latestLog.note}>📝 Note: {item.latestLog.note}</span>}
                                        </div>
                                    ) : (
                                        <span className="text-xs text-slate-400 font-medium">No previous calls</span>
                                    )}
                                </td>

                                {/* Action Buttons */}
                                <td className="px-6 py-4 text-center">
                                    {editingId === item.id ? (
                                        <div className="flex justify-center gap-2">
                                            <button disabled={isSavingEdit} onClick={() => saveEditing(item.id, item.latestLog?.id)} className="bg-emerald-500 hover:bg-emerald-600 text-white p-2 rounded-lg shadow-sm transition active:scale-95 disabled:opacity-50">
                                                {isSavingEdit ? <Loader2 size={16} className="animate-spin"/> : <Check size={16}/>}
                                            </button>
                                            <button onClick={cancelEditing} className="bg-red-50 text-red-500 hover:bg-red-100 p-2 rounded-lg transition active:scale-95">
                                                <X size={16}/>
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="flex justify-center gap-2 items-center">
                                            <button onClick={() => openCallModal(item)} className="bg-orange-500 hover:bg-orange-600 text-white px-4 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest shadow-md transition flex items-center gap-1.5 active:scale-95">
                                                <PhoneCall size={12}/> Call Now
                                            </button>
                                            <button onClick={() => startEditing(item)} className="p-1.5 bg-gray-100 hover:bg-blue-100 text-gray-500 hover:text-blue-600 rounded-md transition opacity-0 group-hover:opacity-100" title="Edit Schedule/Status">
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

            {/* Mobile View */}
            <div className="md:hidden space-y-4">
                {leads.map((item) => (
                    <div className="bg-white p-5 rounded-3xl shadow-sm border border-orange-100 relative" key={item.id}>
                        {editingId !== item.id && (
                            <div className="absolute top-4 right-4">
                                {getFollowupBadge(item.next_followup_date)}
                            </div>
                        )}

                        <div className="mb-3 border-b border-dashed border-gray-200 pb-3">
                            <h3 className="font-black text-gray-800 uppercase text-lg leading-tight tracking-tight flex items-center justify-between">
                                {item.name}
                                {editingId !== item.id && (
                                    <button onClick={() => startEditing(item)} className="p-1.5 bg-gray-50 text-gray-400 hover:text-blue-500 rounded">
                                        <Edit2 size={14}/>
                                    </button>
                                )}
                            </h3>
                            <p className="text-blue-600 font-mono font-bold text-sm mt-0.5">{item.mobile}</p>
                            
                            {editingId === item.id ? (
                                <input 
                                    type="date" 
                                    value={editDate} 
                                    onChange={(e) => setEditDate(e.target.value)} 
                                    className="border-2 border-orange-300 p-2 rounded-lg text-xs font-bold outline-none focus:border-orange-500 mt-2 w-full"
                                />
                            ) : (
                                <p className="text-slate-700 font-black text-sm mt-2 bg-orange-50 w-fit px-2 py-1 rounded-lg">
                                    📅 Scheduled: {new Date(item.next_followup_date).toLocaleDateString('en-GB')}
                                </p>
                            )}
                        </div>

                        {editingId === item.id && item.latestLog ? (
                             <div className="mb-4 bg-slate-50 p-3 rounded-xl border border-orange-200 space-y-2">
                                <select 
                                    value={editStatus} 
                                    onChange={(e) => setEditStatus(e.target.value)} 
                                    className="border-2 border-orange-300 p-2 w-full rounded-lg text-xs font-bold outline-none focus:border-orange-500 bg-white"
                                >
                                    <option value="Talked Successfully">Talked Successfully</option>
                                    <option value="Interested">Interested (Hot)</option>
                                    <option value="Will Visit Office">Will Visit Office</option>
                                    <option value="No Answer">No Answer / Didn't Pick</option>
                                    <option value="Call Later">Call Later</option>
                                    <option value="Not Interested">Not Interested</option>
                                </select>
                                <input 
                                    type="text" 
                                    value={editNote} 
                                    onChange={(e) => setEditNote(e.target.value)} 
                                    className="border-2 border-orange-300 p-2 w-full rounded-lg text-xs font-bold outline-none focus:border-orange-500 bg-white"
                                    placeholder="Edit note..."
                                />
                             </div>
                        ) : item.latestLog ? (
                            <div className="mb-4 text-xs font-medium bg-slate-50 p-3 rounded-xl border border-slate-100">
                                <p className="font-bold text-slate-700 mb-1">Previous: {item.latestLog.call_status}</p>
                                {item.latestLog.note && <p className="text-slate-500">📝 {item.latestLog.note}</p>}
                            </div>
                        ) : null}
                        
                        {editingId === item.id ? (
                            <div className="grid grid-cols-2 gap-3">
                                <button disabled={isSavingEdit} onClick={() => saveEditing(item.id, item.latestLog?.id)} className="bg-emerald-500 text-white py-3 rounded-xl text-center text-xs font-black shadow-sm flex justify-center items-center gap-2 active:scale-95 disabled:opacity-50">
                                    {isSavingEdit ? <Loader2 size={16} className="animate-spin"/> : <Check size={16}/>} SAVE
                                </button>
                                <button onClick={cancelEditing} className="bg-red-50 text-red-500 py-3 rounded-xl text-center text-xs font-black shadow-sm flex justify-center items-center gap-2 active:scale-95">
                                    <X size={16}/> CANCEL
                                </button>
                            </div>
                        ) : (
                            <div className="grid grid-cols-[2fr_1fr] gap-3">
                                <button onClick={() => openCallModal(item)} className="bg-orange-500 text-white py-3 rounded-2xl text-center text-xs font-black shadow-lg shadow-orange-200 flex justify-center items-center gap-2 active:scale-95 transition">
                                    <PhoneCall size={14}/> CALL NOW
                                </button>
                                <a href={`https://wa.me/${cleanPhone(item.mobile)}`} target="_blank" className="bg-[#25D366] text-white py-3 rounded-2xl text-center text-xs font-black shadow-lg shadow-green-100 flex justify-center items-center gap-2 active:scale-95 transition">WA</a>
                            </div>
                        )}
                    </div>
                ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}