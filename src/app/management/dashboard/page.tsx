"use client";

import Link from "next/link";
import { useState, useEffect } from "react";

export default function AdminDashboard() {
  
  // === স্টেটস ===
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

  const [currentUser, setCurrentUser] = useState<any>(null);

  // === ডাটা লোড ও ক্যালকুলেশন ===
  useEffect(() => {
    const user = JSON.parse(localStorage.getItem("currentUser") || "{}");
    setCurrentUser(user);

    // ১. পাসপোর্ট ডাটা আনা
    const allPassports = JSON.parse(localStorage.getItem("passportList") || "[]");
    
    // ২. ইন্টারভিউ ডাটা আনা
    const allInterviews = JSON.parse(localStorage.getItem("interviewList") || "[]");

    // ৩. ফিল্টারিং (যদি এডমিন বা এইচআর না হয়, তবে শুধু নিজের ডাটা)
    let myPassports = allPassports;
    let myInterviews = allInterviews;

    if (user && user.role !== "Admin" && user.role !== "HR") {
        myPassports = allPassports.filter((p: any) => p.staff === user.name);
        myInterviews = allInterviews.filter((i: any) => i.staffRef === user.name);
    }

    // ৪. স্ট্যাটাস অনুযায়ী কাউন্ট বের করা
    const newCounts = {
        registered: myPassports.length, // টোটাল রেজিস্টার্ড পাসপোর্ট
        interviewed: myInterviews.length, // টোটাল ইন্টারভিউ

        // ওয়ার্কফ্লো স্ট্যাটাস চেক
        medicalDone: myPassports.filter((p: any) => p.medicalStatus === "FIT").length,
        policeClearance: myPassports.filter((p: any) => p.policeStatus === "YES").length,
        mofa: myPassports.filter((p: any) => p.mofaStatus === "DONE").length,
        biometric: myPassports.filter((p: any) => p.tasheerStatus === "DONE").length,
        visaStamping: myPassports.filter((p: any) => p.visaStatus === "DONE").length,
        visaAdvise: myPassports.filter((p: any) => p.visaStatus === "DONE").length, // ভিসা স্ট্যাম্পিং = ভিসা এডভাইস
        
        // অন্যান্য স্ট্যাটাস (যদি Workflow পেজে এগুলো থাকে)
        submittedSev: myPassports.filter((p: any) => p.status === "Submitted").length,
        sevReceived: myPassports.filter((p: any) => p.status === "Received").length,
        submittedPermission: myPassports.filter((p: any) => p.bmetStatus === "Processing").length,
        immigrationClearance: myPassports.filter((p: any) => p.bmetStatus === "COMPLETE").length,
        
        flightScheduled: myPassports.filter((p: any) => p.ticketStatus === "BOOKING").length,
        flightConfirmed: myPassports.filter((p: any) => p.status === "Flight Confirmed").length,
        ticket: myPassports.filter((p: any) => p.ticketStatus === "ISSUE").length,
        
        // পেমেন্ট স্ট্যাটাস চেক
        accountCleared: myPassports.filter((p: any) => parseFloat(p.due) <= 0).length,
        
        workPermit: myPassports.filter((p: any) => p.status === "Work Permit").length,
        manpowerCard: myPassports.filter((p: any) => p.bmetStatus === "COMPLETE").length,
        orientation: myPassports.filter((p: any) => p.trainingStatus === "DONE").length,
        completed: myPassports.filter((p: any) => p.status === "Completed").length,
    };

    setCounts(newCounts);

  }, []);

  // === কার্ড কনফিগারেশন ===
  const stats = [
    // Row 1
    { title: "Registered", count: counts.registered, color: "bg-[#C0392B]", icon: "📋", isLink: true, link: "/management/dashboard/passports" },
    { title: "Interviewed", count: counts.interviewed, color: "bg-[#2980B9]", icon: "🗣️", isLink: true, link: "/management/dashboard/interview" },
    { title: "Medical Done", count: counts.medicalDone, color: "bg-[#1ABC9C]", icon: "🏥" },
    { title: "Biometric Finger", count: counts.biometric, color: "bg-[#E67E22]", icon: "☝️" },
    
    // Row 2
    { title: "Police Clearance", count: counts.policeClearance, color: "bg-[#8E44AD]", icon: "👮" },
    { title: "Visa Advise", count: counts.visaAdvise, color: "bg-[#F1C40F]", icon: "🎫" },
    { title: "Mofa Attestation", count: counts.mofa, color: "bg-[#16A085]", icon: "📜" },
    { title: "Visa Stamping", count: counts.visaStamping, color: "bg-[#27AE60]", icon: "✅" },

    // Row 3
    { title: "Submitted for SEV", count: counts.submittedSev, color: "bg-[#D980FA]", icon: "📤" },
    { title: "SEV Received", count: counts.sevReceived, color: "bg-[#33CCF3]", icon: "📥" },
    { title: "Work Permit", count: counts.workPermit, color: "bg-[#FD79A8]", icon: "📝" },
    { title: "Manpower Card", count: counts.manpowerCard, color: "bg-[#0984E3]", icon: "🪪" },

    // Row 4
    { title: "Submitted for Permission", count: counts.submittedPermission, color: "bg-[#2C3E50]", icon: "📁", note: "& Immigration Clearance" },
    { title: "Immigration Clearance", count: counts.immigrationClearance, color: "bg-[#6C5CE7]", icon: "🛂" },
    { title: "Flight Scheduled", count: counts.flightScheduled, color: "bg-[#00CEC9]", icon: "🗓️" },
    { title: "Flight Confirmed", count: counts.flightConfirmed, color: "bg-[#F39C12]", icon: "✈️" },

    // Row 5
    { title: "Ticket", count: counts.ticket, color: "bg-[#8E44AD]", icon: "🎟️" },
    { title: "Account Cleared", count: counts.accountCleared, color: "bg-[#E84393]", icon: "💰" },
    { title: "Orientation & Training", count: counts.orientation, color: "bg-[#3498DB]", icon: "📚" },
    { title: "Completed Files", count: counts.completed, color: "bg-[#2ECC71]", icon: "🏁" },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-10 pb-10">
      {stats.map((item: any, index) => {
        const CardContent = (
          <div className={`${item.color} text-white rounded-xl shadow-lg relative p-6 flex flex-col items-center justify-center min-h-[150px] group hover:scale-105 transition duration-300 mt-6 h-full cursor-pointer`}>
            <div className="absolute -top-8 bg-white/20 p-4 rounded-full border-2 border-white/50 backdrop-blur-sm w-16 h-16 flex items-center justify-center text-3xl shadow-md">
              {item.icon}
            </div>
            <h2 className="text-5xl font-bold mt-6">{item.count}</h2>
            <p className="text-sm font-bold mt-2 uppercase tracking-wide text-center">
              {item.title}
            </p>
            {item.note && <p className="text-[10px] opacity-80 text-center mt-1">{item.note}</p>}
          </div>
        );

        return (
          <div key={index}>
            {item.isLink ? (
              <Link href={item.link}>
                {CardContent}
              </Link>
            ) : (
              CardContent
            )}
          </div>
        );
      })}
    </div>
  );
}