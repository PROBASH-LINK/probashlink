"use client";

import Link from 'next/link';
import Image from 'next/image';
import { useState, useEffect } from 'react';

const Navbar = () => {
  // ডেস্কটপ মেনু স্টেট
  const [isVisaOpen, setIsVisaOpen] = useState(false);
  const [isCompanyOpen, setIsCompanyOpen] = useState(false);
  const [isAgentOpen, setIsAgentOpen] = useState(false);

  // মোবাইল মেনু স্টেট
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileVisaOpen, setMobileVisaOpen] = useState(false);
  const [mobileCompanyOpen, setMobileCompanyOpen] = useState(false);
  const [mobileAgentOpen, setMobileAgentOpen] = useState(false);

  // ইউজার লগইন স্টেট
  const [currentUser, setCurrentUser] = useState<any>(null);

  useEffect(() => {
    const storedUser = localStorage.getItem("currentUser");
    if (storedUser) {
      setCurrentUser(JSON.parse(storedUser));
    }
  }, []);

  // ২০টি WhatsApp নাম্বার
  const whatsappNumbers = [
    "8801901883400", "8801901883401", "8801901883402", "8801901883403",
    "8801901883404", "8801901883405", "8801901883406", "8801901883407",
    "8801901883408", "8801901883409", "8801901883410", "8801901883411",
    "8801901883412", "8801901883413", "8801901883414", "8801901883415",
    "8801901883416", "8801901883417", "8801901883418", "8801901883419"
  ];

  const handleBookCall = () => {
    const randomIndex = Math.floor(Math.random() * whatsappNumbers.length);
    const selectedNumber = whatsappNumbers[randomIndex];
    window.location.href = `tel:${selectedNumber}`;
  };

  const visaRegions = [
    {
      region: "Middle East",
      icon: "🏜️",
      countries: [
        { name: "Saudi Arabia", href: "/services/saudi-arabia" },
        { name: "Dubai (UAE)", href: "/services/dubai" },
        { name: "Qatar", href: "/services/qatar" },
        { name: "Oman", href: "/services/oman" },
        { name: "Kuwait", href: "/services/kuwait" },
        { name: "Bahrain", href: "/services/bahrain" }
      ]
    },
    {
      region: "Asia",
      icon: "🌏",
      countries: [
        { name: "Malaysia", href: "/services/malaysia" },
        { name: "Singapore", href: "/services/singapore" },
        { name: "South Korea", href: "/services/south-korea" },
        { name: "Maldives", href: "/services/maldives" },
        { name: "Brunei", href: "/services/brunei" }
      ]
    },
    {
      region: "Europe",
      icon: "🏰",
      countries: [
        { name: "Italy", href: "/services/italy" },
        { name: "Romania", href: "/services/romania" },
        { name: "Poland", href: "/services/poland" }
      ]
    }
  ];

  const agentItems = [{ title: "Agent Login", href: "/agent/login" }, { title: "Agent Registration", href: "/agent/register" }];
  const companyItems = [{ title: "About us", href: "/company/about" }, { title: "Reviews", href: "/company/reviews" }, { title: "Careers", href: "/company/careers" }];

  return (
    <nav className="bg-white sticky top-0 z-50 shadow-sm border-b border-gray-100 font-sans">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-20">
          
          {/* === ১. বাম পাশ: লোগো === */}
          <div className="flex-1 flex justify-start">
            <Link href="/">
              <Image src="/images/logo.png" alt="Logo" width={180} height={60} className="h-10 w-auto sm:h-14 object-contain" />
            </Link>
          </div>

          {/* === ২. মাঝখান: ডেস্কটপ মেনু === */}
          <div className="hidden lg:flex space-x-8 items-center justify-center">
            <Link href="/" className="text-gray-600 hover:text-blue-600 font-semibold text-sm xl:text-base">
                Home
            </Link>

            <div className="relative group px-3 py-2" onMouseEnter={() => setIsVisaOpen(true)} onMouseLeave={() => setIsVisaOpen(false)}>
              <button className="text-gray-600 group-hover:text-blue-600 font-semibold">Visa Services</button>
              {isVisaOpen && (
                <div className="absolute top-full left-1/2 -translate-x-1/2 w-[700px] bg-white shadow-xl border rounded-xl p-6 grid grid-cols-3 gap-6 animate-in fade-in slide-in-from-top-2">
                  {visaRegions.map((region, idx) => (
                    <div key={idx}>
                      <h4 className="font-bold text-gray-900 border-b pb-2 mb-2 flex items-center gap-2">{region.icon} {region.region}</h4>
                      <ul className="space-y-1">
                        {region.countries.map((c, i) => (
                          <li key={i}><Link href={c.href} className="block text-sm text-gray-600 hover:text-blue-600 hover:bg-blue-50 px-2 py-1 rounded">{c.name}</Link></li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <Link href="/company/about" className="text-gray-600 hover:text-blue-600 font-semibold">About us</Link>
            <Link href="/company/reviews" className="text-gray-600 hover:text-blue-600 font-semibold">Reviews</Link>
            <Link href="/company/careers" className="text-gray-600 hover:text-blue-600 font-semibold">Careers</Link>
          </div>

          {/* === ৩. ডান পাশ: বাটন / প্রোফাইল === */}
          <div className="hidden lg:flex flex-1 justify-end items-center gap-4">
            {currentUser ? (
                <Link href="/management/dashboard" className="flex items-center gap-3 bg-blue-50 px-4 py-2 rounded-full border border-blue-100 shadow-sm">
                    <div className="w-9 h-9 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-lg uppercase">{currentUser.name?.charAt(0)}</div>
                    <div className="text-left hidden xl:block"><p className="text-sm font-bold text-blue-700">View Profile</p></div>
                </Link>
            ) : (
                <button onClick={handleBookCall} className="bg-[#0091ff] text-white px-6 py-2 rounded-full font-bold text-sm hover:bg-blue-600 transition shadow-lg">Book a Call</button>
            )}
          </div>

          <div className="lg:hidden flex items-center">
            <button onClick={() => setMobileMenuOpen(!mobileMenuOpen)} className="text-gray-600 p-2"><span className="text-2xl font-bold">{mobileMenuOpen ? "✕" : "☰"}</span></button>
          </div>
        </div>
      </div>

      {/* === মোবাইল ড্রপডাউন মেনু (আপডেট করা লেআউট) === */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-white border-t absolute w-full left-0 top-20 shadow-2xl h-screen overflow-y-auto pb-20 z-40">
          <div className="px-4 pt-4 pb-6 space-y-2">
            
            <Link href="/" className="block text-center text-base font-bold text-gray-700 py-3 border-b border-gray-50" onClick={() => setMobileMenuOpen(false)}>Home</Link>

            {/* Visa Services Mobile */}
            <div className="py-2">
              <button 
                onClick={() => setMobileVisaOpen(!mobileVisaOpen)} 
                className="w-full flex justify-center items-center gap-2 text-center text-base font-bold text-gray-800 bg-gray-50 py-3 rounded-lg"
              >
                Visa Services <span>{mobileVisaOpen ? "▲" : "▼"}</span>
              </button>
              
              {mobileVisaOpen && (
                <div className="mt-4 px-2 space-y-6">
                  {/* Middle East & Asia পাশাপাশি */}
                  <div className="grid grid-cols-2 gap-4">
                    {visaRegions.slice(0, 2).map((region, idx) => (
                      <div key={idx} className="text-center">
                        <p className="text-xs font-extrabold text-blue-600 uppercase mb-2">{region.icon} {region.region}</p>
                        <div className="flex flex-col space-y-2">
                          {region.countries.map((c, i) => (
                            <Link key={i} href={c.href} className="text-xs text-gray-600 py-1" onClick={() => setMobileMenuOpen(false)}>{c.name}</Link>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                  {/* Europe নিচে ফুল উইডথ */}
                  <div className="w-full text-center border-t border-gray-100 pt-4">
                    {visaRegions.slice(2, 3).map((region, idx) => (
                      <div key={idx}>
                        <p className="text-xs font-extrabold text-blue-600 uppercase mb-3">{region.icon} {region.region}</p>
                        <div className="grid grid-cols-2 gap-x-2 gap-y-2">
                          {region.countries.map((c, i) => (
                            <Link key={i} href={c.href} className="text-xs text-gray-600 py-1" onClick={() => setMobileMenuOpen(false)}>{c.name}</Link>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Other Menus Centered */}
            <Link href="/company/about" className="block text-center text-base font-bold text-gray-700 py-3 border-b border-gray-50" onClick={() => setMobileMenuOpen(false)}>About us</Link>
            <Link href="/company/reviews" className="block text-center text-base font-bold text-gray-700 py-3 border-b border-gray-50" onClick={() => setMobileMenuOpen(false)}>Reviews</Link>
            <Link href="/company/careers" className="block text-center text-base font-bold text-gray-700 py-3 border-b border-gray-50" onClick={() => setMobileMenuOpen(false)}>Careers</Link>

            {!currentUser && (
                <div className="pt-6 px-4">
                    <button onClick={handleBookCall} className="w-full bg-[#0091ff] text-white py-4 rounded-full font-bold shadow-lg">Book a Call</button>
                </div>
            )}
          </div>
        </div>
      )}
    </nav>
  );
};

export default Navbar;