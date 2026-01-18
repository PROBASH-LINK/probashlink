"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Link from "next/link";

// === কনফিগ: স্টাইল ও ডেটা ===
const typeConfig: any = {
  branch: {
    title: "Branch Partner",
    subtitle: "Expand our reach in your locality",
    icon: "🏢",
    themeColor: "blue",
    accentClass: "bg-blue-600 shadow-blue-200",
    bgLight: "bg-blue-50/50",
    textClass: "text-blue-600",
    extraFields: [
      { label: "District/Thana", placeholder: "e.g. Gazipur Sadar", type: "text" },
      { label: "Proposed Office Address", placeholder: "Full address", type: "text" },
      { label: "Trade License No", placeholder: "If available", type: "text" },
    ],
  },
  agent: {
    title: "Official Agent",
    subtitle: "Start your recruitment journey",
    icon: "🤝",
    themeColor: "green",
    accentClass: "bg-green-600 shadow-green-200",
    bgLight: "bg-green-50/50",
    textClass: "text-green-600",
    extraFields: [
      { label: "Present Locality", placeholder: "e.g. Banani, Dhaka", type: "text" },
      { label: "Years of Experience", placeholder: "e.g. 2 years", type: "number" },
      { label: "Reference Name", placeholder: "Optional", type: "text" },
    ],
  },
  staff: {
    title: "Remote Staff",
    subtitle: "Work from anywhere in the world",
    icon: "💻",
    themeColor: "purple",
    accentClass: "bg-purple-600 shadow-purple-200",
    bgLight: "bg-purple-50/50",
    textClass: "text-purple-600",
    extraFields: [
      { label: "Target Position", placeholder: "e.g. Digital Marketer", type: "text" },
      { label: "Portfolio Link", placeholder: "LinkedIn/Website/Drive", type: "url" },
      { label: "Daily Available Hours", placeholder: "e.g. 6 Hours", type: "text" },
    ],
  },
};

