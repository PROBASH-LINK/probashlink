"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Link from "next/link";
import { Hammer, Clock, ArrowLeft } from "lucide-react";

export default function KhilkhetOfficePage() {
  return (
    <main className="bg-surface-f0f2f5 min-h-screen font-sans text-ink-slate-800 flex flex-col justify-between">
      <Navbar />

      <section className="pt-32 pb-20 px-4 md:px-6 flex-grow flex items-center justify-center relative overflow-hidden">
        {/* Abstract Background Shapes */}
        <div className="absolute top-10 right-10 w-64 h-64 bg-emerald-500 rounded-full blur-3xl opacity-10 pointer-events-none"></div>
        <div className="absolute bottom-10 left-10 w-64 h-64 bg-blue-500 rounded-full blur-3xl opacity-10 pointer-events-none"></div>

        {/* Coming Soon Card */}
        <div className="bg-surface-white max-w-xl w-full rounded-[2rem] p-10 md:p-16 shadow-2xl shadow-line-slate-200/50 text-center relative z-10 border border-line-slate-100 animate-in zoom-in-95 duration-500">

            {/* Animated Icons */}
            <div className="w-24 h-24 bg-surface-emerald-50 text-ink-emerald-700 rounded-3xl flex items-center justify-center mx-auto mb-8 shadow-inner relative">
                <Hammer size={40} className="animate-bounce" />
                <div className="absolute -bottom-3 -right-3 bg-surface-orange-100 text-ink-orange-700 p-2.5 rounded-full border-4 border-white shadow-sm">
                    <Clock size={20} className="animate-pulse" />
                </div>
            </div>

            <span className="inline-block py-1.5 px-4 rounded-lg bg-surface-slate-50 text-ink-slate-500 font-black uppercase tracking-widest text-xs print:text-[10px] mb-4 border border-line-slate-200 shadow-sm">
                🇧🇩 Khilkhet Office - BD
            </span>

            <h1 className="text-3xl md:text-4xl font-black text-ink-slate-900 mb-4 tracking-tight">
                কাজ চলছে... 🚧
            </h1>

            <p className="text-ink-slate-500 text-sm md:text-base font-medium leading-relaxed mb-10 px-2">
                খিলক্ষেত অফিসের এই পেজটির আপডেটের কাজ বর্তমানে চলমান রয়েছে। আমরা খুব দ্রুতই বিস্তারিত সকল তথ্য নিয়ে পেজটি লাইভ করবো ইনশাআল্লাহ!
            </p>

            <Link href="/" className="inline-flex items-center justify-center gap-2 bg-emerald-700 hover:bg-emerald-800 text-white px-8 py-4 rounded-2xl font-black uppercase tracking-widest transition-all shadow-lg shadow-emerald-600/30 active:scale-95 w-full sm:w-auto">
                <ArrowLeft size={18} /> হোমে ফিরে যান
            </Link>
        </div>
      </section>

      <Footer />
    </main>
  );
}
