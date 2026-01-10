"use client";

import { useState, useEffect } from "react";

export default function WebLeadsPage() {
  const [leads, setLeads] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState("");

  // ডাটা লোড
  useEffect(() => {
    const storedLeads = localStorage.getItem("agentLeads");
    if (storedLeads) {
      setLeads(JSON.parse(storedLeads));
    }
  }, []);

  // সার্চ হ্যান্ডলার
  const filteredLeads = leads.filter(lead => 
    lead.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    lead.mobile.includes(searchTerm) || 
    lead.country.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // ডিলিট হ্যান্ডলার
  const handleDelete = (id: number) => {
    if(confirm("Delete this lead?")) {
        const updated = leads.filter(l => l.id !== id);
        setLeads(updated);
        localStorage.setItem("agentLeads", JSON.stringify(updated));
    }
  };

  return (
    <div className="w-full flex flex-col min-h-screen">
      
      <div className="mb-6">
        <p className="text-gray-500 text-xs mb-1">Dashboard / LEAD / WEB LEAD</p>
        <h1 className="text-xl font-bold text-gray-800">Website Leads ({leads.length})</h1>
      </div>

      <div className="bg-white p-4 rounded-t-lg shadow-sm border border-gray-200 border-b-0 flex justify-end gap-2">
        <div className="relative">
            <input 
                type="text" 
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search Name, Mobile, Country..." 
                className="border border-gray-300 rounded-l px-3 py-2 text-sm w-64 focus:outline-none focus:border-blue-500"
            />
            <button className="bg-blue-600 text-white px-3 py-2 rounded-r hover:bg-blue-700">🔍</button>
        </div>
      </div>

      <div className="bg-white rounded-b-lg shadow-sm border border-gray-200 overflow-x-auto pb-10">
        <table className="w-full text-left text-sm text-gray-600 whitespace-nowrap">
            <thead className="bg-gray-50 text-gray-800 font-bold border-b border-gray-200 uppercase text-xs">
                <tr>
                    <th className="px-4 py-3 border-r text-center w-10">SL</th>
                    <th className="px-4 py-3 border-r">Date</th>
                    <th className="px-4 py-3 border-r">Name</th>
                    <th className="px-4 py-3 border-r text-center">Mobile</th>
                    <th className="px-4 py-3 border-r">Address</th>
                    <th className="px-4 py-3 border-r">Country</th>
                    <th className="px-4 py-3 border-r">Trade</th>
                    <th className="px-4 py-3 border-r text-center">Status</th>
                    <th className="px-4 py-3 text-center">Action</th>
                </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
                {filteredLeads.length > 0 ? (
                    filteredLeads.map((item, index) => (
                        <tr key={item.id} className="hover:bg-blue-50 transition text-xs">
                            <td className="px-4 py-3 border-r border-gray-100 text-center font-bold">{index + 1}</td>
                            <td className="px-4 py-3 border-r border-gray-100 text-gray-500">{item.date.split(',')[0]}</td>
                            <td className="px-4 py-3 border-r border-gray-100 font-bold text-gray-800 uppercase">{item.name}</td>
                            <td className="px-4 py-3 border-r border-gray-100 text-center font-mono text-blue-600">{item.mobile}</td>
                            <td className="px-4 py-3 border-r border-gray-100">{item.address}</td>
                            <td className="px-4 py-3 border-r border-gray-100">{item.country}</td>
                            <td className="px-4 py-3 border-r border-gray-100">{item.trade}</td>
                            <td className="px-4 py-3 border-r border-gray-100 text-center">
                                <span className="bg-green-100 text-green-700 px-2 py-1 rounded text-[10px] font-bold">New</span>
                            </td>
                            <td className="px-4 py-3 text-center flex justify-center gap-2">
                                <a href={`tel:${item.mobile}`} className="text-green-600 hover:bg-green-50 p-1.5 rounded" title="Call">📞</a>
                                <button onClick={() => handleDelete(item.id)} className="text-red-500 hover:bg-red-50 p-1.5 rounded" title="Delete">🗑️</button>
                            </td>
                        </tr>
                    ))
                ) : (
                    <tr><td colSpan={9} className="text-center py-10 text-gray-400">No leads found.</td></tr>
                )}
            </tbody>
        </table>
      </div>
    </div>
  );
}