"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";

export default function RemoteDashboardPage() {
  const [loading, setLoading] = useState(true);
  const[currentUser, setCurrentUser] = useState<any>(null);

  // রিয়েল ডাটা স্টোর করার জন্য স্টেট
  const[stats, setStats] = useState({
      newLeads: 0,
      calling: 0,
      interviewSet: 0,
      sentToHq: 0,
      medicalFit: 0,
      completedFiles: 0,
      expectedComm: 0,
      clearedComm: 0
  });

  useEffect(() => {
    const fetchDashboardData = async () => {
        const session = localStorage.getItem("currentUser");
        if (!session) return;
        
        const user = JSON.parse(session);
        setCurrentUser(user);

        // ১. Leads ডাটাবেস থেকে লিডের স্ট্যাটাস আনা
        const { data: leadsData } = await supabase
            .from('leads')
            .select('status')
            .eq('assigned_to', user.username)
            .eq('source', 'remote');

        let newLeadsCount = 0;
        let callingCount = 0;

        if (leadsData) {
            newLeadsCount = leadsData.filter(l => l.status === 'New').length;
            // যারা Verified, Contacted বা Interested তাদেরকে Calling/Pipeline এ রাখা হলো
            callingCount = leadsData.filter(l =>['Contacted', 'Verified', 'Interested'].includes(l.status)).length;
        }

        // ২. Interview ডাটাবেস থেকে ইন্টারভিউ এবং কমিশনের স্ট্যাটাস আনা
        const { data: interviewsData } = await supabase
            .from('interview_list')
            .select('result')
            .eq('staff_ref', user.name);

        let interviewSetCount = 0;
        let sentToHqCount = 0;
        let medicalFitCount = 0;
        let clearedFilesCount = 0;

        if (interviewsData) {
            interviewSetCount = interviewsData.filter(i => i.result === 'Pending').length;
            sentToHqCount = interviewsData.filter(i => i.result === 'Sent to HQ').length;
            
            // Medical Fit = Passed, Withdraw Requested, Commission Cleared 
            medicalFitCount = interviewsData.filter(i =>['PASSED', 'Withdraw Requested', 'Commission Cleared'].includes(i.result)).length;
            
            clearedFilesCount = interviewsData.filter(i => i.result === 'Commission Cleared').length;
        }

        // স্টেট আপডেট
        setStats({
            newLeads: newLeadsCount,
            calling: callingCount,
            interviewSet: interviewSetCount,
            sentToHq: sentToHqCount,
            medicalFit: medicalFitCount,
            completedFiles: clearedFilesCount,
            expectedComm: sentToHqCount * 3000,
            clearedComm: clearedFilesCount * 3000
        });

        setLoading(false);
    };

    fetchDashboardData();
  },[]);

  // প্রোগ্রেস বার ডাইনামিক করার লজিক (ম্যাক্সিমাম ভ্যালুর ওপর ভিত্তি করে পার্সেন্টেজ)
  const getPercentage = (value: number, max: number) => `${Math.min(100, (value / max) * 100)}%`;

  return (
    <div className="animate-in fade-in duration-500">
      
      {/* ব্লু হিরো ব্যানার */}
      <div className="bg-gradient-to-r from-blue-600 to-indigo-700 rounded-2xl p-8 text-white flex flex-col md:flex-row items-center justify-between shadow-lg shadow-blue-200 mb-8 relative overflow-hidden">
        <div className="absolute right-0 top-0 w-64 h-64 bg-white/10 rounded-full blur-3xl translate-x-1/2 -translate-y-1/2 pointer-events-none"></div>
        
        <div className="relative z-10 mb-6 md:mb-0">
          <p className="text-blue-200 text-[10px] font-black uppercase tracking-widest mb-1">OVERVIEW DASHBOARD</p>
          <h1 className="text-3xl md:text-4xl font-black mb-1">
              Good Morning, {currentUser?.name?.split(' ')[0] || "Partner"}
          </h1>
          <p className="text-blue-100 text-sm font-medium">Instant insights from your leads and commissions.</p>
        </div>
        
        <div className="relative z-10 flex gap-3">
          <Link href="/remote/dashboard/leads" className="px-5 py-3 bg-white/10 hover:bg-white/20 border border-white/20 rounded-xl text-sm font-bold backdrop-blur-sm transition">
            View My Leads
          </Link>
          <Link href="/remote/dashboard/interviews" className="px-5 py-3 bg-white text-blue-700 rounded-xl text-sm font-black shadow-sm hover:scale-105 transition active:scale-95 flex items-center gap-2">
            <span>📅</span> Schedule Interview
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 animate-pulse">
            {[...Array(8)].map((_, i) => <div key={i} className="h-32 bg-white rounded-2xl shadow-sm border border-slate-100"></div>)}
        </div>
      ) : (
        <>
            {/* === সেকশন ১: INITIAL PROCESSING === */}
            <div className="mb-8">
                <h3 className="text-[11px] font-black text-slate-400 uppercase tracking-widest mb-4 ml-1">Initial Processing (Pipeline)</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <StatCard title="NEW LEADS" count={stats.newLeads} icon="📋" color="blue" percentage={getPercentage(stats.newLeads, 50)} />
                    <StatCard title="CALLING / ACTIVE" count={stats.calling} icon="🗣️" color="purple" percentage={getPercentage(stats.calling, 50)} />
                    <StatCard title="INTERVIEW SET" count={stats.interviewSet} icon="📅" color="orange" percentage={getPercentage(stats.interviewSet, 20)} />
                    <StatCard title="SENT TO HQ" count={stats.sentToHq} icon="🏢" color="indigo" percentage={getPercentage(stats.sentToHq, 20)} />
                </div>
            </div>

            {/* === সেকশন ২: HQ UPDATES === */}
            <div className="mb-8">
                <h3 className="text-[11px] font-black text-slate-400 uppercase tracking-widest mb-4 ml-1">HQ Updates & Medical</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <StatCard title="WAITING MEDICAL" count={stats.sentToHq} icon="⏳" color="yellow" percentage={getPercentage(stats.sentToHq, 20)} />
                    <StatCard title="MEDICAL FIT" count={stats.medicalFit} icon="🏥" color="green" percentage={getPercentage(stats.medicalFit, 20)} />
                    <StatCard title="VISA PROCESSING" count={stats.medicalFit - stats.completedFiles} icon="✈️" color="teal" percentage={getPercentage(stats.medicalFit, 20)} />
                    <StatCard title="COMPLETED" count={stats.completedFiles} icon="✅" color="emerald" percentage={getPercentage(stats.completedFiles, 20)} />
                </div>
            </div>

            {/* === সেকশন ৩: FINANCIALS === */}
            <div className="mb-8">
                <h3 className="text-[11px] font-black text-slate-400 uppercase tracking-widest mb-4 ml-1">Wallet & Finance</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <StatCard title="EXPECTED COMM. 🔒" count={`৳ ${stats.expectedComm.toLocaleString()}`} icon="💭" color="slate" percentage={getPercentage(stats.expectedComm, 30000)} />
                    <StatCard title="CLEARED COMM. 🎉" count={`৳ ${stats.clearedComm.toLocaleString()}`} icon="💰" color="green" percentage={getPercentage(stats.clearedComm, 30000)} />
                </div>
            </div>
        </>
      )}

    </div>
  );
}

