"use client";
import { useState, useEffect } from "react";

export default function AdminLeadPanel() {
  const [escalatedLeads, setEscalatedLeads] = useState<any[]>([]);
  const [staffList, setStaffList] = useState<any[]>([]);

  useEffect(() => {
    const leads = JSON.parse(localStorage.getItem("escalatedLeads") || "[]");
    setEscalatedLeads(leads);
    const staffs = JSON.parse(localStorage.getItem("staffList") || "[]");
    setStaffList(staffs.filter((s:any) => s.role !== "Admin"));
  }, []);

  const assignLead = (lead: any, staffName: string) => {
    const newAssignment = { ...lead, assignedTo: staffName };
    
    // ম্যানুয়াল এসাইন লিস্টে যোগ করা
    const currentAssigned = JSON.parse(localStorage.getItem("manualAssignedLeads") || "[]");
    localStorage.setItem("manualAssignedLeads", JSON.stringify([...currentAssigned, newAssignment]));

    // এডমিনের লিস্ট থেকে সরানো
    const updatedEscalated = escalatedLeads.filter(l => l.phone_number !== lead.phone_number);
    setEscalatedLeads(updatedEscalated);
    localStorage.setItem("escalatedLeads", JSON.stringify(updatedEscalated));

    alert(`Lead assigned to ${staffName}`);
  };

  return (
    <div className="p-6">
        <h1 className="text-2xl font-bold text-red-600 mb-6">Missed Leads (Action Required)</h1>
        
        {escalatedLeads.map((lead, index) => (
            <div key={index} className="bg-white border border-red-200 p-4 rounded-lg mb-4 flex justify-between items-center shadow-sm">
                <div>
                    <h3 className="font-bold">{lead.full_name}</h3>
                    <p className="text-sm text-gray-500">{lead.phone_number}</p>
                    <p className="text-xs text-red-500">Missed by System</p>
                </div>
                
                <div>
                    <select 
                        onChange={(e) => assignLead(lead, e.target.value)}
                        className="border p-2 rounded text-sm"
                    >
                        <option value="">Assign To...</option>
                        {staffList.map((s) => (
                            <option key={s.username} value={s.username}>{s.name}</option>
                        ))}
                    </select>
                </div>
            </div>
        ))}
    </div>
  );
}