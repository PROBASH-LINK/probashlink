// ফাইল পাথ: src/app/services/asia/malaysia/page.tsx
"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Testimonials from "@/components/Testimonials";
import Link from "next/link";
import { CheckCircle2, Briefcase, Clock, ShieldCheck, ChevronRight, CreditCard } from "lucide-react";

export default function MalaysiaLandingPage() {

  // 🎯 আপনার UddoktaPay পেমেন্ট লিংক
  const PAYMENT_LINK = "https://pay.alislah.agency/paymentlink/pay/gBcPMDJH4Oloyn32C6KokVbITZHQb8tq4oA7tTIo";

  // স্ক্রল ফাংশন
  const scrollToBooking = () => {
      document.getElementById('booking-section')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <main className="bg-surface-f8fafc min-h-screen font-sans text-ink-slate-800">
      <Navbar />

      {/* ================= HERO SECTION ================= */}
      <section className="relative pt-32 pb-20 px-6 overflow-hidden bg-slate-900 text-white">
        <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-blue-500/10 rounded-full blur-[100px] pointer-events-none"></div>
        <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-emerald-500/10 rounded-full blur-[100px] pointer-events-none"></div>

        <div className="relative z-10 max-w-6xl mx-auto flex flex-col md:flex-row items-center gap-12">
            <div className="flex-1 text-center md:text-left">
                <div className="inline-flex items-center gap-2 bg-white/5 border border-white/10 px-4 py-2 rounded-full text-xs font-black uppercase tracking-widest mb-6">
                    <span className="text-xl">🇲🇾</span> 100% Guaranteed Calling Visa
                </div>
                <h1 className="text-4xl md:text-6xl font-black mb-6 leading-[1.15] tracking-tight">
                    Start Your Global Career in <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-emerald-400">Malaysia</span>
                </h1>
                <p className="text-ink-slate-400 text-lg mb-8 leading-relaxed max-w-xl mx-auto md:mx-0">
                    Join thousands of successful candidates working in Malaysia&apos;s top Plantations and Construction sectors. Processed directly via Govt. Approved RL-1628.
                </p>

                <div className="flex flex-col sm:flex-row items-center gap-4 justify-center md:justify-start">
                    <Link href={PAYMENT_LINK} className="w-full sm:w-auto bg-action-blue-600 hover:bg-action-blue-500 text-white px-8 py-4 rounded-2xl font-black uppercase tracking-widest transition-all shadow-lg shadow-blue-500/20 flex items-center justify-center gap-2">
                        Apply Now <ChevronRight size={18} />
                    </Link>
                    <Link href="tel:+8801964716016" className="w-full sm:w-auto bg-white/5 hover:bg-white/10 border border-white/10 text-white px-8 py-4 rounded-2xl font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2">
                        Call for Details
                    </Link>
                </div>
            </div>

            <div className="w-full md:w-[400px] flex flex-col gap-4">
                <div className="bg-white/5 border border-white/10 p-5 rounded-2xl flex items-center gap-4 hover:bg-white/10 transition">
                    <div className="bg-blue-500/20 p-3 rounded-xl text-ink-blue-400"><ShieldCheck size={24}/></div>
                    <div>
                        <p className="font-black text-lg text-white">RL-1628</p>
                        <p className="text-xs print:text-[10px] text-ink-slate-400 font-bold uppercase tracking-widest">Govt. Approved Agency</p>
                    </div>
                </div>
                <div className="bg-white/5 border border-white/10 p-5 rounded-2xl flex items-center gap-4 hover:bg-white/10 transition">
                    <div className="bg-emerald-500/20 p-3 rounded-xl text-ink-emerald-400"><CheckCircle2 size={24}/></div>
                    <div>
                        <p className="font-black text-lg text-white">Calling Visa</p>
                        <p className="text-xs print:text-[10px] text-ink-slate-400 font-bold uppercase tracking-widest">Ready & Available</p>
                    </div>
                </div>
                <div className="bg-white/5 border border-white/10 p-5 rounded-2xl flex items-center gap-4 hover:bg-white/10 transition">
                    <div className="bg-orange-500/20 p-3 rounded-xl text-ink-orange-400"><Clock size={24}/></div>
                    <div>
                        <p className="font-black text-lg text-white">30-45 Days</p>
                        <p className="text-xs print:text-[10px] text-ink-slate-400 font-bold uppercase tracking-widest">Fast Processing Time</p>
                    </div>
                </div>
            </div>
        </div>
      </section>

      {/* ================= JOB SECTORS ================= */}
      <section className="py-20 px-6 max-w-6xl mx-auto">
        <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-black text-ink-slate-900 mb-4">Available Job Sectors</h2>
            <p className="text-ink-slate-500 font-medium max-w-2xl mx-auto">We offer secure jobs with outstanding facilities including overtime, free accommodation, and comprehensive medical benefits.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* 1. Plantation */}
            <Link href={PAYMENT_LINK} className="bg-surface-white p-8 rounded-[2rem] shadow-sm border-2 border-emerald-500 hover:shadow-xl hover:-translate-y-1 transition-all cursor-pointer relative group overflow-hidden flex flex-col">
                <div className="absolute top-0 right-0 bg-emerald-700 text-white text-xs print:text-[10px] font-black uppercase tracking-widest px-4 py-1.5 rounded-bl-xl">Limited Slot</div>
                <div className="w-14 h-14 bg-surface-emerald-50 text-ink-emerald-700 rounded-2xl flex items-center justify-center mb-6">
                    <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                </div>
                <h3 className="text-2xl font-black text-ink-slate-900 mb-1">Plantation</h3>
                <p className="text-ink-slate-500 text-xs font-bold uppercase tracking-widest mb-6 border-b border-line-slate-100 pb-4">Palm oil & Agriculture</p>
                <ul className="space-y-3 mb-8 flex-1">
                    <li className="flex items-center gap-2 text-sm font-bold text-ink-slate-700"><CheckCircle2 size={16} className="text-ink-emerald-700"/> Basic Salary: 1,700 RM</li>
                    <li className="flex items-center gap-2 text-sm font-bold text-ink-slate-700"><CheckCircle2 size={16} className="text-ink-emerald-700"/> Huge Overtime (OT)</li>
                    <li className="flex items-center gap-2 text-sm font-bold text-ink-slate-700"><CheckCircle2 size={16} className="text-ink-emerald-700"/> Attendance Allowance</li>
                    <li className="flex items-center gap-2 text-sm font-bold text-ink-slate-700"><CheckCircle2 size={16} className="text-ink-emerald-700"/> Free Accommodation</li>
                    <li className="flex items-center gap-2 text-sm font-bold text-ink-slate-700"><CheckCircle2 size={16} className="text-ink-emerald-700"/> Transport Provided</li>
                    <li className="flex items-center gap-2 text-sm font-bold text-ink-slate-700"><CheckCircle2 size={16} className="text-ink-emerald-700"/> Free Medical & Insurance</li>
                </ul>
                <div className="text-ink-emerald-700 font-black text-sm uppercase tracking-widest flex items-center gap-2 mt-auto group-hover:gap-3 transition-all">Book Now <ChevronRight size={16}/></div>
            </Link>

            {/* 2. Construction (Not Started) */}
            <div className="bg-surface-slate-50 p-8 rounded-[2rem] border border-line-slate-200 relative overflow-hidden flex flex-col opacity-70 grayscale-[50%] select-none">
                <div className="absolute top-0 right-0 bg-slate-500 text-white text-xs print:text-[10px] font-black uppercase tracking-widest px-4 py-1.5 rounded-bl-xl">Not Started Yet</div>
                <div className="w-14 h-14 bg-surface-slate-200 text-ink-slate-500 rounded-2xl flex items-center justify-center mb-6">
                    <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg>
                </div>
                <h3 className="text-2xl font-black text-ink-slate-700 mb-1">Construction</h3>
                <p className="text-ink-slate-500 text-xs font-bold uppercase tracking-widest mb-6 border-b border-line-slate-200 pb-4">Civil & Engineering</p>
                <ul className="space-y-3 mb-8 flex-1">
                    <li className="flex items-center gap-2 text-sm font-bold text-ink-slate-600"><CheckCircle2 size={16} className="text-ink-slate-600"/> Basic Salary: 2,000 RM</li>
                    <li className="flex items-center gap-2 text-sm font-bold text-ink-slate-600"><CheckCircle2 size={16} className="text-ink-slate-600"/> Huge Overtime (OT)</li>
                    <li className="flex items-center gap-2 text-sm font-bold text-ink-slate-600"><CheckCircle2 size={16} className="text-ink-slate-600"/> Attendance Allowance</li>
                    <li className="flex items-center gap-2 text-sm font-bold text-ink-slate-600"><CheckCircle2 size={16} className="text-ink-slate-600"/> Free Accommodation</li>
                    <li className="flex items-center gap-2 text-sm font-bold text-ink-slate-600"><CheckCircle2 size={16} className="text-ink-slate-600"/> Transport Provided</li>
                    <li className="flex items-center gap-2 text-sm font-bold text-ink-slate-600"><CheckCircle2 size={16} className="text-ink-slate-600"/> Free Medical & Insurance</li>
                </ul>
                <div className="text-ink-slate-500 font-black text-sm uppercase tracking-widest mt-auto">Coming Soon</div>
            </div>

            {/* 3. Factory Worker (Not Started) */}
            <div className="bg-surface-slate-50 p-8 rounded-[2rem] border border-line-slate-200 relative overflow-hidden flex flex-col opacity-70 grayscale-[50%] select-none">
                <div className="absolute top-0 right-0 bg-slate-500 text-white text-xs print:text-[10px] font-black uppercase tracking-widest px-4 py-1.5 rounded-bl-xl">Not Started Yet</div>
                <div className="w-14 h-14 bg-surface-slate-200 text-ink-slate-500 rounded-2xl flex items-center justify-center mb-6">
                    <Briefcase size={24} />
                </div>
                <h3 className="text-2xl font-black text-ink-slate-700 mb-1">Factory Worker</h3>
                <p className="text-ink-slate-500 text-xs font-bold uppercase tracking-widest mb-6 border-b border-line-slate-200 pb-4">Manufacturing Lines</p>
                <ul className="space-y-3 mb-8 flex-1">
                    <li className="flex items-center gap-2 text-sm font-bold text-ink-slate-600"><CheckCircle2 size={16} className="text-ink-slate-600"/> Basic Salary: 1,500 RM</li>
                    <li className="flex items-center gap-2 text-sm font-bold text-ink-slate-600"><CheckCircle2 size={16} className="text-ink-slate-600"/> Huge Overtime (OT)</li>
                    <li className="flex items-center gap-2 text-sm font-bold text-ink-slate-600"><CheckCircle2 size={16} className="text-ink-slate-600"/> Attendance Allowance</li>
                    <li className="flex items-center gap-2 text-sm font-bold text-ink-slate-600"><CheckCircle2 size={16} className="text-ink-slate-600"/> Free Accommodation</li>
                    <li className="flex items-center gap-2 text-sm font-bold text-ink-slate-600"><CheckCircle2 size={16} className="text-ink-slate-600"/> Transport Provided</li>
                    <li className="flex items-center gap-2 text-sm font-bold text-ink-slate-600"><CheckCircle2 size={16} className="text-ink-slate-600"/> Free Medical & Insurance</li>
                </ul>
                <div className="text-ink-slate-500 font-black text-sm uppercase tracking-widest mt-auto">Coming Soon</div>
            </div>
        </div>
      </section>

      {/* ================= PAYMENT GATEWAY / BOOKING SECTION ================= */}
      <section id="booking-section" className="py-20 px-6 bg-slate-900 text-white">
        <div className="max-w-5xl mx-auto">
            <div className="text-center mb-10">
                <h2 className="text-3xl md:text-5xl font-black mb-4">Start Your Processing Now</h2>
                <p className="text-ink-slate-400 font-medium max-w-2xl mx-auto">To book your file and start the medical processing, you need to pay the initial booking amount.</p>
            </div>

            <div className="bg-surface-white rounded-[2rem] p-6 md:p-10 shadow-2xl text-ink-slate-900 relative overflow-hidden flex flex-col md:flex-row items-center gap-10">

                {/* Left: Package Info */}
                <div className="flex-1 space-y-6 w-full">
                    <div>
                        <p className="text-xs font-black text-ink-slate-600 uppercase tracking-widest mb-1">Registration, Medical & Slot Reservation fee</p>
                        <h3 className="text-4xl md:text-5xl font-black text-ink-slate-900">৳ 3,000 <span className="text-base text-ink-slate-600 font-bold">BDT</span></h3>
                    </div>

                    <ul className="space-y-3 bg-surface-slate-50 p-6 rounded-2xl border border-line-slate-100">
                        <li className="flex items-center gap-3 text-sm font-bold text-ink-slate-700"><CheckCircle2 size={18} className="text-ink-green-700 shrink-0"/> Office Registration & File Setup</li>
                        <li className="flex items-center gap-3 text-sm font-bold text-ink-slate-700"><CheckCircle2 size={18} className="text-ink-green-700 shrink-0"/> Biometric & Test Medical</li>
                        <li className="flex items-center gap-3 text-sm font-bold text-ink-slate-700"><CheckCircle2 size={18} className="text-ink-green-700 shrink-0"/> Calling Visa Slot Reservation</li>
                    </ul>
                </div>

                {/* Right: Proceed Button */}
                <div className="w-full md:w-[380px] bg-surface-slate-50 p-8 rounded-3xl border border-line-slate-200 text-center flex flex-col justify-center">
                    <p className="text-xs font-black text-ink-slate-500 uppercase tracking-widest mb-5">Pay via Mobile Banking or Card</p>

                    {/* 🚀 PAYMENT BUTTON */}
                    <Link href={PAYMENT_LINK} className="w-full bg-action-blue-600 hover:bg-blue-700 text-white py-4 px-6 rounded-xl font-black uppercase tracking-widest shadow-lg shadow-blue-600/20 active:scale-95 transition-all flex items-center justify-center gap-2">
                        <CreditCard size={18} /> Pay ৳3,000 Now
                    </Link>

                    {/* 🚀 Updated Mobile Banking & Card Icons Array with solid SVGs and reliable URLs */}
                    <div className="mt-6 flex items-center justify-center gap-4 bg-surface-white py-3.5 px-4 rounded-xl border border-line-slate-200 shadow-sm transition-all opacity-90 hover:opacity-100">

                        {/* MasterCard SVG */}
                        <img src="data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAzNiAyMiI+PHBhdGggZmlsbD0iI0ZGNUYwMCIgZD0iTTIyLjY0IDExYzAgMy41MS0xLjY4IDYuNjItNC4yOSA4LjY0YTEwLjk3IDEwLjk3IDAgMCAxIDAtMTcuMjhjMi42MSAyLjAy NC4yOSA1LjEzIDQuMjkgOC42NHoiLz48cGF0aCBmaWxsPSIjRUIwMDFCIiBkPSJNMTQuMDUgMTFjMC00LjcgMi45Ny04LjcxIDcuMTUtMTAuNDVBMTAuOTggMTAuOTggMCAwIDAgMTEgMEM0LjkzIDAgMCA0LjkzIDAgMTFzNC45MyAxMSAxMSAxMWMzLjgxIDAgNy4xNy0xLjk0IDkuMTktNC45NGExMS4wMiAxMS4wMiAwIDAgMS02LjE0LTYuMDZ6Ii8+PHBhdGggZmlsbD0iI0Y3OUUxQiIgZD0iTTM2IDExYzAgNi4wNy00LjkzIDExLTExIDExLTMuODEgMC03LjE3LTEuOTQtOS4xOS00Ljk0IDIuNjEtMi4wMiA0LjI5LTUuMTMgNC4yOS04LjY0cy0xLjY4LTYuNjItNC4yOS04LjY0QTExLjAyIDExLjAyIDAgMCAxIDI1IDBjNi4wNyAwIDExIDQuOTMgMTEgMTF6Ii8+PC9zdmc+" className="h-6 w-auto object-contain" alt="MasterCard"/>

                        {/* Visa SVG */}
                        <img src="data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAzMiAxMCI+PHBhdGggZmlsbD0iIzE0MzRDQiIgZD0iTTE0LjY1NCAwbC0xLjAxIDYuMzA1aDEuNjIxbDEuMDA5LTYuMzA1aC0xLjYyek0yMy43NzcgMGMtLjM5NCAwLS43NDIuMTE1LS45OTIuMzM4bC0zLjQxNSA2LjAwMmgxLjcwNWwuMzQxLS45NTRoMi4wODNsLjE5Ni45NTRoMS41OWwtMS41MDgtNi4zNHpNMjIuMDIgNC4xNTJsLjY2Ni0xLjg0LjM4MiAxLjg0aC0xLjA0OHptLTExLjgzLTQuMTUyTDguMjcgNC4yOTggNy45MTUgMi41YTEuNTk2IDEuNTk2IDAgMCAwLTEuNTA0LTEuMjVIMy4wMTNMMi45NCAuMzk0QzMuNjU1LjIgNC42NzUgMCA1LjY3NyAwYzEuMzc4IDAgMi4zNDguNjU3IDIuNjUxIDEuOTQ0bDEuMjQ2IDQuMzZoMS43MjRMMTMuMjUyIDBoLTEuNTAyem0tNi45NTMgMEguMDI4TDAgLjE4NWMuNjEzLjE2NyAxLjMwOS40MzEgMS44NjcuNzM0LjM0My4xNjcuNDMyLjMyNCAuNTIuNjU3bDEuMDE0IDQuNzI5SDUuMDZsLTEuODctNi4zMDV6Ii8+PC9zdmc+" className="h-4 w-auto object-contain" alt="Visa"/>

                        <div className="w-[1px] h-6 bg-surface-slate-200 mx-1"></div>

                        {/* bKash */}
                        <img src="https://freelogopng.com/images/all_img/1656227518bkash-logo-png.png" className="h-6 w-auto object-contain" alt="bKash"/>

                        {/* Nagad */}
                        <img src="https://freelogopng.com/images/all_img/1679746018nagad-logo-png.png" className="h-6 w-auto object-contain" alt="Nagad"/>
                    </div>
                </div>
            </div>
        </div>
      </section>

      <Testimonials />
      <Footer />
    </main>
  );
}
