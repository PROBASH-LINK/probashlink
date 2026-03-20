"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import toast, { Toaster } from "react-hot-toast"; 
import { Loader2 } from "lucide-react";

const ITEMS_PER_PAGE = 20;

export default function RemoteLeadsPage() {
  const router = useRouter();
  const [leads, setLeads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const[searchTerm, setSearchTerm] = useState(""); 
  
  const [page, setPage] = useState(0); 
  const [totalCount, setTotalCount] = useState(0);

  const[escalatedLeads, setEscalatedLeads] = useState<any[]>([]);
  const[staffList, setStaffList] = useState<any[]>([]);

  // ==========================================
  // LOGIC & DATA FETCHING
  // ==========================================
  useEffect(() => {
    let session = localStorage.getItem("currentUser");
    let user;

    if (!session) {
      user = { name: "Sarah Ahmed", username: "remote_staff", role: "Remote Staff" };
      localStorage.setItem("currentUser", JSON.stringify(user));
    } else {
      user = JSON.parse(session);
    }
    
    setCurrentUser(user);

    if (user.role === "Admin" || user.role === "HR") {
        const missedLeads = JSON.parse(localStorage.getItem("escalatedLeads") || "[]");
        setEscalatedLeads(missedLeads);

        const fetchStaffs = async () => {
            const { data } = await supabase.from('staff_list').select('name, username');
            if (data) setStaffList(data);
        };
        fetchStaffs();
    }
  }, [router]);

  // === 🚀 ৭২ ঘণ্টা পর অটো ডিলিট লজিক ===
  const cleanOldLeads = async () => {
    const seventyTwoHoursAgo = new Date(Date.now() - 72 * 60 * 60 * 1000).toISOString();
    await supabase
      .from('leads')
      .delete()
      .neq('status', 'Interested') // যারা Interested, তাদের ডিলিট করবে না
      .eq('source', 'remote') // 🎯 শুধুমাত্র Remote Apply ফর্ম থেকে আসা লিড ক্লিন করবে
      .lt('created_at', seventyTwoHoursAgo); 
  };

  const fetchLeads = useCallback(async () => {
    setLoading(true);
    const sessionUser = JSON.parse(localStorage.getItem("currentUser") || '{"username": "remote_staff", "role": "Remote Staff"}');
    
    // প্রতিবার ডাটা আনার আগে পুরনো ডাটা ক্লিন করা হবে
    await cleanOldLeads();

    const from = page * ITEMS_PER_PAGE;
    const to = from + ITEMS_PER_PAGE - 1;

    let query = supabase
      .from('leads')
      .select('id, created_at, name, mobile, city, assigned_to, status, source', { count: 'estimated' })
      .eq('source', 'remote'); // 🚀 ম্যাজিক: শুধুমাত্র Remote লিডগুলোই এখানে আসবে

    // যদি এডমিন না হয়, তবে শুধু নিজের লিড দেখবে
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
        source: 'remote', 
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
            const { data: staffData } = await supabase
                .from('staff_list')
                .select('phone, name')
                .eq('username', staffUsername)
                .single();

            if (staffData?.phone) {
                let phone = staffData.phone.startsWith("01") ? "88" + staffData.phone : staffData.phone;
                
                const message = `🚀 New Remote Lead Assigned!\nনতুন লিড এসেছে, দ্রুত যোগাযোগ করুন। WHATSAPP না থাকলে সিমে সরাসরি কল করুন\n👤 নাম: ${lead.full_name}\n📱 মোবাইল: ${lead.phone_number}\n📍 জেলা: ${lead.city || "N/A"}\n‼️ বিশেষ দ্রষ্টব্যঃ ৫ মিনিট এর মধ্য যোগাযোগ না করলে নাম্বারটি অন্য স্টাফ যে দেওয়া হতে পারে।`;

                await fetch('/api/send-whatsapp', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ phone: phone, message: message })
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
    doc.text("AL ISLAH INT. - Remote Leads Report", 105, 15, { align: "center" });
    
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
      headStyles: { fillColor:[126, 34, 206] }, 
    });
    doc.save("Remote_Leads_Report.pdf");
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
      default: return "bg-slate-50 text-slate-700 border-slate-200"; 
    }
  };

  const getSourceBadge = (source: string) => {
      switch(source) {
          case 'remote': return <span className="bg-purple-100 text-purple-700 border border-purple-200 px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-widest shadow-sm">Remote Connect</span>;
          case 'paid_leads': return <span className="bg-orange-100 text-orange-700 border border-orange-200 px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-widest shadow-sm">Paid Ad</span>;
          default: return <span className="bg-slate-100 text-slate-700 border border-slate-200 px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-widest shadow-sm">{source || 'Unknown'}</span>;
      }
  };

  // ==========================================
  // RESPONSIVE UI
  // ==========================================
  return (
    <div className="w-full flex flex-col min-h-screen font-sans relative animate-in fade-in duration-500 pb-20">
      <Toaster position="top-center" />

      {/* === Header Section (Fully Responsive) === */}
      <div className="mb-8 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
        <div>
            <p className="text-[10px] uppercase font-black tracking-widest text-slate-400 mb-1">LEAD MANAGEMENT</p>
            <h1 className="text-2xl md:text-3xl font-black text-slate-800">
                My Remote Leads <span className="bg-purple-100 text-purple-700 px-2 py-0.5 rounded-md text-sm ml-2">{totalCount}</span>
            </h1>
        </div>
        
        <div className="flex flex-col sm:flex-row w-full lg:w-auto gap-3">
            <div className="relative w-full sm:w-64">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">🔍</span>
                <input 
                    type="text" 
                    onChange={(e) => {setSearchTerm(e.target.value); setPage(0);}}
                    placeholder="Search name or mobile..." 
                    className="w-full pl-10 pr-4 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-bold text-slate-700 outline-none focus:ring-4 focus:ring-purple-50 focus:border-purple-500 shadow-sm transition-all placeholder:text-slate-400 placeholder:font-medium" 
                />
            </div>
            
            <div className="grid grid-cols-2 sm:flex gap-3 w-full sm:w-auto">
                <button onClick={downloadPDF} className="w-full sm:w-auto bg-slate-800 hover:bg-slate-900 text-white px-5 py-3 rounded-2xl text-xs font-black uppercase tracking-widest shadow-lg shadow-slate-200 transition active:scale-95 flex items-center justify-center gap-2">
                    📄 PDF
                </button>
                <button onClick={fetchLeads} className="w-full sm:w-auto bg-purple-600 hover:bg-purple-700 text-white px-5 py-3 rounded-2xl text-xs font-black uppercase tracking-widest shadow-lg shadow-purple-200 transition active:scale-95 flex items-center justify-center gap-2">
                    🔄 Refresh
                </button>
            </div>
        </div>
      </div>

      <div className="w-full">
        
        {/* Admin Section: Missed Leads */}
        {(currentUser?.role === "Admin" || currentUser?.role === "HR") && escalatedLeads.length > 0 && (
            <div className="mb-8 bg-red-50 border-2 border-red-200 rounded-3xl p-6 shadow-sm animate-in fade-in slide-in-from-top-4">
                <div className="flex items-center gap-2 mb-4">
                    <span className="text-2xl">⚠️</span>
                    <h2 className="text-lg font-black text-red-700 uppercase tracking-widest">Missed Leads (Action Required)</h2>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {escalatedLeads.map((lead, index) => (
                        <div key={index} className="bg-white border border-red-100 p-5 rounded-2xl shadow-sm hover:shadow-md transition">
                            <h3 className="font-black text-slate-800 uppercase">{lead.full_name}</h3>
                            <p className="text-sm font-mono font-bold text-red-600 mt-1">{lead.phone_number}</p>
                            <p className="text-[10px] text-slate-400 font-bold uppercase mt-1 mb-4 tracking-widest">Missed by System</p>
                            
                            <select 
                                onChange={(e) => assignMissedLead(lead, e.target.value)}
                                className="w-full border border-slate-200 bg-slate-50 p-3 rounded-xl text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500 cursor-pointer transition"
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
             <div className="text-center py-20 text-slate-400 font-black tracking-widest uppercase flex flex-col items-center gap-3">
                 <Loader2 className="w-8 h-8 animate-spin text-purple-600" />
                 Optimizing Data...
             </div>
        ) : leads.length === 0 ? (
            <div className="text-center py-20 flex flex-col items-center gap-3 opacity-50 bg-white rounded-[2rem] border border-slate-100 border-dashed">
                <span className="text-5xl mb-2">📭</span>
                <p className="text-slate-500 font-black text-lg uppercase tracking-widest">No Leads Found!</p>
            </div>
        ) : (
          <>
            {/* ==========================================
                DESKTOP VIEW TABLE
            ========================================== */}
            <div className="hidden md:block bg-white rounded-[2rem] shadow-[0_10px_40px_rgba(0,0,0,0.03)] border border-slate-100 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm whitespace-nowrap">
                        <thead className="bg-slate-50 text-slate-400 font-black border-b border-slate-100 text-[10px] uppercase tracking-widest">
                            <tr>
                                <th className="px-6 py-5 w-10 text-center">SL</th>
                                <th className="px-6 py-5">Date & Source</th>
                                <th className="px-6 py-5">Client Details</th>
                                <th className="px-6 py-5">Location</th>
                                {(currentUser?.role === "Admin" || currentUser?.role === "HR") && <th className="px-6 py-5">Assigned To</th>}
                                <th className="px-6 py-5 text-center">Status</th>
                                <th className="px-6 py-5 text-center">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                            {leads.map((item, index) => (
                                <tr key={item.id} className="hover:bg-purple-50/30 transition duration-150 group">
                                    <td className="px-6 py-5 text-slate-300 font-mono font-black text-center">{(page * ITEMS_PER_PAGE) + index + 1}</td>
                                    <td className="px-6 py-5">
                                        <div className="flex flex-col items-start gap-1.5">
                                            <span className="text-xs text-slate-500 font-bold">{new Date(item.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                                            {getSourceBadge(item.source)}
                                        </div>
                                    </td>
                                    <td className="px-6 py-5">
                                        <div className="flex flex-col">
                                            <span className="font-black text-slate-800 uppercase">{item.name}</span>
                                            <span className="text-xs text-purple-600 font-bold font-mono mt-0.5">{item.mobile}</span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-5 text-slate-600 font-bold text-xs uppercase tracking-wider">{item.city || "N/A"}</td>
                                    {(currentUser?.role === "Admin" || currentUser?.role === "HR") && (
                                        <td className="px-6 py-5 font-black text-slate-700 text-xs">
                                            <span className="bg-slate-100 border border-slate-200 px-2 py-1 rounded-md">{item.assigned_to}</span>
                                        </td>
                                    )}
                                    <td className="px-6 py-5 text-center">
                                        <select 
                                            value={item.status || "New"} 
                                            onChange={(e) => handleStatusChange(item.id, e.target.value)}
                                            className={`px-3 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest cursor-pointer border outline-none transition appearance-none text-center shadow-sm ${getStatusColor(item.status)}`}
                                        >
                                            <option value="New">NEW</option>
                                            <option value="Verified">VERIFIED</option>
                                            <option value="Contacted">CALL</option>
                                            <option value="Interested">HOT</option>
                                            <option value="Not Interested">NO</option>
                                        </select>
                                    </td>
                                    <td className="px-6 py-5 text-center">
                                        <div className="flex justify-center gap-2">
                                            <a href={`tel:${cleanPhone(item.mobile)}`} className="w-10 h-10 flex items-center justify-center bg-blue-50 text-blue-600 border border-blue-100 rounded-xl hover:bg-blue-600 hover:text-white transition shadow-sm active:scale-95 text-lg">📞</a>
                                            <a href={`https://wa.me/${cleanPhone(item.mobile)}`} target="_blank" className="w-10 h-10 flex items-center justify-center bg-green-50 text-green-600 border border-green-100 rounded-xl hover:bg-[#25D366] hover:text-white transition shadow-sm active:scale-95 text-lg">💬</a>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                
                {/* Desktop Pagination */}
                <div className="flex justify-between items-center bg-slate-50/50 p-4 border-t border-slate-100">
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2">Page {page + 1}</span>
                    <div className="flex gap-2">
                        <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="px-5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-black disabled:opacity-40 transition hover:bg-slate-50 active:scale-95 shadow-sm text-slate-600">PREV</button>
                        <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage(p => p + 1)} className="px-5 py-2.5 bg-purple-600 text-white rounded-xl text-xs font-black disabled:opacity-40 transition hover:bg-purple-700 active:scale-95 shadow-sm shadow-purple-200">NEXT</button>
                    </div>
                </div>
            </div>

            {/* ==========================================
                MOBILE CARD VIEW (PREMIUM UI)
            ========================================== */}
            <div className="md:hidden flex flex-col gap-4">
                {leads.map((item) => (
                    <div key={item.id} className="bg-white p-6 rounded-[2rem] shadow-lg shadow-purple-900/5 border border-purple-50 relative flex flex-col gap-4">
                        
                        {/* Top: Source & Date */}
                        <div className="flex justify-between items-start">
                            <div>{getSourceBadge(item.source)}</div>
                            <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest bg-slate-50 px-2 py-1 rounded-md border border-slate-100">
                                {new Date(item.created_at).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })}
                            </div>
                        </div>

                        {/* Middle: Name & Phone */}
                        <div>
                            <h3 className="font-black text-slate-800 uppercase text-xl leading-tight tracking-tight mb-1">{item.name}</h3>
                            <p className="text-purple-600 font-mono font-black text-base">{item.mobile}</p>
                        </div>

                        {/* Info Grid (City & Assigned) */}
                        <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                             <div className="flex flex-col">
                                 <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Location</span>
                                 <span className="font-bold text-slate-700 text-xs uppercase">{item.city || "N/A"}</span>
                             </div>
                             <div className="flex flex-col pl-3 border-l border-slate-200">
                                 <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Assigned To</span>
                                 <span className="font-bold text-slate-700 text-xs">{item.assigned_to}</span>
                             </div>
                        </div>

                        {/* Status Dropdown */}
                        <div>
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 block ml-1">Update Status</label>
                            <select 
                                value={item.status || "New"} 
                                onChange={(e) => handleStatusChange(item.id, e.target.value)}
                                className={`w-full px-4 py-3.5 rounded-xl text-xs font-black uppercase tracking-widest border outline-none appearance-none cursor-pointer text-center shadow-sm transition ${getStatusColor(item.status)}`}
                            >
                                <option value="New">NEW</option>
                                <option value="Verified">VERIFIED</option>
                                <option value="Contacted">CALL</option>
                                <option value="Interested">HOT</option>
                                <option value="Not Interested">NO</option>
                            </select>
                        </div>
                        
                        {/* Action Buttons Grid */}
                        <div className="grid grid-cols-2 gap-3 mt-1">
                            <a href={`tel:${cleanPhone(item.mobile)}`} className="bg-blue-600 hover:bg-blue-700 text-white py-3.5 rounded-xl text-center text-xs font-black shadow-lg shadow-blue-200 flex justify-center items-center gap-2 active:scale-95 transition tracking-widest uppercase">
                                <span className="text-base">📞</span> Call
                            </a>
                            <a href={`https://wa.me/${cleanPhone(item.mobile)}`} target="_blank" className="bg-[#25D366] hover:bg-[#1DA851] text-white py-3.5 rounded-xl text-center text-xs font-black shadow-lg shadow-green-200 flex justify-center items-center gap-2 active:scale-95 transition tracking-widest uppercase">
                                <span className="text-base">💬</span> WhatsApp
                            </a>
                        </div>
                    </div>
                ))}
                
                {/* Mobile Pagination */}
                <div className="flex justify-between items-center bg-white p-4 rounded-[2rem] mt-2 border border-slate-100 shadow-sm">
                    <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="px-5 py-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-black disabled:opacity-40 transition active:scale-95 text-slate-600">PREV</button>
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Page {page + 1}</span>
                    <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage(p => p + 1)} className="px-5 py-3 bg-purple-600 text-white rounded-xl text-xs font-black disabled:opacity-40 transition active:scale-95 shadow-md shadow-purple-200">NEXT</button>
                </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}