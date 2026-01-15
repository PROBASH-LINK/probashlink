"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase"; 

const ITEMS_PER_PAGE = 20;

export default function WebLeadsPage() {
  const router = useRouter();
  const [leads, setLeads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [page, setPage] = useState(0); 
  const [totalCount, setTotalCount] = useState(0);

  // ১. সেশন লোড করা
  useEffect(() => {
    const session = localStorage.getItem("currentUser");
    if (!session) {
      router.replace("/management/login");
      return;
    }
    setCurrentUser(JSON.parse(session));
  }, [router]);

  // ২. ডাটা ফেচিং ফাংশন
  const fetchLeads = useCallback(async () => {
    // সেশন না পাওয়া পর্যন্ত ডাটা কল করবে না
    if (!currentUser) return;

    setLoading(true);
    const from = page * ITEMS_PER_PAGE;
    const to = from + ITEMS_PER_PAGE - 1;

    try {
      // বেসিক কোয়েরি: শুধুমাত্র 'web' সোর্সের ডাটা আসবে
      let query = supabase
        .from('leads')
        .select('*', { count: 'exact' })
        .eq('source', 'web');

      // ডিস্ট্রিবিউশন লজিক:
      // যদি ইউজার Admin বা HR না হয়, তবে শুধু তার নিজের নামের লিড দেখাবে
      if (currentUser.role !== "Admin" && currentUser.role !== "HR") {
          query = query.eq('staff_ref', currentUser.name);
      }

      // সার্চ লজিক
      if (searchTerm) {
          query = query.or(`name.ilike.%${searchTerm}%,mobile.ilike.%${searchTerm}%,trade.ilike.%${searchTerm}%`);
      }

      const { data, count, error } = await query
        .order('created_at', { ascending: false })
        .range(from, to);

      if (error) throw error;

      setLeads(data || []);
      setTotalCount(count || 0);
    } catch (err: any) {
      console.error("Fetch Error:", err.message);
    } finally {
      setLoading(false);
    }
  }, [page, searchTerm, currentUser]);

  // পেজ বা ইউজার বা সার্চ পাল্টালে ডাটা রিফ্রেশ হবে
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchLeads();
    }, 400);
    return () => clearTimeout(timer);
  }, [fetchLeads]);

  // ৩. স্ট্যাটাস পরিবর্তন
  const handleStatusChange = async (id: number, newStatus: string) => {
    setLeads(prev => prev.map(l => l.id === id ? { ...l, status: newStatus } : l));
    const { error } = await supabase.from('leads').update({ status: newStatus }).eq('id', id);
    if (error) {
      alert("Error: " + error.message);
      fetchLeads();
    }
  };

  const cleanPhone = (phone: string) => phone?.replace(/[^\d+]/g, "") || "";

  const getStatusColor = (status: string) => {
    switch (status) {
      case "New": return "bg-blue-50 text-blue-600 border-blue-100";
      case "Contacted": return "bg-amber-50 text-amber-600 border-amber-100";
      case "Interested": return "bg-emerald-50 text-emerald-600 border-emerald-100";
      case "Not Interested": return "bg-rose-50 text-rose-600 border-rose-100";
      default: return "bg-gray-50 text-gray-600 border-gray-100";
    }
  };

  if (!currentUser) return null;

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-20 font-sans">
      
      {/* Header */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-20 px-4 py-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
            <div>
                <p className="text-gray-400 text-[10px] font-bold uppercase tracking-widest leading-none mb-1">Pipeline</p>
                <div className="flex items-center gap-2">
                    <h1 className="text-xl font-extrabold text-gray-800 tracking-tight">Web Inquiries</h1>
                    <span className="bg-blue-100 text-blue-600 px-2 py-0.5 rounded-lg text-xs font-black border border-blue-200">{totalCount}</span>
                </div>
            </div>
            
            <div className="flex w-full md:w-auto gap-3">
                <input 
                    type="text" 
                    value={searchTerm}
                    onChange={(e) => {setSearchTerm(e.target.value); setPage(0);}}
                    placeholder="Search Client or Phone..." 
                    className="flex-1 md:w-64 border bg-gray-50 px-4 py-2 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500 shadow-sm transition-all" 
                />
                <button onClick={fetchLeads} className="bg-blue-600 text-white p-2.5 rounded-xl hover:bg-blue-700 shadow-lg active:scale-95 transition-all">
                    🔄
                </button>
            </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto w-full px-4 mt-6">
        
        {loading && leads.length === 0 ? (
             <div className="text-center py-20 text-gray-400 font-bold animate-pulse uppercase tracking-widest text-xs">Loading Leads...</div>
        ) : (
            <>
            {/* Desktop View */}
            <div className="hidden md:block bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm whitespace-nowrap">
                        <thead className="bg-gray-50 text-gray-400 font-bold border-b text-[10px] uppercase">
                            <tr>
                                <th className="px-6 py-4 w-10">SL</th>
                                <th className="px-6 py-4">Date</th>
                                <th className="px-6 py-4">Client Details</th>
                                <th className="px-6 py-4">Requirement</th>
                                <th className="px-6 py-4">Location</th>
                                <th className="px-6 py-4 text-center">Status</th>
                                <th className="px-6 py-4 text-center">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {leads.map((item, index) => (
                                <tr key={item.id} className="hover:bg-blue-50/50 transition-all group">
                                    <td className="px-6 py-4 text-gray-300 font-mono font-bold text-center">{(page * ITEMS_PER_PAGE) + index + 1}</td>
                                    <td className="px-6 py-4">
                                        <div className="flex flex-col text-xs">
                                            <span className="font-bold text-gray-700">{new Date(item.created_at).toLocaleDateString()}</span>
                                            <span className="text-[10px] text-gray-400">{new Date(item.created_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex flex-col">
                                            <span className="font-extrabold text-gray-800 uppercase tracking-tight">{item.name}</span>
                                            <span className="text-[11px] text-blue-600 font-bold font-mono">{item.mobile}</span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex flex-col">
                                            <span className="font-bold text-gray-700 text-xs">{item.trade}</span>
                                            <span className="text-[10px] text-gray-400 font-bold uppercase">{item.country}</span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-gray-500 font-medium text-xs">
                                        {item.city || "N/A"}
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        <select 
                                            value={item.status || "New"} 
                                            onChange={(e) => handleStatusChange(item.id, e.target.value)}
                                            className={`px-3 py-1 rounded-full text-[10px] font-black cursor-pointer border shadow-sm ${getStatusColor(item.status || "New")}`}
                                        >
                                            <option value="New">NEW</option>
                                            <option value="Contacted">CALLING</option>
                                            <option value="Interested">INTERESTED</option>
                                            <option value="Not Interested">REJECTED</option>
                                        </select>
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        <div className="flex justify-center gap-2">
                                            <a href={`tel:${cleanPhone(item.mobile)}`} className="w-8 h-8 flex items-center justify-center bg-green-50 text-green-600 rounded-full hover:bg-green-100 transition shadow-sm">📞</a>
                                            <a href={`https://wa.me/${cleanPhone(item.mobile)}`} target="_blank" className="w-8 h-8 flex items-center justify-center bg-emerald-50 text-emerald-600 rounded-full hover:bg-emerald-100 transition shadow-sm">💬</a>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <div className="flex justify-between items-center bg-gray-50/50 p-4 border-t border-gray-100">
                    <p className="text-[10px] font-bold text-gray-400 uppercase">Records: {totalCount}</p>
                    <div className="flex gap-2">
                        <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="px-4 py-1.5 bg-white border border-gray-200 rounded-xl text-xs font-bold disabled:opacity-30 transition-all active:scale-95">Prev</button>
                        <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage(p => p + 1)} className="px-4 py-1.5 bg-blue-600 text-white rounded-xl text-xs font-bold disabled:opacity-30 transition-all active:scale-95">Next</button>
                    </div>
                </div>
            </div>

            {/* Mobile View */}
            <div className="md:hidden space-y-4">
                {leads.map((item) => (
                    <div key={item.id} className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100 relative animate-in fade-in slide-in-from-bottom-2">
                        <div className="flex justify-between items-start mb-4 border-b border-dashed border-gray-200 pb-3">
                            <div>
                                <h3 className="font-black text-gray-800 uppercase text-base leading-tight tracking-tight">{item.name}</h3>
                                <p className="text-blue-600 font-mono font-bold text-[11px] mt-1">{item.mobile}</p>
                            </div>
                             <select 
                                value={item.status || "New"} 
                                onChange={(e) => handleStatusChange(item.id, e.target.value)}
                                className={`px-2 py-1 rounded-lg text-[10px] font-black border ${getStatusColor(item.status || "New")}`}
                            >
                                <option value="New">NEW</option>
                                <option value="Contacted">CALL</option>
                                <option value="Interested">HOT</option>
                                <option value="Not Interested">NO</option>
                            </select>
                        </div>

                        <div className="grid grid-cols-2 gap-4 text-[10px] font-bold uppercase mb-5 px-1">
                             <div className="text-gray-400">Trade: <span className="text-gray-700">{item.trade}</span></div>
                             <div className="text-gray-400 text-right">Location: <span className="text-gray-700">{item.city || "-"}</span></div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <a href={`tel:${cleanPhone(item.mobile)}`} className="bg-blue-600 text-white py-3 rounded-2xl text-center text-xs font-black shadow-lg shadow-blue-100 active:scale-95 transition-all flex justify-center items-center gap-2">CALL</a>
                            <a href={`https://wa.me/${cleanPhone(item.mobile)}`} target="_blank" className="bg-[#25D366] text-white py-3 rounded-2xl text-center text-xs font-black shadow-lg shadow-green-100 active:scale-95 transition-all flex justify-center items-center gap-2">WHATSAPP</a>
                        </div>
                    </div>
                ))}
                
                <div className="flex justify-between items-center px-2 py-4">
                    <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="p-3 bg-white rounded-2xl shadow-sm border border-gray-100 disabled:opacity-30">⬅️</button>
                    <span className="text-xs font-bold text-gray-500 uppercase tracking-widest text-[10px]">Page {page + 1}</span>
                    <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage(p => p + 1)} className="p-3 bg-white rounded-2xl shadow-sm border border-gray-100 disabled:opacity-30">➡️</button>
                </div>
            </div>
            </>
        )}
        {leads.length === 0 && !loading && (
          <div className="text-center py-20 bg-white rounded-3xl border border-dashed border-gray-200">
             <p className="text-gray-400 font-bold">No web inquiries assigned to you yet.</p>
          </div>
        )}
      </div>
    </div>
  );
}