// === স্ট্যাট কার্ড কম্পোনেন্ট ===
function StatCard({ title, count, icon, color, percentage }: any) {
  const colors: any = {
    blue: "text-blue-600 bg-blue-500",
    purple: "text-purple-600 bg-purple-500",
    orange: "text-orange-500 bg-orange-500",
    indigo: "text-indigo-600 bg-indigo-500",
    yellow: "text-yellow-600 bg-yellow-500",
    green: "text-green-500 bg-green-500",
    teal: "text-teal-500 bg-teal-500",
    emerald: "text-emerald-600 bg-emerald-500",
    slate: "text-slate-600 bg-slate-500",
  };

  const textColor = colors[color].split(" ")[0];
  const bgColor = colors[color].split(" ")[1];

  return (
    <div className="bg-white rounded-[1rem] p-5 shadow-[0_2px_10px_rgba(0,0,0,0.02)] border border-slate-100 relative h-[120px] flex flex-col justify-between group hover:shadow-md transition-shadow cursor-pointer">
      <div className="flex justify-between items-start">
        <h4 className={`text-[10px] font-black uppercase tracking-wider ${textColor}`}>{title}</h4>
        <div className="w-8 h-8 bg-slate-50 rounded-lg flex items-center justify-center text-sm shadow-sm border border-slate-100">
          {icon}
        </div>
      </div>
      <div>
        <h2 className={`text-3xl font-black ${textColor}`}>{count}</h2>
      </div>
      <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-2">
        <div className={`h-full ${bgColor} rounded-full transition-all duration-1000 ease-out`} style={{ width: percentage }}></div>
      </div>
    </div>
  );
}