"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";

export default function AdminDashboard() {
  
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [counts, setCounts] = useState({
    registered: 0,
    interviewed: 0,
    medicalDone: 0,
    visaAdvise: 0,
    submittedSev: 0,
    sevReceived: 0,
    submittedPermission: 0,
    immigrationClearance: 0,
    flightConfirmed: 0,
    ticket: 0,
    accountCleared: 0,
    orientation: 0,
    completed: 0,
    policeClearance: 0,
    biometric: 0,
    mofa: 0,
    visaStamping: 0,
    workPermit: 0,
    manpowerCard: 0,
    flightScheduled: 0
  });

  // === গ্রিটিংস ===
  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good Morning";
    if (hour < 18) return "Good Afternoon";
    return "Good Evening";
  };

  // === ডাটা ফেচিং ===
  useEffect(() => {
    const fetchDashboardData = async () => {
      const user = JSON.parse(localStorage.getItem("currentUser") || "{}");
      setCurrentUser(user);

      let query = supabase.from('passport_list').select('*');
      if (user && user.role !== "Admin" && user.role !== "HR") {
          query = query.eq('staff', user.name);
      }
      const { data: passports } = await query;
      const myPassports = passports || [];

      let interviewQuery = supabase.from('interview_list').select('*');
      if (user && user.role !== "Admin" && user.role !== "HR") {
          interviewQuery = interviewQuery.eq('staff_ref', user.name);
      }
      const { data: interviews } = await interviewQuery;
      const myInterviews = interviews || [];

      setCounts({
        registered: myPassports.length,
        interviewed: myInterviews.length,
        medicalDone: myPassports.filter((p: any) => p.medical_status === "FIT").length,
        policeClearance: myPassports.filter((p: any) => p.police_status === "YES").length,
        mofa: myPassports.filter((p: any) => p.mofa_status === "DONE").length,
        biometric: myPassports.filter((p: any) => p.tasheer_status === "DONE").length,
        visaStamping: myPassports.filter((p: any) => p.visa_status === "DONE").length,
        visaAdvise: myPassports.filter((p: any) => p.visa_status === "DONE").length,
        submittedSev: myPassports.filter((p: any) => p.status === "Submitted").length,
        sevReceived: myPassports.filter((p: any) => p.status === "Received").length,
        submittedPermission: myPassports.filter((p: any) => p.bmet_status === "Processing").length,
        immigrationClearance: myPassports.filter((p: any) => p.bmet_status === "COMPLETE").length,
        flightScheduled: myPassports.filter((p: any) => p.ticket_status === "BOOKING").length,
        flightConfirmed: myPassports.filter((p: any) => p.status === "Flight Confirmed").length,
        ticket: myPassports.filter((p: any) => p.ticket_status === "ISSUE").length,
        accountCleared: myPassports.filter((p: any) => Number(p.due) <= 0 && Number(p.amount) > 0).length,
        workPermit: myPassports.filter((p: any) => p.status === "Work Permit").length,
        manpowerCard: myPassports.filter((p: any) => p.bmet_status === "COMPLETE").length,
        orientation: myPassports.filter((p: any) => p.status === "Orientation").length,
        completed: myPassports.filter((p: any) => p.status === "Completed").length,
      });

      setLoading(false);
    };

    fetchDashboardData();
  }, []);

  // === গ্রুপড স্ট্যাটস কনফিগারেশন ===
  const statGroups = [
    {
        title: "Initial Processing",
        items: [
            { title: "Registered", count: counts.registered, color: "text-blue-600", bg: "bg-blue-50/50", border: "border-blue-100", icon: "📋", link: "/management/dashboard/passports" },
            { title: "Interviewed", count: counts.interviewed, color: "text-purple-600", bg: "bg-purple-50/50", border: "border-purple-100", icon: "🗣️", link: "/management/dashboard/interview" },
            { title: "Medical FIT", count: counts.medicalDone, color: "text-green-600", bg: "bg-green-50/50", border: "border-green-100", icon: "🏥" },
            { title: "Police Clearance", count: counts.policeClearance, color: "text-indigo-600", bg: "bg-indigo-50/50", border: "border-indigo-100", icon: "👮" },
        ]
    },
    {
        title: "Visa & Embassies",
        items: [
            { title: "Biometric", count: counts.biometric, color: "text-orange-600", bg: "bg-orange-50/50", border: "border-orange-100", icon: "☝️" },
            { title: "Mofa Attest", count: counts.mofa, color: "text-teal-600", bg: "bg-teal-50/50", border: "border-teal-100", icon: "📜" },
            { title: "Visa Stamping", count: counts.visaStamping, color: "text-emerald-600", bg: "bg-emerald-50/50", border: "border-emerald-100", icon: "✅" },
            { title: "Visa Advise", count: counts.visaAdvise, color: "text-yellow-600", bg: "bg-yellow-50/50", border: "border-yellow-100", icon: "🎫" },
        ]
    },
    {
        title: "Manpower & Govt.",
        items: [
            { title: "Work Permit", count: counts.workPermit, color: "text-rose-600", bg: "bg-rose-50/50", border: "border-rose-100", icon: "📝" },
            { title: "BMET Permission", count: counts.submittedPermission, color: "text-slate-600", bg: "bg-slate-50/50", border: "border-slate-100", icon: "📁" },
            { title: "Manpower Card", count: counts.manpowerCard, color: "text-lime-600", bg: "bg-lime-50/50", border: "border-lime-100", icon: "🪪" },
            { title: "Immigration", count: counts.immigrationClearance, color: "text-violet-600", bg: "bg-violet-50/50", border: "border-violet-100", icon: "🛂" },
        ]
    },
    {
        title: "Flight & Accounts",
        items: [
            { title: "Flight Schedule", count: counts.flightScheduled, color: "text-sky-600", bg: "bg-sky-50/50", border: "border-sky-100", icon: "🗓️" },
            { title: "Ticket Issued", count: counts.ticket, color: "text-fuchsia-600", bg: "bg-fuchsia-50/50", border: "border-fuchsia-100", icon: "🎟️" },
            { title: "Flight Confirmed", count: counts.flightConfirmed, color: "text-orange-700", bg: "bg-orange-100", border: "border-orange-200", icon: "✈️" },
            { title: "Account Cleared", count: counts.accountCleared, color: "text-green-700", bg: "bg-green-100", border: "border-green-200", icon: "💰" },
        ]
    }
  ];

  return (
    <div className="w-full pb-20">
      
      {/* === Header Section === */}
      <div className="mb-8 bg-gradient-to-r from-blue-600 to-indigo-700 rounded-3xl p-8 text-white shadow-xl relative overflow-hidden">
        {/* Background Patterns */}
        <div className="absolute top-0 right-0 w-64 h-64 bg-white opacity-5 rounded-full -mr-20 -mt-20"></div>
        <div className="absolute bottom-0 left-0 w-40 h-40 bg-white opacity-5 rounded-full -ml-10 -mb-10"></div>
        
        <div className="relative z-10 flex flex-col md:flex-row justify-between items-center gap-6">
            <div>
                <p className="text-blue-200 font-bold uppercase text-xs tracking-widest mb-2">Overview Dashboard</p>
                <h1 className="text-3xl md:text-4xl font-extrabold mb-2">
                    {getGreeting()}, {currentUser?.name?.split(' ')[0] || "Admin"}
                </h1>
                <p className="text-blue-100 opacity-90">Here's what's happening with your applications today.</p>
            </div>
            
            <div className="flex gap-3">
                <Link href="/management/dashboard/passports" className="bg-white/10 hover:bg-white/20 backdrop-blur-md px-5 py-3 rounded-xl font-bold text-sm transition border border-white/20 flex items-center gap-2">
                    <span>📚</span> View Passports
                </Link>
                <Link href="/management/dashboard/interview" className="bg-white text-blue-700 hover:bg-blue-50 px-5 py-3 rounded-xl font-bold text-sm transition shadow-lg flex items-center gap-2">
                    <span>📅</span> Schedule Interview
                </Link>
            </div>
        </div>
      </div>

      {/* === Stats Grid === */}
      {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
             {[...Array(8)].map((_, i) => (
                 <div key={i} className="h-32 bg-gray-100 rounded-2xl animate-pulse"></div>
             ))}
          </div>
      ) : (
          <div className="space-y-8">
            {statGroups.map((group, groupIndex) => (
                <div key={groupIndex} className="animate-in fade-in slide-in-from-bottom-4 duration-500" style={{ animationDelay: `${groupIndex * 100}ms` }}>
                    <h3 className="text-gray-500 font-bold text-xs uppercase tracking-widest mb-4 ml-1">{group.title}</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        {group.items.map((item, index) => {
                            const Card = (
                                <div className={`group relative p-5 rounded-2xl border ${item.border} ${item.bg} hover:shadow-lg transition-all duration-300 hover:-translate-y-1 h-full cursor-default`}>
                                    <div className="flex justify-between items-start">
                                        <div>
                                            <p className={`text-xs font-bold uppercase tracking-wider opacity-60 mb-1 ${item.color}`}>{item.title}</p>
                                            <h3 className={`text-3xl font-extrabold ${item.color} group-hover:scale-110 origin-left transition-transform duration-300`}>
                                                {item.count}
                                            </h3>
                                        </div>
                                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-xl bg-white shadow-sm group-hover:rotate-12 transition-transform duration-300`}>
                                            {item.icon}
                                        </div>
                                    </div>
                                    {/* Progress Bar Visual (Fake) */}
                                    <div className="w-full bg-gray-200/50 h-1.5 rounded-full mt-4 overflow-hidden">
                                        <div className={`h-full rounded-full ${item.color.replace('text-', 'bg-')} opacity-50 w-2/3`}></div>
                                    </div>
                                </div>
                            );

                            return item.link ? (
                                <Link key={index} href={item.link} className="block h-full">
                                    {Card}
                                </Link>
                            ) : (
                                <div key={index} className="h-full">{Card}</div>
                            );
                        })}
                    </div>
                </div>
            ))}
          </div>
      )}

      {/* Footer Info */}
      <div className="text-center text-xs text-gray-400 mt-12 pb-6 border-t border-gray-100 pt-6">
        <p>Live Database Synchronization Active • Last updated: {new Date().toLocaleTimeString()}</p>
      </div>

    </div>
  );
}