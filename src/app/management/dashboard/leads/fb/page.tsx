"use client";

import { useState, useEffect } from "react";

export default function FBLeadsPage() {
  const [leads, setLeads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [localStatus, setLocalStatus] = useState<any>({});
  const [currentTime, setCurrentTime] = useState(Date.now());
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [escalatedLeads, setEscalatedLeads] = useState<any[]>([]);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const user = JSON.parse(localStorage.getItem("currentUser") || "{}");
    setCurrentUser(user);
    const savedStatus = JSON.parse(localStorage.getItem("fbLeadStatus") || "{}");
    setLocalStatus(savedStatus);
    const escalated = JSON.parse(localStorage.getItem("escalatedLeads") || "[]");
    setEscalatedLeads(escalated);

    const staffList = JSON.parse(localStorage.getItem("staffList") || "[]");
    const activeStaffs = staffList.filter((s: any) => s.role !== "Admin");

    // === পরিবর্তন: এখানে 'fbLeads' থেকে ডাটা লোড হচ্ছে ===
    const storedLeads = JSON.parse(localStorage.getItem("fbLeads") || "[]");

    const distributedLeads = storedLeads.map((lead: any, index: number) => {
        const assignedStaff = activeStaffs.length > 0 ? activeStaffs[index % activeStaffs.length] : null;
        return { 
            ...lead, 
            phone_number: lead.mobile,
            created_time: lead.date,   
            full_name: lead.name,      
            assignedTo: assignedStaff ? assignedStaff.username : "admin" 
        };
    });

    setLeads(distributedLeads);
    setLoading(false);

  }, []);

  // ... (বাকি ১০ মিনিট টাইমার এবং রেন্ডারিং কোড হুবহু আগের মতোই থাকবে) ...
  // সংক্ষেপে বাকি অংশ নিচে দেওয়া হলো:

  useEffect(() => {
    const checkTimer = setInterval(() => {
        if (!currentUser || currentUser.role === "Admin") return; 

        const now = Date.now();
        const currentEscalated = JSON.parse(localStorage.getItem("escalatedLeads") || "[]");
        let newEscalations: any[] = [];

        leads.forEach((lead) => {
            if (lead.assignedTo === currentUser.username) {
                const leadTime = new Date(lead.created_time).getTime();
                const status = localStatus[lead.phone_number];
                const timeDiff = now - leadTime;
                const isAlreadyEscalated = currentEscalated.some((l: any) => l.phone_number === lead.phone_number);

                if (timeDiff > 10 * 60 * 1000 && !status && !isAlreadyEscalated) {
                    newEscalations.push(lead);
                }
            }
        });

        if (newEscalations.length > 0) {
            const updatedEscalatedList = [...currentEscalated, ...newEscalations];
            localStorage.setItem("escalatedLeads", JSON.stringify(updatedEscalatedList));
            setEscalatedLeads(updatedEscalatedList);
            window.location.reload(); 
        }
    }, 60000); 
    return () => clearInterval(checkTimer);
  }, [leads, currentUser, localStatus]);

  const handleStatusChange = (phone: string, newStatus: string) => {
    const updatedStatus = { ...localStatus, [phone]: newStatus };
    setLocalStatus(updatedStatus);
    localStorage.setItem("fbLeadStatus", JSON.stringify(updatedStatus));
  };

  const getTimeLeft = (createdTime: string) => {
    const createdDate = new Date(createdTime).getTime();
    const expiryDate = createdDate + 10 * 60 * 1000;
    const diff = expiryDate - currentTime;
    if (diff <= 0) return "Expired";
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((diff % (1000 * 60)) / 1000);
    return `${minutes}m ${seconds}s`;
  };

  if (!currentUser) return <div className="p-10 text-center">Loading user...</div>;

  const displayLeads = leads.filter((lead) => {
    const isEscalated = escalatedLeads.some((el: any) => el.phone_number === lead.phone_number);
    const timeLeft = getTimeLeft(lead.created_time);
    const status = localStatus[lead.phone_number] || "New";

    if (currentUser.role === "Admin") return true; 
    if (timeLeft === "Expired" && status !== "Interested") return false;
    if (isEscalated) return false;
    return lead.assignedTo === currentUser.username;
  });

  return (
    <div className="w-full flex flex-col min-h-screen">
      <div className="mb-6 flex justify-between items-center">
        <div>
          <p className="text-gray-500 text-xs mb-1">Dashboard / LEAD / FB LEAD</p>
          <h1 className="text-xl font-bold text-gray-800">
            {currentUser.role === "Admin" ? "Apply Page Leads" : "My Assigned Leads"} ({displayLeads.length})
          </h1>
        </div>
        <button onClick={() => window.location.reload()} className="bg-green-600 text-white px-4 py-2 rounded text-sm font-bold hover:bg-green-700 transition flex items-center gap-2">
          🔄 Refresh
        </button>
      </div>

      <div className="bg-white rounded-b-lg shadow-sm border border-gray-200 overflow-x-auto pb-20">
        {loading ? (
          <div className="p-10 text-center text-gray-500 animate-pulse">Loading leads...</div>
        ) : (
          <table className="w-full text-left text-sm text-gray-600 whitespace-nowrap">
            <thead className="bg-blue-600 text-white uppercase font-bold text-xs">
              <tr>
                <th className="px-6 py-4 text-center w-10">SL</th>
                <th className="px-6 py-4 text-center text-red-200">Time Left</th>
                <th className="px-6 py-4">Full Name</th>
                <th className="px-6 py-4 text-center">Mobile</th>
                <th className="px-6 py-4">City</th>
                {currentUser.role === "Admin" && <th className="px-6 py-4 text-center">Assigned To</th>}
                <th className="px-6 py-4 text-center">Status (Action)</th>
                <th className="px-6 py-4 text-center">Call</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {displayLeads.length > 0 ? (
                  displayLeads.map((item, index) => {
                  const currentStatus = localStatus[item.phone_number] || "New";
                  const timeLeft = getTimeLeft(item.created_time);

                  return (
                    <tr key={index} className="hover:bg-gray-50 transition text-xs">
                      <td className="px-6 py-4 font-bold text-center text-gray-500">{index + 1}</td>
                      <td className={`px-6 py-4 text-center font-mono font-bold ${timeLeft === "Expired" ? "text-gray-400" : "text-red-600"}`}>
                        {timeLeft === "Expired" ? "Saved" : timeLeft}
                      </td>
                      <td className="px-6 py-4 font-bold text-gray-800 uppercase">{item.full_name}</td>
                      <td className="px-6 py-4 font-mono text-blue-600 text-center">{item.phone_number}</td>
                      <td className="px-6 py-4">{item.city}</td>
                      
                      {currentUser.role === "Admin" && (
                          <td className="px-6 py-4 text-center text-purple-600 font-bold">{item.assignedTo}</td>
                      )}

                      <td className="px-6 py-4 text-center">
                        <select 
                            value={currentStatus} 
                            onChange={(e) => handleStatusChange(item.phone_number, e.target.value)}
                            className="border px-3 py-1.5 rounded text-[11px] font-bold cursor-pointer outline-none bg-yellow-100 text-yellow-700"
                        >
                            <option value="New">New</option>
                            <option value="Contacted">Contacted</option>
                            <option value="Interested">Interested</option>
                            <option value="Not Interested">Not Interested</option>
                        </select>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <a href={`tel:${item.phone_number}`} className="bg-green-100 text-green-600 p-2 rounded-full hover:bg-green-200 transition">📞</a>
                      </td>
                    </tr>
                  );
              })
            ) : (
                <tr><td colSpan={8} className="text-center py-10 text-gray-400">No leads found.</td></tr>
            )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}