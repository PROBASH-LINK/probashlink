"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Loader2, PhoneCall, Timer, Target } from "lucide-react";

export default function StaffCallAnalytics() {
  const [analytics, setAnalytics] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState("today"); // today, week, month

  useEffect(() => {
    fetchCallAnalytics();
  }, [dateRange]);

  const fetchCallAnalytics = async () => {
    setLoading(true);

    // Date Range Logic
    const now = new Date();
    let startDate = new Date();
    if (dateRange === "today") startDate.setHours(0, 0, 0, 0);
    else if (dateRange === "week") startDate.setDate(now.getDate() - 7);
    else if (dateRange === "month") startDate.setDate(now.getDate() - 30);

    const { data, error } = await supabase
      .from('lead_call_logs')
      .select('staff_username, duration_seconds, call_status')
      .gte('created_at', startDate.toISOString());

    if (!error && data) {
      // Grouping logic by Staff Username
      const groupedData = data.reduce((acc: any, log: any) => {
        if (!acc[log.staff_username]) {
          acc[log.staff_username] = {
            username: log.staff_username,
            totalCalls: 0,
            totalDuration: 0,
            successfulCalls: 0,
            hotLeads: 0
          };
        }
        
        acc[log.staff_username].totalCalls += 1;
        acc[log.staff_username].totalDuration += (log.duration_seconds || 0);
        
        if (log.call_status === "Talked Successfully" || log.call_status === "Interested" || log.call_status === "Will Visit Office") {
            acc[log.staff_username].successfulCalls += 1;
        }

        if (log.call_status === "Interested" || log.call_status === "Will Visit Office") {
            acc[log.staff_username].hotLeads += 1;
        }

        return acc;
      }, {});

      // Convert object to array and sort by total duration
      const sortedResult = Object.values(groupedData).sort((a: any, b: any) => b.totalDuration - a.totalDuration);
      setAnalytics(sortedResult);
    }
    setLoading(false);
  };

  const formatDuration = (seconds: number) => {
    if (seconds < 60) return `${seconds}s`;
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}m ${secs}s`;
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border p-6">
      <div className="flex justify-between items-center mb-6">
        <div>
            <h2 className="text-lg font-black text-slate-800 flex items-center gap-2">
                <PhoneCall size={20} className="text-blue-600"/> 
                Staff Call Analytics
            </h2>
            <p className="text-xs text-slate-500 font-bold mt-1 uppercase tracking-widest">Performance Tracker</p>
        </div>
        <select 
            value={dateRange} 
            onChange={(e) => setDateRange(e.target.value)}
            className="border-2 border-slate-100 bg-slate-50 text-sm font-bold p-2 rounded-xl outline-none focus:border-blue-500 transition"
        >
            <option value="today">Today</option>
            <option value="week">Last 7 Days</option>
            <option value="month">Last 30 Days</option>
        </select>
      </div>

      {loading ? (
        <div className="flex justify-center py-10"><Loader2 className="animate-spin text-blue-600" /></div>
      ) : analytics.length === 0 ? (
        <div className="text-center py-10 text-slate-400 font-bold">No call data found for this period.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-slate-50 text-slate-500 font-black text-[10px] uppercase tracking-wider border-b border-slate-100">
              <tr>
                <th className="px-4 py-3">Staff Member</th>
                <th className="px-4 py-3 text-center">Total Calls</th>
                <th className="px-4 py-3 text-center">Talk Time</th>
                <th className="px-4 py-3 text-center">Connect Rate</th>
                <th className="px-4 py-3 text-center">Hot Leads</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {analytics.map((staff, idx) => (
                <tr key={idx} className="hover:bg-blue-50/50 transition">
                  <td className="px-4 py-4 font-bold text-slate-800">{staff.username}</td>
                  
                  <td className="px-4 py-4 text-center">
                    <span className="bg-slate-100 text-slate-700 px-3 py-1 rounded-full font-black text-xs">
                        {staff.totalCalls}
                    </span>
                  </td>
                  
                  <td className="px-4 py-4 text-center">
                    <div className="flex items-center justify-center gap-1 text-blue-600 font-bold text-xs bg-blue-50 px-2 py-1 rounded-lg inline-flex mx-auto">
                        <Timer size={14} /> {formatDuration(staff.totalDuration)}
                    </div>
                  </td>
                  
                  <td className="px-4 py-4 text-center font-bold text-slate-600 text-xs">
                    {Math.round((staff.successfulCalls / staff.totalCalls) * 100)}% 
                    <span className="text-[10px] text-slate-400 font-normal ml-1">connected</span>
                  </td>

                  <td className="px-4 py-4 text-center">
                    <div className="flex items-center justify-center gap-1 text-orange-600 font-black text-xs bg-orange-50 px-2 py-1 rounded-lg inline-flex mx-auto">
                        <Target size={14} /> {staff.hotLeads}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}