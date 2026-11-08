"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Link from "next/link";
import { PhoneCall, MessageSquare, ChevronRight, MapPin, Lock } from "lucide-react"; // 🚀 Added Lock icon

export default function KsaOfficePage() {

  const riyadhTeam = [
    {
      id: 1,
      name: "OMAR SANY",
      role: "Branch Manager",
      phone: "05XXXXXXXX",
      whatsapp: "9665XXXXXXXX",
      image: "/images/en.png"
    },
    {
      id: 2,
      name: "MD HASAN",
      role: "Marketing Officer",
      phone: "05XXXXXXXX",
      whatsapp: "9665XXXXXXXX",
      image: "/images/en.png"
    },
    {
      id: 3,
      name: "MD RAHIM",
      role: "Marketing Officer",
      phone: "05XXXXXXXX",
      whatsapp: "9665XXXXXXXX",
      image: "/images/en.png"
    },
    {
      id: 4,
      name: "MD KARIM",
      role: "Marketing Officer",
      phone: "05XXXXXXXX",
      whatsapp: "9665XXXXXXXX",
      image: "/images/en.png"
    }
  ];

  const services = [
    {
      id: 1,
      title: "কাফেলা ও ভিসা সেবা",
      desc: "ফুড ডেলিভারি কার ড্রাইভার, রেস্টুরেন্ট, কফিশপ, ফ্যাক্টরি, ওয়্যারহাউস, ক্লিনার।",
      icon: "🛂",
      href: "/ksa/visa",
      color: "from-blue-500 to-blue-600",
      bg: "bg-surface-blue-50",
      textColor: "text-ink-blue-600"
    },
    {
      id: 2,
      title: "এক্সিট সেবা",
      desc: "বারকোড এক্সিট, হুরুপ এক্সিট, রি-এন্ট্রি এক্সিট, এক্সপায়ার এক্সিট।",
      icon: "✈️",
      href: "/ksa/exit",
      color: "from-orange-500 to-orange-600",
      bg: "bg-surface-orange-50",
      textColor: "text-ink-orange-700"
    },
    {
      id: 3,
      title: "জাওয়াজাত সেবা",
      desc: "নিউ ইকামা ইস্যু, এক্সপায়ার ইকামা ইস্যু, তলব একসেপ্ট, হুরুপ-খুরুজ চেক।",
      icon: "🏢",
      href: "/ksa/jajo",
      color: "from-purple-500 to-purple-600",
      bg: "bg-surface-purple-50",
      textColor: "text-ink-purple-600"
    }
  ];

  return (
    <main className="bg-surface-f0f2f5 min-h-screen font-sans text-ink-slate-800 relative">
      <Navbar />

      {/* 1. Services Section */}
      <section className="pt-32 pb-16 px-4 md:px-6 max-w-7xl mx-auto relative z-20">
          <div className="text-center mb-12 animate-in fade-in slide-in-from-bottom-4 duration-500">
              <span className="inline-block py-1.5 px-4 rounded-full bg-surface-blue-100 text-ink-blue-700 font-black uppercase tracking-widest text-xs border border-line-blue-200 mb-4 shadow-sm">
                  🇸🇦 Al Islah International
              </span>
              <h1 className="text-3xl md:text-5xl font-black text-ink-slate-900 tracking-tight">
                  রিয়াদ অফিসে আমাদের <span className="text-ink-blue-700">সেবাসমূহ</span>
              </h1>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-8">
              {services.map((service, index) => (
                  <Link href={service.href} key={service.id} className="animate-in fade-in zoom-in duration-500" style={{ animationDelay: `${index * 100}ms` }}>
                      <div className="bg-surface-white rounded-[2rem] p-8 shadow-xl shadow-line-slate-200/50 hover:shadow-2xl hover:-translate-y-2 transition-all duration-300 border border-line-slate-100 group h-full flex flex-col items-center text-center cursor-pointer relative overflow-hidden">
                          <div className={`w-20 h-20 rounded-2xl flex items-center justify-center text-4xl mb-6 shadow-inner ${service.bg} group-hover:scale-110 transition-transform duration-300`}>
                              {service.icon}
                          </div>
                          <h3 className="text-xl font-black text-ink-slate-800 mb-3 group-hover:text-ink-blue-600 transition-colors">
                              {service.title}
                          </h3>
                          <p className="text-sm text-ink-slate-500 font-medium leading-relaxed mb-8 flex-1 px-2">
                              {service.desc}
                          </p>
                          <div className={`mt-auto flex items-center justify-center gap-2 text-xs font-black uppercase tracking-widest ${service.textColor} group-hover:gap-3 transition-all bg-surface-gray-50 px-6 py-3 rounded-xl w-full`}>
                              আবেদন করুন <ChevronRight size={16}/>
                          </div>
                          <div className={`absolute bottom-0 left-0 w-full h-1.5 bg-gradient-to-r ${service.color} scale-x-0 group-hover:scale-x-100 transition-transform origin-center duration-300`}></div>
                      </div>
                  </Link>
              ))}
          </div>
      </section>

      {/* 2. Meet The Team Section */}
      <section className="py-20 px-4 md:px-6 bg-surface-white border-y border-line-slate-200">
          <div className="max-w-7xl mx-auto">
              <div className="text-center mb-16">
                  <span className="text-ink-blue-700 font-black uppercase tracking-widest text-xs bg-surface-blue-50 px-4 py-1.5 rounded-full border border-line-blue-100">Riyadh Team</span>
                  <h2 className="text-3xl md:text-4xl font-black mt-4 text-ink-slate-900 tracking-tight">
                      আপনাদের সেবায় <span className="text-ink-blue-700">সবসময় প্রস্তুত</span>
                  </h2>
              </div>

              {/* Manager Card */}
              <div className="max-w-4xl mx-auto bg-gradient-to-br from-surface-blue-50 to-surface-white rounded-[2rem] p-8 md:p-12 flex flex-col md:flex-row items-center gap-8 shadow-xl shadow-blue-900/5 mb-12 border border-line-blue-100 relative overflow-hidden">
                  <img src={riyadhTeam[0].image} alt="Manager" className="w-32 h-32 md:w-40 md:h-40 rounded-full border-4 border-white object-cover shadow-lg shrink-0 z-10 bg-surface-slate-100" />
                  <div className="text-center md:text-left z-10 w-full">
                      <span className="bg-surface-blue-100 text-ink-blue-700 text-xs print:text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-md border border-line-blue-200">{riyadhTeam[0].role}</span>
                      <h3 className="text-2xl md:text-3xl font-black text-ink-slate-900 mt-3">{riyadhTeam[0].name}</h3>
                      <p className="text-ink-slate-600 text-sm mt-3 font-medium leading-relaxed max-w-xl">রিয়াদ অফিসে যেকোনো ধরনের জটিল ভিসা, জাওয়াজাত বা এক্সিট সমস্যার সমাধানে সরাসরি আমার সাথে যোগাযোগ করুন।</p>

                      <div className="flex flex-col sm:flex-row gap-3 mt-6">
                          <a href={`tel:${riyadhTeam[0].phone}`} className="flex-1 bg-action-blue-600 hover:bg-blue-700 text-white py-3.5 rounded-xl text-xs font-black uppercase tracking-widest flex items-center justify-center gap-2 transition active:scale-95 shadow-md shadow-blue-600/20">
                              <PhoneCall size={16}/> Call Now
                          </a>
                          <a href={`https://wa.me/${riyadhTeam[0].whatsapp}`} target="_blank" className="flex-1 bg-[#087f5b] hover:bg-[#075E54] text-white py-3.5 rounded-xl text-xs font-black uppercase tracking-widest flex items-center justify-center gap-2 transition active:scale-95 shadow-md shadow-green-500/20">
                              <MessageSquare size={16}/> WhatsApp
                          </a>
                      </div>
                  </div>
              </div>

              {/* Marketing Officers */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 max-w-5xl mx-auto">
                  {riyadhTeam.slice(1).map((staff) => (
                      <div key={staff.id} className="bg-surface-white border border-line-slate-100 p-8 rounded-[2rem] flex flex-col items-center text-center hover:shadow-2xl hover:shadow-blue-900/5 hover:border-line-blue-100 hover:-translate-y-1 transition-all duration-300 group">
                          <img src={staff.image} alt={staff.name} className="w-24 h-24 rounded-full mb-4 border-2 border-line-slate-50 group-hover:border-line-blue-200 transition-colors object-cover shadow-sm bg-surface-slate-100" />
                          <h4 className="text-lg font-black text-ink-slate-800">{staff.name}</h4>
                          <p className="text-xs print:text-[10px] text-ink-slate-500 font-bold uppercase tracking-widest bg-surface-slate-50 border border-line-slate-100 px-3 py-1 rounded-md mt-2">{staff.role}</p>

                          <div className="flex gap-3 w-full mt-6">
                              <a href={`tel:${staff.phone}`} className="w-full bg-surface-slate-50 hover:bg-action-blue-600 border border-line-slate-100 hover:border-blue-600 text-ink-slate-600 hover:text-white py-3 rounded-xl flex justify-center items-center transition shadow-sm">
                                  <PhoneCall size={18}/>
                              </a>
                              <a href={`https://wa.me/${staff.whatsapp}`} target="_blank" className="w-full bg-[#25D366]/10 border border-[#25D366]/20 hover:bg-[#087f5b] text-[#25D366] hover:text-white py-3 rounded-xl flex justify-center items-center transition shadow-sm">
                                  <MessageSquare size={18}/>
                              </a>
                          </div>
                      </div>
                  ))}
              </div>
          </div>
      </section>

      {/* 3. Location & Office Details */}
      <section id="location" className="py-20 bg-surface-f0f2f5 border-t border-line-slate-200">
          <div className="max-w-7xl mx-auto px-4 md:px-6">
              <div className="bg-surface-white rounded-[2rem] shadow-xl shadow-line-slate-200/50 border border-line-slate-100 overflow-hidden flex flex-col md:flex-row items-stretch">

                  {/* Left: Office Image */}
                  <div className="w-full md:w-1/2 h-64 md:h-auto min-h-[300px] relative bg-surface-slate-100 flex items-center justify-center p-4 md:p-8">
                      <img
                          src="/images/riyadh-office.png"
                          alt="Riyadh Office"
                          className="w-full h-full object-contain drop-shadow-lg rounded-xl hover:scale-105 transition-transform duration-500"
                      />
                  </div>

                  {/* Right: Content & Button */}
                  <div className="w-full md:w-1/2 p-8 md:p-12 lg:p-16 flex flex-col justify-center">
                      <div className="mb-6">
                          <span className="text-ink-blue-700 font-black uppercase tracking-widest text-xs bg-surface-blue-50 px-4 py-1.5 rounded-full border border-line-blue-100 inline-block">
                              Office Location
                          </span>
                      </div>
                      <h2 className="text-3xl md:text-4xl font-black text-ink-slate-900 mb-4 tracking-tight">
                          Visit Our <span className="text-ink-blue-700">Riyadh Office</span>
                      </h2>
                      <p className="text-ink-slate-600 text-base font-medium leading-relaxed mb-8">
                          আমাদের সৌদি আরবের শাখা রিয়াদের বাথা মার্কেটের সংলগ্ন এলাকায় অবস্থিত। প্রবাসী ভাইদের যেকোনো প্রয়োজনে সরাসরি আমাদের অফিসে আসার আমন্ত্রণ রইলো।
                      </p>

                      <div className="flex items-start gap-4 mb-10 bg-surface-slate-50 p-5 rounded-2xl border border-line-slate-100">
                          <div className="bg-surface-white p-2 rounded-xl shadow-sm shrink-0">
                              <MapPin className="text-ink-emerald-700" size={24} />
                          </div>
                          <div>
                              <h4 className="font-black text-ink-slate-800 text-lg">অফিসের ঠিকানা:</h4>
                              <p className="text-sm text-ink-slate-500 font-bold mt-1">Batha, Riyadh, Saudi Arabia <br/> (সৌদি আরবের রিয়াদ বাথা মার্কেট সংলগ্ন)</p>
                          </div>
                      </div>

                      <a
                          href="https://www.google.com/maps/search/?api=1&query=Al+Batha,+Riyadh,+Saudi+Arabia"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-2 bg-action-blue-600 hover:bg-blue-700 text-white px-8 py-4 rounded-2xl font-black uppercase tracking-widest transition-all shadow-lg shadow-blue-600/30 active:scale-95 w-full sm:w-auto"
                      >
                          <MapPin size={18} /> View on Google Map
                      </a>
                  </div>
              </div>
          </div>
      </section>

      {/* 🚀 4. NEW: KSA Branch Login Portal */}
      <section className="py-12 bg-surface-white border-t border-line-slate-200">
          <div className="max-w-4xl mx-auto px-4 md:px-6">
              <div className="bg-blue-600 rounded-[2rem] p-8 md:p-12 shadow-2xl relative overflow-hidden flex flex-col md:flex-row items-center justify-between gap-8 border border-blue-500">
                  <div className="absolute top-0 right-0 w-64 h-64 bg-white/20 rounded-full blur-3xl pointer-events-none"></div>

                  <div className="relative z-10 text-center md:text-left">
                      <span className="inline-block py-1 px-3 rounded-md bg-blue-800 text-white font-black uppercase tracking-widest text-xs print:text-[10px] border border-white/30 mb-3">
                          Staff Only
                      </span>
                      <h2 className="text-2xl md:text-3xl font-black text-white mb-2 tracking-tight">KSA Branch Portal</h2>
                      <p className="text-white font-medium text-sm max-w-sm">এই পোর্টালটি শুধুমাত্র আল ইসলাহ রিয়াদ ব্রাঞ্চের অফিসিয়াল স্টাফদের জন্য সংরক্ষিত।</p>
                  </div>

                  <div className="relative z-10 shrink-0 w-full md:w-auto">
                      <Link href="/ksa/login" className="flex items-center justify-center gap-2 bg-surface-white hover:bg-surface-gray-100 text-ink-blue-700 px-10 py-4 rounded-2xl font-black uppercase tracking-widest transition-all shadow-lg shadow-black/10 active:scale-95 w-full">
                          <Lock size={18} /> Staff Login
                      </Link>
                  </div>
              </div>
          </div>
      </section>

      <Footer />
    </main>
  );
}
