"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function AdminDashboard() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<any>(null);
  const[loading, setLoading] = useState(true);
  
  // === 📢 Notice Board State ===
  const[activeNotices, setActiveNotices] = useState<any[]>([]);

  const [counts, setCounts] = useState({
    registered: 0, interviewed: 0, medicalDone: 0, visaAdvise: 0,
    submittedSev: 0, sevReceived: 0, submittedPermission: 0, immigrationClearance: 0,
    flightConfirmed: 0, ticket: 0, accountCleared: 0, orientation: 0,
    completed: 0, policeClearance: 0, biometric: 0, mofa: 0,
    visaStamping: 0, workPermit: 0, manpowerCard: 0, flightScheduled: 0
  });

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good Morning";
    if (hour < 18) return "Good Afternoon";
    return "Good Evening";
  };

  // === 📢 Notice Fetching Effect ===
  useEffect(() => {
    const fetchNotices = async () => {
        const { data } = await supabase.from('notices').select('*').order('id', { ascending: false });
        if (data && data.length > 0) setActiveNotices(data);
    };
    fetchNotices();
  },[]);

  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        const session = localStorage.getItem("currentUser");
        if (!session) {
          router.replace("/management/login");
          return;
        }
        const user = JSON.parse(session);
        setCurrentUser(user);

        const isStaff = user.role !== "Admin" && user.role !== "HR";

        // === সুপার ফাস্ট ডাটা ফেচিং (মাত্র ২ টি কল) ===
        const [passportsRes, interviewsRes] = await Promise.all([
          supabase
            .from("passport_list")
            .select("status, medical_status, police_status, mofa_status, tasheer_status, visa_status, bmet_status, ticket_status, due, amount, staff")
            .filter(isStaff ? "staff" : "id", isStaff ? "eq" : "neq", isStaff ? user.name : 0),
          supabase
            .from("interview_list")
            .select("staff_ref")
            .filter(isStaff ? "staff_ref" : "id", isStaff ? "eq" : "neq", isStaff ? user.name : 0)
        ]);

        const passports = passportsRes.data ||[];
        const interviews = interviewsRes.data ||[];

        // === ব্রাউজারে দ্রুত গণনা (Counting) ===
        const c = { ...counts, registered: passports.length, interviewed: interviews.length };
        
        passports.forEach((p: any) => {
          if (p.medical_status === "FIT") c.medicalDone++;
          if (p.police_status === "YES") c.policeClearance++;
          if (p.mofa_status === "DONE") c.mofa++;
          if (p.tasheer_status === "DONE") c.biometric++;
          if (p.visa_status === "DONE") { c.visaStamping++; c.visaAdvise++; }
          if (p.status === "Submitted") c.submittedSev++;
          if (p.status === "Received") c.sevReceived++;
          if (p.bmet_status === "Processing") c.submittedPermission++;
          if (p.bmet_status === "COMPLETE") { c.immigrationClearance++; c.manpowerCard++; }
          if (p.ticket_status === "BOOKING") c.flightScheduled++;
          if (p.status === "Flight Confirmed") c.flightConfirmed++;
          if (p.ticket_status === "ISSUE") c.ticket++;
          if (Number(p.due) <= 0 && Number(p.amount) > 0) c.accountCleared++;
          if (p.status === "Work Permit") c.workPermit++;
          if (p.status === "Orientation") c.orientation++;
          if (p.status === "Completed") c.completed++;
        });

        setCounts(c);
      } catch (err) {
        console.error("Fetch Error:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchDashboardData();
  }, [router]);

  // আপনার অরিজিনাল গ্রুপ কনফিগারেশন
  const statGroups =[
    {
        title: "Initial Processing",
        items:[
            { title: "Registered", count: counts.registered, color: "text-blue-600", bg: "bg-blue-50/50", border: "border-blue-100", icon: "📋", link: "/management/dashboard/passports" },
            { title: "Interviewed", count: counts.interviewed, color: "text-purple-600", bg: "bg-purple-50/50", border: "border-purple-100", icon: "🗣️", link: "/management/dashboard/interview" },
            { title: "Medical FIT", count: counts.medicalDone, color: "text-green-600", bg: "bg-green-50/50", border: "border-green-100", icon: "🏥" },
            { title: "Police Clearance", count: counts.policeClearance, color: "text-indigo-600", bg: "bg-indigo-50/50", border: "border-indigo-100", icon: "👮" },
        ]
    },
    {
        title: "Visa & Embassies",
        items:[
            { title: "Biometric", count: counts.biometric, color: "text-orange-600", bg: "bg-orange-50/50", border: "border-orange-100", icon: "☝️" },
            { title: "Mofa Attest", count: counts.mofa, color: "text-teal-600", bg: "bg-teal-50/50", border: "border-teal-100", icon: "📜" },
            { title: "Visa Stamping", count: counts.visaStamping, color: "text-emerald-600", bg: "bg-emerald-50/50", border: "border-emerald-100", icon: "✅" },
            { title: "Visa Advise", count: counts.visaAdvise, color: "text-yellow-600", bg: "bg-yellow-50/50", border: "border-yellow-100", icon: "🎫" },
        ]
    },
    {
        title: "Manpower & Govt.",
        items:[
            { title: "Work Permit", count: counts.workPermit, color: "text-rose-600", bg: "bg-rose-50/50", border: "border-rose-100", icon: "📝" },
            { title: "BMET Permission", count: counts.submittedPermission, color: "text-slate-600", bg: "bg-slate-50/50", border: "border-slate-100", icon: "📁" },
            { title: "Manpower Card", count: counts.manpowerCard, color: "text-lime-600", bg: "bg-lime-50/50", border: "border-lime-100", icon: "🪪" },
            { title: "Immigration", count: counts.immigrationClearance, color: "text-violet-600", bg: "bg-violet-50/50", border: "border-violet-100", icon: "🛂" },
        ]
    },
    {
        title: "Flight & Accounts",
        items:[
            { title: "Flight Schedule", count: counts.flightScheduled, color: "text-sky-600", bg: "bg-sky-50/50", border: "border-sky-100", icon: "🗓️" },
            { title: "Ticket Issued", count: counts.ticket, color: "text-fuchsia-600", bg: "bg-fuchsia-50/50", border: "border-fuchsia-100", icon: "🎟️" },
            { title: "Flight Confirmed", count: counts.flightConfirmed, color: "text-orange-700", bg: "bg-orange-100", border: "border-orange-200", icon: "✈️" },
            { title: "Account Cleared", count: counts.accountCleared, color: "text-green-700", bg: "bg-green-100", border: "border-green-200", icon: "💰" },
        ]
    }
  ];

  return (
    <div className="w-full pb-20">
      
     {/* === 📢 Urgent Notice Board (Marquee Scrolling) === */}
      {activeNotices.length > 0 && (
        <div className="mb-6 animate-in slide-in-from-top-4 duration-500">
            <div className="bg-red-50 border-y border-red-200 shadow-sm flex items-center overflow-hidden h-12">
                {/* Static Icon Part (Left Side) */}
                <div className="bg-red-600 text-white font-black text-xs md:text-sm uppercase tracking-widest px-4 py-3 flex items-center gap-2 z-10 shrink-0 h-full shadow-[4px_0_10px_rgba(0,0,0,0.1)] relative">
                    <span className="animate-pulse text-lg">📢</span> 
                    <span className="hidden md:inline">NOTICE</span>
                </div>
                
                {/* Scrolling Text Part */}
                <div className="flex-1 overflow-hidden relative h-full flex items-center">
                    {/* pl-[100%] সরিয়ে ফেলা হয়েছে, যাতে সাথে সাথে দেখায় */}
                    <div className="animate-marquee w-full">
                        {activeNotices.map((notice, index) => (
                            <span key={notice.id} className="inline-flex items-center text-red-600 text-sm md:text-base mx-8 cursor-default">
                                <span className="font-black text-red-700 underline underline-offset-4 mr-2">{notice.title}:</span> 
                                <span className="font-bold text-red-600">{notice.message}</span>
                                {index !== activeNotices.length - 1 && <span className="mx-8 text-red-300 text-lg">✦</span>}
                            </span>
                        ))}
                    </div>
                </div>
            </div>
        </div>
      )}

      {/* Header Section (Design Intact) */}
      <div className="mb-8 bg-gradient-to-r from-blue-600 to-indigo-700 rounded-3xl p-8 text-white shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-white opacity-5 rounded-full -mr-20 -mt-20"></div>
        <div className="relative z-10 flex flex-col md:flex-row justify-between items-center gap-6">
            <div>
                <p className="text-blue-200 font-bold uppercase text-xs tracking-widest mb-2">Overview Dashboard</p>
                <h1 className="text-3xl md:text-4xl font-extrabold mb-2">
                    {getGreeting()}, {currentUser?.name?.split(' ')[0] || "Admin"}
                </h1>
                <p className="text-blue-100 opacity-90">Instant insights from your applications.</p>
            </div>
            <div className="flex gap-3">
                <Link href="/management/dashboard/passports" className="bg-white/10 hover:bg-white/20 backdrop-blur-md px-5 py-3 rounded-xl font-bold text-sm transition border border-white/20 flex items-center gap-2">View Passports</Link>
                <Link href="/management/dashboard/interview" className="bg-white text-blue-700 hover:bg-blue-50 px-5 py-3 rounded-xl font-bold text-sm transition shadow-lg">Schedule Interview</Link>
            </div>
        </div>
      </div>

      {/* Stats Grid (Design Intact) */}
      {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 animate-pulse">
             {[...Array(8)].map((_, i) => <div key={i} className="h-32 bg-gray-100 rounded-2xl"></div>)}
          </div>
      ) : (
          <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {statGroups.map((group, gIdx) => (
                <div key={gIdx}>
                    <h3 className="text-gray-500 font-bold text-xs uppercase tracking-widest mb-4 ml-1">{group.title}</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        {group.items.map((item, iIdx) => {
                            const Card = (
                                <div className={`group relative p-5 rounded-2xl border ${item.border} ${item.bg} hover:shadow-lg transition-all duration-300 hover:-translate-y-1 h-full cursor-default`}>
                                    <div className="flex justify-between items-start">
                                        <div>
                                            <p className={`text-xs font-bold uppercase tracking-wider opacity-60 mb-1 ${item.color}`}>{item.title}</p>
                                            <h3 className={`text-3xl font-extrabold ${item.color} group-hover:scale-110 origin-left transition-transform`}>{item.count}</h3>
                                        </div>
                                        <div className="w-10 h-10 rounded-xl flex items-center justify-center text-xl bg-white shadow-sm group-hover:rotate-12 transition-transform">{item.icon}</div>
                                    </div>
                                    <div className="w-full bg-gray-200/50 h-1.5 rounded-full mt-4 overflow-hidden">
                                        <div className={`h-full rounded-full ${item.color.replace('text-', 'bg-')} opacity-50 w-2/3`}></div>
                                    </div>
                                </div>
                            );
                            return item.link ? <Link key={iIdx} href={item.link}>{Card}</Link> : <div key={iIdx}>{Card}</div>;
                        })}
                    </div>
                </div>
            ))}
          </div>
      )}
    </div>
  );
}