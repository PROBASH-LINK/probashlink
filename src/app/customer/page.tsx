"use client";

import Link from "next/link";
// layout ফাইল থেকে useLanguage হুক ইমপোর্ট করুন
import { useLanguage } from "./layout"; 

export default function CustomerDashboard() {
  const { lang } = useLanguage(); // লেআউট থেকে বর্তমান ভাষা (lang) নেওয়া হচ্ছে

  // ভাষার ডেটা
  const content = {
    en: {
      welcome: "Welcome, User! 👋",
      subtitle: "Access all your smart tools from one place.",
      yourTools: "Your Tools",
      smartTracking: { name: "Smart Tracking", desc: "Track file status" },
      docChecker: { name: "Doc Checker", desc: "Verify passport" },
      scamChecker: { name: "Scam Checker", desc: "Check agency license" },
      resumeBuilder: { name: "Resume Builder", desc: "Voice to CV" },
      jobEligibility: { name: "Job Eligibility", desc: "Check job fit" },
      savingsCalc: { name: "Savings Calc", desc: "Future savings" },
      arabicCoach: { name: "Arabic Coach", desc: "Learn Language" },
      voiceBot: { name: "Voice Bot", desc: "Ask AI Assistant" },
      preDeparture: { name: "Pre-departure", desc: "Flight guide" },
    },
    bn: {
      welcome: "স্বাগতম, ব্যবহারকারী! 👋",
      subtitle: "আপনার সব স্মার্ট টুলস এক জায়গায়।",
      yourTools: "আপনার টুলস",
      smartTracking: { name: "স্মার্ট ট্র্যাকিং", desc: "ফাইল স্ট্যাটাস দেখুন" },
      docChecker: { name: "ডক চেকার", desc: "পাসপোর্ট যাচাই" },
      scamChecker: { name: "স্ক্যাম চেকার", desc: "লাইসেন্স যাচাই করুন" },
      resumeBuilder: { name: "সিভি বিল্ডার", desc: "মুখে বলে সিভি" },
      jobEligibility: { name: "জব এলিজিবিলিটি", desc: "কাজের যোগ্যতা যাচাই" },
      savingsCalc: { name: "সেভিংস ক্যালক", desc: "ভবিষ্যত সঞ্চয়" },
      arabicCoach: { name: "আরবি কোচ", desc: "ভাষা শিখুন" },
      voiceBot: { name: "ভয়েস বট", desc: "এআই অ্যাসিস্ট্যান্ট" },
      preDeparture: { name: "বিদেশ যাত্রা", desc: "ফ্লাইট গাইড" },
    }
  };

  const t = content[lang] || content.en; // বর্তমান ভাষার টেক্সট সিলেক্ট করা

  const features = [
    { name: t.smartTracking.name, href: "/customer/smart-tracking", icon: "🔍", desc: t.smartTracking.desc, color: "bg-blue-50 text-blue-600" },
    { name: t.docChecker.name, href: "/customer/document-checker", icon: "📄", desc: t.docChecker.desc, color: "bg-green-50 text-green-600" },
    { name: t.scamChecker.name, href: "/customer/scam-checker", icon: "🛡️", desc: t.scamChecker.desc, color: "bg-red-50 text-red-600" },
    { name: t.resumeBuilder.name, href: "/customer/resume-builder", icon: "🎙️", desc: t.resumeBuilder.desc, color: "bg-purple-50 text-purple-600" },
    { name: t.jobEligibility.name, href: "/customer/job-eligibility", icon: "⚖️", desc: t.jobEligibility.desc, color: "bg-orange-50 text-orange-600" },
    { name: t.savingsCalc.name, href: "/customer/savings-predictor", icon: "💰", desc: t.savingsCalc.desc, color: "bg-teal-50 text-teal-600" },
    { name: t.arabicCoach.name, href: "/customer/arabic-coach", icon: "🇸🇦", desc: t.arabicCoach.desc, color: "bg-emerald-50 text-emerald-600" },
    { name: t.voiceBot.name, href: "/customer/voice-bot", icon: "🤖", desc: t.voiceBot.desc, color: "bg-indigo-50 text-indigo-600" },
    { name: t.preDeparture.name, href: "/customer/pre-departure-guide", icon: "✈️", desc: t.preDeparture.desc, color: "bg-cyan-50 text-cyan-600" },
  ];

  return (
    <div>
      {/* Welcome Banner */}
      <div className="bg-gradient-to-r from-blue-600 to-indigo-700 rounded-3xl p-6 md:p-10 text-white shadow-xl mb-8 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-32 h-32 bg-white opacity-10 rounded-full -mr-10 -mt-10"></div>
        <h1 className="text-2xl md:text-3xl font-black mb-2">{t.welcome}</h1>
        <p className="text-blue-100 text-sm opacity-90">{t.subtitle}</p>
      </div>

      <h3 className="font-black text-slate-800 mb-4 text-lg">{t.yourTools}</h3>

      {/* Grid Layout */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {features.map((feature, idx) => (
            <Link key={idx} href={feature.href} className="group">
                <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm hover:shadow-md transition-all flex items-center gap-4 active:scale-95 duration-200">
                    <div className={`w-14 h-14 rounded-xl flex items-center justify-center text-2xl shadow-sm ${feature.color}`}>
                        {feature.icon}
                    </div>
                    <div>
                        <h4 className="font-bold text-slate-800 text-base group-hover:text-blue-600 transition-colors">{feature.name}</h4>
                        <p className="text-xs text-slate-500 font-medium">{feature.desc}</p>
                    </div>
                    <div className="ml-auto text-slate-300 group-hover:translate-x-1 transition-transform">
                        →
                    </div>
                </div>
            </Link>
        ))}
      </div>
    </div>
  );
}