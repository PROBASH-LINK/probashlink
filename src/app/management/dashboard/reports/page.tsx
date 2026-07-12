"use client";

import { useEffect, useState, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { Loader2, Clock, Zap, AlertCircle, Download } from "lucide-react";
import html2canvas from "html2canvas";

export default function LeadResponseAnalytics() {
  const [responseStats, setResponseStats] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState("today");
  
  // 🟢 PNG Download States
  const reportRef = useRef<HTMLDivElement>(null);
  const [isDownloading, setIsDownloading] = useState(false);

  useEffect(() => {
    fetchResponseTimeData();
  }, [dateRange]);

  const fetchResponseTimeData = async () => {
    setLoading(true);

    // 1. Date Range Logic
    const now = new Date();
    let startDate = new Date();
    if (dateRange === "today") startDate.setHours(0, 0, 0, 0);
    else if (dateRange === "week") startDate.setDate(now.getDate() - 7);
    else if (dateRange === "month") startDate.setDate(now.getDate() - 30);

    try {
      // 2. Fetch Leads created within the date range
      const { data: leads } = await supabase
        .from('leads')
        .select('id, created_at, assigned_to')
        .gte('created_at', startDate.toISOString());

      if (!leads || leads.length === 0) {
        setResponseStats([]);
        setLoading(false);
        return;
      }

      // 3. Fetch Call Logs for these leads
      const leadIds = leads.map(l => l.id);
      const { data: calls } = await supabase
        .from('lead_call_logs')
        .select('lead_id, created_at')
        .in('lead_id', leadIds)
        .order('created_at', { ascending: true }); // Ascending to get the FIRST call

      // 4. Calculate Response Time
      const staffData: any = {};

      leads.forEach(lead => {
        const staff = lead.assigned_to || "Unassigned";
        if (!staffData[staff]) {
          staffData[staff] = {
            username: staff,
            totalAssigned: 0,
            totalCalled: 0,
            totalResponseTimeMins: 0,
          };
        }

        staffData[staff].totalAssigned += 1;

        // Find the first call for this lead
        const firstCall = calls?.find(c => c.lead_id === lead.id);
        
        if (firstCall) {
          const leadTime = new Date(lead.created_at).getTime();
          const callTime = new Date(firstCall.created_at).getTime();
          
          let diffMins = (callTime - leadTime) / (1000 * 60); // Difference in Minutes
          if (diffMins < 0) diffMins = 0;

          staffData[staff].totalCalled += 1;
          staffData[staff].totalResponseTimeMins += diffMins;
        }
      });

      // 5. Format and Sort Data
      const formattedData = Object.values(staffData).map((s: any) => {
        const avgMins = s.totalCalled > 0 ? Math.round(s.totalResponseTimeMins / s.totalCalled) : 0;
        return { ...s, avgResponseTime: avgMins };
      }).sort((a: any, b: any) => a.avgResponseTime - b.avgResponseTime); // Sort by fastest response

      setResponseStats(formattedData);

    } catch (error) {
      console.error("Error fetching response data", error);
    }

    setLoading(false);
  };

  // 🟢 Download function for PNG
  const handleDownloadPNG = async () => {
    if (!reportRef.current) return;
    setIsDownloading(true);

    try {
      const canvas = await html2canvas(reportRef.current, {
        scale: 2, // High resolution for clear text
        useCORS: true,
        backgroundColor: "#ffffff",
      });
      
      const link = document.createElement("a");
      link.download = `Lead_Response_Report_${new Date().toLocaleDateString('en-GB')}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    } catch (error) {
      console.error("Failed to download image", error);
    } finally {
      setIsDownloading(false);
    }
  };

  const formatMinsToReadable = (totalMins: number) => {
    if (totalMins === 0) return "N/A";
    if (totalMins < 60) return `${totalMins} Min`;
    
    const hours = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    return `${hours}h ${mins}m`;
  };

  const getResponseBadge = (mins: number, totalCalled: number) => {
    if (totalCalled === 0) return <span className="text-slate-400 font-bold text-xs">No Calls Yet</span>;
    
    // ৩ মিনিটের ভেতর কল করলে (Excellent)
    if (mins <= 3) return <span className="bg-emerald-100 text-emerald-700 px-2 py-1 rounded text-[10px] font-black uppercase flex items-center gap-1 w-fit mx-auto"><Zap size={12}/> Excellent</span>;
    
    // ৫ মিনিটের ভেতর কল করলে (Good)
    if (mins <= 5) return <span className="bg-blue-100 text-blue-700 px-2 py-1 rounded text-[10px] font-black uppercase flex items-center gap-1 w-fit mx-auto">Good</span>;
    
    // ৫ মিনিটের বেশি সময় নিলে (Very Slow)
    return <span className="bg-red-100 text-red-700 px-2 py-1 rounded text-[10px] font-black uppercase flex items-center gap-1 w-fit mx-auto"><AlertCircle size={12}/> Very Slow</span>;
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border mt-6">
      
      {/* 🟢 Controls Panel (This part will NOT be in the downloaded PNG) */}
      <div className="flex flex-col md:flex-row justify-between items-center p-6 border-b border-slate-100 gap-4">
        <div>
            <h2 className="text-lg font-black text-slate-800 flex items-center gap-2">
                <Clock size={20} className="text-purple-600"/> 
                Lead Response Time (Speed to Lead)
            </h2>
            <p className="text-xs text-slate-500 font-bold mt-1 uppercase tracking-widest">How fast staffs are calling new leads</p>
        </div>
        <div className="flex gap-3 w-full md:w-auto">
            <select 
                value={dateRange} 
                onChange={(e) => setDateRange(e.target.value)}
                className="border-2 border-slate-100 bg-slate-50 text-sm font-bold p-2.5 rounded-xl outline-none focus:border-purple-500 transition w-full md:w-auto"
            >
                <option value="today">Today</option>
                <option value="week">Last 7 Days</option>
                <option value="month">Last 30 Days</option>
            </select>
            <button 
                onClick={handleDownloadPNG}
                disabled={isDownloading || responseStats.length === 0}
                className="bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white px-5 py-2.5 rounded-xl text-sm font-black shadow-md transition flex items-center justify-center gap-2 w-full md:w-auto whitespace-nowrap"
            >
                {isDownloading ? <Loader2 size={18} className="animate-spin" /> : <Download size={18} />}
                {isDownloading ? "Generating PNG..." : "Download as PNG"}
            </button>
        </div>
      </div>

      {/* 🟢 The Capture Area (Everything inside this DIV will be saved as PNG) */}
      <div className="overflow-x-auto rounded-b-2xl border-t border-transparent">
        <div ref={reportRef} className="p-6 bg-white min-w-[700px]">
          
          {/* Header specific for PNG */}
          <div className="text-center mb-6 border-b-2 border-slate-100 pb-4">
              <h2 className="text-2xl font-black text-slate-800 uppercase tracking-wide">Staff Speed to Lead Report</h2>
              <p className="text-sm font-bold text-slate-500 mt-1">
                  {dateRange === 'today' ? "Today's Report" : dateRange === 'week' ? "Last 7 Days Report" : "Last 30 Days Report"} | Date: {new Date().toLocaleDateString('en-GB')}
              </p>
          </div>

          {loading ? (
            <div className="flex justify-center py-10"><Loader2 className="animate-spin text-purple-600" /></div>
          ) : responseStats.length === 0 ? (
            <div className="text-center py-10 text-slate-400 font-bold">No response data found for this period.</div>
          ) : (
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="bg-slate-50 text-slate-500 font-black text-[10px] uppercase tracking-wider border-b border-slate-100">
                <tr>
                  <th className="px-4 py-3">Staff Member</th>
                  <th className="px-4 py-3 text-center">Assigned Leads</th>
                  <th className="px-4 py-3 text-center">Called Leads</th>
                  <th className="px-4 py-3 text-center">Avg. Response Time</th>
                  <th className="px-4 py-3 text-center">Rating</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {responseStats.map((staff, idx) => (
                  <tr key={idx} className="hover:bg-purple-50/50 transition">
                    <td className="px-4 py-4 font-bold text-slate-800">{staff.username}</td>
                    
                    <td className="px-4 py-4 text-center font-bold text-slate-600">
                      {staff.totalAssigned}
                    </td>
                    
                    <td className="px-4 py-4 text-center">
                      <span className="bg-slate-100 text-slate-700 px-3 py-1 rounded-full font-black text-xs">
                          {staff.totalCalled}
                      </span>
                    </td>
                    
                    <td className="px-4 py-4 text-center">
                      <div className={`font-black text-sm ${staff.totalCalled === 0 ? 'text-slate-300' : 'text-purple-600'}`}>
                          {formatMinsToReadable(staff.avgResponseTime)}
                      </div>
                    </td>

                    <td className="px-4 py-4 text-center">
                      {getResponseBadge(staff.avgResponseTime, staff.totalCalled)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {/* Footer specific for PNG */}
          {!loading && responseStats.length > 0 && (
              <div className="mt-6 text-center text-[10px] font-bold text-slate-400 uppercase tracking-widest border-t border-slate-100 pt-4">
                  Generated automatically by AI CRM System • Response Rules: &lt;= 3m (Excellent), &lt;= 5m (Good)
              </div>
          )}
        </div>
      </div>

    </div>
  );
}