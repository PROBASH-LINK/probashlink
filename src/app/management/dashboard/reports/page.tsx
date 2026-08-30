// ফাইল পাথ: src/app/management/dashboard/reports/page.tsx
"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { useCountry } from "@/context/CountryContext"; 
import { Loader2, Zap, PhoneCall, Award, ShieldAlert, RefreshCw, Send, Rocket, CheckCircle2, Plane, FileText, UserCheck, Calendar } from "lucide-react";
import { toPng } from "html-to-image";
import toast, { Toaster } from "react-hot-toast";

function getDhakaStartDateIso(range: string) {
  const now = new Date();
  const dhakaDateStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(now);
  const startOfDay = new Date(`${dhakaDateStr}T00:00:00+06:00`);

  if (range === "week") startOfDay.setDate(startOfDay.getDate() - 7);
  else if (range === "month") startOfDay.setDate(startOfDay.getDate() - 30);

  return startOfDay.toISOString();
}

// 🚀 রুল ১৬: Live Lead-to-Fly Pipeline Funnel Component
function LivePipelineFunnel({ selectedCountry }: { selectedCountry: string }) {
  const [pipeline, setPipeline] = useState<any>({
    total: 0,
    called: 0,
    visited: 0,
    passport: 0,
    medical: 0,
    visa: 0,
    flight: 0
  });

  const fetchPipeline = useCallback(async () => {
    const startDateIso = getDhakaStartDateIso("today");
    let query = supabase.from('leads').select('status, visit_date').gte('created_at', startDateIso);

    if (selectedCountry && selectedCountry !== "All") {
      query = query.or(`country.eq."${selectedCountry}",target_country.eq."${selectedCountry}",admin.eq."${selectedCountry}",admin.eq."AL ISLAH INT"`);
    }

    const { data: leads } = await query;
    if (leads) {
      setPipeline({
        total: leads.length,
        called: leads.filter(l => l.status !== 'New').length,
        visited: leads.filter(l => l.status === 'Will Visit Office' || l.visit_date).length,
        passport: leads.filter(l => l.status === 'Passport Received' || l.status === 'Interested').length,
        medical: leads.filter(l => l.status === 'Medical Passed').length,
        visa: leads.filter(l => l.status === 'Visa Issued').length,
        flight: leads.filter(l => l.status === 'Flight Done').length,
      });
    }
  }, [selectedCountry]);

  useEffect(() => {
    fetchPipeline();
    const interval = setInterval(fetchPipeline, 15000);
    return () => clearInterval(interval);
  }, [fetchPipeline]);

  const stages = [
    { label: "New Leads", count: pipeline.total, icon: FileText, color: "bg-blue-50 text-blue-600 border-blue-200" },
    { label: "Calls Done", count: pipeline.called, icon: PhoneCall, color: "bg-indigo-50 text-indigo-600 border-indigo-200" },
    { label: "Office Visit", count: pipeline.visited, icon: Calendar, color: "bg-amber-50 text-amber-600 border-amber-200" },
    { label: "Passport", count: pipeline.passport, icon: UserCheck, color: "bg-emerald-50 text-emerald-600 border-emerald-200" },
    { label: "Medical", count: pipeline.medical, icon: CheckCircle2, color: "bg-teal-50 text-teal-600 border-teal-200" },
    { label: "Visa Issued", count: pipeline.visa, icon: Award, color: "bg-purple-50 text-purple-600 border-purple-200" },
    { label: "Flight Done", count: pipeline.flight, icon: Plane, color: "bg-emerald-500 text-white border-emerald-600" },
  ];

  return (
    <div className="bg-white rounded-2xl shadow-sm border p-6 mb-6">
      <h2 className="text-sm font-black text-slate-800 uppercase tracking-widest mb-4 flex items-center gap-2">
        <Plane size={18} className="text-blue-600" /> Live Lead-to-Fly Pipeline ({selectedCountry})
      </h2>
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {stages.map((st, i) => {
          const Icon = st.icon;
          return (
            <div key={i} className={`p-4 rounded-xl border flex flex-col items-center justify-center text-center ${st.color}`}>
              <Icon size={20} className="mb-1 opacity-80" />
              <span className="text-2xl font-black">{st.count}</span>
              <span className="text-[10px] font-bold uppercase tracking-tight mt-1">{st.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// 🏆 রুল ১০: Leaderboard & Rocket Closer Badge
function LeadResponseAnalytics({ selectedCountry }: { selectedCountry: string }) {
  const [responseStats, setResponseStats] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState("today");
  
  const reportRef = useRef<HTMLDivElement>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isSendingWA, setIsSendingWA] = useState(false);

  const fetchResponseTimeData = useCallback(async () => {
    setLoading(true);
    const startDateIso = getDhakaStartDateIso(dateRange);

    try {
      const { data: staffList } = await supabase
        .from('staff_list')
        .select('id, name, username, phone, on_ad, admin');

      let query = supabase.from('leads').select('*').gte('created_at', startDateIso);

      if (selectedCountry && selectedCountry !== "All") {
        query = query.or(`country.eq."${selectedCountry}",target_country.eq."${selectedCountry}",admin.eq."${selectedCountry}",admin.eq."AL ISLAH INT"`);
      }

      const { data: leads } = await query;
      const { data: calls } = await supabase.from('lead_call_logs').select('*').gte('created_at', startDateIso);

      const staffData: Record<string, any> = {};

      (staffList || []).forEach(staff => {
        const staffKey = (staff.username || staff.name || '').toLowerCase().trim();
        if (staffKey) {
          staffData[staffKey] = {
            username: staff.username || staff.name,
            totalAssigned: 0,
            totalCalled: 0,
            uncalledLeads: 0,
            updatedLeads: 0,
            totalResponseTimeMins: 0,
            totalInterested: 0,
            on_ad: staff.on_ad
          };
        }
      });

      if (leads) {
        leads.forEach(lead => {
          const staffRaw = lead.assigned_to || "Unassigned";
          const staffKey = staffRaw.toLowerCase().trim();

          if (!staffData[staffKey]) {
            staffData[staffKey] = { 
              username: staffRaw, 
              totalAssigned: 0, 
              totalCalled: 0, 
              uncalledLeads: 0,
              updatedLeads: 0,
              totalResponseTimeMins: 0,
              totalInterested: 0,
              on_ad: true 
            };
          }
          
          staffData[staffKey].totalAssigned += 1;

          if (lead.status === "New") staffData[staffKey].uncalledLeads += 1;
          else staffData[staffKey].updatedLeads += 1;

          if (lead.status === "Interested" || lead.status === "Will Visit Office") {
            staffData[staffKey].totalInterested += 1;
          }

          const firstCall = calls?.find(c => String(c.lead_id) === String(lead.id));
          if (firstCall) {
            const leadTime = new Date(lead.created_at).getTime();
            const callTime = new Date(firstCall.created_at).getTime();
            staffData[staffKey].totalCalled += 1;
            staffData[staffKey].totalResponseTimeMins += Math.max(0, (callTime - leadTime) / (1000 * 60));
          }
        });
      }

      const formattedData = Object.values(staffData)
        .filter((s: any) => s.totalAssigned > 0 || s.on_ad)
        .map((s: any) => {
          const avgMins = s.totalCalled > 0 ? Math.round(s.totalResponseTimeMins / s.totalCalled) : 0;
          const convRate = s.totalAssigned > 0 ? Math.round((s.totalInterested / s.totalAssigned) * 100) : 0;
          
          let score = 100 - (s.uncalledLeads * 30) + (s.updatedLeads * 25) + (s.totalCalled * 15);
          score = Math.max(1, score);
          const isBlocked = s.uncalledLeads >= 5;

          // 🚀 রুল ১০: ২০টির বেশি ফাইল ওপেন করলে Rocket Closer ব্যাজ
          const isRocketCloser = s.updatedLeads >= 20;

          return { 
            ...s, 
            avgResponseTime: avgMins,
            conversionRate: convRate,
            score,
            isBlocked,
            isRocketCloser
          };
        });

      const sortedResult = formattedData.sort((a: any, b: any) => {
        if (a.isBlocked !== b.isBlocked) return a.isBlocked ? 1 : -1;
        if (a.uncalledLeads !== b.uncalledLeads) return a.uncalledLeads - b.uncalledLeads;
        if (b.score !== a.score) return b.score - a.score;
        if (b.conversionRate !== a.conversionRate) return b.conversionRate - a.conversionRate;
        const aTime = a.totalCalled > 0 ? a.avgResponseTime : 999999;
        const bTime = b.totalCalled > 0 ? b.avgResponseTime : 999999;
        return aTime - bTime;
      });

      setResponseStats(sortedResult);
    } catch (error) {
      console.error(error);
    }
    setLoading(false);
  }, [dateRange, selectedCountry]);

  useEffect(() => {
    fetchResponseTimeData();
    const interval = setInterval(fetchResponseTimeData, 15000);
    return () => clearInterval(interval);
  }, [fetchResponseTimeData]);

  const handleDownloadPNG = async () => {
    if (!reportRef.current) return;
    setIsDownloading(true);
    try {
      const dataUrl = await toPng(reportRef.current, { cacheBust: true, backgroundColor: "#ffffff", pixelRatio: 2 });
      const link = document.createElement("a");
      link.download = `Leaderboard_${Date.now()}.png`;
      link.href = dataUrl;
      link.click();
    } finally {
      setIsDownloading(false);
    }
  };

  const handleSendWAGroup = async () => {
    if (!reportRef.current) return;
    setIsSendingWA(true);
    const toastId = toast.loading("WhatsApp গ্রুপে পাঠানো হচ্ছে...");

    try {
      const dataUrl = await toPng(reportRef.current, { cacheBust: true, backgroundColor: "#ffffff", pixelRatio: 2 });
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const fileName = `live_report_${Date.now()}.png`;

      await supabase.storage.from('receipts').upload(fileName, blob, { contentType: 'image/png', upsert: true });
      const { data: publicUrlData } = supabase.storage.from('receipts').getPublicUrl(fileName);

      const liveTimeStr = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Dhaka', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date());
      const caption = `📊 *Live Performance Update* (${liveTimeStr})\n🏢 AL ISLAH INT. (RL-1628)`;

      const waParams = new URLSearchParams();
      waParams.append('token', 'j4wmrhbthtv5m0w5');
      waParams.append('to', '120363071218491589@g.us');
      waParams.append('image', publicUrlData.publicUrl);
      waParams.append('caption', caption);

      await fetch(`https://api.ultramsg.com/instance165313/messages/image`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: waParams.toString()
      });

      toast.success("WhatsApp গ্রুপে সফলভাবে পাঠানো হয়েছে!", { id: toastId });
    } catch {
      toast.error("মেসেজ পাঠাতে ব্যর্থ হয়েছে!", { id: toastId });
    } finally {
      setIsSendingWA(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border overflow-hidden">
      <div className="flex flex-col md:flex-row justify-between items-center p-6 border-b border-slate-100 gap-4">
        <div>
            <h2 className="text-lg font-black text-slate-800 flex items-center gap-2">
                <Award size={22} className="text-blue-600"/> Staff Performance Leaderboard
            </h2>
            <p className="text-xs text-slate-500 font-bold mt-1 uppercase tracking-widest">
              Live Priority & Tracking ({selectedCountry})
            </p>
        </div>
        <div className="flex flex-wrap gap-2.5 w-full md:w-auto items-center">
            <select value={dateRange} onChange={(e) => setDateRange(e.target.value)} className="border-2 border-slate-100 bg-slate-50 text-sm font-bold p-2.5 rounded-xl outline-none">
                <option value="today">Today (12 AM - 12 AM)</option>
                <option value="week">Last 7 Days</option>
                <option value="month">Last 30 Days</option>
            </select>
            <button onClick={fetchResponseTimeData} className="p-2.5 bg-gray-100 hover:bg-gray-200 rounded-xl">
                <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            </button>
            <button onClick={handleDownloadPNG} disabled={isDownloading} className="bg-blue-600 text-white px-5 py-2.5 rounded-xl text-sm font-black flex items-center gap-2">
                {isDownloading ? <Loader2 size={18} className="animate-spin" /> : "Download PNG"}
            </button>
            <button onClick={handleSendWAGroup} disabled={isSendingWA} className="bg-emerald-600 text-white px-5 py-2.5 rounded-xl text-sm font-black flex items-center gap-2">
                {isSendingWA ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
                Send WA Group
            </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <div ref={reportRef} className="p-6 bg-white min-w-[850px]">
          <div className="text-center mb-6 border-b-2 border-slate-100 pb-4">
              <h2 className="text-2xl font-black text-slate-800 uppercase tracking-wide">AL ISLAH INTERNATIONAL</h2>
              <p className="text-sm font-bold text-slate-500 mt-1">
                  Staff Performance Leaderboard (RL-1628) • Country: {selectedCountry} • Date: {new Date().toLocaleDateString('en-GB', { timeZone: 'Asia/Dhaka' })}
              </p>
          </div>

          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-slate-50 text-slate-500 font-black text-[10px] uppercase tracking-wider border-b border-slate-100">
              <tr>
                <th className="px-4 py-3 text-center">Rank</th>
                <th className="px-4 py-3">Staff Member</th>
                <th className="px-4 py-3 text-center">Assigned</th>
                <th className="px-4 py-3 text-center">Updated</th>
                <th className="px-4 py-3 text-center">Uncalled (New)</th>
                <th className="px-4 py-3 text-center">Conversion</th>
                <th className="px-4 py-3 text-center">Avg. Speed</th>
                <th className="px-4 py-3 text-center">Routing Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {responseStats.map((staff, idx) => (
                <tr key={idx} className={staff.isBlocked ? 'bg-red-50/40 border-l-4 border-red-500' : 'hover:bg-slate-50'}>
                  <td className="px-4 py-4 text-center font-bold">
                    {staff.isBlocked ? `#${idx + 1}` : idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}
                  </td>
                  <td className="px-4 py-4 font-black text-slate-900 flex items-center gap-2">
                    {staff.username}
                    {/* 🚀 রুল ১০: Rocket Closer ব্যাজ */}
                    {staff.isRocketCloser && (
                      <span className="bg-amber-100 text-amber-800 text-[10px] px-2 py-0.5 rounded-md flex items-center gap-1 font-bold">
                        <Rocket size={12} className="text-amber-600" /> Rocket Closer
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-4 text-center font-bold">{staff.totalAssigned}</td>
                  <td className="px-4 py-4 text-center">
                    <span className="bg-emerald-50 text-emerald-700 px-3 py-1 rounded-full font-black text-xs border border-emerald-200">
                      {staff.updatedLeads}
                    </span>
                  </td>
                  <td className="px-4 py-4 text-center">
                    {staff.uncalledLeads >= 5 ? (
                      <span className="bg-red-100 text-red-700 px-2.5 py-1 rounded-full font-black text-xs border border-red-200 flex items-center justify-center gap-1 w-fit mx-auto">
                        <ShieldAlert size={12}/> {staff.uncalledLeads} (Blocked)
                      </span>
                    ) : (
                      <span className="font-bold text-slate-700 bg-slate-100 px-2.5 py-0.5 rounded-full">{staff.uncalledLeads}</span>
                    )}
                  </td>
                  <td className="px-4 py-4 text-center font-black text-emerald-600">{staff.conversionRate}%</td>
                  <td className="px-4 py-4 text-center font-black text-blue-600">{staff.avgResponseTime} Min</td>
                  <td className="px-4 py-4 text-center">
                    {staff.isBlocked ? (
                      <span className="bg-red-500 text-white px-2.5 py-1 rounded-lg text-[10px] font-black uppercase">
                        ❌ Blocked ({staff.uncalledLeads} New)
                      </span>
                    ) : (
                      <span className="bg-blue-50 text-blue-700 border border-blue-200 px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase">
                        Active ({staff.score} pts)
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default function ReportsPage() {
  const { selectedCountry } = useCountry();
  return (
    <div className="w-full max-w-7xl mx-auto p-4 md:p-6 pb-20 font-sans">
      <Toaster position="top-center" />
      <div className="mb-6">
        <h1 className="text-2xl font-black text-slate-800">Activity Reports & Pipeline</h1>
      </div>
      <LivePipelineFunnel selectedCountry={selectedCountry} />
      <LeadResponseAnalytics selectedCountry={selectedCountry} />
    </div>
  );
}