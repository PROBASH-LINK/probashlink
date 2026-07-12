"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import toast, { Toaster } from "react-hot-toast"; 
import { useCountry } from "@/context/CountryContext"; 
import { Loader2, MessageSquare, Send, X, PhoneCall, Timer, Save, PhoneForwarded } from "lucide-react"; 

export default function MyLeadsPage() {
  const router = useRouter();
  const { selectedCountry } = useCountry();

  const [leads, setLeads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [searchTerm, setSearchTerm] = useState(""); 
  
  const [page, setPage] = useState(0); 
  const [totalCount, setTotalCount] = useState(0);

  const [escalatedLeads, setEscalatedLeads] = useState<any[]>([]);
  const [staffList, setStaffList] = useState<any[]>([]);

  // Bulk Messaging States
  const [isSendingBulk, setIsSendingBulk] = useState(false);
  const [bulkProgress, setBulkProgress] = useState({ current: 0, total: 0 });
  const [showSmsModal, setShowSmsModal] = useState(false);
  const [smsText, setSmsText] = useState("");

  // 🚀 Smart Call Tracker States
  const [isCallModalOpen, setIsCallModalOpen] = useState(false);
  const [activeCallLead, setActiveCallLead] = useState<any>(null);
  const [callTimer, setCallTimer] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [callStartTime, setCallStartTime] = useState<number | null>(null); // 🟢 New state for accurate timing

  const [callStatus, setCallStatus] = useState("Talked Successfully");
  const [callNote, setCallNote] = useState("");
  const [followupDate, setFollowupDate] = useState("");
  const [isSavingFeedback, setIsSavingFeedback] = useState(false);

  const limit = currentUser?.role === "Admin" ? 500 : 20;

  useEffect(() => {
    const session = localStorage.getItem("currentUser");
    if (!session) {
      router.replace("/management/login");
      return;
    }
    const user = JSON.parse(session);
    setCurrentUser(user);

    if (user.role === "Admin" || user.role === "HR") {
        const missedLeads = JSON.parse(localStorage.getItem("escalatedLeads") || "[]");
        setEscalatedLeads(missedLeads);

        const fetchStaffs = async () => {
            const { data } = await supabase.from('staff_list').select('name, username, phone');
            if (data) setStaffList(data);
        };
        fetchStaffs();
    }
  }, [router]);

  const fetchLeads = useCallback(async () => {
    setLoading(true);
    const sessionUser = JSON.parse(localStorage.getItem("currentUser") || "{}");
    
    const fetchLimit = sessionUser.role === "Admin" ? 500 : 20;
    const from = page * fetchLimit;
    const to = from + fetchLimit - 1;

    let query = supabase
      .from('leads')
      .select('id, created_at, name, mobile, city, assigned_to, status, source, is_sms_sent, sms_count, next_followup_date', { count: 'estimated' })
      .eq('country', selectedCountry); 

    if (sessionUser.role !== "Admin" && sessionUser.role !== "HR") {
      query = query.eq('assigned_to', sessionUser.username);
    }

    if (searchTerm) {
        query = query.or(`name.ilike.%${searchTerm}%,mobile.ilike.%${searchTerm}%,city.ilike.%${searchTerm}%`);
    }

    const { data, count, error } = await query.order('created_at', { ascending: false }).range(from, to);

    if (!error) {
        setLeads(data ||[]);
        setTotalCount(count || 0);
    }
    setLoading(false);
  },[page, searchTerm, selectedCountry]);

  useEffect(() => {
    const timer = setTimeout(() => { fetchLeads(); }, 400);
    return () => clearTimeout(timer);
  },[fetchLeads, selectedCountry]);

  // 🚀 Magic Link Detector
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

  // 🚀 Smart Call Timer & Auto End Call Engine
  useEffect(() => {
      let interval: NodeJS.Timeout;

      // ১. Accurate Timer (ব্রাউজার ব্যাকগ্রাউন্ডে গেলেও টাইমার ফ্রিজ হবে না)
      if (isTimerRunning && callStartTime) {
          interval = setInterval(() => { 
              setCallTimer(Math.floor((Date.now() - callStartTime) / 1000)); 
          }, 1000);
      }

      // ২. Auto End Call (ব্রাউজারে ফিরে আসলেই কল অটো এন্ড হয়ে যাবে)
      const handleVisibilityChange = () => {
          if (document.visibilityState === 'visible' && isTimerRunning) {
              setIsTimerRunning(false);
              setCallStartTime(null);
              toast.success("কল অটোমেটিক এন্ড হয়েছে!", { icon: "⏱️" });
          }
      };

      // ইভেন্ট লিসেনার চালু করা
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

  const maskPhone = (phone: string) => {
      if (!phone || phone.length < 11) return phone;
      return phone.slice(0, 4) + "***" + phone.slice(-4);
  };

  const cleanPhone = (phone: any) => {
    if (!phone) return "";
    const digitsOnly = String(phone).replace(/\D/g, "");
    if (digitsOnly.startsWith("88")) return "+" + digitsOnly;
    return "+88" + digitsOnly;
  };

  const cleanPhoneForSms = (phone: any) => {
      if (!phone) return "";
      const digitsOnly = String(phone).replace(/\D/g, "");
      if (digitsOnly.startsWith("88")) return digitsOnly;
      if (digitsOnly.startsWith("01")) return "88" + digitsOnly;
      return digitsOnly;
  };

  const getStaffPhone = (username: string) => {
      const staff = staffList.find(s => s.username === username);
      if (staff && staff.phone) {
          let p = staff.phone.replace(/\D/g, "");
          if (p.startsWith("88")) return p.substring(2);
          return p;
      }
      return "01964716016"; 
  };

  // 🚀 Smart Call Modal Controls
  const openCallModal = (lead: any) => {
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
      setIsTimerRunning(true);
      setCallStartTime(Date.now()); // 🟢 একদম সঠিক সময় সেভ করা হলো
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
          // 1. Save Call Log
          await supabase.from('lead_call_logs').insert({
              lead_id: activeCallLead.id,
              staff_username: currentUser.username,
              duration_seconds: callTimer,
              call_status: callStatus,
              note: callNote,
              next_followup_date: followupDate || null,
              country: selectedCountry
          });

          // 2. Update Lead Data
          let leadUpdate: any = {};
          if (followupDate) leadUpdate.next_followup_date = followupDate;
          
          if (callStatus === "Interested" || callStatus === "Will Visit Office") leadUpdate.status = "Interested";
          else if (callStatus === "Not Interested") leadUpdate.status = "Not Interested";
          else leadUpdate.status = "Contacted";

          await supabase.from('leads').update(leadUpdate).eq('id', activeCallLead.id);

          toast.success("Feedback Saved Successfully!");
          setIsCallModalOpen(false);
          fetchLeads();

          // Clear Magic Link from URL
          const url = new URL(window.location.href);
          if (url.searchParams.has('action')) {
              url.searchParams.delete('action');
              url.searchParams.delete('id');
              window.history.replaceState({}, document.title, url.toString());
          }
      } catch (err) {
          toast.error("Failed to save feedback.");
      } finally {
          setIsSavingFeedback(false);
      }
  };

  const handleStatusChange = async (id: number, newStatus: string) => {
    setLeads(prev => prev.map(l => l.id === id ? { ...l, status: newStatus } : l));
    await supabase.from('leads').update({ status: newStatus }).eq('id', id);
    toast.success("স্ট্যাটাস আপডেট হয়েছে!");
  };

  const assignMissedLead = async (lead: any, staffUsername: string) => {
    if(!staffUsername) return;
    
    const { data: newLead, error } = await supabase.from('leads').insert({
        name: lead.full_name,
        mobile: lead.phone_number,
        city: lead.city || "Not Provided",
        source: 'manual_assigned',
        assigned_to: staffUsername,
        status: 'New',
        country: selectedCountry 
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

                const maskedClientPhone = maskPhone(lead.phone_number);
                
                // 🚀 Magic Link URL
                const magicLink = `https://www.alislahint.com/management/dashboard/my-leads?action=call&id=${newLead.id}&u=${staffUsername}&key=alislah_auth_1628`;

                const message = `🚀 *New Lead Assigned!*\n\nনতুন লিড এসেছে, দ্রুত যোগাযোগ করুন।\n\n👤 ক্লায়েন্টের নাম: ${lead.full_name}\n📱 মোবাইল নম্বর: ${maskedClientPhone}\n📍 শহর / জেলা: ${lead.city || "N/A"}\n\n🔗 *কল করতে এবং আপডেট দিতে নিচের লিংকে ক্লিক করুন:*\n${magicLink}\n\n*‼️ বিশেষ দ্রষ্টব্যঃ ৫ মিনিট এর মধ্য যোগাযোগ না করলে লিডটি অন্য স্টাফকে দেওয়া হতে পারে।*`;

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
            console.error("WhatsApp notification error:", err);
        }
    }
  };

  const handleSendBulkSms = async () => {
      if (!smsText.trim()) return toast.error("অনুগ্রহ করে একটি মেসেজ লিখুন!");

      const validLeads = leads.filter(l => l.mobile && l.mobile.trim() !== "");
      if (validLeads.length === 0) {
          setShowSmsModal(false);
          return toast.error("এই পেজে মেসেজ পাঠানোর মতো কোনো নাম্বার নেই!");
      }

      setShowSmsModal(false);
      setIsSendingBulk(true);
      setBulkProgress({ current: 0, total: validLeads.length });

      const API_KEY = "HQhy3vfn2LSgTHE8RSSw";
      const SENDER_ID = "8809648904790";

      for (let i = 0; i < validLeads.length; i++) {
          const lead = validLeads[i];
          const phone = cleanPhoneForSms(lead.mobile);
          const staffPhone = getStaffPhone(lead.assigned_to);

          const finalMessage = `হ্যালো ${lead.name},\n\n${smsText}\n\nকলঃ ${staffPhone}`;
          const encodedMessage = encodeURIComponent(finalMessage);
          const url = `https://bulksmsbd.net/api/smsapi?api_key=${API_KEY}&type=unicode&number=${phone}&senderid=${SENDER_ID}&message=${encodedMessage}`;

          try {
              await fetch(url, { mode: 'no-cors' }); 
              const newSmsCount = (lead.sms_count || 0) + 1;
              await supabase.from('leads').update({ is_sms_sent: true, sms_count: newSmsCount }).eq('id', lead.id);
              setLeads(prev => prev.map(p => p.id === lead.id ? { ...p, is_sms_sent: true, sms_count: newSmsCount } : p));
              setBulkProgress({ current: i + 1, total: validLeads.length });
              if (i < validLeads.length - 1) await new Promise(resolve => setTimeout(resolve, 100));
          } catch (error) {}
      }
      setIsSendingBulk(false);
      setSmsText("");
      toast.success("সবাইকে সফলভাবে SMS পাঠানো হয়েছে! 🎉", { duration: 5000 });
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "Verified": return "bg-purple-50 text-purple-700 border-purple-200"; 
      case "New": return "bg-yellow-50 text-yellow-700 border-yellow-200"; 
      case "Contacted": return "bg-blue-50 text-blue-700 border-blue-200";
      case "Interested": return "bg-green-50 text-green-700 border-green-200";
      case "Not Interested": return "bg-red-50 text-red-700 border-red-200";
      default: return "bg-gray-50 text-gray-700 border-gray-200"; 
    }
  };

  const getSourceBadge = (source: string) => {
      switch(source) {
          case 'apply_verified': return <span className="bg-purple-100 text-purple-700 border border-purple-200 px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider">Web Verified</span>;
          case 'paid_leads': return <span className="bg-orange-100 text-orange-700 border border-orange-200 px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider">Paid Ad</span>;
          case 'web': return <span className="bg-emerald-100 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider">Organic Web</span>;
          case 'manual_assigned': return <span className="bg-blue-100 text-blue-700 border border-blue-200 px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider">Manual Assign</span>;
          default: return <span className="bg-gray-100 text-gray-700 border border-gray-200 px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider">{source || 'Unknown'}</span>;
      }
  };

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-20 font-sans relative">
      <Toaster position="top-center" />

      {/* Header */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-20 px-4 py-4 mb-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
            <div>
                <p className="text-gray-400 text-[10px] uppercase font-bold tracking-widest mb-1">Lead Management</p>
                <h1 className="text-xl font-extrabold text-gray-800 flex items-center gap-2">
                    My Leads <span className="text-blue-600">({selectedCountry})</span>
                    <span className="bg-blue-100 text-blue-600 px-2 py-0.5 rounded-full text-xs">{totalCount}</span>
                </h1>
            </div>
            
            <div className="flex flex-col sm:flex-row w-full md:w-auto gap-3">
                <input 
                    type="text" 
                    onChange={(e) => {setSearchTerm(e.target.value); setPage(0);}}
                    placeholder="Search client name or mobile..." 
                    className="w-full sm:w-64 border bg-gray-50 px-4 py-2 rounded-xl text-sm outline-none focus:ring-2 focus:blue-500 shadow-sm transition-all" 
                />
                
                <button 
                    onClick={() => {
                        const valid = leads.filter(l => l.mobile);
                        if (valid.length === 0) return toast.error("এই পেজে কোনো নাম্বার নেই!");
                        setShowSmsModal(true);
                    }} 
                    disabled={isSendingBulk || leads.length === 0}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-xl text-sm font-bold shadow-md transition flex items-center justify-center gap-2 disabled:opacity-50"
                >
                    {isSendingBulk ? <Loader2 size={16} className="animate-spin"/> : <MessageSquare size={16}/>} 
                    {isSendingBulk ? `Sending... (${bulkProgress.current}/${bulkProgress.total})` : "Send SMS (Bulk)"}
                </button>

                <button onClick={fetchLeads} disabled={isSendingBulk} className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-5 py-2.5 rounded-xl text-sm font-bold shadow-lg transition">
                    🔄 Refresh
                </button>
            </div>
        </div>
      </div>

      {isSendingBulk && (
          <div className="max-w-7xl mx-auto px-4 mb-4">
              <div className="bg-orange-50 border border-orange-200 p-4 rounded-xl flex items-center gap-3">
                  <Loader2 className="animate-spin text-orange-600" size={24} />
                  <div>
                      <p className="font-bold text-orange-800">অটোমেটিক SMS পাঠানো হচ্ছে...</p>
                      <p className="text-xs text-orange-600">দয়া করে ব্রাউজার ট্যাবটি বন্ধ করবেন না।</p>
                  </div>
              </div>
          </div>
      )}

      {/* 🚀 SMART CALL MODAL */}
      {isCallModalOpen && activeCallLead && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/90 backdrop-blur-sm animate-in fade-in">
              <div className="bg-white w-full max-w-md rounded-[2rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300">
                  <div className="bg-blue-600 p-6 flex justify-between items-center text-white relative overflow-hidden">
                      <div className="absolute -right-4 -top-4 w-32 h-32 bg-white/10 rounded-full blur-2xl"></div>
                      <div className="relative z-10">
                          <p className="text-[10px] text-blue-200 font-black uppercase tracking-widest mb-1">Call Feedback</p>
                          <h3 className="font-black text-xl flex items-center gap-2">
                              {activeCallLead.name}
                          </h3>
                          <p className="font-mono text-sm font-bold mt-1 text-blue-100">{activeCallLead.mobile}</p>
                      </div>
                      <button onClick={() => setIsCallModalOpen(false)} className="relative z-10 p-2 bg-white/10 hover:bg-white/20 rounded-full transition"><X size={20}/></button>
                  </div>

                  <form onSubmit={handleSaveFeedback} className="p-6">
                      {/* Timer Display */}
                      <div className="flex justify-center mb-6">
                          <div className={`flex flex-col items-center justify-center w-32 h-32 rounded-full border-4 transition-all duration-300 ${isTimerRunning ? 'border-red-500 animate-pulse bg-red-50 text-red-600' : 'border-blue-100 bg-blue-50 text-blue-600'}`}>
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
                              <select 
                                  value={callStatus} 
                                  onChange={(e) => setCallStatus(e.target.value)} 
                                  className="w-full border-2 border-gray-200 p-3 rounded-xl font-bold text-sm outline-none focus:border-blue-500 bg-gray-50 focus:bg-white transition"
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

                          <div>
                              <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1.5 block">Follow-up Date (Optional)</label>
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
                                  placeholder="What did they say?"
                                  className="w-full border-2 border-gray-200 p-3 rounded-xl font-bold text-sm outline-none focus:border-blue-500 bg-gray-50 focus:bg-white transition" 
                              />
                          </div>
                      </div>

                      <button disabled={isSavingFeedback || isTimerRunning || callTimer === 0} type="submit" className="w-full mt-6 bg-slate-900 hover:bg-black disabled:bg-gray-300 text-white py-4 rounded-xl font-black uppercase tracking-widest text-sm shadow-md active:scale-95 transition flex items-center justify-center gap-2">
                          {isSavingFeedback ? <Loader2 className="animate-spin" size={18}/> : <Save size={18}/>} Save Feedback
                      </button>
                  </form>
              </div>
          </div>
      )}

      {/* 🚀 SMS Writing Modal */}
      {showSmsModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
              <div className="bg-white w-full max-w-lg rounded-[2rem] shadow-xl p-6 md:p-8 animate-in zoom-in-95 duration-200">
                  <div className="flex justify-between items-center mb-4 border-b pb-4">
                      <h2 className="text-xl font-black text-gray-800">Write SMS</h2>
                      <button onClick={() => setShowSmsModal(false)} className="text-gray-400 hover:text-red-500"><X size={20}/></button>
                  </div>
                  
                  <textarea
                      value={smsText}
                      onChange={(e) => setSmsText(e.target.value)}
                      placeholder="এখানে আপনার মেসেজটি লিখুন..."
                      className="w-full h-32 p-4 border-2 border-gray-200 rounded-xl outline-none focus:border-blue-500 text-sm font-bold text-gray-700"
                  ></textarea>

                  <div className="bg-blue-50 p-4 rounded-xl mt-4 border border-blue-100">
                      <p className="text-[10px] text-blue-500 font-black uppercase tracking-widest mb-1">Live Preview</p>
                      <p className="text-sm text-gray-800 whitespace-pre-wrap font-medium">
                          <span className="font-bold text-blue-700">হ্যালো [ক্লাইন্টের নাম],</span>
                          <br/><br/>
                          {smsText || "আপনার মেসেজ..."}
                          <br/><br/>
                          <span className="font-bold text-blue-700">কলঃ [স্টাফ নাম্বার]</span>
                      </p>
                  </div>

                  <div className="flex gap-3 mt-6">
                      <button onClick={() => setShowSmsModal(false)} className="flex-1 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-sm font-black uppercase transition">Cancel</button>
                      <button onClick={handleSendBulkSms} disabled={!smsText.trim()} className="flex-1 py-3 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-sm font-black uppercase transition flex items-center justify-center gap-2 shadow-md">
                          <Send size={16} /> Send to {leads.filter(l => l.mobile).length} Leads
                      </button>
                  </div>
              </div>
          </div>
      )}

      <div className="max-w-7xl mx-auto w-full px-4">
        {/* Admin Section: Missed Leads */}
        {(currentUser?.role === "Admin" || currentUser?.role === "HR") && escalatedLeads.length > 0 && (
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
                                className="w-full border border-gray-200 bg-gray-50 p-2 mt-4 rounded-lg text-xs font-bold outline-none focus:ring-2 focus:ring-blue-500"
                            >
                                <option value="">+ Assign To Staff...</option>
                                {staffList.map((s) => (
                                    <option key={s.username} value={s.username}>{s.name}</option>
                                ))}
                            </select>
                        </div>
                    ))}
                </div>
            </div>
        )}

        {/* Main Leads List */}
        {loading && leads.length === 0 ? (
             <div className="text-center py-20 text-gray-400 font-bold animate-pulse">OPTIMIZING DATA...</div>
        ) : leads.length === 0 ? (
            <div className="text-center py-20 flex flex-col items-center gap-3 opacity-50">
                <span className="text-5xl">📭</span>
                <p className="text-gray-500 font-bold text-lg uppercase">কোনো লিড পাওয়া যায়নি ({selectedCountry})!</p>
            </div>
        ) : (
          <>
            <div className="hidden md:block bg-white rounded-2xl shadow-sm border overflow-hidden">
                <table className="w-full text-left text-sm whitespace-nowrap">
                    <thead className="bg-gray-50 text-gray-400 font-bold border-b text-[10px] uppercase tracking-wider">
                        <tr>
                            <th className="px-6 py-4 w-10">SL</th>
                            <th className="px-6 py-4">Date & Source</th>
                            <th className="px-6 py-4">Client Details</th>
                            {(currentUser?.role === "Admin" || currentUser?.role === "HR") && <th className="px-6 py-4">Assigned</th>}
                            <th className="px-6 py-4 text-center">Status</th>
                            <th className="px-6 py-4 text-center">Action</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {leads.map((item, index) => (
                            <tr key={item.id} className="hover:bg-blue-50/50 transition">
                                <td className="px-6 py-4 text-gray-300 font-mono font-bold">{(page * limit) + index + 1}</td>
                                <td className="px-6 py-4">
                                    <div className="flex flex-col items-start gap-1">
                                        <span className="text-xs text-gray-500 font-semibold">{new Date(item.created_at).toLocaleDateString()}</span>
                                        {getSourceBadge(item.source)}
                                        {item.next_followup_date && (
                                            <span className="bg-orange-50 text-orange-600 border border-orange-200 px-2 py-0.5 rounded text-[9px] font-black uppercase">
                                                ⏳ Follow: {new Date(item.next_followup_date).toLocaleDateString('en-GB')}
                                            </span>
                                        )}
                                    </div>
                                </td>
                                <td className="px-6 py-4">
                                    <div className="flex flex-col items-start gap-0.5">
                                        <span className="font-extrabold text-gray-800 uppercase">{item.name}</span>
                                        <div className="flex items-center gap-2 mt-0.5">
                                            <span className="text-[11px] text-blue-600 font-bold">{item.mobile}</span>
                                            {item.sms_count > 0 && <span className="bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded text-[8px] font-black uppercase">📨 SMS: {item.sms_count}</span>}
                                        </div>
                                    </div>
                                </td>
                                {(currentUser?.role === "Admin" || currentUser?.role === "HR") && (
                                    <td className="px-6 py-4 font-bold text-gray-700 text-xs">
                                        <span className="bg-gray-100 px-2 py-1 rounded">{item.assigned_to}</span>
                                    </td>
                                )}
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
                                        <option value="Not Interested">NO</option>
                                    </select>
                                </td>
                                <td className="px-6 py-4 text-center">
                                    <div className="flex justify-center gap-2">
                                        <button onClick={() => openCallModal(item)} className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest shadow-md transition flex items-center gap-1.5 active:scale-95">
                                            <PhoneCall size={12}/> Call Tracker
                                        </button>
                                        <a href={`https://wa.me/${cleanPhone(item.mobile)}`} target="_blank" className="w-8 h-8 flex items-center justify-center bg-green-50 text-green-600 border border-green-100 rounded-full hover:bg-green-100 transition shadow-sm" title="Message on WhatsApp">💬</a>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                <div className="flex justify-between items-center bg-gray-50 p-4 border-t">
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Page {page + 1}</span>
                    <div className="flex gap-2">
                        <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="px-4 py-1.5 bg-white border rounded-xl text-xs font-bold disabled:opacity-30 transition hover:bg-gray-50">Prev</button>
                        <button disabled={(page + 1) * limit >= totalCount} onClick={() => setPage(p => p + 1)} className="px-4 py-1.5 bg-blue-600 text-white rounded-xl text-xs font-bold disabled:opacity-30 transition hover:bg-blue-700">Next</button>
                    </div>
                </div>
            </div>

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
                                <option value="Not Interested">NO</option>
                            </select>
                        </div>

                        <div className="mb-4 border-b border-dashed border-gray-200 pb-4">
                            <div className="flex flex-col items-start gap-1 mb-2">
                                {getSourceBadge(item.source)}
                            </div>
                            <h3 className="font-black text-gray-800 uppercase text-lg leading-tight tracking-tight flex items-center gap-2">
                                {item.name}
                                {item.sms_count > 0 && <span className="bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded text-[8px] font-black uppercase">📨 SMS: {item.sms_count}</span>}
                            </h3>
                            <p className="text-blue-600 font-mono font-bold text-sm mt-1">{item.mobile}</p>
                            
                            <div className="flex items-center gap-3 mt-2">
                                <p className="text-gray-400 text-[10px] font-medium">📅 {new Date(item.created_at).toLocaleDateString()}</p>
                                {item.next_followup_date && (
                                    <span className="bg-orange-50 text-orange-600 border border-orange-200 px-2 py-0.5 rounded text-[9px] font-black uppercase">
                                        ⏳ Follow: {new Date(item.next_followup_date).toLocaleDateString('en-GB')}
                                    </span>
                                )}
                            </div>
                        </div>
                        
                        <div className="flex justify-between text-[10px] font-bold text-gray-400 uppercase mb-4 px-1">
                             <span>📍 City: <span className="text-gray-600">{item.city || "-"}</span></span>
                             <span>👤 User: <span className="text-gray-600">{item.assigned_to}</span></span>
                        </div>
                        
                        <div className="grid grid-cols-[2fr_1fr] gap-3">
                            <button onClick={() => openCallModal(item)} className="bg-blue-600 text-white py-3 rounded-2xl text-center text-xs font-black shadow-lg shadow-blue-100 flex justify-center items-center gap-2 active:scale-95 transition">
                                <PhoneCall size={14}/> SMART CALL
                            </button>
                            <a href={`https://wa.me/${cleanPhone(item.mobile)}`} target="_blank" className="bg-[#25D366] text-white py-3 rounded-2xl text-center text-xs font-black shadow-lg shadow-green-100 flex justify-center items-center gap-2 active:scale-95 transition">WA</a>
                        </div>
                    </div>
                ))}
                
                <div className="flex justify-between items-center px-2 py-4">
                    <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="p-3 bg-white rounded-2xl shadow-sm border disabled:opacity-30 active:scale-95 transition">⬅️</button>
                    <span className="text-xs font-bold text-gray-500 uppercase tracking-widest">Page {page + 1}</span>
                    <button disabled={(page + 1) * limit >= totalCount} onClick={() => setPage(p => p + 1)} className="p-3 bg-white rounded-2xl shadow-sm border disabled:opacity-30 active:scale-95 transition">➡️</button>
                </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}