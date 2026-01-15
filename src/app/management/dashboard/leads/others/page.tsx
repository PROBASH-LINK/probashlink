"use client";

import { useState, useEffect } from "react";

export default function OthersLeadsPage() {
  // === স্টেটস ===
  const [assignedLeads, setAssignedLeads] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);

  // === Pagination State ===
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 20;

  // === ডাটা লোড করা ===
  const fetchLeads = () => {
    setLoading(true);
    const user = JSON.parse(localStorage.getItem("currentUser") || "{}");
    setCurrentUser(user);
    
    // এডমিন থেকে এসাইন করা লিড লোড করা (localStorage)
    const allAssigned = JSON.parse(localStorage.getItem("manualAssignedLeads") || "[]");
    
    // শুধু নিজের লিড ফিল্টার করা
    const myAssigned = allAssigned.filter((l: any) => l.assignedTo === user.username);
    
    setAssignedLeads(myAssigned.reverse()); // নতুন লিড সবার উপরে দেখাবে
    setLoading(false);
  };

  useEffect(() => {
    fetchLeads();
  }, []);

  // সার্চ টার্ম পাল্টালে পেজ ১ এ ফেরত যাবে
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm]);

  // ফোন নাম্বার ক্লিন করা (লিংকের জন্য)
  const cleanPhone = (phone: string) => phone ? phone.replace(/[^\d+]/g, "") : "";

  // === ফিল্টারিং লজিক ===
  const filteredLeads = assignedLeads.filter(lead => 
    (lead.full_name && lead.full_name.toLowerCase().includes(searchTerm.toLowerCase())) ||
    (lead.phone_number && lead.phone_number.includes(searchTerm))
  );

  // === Pagination Logic ===
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentLeads = filteredLeads.slice(indexOfFirstItem, indexOfLastItem);
  const totalPages = Math.ceil(filteredLeads.length / itemsPerPage);

  const handleNextPage = () => {
    if (currentPage < totalPages) setCurrentPage(prev => prev + 1);
  };

  const handlePrevPage = () => {
    if (currentPage > 1) setCurrentPage(prev => prev - 1);
  };

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-20 font-sans">
        
      {/* === হেডার সেকশন === */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-20 px-4 py-4 mb-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
            <div className="w-full md:w-auto">
                <p className="text-gray-400 text-[10px] uppercase font-bold tracking-widest mb-1">Dashboard / Leads</p>
                <h1 className="text-xl md:text-2xl font-bold text-gray-800">
                    Assigned by Admin <span className="bg-yellow-100 text-yellow-700 px-2 py-0.5 rounded-full text-xs align-middle ml-2">{filteredLeads.length}</span>
                </h1>
            </div>
            
            <div className="flex flex-col sm:flex-row w-full md:w-auto gap-3">
                {/* সার্চ বার */}
                <div className="relative w-full sm:w-64">
                    <span className="absolute left-3 top-2.5 text-gray-400">🔍</span>
                    <input 
                        type="text" 
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Search Name or Phone..." 
                        className="w-full border bg-gray-50 pl-10 pr-4 py-2 rounded-lg text-sm outline-none focus:ring-2 focus:ring-yellow-500 transition" 
                    />
                </div>
                
                {/* রিফ্রেশ বাটন */}
                <button 
                    onClick={fetchLeads} 
                    className="bg-gray-800 text-white px-4 py-2 rounded-lg text-sm font-bold hover:bg-black transition flex items-center justify-center gap-2 shadow whitespace-nowrap"
                >
                    🔄 <span className="hidden sm:inline">Refresh</span>
                </button>
            </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto w-full px-4">
        
        {/* লোডিং স্টেট */}
        {loading && <div className="text-center py-20 text-gray-500 animate-pulse">Loading assigned leads...</div>}

        {/* === ডেস্কটপ টেবিল ভিউ === */}
        {!loading && (
            <div className="hidden md:block bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm text-gray-600 whitespace-nowrap">
                        <thead className="bg-yellow-50 text-yellow-800 font-bold border-b text-xs uppercase">
                            <tr>
                                <th className="px-6 py-4 w-10 text-center">SL</th>
                                <th className="px-6 py-4">Client Name</th>
                                <th className="px-6 py-4">Phone Number</th>
                                <th className="px-6 py-4 text-center">Status</th>
                                <th className="px-6 py-4 text-center">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {/* filteredLeads এর বদলে currentLeads ব্যবহার করা হয়েছে */}
                            {currentLeads.map((lead, index) => (
                                <tr key={index} className="hover:bg-yellow-50/50 transition group">
                                    {/* SL গণনা ঠিক রাখার জন্য logic */}
                                    <td className="px-6 py-4 font-bold text-center text-gray-400">
                                        {indexOfFirstItem + index + 1}
                                    </td>
                                    <td className="px-6 py-4 font-bold text-gray-800 uppercase">
                                        {lead.full_name || "Unknown Name"}
                                    </td>
                                    <td className="px-6 py-4 font-mono text-blue-600 font-bold">
                                        {lead.phone_number || "N/A"}
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        <span className="bg-gray-100 text-gray-600 px-3 py-1 rounded-full text-[10px] font-bold border">
                                            Assigned
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        <div className="flex justify-center gap-2">
                                            <a href={`tel:${cleanPhone(lead.phone_number)}`} className="p-2 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-600 hover:text-white transition shadow-sm" title="Call">
                                                📞
                                            </a>
                                            <a href={`https://wa.me/${cleanPhone(lead.phone_number)}`} target="_blank" className="p-2 bg-green-50 text-green-600 rounded-lg hover:bg-green-600 hover:text-white transition shadow-sm" title="WhatsApp">
                                                💬
                                            </a>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            {filteredLeads.length === 0 && (
                                <tr><td colSpan={5} className="text-center py-10 text-gray-400">No assigned leads found.</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        )}

        {/* === মোবাইল কার্ড ভিউ === */}
        <div className="md:hidden flex flex-col gap-4 mb-8">
             {/* filteredLeads এর বদলে currentLeads ব্যবহার করা হয়েছে */}
            {currentLeads.map((lead, index) => (
                <div key={index} className="bg-white p-5 rounded-2xl shadow-sm border border-gray-200 relative">
                    <div className="flex justify-between items-start mb-3 border-b pb-2">
                        <h3 className="font-bold text-gray-800 text-lg uppercase">{lead.full_name || "Unknown"}</h3>
                        <span className="bg-yellow-100 text-yellow-800 px-2 py-1 rounded text-[10px] font-bold">Manual</span>
                    </div>

                    <div className="mb-4 text-xs">
                        <div className="bg-gray-50 p-3 rounded-lg flex justify-between items-center">
                            <span className="text-gray-400 font-bold uppercase">Phone</span>
                            <a href={`tel:${cleanPhone(lead.phone_number)}`} className="font-mono font-bold text-blue-600 text-sm">
                                {lead.phone_number || "N/A"}
                            </a>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <a href={`tel:${cleanPhone(lead.phone_number)}`} className="bg-blue-50 text-blue-700 py-2.5 rounded-xl text-center text-sm font-bold shadow-sm hover:bg-blue-100 flex justify-center items-center gap-2 transition">
                           📞 Call
                        </a>
                        <a href={`https://wa.me/${cleanPhone(lead.phone_number)}`} target="_blank" className="bg-green-50 text-green-700 py-2.5 rounded-xl text-center text-sm font-bold shadow-sm hover:bg-green-100 flex justify-center items-center gap-2 transition">
                           💬 WhatsApp
                        </a>
                    </div>
                </div>
            ))}
            {filteredLeads.length === 0 && !loading && (
                <div className="text-center py-10 text-gray-400">No leads found.</div>
            )}
        </div>

        {/* === Pagination Controls (New) === */}
        {filteredLeads.length > 0 && (
          <div className="flex justify-center items-center gap-4 mt-6 mb-10">
            <button
              onClick={handlePrevPage}
              disabled={currentPage === 1}
              className={`px-4 py-2 rounded-lg text-sm font-bold shadow transition ${
                currentPage === 1
                  ? "bg-gray-200 text-gray-400 cursor-not-allowed"
                  : "bg-white text-gray-700 hover:bg-gray-100 border"
              }`}
            >
              Previous
            </button>
            
            <span className="text-sm font-medium text-gray-600">
              Page {currentPage} of {totalPages}
            </span>

            <button
              onClick={handleNextPage}
              disabled={currentPage === totalPages}
              className={`px-4 py-2 rounded-lg text-sm font-bold shadow transition ${
                currentPage === totalPages
                  ? "bg-gray-200 text-gray-400 cursor-not-allowed"
                  : "bg-white text-gray-700 hover:bg-gray-100 border"
              }`}
            >
              Next
            </button>
          </div>
        )}

      </div>
    </div>
  );
}