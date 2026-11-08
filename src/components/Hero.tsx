"use client";

import Link from "next/link";

const Hero = () => {
  return (
    // পরিবর্তন: pt-20 থেকে বাড়িয়ে pt-32 এবং md:pt-32 থেকে বাড়িয়ে md:pt-40 করা হয়েছে
    <section className="relative bg-surface-slate-50 pt-32 pb-16 md:pt-40 md:pb-24 overflow-hidden border-b border-line-slate-200">

      {/* Background Decor (Modern Gradient Blurs) */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full h-full z-0 pointer-events-none">
        <div className="absolute top-20 left-10 w-72 h-72 bg-surface-blue-200 rounded-full blur-[100px] opacity-30"></div>
        <div className="absolute bottom-20 right-10 w-80 h-80 bg-surface-purple-200 rounded-full blur-[100px] opacity-30"></div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 relative z-10 text-center">

        {/* Trust Badge */}
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-surface-white border border-line-blue-100 shadow-sm mb-8 animate-fade-in-up">
          <span className="flex h-2 w-2 relative">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500"></span>
          </span>
          <span className="text-xs print:text-[10px] md:text-xs font-bold text-ink-slate-500 uppercase tracking-wide">
            Govt. Approved Agent (RL-1628)
          </span>
        </div>

        {/* Main Title */}
        <h1 className="text-4xl sm:text-5xl md:text-7xl font-extrabold text-ink-slate-900 mb-6 tracking-tight leading-[1.1]">
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600">
            AL ISLAH
          </span>
          <br className="md:hidden" />
          <span className="text-ink-slate-800"> Team-as-a-Service</span>
        </h1>

        {/* Subtitle */}
        <p className="text-base sm:text-lg md:text-xl text-ink-slate-500 max-w-2xl mx-auto leading-relaxed mb-10 px-4">
          Your trusted partner for reliable Visa & Manpower Solutions across the
          <span className="text-ink-slate-800 font-semibold"> Middle East, Asia & Europe</span>.
          We build the bridge between talent and opportunity.
        </p>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 w-full">
          <Link href="/apply" className="w-full sm:w-auto">
            <button className="w-full sm:w-auto px-8 py-4 bg-action-blue-600 text-white rounded-xl font-bold text-sm md:text-base hover:bg-blue-700 transition shadow-lg shadow-line-blue-200 active:scale-95">
              Start Your Application 🚀
            </button>
          </Link>

          <Link href="/services/saudi-arabia" className="w-full sm:w-auto">
            <button className="w-full sm:w-auto px-8 py-4 bg-surface-white text-ink-slate-700 border border-line-slate-200 rounded-xl font-bold text-sm md:text-base hover:bg-surface-slate-50 transition shadow-sm active:scale-95 flex items-center justify-center gap-2">
              Explore Services
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" /></svg>
            </button>
          </Link>
        </div>

        {/* Stats / Trust Indicators */}
        <div className="mt-16 grid grid-cols-2 md:grid-cols-4 gap-4 border-t border-line-slate-200 pt-8">
            <div>
                <p className="text-2xl md:text-3xl font-bold text-ink-slate-800">10k+</p>
                <p className="text-xs text-ink-slate-500 uppercase font-semibold">Visas Processed</p>
            </div>
            <div>
                <p className="text-2xl md:text-3xl font-bold text-ink-slate-800">15+</p>
                <p className="text-xs text-ink-slate-500 uppercase font-semibold">Countries</p>
            </div>
            <div>
                <p className="text-2xl md:text-3xl font-bold text-ink-slate-800">100%</p>
                <p className="text-xs text-ink-slate-500 uppercase font-semibold">Success Rate</p>
            </div>
            <div>
                <p className="text-2xl md:text-3xl font-bold text-ink-slate-800">24/7</p>
                <p className="text-xs text-ink-slate-500 uppercase font-semibold">Support</p>
            </div>
        </div>

      </div>
    </section>
  );
};

export default Hero;
