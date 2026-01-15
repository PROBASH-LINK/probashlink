"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase"; 

const ITEMS_PER_PAGE = 20;

export default function OthersLeadsPage() {
  const router = useRouter();
  const [leads, setLeads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [page, setPage] = useState(0); 
  const [totalCount, setTotalCount] = useState(0);

  // ১. সেশন চেক করা
  useEffect(() => {
    const session = localStorage.getItem("currentUser");
    if (!session) {
      router.replace("/management/login");
      return;
    }
    setCurrentUser(JSON.parse(session));
  }, [router]);

  // ২. সুপার ফাস্ট ডাটা ফেচিং (Distribution লজিকসহ)
  const fetchLeads = useCallback(async () => {
    if (!currentUser) return;

    setLoading(true);
    const from = page * ITEMS_PER_PAGE;
    const to = from + ITEMS_PER_PAGE - 1;

    // সোর্স 'manual' (এডমিন থেকে এসাইন করা লিড)
    let query = supabase
      .from('leads')
      .select('id, created_at, name, mobile, trade, country, status, staff_ref', { count: 'estimated' })
      .eq('source', 'manual');

    // ডিস্ট্রিবিউশন লজিক: এডমিন সব দেখবে, স্টাফ শুধু নিজের লিড দেখবে
    if (currentUser.role !== "Admin" && currentUser.role !== "HR") {
        query = query.eq('staff_ref', currentUser.name);
    }

    // সার্চ লজিক
    if (searchTerm) {
        query = query.or(`name.ilike.%${searchTerm}%,mobile.ilike.%${searchTerm}%`);
    }

    const { data, count, error } = await query
      .order('created_at', { ascending: false })
      .range(from, to);

    if (!error) {
      setLeads(data || []);
      setTotalCount(count || 0);
    }
    setLoading(false);
  }, [page, searchTerm, currentUser]);

  // Debounced Search
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchLeads();
    }, 400);
    return () => clearTimeout(timer);
  }, [fetchLeads]);

  const cleanPhone = (phone: string) => phone?.replace(/[^\d+]/g, "") || "";

  if (!currentUser) return null;

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-20 font-sans">
      
      {/* Header Section */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-20 px-4 py-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
            <div>
                <p className="text-gray-400 text-[10px] font-bold uppercase tracking-widest leading-none mb-1">Lead Management</p>
                <div className="flex items-center gap-2">
                    <h1 className="text-xl font-extrabold text-gray-800 tracking-tight">Manual Leads</h1>
                    <span className="bg-yellow-100 text-yellow-700 px-2 py-0.5 rounded-lg text-xs font-black border border-yellow-200">
                        {totalCount}
                    </span>
                </div>
            </div>
            
            <div className="flex w-full md:w-auto gap-3">
                <input 
                    type="text" 
                    value={searchTerm}
                    onChange={(e) => {setSearchTerm(e.target.value); setPage(0);}}
                    placeholder="Search Client or Phone..." 
                    className="flex-1 md:w-64 border bg-gray-50 px-4 py-2 rounded-xl text-sm outline-none focus:ring-2 focus:ring-yellow-500 shadow-sm transition-all" 
                />
                <button onClick={fetchLeads} className="bg-gray-800 text-white p-2.5 rounded-xl hover:bg-black transition active:scale-95 shadow-lg">
                    🔄
                </button>
            </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto w-full px-4 mt-6">
        
        {loading && leads.length === 0 ? (
             <div className="text-center py-20 text-gray-400 font-bold animate-pulse uppercase tracking-widest">Optimizing Data...</div>
        ) : (
            <>
            {/* Desktop View */}
            <div className="hidden md:block bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm whitespace-nowrap">
                        <thead className="bg-gray-50 text-gray-400 font-bold border-b text-[10px] uppercase">
                            <tr>
                                <th className="px-6 py-4 w-10">SL</th>
                                <th className="px-6 py-4">Client Name</th>
                                <th className="px-6 py-4">Phone Number</th>
                                <th className="px-6 py-4">Trade Info</th>
                                {currentUser.role === "Admin" && <th className="px-6 py-4 text-center">Assigned To</th>}
                                <th className="px-6 py-4 text-center">Status</th>
                                <th className="px-6 py-4 text-center">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {leads.map((item, index) => (
                                <tr key={item.id} className="hover:bg-yellow-50/30 transition-all group">
                                    <td className="px-6 py-4 text-gray-300 font-mono font-bold text-center">{(page * ITEMS_PER_PAGE) + index + 1}</td>
                                    <td className="px-6 py-4 font-extrabold text-gray-800 uppercase tracking-tight">{item.name}</td>
                                    <td className="px-6 py-4 font-mono text-blue-600 font-bold tracking-wide">{item.mobile}</td>
                                    <td className="px-6 py-4">
                                        <div className="flex flex-col">
                                            <span className="font-bold text-gray-700 text-xs">{item.trade || "N/A"}</span>
                                            <span className="text-[10px] text-gray-400 font-bold uppercase">{item.country}</span>
                                        </div>
                                    </td>
                                    {currentUser.role === "Admin" && (
                                        <td className="px-6 py-4 text-center">
                                            <span className="bg-purple-50 text-purple-700 px-2 py-1 rounded text-[10px] font-bold border border-purple-100">{item.staff_ref}</span>
                                        </td>
                                    )}
                                    <td className="px-6 py-4 text-center">
                                        <span className="bg-gray-100 text-gray-600 px-3 py-1 rounded-full text-[10px] font-black border uppercase tracking-widest">{item.status}</span>
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        <div className="flex justify-center gap-2">
                                            <a href={`tel:${cleanPhone(item.mobile)}`} className="w-8 h-8 flex items-center justify-center bg-green-50 text-green-600 rounded-full hover:bg-green-100 shadow-sm transition-all">📞</a>
                                            <a href={`https://wa.me/${cleanPhone(item.mobile)}`} target="_blank" className="w-8 h-8 flex items-center justify-center bg-emerald-50 text-emerald-600 rounded-full hover:bg-emerald-100 shadow-sm transition-all">💬</a>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <div className="flex justify-between items-center bg-gray-50/50 p-4 border-t border-gray-100">
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest text-[10px]">Showing {leads.length} of {totalCount}</span>
                    <div className="flex gap-2">
                        <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="px-4 py-1.5 bg-white border border-gray-200 rounded-xl text-xs font-bold shadow-sm disabled:opacity-30 transition-all active:scale-95">Prev</button>
                        <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage(p => p + 1)} className="px-4 py-1.5 bg-blue-600 text-white rounded-xl text-xs font-bold shadow-md disabled:opacity-30 transition-all active:scale-95">Next</button>
                    </div>
                </div>
            </div>

            {/* Mobile Card View */}
            <div className="md:hidden space-y-4">
                {leads.map((item) => (
                    <div key={item.id} className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100 relative animate-in fade-in slide-in-from-bottom-2">
                        <div className="flex justify-between items-start mb-3 border-b border-dashed border-gray-100 pb-2">
                            <div>
                                <h3 className="font-black text-gray-800 uppercase text-base leading-tight tracking-tight">{item.name}</h3>
                                <p className="text-blue-600 font-mono font-bold text-[11px] mt-1">{item.mobile}</p>
                            </div>
                            <span className="bg-yellow-50 text-yellow-700 px-2 py-0.5 rounded text-[10px] font-black uppercase border border-yellow-100">Manual</span>
                        </div>
                        <div className="mb-4">
                            <p className="text-gray-400 text-[9px] uppercase font-bold mb-1">Requirement & Reference</p>
                            <div className="flex justify-between text-[11px] font-bold text-gray-700">
                                <span>{item.trade} ({item.country})</span>
                                <span className="text-purple-600">Assigned: {item.staff_ref}</span>
                            </div>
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
      </div>
    </div>
  );
}