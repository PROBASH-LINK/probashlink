"use client";

import Link from "next/link";
import Image from "next/image";
import { useState, useEffect, createContext, useContext } from "react";
import { usePathname } from "next/navigation";

// === ১. ল্যাঙ্গুয়েজ কনটেক্সট তৈরি (যাতে ভেতরের পেজগুলোও ভাষা বুঝতে পারে) ===
// এই হুকটি (useLanguage) আপনি ভেতরের যেকোনো পেজে ব্যবহার করতে পারবেন
const LanguageContext = createContext<any>(null);

export function useLanguage() {
  return useContext(LanguageContext);
}

export default function CustomerLayout({ children }: { children: React.ReactNode }) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  
  // ডিফল্ট ভাষা ইংরেজি ('en')
  const [lang, setLang] = useState<'en' | 'bn'>('en'); 
  const pathname = usePathname();

  // === ২. ভাষার ডিকশনারি (Dictionary) ===
  const content = {
    en: {
      dashboard: "Dashboard Home",
      trackingGroup: "Tracking",
      toolsGroup: "Tools",
      guideGroup: "Guide",
      smartTracking: "Smart Tracking",
      docChecker: "Doc Checker",
      scamChecker: "Scam Checker",
      resumeBuilder: "Resume Builder",
      jobEligibility: "Job Eligibility",
      savingsCalc: "Savings Calc",
      arabicCoach: "Arabic Coach",
      voiceBot: "Voice Bot",
      preDeparture: "Pre-departure",
      toggleBtnText: "বাংলা", // বর্তমানে ইংরেজি, তাই বাটনে দেখাবে 'বাংলা'
      user: "User Name",
      id: "ID",
      signOut: "Sign Out"
    },
    bn: {
      dashboard: "ড্যাশবোর্ড হোম",
      trackingGroup: "ট্র্যাকিং",
      toolsGroup: "টুলস",
      guideGroup: "গাইড",
      smartTracking: "স্মার্ট ট্র্যাকিং",
      docChecker: "ডক চেকার",
      scamChecker: "স্ক্যাম চেকার",
      resumeBuilder: "সিভি বিল্ডার",
      jobEligibility: "জব এলিজিবিলিটি",
      savingsCalc: "সেভিংস ক্যালকুলেটর",
      arabicCoach: "আরবি কোচ",
      voiceBot: "ভয়েস বট",
      preDeparture: "বিদেশ যাত্রা গাইড",
      toggleBtnText: "English", // বর্তমানে বাংলা, তাই বাটনে দেখাবে 'English'
      user: "ব্যবহারকারীর নাম",
      id: "আইডি",
      signOut: "লগ আউট"
    }
  };

  const t = content[lang]; // বর্তমান ভাষার টেক্সট

  // === ৩. মেনু আইটেম (ডাইনামিক ভাষা সহ) ===
  const menuItems = [
    // Tracking & Verify
    { name: t.smartTracking, href: "/customer/smart-tracking", icon: "🔍", group: t.trackingGroup },
    { name: t.docChecker, href: "/customer/document-checker", icon: "📄", group: t.trackingGroup },
    { name: t.scamChecker, href: "/customer/scam-checker", icon: "🛡️", group: t.trackingGroup },
    
    // Career & Tools
    { name: t.resumeBuilder, href: "/customer/resume-builder", icon: "🎙️", group: t.toolsGroup },
    { name: t.jobEligibility, href: "/customer/job-eligibility", icon: "⚖️", group: t.toolsGroup },
    { name: t.savingsCalc, href: "/customer/savings-predictor", icon: "💰", group: t.toolsGroup },

    // Language & Guide
    { name: t.arabicCoach, href: "/customer/arabic-coach", icon: "🇸🇦", group: t.guideGroup },
    { name: t.voiceBot, href: "/customer/voice-bot", icon: "🤖", group: t.guideGroup },
    { name: t.preDeparture, href: "/customer/pre-departure-guide", icon: "✈️", group: t.guideGroup },
  ];

  const isActive = (path: string) => pathname === path;

  // মোবাইল সাইডবার বন্ধ করা যখন পেজ চেঞ্জ হবে
  useEffect(() => {
    setIsSidebarOpen(false);
  }, [pathname]);

  // ভাষা পরিবর্তন করার ফাংশন
  const toggleLanguage = () => {
    setLang((prev) => (prev === 'en' ? 'bn' : 'en'));
  };

  return (
    <LanguageContext.Provider value={{ lang, setLang, t, toggleLanguage }}>
      <div className="min-h-screen bg-slate-50 font-sans text-slate-900 flex overflow-hidden">
        
        {/* === SIDEBAR === */}
        <aside 
          className={`fixed inset-y-0 left-0 w-72 bg-white shadow-2xl border-r border-slate-100 z-50 flex flex-col transition-transform duration-300 ease-in-out lg:translate-x-0 lg:static lg:shrink-0
          ${isSidebarOpen ? "translate-x-0" : "-translate-x-full"}`}
        >
          {/* Logo Section */}
          <div className="h-20 flex items-center justify-between px-6 border-b border-slate-100 bg-white sticky top-0 z-10">
            <Link href="/" className="flex items-center cursor-pointer hover:opacity-80 transition">
               {/* লোগো ইমেজ ব্যবহার করা হয়েছে */}
               <Image 
                 src="/images/logo.png" 
                 alt="AL ISLAH" 
                 width={140} 
                 height={50} 
                 className="object-contain h-10 w-auto" 
               />
            </Link>
            <button onClick={() => setIsSidebarOpen(false)} className="lg:hidden text-slate-400 hover:text-red-500 text-2xl">✕</button>
          </div>

          {/* Menu Items */}
          <nav className="flex-1 overflow-y-auto p-4 space-y-1">
              <Link href="/customer">
                  <div className={`px-4 py-3 rounded-xl font-bold flex items-center gap-3 mb-4 transition-all ${pathname === '/customer' ? 'bg-blue-600 text-white shadow-lg shadow-blue-200' : 'bg-slate-50 text-slate-600 hover:bg-slate-100'}`}>
                      <span className="text-xl">🏠</span> {t.dashboard}
                  </div>
              </Link>

              {/* Rendering Menu Items by Group */}
              {/* গ্রুপগুলো ইউনিক করার জন্য Set ব্যবহার করা যেতে পারে, তবে এখানে ফিক্সড গ্রুপ আছে */}
              {[t.trackingGroup, t.toolsGroup, t.guideGroup].map((group) => (
                  <div key={group} className="mb-2">
                      <p className="px-4 pt-4 pb-2 text-[10px] font-bold text-slate-400 uppercase tracking-widest">{group}</p>
                      {menuItems.filter(item => item.group === group).map((item) => (
                          <Link key={item.href} href={item.href}>
                              <div className={`px-4 py-3 rounded-xl font-bold flex items-center gap-3 transition-all mb-1 ${isActive(item.href) ? 'bg-blue-50 text-blue-700 border-l-4 border-blue-600' : 'text-slate-600 hover:bg-slate-50 hover:text-blue-600'}`}>
                                  <span className="text-lg w-6 text-center">{item.icon}</span>
                                  {item.name}
                              </div>
                          </Link>
                      ))}
                  </div>
              ))}
          </nav>

          {/* User Info Footer */}
          <div className="p-4 border-t border-slate-100 bg-slate-50/50">
              <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-bold border-2 border-white shadow-sm">
                    {lang === 'en' ? 'U' : 'ইউ'}
                  </div>
                  <div>
                      <p className="text-sm font-bold text-slate-800">{t.user}</p>
                      <p className="text-xs text-slate-500">{t.id}: 90210</p>
                  </div>
              </div>
          </div>
        </aside>

        {/* Overlay for Mobile */}
        {isSidebarOpen && <div onClick={() => setIsSidebarOpen(false)} className="fixed inset-0 bg-black/50 z-40 lg:hidden backdrop-blur-sm"></div>}

        {/* === MAIN CONTENT === */}
        <div className="flex-1 flex flex-col h-screen overflow-hidden">
          
          {/* Header */}
          <header className="h-16 bg-white/80 backdrop-blur-md border-b border-slate-200 flex items-center justify-between px-4 lg:px-8 sticky top-0 z-30">
              <div className="flex items-center gap-4">
                  {/* Mobile Sidebar Toggle */}
                  <button onClick={() => setIsSidebarOpen(true)} className="lg:hidden p-2 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200 transition">
                      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
                  </button>
                  <h2 className="text-lg font-black text-slate-800 hidden sm:block">{t.dashboard}</h2>
              </div>
              
              <div className="flex gap-3">
                  {/* === ভাষা পরিবর্তনের বাটন === */}
                  <button 
                    onClick={toggleLanguage}
                    className="bg-green-50 text-green-700 border border-green-200 px-5 py-2 rounded-xl text-sm font-bold hover:bg-green-100 transition active:scale-95 shadow-sm"
                  >
                    {t.toggleBtnText}
                  </button>
              </div>
          </header>

          {/* Scrollable Content Area */}
          <main className="flex-1 overflow-y-auto p-4 lg:p-8 pb-20">
              <div className="max-w-5xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-500">
                  {children}
              </div>
          </main>
        </div>
      </div>
    </LanguageContext.Provider>
  );
}