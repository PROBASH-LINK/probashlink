"use client";

import dynamic from "next/dynamic";
import Link from "next/link";

// 1. ডাইনামিক ইম্পোর্ট (পেজ লোড স্পিড বাড়ানোর জন্য)
const Navbar = dynamic(() => import("@/components/Navbar"), { ssr: true });
const Footer = dynamic(() => import("@/components/Footer"), { ssr: true });

export default function SuccessPage() {
  return (
    <main className="min-h-screen bg-slate-50 font-sans flex flex-col justify-between">
      <Navbar />
      
      {/* 2. মোবাইলে প্যাডিং কমানো হয়েছে (py-12) যাতে কন্টেন্ট উপরে থাকে */}
      <section className="flex-grow flex items-center justify-center py-12 px-4 md:py-20 md:px-6 relative overflow-hidden">
        
        {/* Background Decor */}
        <div className="absolute top-0 left-0 w-full h-full pointer-events-none">
            <div className="absolute top-1/4 -right-10 w-48 h-48 md:w-72 md:h-72 bg-green-100 rounded-full blur-3xl opacity-40"></div>
            <div className="absolute bottom-1/4 -left-10 w-56 h-56 md:w-80 md:h-80 bg-blue-100 rounded-full blur-3xl opacity-40"></div>
        </div>

        <div className="max-w-xl w-full relative z-10">
          
          {/* Main Success Card */}
          {/* 3. মোবাইলে প্যাডিং ও রাউন্ডনেস এডজাস্ট করা হয়েছে */}
          <div className="bg-white rounded-3xl md:rounded-[2.5rem] p-6 md:p-14 shadow-xl md:shadow-2xl shadow-slate-200 border border-white text-center animate-in fade-in slide-in-from-bottom-8 duration-700">
            
            {/* Animated Icon Container */}
            <div className="relative mb-6 md:mb-8 inline-block">
                {/* আইকন সাইজ রেস্পন্সিভ করা হয়েছে */}
                <div className="w-20 h-20 md:w-24 md:h-24 bg-green-50 rounded-full flex items-center justify-center relative z-10 animate-[bounce_2s_infinite]">
                    <svg className="w-10 h-10 md:w-12 md:h-12 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                    </svg>
                </div>
                {/* Ripple Effect */}
                <div className="absolute inset-0 w-20 h-20 md:w-24 md:h-24 bg-green-400 rounded-full animate-ping opacity-20"></div>
            </div>

            {/* Headline */}
            <h1 className="text-2xl md:text-5xl font-extrabold text-slate-900 mb-2 md:mb-3 tracking-tight">
                Success!
            </h1>
            <p className="text-base md:text-xl font-medium text-slate-500 mb-6 md:mb-8">
                Your application has been submitted securely.
            </p>
            
            {/* Info Box */}
            <div className="bg-blue-50 border border-blue-100 rounded-2xl p-5 md:p-6 mb-8 md:mb-10 text-left max-w-md mx-auto relative overflow-hidden">
                <div className="absolute top-0 right-0 p-4 opacity-10">
                    <svg className="w-12 h-12 md:w-16 md:h-16 text-blue-600" fill="currentColor" viewBox="0 0 20 20"><path d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z"/></svg>
                </div>
                <h3 className="font-bold text-blue-800 text-xs md:text-sm uppercase tracking-wide mb-1">What Happens Next?</h3>
                <p className="text-xs md:text-sm text-slate-600 leading-relaxed">
                    Our recruitment team has received your details. One of our consultants will contact you within <span className="font-bold text-slate-900">24 hours</span> to verify your information and schedule an interview.
                </p>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-3 md:gap-4 justify-center">
                <Link href="/" className="w-full sm:w-auto">
                    <button className="w-full sm:w-auto bg-slate-900 text-white px-6 py-3.5 md:px-8 md:py-4 rounded-xl font-bold text-sm hover:bg-slate-800 transition shadow-lg active:scale-95 flex items-center justify-center gap-2">
                        <span>🏠</span> Back to Home
                    </button>
                </Link>
                <Link href="/services/middleeast" className="w-full sm:w-auto">
                    <button className="w-full sm:w-auto bg-white border border-slate-200 text-slate-700 px-6 py-3.5 md:px-8 md:py-4 rounded-xl font-bold text-sm hover:bg-slate-50 hover:border-slate-300 transition active:scale-95 flex items-center justify-center gap-2">
                        <span>🌏</span> Browse Jobs
                    </button>
                </Link>
            </div>

            {/* Footer Note */}
            <div className="mt-8 md:mt-10 pt-6 border-t border-slate-100">
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">
                    AL ISLAH INTERNATIONAL | RL-1628
                </p>
                <p className="text-xs text-slate-400 mt-1">
                    Need assistance? Call <a href="tel:09647160160" className="text-blue-600 hover:underline font-bold">09647-160160</a>
                </p>
            </div>

          </div>
        </div>
      </section>

      <Footer />
    </main>
  );
}