"use client";

import { useState, useEffect } from "react";

export default function PassportWorkflowPage() {
  
  // === স্টেটস ===
  const [passports, setPassports] = useState<any[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  
  // এডিট করার জন্য ডাটা
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingField, setEditingField] = useState<string>("");
  const [selectedStatus, setSelectedStatus] = useState("");
  const [currentOptions, setCurrentOptions] = useState<string[]>([]); // বর্তমান ফিল্ডের অপশন লিস্ট

  // === ওয়ার্কফ্লো কলাম এবং তাদের স্পেসিফিক অপশন ===
  const workflowColumns = [
    { key: "medicalStatus", label: "Medical", options: ["FIT", "UNFIT"] },
    { key: "mofaStatus", label: "Mofa", options: ["DONE"] },
    { key: "tasheerStatus", label: "Tasheer Finger", options: ["MISSED", "DONE"] },
    { key: "policeStatus", label: "Police-Clearance", options: ["NO", "YES"] },
    { key: "fitCardStatus", label: "Fit Card", options: ["NOT UPDATE", "UPDATED"] },
    { key: "visaStatus", label: "Visa", options: ["DONE"] },
    { key: "bmetStatus", label: "BMET", options: ["COMPLETE"] },
    { key: "ticketStatus", label: "Airticket", options: ["BOOKING", "ISSUE"] },
  ];

  // === পেজ লোড হলে ডাটা আনা ===
  useEffect(() => {
    const storedData = localStorage.getItem("passportList");
    if (storedData) {
      setPassports(JSON.parse(storedData));
    }
  }, []);

  // === স্ট্যাটাস কালার লজিক ===
  const getStatusColor = (status: string) => {
    switch(status) {
        // Positive Statuses (Green)
        case "FIT": case "DONE": case "YES": case "UPDATED": case "COMPLETE": case "ISSUE":
            return "bg-green-100 text-green-700 border-green-200";
        
        // Negative/Warning Statuses (Red/Orange)
        case "UNFIT": case "MISSED": case "NO": case "NOT UPDATE":
            return "bg-red-50 text-red-600 border-red-200";
        
        // Processing/Other Statuses (Blue/Yellow)
        case "BOOKING": 
            return "bg-blue-50 text-blue-600 border-blue-100";
        
        default: return "bg-gray-50 text-gray-500 border-gray-200"; // Empty
    }
  };

  // === মডাল ওপেন করা (স্পেসিফিক অপশন সহ) ===
  const openStatusModal = (id: number, field: string, currentStatus: string) => {
    setEditingId(id);
    setEditingField(field);
    setSelectedStatus(currentStatus || "");
    
    // যেই কলামে ক্লিক করা হয়েছে, শুধু সেই কলামের অপশনগুলো বের করা
    const columnData = workflowColumns.find(col => col.key === field);
    setCurrentOptions(columnData ? columnData.options : []);
    
    setIsModalOpen(true);
  };

  // === স্ট্যাটাস আপডেট ও সেভ করা ===
  const handleSaveStatus = () => {
    if (editingId !== null && editingField) {
        const updatedPassports = passports.map(item => 
            item.id === editingId ? { ...item, [editingField]: selectedStatus } : item
        );
        
        setPassports(updatedPassports);
        localStorage.setItem("passportList", JSON.stringify(updatedPassports));
        setIsModalOpen(false);
    }
  };

  return (
    <div className="w-full flex flex-col min-h-screen">
      
      {/* === হেডার === */}
      <div className="mb-6">
        <p className="text-gray-500 text-xs mb-1">Dashboard / Passport / Workflow</p>
        <h1 className="text-xl font-bold text-gray-800">Passport Work Flow List</h1>
      </div>

      {/* === অ্যাকশন বার === */}
      <div className="bg-white p-4 rounded-t-lg shadow-sm border border-gray-200 border-b-0 flex justify-end items-center gap-2">
        <div className="relative">
            <input 
                type="text" 
                placeholder="Search passport ..." 
                className="border border-gray-300 rounded-l px-3 py-2 text-sm focus:outline-none focus:border-blue-500 w-64"
            />
            <button className="bg-blue-600 text-white px-3 py-2 rounded-r absolute right-0 top-0 h-full hover:bg-blue-700">
                🔍
            </button>
        </div>
      </div>

      {/* === ডাটা টেবিল === */}
      <div className="bg-white rounded-b-lg shadow-sm border border-gray-200 overflow-x-auto pb-20">
        <table className="w-full text-left text-xs text-gray-600 whitespace-nowrap">
            <thead className="bg-gray-50 text-gray-800 font-bold border-b border-gray-200 uppercase">
                <tr>
                    <th className="px-4 py-3 border-r text-center w-12">SL</th>
                    <th className="px-4 py-3 border-r min-w-[150px]">Passport Name</th>
                    <th className="px-4 py-3 border-r min-w-[120px]">Passport Number</th>
                    
                    {/* ডাইনামিক ওয়ার্কফ্লো কলাম */}
                    {workflowColumns.map((col, index) => (
                        <th key={index} className="px-4 py-3 border-r text-center min-w-[130px]">
                            {col.label}
                        </th>
                    ))}
                </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
                {passports.length > 0 ? (
                    passports.map((item, index) => (
                        <tr key={item.id} className="hover:bg-blue-50 transition duration-150">
                            <td className="px-4 py-3 border-r border-gray-100 text-center font-bold">{index + 1}</td>
                            <td className="px-4 py-3 border-r border-gray-100 font-medium text-gray-900 uppercase">{item.name}</td>
                            <td className="px-4 py-3 border-r border-gray-100 font-mono text-gray-700">{item.passportNo}</td>
                            
                            {/* প্রতিটি স্ট্যাটাস সেলের জন্য বাটন */}
                            {workflowColumns.map((col, i) => (
                                <td key={i} className="px-2 py-2 border-r border-gray-100 text-center">
                                    <button 
                                        onClick={() => openStatusModal(item.id, col.key, item[col.key])}
                                        className={`w-full py-1.5 rounded text-[10px] font-bold border query-btn transition hover:opacity-80 ${getStatusColor(item[col.key])}`}
                                    >
                                        {item[col.key] || "+ Add"}
                                    </button>
                                </td>
                            ))}
                        </tr>
                    ))
                ) : (
                    <tr>
                        <td colSpan={11} className="text-center py-10 text-gray-400">
                            No passport data found. Please add from Passport List.
                        </td>
                    </tr>
                )}
            </tbody>
        </table>
      </div>

      {/* === স্ট্যাটাস আপডেট মডাল === */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white w-full max-w-sm rounded-xl shadow-2xl overflow-hidden">
                <div className="bg-blue-600 p-4 text-white flex justify-between items-center">
                    <h3 className="font-bold text-sm">Update {workflowColumns.find(c => c.key === editingField)?.label}</h3>
                    <button onClick={() => setIsModalOpen(false)} className="hover:text-red-200 font-bold">✕</button>
                </div>
                
                <div className="p-6">
                    <label className="block text-xs font-bold text-gray-700 mb-2 uppercase">Select Status:</label>
                    <select 
                        value={selectedStatus} 
                        onChange={(e) => setSelectedStatus(e.target.value)}
                        className="w-full border rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 mb-6 bg-white"
                    >
                        <option value="">Select Option</option>
                        {/* স্পেসিফিক অপশনগুলো এখানে লুপ হবে */}
                        {currentOptions.map((opt, i) => (
                            <option key={i} value={opt}>{opt}</option>
                        ))}
                    </select>
                    
                    <button 
                        onClick={handleSaveStatus}
                        className="w-full bg-blue-600 text-white py-2 rounded font-bold hover:bg-blue-700 transition shadow-md text-sm"
                    >
                        Save Changes
                    </button>
                </div>
            </div>
        </div>
      )}

    </div>
  );
}