function RegisterForm() {
  const searchParams = useSearchParams();
  const type = (searchParams.get("type") as string) || "agent";
  const config = typeConfig[type] || typeConfig.agent;

  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (submitted) {
    return (
      <div className="max-w-xl mx-auto text-center py-16 px-6 bg-white rounded-[3rem] shadow-2xl border border-slate-100 animate-in fade-in zoom-in duration-500">
        <div className={`w-24 h-24 ${config.bgLight} ${config.textClass} rounded-full flex items-center justify-center text-5xl mx-auto mb-8 animate-bounce`}>
          ✓
        </div>
        <h2 className="text-3xl font-black text-slate-900 mb-4">Application Sent!</h2>
        <p className="text-slate-500 text-lg mb-10">
          We received your request for <strong>{config.title}</strong>. Our onboarding team will call you within 24 hours.
        </p>
        <Link href="/" className="inline-block w-full sm:w-auto px-10 py-4 bg-slate-900 text-white rounded-2xl font-bold hover:bg-slate-800 transition-all active:scale-95">
          Return to Home
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto">
      {/* মোবাইল ফ্রেন্ডলি কার্ড কন্টেইনার */}
      <div className="bg-white rounded-[2.5rem] md:rounded-[3.5rem] shadow-[0_20px_50px_rgba(0,0,0,0.05)] border border-slate-50 overflow-hidden transition-all">
        
        {/* টপ ব্যানার/হেডার */}
        <div className={`relative px-8 py-10 md:p-14 text-center md:text-left flex flex-col md:flex-row items-center gap-6 ${config.bgLight}`}>
           <div className={`w-20 h-20 md:w-24 md:h-24 bg-white rounded-[2rem] shadow-xl flex items-center justify-center text-4xl md:text-5xl animate-in slide-in-from-left duration-700`}>
             {config.icon}
           </div>
           <div>
              <span className={`inline-block px-4 py-1 rounded-full text-xs font-black uppercase tracking-[0.2em] mb-2 ${config.textClass} bg-white shadow-sm`}>
                Registration Open
              </span>
              <h1 className="text-3xl md:text-5xl font-black text-slate-900">{config.title}</h1>
              <p className="text-slate-500 font-medium md:text-lg mt-1">{config.subtitle}</p>
           </div>
        </div>

        {/* ফরম সেকশন */}
        <form onSubmit={handleSubmit} className="p-8 md:p-14">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
            
            {/* Input Group Template */}
            <FormField label="Full Name" placeholder="Rahim Uddin" type="text" icon="👤" />
            <FormField label="Phone Number" placeholder="017XXXXXXXX" type="tel" icon="📞" />
            <FormField label="Email Address" placeholder="rahim@example.com" type="email" icon="✉️" />
            <FormField label="NID Number" placeholder="19XXXXXXXX" type="text" icon="🆔" />

            {/* ডাইনামিক ফিল্ডস */}
            {config.extraFields.map((field: any, idx: number) => (
              <FormField 
                key={idx} 
                label={field.label} 
                placeholder={field.placeholder} 
                type={field.type} 
                icon="✨" 
              />
            ))}

            {/* মেসেজ এরিয়া */}
            <div className="md:col-span-2 space-y-2">
              <label className="text-[13px] font-black text-slate-400 uppercase tracking-widest ml-1">About Your Interest</label>
              <textarea 
                rows={3} 
                placeholder="Why do you want to join us?" 
                className="w-full p-5 bg-slate-50 border-2 border-transparent rounded-2xl focus:border-slate-200 focus:bg-white outline-none transition-all resize-none text-slate-700 font-medium placeholder:text-slate-300"
              />
            </div>
          </div>

          {/* সাবমিট বাটন */}
          <div className="mt-12 group">
            <button 
              type="submit" 
              className={`w-full py-6 rounded-3xl text-white font-black text-xl shadow-2xl flex items-center justify-center gap-3 transition-all active:scale-[0.98] ${config.accentClass} hover:opacity-90`}
            >
              Confirm Application 
              <span className="group-hover:translate-x-2 transition-transform">→</span>
            </button>
            <p className="text-center mt-6 text-slate-400 text-sm font-medium">
              By submitting, you agree to our <span className="underline cursor-pointer">Terms of Partnership</span>.
            </p>
          </div>
        </form>
      </div>
    </div>
  );
}

// === রি-ইউজেবল ইনপুট কম্পোনেন্ট ===
function FormField({ label, placeholder, type, icon }: any) {
  return (
    <div className="space-y-2 group">
      <label className="text-[11px] md:text-[13px] font-black text-slate-400 uppercase tracking-widest ml-1 transition-colors group-focus-within:text-slate-600">
        {label}
      </label>
      <div className="relative">
        <span className="absolute left-5 top-1/2 -translate-y-1/2 text-xl opacity-50">{icon}</span>
        <input 
          required 
          type={type} 
          placeholder={placeholder} 
          className="w-full pl-14 pr-6 py-4 md:py-5 bg-slate-50 border-2 border-transparent rounded-2xl focus:border-slate-100 focus:bg-white focus:shadow-inner outline-none transition-all text-slate-700 font-bold placeholder:text-slate-300 placeholder:font-normal"
        />
      </div>
    </div>
  );
}

export default function AgentRegisterPage() {
  return (
    <main className="bg-slate-50 min-h-screen font-sans">
      <Navbar />
      
      {/* ব্যাকগ্রাউন্ড ডেকোরেশন */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-[-10%] right-[-10%] w-[40%] h-[40%] bg-blue-100/40 rounded-full blur-[120px]" />
        <div className="absolute bottom-[-10%] left-[-10%] w-[40%] h-[40%] bg-purple-100/40 rounded-full blur-[120px]" />
      </div>

      <div className="relative z-10 pt-28 pb-20 px-4 md:px-6">
        <Suspense fallback={
          <div className="flex items-center justify-center min-h-[60vh]">
            <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
          </div>
        }>
          <RegisterForm />
        </Suspense>
      </div>
      <Footer />
    </main>
  );
}