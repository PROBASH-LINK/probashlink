"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function AdminDashboard() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  
  // === 📢 Notice Board State ===
  const [activeNotices, setActiveNotices] = useState<any[]>([]);

  // === Counts State ===
  const [counts, setCounts] = useState({
    interviewed: 0, registered: 0, medicalDone: 0, 
    mofa: 0, biometric: 0, policeClearance: 0,
    visaStamping: 0, trainingFinger: 0, manpowerCard: 0,
    accountCleared: 0, ticket: 0, flightConfirmed: 0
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
  }, []);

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

        // === ডাটাবেস ফেচিং (কলামগুলো কনফার্ম করে নেওয়া হয়েছে) ===
        const [passportsRes, interviewsRes] = await Promise.all([
          supabase
            .from("passport_list")
            .select("status, medical_status, police_status, mofa_status, tasheer_status, fit_card_status, visa_status, bmet_status, ticket_status, due, amount, staff, updated_at")
            .filter(isStaff ? "staff" : "id", isStaff ? "eq" : "neq", isStaff ? user.name : 0),
          supabase
            .from("interview_list")
            .select("staff_ref")
            .filter(isStaff ? "staff_ref" : "id", isStaff ? "eq" : "neq", isStaff ? user.name : 0)
        ]);

        const passports = passportsRes.data || [];
        const interviews = interviewsRes.data || [];

        // === ব্রাউজারে ডাটা গণনা (Robust Logic) ===
        const c = { 
            interviewed: interviews.length, 
            registered: passports.length, 
            medicalDone: 0, mofa: 0, biometric: 0, policeClearance: 0,
            visaStamping: 0, trainingFinger: 0, manpowerCard: 0,
            accountCleared: 0, ticket: 0, flightConfirmed: 0
        };
        
        const now = new Date().getTime();

        passports.forEach((p: any) => {
          const mS = p.medical_status?.trim().toUpperCase();
          const pS = p.police_status?.trim().toUpperCase();
          const mS_mofa = p.mofa_status?.trim().toUpperCase();
          const tS = p.tasheer_status?.trim().toUpperCase();
          const vS = p.visa_status?.trim().toUpperCase();
          const fS = p.fit_card_status?.trim().toUpperCase();
          const bS = p.bmet_status?.trim().toUpperCase();
          const tS_ticket = p.ticket_status?.trim().toUpperCase();
          const stat = p.status?.trim().toUpperCase();

          if (mS === "FIT") c.medicalDone++;
          if (pS === "YES") c.policeClearance++;
          if (mS_mofa === "DONE") c.mofa++;
          if (tS === "DONE") c.biometric++;
          if (vS === "DONE") c.visaStamping++;
          if (fS === "UPDATED") c.trainingFinger++;
          if (bS === "COMPLETE") c.manpowerCard++;
          if (Number(p.due) <= 0 && Number(p.amount) > 0) c.accountCleared++;
          
          // Flight Logic
          if (stat === "FLIGHT CONFIRMED") {
              c.flightConfirmed++;
          } else if (tS_ticket === "ISSUE") {
              const updatedTime = new Date(p.updated_at || Date.now()).getTime();
              const hoursPassed = (now - updatedTime) / (1000 * 60 * 60);
              if (hoursPassed >= 24) c.flightConfirmed++; 
              else c.ticket++; 
          }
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

  const statGroups = [
    {
        title: "Initial Processing",
        items:[
            { title: "Interviewed", count: counts.interviewed, color: "text-purple-600", bg: "bg-purple-50/50", border: "border-purple-100", icon: "🗣️", link: "/management/dashboard/interview" },
            { title: "Registered", count: counts.registered, color: "text-blue-600", bg: "bg-blue-50/50", border: "border-blue-100", icon: "📋", link: "/management/dashboard/passports" },
            { title: "Medical FIT", count: counts.medicalDone, color: "text-green-600", bg: "bg-green-50/50", border: "border-green-100", icon: "🏥", link: "/management/dashboard/passports" },
        ]
    },
    {
        title: "Before Embassies",
        items:[
            { title: "Mofa Attest", count: counts.mofa, color: "text-teal-600", bg: "bg-teal-50/50", border: "border-teal-100", icon: "📜", link: "/management/dashboard/passports" },
            { title: "Biometric", count: counts.biometric, color: "text-orange-600", bg: "bg-orange-50/50", border: "border-orange-100", icon: "☝️", link: "/management/dashboard/passports" },
            { title: "Police Clearance", count: counts.policeClearance, color: "text-indigo-600", bg: "bg-indigo-50/50", border: "border-indigo-100", icon: "👮", link: "/management/dashboard/passports" },
        ]
    },
    {
        title: "Visa & Manpower",
        items:[
            { title: "Visa Stamping", count: counts.visaStamping, color: "text-emerald-600", bg: "bg-emerald-50/50", border: "border-emerald-100", icon: "✅", link: "/management/dashboard/passports" },
            { title: "Training & Finger", count: counts.trainingFinger, color: "text-yellow-600", bg: "bg-yellow-50/50", border: "border-yellow-100", icon: "🏫", link: "/management/dashboard/passports" },
            { title: "Manpower Card", count: counts.manpowerCard, color: "text-lime-600", bg: "bg-lime-50/50", border: "border-lime-100", icon: "🪪", link: "/management/dashboard/passports" },
        ]
    },
    {
        title: "Flight & Accounts",
        items:[
            { title: "Account Cleared", count: counts.accountCleared, color: "text-green-700", bg: "bg-green-100", border: "border-green-200", icon: "💰", link: "/management/dashboard/passports" },
            { title: "Ticket Issued", count: counts.ticket, color: "text-fuchsia-600", bg: "bg-fuchsia-50/50", border: "border-fuchsia-100", icon: "🎟️", link: "/management/dashboard/passports" },
            { title: "Flight Confirmed", count: counts.flightConfirmed, color: "text-orange-700", bg: "bg-orange-100", border: "border-orange-200", icon: "✈️", link: "/management/dashboard/passports" },
        ]
    }
  ];

  return (
    <div className="w-full pb-20 font-sans text-black overflow-x-hidden">
      
      {/* Notice Board */}
      {activeNotices.length > 0 && (
        <div className="mb-6 mt-2 animate-in slide-in-from-top-4 duration-500 w-full overflow-hidden">
            <div className="bg-red-50 border-y border-red-200 shadow-sm flex items-center h-12 w-full overflow-hidden">
                <div className="bg-red-600 text-white font-black text-xs md:text-sm uppercase tracking-widest px-4 py-3 flex items-center gap-2 z-10 shrink-0 h-full shadow-[4px_0_10px_rgba(0,0,0,0.1)] relative">
                    <span className="animate-pulse text-lg">📢</span> NOTICE
                </div>
                <div className="flex-1 overflow-hidden relative h-full flex items-center w-full">
                    <div className="animate-marquee w-full whitespace-nowrap">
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

      {/* Header */}
      <div className="mb-8 bg-gradient-to-r from-blue-600 to-indigo-700 rounded-3xl p-6 md:p-8 text-white shadow-xl relative overflow-hidden w-full">
        <div className="absolute top-0 right-0 w-64 h-64 bg-white opacity-5 rounded-full -mr-20 -mt-20"></div>
        <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6 w-full">
            <div className="w-full">
                <p className="text-blue-200 font-bold uppercase text-xs tracking-widest mb-2">Overview Dashboard</p>
                <h1 className="text-2xl md:text-4xl font-extrabold mb-2 leading-tight text-white">
                    {getGreeting()}, {currentUser?.name?.split(' ')[0] || "Admin"}
                </h1>
                <p className="text-blue-100 opacity-90 text-sm">Instant insights from your applications.</p>
            </div>
            <div className="flex flex-wrap gap-3 w-full md:w-auto shrink-0">
                <Link href="/management/dashboard/passports" className="flex-1 text-center md:flex-none bg-white/10 hover:bg-white/20 backdrop-blur-md px-5 py-3 rounded-xl font-bold text-sm transition border border-white/20 flex items-center justify-center gap-2">View Passports</Link>
                <Link href="/management/dashboard/interview" className="flex-1 text-center md:flex-none bg-white text-blue-700 hover:bg-blue-50 px-5 py-3 rounded-xl font-bold text-sm transition shadow-lg">Interview</Link>
            </div>
        </div>
      </div>

      {/* Stats Grid */}
      {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6 animate-pulse w-full">
             {[...Array(6)].map((_, i) => <div key={i} className="h-32 bg-gray-100 rounded-2xl w-full"></div>)}
          </div>
      ) : (
          <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500 w-full">
            {statGroups.map((group, gIdx) => (
                <div key={gIdx} className="w-full">
                    <h3 className="text-black font-black text-xs uppercase tracking-widest mb-4 ml-1">{group.title}</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 lg:gap-6 w-full">
                        {group.items.map((item, iIdx) => {
                            const Card = (
                                <div className={`group relative p-5 md:p-6 rounded-2xl border ${item.border} ${item.bg} hover:shadow-lg transition-all duration-300 hover:-translate-y-1 h-full cursor-pointer w-full`}>
                                    <div className="flex justify-between items-start w-full">
                                        <div className="w-3/4 overflow-hidden">
                                            <p className={`text-[10px] md:text-xs font-black uppercase tracking-wider opacity-60 mb-1 ${item.color}`} title={item.title}>{item.title}</p>
                                            <h3 className={`text-3xl md:text-4xl font-extrabold ${item.color} group-hover:scale-110 origin-left transition-transform`}>{item.count}</h3>
                                        </div>
                                        <div className="w-10 h-10 rounded-xl flex items-center justify-center text-xl bg-white shadow-sm group-hover:rotate-12 transition-transform shrink-0">{item.icon}</div>
                                    </div>
                                    <div className="w-full bg-gray-200/50 h-1.5 rounded-full mt-4 md:mt-5 overflow-hidden">
                                        <div className={`h-full rounded-full ${item.color.replace('text-', 'bg-')} opacity-50 w-2/3`}></div>
                                    </div>
                                </div>
                            );
                            return item.link ? <Link key={iIdx} href={item.link} className="block w-full">{Card}</Link> : <div key={iIdx} className="w-full">{Card}</div>;
                        })}
                    </div>
                </div>
            ))}
          </div>
      )}
    </div>
  );
}