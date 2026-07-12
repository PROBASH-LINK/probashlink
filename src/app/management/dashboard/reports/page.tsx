"use client";

import { useEffect, useState, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { Loader2, Clock, Zap, AlertCircle, Download, Timer, PhoneCall, Award } from "lucide-react";
import { toPng } from "html-to-image";

// =========================================================================
// ১. Lead Response Analytics Component (Speed & Conversion Leaderboard)
// =========================================================================
function LeadResponseAnalytics() {
  const [responseStats, setResponseStats] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState("today");
  
  const reportRef = useRef<HTMLDivElement>(null);
  const [isDownloading, setIsDownloading] = useState(false);

  useEffect(() => {
    fetchResponseTimeData();
  }, [dateRange]);

  const fetchResponseTimeData = async () => {
    setLoading(true);
    const now = new Date();
    let startDate = new Date();
    if (dateRange === "today") startDate.setHours(0, 0, 0, 0);
    else if (dateRange === "week") startDate.setDate(now.getDate() - 7);
    else if (dateRange === "month") startDate.setDate(now.getDate() - 30);

    try {
      // Leads with Status (ভিসা স্ট্যাটাস থেকে কনভার্সন রেট বের করার জন্য)
      const { data: leads } = await supabase
        .from('leads')
        .select('id, created_at, assigned_to, status')
        .gte('created_at', startDate.toISOString());

      if (!leads || leads.length === 0) {
        setResponseStats([]);
        setLoading(false);
        return;
      }

      const leadIds = leads.map(l => l.id);
      const { data: calls } = await supabase
        .from('lead_call_logs')
        .select('lead_id, created_at')
        .in('lead_id', leadIds)
        .order('created_at', { ascending: true });

      const staffData: any = {};
      leads.forEach(lead => {
        const staff = lead.assigned_to || "Unassigned";
        if (!staffData[staff]) {
          staffData[staff] = { 
            username: staff, 
            totalAssigned: 0, 
            totalCalled: 0, 
            totalResponseTimeMins: 0,
            totalInterested: 0 // কনভার্ট হওয়া লিড (Interested / Hot / Will Visit)
          };
        }
        
        staffData[staff].totalAssigned += 1;

        // কাস্টমার যদি আগ্রহী (Interested) হয় তবে কনভার্সন কাউন্ট হবে
        if (lead.status === "Interested") {
          staffData[staff].totalInterested += 1;
        }

        const firstCall = calls?.find(c => c.lead_id === lead.id);
        if (firstCall) {
          const leadTime = new Date(lead.created_at).getTime();
          const callTime = new Date(firstCall.created_at).getTime();
          let diffMins = (callTime - leadTime) / (1000 * 60); 
          if (diffMins < 0) diffMins = 0;

          staffData[staff].totalCalled += 1;
          staffData[staff].totalResponseTimeMins += diffMins;
        }
      });

      // মেমোরি ও কনভার্সন ক্যালকুলেশন
      const formattedData = Object.values(staffData).map((s: any) => {
        const avgMins = s.totalCalled > 0 ? Math.round(s.totalResponseTimeMins / s.totalCalled) : 0;
        const convRate = s.totalAssigned > 0 ? Math.round((s.totalInterested / s.totalAssigned) * 100) : 0;
        
        return { 
          ...s, 
          avgResponseTime: avgMins,
          conversionRate: convRate
        };
      });

      // 🟢 🚀 MULTI-STAGE SORTING LOGIC (ধাপ ভিত্তিক র‍্যাংকিং ফিল্টার)
      const sortedResult = formattedData.sort((a: any, b: any) => {
        // ধাপ ১: কনভার্সন রেট (যার বেশি সে ওপরে থাকবে)
        if (b.conversionRate !== a.conversionRate) {
          return b.conversionRate - a.conversionRate;
        }
        
        // ধাপ ২: গড় রেসপন্স টাইম (যে কম সময়ে দ্রুত কল করেছে সে ওপরে থাকবে)
        const aTime = a.totalCalled > 0 ? a.avgResponseTime : 999999;
        const bTime = b.totalCalled > 0 ? b.avgResponseTime : 999999;
        if (aTime !== bTime) {
          return aTime - bTime;
        }

        // ধাপ ৩: মোট কল করার সংখ্যা (যে বেশি করেছে সে ওপরে থাকবে)
        return b.totalCalled - a.totalCalled;
      });

      setResponseStats(sortedResult);
    } catch (error) {
      console.error("Error fetching response data", error);
    }
    setLoading(false);
  };

  const handleDownloadPNG = async () => {
    if (!reportRef.current) return;
    setIsDownloading(true);
    try {
      const dataUrl = await toPng(reportRef.current, {
        cacheBust: true, backgroundColor: "#ffffff", pixelRatio: 2, style: { margin: "0" }
      });
      const link = document.createElement("a");
      link.download = `Speed_And_Conversion_Report_${new Date().toLocaleDateString('en-GB')}.png`;
      link.href = dataUrl;
      link.click();
    } catch (error) {
      console.error("Failed to download image", error);
      alert("PNG ডাউনলোড ফেইল হয়েছে! দয়া করে আবার চেষ্টা করুন।");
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
    if (totalCalled === 0) return <span className="text-slate-400 font-bold text-xs">No Calls</span>;
    if (mins <= 3) return <span className="bg-emerald-100 text-emerald-700 px-2 py-1 rounded text-[10px] font-black uppercase flex items-center gap-1 w-fit mx-auto"><Zap size={12}/> Excellent</span>;
    if (mins <= 5) return <span className="bg-blue-100 text-blue-700 px-2 py-1 rounded text-[10px] font-black uppercase flex items-center gap-1 w-fit mx-auto">Good</span>;
    return <span className="bg-red-100 text-red-700 px-2 py-1 rounded text-[10px] font-black uppercase flex items-center gap-1 w-fit mx-auto"><AlertCircle size={12}/> Very Slow</span>;
  };

  // 🥇 মেডেল এবং ট্রফি ডিজাইন
  const getRankBadge = (index: number) => {
    if (index === 0) return <span className="text-lg" title="1st Place Champion">🏆 🥇</span>;
    if (index === 1) return <span className="text-lg" title="2nd Place">🥈</span>;
    if (index === 2) return <span className="text-lg" title="3rd Place">🥉</span>;
    return <span className="text-xs font-bold text-slate-400">#{index + 1}</span>;
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border mt-6">
      <div className="flex flex-col md:flex-row justify-between items-center p-6 border-b border-slate-100 gap-4">
        <div>
            <h2 className="text-lg font-black text-slate-800 flex items-center gap-2">
                <Award size={20} className="text-purple-600 animate-bounce"/> Staff Performance Leaderboard
            </h2>
            <p className="text-xs text-slate-500 font-bold mt-1 uppercase tracking-widest">Ranks by Conversion % (Best Performers on Top)</p>
        </div>
        <div className="flex gap-3 w-full md:w-auto">
            <select value={dateRange} onChange={(e) => setDateRange(e.target.value)} className="border-2 border-slate-100 bg-slate-50 text-sm font-bold p-2.5 rounded-xl outline-none focus:border-purple-500 transition w-full md:w-auto">
                <option value="today">Today</option>
                <option value="week">Last 7 Days</option>
                <option value="month">Last 30 Days</option>
            </select>
            <button onClick={handleDownloadPNG} disabled={isDownloading || responseStats.length === 0} className="bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white px-5 py-2.5 rounded-xl text-sm font-black shadow-md transition flex items-center justify-center gap-2 w-full md:w-auto whitespace-nowrap">
                {isDownloading ? <Loader2 size={18} className="animate-spin" /> : <Download size={18} />}
                {isDownloading ? "Generating PNG..." : "Download as PNG"}
            </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-b-2xl border-t border-transparent">
        <div ref={reportRef} className="p-6 bg-white min-w-[700px]">
          <div className="text-center mb-6 border-b-2 border-slate-100 pb-4">
              <h2 className="text-2xl font-black text-slate-800 uppercase tracking-wide">Staff Performance Leaderboard</h2>
              <p className="text-sm font-bold text-slate-500 mt-1">
                  Sorted by Conversion Rate & Speed | Date: {new Date().toLocaleDateString('en-GB')}
              </p>
          </div>
          {loading ? (
            <div className="flex justify-center py-10"><Loader2 className="animate-spin text-purple-600" /></div>
          ) : responseStats.length === 0 ? (
            <div className="text-center py-10 text-slate-400 font-bold">No performance data found for this period.</div>
          ) : (
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="bg-slate-50 text-slate-500 font-black text-[10px] uppercase tracking-wider border-b border-slate-100">
                <tr>
                  <th className="px-4 py-3 text-center w-16">Rank</th>
                  <th className="px-4 py-3">Staff Member</th>
                  <th className="px-4 py-3 text-center">Assigned Leads</th>
                  <th className="px-4 py-3 text-center">Called Leads</th>
                  <th className="px-4 py-3 text-center">Conversion Rate</th>
                  <th className="px-4 py-3 text-center">Avg. Response Time</th>
                  <th className="px-4 py-3 text-center">Rating</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {responseStats.map((staff, idx) => (
                  <tr key={idx} className={`transition ${idx === 0 ? 'bg-amber-50/20 hover:bg-amber-50/40' : 'hover:bg-purple-50/50'}`}>
                    <td className="px-4 py-4 text-center font-bold">{getRankBadge(idx)}</td>
                    <td className="px-4 py-4 font-black text-slate-800">{staff.username}</td>
                    <td className="px-4 py-4 text-center font-bold text-slate-600">{staff.totalAssigned}</td>
                    <td className="px-4 py-4 text-center">
                      <span className="bg-slate-100 text-slate-700 px-3 py-1 rounded-full font-black text-xs">{staff.totalCalled}</span>
                    </td>
                    {/* কনভার্সন রেট */}
                    <td className="px-4 py-4 text-center">
                      <span className={`px-3 py-1.5 rounded-full text-xs font-black tracking-wide border ${
                        staff.conversionRate >= 15 
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-100' 
                          : staff.conversionRate >= 5 
                          ? 'bg-blue-50 text-blue-700 border-blue-100' 
                          : 'bg-slate-50 text-slate-700 border-slate-100'
                      }`}>
                        {staff.conversionRate}%
                      </span>
                    </td>
                    <td className="px-4 py-4 text-center">
                      <div className={`font-black text-sm ${staff.totalCalled === 0 ? 'text-slate-300' : 'text-purple-600'}`}>
                          {formatMinsToReadable(staff.avgResponseTime)}
                      </div>
                    </td>
                    <td className="px-4 py-4 text-center">{getResponseBadge(staff.avgResponseTime, staff.totalCalled)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {!loading && responseStats.length > 0 && (
              <div className="mt-6 text-center text-[10px] font-bold text-slate-400 uppercase tracking-widest border-t border-slate-100 pt-4">
                  Generated automatically by AI CRM System • Sort Order: Conversion % &gt; Response Speed &gt; Call Count
              </div>
          )}
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// ২. Detailed Call Report Component
// =========================================================================
function DetailedCallReport() {
  const [detailedLogs, setDetailedLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState("today");
  const reportRef = useRef<HTMLDivElement>(null);
  const [isDownloading, setIsDownloading] = useState(false);

  useEffect(() => {
    fetchDetailedLogs();
  }, [dateRange]);

  const fetchDetailedLogs = async () => {
    setLoading(true);
    const now = new Date();
    let startDate = new Date();
    if (dateRange === "today") startDate.setHours(0, 0, 0, 0);
    else if (dateRange === "week") startDate.setDate(now.getDate() - 7);
    else if (dateRange === "month") startDate.setDate(now.getDate() - 30);

    try {
      const { data: leads } = await supabase
        .from('leads')
        .select('id, name, mobile, assigned_to, created_at')
        .gte('created_at', startDate.toISOString());

      if (!leads || leads.length === 0) {
        setDetailedLogs([]);
        setLoading(false);
        return;
      }

      const leadIds = leads.map(l => l.id);
      const { data: calls } = await supabase
        .from('lead_call_logs')
        .select('lead_id, duration_seconds, call_status, created_at, staff_username')
        .in('lead_id', leadIds)
        .order('created_at', { ascending: true });

      const combinedData: any[] = [];
      leads.forEach(lead => {
        const firstCall = calls?.find(c => c.lead_id === lead.id);
        if (firstCall) {
          const @leadTime = new Date(lead.created_at).getTime();
          const @callTime = new Date(firstCall.created_at).getTime();
          let diffMins = Math.max(0, (@callTime - @leadTime) / (1000 * 60)); 

          combinedData.push({
            id: lead.id,
            clientName: lead.name,
            clientMobile: lead.mobile,
            staff: firstCall.staff_username || lead.assigned_to,
            talkTimeSeconds: firstCall.duration_seconds || 0,
            responseTimeMins: diffMins,
            callStatus: firstCall.call_status,
            callDate: firstCall.created_at
          });
        }
      });

      combinedData.sort((a, b) => new Date(b.callDate).getTime() - new Date(a.callDate).getTime());
      setDetailedLogs(combinedData);
    } catch (error) {
      console.error("Error fetching detailed logs", error);
    }
    setLoading(false);
  };

  const handleDownloadPNG = async () => {
    if (!reportRef.current) return;
    setIsDownloading(true);
    try {
      const dataUrl = await toPng(reportRef.current, {
        cacheBust: true, backgroundColor: "#ffffff", pixelRatio: 2, style: { margin: "0" } 
      });
      const link = document.createElement("a");
      link.download = `Staff_Performance_Report_${new Date().toLocaleDateString('en-GB')}.png`;
      link.href = dataUrl;
      link.click();
    } catch (error) {
      console.error("Failed to download image", error);
      alert("PNG ডাউনলোড ফেইল হয়েছে! দয়া করে আবার চেষ্টা করুন।");
    } finally {
      setIsDownloading(false);
    }
  };

  const maskPhone = (phone: string) => {
    if (!phone || phone.length < 11) return phone;
    return phone.slice(0, 5) + "***" + phone.slice(-3);
  };

  const formatDuration = (seconds: number) => {
    if (seconds < 60) return `${seconds}s`;
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}m ${secs}s`;
  };

  const formatResponseTime = (mins: number) => {
    if (mins < 1) return "Instant (<1m)";
    if (mins < 60) return `${Math.floor(mins)} Min`;
    const h = Math.floor(mins / 60);
    const m = Math.floor(mins % 60);
    return `${h}h ${m}m`;
  };

  const getResponseBadge = (mins: number) => {
    if (mins <= 3) return <span className="bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded text-[10px] font-black uppercase flex items-center gap-1 w-fit"><Zap size={10}/> Excellent</span>;
    if (mins <= 5) return <span className="bg-blue-100 text-blue-700 px-2 py-0.5 rounded text-[10px] font-black uppercase flex items-center gap-1 w-fit">Good</span>;
    return <span className="bg-red-100 text-red-700 px-2 py-0.5 rounded text-[10px] font-black uppercase flex items-center gap-1 w-fit"><AlertCircle size={10}/> Very Slow</span>;
  };

  return (
    <div className="mt-8 bg-white rounded-2xl shadow-sm border p-6">
      <div className="flex flex-col md:flex-row justify-between items-center mb-6 gap-4">
        <div>
          <h2 className="text-lg font-black text-slate-800 flex items-center gap-2">
            <PhoneCall size={20} className="text-emerald-600"/> Detailed Call & Response Log
          </h2>
          <p className="text-xs text-slate-500 font-bold mt-1 uppercase tracking-widest">Shareable Performance Sheet</p>
        </div>
        <div className="flex gap-3 w-full md:w-auto">
          <select value={dateRange} onChange={(e) => setDateRange(e.target.value)} className="border-2 border-slate-100 bg-slate-50 text-sm font-bold p-2.5 rounded-xl outline-none focus:border-emerald-500 transition w-full md:w-auto">
            <option value="today">Today's Report</option>
            <option value="week">Last 7 Days</option>
            <option value="month">Last 30 Days</option>
          </select>
          <button onClick={handleDownloadPNG} disabled={isDownloading || detailedLogs.length === 0} className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-5 py-2.5 rounded-xl text-sm font-black shadow-md transition flex items-center justify-center gap-2 w-full md:w-auto whitespace-nowrap">
            {isDownloading ? <Loader2 size={18} className="animate-spin" /> : <Download size={18} />}
            {isDownloading ? "Generating PNG..." : "Download as PNG"}
          </button>
        </div>
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <div ref={reportRef} className="p-6 bg-white min-w-[800px]">
          <div className="text-center mb-6 border-b-2 border-slate-100 pb-4">
              <h2 className="text-2xl font-black text-slate-800 uppercase tracking-wide">Staff Performance Report</h2>
              <p className="text-sm font-bold text-slate-500 mt-1">
                  Report Date: {new Date().toLocaleDateString('en-GB')} | Al Islah International
              </p>
          </div>
          {loading ? (
            <div className="flex justify-center py-10"><Loader2 className="animate-spin text-emerald-600" size={32} /></div>
          ) : detailedLogs.length === 0 ? (
            <div className="text-center py-10 text-slate-400 font-bold">No calls made during this period.</div>
          ) : (
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="bg-slate-50 text-slate-600 font-black text-[10px] uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Staff Name</th>
                  <th className="px-4 py-3">Client Details</th>
                  <th className="px-4 py-3 text-center">Talk Time</th>
                  <th className="px-4 py-3 text-center">Response Time</th>
                  <th className="px-4 py-3">Rating</th>
                  <th className="px-4 py-3">Call Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {detailedLogs.map((log, idx) => (
                  <tr key={idx} className="hover:bg-slate-50 transition">
                    <td className="px-4 py-4 font-black text-slate-800">{log.staff}</td>
                    <td className="px-4 py-4">
                        <div className="flex flex-col">
                            <span className="font-bold text-slate-800">{log.clientName}</span>
                            <span className="text-xs font-mono font-bold text-blue-600">{maskPhone(log.clientMobile)}</span>
                        </div>
                    </td>
                    <td className="px-4 py-4 text-center">
                        <div className="inline-flex items-center gap-1 font-bold text-slate-700 bg-slate-100 px-2 py-1 rounded">
                            <Timer size={14} className="text-slate-400" /> {formatDuration(log.talkTimeSeconds)}
                        </div>
                    </td>
                    <td className="px-4 py-4 text-center"><span className="font-black text-slate-700">{formatResponseTime(log.responseTimeMins)}</span></td>
                    <td className="px-4 py-4">{getResponseBadge(log.responseTimeMins)}</td>
                    <td className="px-4 py-4 font-bold text-xs">
                        <span className={`px-2 py-1 rounded ${log.callStatus.includes("Successfully") || log.callStatus.includes("Interested") ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-orange-50 text-orange-700 border border-orange-200'}`}>
                            {log.callStatus}
                        </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {!loading && detailedLogs.length > 0 && (
              <div className="mt-6 text-center text-[10px] font-bold text-slate-400 uppercase tracking-widest border-t border-slate-100 pt-4">
                  Generated automatically by AI CRM System • Response Rules: &lt;= 3m (Excellent), &lt;= 5m (Good)
              </div>
          )}
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// ৩. Main Reports Page Layout
// =========================================================================
export default function ReportsPage() {
  return (
    <div className="w-full max-w-7xl mx-auto p-4 md:p-6 pb-20">
      <div className="mb-6">
        <p className="text-[10px] text-slate-400 uppercase font-bold tracking-widest mb-1">Performance Monitoring</p>
        <h1 className="text-2xl font-black text-slate-800">Activity Reports</h1>
      </div>
      <LeadResponseAnalytics />
      <DetailedCallReport />
    </div>
  );
}