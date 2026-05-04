// ফাইল পাথ: src/app/draw/page.tsx
"use client";

import { Trophy, ArrowLeft } from "lucide-react";

export default function DrawWelcomePage() {
  return (
    <div className="w-full h-full flex flex-col items-center justify-center relative p-8 bg-gray-50">
        
        {/* Background Glow (Light Theme) */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-blue-100 rounded-full blur-[120px] -z-10 pointer-events-none"></div>

        <div className="text-center animate-in zoom-in duration-700 bg-white p-16 rounded-[3rem] shadow-2xl border border-gray-100">
            <Trophy size={120} className="text-blue-600 mx-auto mb-6 drop-shadow-md animate-bounce" />
            
            <h1 className="text-5xl md:text-7xl font-black mb-4 text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600 uppercase tracking-tight">
                আল ইসলাহ মেগা ড্র
            </h1>
            
            <p className="text-2xl text-gray-500 font-bold mb-12">লাইভ ব্রডকাস্ট সিস্টেমে আপনাকে স্বাগতম!</p>
            
            <div className="bg-blue-50 border border-blue-200 px-8 py-5 rounded-2xl inline-flex items-center gap-3 text-blue-700 animate-pulse shadow-sm">
                <ArrowLeft size={28} />
                <span className="text-xl font-black tracking-widest uppercase">বাম পাশ থেকে গেম-০১ সিলেক্ট করে শুরু করুন</span>
            </div>
        </div>
    </div>
  );
}