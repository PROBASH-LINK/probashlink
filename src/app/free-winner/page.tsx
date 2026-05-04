"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { Loader2, CheckCircle, Ticket, AlertTriangle, Gift } from "lucide-react";
import Navbar from "@/components/Navbar";
import dynamic from "next/dynamic";

const Footer = dynamic(() => import("@/components/Footer"), { ssr: false });

export default function MegaDrawPage() {
  const [loading, setLoading] = useState(false);
  const[successTicket, setSuccessTicket] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [userIp, setUserIp] = useState("");

  // 🎯 ইউজারের IP Address সংগ্রহ করা (ফেক এন্ট্রি ব্লক করার জন্য)
  useEffect(() => {
    fetch('https://api.ipify.org?format=json')
      .then(res => res.json())
      .then(data => setUserIp(data.ip))
      .catch(err => console.error("IP Fetch Error:", err));
  },[]);

  const handleRegister = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg("");

    const formData = new FormData(e.currentTarget);
    const mobile = formData.get("mobile") as string;
    const cleanMobile = mobile.replace(/\D/g, "");

    if (cleanMobile.length !== 11 || !cleanMobile.startsWith("01")) {
      setErrorMsg("অনুগ্রহ করে সঠিক ১১ ডিজিটের মোবাইল নাম্বার দিন।");
      setLoading(false); return;
    }

    try {
      // 🎯 ১. ডুপ্লিকেট চেক (মোবাইল এবং আইপি)
      const { data: existingEntry } = await supabase
        .from('winner_campaign')
        .select('ticket_no')
        .or(`mobile.eq.${cleanMobile},ip_address.eq.${userIp}`)
        .maybeSingle();

      if (existingEntry) {
        setErrorMsg("আপনি ইতিমধ্যে এই মোবাইল বা ডিভাইস থেকে একবার রেজিস্ট্রেশন করেছেন! আপনার টিকেট নাম্বার: " + existingEntry.ticket_no);
        setLoading(false); return;
      }

      // 🎯 ২. ইউনিক টিকেট নাম্বার জেনারেট (লটারির জন্য)
      const ticketCode = `WIN-${Math.random().toString(36).substring(2, 6).toUpperCase()}${Math.floor(10 + Math.random() * 90)}`;

      // 🎯 ৩. ডাটাবেসে সেভ করা
      const insertData = {
        ticket_no: ticketCode,
        name: formData.get("name"),
        mobile: cleanMobile,
        address: formData.get("address"),
        passport_no: formData.get("passport_no") || "N/A",
        has_license: formData.get("has_license"),
        ip_address: userIp || "UNKNOWN"
      };

      const { error } = await supabase.from('winner_campaign').insert([insertData]);

      if (error) {
        if (error.code === '23505') throw new Error("আপনি ইতিমধ্যে রেজিস্ট্রেশন করেছেন!");
        throw error;
      }

      setSuccessTicket(ticketCode);
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || "সার্ভার এরর! দয়া করে একটু পর আবার চেষ্টা করুন।");
    }
    setLoading(false);
  };

  return (
    <main className="min-h-screen bg-[#0B1120] font-sans text-white selection:bg-amber-500 selection:text-black">
      <Navbar />

      <section className="pt-32 pb-20 relative overflow-hidden flex items-center justify-center min-h-[90vh]">
        
        {/* 🎯 Background Glow Effects */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full h-full z-0 pointer-events-none">
          <div className="absolute top-20 left-10 w-96 h-96 bg-amber-500/20 rounded-full blur-[120px]"></div>
          <div className="absolute bottom-10 right-10 w-96 h-96 bg-blue-600/20 rounded-full blur-[120px]"></div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 relative z-10 w-full flex flex-col lg:flex-row gap-12 items-center">
          
          {/* 🎯 Left Side: Campaign Info */}
          <div className="flex-1 text-center lg:text-left">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 font-black text-xs uppercase tracking-widest mb-6 animate-pulse">
                <Gift size={16} /> ফ্রি ভিসা ফ্রাইডে
            </div>
            
            <h1 className="text-4xl md:text-6xl font-black mb-6 leading-tight tracking-tight">
                আল ইসলাহ মেগা ড্র <br/>
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-400 to-yellow-600">
                    স্বপ্নের প্রবাস যাত্রা! 🚀
                </span>
            </h1>
            
            <p className="text-slate-400 text-base md:text-lg mb-8 leading-relaxed max-w-xl mx-auto lg:mx-0">
                প্রতি শুক্রবার আল ইসলাহ ইন্টারন্যাশনাল-এর ফেসবুক লাইভ লটারিতে জিতলে সৌদি আরবে <strong>"কার ড্রাইভার"</strong> হিসেবে যাওয়ার সম্পূর্ণ খরচ জিরো! 
                <br/><br/>
                আজই রেজিস্ট্রেশন করুন এবং লাইভ ড্র-তে যুক্ত থাকুন।
            </p>

            <div className="grid grid-cols-2 gap-4 max-w-lg mx-auto lg:mx-0">
                <div className="bg-slate-800/50 border border-slate-700 p-4 rounded-2xl backdrop-blur-sm text-center">
                    <p className="text-amber-500 font-black text-xl mb-1">২৫০০ রিয়াল</p>
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">মাসিক নিশ্চিত আয়</p>
                </div>
                <div className="bg-slate-800/50 border border-slate-700 p-4 rounded-2xl backdrop-blur-sm text-center">
                    <p className="text-amber-500 font-black text-xl mb-1">১০০% ফ্রি</p>
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">আকামা ও মেডিকেল</p>
                </div>
            </div>
          </div>

          {/* 🎯 Right Side: Registration Form */}
          <div className="flex-1 w-full max-w-md mx-auto mt-10 lg:mt-0">
            <div className="bg-slate-900/80 backdrop-blur-xl border border-slate-700/50 rounded-[2.5rem] p-6 md:p-8 shadow-2xl relative">
                
                {successTicket ? (
                    // ==========================================
                    // 🎯 SUCCESS TICKET SCREEN
                    // ==========================================
                    <div className="text-center py-8 animate-in zoom-in duration-500">
                        <div className="w-20 h-20 md:w-24 md:h-24 bg-gradient-to-br from-amber-400 to-yellow-600 rounded-full flex items-center justify-center mx-auto mb-6 shadow-[0_0_40px_rgba(251,191,36,0.4)]">
                            <CheckCircle size={40} className="text-white" />
                        </div>
                        <h2 className="text-2xl md:text-3xl font-black text-white mb-2">রেজিস্ট্রেশন সফল!</h2>
                        <p className="text-slate-400 text-xs md:text-sm mb-8 px-2">আগামী শুক্রবারের লাইভ ড্র-এর জন্য আপনার টিকেট নাম্বার নিচে দেওয়া হলো।</p>
                        
                        <div className="bg-slate-800 border-2 border-dashed border-amber-500/50 p-5 md:p-6 rounded-2xl relative overflow-hidden">
                            <Ticket className="absolute -left-4 -top-4 text-amber-500/10 w-24 h-24 -rotate-12" />
                            <p className="text-[9px] md:text-[10px] font-black text-amber-500 uppercase tracking-widest mb-1 relative z-10">Your Mega Draw Ticket</p>
                            <p className="text-3xl md:text-4xl font-mono font-black text-white tracking-widest relative z-10">{successTicket}</p>
                        </div>
                        
                        <p className="text-[10px] md:text-xs text-slate-500 mt-6 font-medium">স্ক্রিনশট নিয়ে রাখুন। লাইভে এই নাম্বারটি উঠলেই আপনি বিজয়ী!</p>
                    </div>
                ) : (
                    // ==========================================
                    // 🎯 REGISTRATION FORM
                    // ==========================================
                    <>
                        <div className="text-center mb-8 border-b border-slate-800 pb-6">
                            <h2 className="text-xl md:text-2xl font-black text-white">🎟️ ফ্রি টিকেট সংগ্রহ করুন</h2>
                            <p className="text-[10px] md:text-xs text-slate-400 font-medium mt-2">একবারই ফর্ম পূরণ করা যাবে। সঠিক তথ্য দিন।</p>
                        </div>

                        {errorMsg && (
                            <div className="mb-6 bg-red-500/10 border border-red-500/20 text-red-400 p-4 rounded-2xl text-[10px] md:text-xs font-bold flex items-start gap-3">
                                <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                                <p>{errorMsg}</p>
                            </div>
                        )}

                        <form onSubmit={handleRegister} className="space-y-4 md:space-y-5">
                            <div>
                                <label className="text-[9px] md:text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2 mb-1.5 block">আপনার পুরো নাম *</label>
                                <input required name="name" type="text" className="w-full bg-slate-800/50 border border-slate-700 p-3.5 md:p-4 rounded-2xl outline-none focus:border-amber-500 focus:bg-slate-800 transition text-xs md:text-sm font-bold text-white placeholder-slate-600" placeholder="e.g. Md. Rahim" />
                            </div>
                            
                            <div>
                                <label className="text-[9px] md:text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2 mb-1.5 block">মোবাইল নাম্বার *</label>
                                <input required name="mobile" type="tel" maxLength={11} className="w-full bg-slate-800/50 border border-slate-700 p-3.5 md:p-4 rounded-2xl outline-none focus:border-amber-500 focus:bg-slate-800 transition text-xs md:text-sm font-mono font-bold text-white placeholder-slate-600" placeholder="017XXXXXXXX" />
                            </div>

                            <div>
                                <label className="text-[9px] md:text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2 mb-1.5 block">ঠিকানা (জেলা/থানা) *</label>
                                <input required name="address" type="text" className="w-full bg-slate-800/50 border border-slate-700 p-3.5 md:p-4 rounded-2xl outline-none focus:border-amber-500 focus:bg-slate-800 transition text-xs md:text-sm font-bold text-white placeholder-slate-600" placeholder="e.g. Dhaka" />
                            </div>
                            
                            <div className="grid grid-cols-2 gap-3 md:gap-4">
                                <div>
                                    <label className="text-[9px] md:text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2 mb-1.5 block truncate">পাসপোর্ট নাম্বার (ঐচ্ছিক)</label>
                                    <input name="passport_no" type="text" className="w-full bg-slate-800/50 border border-slate-700 p-3.5 md:p-4 rounded-2xl outline-none focus:border-amber-500 focus:bg-slate-800 transition text-xs md:text-sm font-mono font-bold text-white placeholder-slate-600" placeholder="E0..." />
                                </div>
                                <div>
                                    <label className="text-[9px] md:text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2 mb-1.5 block truncate">লাইসেন্স আছে? *</label>
                                    <select required name="has_license" className="w-full bg-slate-800/50 border border-slate-700 p-3.5 md:p-4 rounded-2xl outline-none focus:border-amber-500 focus:bg-slate-800 transition text-xs md:text-sm font-bold text-white cursor-pointer appearance-none">
                                        <option value="">নির্বাচন করুন</option>
                                        <option value="YES">হ্যাঁ (Yes)</option>
                                        <option value="NO">না (No)</option>
                                    </select>
                                </div>
                            </div>

                            <button disabled={loading} type="submit" className="w-full mt-2 bg-gradient-to-r from-amber-500 to-yellow-600 hover:from-amber-400 hover:to-yellow-500 text-slate-900 py-4 rounded-2xl font-black uppercase tracking-widest shadow-lg shadow-amber-500/20 active:scale-95 transition-all flex justify-center items-center gap-2 disabled:opacity-50 text-xs md:text-sm">
                                {loading ? <><Loader2 className="animate-spin" size={16}/> প্রসেসিং...</> : "সাবমিট করে টিকেট নিন"}
                            </button>
                        </form>
                    </>
                )}
            </div>
          </div>
        </div>
      </section>
      
      <Footer />
    </main>
  );
}