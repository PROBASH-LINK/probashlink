"use client";

import Link from 'next/link';
import Image from 'next/image';
import { useState, useEffect } from "react";
import { usePathname } from 'next/navigation';
import { supabase } from "@/lib/supabase"; // <-- ডাটাবেস থেকে নাম্বার আনার জন্য

const Navbar = () => {
  // === স্টেটস ===
  const [isVisaOpen, setIsVisaOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const[mobileVisaOpen, setMobileVisaOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [isScrolled, setIsScrolled] = useState(false);
  const [staffPhones, setStaffPhones] = useState<string[]>([]); // স্টাফদের নাম্বারের লিস্ট
  const pathname = usePathname();

  // === স্ক্রল ডিটেকশন ===
  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  },[]);

  // === ইউজার এবং স্টাফ নাম্বার লোড ===
  useEffect(() => {
    const storedUser = localStorage.getItem("currentUser");
    if (storedUser) setCurrentUser(JSON.parse(storedUser));

    // ডাটাবেস থেকে স্টাফদের ফোন নাম্বার আনা হচ্ছে
    const fetchStaffPhones = async () => {
        const { data } = await supabase
            .from('staff_list')
            .select('phone')
            .not('phone', 'is', null) // যাদের নাম্বার আছে
            .neq('phone', ''); 

        if (data && data.length > 0) {
            const phones = data.map(item => item.phone);
            setStaffPhones(phones);
        } else {
            // যদি ডাটাবেস থেকে নাম্বার না পাওয়া যায় তবে ফলব্যাক (Fallback)
            setStaffPhones(["01964716016", "01700000000"]); 
        }
    };
    fetchStaffPhones();
  },[]);

  // === রাউট চেইঞ্জ হলে মেনু বন্ধ হবে ===
  useEffect(() => {
    setMobileMenuOpen(false);
    setIsVisaOpen(false);
  }, [pathname]);

  // === র‍্যান্ডম কল ফাংশন ===
  const handleRandomCall = (e: any) => {
      e.preventDefault();
      if (staffPhones.length > 0) {
          // র‍্যান্ডমলি একটি নাম্বার সিলেক্ট করা
          const randomPhone = staffPhones[Math.floor(Math.random() * staffPhones.length)];
          // ডায়ালার ওপেন করা
          window.location.href = `tel:${randomPhone}`;
      } else {
          // যদি কোনো কারণে নাম্বার না থাকে
          window.location.href = `tel:01964716016`;
      }
  };

  const visaRegions =[
    {
      region: "Middle East",
      icon: "🏜️",
      bg: "bg-orange-50",
      text: "text-orange-600",
      countries:[
        { name: "Saudi Arabia", href: "/services/saudi-arabia" },
        { name: "Dubai (UAE)", href: "/services/dubai" },
        { name: "Qatar", href: "/services/qatar" },
        { name: "Oman", href: "/services/oman" },
        { name: "Kuwait", href: "/services/kuwait" },
        { name: "Bahrain", href: "/services/bahrain" }
      ]
    },
    {
      region: "Asia Pacific",
      icon: "🌏",
      bg: "bg-blue-50",
      text: "text-blue-600",
      countries:[
        { name: "Malaysia", href: "/services/malaysia" },
        { name: "Singapore", href: "/services/singapore" },
        { name: "South Korea", href: "/services/south-korea" },
        { name: "Maldives", href: "/services/maldives" },
        { name: "Brunei", href: "/services/brunei" },
        { name: "Laos", href: "/services/laos" }
      ]
    },
    {
      region: "Europe",
      icon: "🏰",
      bg: "bg-purple-50",
      text: "text-purple-600",
      countries:[
        { name: "Italy", href: "/services/italy" },
        { name: "Romania", href: "/services/romania" },
        { name: "Poland", href: "/services/poland" }
      ]
    }
  ];

  return (
    <nav 
      className={`fixed w-full top-0 z-50 font-sans transition-all duration-300 border-b 
      ${isScrolled ? "bg-white/90 backdrop-blur-md shadow-md border-gray-200 py-2" : "bg-white border-transparent py-4"}`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          
          {/* === ১. লোগো === */}
          <div className="flex-shrink-0 flex items-center">
            <Link href="/" className="flex items-center gap-2 cursor-pointer group">
              <Image 
                src="/images/logo.png" 
                alt="AL ISLAH Logo" 
                width={160} 
                height={55} 
                className="h-10 w-auto sm:h-12 object-contain transition-transform group-hover:scale-105" 
                priority
              />
            </Link>
          </div>

          {/* === ২. ডেস্কটপ মেনু === */}
          <div className="hidden lg:flex items-center space-x-1">
            
            <Link href="/check-status" className="px-4 py-2 text-sm font-semibold text-gray-700 hover:text-blue-600 rounded-lg hover:bg-gray-50 transition">
                Check Status
            </Link>

            {/* Visa Services Mega Menu */}
            <div className="relative group px-2 py-4" onMouseEnter={() => setIsVisaOpen(true)} onMouseLeave={() => setIsVisaOpen(false)}>
              <button className="flex items-center gap-1 px-4 py-2 text-sm font-semibold text-gray-700 hover:text-blue-600 rounded-lg hover:bg-gray-50 transition group-hover:bg-blue-50 group-hover:text-blue-700">
                Visa Services
                <svg className={`w-4 h-4 transition-transform duration-200 ${isVisaOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              
              {isVisaOpen && (
                <div className="absolute top-full left-1/2 -translate-x-1/2 w-[850px] bg-white shadow-2xl border border-gray-100 rounded-2xl p-6 grid grid-cols-3 gap-6 animate-in fade-in slide-in-from-top-3 z-50 ring-1 ring-black/5">
                  <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-4 h-4 bg-white border-t border-l border-gray-100 rotate-45"></div>
                  {visaRegions.map((region, idx) => (
                    <div key={idx} className="relative z-10">
                      <div className={`flex items-center gap-3 mb-4 p-3 rounded-xl ${region.bg}`}>
                         <span className="text-2xl">{region.icon}</span>
                         <h4 className={`font-bold text-sm uppercase tracking-wide ${region.text}`}>{region.region}</h4>
                      </div>
                      <ul className="space-y-1">
                        {region.countries.map((c, i) => (
                          <li key={i}>
                            <Link href={c.href} className="flex items-center justify-between px-3 py-2 rounded-lg text-sm text-gray-600 hover:text-blue-700 hover:bg-blue-50 transition group">
                                {c.name}
                                <span className="opacity-0 group-hover:opacity-100 text-blue-500 transition-opacity">→</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <Link href="/company/about" className="px-4 py-2 text-sm font-semibold text-gray-700 hover:text-blue-600 rounded-lg hover:bg-gray-50 transition">
                About
            </Link>
            <Link href="/company/reviews" className="px-4 py-2 text-sm font-semibold text-gray-700 hover:text-blue-600 rounded-lg hover:bg-gray-50 transition">
                Reviews
            </Link>
            <Link href="/company/careers" className="px-4 py-2 text-sm font-semibold text-gray-700 hover:text-blue-600 rounded-lg hover:bg-gray-50 transition">
                Careers
            </Link>
          </div>

          {/* === ৩. অ্যাকশন বাটন === */}
          <div className="hidden lg:flex items-center gap-3">
            {currentUser ? (
                <Link href="/management/dashboard" className="flex items-center gap-3 bg-white pl-1 pr-4 py-1 rounded-full border border-gray-200 hover:border-blue-200 hover:shadow-md transition group">
                    <div className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-white flex items-center justify-center font-bold text-lg uppercase shadow-sm group-hover:scale-105 transition-transform">
                        {currentUser.name?.charAt(0)}
                    </div>
                    <div className="text-left">
                        <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider leading-tight">Dashboard</p>
                        <p className="text-sm font-bold text-gray-800 leading-tight group-hover:text-blue-600 transition-colors">My Profile</p>
                    </div>
                </Link>
            ) : (
                <button onClick={handleRandomCall} className="bg-blue-600 text-white px-6 py-2.5 rounded-full font-bold text-sm hover:bg-blue-700 hover:shadow-lg hover:shadow-blue-200 transition-all active:scale-95 flex items-center gap-2">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" /></svg>
                    <span>Call Now</span>
                </button>
            )}
          </div>

          {/* মোবাইল টগল */}
          <div className="lg:hidden flex items-center">
            <button 
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)} 
                className="p-2 rounded-lg text-gray-600 hover:bg-gray-100 transition active:scale-90"
            >
              {mobileMenuOpen ? (
                <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              ) : (
                <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* === মোবাইল মেনু === */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 top-[60px] bg-white z-40 overflow-y-auto animate-in slide-in-from-right-10 duration-300">
          <div className="px-4 py-6 space-y-2 pb-20">
            
            {/* প্রোফাইল বাটন (মোবাইল) */}
            {currentUser && (
                <Link href="/management/dashboard" onClick={() => setMobileMenuOpen(false)}>
                    <div className="flex items-center gap-4 bg-blue-50 p-4 rounded-2xl border border-blue-100 mb-6">
                        <div className="w-12 h-12 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xl uppercase shadow-md">
                            {currentUser.name?.charAt(0)}
                        </div>
                        <div>
                            <p className="font-bold text-gray-900 text-lg">{currentUser.name}</p>
                            <p className="text-xs text-blue-600 font-medium">Access Dashboard →</p>
                        </div>
                    </div>
                </Link>
            )}

            <div className="space-y-1">
                <Link href="/check-status" className="block px-4 py-3 rounded-xl font-bold text-gray-700 hover:bg-gray-50 hover:text-blue-600 transition" onClick={() => setMobileMenuOpen(false)}>
                    🔍 Check Status
                </Link>
                {/* Visa Services Accordion */}
                <div className="rounded-xl overflow-hidden">
                    <button 
                        onClick={() => setMobileVisaOpen(!mobileVisaOpen)} 
                        className={`w-full flex justify-between items-center px-4 py-3 font-bold transition ${mobileVisaOpen ? 'bg-blue-50 text-blue-600' : 'text-gray-700 hover:bg-gray-50'}`}
                    >
                        <span className="flex items-center gap-2">🌍 Visa Services</span>
                        <svg className={`w-4 h-4 transition-transform ${mobileVisaOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                    </button>
                    
                    {mobileVisaOpen && (
                        <div className="bg-gray-50 px-4 py-4 space-y-6 border-t border-gray-100">
                            {visaRegions.map((region, idx) => (
                                <div key={idx}>
                                    <p className={`text-xs font-extrabold uppercase mb-3 flex items-center gap-2 ${region.text}`}>
                                        <span className="text-lg">{region.icon}</span> {region.region}
                                    </p>
                                    <div className="grid grid-cols-2 gap-2">
                                        {region.countries.map((c, i) => (
                                            <Link key={i} href={c.href} className="text-sm text-gray-600 bg-white px-3 py-2 rounded border border-gray-100 text-center shadow-sm" onClick={() => setMobileMenuOpen(false)}>
                                                {c.name}
                                            </Link>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
                <Link href="/company/about" className="block px-4 py-3 rounded-xl font-bold text-gray-700 hover:bg-gray-50 hover:text-blue-600 transition" onClick={() => setMobileMenuOpen(false)}>
                    🏢 About Us
                </Link>
                <Link href="/company/reviews" className="block px-4 py-3 rounded-xl font-bold text-gray-700 hover:bg-gray-50 hover:text-blue-600 transition" onClick={() => setMobileMenuOpen(false)}>
                    ⭐ Reviews
                </Link>
                <Link href="/company/careers" className="block px-4 py-3 rounded-xl font-bold text-gray-700 hover:bg-gray-50 hover:text-blue-600 transition" onClick={() => setMobileMenuOpen(false)}>
                    💼 Careers
                </Link>
            </div>

            {/* Mobile Call Now Button */}
            {!currentUser && (
                <div className="pt-8 px-4">
                    <button onClick={handleRandomCall} className="w-full bg-blue-600 text-white py-3.5 rounded-xl font-bold shadow-lg shadow-blue-200 active:scale-95 transition flex items-center justify-center gap-2">
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" /></svg>
                        Call Now
                    </button>
                </div>
            )}
          </div>
        </div>
      )}
    </nav>
  );
};

export default Navbar;