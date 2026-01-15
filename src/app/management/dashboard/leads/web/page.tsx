"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase"; 

// পেজিনেশন কনফিগারেশন: প্রতি পেজে ২০টি ডাটা দেখাবে
const ITEMS_PER_PAGE = 20;

export default function WebLeadsPage() {
  const [leads, setLeads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [searchTerm, setSearchTerm] = useState(""); // সার্চ স্টেট

  // পেজিনেশন স্টেট
  const [page, setPage] = useState(0); 
  const [totalCount, setTotalCount] = useState(0);

  // === ১. ডাটাবেস থেকে লিড লোড করা (পেজিনেশন সহ) ===
  const fetchLeads = async () => {
    setLoading(true);
    
    const sessionUser = JSON.parse(localStorage.getItem("currentUser") || "{}");
    setCurrentUser(sessionUser);

    // পেজিনেশন রেঞ্জ ক্যালকুলেশন
    const from = page * ITEMS_PER_PAGE;
    const to = from + ITEMS_PER_PAGE - 1;

    // Supabase Query with Pagination
    const { data, count, error } = await supabase
      .from('leads')
      .select('*', { count: 'exact' }) // মোট ডাটা কাউন্ট পাওয়ার জন্য
      .eq('source', 'web') 
      .order('created_at', { ascending: false })
      .range(from, to); // রেঞ্জ সেট করা হলো

    if (error) {
      console.error("Error fetching web leads:", error.message);
    } else {
      setLeads(data || []);
      setTotalCount(count || 0);
    }
    setLoading(false);
  };

  // পেজ পরিবর্তন হলে ডাটা লোড হবে
  useEffect(() => {
    fetchLeads();
  }, [page]); 

  // ২. স্ট্যাটাস পরিবর্তন হ্যান্ডলার
  const handleStatusChange = async (id: number, newStatus: string) => {
    // অপটিমিস্টিক UI আপডেট (তাত্ক্ষণিক পরিবর্তনের জন্য)
    setLeads(prev => prev.map(lead => lead.id === id ? { ...lead, status: newStatus } : lead));

    const { error } = await supabase
      .from('leads')
      .update({ status: newStatus })
      .eq('id', id);

    if (error) {
      alert("Update failed: " + error.message);
      fetchLeads(); // ফেইল হলে আগের ডাটা আনবে
    }
  };

  // ৩. ফোন নাম্বার ক্লিন করা
  const cleanPhone = (phone: string) => phone.replace(/[^\d+]/g, "");

  // ৪. স্ট্যাটাস কালার হেল্পার
  const getStatusColor = (status: string) => {
    switch (status) {
      case "New": return "bg-blue-100 text-blue-700 border-blue-200";
      case "Contacted": return "bg-yellow-100 text-yellow-700 border-yellow-200";
      case "Interested": return "bg-green-100 text-green-700 border-green-200";
      case "Not Interested": return "bg-red-100 text-red-700 border-red-200";
      default: return "bg-gray-100 text-gray-700 border-gray-200";
    }
  };

  // ৫. ফিল্টারিং লজিক (বর্তমান পেজের ডাটার উপর সার্চ কাজ করবে)
  const filteredLeads = leads.filter(item => 
    item.name?.toLowerCase().includes(searchTerm.toLowerCase()) || 
    item.mobile?.includes(searchTerm) ||
    item.trade?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (!currentUser) return null;

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-20 font-sans">
      
      {/* Header Section */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-20 px-4 py-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
            <div className="w-full md:w-auto">
                <p className="text-gray-400 text-[10px] uppercase font-bold tracking-widest mb-1">Dashboard / Leads</p>
                <h1 className="text-xl md:text-2xl font-bold text-gray-800">
                    Web Inquiries <span className="text-blue-600 text-sm align-top bg-blue-50 px-2 py-0.5 rounded-full ml-1">{totalCount}</span>
                </h1>
            </div>
            
            <div className="flex w-full md:w-auto gap-3">
                <div className="relative w-full md:w-64">
                    <span className="absolute left-3 top-2.5 text-gray-400">🔍</span>
                    <input 
                        type="text" 
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Search Name, Phone..." 
                        className="w-full border bg-gray-50 pl-10 pr-4 py-2 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 transition" 
                    />
                </div>
                <button onClick={fetchLeads} className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-bold hover:bg-blue-700 transition shadow-sm whitespace-nowrap flex items-center gap-2">
                    🔄 <span className="hidden sm:inline">Refresh</span>
                </button>
            </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto w-full px-4 mt-6">
        
        {/* Loading State */}
        {loading && <div className="text-center py-20 text-gray-500 animate-pulse">Loading Web Leads...</div>}

        {/* === Desktop Table View (Hidden on Mobile) === */}
        {!loading && (
            <div className="hidden md:block bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm text-gray-600 whitespace-nowrap">
                        <thead className="bg-gray-50 text-gray-800 font-bold border-b text-xs uppercase">
                            <tr>
                                <th className="px-6 py-4 w-12 text-center">SL</th>
                                <th className="px-6 py-4">Date</th>
                                <th className="px-6 py-4">Client Details</th>
                                <th className="px-6 py-4">Requirement</th>
                                <th className="px-6 py-4">Location</th>
                                <th className="px-6 py-4 text-center">Status</th>
                                <th className="px-6 py-4 text-center">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {filteredLeads.map((item, index) => (
                                <tr key={item.id} className="hover:bg-blue-50 transition group">
                                    <td className="px-6 py-4 text-center text-gray-400 font-bold">
                                      {(page * ITEMS_PER_PAGE) + index + 1}
                                    </td>
                                    <td className="px-6 py-4 text-xs text-gray-500">
                                        {new Date(item.created_at).toLocaleDateString()}
                                        <br/>
                                        <span className="text-[10px] text-gray-400">{new Date(item.created_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</span>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex flex-col">
                                            <span className="font-bold text-gray-800 uppercase">{item.name}</span>
                                            <span className="font-mono text-xs text-blue-600 font-bold tracking-wide">{item.mobile}</span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex flex-col">
                                            <span className="font-bold text-gray-700">{item.trade}</span>
                                            <span className="text-xs text-gray-500 bg-gray-100 px-1 rounded w-fit">{item.country}</span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-gray-600 max-w-[150px] truncate" title={item.city}>
                                        {item.city || "N/A"}
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        <select 
                                            value={item.status || "New"} 
                                            onChange={(e) => handleStatusChange(item.id, e.target.value)}
                                            className={`px-3 py-1 rounded-full text-[10px] font-bold cursor-pointer outline-none appearance-none text-center border ${getStatusColor(item.status || "New")}`}
                                        >
                                            <option value="New">New</option>
                                            <option value="Contacted">Contacted</option>
                                            <option value="Interested">Interested</option>
                                            <option value="Not Interested">Not Interested</option>
                                        </select>
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        <div className="flex justify-center gap-2">
                                            <a href={`tel:${cleanPhone(item.mobile)}`} className="p-2 bg-green-50 text-green-600 rounded-lg hover:bg-green-600 hover:text-white transition" title="Call Now">
                                                📞
                                            </a>
                                            <a href={`https://wa.me/${cleanPhone(item.mobile)}`} target="_blank" className="p-2 bg-green-50 text-green-600 rounded-lg hover:bg-green-600 hover:text-white transition" title="WhatsApp">
                                                💬
                                            </a>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            {filteredLeads.length === 0 && (
                                <tr><td colSpan={7} className="text-center py-10 text-gray-400">No data found matching your search.</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {/* === Pagination Controls (Desktop) === */}
                <div className="flex justify-between items-center bg-gray-50 p-4 border-t border-gray-200">
                    <span className="text-xs text-gray-500 font-bold">
                        Showing {(page * ITEMS_PER_PAGE) + 1} to {Math.min((page + 1) * ITEMS_PER_PAGE, totalCount)} of {totalCount} entries
                    </span>
                    <div className="flex gap-2">
                        <button
                            disabled={page === 0}
                            onClick={() => setPage(prev => Math.max(0, prev - 1))}
                            className={`px-4 py-2 rounded text-xs font-bold transition ${page === 0 ? "bg-gray-200 text-gray-400 cursor-not-allowed" : "bg-white border border-gray-300 text-gray-700 hover:bg-gray-100 shadow-sm"}`}
                        >
                            ⬅ Previous
                        </button>
                        <button
                            disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount}
                            onClick={() => setPage(prev => prev + 1)}
                            className={`px-4 py-2 rounded text-xs font-bold transition ${ (page + 1) * ITEMS_PER_PAGE >= totalCount ? "bg-gray-200 text-gray-400 cursor-not-allowed" : "bg-blue-600 text-white hover:bg-blue-700 shadow-md"}`}
                        >
                            Next ➡
                        </button>
                    </div>
                </div>
            </div>
        )}

        {/* === Mobile Card View (Visible on Mobile) === */}
        <div className="md:hidden space-y-4">
            {filteredLeads.map((item) => (
                <div key={item.id} className="bg-white rounded-xl p-5 shadow-sm border border-gray-200 relative">
                    <div className="flex justify-between items-start mb-3 border-b pb-2">
                        <div>
                            <span className="text-[10px] text-gray-400 font-mono">{new Date(item.created_at).toLocaleDateString()}</span>
                            <h3 className="font-bold text-gray-800 text-lg uppercase">{item.name}</h3>
                        </div>
                         <select 
                            value={item.status || "New"} 
                            onChange={(e) => handleStatusChange(item.id, e.target.value)}
                            className={`px-2 py-1 rounded text-[10px] font-bold outline-none border ${getStatusColor(item.status || "New")}`}
                        >
                            <option value="New">New</option>
                            <option value="Contacted">Contacted</option>
                            <option value="Interested">Interested</option>
                            <option value="Not Interested">Not Interested</option>
                        </select>
                    </div>

                    <div className="grid grid-cols-2 gap-3 mb-4">
                        <div className="bg-gray-50 p-2 rounded-lg">
                            <p className="text-[10px] text-gray-400 uppercase font-bold">Mobile</p>
                            <a href={`tel:${cleanPhone(item.mobile)}`} className="text-blue-600 font-mono font-bold text-sm block">{item.mobile}</a>
                        </div>
                        <div className="bg-gray-50 p-2 rounded-lg">
                            <p className="text-[10px] text-gray-400 uppercase font-bold">Trade</p>
                            <p className="text-gray-700 font-bold text-sm truncate">{item.trade}</p>
                        </div>
                        <div className="bg-gray-50 p-2 rounded-lg">
                            <p className="text-[10px] text-gray-400 uppercase font-bold">Country</p>
                            <p className="text-gray-700 font-bold text-sm">{item.country}</p>
                        </div>
                         <div className="bg-gray-50 p-2 rounded-lg">
                            <p className="text-[10px] text-gray-400 uppercase font-bold">City</p>
                            <p className="text-gray-700 font-bold text-sm truncate">{item.city || "-"}</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <a href={`tel:${cleanPhone(item.mobile)}`} className="bg-blue-600 text-white py-2 rounded-lg text-center text-sm font-bold shadow hover:bg-blue-700 flex justify-center items-center gap-2">
                           📞 Call Now
                        </a>
                        <a href={`https://wa.me/${cleanPhone(item.mobile)}`} target="_blank" className="bg-[#25D366] text-white py-2 rounded-lg text-center text-sm font-bold shadow hover:bg-green-600 flex justify-center items-center gap-2">
                           💬 WhatsApp
                        </a>
                    </div>
                </div>
            ))}
             {filteredLeads.length === 0 && !loading && (
                <div className="text-center py-10 text-gray-400">No leads found.</div>
            )}
            
            {/* === Pagination Controls (Mobile) === */}
            <div className="flex justify-between items-center bg-gray-50 p-4 rounded-xl mt-4">
                <button
                    disabled={page === 0}
                    onClick={() => setPage(prev => Math.max(0, prev - 1))}
                    className={`px-3 py-2 rounded text-xs font-bold ${page === 0 ? "bg-gray-200 text-gray-400" : "bg-white border text-gray-700"}`}
                >
                    ⬅ Prev
                </button>
                <span className="text-xs font-bold text-gray-500">Page {page + 1}</span>
                <button
                    disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount}
                    onClick={() => setPage(prev => prev + 1)}
                    className={`px-3 py-2 rounded text-xs font-bold ${ (page + 1) * ITEMS_PER_PAGE >= totalCount ? "bg-gray-200 text-gray-400" : "bg-blue-600 text-white"}`}
                >
                    Next ➡
                </button>
            </div>
        </div>
      </div>

    </div>
  );
}