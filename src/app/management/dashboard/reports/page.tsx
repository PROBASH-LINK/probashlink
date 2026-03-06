"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { Loader2, Activity, User, ShieldAlert, UserCheck } from "lucide-react";

export default function ActivityReportsPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const[activeTab, setActiveTab] = useState("Staff"); // ডিফল্ট ট্যাব Staff
  const [currentUser, setCurrentUser] = useState<any>(null);

  // ডাটা লোড করা
  const fetchLogs = async () => {
    setLoading(true);
    const user = JSON.parse(localStorage.getItem("currentUser") || "{}");
    setCurrentUser(user);

    const { data, error } = await supabase
      .from('activity_logs')
      .select('*')
      .order('created_at', { ascending: false });

    if (!error && data) {
      setLogs(data);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchLogs();
  },[]);

  // ট্যাব অনুযায়ী ডাটা ফিল্টার
  const filteredLogs = logs.filter(log => log.role === activeTab);

  // অ্যাকশন অনুযায়ী কালার ব্যাজ
  const getActionColor = (action: string) => {
    switch (action) {
      case "ADD": return "bg-green-100 text-green-700 border-green-200";
      case "UPDATE": return "bg-blue-100 text-blue-700 border-blue-200";
      case "DELETE": return "bg-red-100 text-red-700 border-red-200";
      case "LOGIN": return "bg-purple-100 text-purple-700 border-purple-200";
      default: return "bg-gray-100 text-gray-700 border-gray-200";
    }
  };

  if (currentUser?.role !== "Admin") {
    return <div className="p-10 text-center text-red-500 font-bold">⛔ Access Denied! Only Admin can view this page.</div>;
  }

  return (
    <div className="w-full flex flex-col min-h-screen bg-[#F8FAFC] pb-20 font-sans text-slate-800">
      
      {/* Header */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-30 px-6 py-5">
        <div className="max-w-[1400px] mx-auto flex justify-between items-center">
          <div>
            <h1 className="text-xl md:text-2xl font-black tracking-tight text-slate-900 flex items-center gap-2">
              <Activity className="text-blue-600" /> User Activity Reports
            </h1>
            <p className="text-xs text-slate-500 font-medium mt-1">Track all ADD, UPDATE, and DELETE actions by users.</p>
          </div>
          <button onClick={fetchLogs} className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2 rounded-lg text-sm font-bold transition flex items-center gap-2">
            🔄 Refresh Logs
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-[1400px] mx-auto w-full px-4 mt-6">
        
        {/* Tabs */}
        <div className="flex bg-white rounded-xl shadow-sm border border-slate-200 mb-6 overflow-hidden w-max">
            <button 
                onClick={() => setActiveTab("Staff")} 
                className={`flex items-center gap-2 px-8 py-3 text-sm font-bold transition-all ${activeTab === "Staff" ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-50"}`}
            >
                <User size={16}/> Staff Logs
            </button>
            <button 
                onClick={() => setActiveTab("HR")} 
                className={`flex items-center gap-2 px-8 py-3 text-sm font-bold transition-all border-l border-r border-slate-100 ${activeTab === "HR" ? "bg-orange-500 text-white" : "text-slate-600 hover:bg-slate-50"}`}
            >
                <UserCheck size={16}/> HR Logs
            </button>
            <button 
                onClick={() => setActiveTab("Admin")} 
                className={`flex items-center gap-2 px-8 py-3 text-sm font-bold transition-all ${activeTab === "Admin" ? "bg-slate-800 text-white" : "text-slate-600 hover:bg-slate-50"}`}
            >
                <ShieldAlert size={16}/> Admin Logs
            </button>
        </div>

        {/* Data Table */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          {loading ? (
             <div className="flex flex-col items-center justify-center h-64 text-slate-400">
               <Loader2 className="animate-spin mb-2" size={32} />
               <span className="text-sm font-medium">Fetching Records...</span>
             </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200 uppercase text-[11px] tracking-wide">
                  <tr>
                    <th className="px-6 py-4 w-10 text-center">SL</th>
                    <th className="px-6 py-4">Date & Time</th>
                    <th className="px-6 py-4">Username</th>
                    <th className="px-6 py-4">Module</th>
                    <th className="px-6 py-4 text-center">Action Type</th>
                    <th className="px-6 py-4">Activity Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLogs.length > 0 ? (
                    filteredLogs.map((log, index) => (
                      <tr key={log.id} className="hover:bg-slate-50 transition duration-150">
                        <td className="px-6 py-4 text-center text-slate-400 font-mono text-xs">{index + 1}</td>
                        <td className="px-6 py-4 text-xs font-mono text-slate-500">
                            {new Date(log.created_at).toLocaleString()}
                        </td>
                        <td className="px-6 py-4 font-bold text-slate-800">{log.username}</td>
                        <td className="px-6 py-4 font-semibold text-slate-600">{log.module}</td>
                        <td className="px-6 py-4 text-center">
                            <span className={`px-2.5 py-1 rounded text-[10px] font-bold border ${getActionColor(log.action_type)}`}>
                                {log.action_type}
                            </span>
                        </td>
                        <td className="px-6 py-4 text-slate-600 whitespace-normal min-w-[300px]">
                            {log.details}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="text-center py-16 text-slate-400 font-medium">
                        No activity found for {activeTab}s.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}