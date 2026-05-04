// ফাইল পাথ: src/app/draw/game-14/page.tsx
"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { Loader2, Trophy, User, Phone, MapPin, CreditCard, CheckCircle2, Star, Printer, ShieldCheck } from "lucide-react";

export default function WinnerDetailsPage() {
  const [loading, setLoading] = useState(true);
  const [winner, setWinner] = useState<any>(null);

  useEffect(() => {
    const fetchWinner = async () => {
      setLoading(true);
      // ড্র শেষে ডাটাবেসে শুধু ১ জনই থাকবে, তাকে আনা হচ্ছে
      const { data, error } = await supabase.from('winner_campaign').select('*').limit(1).maybeSingle();
      if (data) setWinner(data);
      setLoading(false);
    };
    fetchWinner();
  }, []);

  // 🎯 ফোন নাম্বার মাস্কিং ফাংশন (শেষ ৪ ডিজিট হাইড করার জন্য)
  const maskPhone = (phone: string) => {
    if (!phone) return "N/A";
    const cleanPhone = phone.replace(/\D/g, "");
    if (cleanPhone.length >= 11) {
        return cleanPhone.slice(0, 7) + "****"; // ১১ ডিজিটের মধ্যে শেষ ৪টি হাইড
    }
    return phone.slice(0, -4) + "****";
  };

  if (loading) return (
    <div className="h-full flex flex-col items-center justify-center bg-gray-50">
        <Loader2 className="animate-spin text-blue-600 mb-4" size={40} />
        <p className="font-bold text-gray-500 uppercase tracking-widest text-sm">বিজয়ীর তথ্য লোড হচ্ছে...</p>
    </div>
  );

  if (!winner) return (
    <div className="h-full flex flex-col items-center justify-center bg-gray-50 p-6 text-center">
        <div className="w-20 h-20 bg-gray-200 rounded-full flex items-center justify-center mb-4 text-gray-400 text-3xl">?</div>
        <h2 className="text-2xl font-black text-gray-400 uppercase">এখনো কোনো বিজয়ী নির্ধারিত হয়নি!</h2>
        <p className="text-gray-500 mt-2 font-medium">আগে ড্র রাউন্ডগুলো শেষ করে বিজয়ী নির্বাচন করুন।</p>
    </div>
  );

  return (
    <div className="h-full w-full bg-gray-50 p-6 md:p-12 overflow-y-auto font-sans">
      
      {/* 🎉 Celebratory Header */}
      <div className="max-w-4xl mx-auto text-center mb-12 animate-in fade-in duration-700">
          <div className="inline-flex items-center gap-3 bg-amber-100 border border-amber-200 px-6 py-2 rounded-full text-amber-700 mb-6 shadow-sm">
              <Trophy size={20} className="animate-bounce" />
              <span className="font-black uppercase tracking-widest text-sm">Official Winner Profile</span>
          </div>
          <h1 className="text-4xl md:text-6xl font-black text-slate-900 leading-tight">অভিনন্দন! {winner.name}</h1>
          <p className="text-slate-500 font-bold mt-3 text-lg italic">আপনার প্রবাস যাত্রার স্বপ্ন এখন আমাদের অঙ্গীকার।</p>
      </div>

      <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-8">
          
          {/* 🎫 Ticket Card */}
          <div className="md:col-span-1 bg-gradient-to-br from-blue-600 to-indigo-700 rounded-[2.5rem] p-8 text-white flex flex-col items-center justify-center shadow-2xl relative overflow-hidden group">
              <div className="absolute -top-10 -right-10 w-32 h-32 bg-white/10 rounded-full blur-2xl group-hover:scale-150 transition-transform duration-700"></div>
              <Star className="text-amber-400 fill-amber-400 mb-4" size={40} />
              <p className="text-blue-100 font-bold uppercase text-[10px] tracking-widest mb-1">Winning Ticket</p>
              <h2 className="text-4xl font-mono font-black tracking-widest">{winner.ticket_no}</h2>
              <div className="mt-8 pt-8 border-t border-white/20 w-full text-center">
                  <p className="text-[10px] text-blue-200 uppercase font-black tracking-widest">Draw Session</p>
                  <p className="font-bold text-sm">Free Visa Friday 2026</p>
              </div>
          </div>

          {/* 👤 Info Grid */}
          <div className="md:col-span-2 space-y-6">
              <div className="bg-white rounded-[2rem] p-8 shadow-sm border border-gray-100 space-y-8 relative overflow-hidden">
                  
                  {/* Security Watermark */}
                  <ShieldCheck size={150} className="absolute -right-10 -bottom-10 text-gray-50 opacity-50 pointer-events-none" />

                  {/* Name & ID */}
                  <div className="flex items-start gap-4 relative z-10">
                      <div className="w-12 h-12 bg-blue-50 rounded-xl flex items-center justify-center text-blue-600 shadow-inner">
                          <User size={24} />
                      </div>
                      <div>
                          <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">পুরো নাম</p>
                          <h3 className="text-2xl font-black text-slate-800 uppercase">{winner.name}</h3>
                      </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 relative z-10">
                      {/* Mobile (Hiding last 4 digits) */}
                      <div className="flex items-start gap-4">
                          <div className="w-12 h-12 bg-green-50 rounded-xl flex items-center justify-center text-green-600">
                              <Phone size={24} />
                          </div>
                          <div>
                              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">মোবাইল নম্বর (সুরক্ষিত)</p>
                              <h3 className="text-xl font-bold text-slate-800 font-mono tracking-widest">
                                  {maskPhone(winner.mobile)}
                              </h3>
                          </div>
                      </div>

                      {/* Address */}
                      <div className="flex items-start gap-4">
                          <div className="w-12 h-12 bg-orange-50 rounded-xl flex items-center justify-center text-orange-600">
                              <MapPin size={24} />
                          </div>
                          <div>
                              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">ঠিকানা</p>
                              <h3 className="text-xl font-bold text-slate-800 uppercase">{winner.address}</h3>
                          </div>
                      </div>

                      {/* Passport */}
                      <div className="flex items-start gap-4">
                          <div className="w-12 h-12 bg-purple-50 rounded-xl flex items-center justify-center text-purple-600">
                              <CreditCard size={24} />
                          </div>
                          <div>
                              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">পাসপোর্ট নম্বর</p>
                              <h3 className="text-xl font-bold text-slate-800 font-mono">{winner.passport_no || "N/A"}</h3>
                          </div>
                      </div>

                      {/* Driving License */}
                      <div className="flex items-start gap-4">
                          <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${winner.has_license === 'YES' ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'}`}>
                              <CheckCircle2 size={24} />
                          </div>
                          <div>
                              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">ড্রাইভিং লাইসেন্স</p>
                              <h3 className={`text-xl font-black uppercase ${winner.has_license === 'YES' ? 'text-emerald-600' : 'text-red-600'}`}>
                                  {winner.has_license === 'YES' ? 'আছে (YES)' : 'নেই (NO)'}
                              </h3>
                          </div>
                      </div>
                  </div>
              </div>

              {/* Print Button */}
              <button 
                  onClick={() => window.print()}
                  className="w-full bg-slate-900 hover:bg-black text-white py-5 rounded-2xl font-black uppercase tracking-widest flex items-center justify-center gap-3 transition-all shadow-xl active:scale-95"
              >
                  <Printer size={20} /> তথ্য প্রিন্ট করুন
              </button>
          </div>
      </div>

      <div className="mt-20 text-center text-gray-400 font-bold text-[10px] uppercase tracking-[0.3em]">
          Official Winner Selection Record - Al Islah International
      </div>

    </div>
  );
}