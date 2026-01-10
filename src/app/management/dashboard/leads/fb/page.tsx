"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase"; // Supabase কানেকশন

export default function FBLeadsPage() {
  const [leads, setLeads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentTime, setCurrentTime] = useState(Date.now());
  const [currentUser, setCurrentUser] = useState<any>(null);

  // ১. লাইভ টাইমার আপডেটার (কাউন্টডাউন লাইভ রাখার জন্য)
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // ২. ডাটাবেস থেকে ডাটা লোড করা
  const fetchLeadsFromDB = async () => {
    setLoading(true);
    
    // কারেন্ট ইউজার সেশন চেক
    const sessionUser = JSON.parse(localStorage.getItem("currentUser") || "{}");
    setCurrentUser(sessionUser);

    // Supabase থেকে শুধুমাত্র 'apply' পেজের লিড আনা হচ্ছে
    const { data, error } = await supabase
      .from('leads')
      .select('*')
      .eq('source', 'apply') // শুধুমাত্র /apply পেজের ডাটা
      .order('created_at', { ascending: false });

    if (error) {
      console.error("Error fetching leads:", error.message);
    } else {
      setLeads(data || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchLeadsFromDB();
  }, []);

  // ৩. ১০ মিনিটের টাইম লেফট ক্যালকুলেশন লজিক
  const getTimeLeft = (createdAt: string) => {
    const start = new Date(createdAt).getTime();
    const expiryDate = start + 10 * 60 * 1000; // ১০ মিনিট যোগ
    const diff = expiryDate - currentTime;

    if (diff <= 0) return "Expired";

    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((diff % (1000 * 60)) / 1000);

    return `${minutes}m ${seconds}s`;
  };

  // ৪. স্ট্যাটাস পরিবর্তন হ্যান্ডলার (সরাসরি ডাটাবেসে আপডেট হবে)
  const handleStatusChange = async (id: number, newStatus: string) => {
    const { error } = await supabase
      .from('leads')
      .update({ status: newStatus })
      .eq('id', id);

    if (error) {
      alert("Status update failed: " + error.message);
    } else {
      fetchLeadsFromDB(); // ডাটা রিফ্রেশ
    }
  };

  // ৫. ফোন নাম্বার ক্লিন করা
  const cleanPhone = (phone: string) => phone.replace(/[^\d+]/g, "");

  if (!currentUser) return null;

  // === ৬. ফিল্টারিং লজিক (আপনার ১০ মিনিটের রিকোয়ারমেন্ট অনুযায়ী) ===
  const displayLeads = leads.filter((lead) => {
    // এডমিন সব লিড সবসময় দেখতে পাবে
    if (currentUser.role === "Admin") return true; 

    const timeLeft = getTimeLeft(lead.created_at);
    
    // যদি ১০ মিনিট পার হয়ে যায় (Expired) এবং স্ট্যাটাস "Interested" না হয়, তবে স্টাফের জন্য হাইড
    if (timeLeft === "Expired" && lead.status !== "Interested") return false;

    // ডিফল্টভাবে স্টাফ শুধু তার নিজের লিড দেখবে (যদি অটো ডিস্ট্রিবিউশন কলাম থাকে)
    // বর্তমানে সব স্টাফকে সব লিড দেখানোর লজিক রাখা হলো (টাইমার অনুযায়ী হাইড হবে)
    return true;
  });

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 font-sans">
      
      {/* হেডার সেকশন */}
      <div className="mb-6 flex flex-col md:flex-row justify-between items-center px-4 pt-6 gap-4">
        <div className="text-center md:text-left">
          <p className="text-gray-500 text-xs mb-1 uppercase tracking-widest font-bold">Dashboard / LEAD / FB LEAD</p>
          <h1 className="text-2xl font-bold text-gray-800">Apply Page Leads (Cloud)</h1>
        </div>
        <button 
          onClick={fetchLeadsFromDB} 
          className="bg-blue-600 text-white px-6 py-2 rounded-full text-sm font-bold hover:bg-blue-700 transition flex items-center gap-2 shadow-lg shadow-blue-100"
        >
          🔄 Refresh Leads
        </button>
      </div>

      {/* কন্টেন্ট টেবিল */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-x-auto mx-4 mb-20">
        {loading ? (
          <div className="p-20 text-center text-gray-400">Loading leads from Database...</div>
        ) : (
          <table className="w-full text-left text-sm text-gray-600 whitespace-nowrap">
            <thead className="bg-blue-600 text-white uppercase font-bold text-xs">
              <tr>
                <th className="px-6 py-4 text-center w-10">SL</th>
                <th className="px-6 py-4 text-center">Time Left (10m)</th>
                <th className="px-6 py-4">Applicant Name</th>
                <th className="px-6 py-4 text-center">Mobile No</th>
                <th className="px-6 py-4">City</th>
                <th className="px-6 py-4 text-center">Status</th>
                <th className="px-6 py-4 text-center">Call</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {displayLeads.length > 0 ? (
                displayLeads.map((item, index) => {
                  const timeLeft = getTimeLeft(item.created_at);
                  const status = item.status || "New";

                  return (
                    <tr key={item.id} className="hover:bg-blue-50 transition text-xs">
                      <td className="px-6 py-4 font-bold text-center text-gray-400">{index + 1}</td>
                      
                      {/* কাউন্টডাউন টাইমার কলাম */}
                      <td className={`px-6 py-4 text-center font-mono font-bold ${timeLeft === "Expired" ? "text-gray-400" : "text-red-600 animate-pulse"}`}>
                        {timeLeft === "Expired" ? "Saved" : timeLeft}
                      </td>

                      <td className="px-6 py-4 font-bold text-gray-900 uppercase">{item.name}</td>
                      <td className="px-6 py-4 font-mono text-blue-600 text-center">{item.mobile}</td>
                      <td className="px-6 py-4">{item.city || "N/A"}</td>
                      
                      {/* স্ট্যাটাস ড্রপডাউন */}
                      <td className="px-6 py-4 text-center">
                        <select 
                          value={status} 
                          onChange={(e) => handleStatusChange(item.id, e.target.value)}
                          className={`border px-3 py-1.5 rounded text-[11px] font-bold cursor-pointer outline-none transition-colors
                            ${status === 'Interested' ? 'bg-green-100 text-green-700' : 
                              status === 'Contacted' ? 'bg-blue-100 text-blue-700' : 
                              status === 'Not Interested' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'}`}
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
                          className="bg-green-100 text-green-600 p-2.5 rounded-full hover:bg-green-600 hover:text-white transition inline-block shadow-sm"
                        >
                          📞
                        </a>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="text-center py-20 text-gray-400">
                    No active leads found. New applications will appear here.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      <div className="bg-white border-t p-4 text-center text-[10px] text-gray-400 fixed bottom-0 w-full lg:w-[calc(100%-16rem)] lg:ml-64">
        AL ISLAH LEAD SYSTEM | DATABASE: SUPABASE CLOUD
      </div>

    </div>
  );
}