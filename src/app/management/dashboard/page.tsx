"use client";

import Link from "next/link";
import { useState, useEffect } from "react";

export default function AdminDashboard() {
  
  // === স্টেট ম্যানেজমেন্ট ===
  const [registeredCount, setRegisteredCount] = useState(0); // ডিফল্ট ০

  // === লোকাল স্টোরেজ থেকে ডাটা লোড ===
  useEffect(() => {
    // লোকাল স্টোরেজ থেকে পাসপোর্ট লিস্ট আনা
    const storedPassports = localStorage.getItem("passportList");
    if (storedPassports) {
      const parsedData = JSON.parse(storedPassports);
      setRegisteredCount(parsedData.length); // সংখ্যা আপডেট করা
    } else {
        // যদি ডাটা না থাকে, তবে ডিফল্ট ১০টি ধরে নেওয়া (যেহেতু প্রথম ভিজিটে ডাটা সেট হবে)
        setRegisteredCount(10);
    }
  }, []);

  const stats = [
    // Row 1
    // Registered কার্ডে লিংক অ্যাড করার জন্য এখানে href প্রপার্টি যোগ করা হলো না, নিচে ম্যানুয়ালি করা হবে
    { title: "Registered", count: registeredCount, color: "bg-[#C0392B]", icon: "📋", isLink: true, link: "/management/dashboard/passports" },
    { title: "Interviewed", count: 0, color: "bg-[#2980B9]", icon: "🗣️", isLink: true, link: "/management/dashboard/interview" },
    { title: "Medical Done", count: 0, color: "bg-[#1ABC9C]", icon: "🏥" },
    { title: "Biometric Finger", count: 0, color: "bg-[#E67E22]", icon: "☝️" },
    // ... বাকিগুলো সব ০ থাকবে
    { title: "Police Clearance", count: 0, color: "bg-[#8E44AD]", icon: "👮" },
    { title: "Visa Advise", count: 0, color: "bg-[#F1C40F]", icon: "🎫" },
    { title: "Mofa Attestation", count: 0, color: "bg-[#16A085]", icon: "📜" },
    { title: "Visa Stamping", count: 0, color: "bg-[#27AE60]", icon: "✅" },
    { title: "Submitted for SEV", count: 0, color: "bg-[#D980FA]", icon: "📤" },
    { title: "SEV Received", count: 0, color: "bg-[#33CCF3]", icon: "📥" },
    { title: "Work Permit", count: 0, color: "bg-[#FD79A8]", icon: "📝" },
    { title: "Manpower Card", count: 0, color: "bg-[#0984E3]", icon: "🪪" },
    { title: "Submitted for Permission", count: 0, color: "bg-[#2C3E50]", icon: "📁" },
    { title: "Immigration Clearance", count: 0, color: "bg-[#6C5CE7]", icon: "🛂" },
    { title: "Flight Scheduled", count: 0, color: "bg-[#00CEC9]", icon: "🗓️" },
    { title: "Flight Confirmed", count: 0, color: "bg-[#F39C12]", icon: "✈️" },
    { title: "Ticket", count: 0, color: "bg-[#8E44AD]", icon: "🎟️" },
    { title: "Account Cleared", count: 0, color: "bg-[#E84393]", icon: "💰" },
    { title: "Orientation & Training", count: 0, color: "bg-[#3498DB]", icon: "📚" },
    { title: "Completed Files", count: 0, color: "bg-[#2ECC71]", icon: "🏁" },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-10 pb-10">
      {stats.map((item: any, index) => {
        
        // কার্ডের ডিজাইন (কমন)
        const CardContent = (
          <div className={`${item.color} text-white rounded-xl shadow-lg relative p-6 flex flex-col items-center justify-center min-h-[150px] group hover:scale-105 transition duration-300 mt-6 h-full cursor-pointer`}>
            <div className="absolute -top-8 bg-white/20 p-4 rounded-full border-2 border-white/50 backdrop-blur-sm w-16 h-16 flex items-center justify-center text-3xl shadow-md">
              {item.icon}
            </div>
            <h2 className="text-5xl font-bold mt-6">{item.count}</h2>
            <p className="text-sm font-bold mt-2 uppercase tracking-wide text-center">
              {item.title}
            </p>
          </div>
        );

        // যদি লিংক থাকে তবে Link কম্পোনেন্ট ব্যবহার হবে, না হলে শুধু div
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