// ফাইল পাথ: src/app/management/dashboard/reports/page.tsx
"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { useCountry } from "@/context/CountryContext"; // 🚀 Al Islah CountryContext
import { Loader2, Zap, AlertCircle, Download, Timer, PhoneCall, Award, ShieldAlert } from "lucide-react";
import { toPng } from "html-to-image";

// =========================================================================
// ১. Lead Response Analytics Component (Speed & Conversion Leaderboard)
// =========================================================================
function LeadResponseAnalytics({ selectedCountry }: { selectedCountry: string }) {
  const [responseStats, setResponseStats] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState("today");
  
  const reportRef = useRef<HTMLDivElement>(null);
  const [isDownloading, setIsDownloading] = useState(false);

  const fetchResponseTimeData = useCallback(async () => {
    setLoading(true);
    const now = new Date();
    let startDate = new Date();
    if (dateRange === "today") startDate.setHours(0, 0, 0, 0);
    else if (dateRange === "week") startDate.setDate(now.getDate() - 7);
    else if (dateRange === "month") startDate.setDate(now.getDate() - 30);

    try {
      let query = supabase
        .from('leads')
        .select('id, created_at, assigned_to, status')
        .gte('created_at', startDate.toISOString());

      if (selectedCountry) {
        query = query.eq('country', selectedCountry);
      }

      const { data: leads } = await query;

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
            uncalledLeads: 0,
            updatedLeads: 0,
            totalResponseTimeMins: 0,
            totalInterested: 0 
          };
        }
        
        staffData[staff].totalAssigned += 1;

        // 🎯 স্ট্যাটাস ট্র্যাকিং
        if (lead.status === "New") {
          staffData[staff].uncalledLeads += 1;
        } else {
          staffData[staff].updatedLeads += 1; // New ছাড়া অন্য যেকোনো স্ট্যাটাস আপডেট হলেই কাউন্ট হবে
        }

        if (lead.status === "Interested") {
          staffData[staff].totalInterested += 1;
        }

        const firstCall = calls?.find(c => c.lead_id === lead.id);
        if (firstCall) {
          const leadTime = new Date(lead.created_at).getTime();
          const callTime = new Date(firstCall.created_at).getTime();
          let diffMins = Math.max(0, (callTime - leadTime) / (1000 * 60)); 

          staffData[staff].totalCalled += 1;
          staffData[staff].totalResponseTimeMins += diffMins;
        }
      });

      const formattedData = Object.values(staffData).map((s: any) => {
        const avgMins = s.totalCalled > 0 ? Math.round(s.totalResponseTimeMins / s.totalCalled) : 0;
        const convRate = s.totalAssigned > 0 ? Math.round((s.totalInterested / s.totalAssigned) * 100) : 0;
        
        // 🚀 নতুন স্কোরিং ফর্মুলা (স্ট্যাটাস আপডেটে বোনাস ও ৩টি আনকল্ডে ব্লক)
        let score = 100 - (s.uncalledLeads * 30) + (s.updatedLeads * 25) + (s.totalCalled * 15);
        score = Math.max(1, score);

        const isBlocked = s.uncalledLeads >= 3;

        return { 
          ...s, 
          avgResponseTime: avgMins,
          conversionRate: convRate,
          score,
          isBlocked
        };
      });

      // 🏆 সর্টিং: স্কোর > কনভার্সন রেট > স্পিড
      const sortedResult = formattedData.sort((a: any, b: any) => {
        if (b.score !== a.score) return b.score - a.score;
        if (b.conversionRate !== a.conversionRate) return b.conversionRate - a.conversionRate;
        
        const aTime = a.totalCalled > 0 ? a.avgResponseTime : 999999;
        const bTime = b.totalCalled > 0 ? b.avgResponseTime : 999999;
        return aTime - bTime;
      });

      setResponseStats(sortedResult);
    } catch (error) {
      console.error("Error fetching response data", error);
    }
    setLoading(false);
  }, [dateRange, selectedCountry]);

  useEffect(() => {
    fetchResponseTimeData();
  }, [fetchResponseTimeData]);

  const handleDownloadPNG = async () => {
    if (!reportRef.current) return;
    setIsDownloading(true);
    try {
      const dataUrl = await toPng(reportRef.current, {
        cacheBust: true, backgroundColor: "#ffffff", pixelRatio: 2, style: { margin: "0" }
      });
      const link = document.createElement("a");
      link.download = `Al_Islah_Leaderboard_${selectedCountry || 'All'}_${new Date().toLocaleDateString('en-GB')}.png`;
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

  const getRankBadge = (index: number) => {
    if (index === 0) return <span className="text-xl" title="1st Place Champion">🥇</span>;
    if (index === 1) return <span className="text-xl" title="2nd Place">🥈</span>;
    if (index === 2) return <span className="text-xl" title="3rd Place">🥉</span>;
    return <span className="text-xs font-bold text-slate-400">#{index + 1}</span>;
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border mt-6 overflow-hidden">
      <div className="flex flex-col md:flex-row justify-between items-center p-6 border-b border-slate-100 gap-4">
        <div>
            <h2 className="text-lg font-black text-slate-800 flex items-center gap-2">
                <Award size={22} className="text-blue-600 animate-bounce"/> Staff Performance Leaderboard
            </h2>
            <p className="text-xs text-slate-500 font-bold mt-1 uppercase tracking-widest">
              Live Priority & Performance Tracking ({selectedCountry})
            </p>
        </div>
        <div className="flex gap-3 w-full md:w-auto">
            <select value={dateRange} onChange={(e) => setDateRange(e.target.value)} className="border-2 border-slate-100 bg-slate-50 text-sm font-bold p-2.5 rounded-xl outline-none focus:border-blue-500 transition w-full md:w-auto cursor-pointer">
                <option value="today">Today</option>
                <option value="week">Last 7 Days</option>
                <option value="month">Last 30 Days</option>
            </select>
            <button onClick={handleDownloadPNG} disabled={isDownloading || responseStats.length === 0} className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-5 py-2.5 rounded-xl text-sm font-black shadow-md transition flex items-center justify-center gap-2 w-full md:w-auto whitespace-nowrap cursor-pointer">
                {isDownloading ? <Loader2 size={18} className="animate-spin" /> : <Download size={18} />}
                {isDownloading ? "Generating PNG..." : "Download Leaderboard"}
            </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <div ref={reportRef} className="p-6 bg-white min-w-[850px]">
          <div className="text-center mb-6 border-b-2 border-slate-100 pb-4">
              <h2 className="text-2xl font-black text-slate-800 uppercase tracking-wide">AL ISLAH INTERNATIONAL</h2>
              <p className="text-sm font-bold text-slate-500 mt-1">
                  Staff Performance Leaderboard (RL-1628) • Country: {selectedCountry} • Date: {new Date().toLocaleDateString('en-GB')}
              </p>
          </div>
          {loading ? (
            <div className="flex justify-center py-10"><Loader2 className="animate-spin text-blue-600" /></div>
          ) : responseStats.length === 0 ? (
            <div className="text-center py-10 text-slate-400 font-bold">No performance data found for this period.</div>
          ) : (
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="bg-slate-50 text-slate-500 font-black text-[10px] uppercase tracking-wider border-b border-slate-100">
                <tr>
                  <th className="px-4 py-3 text-center w-14">Rank</th>
                  <th className="px-4 py-3">Staff Member</th>
                  <th className="px-4 py-3 text-center">Assigned</th>
                  <th className="px-4 py-3 text-center">Updated / Called</th>
                  <th className="px-4 py-3 text-center">Uncalled (New)</th>
                  <th className="px-4 py-3 text-center">Conversion</th>
                  <th className="px-4 py-3 text-center">Avg. Speed</th>
                  <th className="px-4 py-3 text-center">Routing Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {responseStats.map((staff, idx) => (
                  <tr key={idx} className={`transition ${idx === 0 ? 'bg-amber-50/30' : staff.isBlocked ? 'bg-red-50/30' : 'hover:bg-blue-50/40'}`}>
                    <td className="px-4 py-4 text-center font-bold">{getRankBadge(idx)}</td>
                    <td className="px-4 py-4 font-black text-slate-900">{staff.username}</td>
                    <td className="px-4 py-4 text-center font-bold text-slate-600">{staff.totalAssigned}</td>
                    <td className="px-4 py-4 text-center">
                      <span className="bg-emerald-50 text-emerald-700 px-3 py-1 rounded-full font-black text-xs border border-emerald-200">
                        {staff.updatedLeads}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-center">
                      {staff.uncalledLeads >= 3 ? (
                        <span className="bg-red-100 text-red-700 px-2.5 py-1 rounded-full font-black text-xs border border-red-200 animate-pulse flex items-center justify-center gap-1 w-fit mx-auto">
                          <ShieldAlert size={12}/> {staff.uncalledLeads} (Blocked)
                        </span>
                      ) : (
                        <span className="font-bold text-slate-500">{staff.uncalledLeads}</span>
                      )}
                    </td>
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
                      <div className={`font-black text-sm ${staff.totalCalled === 0 ? 'text-slate-300' : 'text-blue-600'}`}>
                          {formatMinsToReadable(staff.avgResponseTime)}
                      </div>
                    </td>
                    <td className="px-4 py-4 text-center">
                      {staff.isBlocked ? (
                        <span className="bg-red-500 text-white px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider shadow-sm">
                          ❌ Lead Blocked
                        </span>
                      ) : idx < 3 ? (
                        <span className="bg-emerald-500 text-white px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider shadow-sm flex items-center gap-1 w-fit mx-auto">
                          ⚡ Top Priority ({staff.score} pts)
                        </span>
                      ) : (
                        <span className="bg-blue-50 text-blue-700 border border-blue-200 px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider">
                          Active ({staff.score} pts)
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {!loading && responseStats.length > 0 && (
              <div className="mt-6 text-center text-[10px] font-bold text-slate-400 uppercase tracking-widest border-t border-slate-100 pt-4">
                  Generated automatically by AI CRM System • AL ISLAH INTERNATIONAL (RL-1628)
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
function DetailedCallReport({ selectedCountry }: { selectedCountry: string }) {
  const [detailedLogs, setDetailedLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState("today");
  const reportRef = useRef<HTMLDivElement>(null);
  const [isDownloading, setIsDownloading] = useState(false);

  const fetchDetailedLogs = useCallback(async () => {
    setLoading(true);
    const now = new Date();
    let startDate = new Date();
    if (dateRange === "today") startDate.setHours(0, 0, 0, 0);
    else if (dateRange === "week") startDate.setDate(now.getDate() - 7);
    else if (dateRange === "month") startDate.setDate(now.getDate() - 30);

    try {
      let query = supabase
        .from('leads')
        .select('id, name, mobile, assigned_to, created_at')
        .gte('created_at', startDate.toISOString());

      if (selectedCountry) {
        query = query.eq('country', selectedCountry);
      }

      const { data: leads } = await query;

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
          const leadTime = new Date(lead.created_at).getTime();
          const callTime = new Date(firstCall.created_at).getTime();
          let diffMins = Math.max(0, (callTime - leadTime) / (1000 * 60)); 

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
  }, [dateRange, selectedCountry]);

  useEffect(() => {
    fetchDetailedLogs();
  }, [fetchDetailedLogs]);

  const handleDownloadPNG = async () => {
    if (!reportRef.current) return;
    setIsDownloading(true);
    try {
      const dataUrl = await toPng(reportRef.current, {
        cacheBust: true, backgroundColor: "#ffffff", pixelRatio: 2, style: { margin: "0" } 
      });
      const link = document.createElement("a");
      link.download = `Call_Response_Report_Al_Islah_${new Date().toLocaleDateString('en-GB')}.png`;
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
          <p className="text-xs text-slate-500 font-bold mt-1 uppercase tracking-widest">
            Performance Log ({selectedCountry})
          </p>
        </div>
        <div className="flex gap-3 w-full md:w-auto">
          <select value={dateRange} onChange={(e) => setDateRange(e.target.value)} className="border-2 border-slate-100 bg-slate-50 text-sm font-bold p-2.5 rounded-xl outline-none focus:border-emerald-500 transition w-full md:w-auto cursor-pointer">
            <option value="today">Today's Report</option>
            <option value="week">Last 7 Days</option>
            <option value="month">Last 30 Days</option>
          </select>
          <button onClick={handleDownloadPNG} disabled={isDownloading || detailedLogs.length === 0} className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-5 py-2.5 rounded-xl text-sm font-black shadow-md transition flex items-center justify-center gap-2 w-full md:w-auto whitespace-nowrap cursor-pointer">
            {isDownloading ? <Loader2 size={18} className="animate-spin" /> : <Download size={18} />}
            {isDownloading ? "Generating PNG..." : "Download Log PNG"}
          </button>
        </div>
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <div ref={reportRef} className="p-6 bg-white min-w-[800px]">
          <div className="text-center mb-6 border-b-2 border-slate-100 pb-4">
              <h2 className="text-2xl font-black text-slate-800 uppercase tracking-wide">AL ISLAH INTERNATIONAL</h2>
              <p className="text-sm font-bold text-slate-500 mt-1">
                  Staff Performance Call Report (RL-1628) • Country: {selectedCountry} • Date: {new Date().toLocaleDateString('en-GB')}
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
                  Generated automatically by AI CRM System • AL ISLAH INTERNATIONAL (RL-1628)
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
  const { selectedCountry } = useCountry();

  return (
    <div className="w-full max-w-7xl mx-auto p-4 md:p-6 pb-20 font-sans">
      <div className="mb-6">
        <p className="text-[10px] text-slate-400 uppercase font-bold tracking-widest mb-1">Performance Monitoring</p>
        <h1 className="text-2xl font-black text-slate-800">
          Activity Reports <span className="text-blue-600 text-xl">({selectedCountry})</span>
        </h1>
      </div>
      <LeadResponseAnalytics selectedCountry={selectedCountry} />
      <DetailedCallReport selectedCountry={selectedCountry} />
    </div>
  );
}