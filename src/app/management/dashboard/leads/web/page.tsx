"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase"; // Supabase কানেকশন ইম্পোর্ট

export default function WebLeadsPage() {
  const [leads, setLeads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<any>(null);

  // === ১. ডাটাবেস থেকে লিড লোড করা (সোর্স: web) ===
  const fetchLeads = async () => {
    setLoading(true);
    
    // কারেন্ট ইউজার সেশন চেক
    const sessionUser = JSON.parse(localStorage.getItem("currentUser") || "{}");
    setCurrentUser(sessionUser);

    // Supabase থেকে শুধুমাত্র 'web' সোর্সের লিড আনা হচ্ছে
    // (যা বিভিন্ন দেশের বা জবের পেজের পপআপ থেকে আসে)
    const { data, error } = await supabase
      .from('leads')
      .select('*')
      .eq('source', 'web') 
      .order('created_at', { ascending: false });

    if (error) {
      console.error("Error fetching web leads:", error.message);
    } else {
      setLeads(data || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchLeads();
  }, []);

  // ২. স্ট্যাটাস পরিবর্তন হ্যান্ডলার
  const handleStatusChange = async (id: number, newStatus: string) => {
    const { error } = await supabase
      .from('leads')
      .update({ status: newStatus })
      .eq('id', id);

    if (error) {
      alert("Update failed: " + error.message);
    } else {
      fetchLeads(); // ডাটা রিফ্রেশ
    }
  };

  // ৩. ফোন নাম্বার ক্লিন করা
  const cleanPhone = (phone: string) => phone.replace(/[^\d+]/g, "");

  if (!currentUser) return null;

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 font-sans">
      
      {/* হেডার সেকশন */}
      <div className="mb-6 flex flex-col md:flex-row justify-between items-center px-4 pt-6 gap-4">
        <div className="text-center md:text-left">
          <p className="text-gray-500 text-xs mb-1 uppercase tracking-widest font-bold">Dashboard / LEAD / WEB LEAD</p>
          <h1 className="text-2xl font-bold text-gray-800">Trade Specific Leads ({leads.length})</h1>
        </div>
        <button 
          onClick={fetchLeads} 
          className="bg-blue-600 text-white px-6 py-2 rounded-full text-sm font-bold hover:bg-blue-700 transition flex items-center gap-2 shadow-lg"
        >
          🔄 Refresh Data
        </button>
      </div>

      {/* ডাটা টেবিল */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-x-auto mx-4 mb-20">
        {loading ? (
          <div className="p-20 text-center text-gray-400 animate-pulse font-medium">Fetching web leads from database...</div>
        ) : (
          <table className="w-full text-left text-sm text-gray-600 whitespace-nowrap">
            <thead className="bg-blue-600 text-white uppercase font-bold text-xs">
              <tr>
                <th className="px-6 py-4 text-center w-10">SL</th>
                <th className="px-6 py-4">Date</th>
                <th className="px-6 py-4">Client Name</th>
                <th className="px-6 py-4 text-center">Mobile No</th>
                <th className="px-4 py-4">Address</th>
                <th className="px-4 py-4">Interest (Country)</th>
                <th className="px-4 py-4">Trade (Job)</th>
                <th className="px-6 py-4 text-center">Status</th>
                <th className="px-6 py-4 text-center">Call</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {leads.length > 0 ? (
                leads.map((item, index) => (
                  <tr key={item.id} className="hover:bg-blue-50 transition text-xs">
                    <td className="px-6 py-4 font-bold text-center text-gray-400">{index + 1}</td>
                    <td className="px-6 py-4 text-gray-500">
                        {new Date(item.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 font-bold text-gray-900 uppercase">{item.name}</td>
                    <td className="px-6 py-4 font-mono text-blue-600 text-center">{item.mobile}</td>
                    <td className="px-4 py-4 truncate max-w-[150px]" title={item.city}>{item.city || "N/A"}</td>
                    <td className="px-4 py-4 font-semibold text-gray-700">{item.country}</td>
                    <td className="px-4 py-4 font-semibold text-gray-700">{item.trade}</td>
                    
                    {/* স্ট্যাটাস ড্রপডাউন */}
                    <td className="px-6 py-4 text-center">
                        <select 
                          value={item.status || "New"} 
                          onChange={(e) => handleStatusChange(item.id, e.target.value)}
                          className="border px-2 py-1 rounded text-[10px] font-bold cursor-pointer outline-none bg-yellow-50 text-yellow-700"
                        >
                          <option value="New">New</option>
                          <option value="Contacted">Contacted</option>
                          <option value="Interested">Interested</option>
                          <option value="Not Interested">Not Interested</option>
                        </select>
                    </td>

                    {/* কল বাটন */}
                    <td className="px-6 py-4 text-center">
                      <a 
                        href={`tel:${cleanPhone(item.mobile)}`} 
                        className="bg-green-100 text-green-600 p-2 rounded-full hover:bg-green-600 hover:text-white transition inline-block shadow-sm"
                      >
                        📞
                      </a>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={9} className="text-center py-20 text-gray-400">
                    No leads found from the website popups.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {/* ফুটার নোট */}
      <div className="bg-white border-t p-4 text-center text-[10px] text-gray-400 fixed bottom-0 w-full lg:w-[calc(100%-16rem)] lg:ml-64">
        WEB LEAD MANAGEMENT | AL ISLAH INT.
      </div>

    </div>
  );
}