"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

const ITEMS_PER_PAGE = 20;

export default function WebLeadsPage() {
  const router = useRouter();
  const [leads, setLeads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [searchTerm, setSearchTerm] = useState(""); 
  
  // === Pagination State ===
  const [page, setPage] = useState(0); 
  const [totalCount, setTotalCount] = useState(0);

  // ১. সেশন চেক
  useEffect(() => {
    const session = localStorage.getItem("currentUser");
    if (!session) {
      router.replace("/management/login");
      return;
    }
    setCurrentUser(JSON.parse(session));
  }, [router]);

  // ২. অটো ডিলিট লজিক
  const cleanOldLeads = async () => {
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    await supabase
      .from('leads')
      .delete()
      .neq('status', 'Interested') 
      .lt('created_at', twentyFourHoursAgo); 
  };

  // ৩. ডাটা ফেচিং (Logic: Web Source BUT NOT Laos)
  const fetchLeads = useCallback(async () => {
    setLoading(true);
    const sessionUser = JSON.parse(localStorage.getItem("currentUser") || "{}");
    cleanOldLeads();

    const from = page * ITEMS_PER_PAGE;
    const to = from + ITEMS_PER_PAGE - 1;

    let query = supabase
      .from('leads')
      .select('id, created_at, name, mobile, city, country, trade, assigned_to, status', { count: 'estimated' })
      .eq('source', 'web')        // শুধুমাত্র ওয়েবসাইট থেকে আসা লিড
      .neq('country', 'Laos');    // লাওস বাদে অন্য সব দেশ

    // রোল ফিল্টার (Admin/HR সব দেখবে, বাকিরা শুধু নিজের)
    if (sessionUser.role !== "Admin" && sessionUser.role !== "HR") {
      query = query.eq('assigned_to', sessionUser.username);
    }

    // সার্চ লজিক
    if (searchTerm) {
        query = query.or(`name.ilike.%${searchTerm}%,mobile.ilike.%${searchTerm}%,city.ilike.%${searchTerm}%,trade.ilike.%${searchTerm}%`);
    }

    const { data, count, error } = await query
      .order('created_at', { ascending: false })
      .range(from, to);

    if (!error) {
        setLeads(data || []);
        setTotalCount(count || 0);
    }
    setLoading(false);
  }, [page, searchTerm]);

  // Search Debouncing
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchLeads();
    }, 400);
    return () => clearTimeout(timer);
  }, [fetchLeads]);

  // স্ট্যাটাস আপডেট
  const handleStatusChange = async (id: number, newStatus: string) => {
    setLeads(prev => prev.map(l => l.id === id ? { ...l, status: newStatus } : l));
    await supabase.from('leads').update({ status: newStatus }).eq('id', id);
  };

  // PDF ডাউনলোড
  const downloadPDF = async () => {
    const doc = new jsPDF('p', 'mm', 'a4');
    doc.setFillColor(33, 50, 94); 
    doc.rect(0, 0, 210, 25, 'F');
    doc.setTextColor(255, 255, 255);
    doc.text("AL ISLAH INT. - Web Inquiries Report", 105, 15, { align: "center" });
    
    const tableRows = leads.map((lead, index) => [
      index + 1,
      new Date(lead.created_at).toLocaleDateString(),
      lead.name.toUpperCase(),
      lead.mobile,
      lead.city || "-",
      lead.country || "-",
      lead.trade || "-",
      lead.assigned_to,
      lead.status
    ]);

    autoTable(doc, {
      head: [["SL", "Date", "Name", "Mobile", "City", "Country", "Trade", "User", "Status"]],
      body: tableRows,
      startY: 30,
      theme: 'grid',
      headStyles: { fillColor: [243, 112, 33] },
      styles: { fontSize: 8 }
    });
    doc.save("Web_Leads_Report.pdf");
  };

  // ফোন ফরম্যাটিং লজিক (+88)
  const cleanPhone = (phone: any) => {
    if (!phone) return "";
    const digitsOnly = String(phone).replace(/\D/g, "");
    if (digitsOnly.startsWith("88")) {
      return "+" + digitsOnly;
    }
    return "+88" + digitsOnly;
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "Contacted": return "bg-blue-50 text-blue-700 border-blue-100";
      case "Interested": return "bg-green-50 text-green-700 border-green-100";
      case "Not Interested": return "bg-red-50 text-red-700 border-red-100";
      default: return "bg-yellow-50 text-yellow-700 border-yellow-100";
    }
  };

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-20 font-sans">
      
      {/* Header */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-20 px-4 py-4 mb-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
            <div>
                <p className="text-gray-400 text-[10px] uppercase font-bold tracking-widest mb-1">Lead Management</p>
                <h1 className="text-xl font-extrabold text-gray-800">
                    Web Inquiries <span className="bg-blue-100 text-blue-600 px-2 py-0.5 rounded-full text-xs ml-2">{totalCount}</span>
                </h1>
            </div>
            
            <div className="flex flex-col sm:flex-row w-full md:w-auto gap-3">
                <input 
                    type="text" 
                    onChange={(e) => {setSearchTerm(e.target.value); setPage(0);}}
                    placeholder="Search client info..." 
                    className="w-full sm:w-64 border bg-gray-50 px-4 py-2 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500 shadow-sm transition-all" 
                />
                
                <div className="flex gap-2">
                    <button onClick={downloadPDF} className="bg-gray-800 text-white px-4 py-2 rounded-xl text-sm font-bold shadow-lg">📄 PDF</button>
                    <button onClick={fetchLeads} className="bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-bold shadow-lg">🔄 Refresh</button>
                </div>
            </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto w-full px-4">
        {loading && leads.length === 0 ? (
             <div className="text-center py-20 text-gray-400 font-bold animate-pulse">OPTIMIZING DATA...</div>
        ) : (
          <>
            {/* Desktop View */}
            <div className="hidden md:block bg-white rounded-2xl shadow-sm border overflow-hidden">
                <table className="w-full text-left text-sm whitespace-nowrap">
                    <thead className="bg-gray-50 text-gray-400 font-bold border-b text-[10px] uppercase">
                        <tr>
                            <th className="px-6 py-4 w-10">SL</th>
                            <th className="px-6 py-4">Date & Time</th>
                            <th className="px-6 py-4">Client Details</th>
                            <th className="px-6 py-4">Details (City/Trade)</th>
                            {currentUser?.role !== "Staff" && <th className="px-6 py-4">Assigned</th>}
                            <th className="px-6 py-4 text-center">Status</th>
                            <th className="px-6 py-4 text-center">Action</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {leads.map((item, index) => (
                            <tr key={item.id} className="hover:bg-blue-50 transition">
                                <td className="px-6 py-4 text-gray-300 font-mono font-bold">{(page * ITEMS_PER_PAGE) + index + 1}</td>
                                <td className="px-6 py-4 text-xs text-gray-500">
                                    {new Date(item.created_at).toLocaleString()}
                                </td>
                                <td className="px-6 py-4">
                                    <div className="flex flex-col">
                                        <span className="font-extrabold text-gray-800 uppercase">{item.name}</span>
                                        <span className="text-[11px] text-blue-600 font-bold">{item.mobile}</span>
                                    </div>
                                </td>
                                <td className="px-6 py-4 text-gray-600">
                                    <div className="flex flex-col">
                                        <span className="text-xs font-bold text-gray-700">{item.country}</span>
                                        <span className="text-[10px] text-gray-400">{item.trade} | {item.city}</span>
                                    </div>
                                </td>
                                {currentUser?.role !== "Staff" && (
                                    <td className="px-6 py-4 font-bold text-purple-600 text-xs">{item.assigned_to}</td>
                                )}
                                <td className="px-6 py-4 text-center">
                                    <select 
                                        value={item.status || "New"} 
                                        onChange={(e) => handleStatusChange(item.id, e.target.value)}
                                        className={`px-3 py-1 rounded-full text-[10px] font-black cursor-pointer border shadow-sm ${getStatusColor(item.status)}`}
                                    >
                                        <option value="New">NEW</option>
                                        <option value="Contacted">CALL</option>
                                        <option value="Interested">HOT</option>
                                        <option value="Not Interested">NO</option>
                                    </select>
                                </td>
                                <td className="px-6 py-4 text-center">
                                    <div className="flex justify-center gap-2">
                                        <a href={`tel:${cleanPhone(item.mobile)}`} className="w-8 h-8 flex items-center justify-center bg-green-50 text-green-600 rounded-full hover:bg-green-100 transition">📞</a>
                                        <a href={`https://wa.me/${cleanPhone(item.mobile)}`} target="_blank" className="w-8 h-8 flex items-center justify-center bg-emerald-50 text-emerald-600 rounded-full hover:bg-emerald-100 transition">💬</a>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                <div className="flex justify-between items-center bg-gray-50 p-4 border-t">
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Page {page + 1}</span>
                    <div className="flex gap-2">
                        <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="px-4 py-1.5 bg-white border rounded-xl text-xs font-bold disabled:opacity-30 transition">Prev</button>
                        <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage(p => p + 1)} className="px-4 py-1.5 bg-blue-600 text-white rounded-xl text-xs font-bold disabled:opacity-30 transition">Next</button>
                    </div>
                </div>
            </div>

            {/* Mobile View */}
            <div className="md:hidden space-y-4">
                {leads.map((item) => (
                    <div key={item.id} className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100 animate-in fade-in slide-in-from-bottom-2">
                        <div className="flex justify-between items-start mb-4 border-b border-dashed border-gray-200 pb-3">
                            <div>
                                <h3 className="font-black text-gray-800 uppercase text-base leading-tight tracking-tight">{item.name}</h3>
                                <p className="text-blue-600 font-mono font-bold text-[11px] mt-1">{item.mobile}</p>
                                <p className="text-gray-400 text-[10px] font-medium mt-1">
                                  {new Date(item.created_at).toLocaleString()}
                                </p>
                            </div>
                            <select 
                                value={item.status || "New"} 
                                onChange={(e) => handleStatusChange(item.id, e.target.value)}
                                className={`px-2 py-1 rounded-lg text-[10px] font-black border ${getStatusColor(item.status)}`}
                            >
                                <option value="New">NEW</option>
                                <option value="Contacted">CALL</option>
                                <option value="Interested">HOT</option>
                                <option value="Not Interested">NO</option>
                            </select>
                        </div>
                        <div className="flex flex-col text-[10px] font-bold text-gray-500 uppercase mb-4 px-1 gap-1">
                             <div className="flex justify-between">
                                <span>Country: <span className="text-gray-800">{item.country}</span></span>
                                <span>City: {item.city || "-"}</span>
                             </div>
                             <div className="flex justify-between border-t border-dashed pt-1 mt-1">
                                <span>Trade: {item.trade}</span>
                                <span>User: {item.assigned_to}</span>
                             </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <a href={`tel:${cleanPhone(item.mobile)}`} className="bg-blue-600 text-white py-3 rounded-2xl text-center text-xs font-black shadow-lg shadow-blue-100 flex justify-center items-center gap-2">CALL</a>
                            <a href={`https://wa.me/${cleanPhone(item.mobile)}`} target="_blank" className="bg-[#25D366] text-white py-3 rounded-2xl text-center text-xs font-black shadow-lg shadow-green-100 flex justify-center items-center gap-2">WHATSAPP</a>
                        </div>
                    </div>
                ))}
                <div className="flex justify-between items-center px-2 py-4">
                    <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="p-3 bg-white rounded-2xl shadow-sm border disabled:opacity-30">⬅️</button>
                    <span className="text-xs font-bold text-gray-500 uppercase tracking-widest">Page {page + 1}</span>
                    <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage(p => p + 1)} className="p-3 bg-white rounded-2xl shadow-sm border disabled:opacity-30">➡️</button>
                </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}