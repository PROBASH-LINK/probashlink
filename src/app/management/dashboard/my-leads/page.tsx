"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import toast, { Toaster } from "react-hot-toast"; 
import { useCountry } from "@/context/CountryContext"; 
import { Loader2, Send } from "lucide-react"; 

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

  // 🚀 Bulk Messaging States
  const [isSendingBulk, setIsSendingBulk] = useState(false);
  const [bulkProgress, setBulkProgress] = useState({ current: 0, total: 0 });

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

    // 🚀 Added is_wa_invited column in select query
    let query = supabase
      .from('leads')
      .select('id, created_at, name, mobile, city, assigned_to, status, source, is_wa_invited', { count: 'estimated' })
      .eq('country', selectedCountry); 

    if (sessionUser.role !== "Admin" && sessionUser.role !== "HR") {
      query = query.eq('assigned_to', sessionUser.username);
    }

    if (searchTerm) {
        query = query.or(`name.ilike.%${searchTerm}%,mobile.ilike.%${searchTerm}%,city.ilike.%${searchTerm}%`);
    }

    const { data, count, error } = await query
      .order('created_at', { ascending: false })
      .range(from, to);

    if (!error) {
        setLeads(data ||[]);
        setTotalCount(count || 0);
    }
    setLoading(false);
  },[page, searchTerm, selectedCountry]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchLeads();
    }, 400);
    return () => clearTimeout(timer);
  },[fetchLeads, selectedCountry]);

  const handleStatusChange = async (id: number, newStatus: string) => {
    setLeads(prev => prev.map(l => l.id === id ? { ...l, status: newStatus } : l));
    await supabase.from('leads').update({ status: newStatus }).eq('id', id);
    toast.success("স্ট্যাটাস আপডেট হয়েছে!");
  };

  const assignMissedLead = async (lead: any, staffUsername: string) => {
    if(!staffUsername) return;
    
    const { error } = await supabase.from('leads').insert({
        name: lead.full_name,
        mobile: lead.phone_number,
        city: lead.city || "Not Provided",
        source: 'manual_assigned',
        assigned_to: staffUsername,
        status: 'New',
        country: selectedCountry 
    });

    if (!error) {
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

                const message = `🚀 New Lead Assigned!\n\n🎯 আজকের লিড নং: 01\n\nনতুন লিড এসেছে, দ্রুত যোগাযোগ করুন। WHATSAPP না থাকলে সিমে সরাসরি কল করুন\n\n👤 ক্লায়েন্টের নাম: ${lead.full_name}\n📱 মোবাইল নম্বর: ${lead.phone_number}\n📍 শহর / জেলা: ${lead.city || "N/A"} \n\n*‼️ বিশেষ দ্রষ্টব্যঃ ৫ মিনিট এর মধ্য যোগাযোগ না করলে নাম্বারটি অন্য স্টাফকে দেওয়া হতে পারে।`;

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

  const cleanPhone = (phone: any) => {
    if (!phone) return "";
    const digitsOnly = String(phone).replace(/\D/g, "");
    if (digitsOnly.startsWith("88")) return "+" + digitsOnly;
    return "+88" + digitsOnly;
  };

  // 🚀 UPDATED: 10 Seconds Delayed Bulk Messaging Logic with Duplicate Prevention
  const handleBulkSendInvite = async () => {
      // 🚀 ফিল্টার: যাদের নাম্বার আছে এবং যাদেরকে আগে ইনভাইট করা হয়নি (!l.is_wa_invited)
      const validLeads = leads.filter(l => l.mobile && l.mobile.trim() !== "" && !l.is_wa_invited);
      
      if (validLeads.length === 0) {
          return toast.error("এই পেজে নতুন কোনো নাম্বার নেই! (সবাইকে আগেই ইনভাইট মেসেজ পাঠানো হয়েছে)");
      }

      const confirm = window.confirm(`আপনি কি নতুন ${validLeads.length} জনকে WhatsApp গ্রুপ ইনভাইট পাঠাতে চান?\n\n(যাদের আগে পাঠানো হয়েছে সিস্টেম তাদের অটোমেটিক বাদ দিয়েছে। প্রতি জনকে পাঠানোর মাঝে ১০ সেকেন্ড সময় নেওয়া হবে)`);
      if (!confirm) return;

      setIsSendingBulk(true);
      setBulkProgress({ current: 0, total: validLeads.length });

      const inviteMessage = `🇸🇦 সৌদি আরবের ওয়ার্ক পারমিট ভিসা সংক্রান্ত সর্বশেষ নিয়ম, আপডেট ও গুরুত্বপূর্ণ তথ্য সবার আগে পেতে আমাদের অফিসিয়াল WhatsApp গ্রুপে এখনই যুক্ত হন। 📢\n\n✅ ভিসা প্রসেসিং আপডেট\n✅ নতুন জব সার্কুলার\n✅ প্রয়োজনীয় নির্দেশনা ও নোটিশ\n✅ গুরুত্বপূর্ণ অফিসিয়াল তথ্য\n\n🔗 এখনই গ্রুপে জয়েন করুন:\nhttps://chat.whatsapp.com/CwdXzj3JL1E6JSyju2tYQc?mode=gi_t\n\n🤝 আপনার পরিচিতদের সাথেও শেয়ার করুন, যাতে তারাও সঠিক ও নির্ভরযোগ্য তথ্য সময়মতো পেতে পারেন।`;

      for (let i = 0; i < validLeads.length; i++) {
          const lead = validLeads[i];
          const formattedPhone = cleanPhone(lead.mobile);

          try {
              const params = new URLSearchParams();
              params.append('token', 'u5vg1nipbiuzwz34'); 
              params.append('to', formattedPhone);
              params.append('body', inviteMessage);

              await fetch(`https://api.ultramsg.com/instance165608/messages/chat`, { 
                  method: 'POST',
                  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                  body: params.toString()
              });

              // 🚀 মেসেজ পাঠানো সফল হলে ডাটাবেজ এবং লোকাল স্টেট আপডেট করে দেওয়া হলো
              await supabase.from('leads').update({ is_wa_invited: true }).eq('id', lead.id);
              setLeads(prev => prev.map(p => p.id === lead.id ? { ...p, is_wa_invited: true } : p));

              setBulkProgress({ current: i + 1, total: validLeads.length });

              // ⏱️ 10 সেকেন্ড (10,000 ms) অপেক্ষা করবে
              if (i < validLeads.length - 1) {
                  await new Promise(resolve => setTimeout(resolve, 10000));
              }

          } catch (error) {
              console.error(`Failed to send message to ${formattedPhone}`, error);
          }
      }

      setIsSendingBulk(false);
      toast.success("সবাইকে সফলভাবে ইনভাইট পাঠানো হয়েছে! 🎉", { duration: 5000 });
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
                    className="w-full sm:w-64 border bg-gray-50 px-4 py-2 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500 shadow-sm transition-all" 
                />
                
                {/* 🚀 New Bulk WA Invite Button */}
                <button 
                    onClick={handleBulkSendInvite} 
                    disabled={isSendingBulk || leads.length === 0}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-xl text-sm font-bold shadow-md transition flex items-center justify-center gap-2 disabled:opacity-50"
                >
                    {isSendingBulk ? <Loader2 size={16} className="animate-spin"/> : <Send size={16}/>} 
                    {isSendingBulk ? `Sending... (${bulkProgress.current}/${bulkProgress.total})` : "Send WA Invite (Bulk)"}
                </button>

                <button onClick={fetchLeads} disabled={isSendingBulk} className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-5 py-2.5 rounded-xl text-sm font-bold shadow-lg transition">
                    🔄 Refresh
                </button>
            </div>
        </div>
      </div>

      {/* 🚀 Live Progress Warning during Bulk Sending */}
      {isSendingBulk && (
          <div className="max-w-7xl mx-auto px-4 mb-4">
              <div className="bg-orange-50 border border-orange-200 p-4 rounded-xl flex items-center gap-3">
                  <Loader2 className="animate-spin text-orange-600" size={24} />
                  <div>
                      <p className="font-bold text-orange-800">অটোমেটিক মেসেজ পাঠানো হচ্ছে...</p>
                      <p className="text-xs text-orange-600">দয়া করে ব্রাউজার ট্যাবটি বন্ধ করবেন না। (প্রতি ১০ সেকেন্ডে ১ জনকে পাঠানো হচ্ছে)</p>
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
                            {(currentUser?.role === "Admin" || currentUser?.role === "HR") && <th className="px-6 py-4 text-center">Action</th>}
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
                                    </div>
                                </td>
                                <td className="px-6 py-4">
                                    <div className="flex flex-col items-start gap-0.5">
                                        <span className="font-extrabold text-gray-800 uppercase">{item.name}</span>
                                        <div className="flex items-center gap-2 mt-0.5">
                                            <span className="text-[11px] text-blue-600 font-bold">{item.mobile}</span>
                                            {/* 🚀 New: Invited Badge */}
                                            {item.is_wa_invited && <span className="bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded text-[8px] font-black uppercase">✅ Invited</span>}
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
                                {(currentUser?.role === "Admin" || currentUser?.role === "HR") && (
                                    <td className="px-6 py-4 text-center">
                                        <div className="flex justify-center gap-2">
                                            <a href={`tel:${cleanPhone(item.mobile)}`} className="w-8 h-8 flex items-center justify-center bg-blue-50 text-blue-600 border border-blue-100 rounded-full hover:bg-blue-100 transition shadow-sm" title="Call Client">📞</a>
                                            <a href={`https://wa.me/${cleanPhone(item.mobile)}`} target="_blank" className="w-8 h-8 flex items-center justify-center bg-green-50 text-green-600 border border-green-100 rounded-full hover:bg-green-100 transition shadow-sm" title="Message on WhatsApp">💬</a>
                                        </div>
                                    </td>
                                )}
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
                                {/* 🚀 New: Invited Badge for Mobile */}
                                {item.is_wa_invited && <span className="bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded text-[8px] font-black uppercase">✅ Invited</span>}
                            </h3>
                            <p className="text-blue-600 font-mono font-bold text-sm mt-1">{item.mobile}</p>
                            <p className="text-gray-400 text-[10px] font-medium mt-1">
                                📅 {new Date(item.created_at).toLocaleString()}
                            </p>
                        </div>
                        
                        <div className="flex justify-between text-[10px] font-bold text-gray-400 uppercase mb-4 px-1">
                             <span>📍 City: <span className="text-gray-600">{item.city || "-"}</span></span>
                             <span>👤 User: <span className="text-gray-600">{item.assigned_to}</span></span>
                        </div>
                        
                        <div className="grid grid-cols-2 gap-3">
                            <a href={`tel:${cleanPhone(item.mobile)}`} className="bg-blue-600 text-white py-3 rounded-2xl text-center text-xs font-black shadow-lg shadow-blue-100 flex justify-center items-center gap-2 active:scale-95 transition">CALL</a>
                            <a href={`https://wa.me/${cleanPhone(item.mobile)}`} target="_blank" className="bg-[#25D366] text-white py-3 rounded-2xl text-center text-xs font-black shadow-lg shadow-green-100 flex justify-center items-center gap-2 active:scale-95 transition">WHATSAPP</a>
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