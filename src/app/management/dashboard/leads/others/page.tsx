"use client";
import { useState, useEffect } from "react";

export default function OthersLeadsPage() {
  const [assignedLeads, setAssignedLeads] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);

  useEffect(() => {
    const user = JSON.parse(localStorage.getItem("currentUser") || "{}");
    setCurrentUser(user);
    
    // এডমিন থেকে এসাইন করা লিড লোড করা
    const allAssigned = JSON.parse(localStorage.getItem("manualAssignedLeads") || "[]");
    // শুধু নিজের লিড ফিল্টার করা
    const myAssigned = allAssigned.filter((l: any) => l.assignedTo === user.username);
    setAssignedLeads(myAssigned);
  }, []);

  return (
    <div className="p-6">
        <h1 className="text-xl font-bold mb-4">Assigned by Admin</h1>
        {assignedLeads.length === 0 ? <p>No leads assigned.</p> : (
            <ul>
                {assignedLeads.map((lead, i) => (
                    <li key={i} className="border p-2 mb-2 bg-yellow-50">
                        {lead.full_name} - {lead.phone_number}
                    </li>
                ))}
            </ul>
        )}
    </div>
  );
}