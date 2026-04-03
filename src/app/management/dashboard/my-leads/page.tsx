"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import toast, { Toaster } from "react-hot-toast"; 
import { Send, MessageSquare, Loader2 } from "lucide-react"; // Icons

export default function MyLeadsPage() {
  const router = useRouter();
  const[leads, setLeads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const[currentUser, setCurrentUser] = useState<any>(null);
  const[searchTerm, setSearchTerm] = useState(""); 
  
  const [page, setPage] = useState(0); 
  const[totalCount, setTotalCount] = useState(0);

  const[escalatedLeads, setEscalatedLeads] = useState<any[]>([]);
  const[staffList, setStaffList] = useState<any[]>([]);

  // 🎯 Marketing Campaign States (Admin Only)
  const[isCampaignModalOpen, setIsCampaignModalOpen] = useState(false);
  const[campaignType, setCampaignType] = useState<"SMS" | "WHATSAPP">("SMS");
  const[campaignMessage, setCampaignMessage] = useState("");
  const[isSendingCampaign, setIsSendingCampaign] = useState(false);
  const[campaignProgress, setCampaignProgress] = useState({ current: 0, total: 0 });

  // 🚀 ডাইনামিক লিমিট: এডমিন হলে ৫০০, অন্যথায় ২০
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
    
    // 🎯 ডাইনামিক লিমিট ফেচিংয়ের জন্য
    const fetchLimit = sessionUser.role === "Admin" ? 500 : 20;

    const from = page * fetchLimit;
    const to = from + fetchLimit - 1;

    let query = supabase
      .from('leads')
      .select('id, created_at, name, mobile, city, assigned_to, status, source', { count: 'estimated' });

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
  },[page, searchTerm]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchLeads();
    }, 400);
    return () => clearTimeout(timer);
  },[fetchLeads]);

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
        status: 'New'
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
                let phone = staffData.phone.startsWith("01") ? "88" + staffData.phone : staffData.phone;
                const message = `🚀 New Lead Assigned!\nনতুন লিড এসেছে, দ্রুত যোগাযোগ করুন। WHATSAPP না থাকলে সিমে সরাসরি কল করুন\n👤 নাম: ${lead.full_name}\n📱 মোবাইল: ${lead.phone_number}\n📍 জেলা: ${lead.city || "N/A"}\n‼️ বিশেষ দ্রষ্টব্যঃ ৫ মিনিট এর মধ্য যোগাযোগ না করলে নাম্বারটি অন্য স্টাফ যে দেওয়া হতে পারে।`;

                await fetch('/api/send-whatsapp', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ phone: phone, message: message, target: 'staff' }) 
                });
            }
        } catch (err) {
            console.error("WhatsApp notification error:", err);
        }
    }
  };

  const downloadPDF = async () => {
    const doc = new jsPDF('p', 'mm', 'a4');
    doc.setFillColor(33, 50, 94); 
    doc.rect(0, 0, 210, 25, 'F');
    doc.setTextColor(255, 255, 255);
    doc.text("AL ISLAH INT. - My Leads Report", 105, 15, { align: "center" });
    
    const tableRows = leads.map((lead, index) =>[
      index + 1,
      new Date(lead.created_at).toLocaleDateString(),
      lead.name.toUpperCase(),
      lead.mobile,
      lead.source || "Unknown",
      lead.assigned_to,
      lead.status
    ]);

    autoTable(doc, {
      head: [["SL", "Date", "Name", "Mobile", "Source", "User", "Status"]],
      body: tableRows,
      startY: 30,
      theme: 'grid',
      headStyles: { fillColor:[37, 99, 235] },
    });
    doc.save("My_Leads_Report.pdf");
  };

  const cleanPhone = (phone: any) => {
    if (!phone) return "";
    const digitsOnly = String(phone).replace(/\D/g, "");
    if (digitsOnly.startsWith("88")) return "+" + digitsOnly;
    return "+88" + digitsOnly;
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

  // ==========================================
  // 🚀 MARKETING CAMPAIGN LOGIC (Admin Only)
  // ==========================================
  const openCampaignModal = (type: "SMS" | "WHATSAPP") => {
      if (leads.length === 0) {
          toast.error("পাঠানোর মতো কোনো লিড নেই!");
          return;
      }
      setCampaignType(type);
      setIsCampaignModalOpen(true);
  };

  const handleSendCampaign = async () => {
      if (!campaignMessage.trim()) {
          toast.error("দয়া করে মেসেজ লিখুন!");
          return;
      }

      setIsSendingCampaign(true);
      setCampaignProgress({ current: 0, total: leads.length });
      let successCount = 0;

      for (let i = 0; i < leads.length; i++) {
          const lead = leads[i];
          const staff = staffList.find(s => s.username === lead.assigned_to);
          const staffName = staff?.name || "আমাদের প্রতিনিধি";
          const staffPhone = staff?.phone || "09647160160";

          // 🎯 ডায়নামিক সিগনেচার যুক্ত করা হলো
          const finalMessage = `${campaignMessage}\n\nবিস্তারিত জানতে যোগাযোগ করুন:\n👤 নাম: ${staffName}\n📞 মোবাইল: ${staffPhone}\n• AL ISLAH INT. (RL-1628)`;

          if (campaignType === "WHATSAPP") {
              try {
                  await fetch('/api/send-whatsapp', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ 
                          phone: lead.mobile, 
                          message: finalMessage, 
                          target: 'customer',           
                          isBulkCampaign: true          
                      })
                  });
                  successCount++;
              } catch (err) { console.error("WA Error:", err); }
              
              // WhatsApp ব্যান এড়াতে প্রতি মেসেজের পর ২ সেকেন্ডের Delay
              await new Promise(resolve => setTimeout(resolve, 2000));

          } else if (campaignType === "SMS") {
              try {
                  await fetch('/api/send-sms', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ numbers:[lead.mobile], message: finalMessage })
                  });
                  successCount++;
              } catch (err) { console.error("SMS Error:", err); }
              // SMS এ হালকা Delay
              await new Promise(resolve => setTimeout(resolve, 500));
          }

          setCampaignProgress({ current: i + 1, total: leads.length });
      }

      toast.success(`সফলভাবে ${successCount} টি লিডের কাছে ${campaignType} পাঠানো হয়েছে!`);
      setIsSendingCampaign(false);
      setIsCampaignModalOpen(false);
      setCampaignMessage("");
  };

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-20 font-sans relative">
      <Toaster position="top-center" />

      {/* Header */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-20 px-4 py-4 mb-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
            <div>
                <p className="text-gray-400 text-[10px] uppercase font-bold tracking-widest mb-1">Lead Management</p>
                <h1 className="text-xl font-extrabold text-gray-800">
                    My Leads <span className="bg-blue-100 text-blue-600 px-2 py-0.5 rounded-full text-xs ml-2">{totalCount}</span>
                </h1>
            </div>
            
            <div className="flex flex-col sm:flex-row w-full md:w-auto gap-3">
                <input 
                    type="text" 
                    onChange={(e) => {setSearchTerm(e.target.value); setPage(0);}}
                    placeholder="Search client name or mobile..." 
                    className="w-full sm:w-64 border bg-gray-50 px-4 py-2 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500 shadow-sm transition-all" 
                />
                
                <div className="flex flex-wrap gap-2">
                    {/* 🎯 Marketing Buttons (Admin Only) */}
                    {currentUser?.role === "Admin" && (
                        <>
                            <button onClick={() => openCampaignModal("SMS")} className="bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-xl text-sm font-bold shadow-lg transition flex items-center gap-1.5">
                                <MessageSquare size={16} /> Bulk SMS
                            </button>
                            <button onClick={() => openCampaignModal("WHATSAPP")} className="bg-[#25D366] hover:bg-[#128C7E] text-white px-4 py-2 rounded-xl text-sm font-bold shadow-lg transition flex items-center gap-1.5">
                                <Send size={16} /> Bulk WA
                            </button>
                        </>
                    )}
                    <button onClick={downloadPDF} className="bg-gray-800 hover:bg-gray-900 text-white px-4 py-2 rounded-xl text-sm font-bold shadow-lg transition">📄 PDF</button>
                    <button onClick={fetchLeads} className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-sm font-bold shadow-lg transition">🔄 Refresh</button>
                </div>
            </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto w-full px-4">
        
        {/* Admin Section: Missed Leads */}
        {(currentUser?.role === "Admin" || currentUser?.role === "HR") && escalatedLeads.length > 0 && (
            <div className="mb-8 bg-red-50 border-2 border-red-200 rounded-2xl p-4 md:p-6 shadow-sm animate-in fade-in slide-in-from-top-4">
                <div className="flex items-center gap-2 mb-4">
                    <span className="text-2xl">⚠️</span>
                    <h2 className="text-lg font-black text-red-700 uppercase tracking-wide">Missed Leads (Action Required)</h2>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {escalatedLeads.map((lead, index) => (
                        <div key={index} className="bg-white border border-red-100 p-4 rounded-xl shadow-sm hover:shadow-md transition">
                            <h3 className="font-extrabold text-gray-800 uppercase">{lead.full_name}</h3>
                            <p className="text-sm font-mono font-bold text-red-600 mt-1">{lead.phone_number}</p>
                            <p className="text-[10px] text-gray-400 font-bold uppercase mt-1 mb-3">Missed by System</p>
                            
                            <select 
                                onChange={(e) => assignMissedLead(lead, e.target.value)}
                                className="w-full border border-gray-200 bg-gray-50 p-2 rounded-lg text-xs font-bold text-gray-700 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                            >
                                <option value="">+ Assign To Staff...</option>
                                {staffList.map((s) => (
                                    <option key={s.username} value={s.username}>{s.name} ({s.username})</option>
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
                <p className="text-gray-500 font-bold text-lg uppercase">কোনো লিড পাওয়া যায়নি!</p>
            </div>
        ) : (
          <>
            {/* 🎯 DESKTOP TABLE VIEW */}
            <div className="hidden md:block bg-white rounded-2xl shadow-sm border overflow-hidden">
                <table className="w-full text-left text-sm whitespace-nowrap">
                    <thead className="bg-gray-50 text-gray-400 font-bold border-b text-[10px] uppercase tracking-wider">
                        <tr>
                            <th className="px-6 py-4 w-10">SL</th>
                            <th className="px-6 py-4">Date & Source</th>
                            <th className="px-6 py-4">Client Details</th>
                            <th className="px-6 py-4">City</th>
                            {(currentUser?.role === "Admin" || currentUser?.role === "HR") && <th className="px-6 py-4">Assigned</th>}
                            <th className="px-6 py-4 text-center">Status</th>
                            {/* 🎯 Action Button header is ONLY for Admin/HR */}
                            {(currentUser?.role === "Admin" || currentUser?.role === "HR") && (
                                <th className="px-6 py-4 text-center">Action</th>
                            )}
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
                                    <div className="flex flex-col">
                                        <span className="font-extrabold text-gray-800 uppercase">{item.name}</span>
                                        <span className="text-[11px] text-blue-600 font-bold">{item.mobile}</span>
                                    </div>
                                </td>
                                <td className="px-6 py-4 text-gray-600 font-medium">{item.city || "N/A"}</td>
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
                                {/* 🎯 Action Buttons are ONLY for Admin/HR */}
                                {(currentUser?.role === "Admin" || currentUser?.role === "HR") && (
                                    <td className="px-6 py-4 text-center">
                                        <div className="flex justify-center gap-2">
                                            <a href={`tel:${cleanPhone(item.mobile)}`} className="w-8 h-8 flex items-center justify-center bg-blue-50 text-blue-600 border border-blue-100 rounded-full hover:bg-blue-100 hover:scale-105 transition shadow-sm" title="Call Client">📞</a>
                                            <a href={`https://wa.me/${cleanPhone(item.mobile)}`} target="_blank" className="w-8 h-8 flex items-center justify-center bg-green-50 text-green-600 border border-green-100 rounded-full hover:bg-green-100 hover:scale-105 transition shadow-sm" title="Message on WhatsApp">💬</a>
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
                                <option value="Not Interested">NO</option>
                            </select>
                        </div>

                        <div className="mb-4 border-b border-dashed border-gray-200 pb-4">
                            <div className="flex flex-col items-start gap-1 mb-2">
                                {getSourceBadge(item.source)}
                            </div>
                            <h3 className="font-black text-gray-800 uppercase text-lg leading-tight tracking-tight">{item.name}</h3>
                            <p className="text-blue-600 font-mono font-bold text-sm mt-1">{item.mobile}</p>
                            <p className="text-gray-400 text-[10px] font-medium mt-1">
                                📅 {new Date(item.created_at).toLocaleString()}
                            </p>
                        </div>
                        
                        <div className="flex justify-between text-[10px] font-bold text-gray-400 uppercase mb-4 px-1">
                             <span>📍 City: <span className="text-gray-600">{item.city || "-"}</span></span>
                             <span>👤 User: <span className="text-gray-600">{item.assigned_to}</span></span>
                        </div>
                        
                        {/* 🎯 Mobile Action Buttons (Admin Only) */}
                        {(currentUser?.role === "Admin" || currentUser?.role === "HR") && (
                            <div className="grid grid-cols-2 gap-3">
                                <a href={`tel:${cleanPhone(item.mobile)}`} className="bg-blue-600 text-white py-3 rounded-2xl text-center text-xs font-black shadow-lg shadow-blue-100 flex justify-center items-center gap-2 active:scale-95 transition">CALL</a>
                                <a href={`https://wa.me/${cleanPhone(item.mobile)}`} target="_blank" className="bg-[#25D366] text-white py-3 rounded-2xl text-center text-xs font-black shadow-lg shadow-green-100 flex justify-center items-center gap-2 active:scale-95 transition">WHATSAPP</a>
                            </div>
                        )}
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

      {/* 🎯 Marketing Campaign Modal (Admin Only) */}
      {isCampaignModalOpen && currentUser?.role === "Admin" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm px-4 animate-in fade-in">
            <div className="bg-white rounded-3xl w-full max-w-lg p-6 md:p-8 shadow-2xl">
                <div className="flex justify-between items-center mb-6">
                    <h3 className="font-black text-xl text-gray-800 flex items-center gap-2">
                        {campaignType === "WHATSAPP" ? <span className="text-[#25D366]"><MessageSquare size={24}/></span> : <span className="text-purple-600"><Send size={24}/></span>}
                        Bulk {campaignType} Campaign
                    </h3>
                    <button onClick={() => !isSendingCampaign && setIsCampaignModalOpen(false)} className="text-gray-400 hover:text-red-500 font-bold text-xl">✕</button>
                </div>
                
                <div className="bg-blue-50 border border-blue-100 p-4 rounded-xl mb-5 text-sm text-blue-800 font-medium leading-relaxed">
                    আপনি এখন <span className="font-black px-1.5 py-0.5 bg-blue-200 rounded">{leads.length} জন</span> কাস্টমারকে একসাথে মেসেজ পাঠাবেন। 
                    <br/><br/>
                    <span className="font-bold">💡 প্রো-টিপ:</span> বক্সে শুধু অফারের মূল কথাটি লিখুন। সিস্টেম নিজে থেকেই প্রতিটি মেসেজের নিচে <strong>"ওই লিড যার নামে অ্যাসাইন করা আছে, তার নাম ও নাম্বার"</strong> যুক্ত করে দিবে!
                </div>

                <div className="space-y-4">
                    <div>
                        <label className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-1.5 block">Marketing Message</label>
                        <textarea 
                            value={campaignMessage} 
                            onChange={(e) => setCampaignMessage(e.target.value)}
                            disabled={isSendingCampaign}
                            placeholder="যেমন: ফ্রি ভিসায় সৌদি যাওয়ার দারুণ সুযোগ! বিস্তারিত জানতে আজই যোগাযোগ করুন..."
                            rows={6}
                            className="w-full border-2 p-4 rounded-xl text-sm font-medium outline-none focus:border-blue-500 bg-gray-50 hover:bg-white transition resize-none disabled:opacity-50"
                        ></textarea>
                    </div>

                    {isSendingCampaign ? (
                        <div className="bg-gray-100 rounded-2xl p-4 text-center border">
                            <Loader2 className="animate-spin mx-auto text-blue-600 mb-2" size={28} />
                            <p className="font-black text-lg text-gray-800">{campaignProgress.current} / {campaignProgress.total} Sent</p>
                            <p className="text-[10px] font-bold text-gray-500 uppercase mt-1">Please wait, anti-spam delay is active...</p>
                        </div>
                    ) : (
                        <button 
                            onClick={handleSendCampaign} 
                            className={`w-full py-4 rounded-2xl font-black uppercase tracking-widest shadow-lg active:scale-95 transition-all flex justify-center items-center gap-2 ${campaignType === 'WHATSAPP' ? 'bg-[#25D366] hover:bg-[#128C7E] text-white' : 'bg-purple-600 hover:bg-purple-700 text-white'}`}
                        >
                            Start Marketing Campaign
                        </button>
                    )}
                </div>
            </div>
        </div>
      )}

    </div>
  );
}