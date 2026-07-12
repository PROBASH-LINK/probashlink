"use client";

import { useState, useTransition, memo } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import * as fpixel from "@/lib/fpixel";
import Navbar from "@/components/Navbar";

// Dynamic Imports
const Footer = dynamic(() => import("@/components/Footer"), { ssr: false });
const FloatingUI = dynamic(() => import("@/components/FloatingUI"), { ssr: false });

// 1. Heavy Background Component Memoized
const BackgroundDecorations = memo(() => (
  <div className="absolute top-0 left-0 w-full h-full pointer-events-none transform-gpu overflow-hidden">
    <div className="absolute top-10 right-0 w-72 h-72 bg-[#25D366] rounded-full blur-3xl opacity-20 will-change-transform"></div>
    <div className="absolute bottom-0 left-0 w-64 h-64 bg-[#128C7E] rounded-full blur-3xl opacity-20 will-change-transform"></div>
  </div>
));
BackgroundDecorations.displayName = "BackgroundDecorations";

export default function RegularApplyPage() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [isSuccess, setIsSuccess] = useState(false);
  const [showFloating, setShowFloating] = useState(false);

  // 2. Direct Submission Handler (Regular Staff Distribution Logic)
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg("");
    setLoading(true);

    const formData = new FormData(e.currentTarget);
    const name = formData.get("name") as string;
    const mobile = formData.get("mobile") as string;
    const city = formData.get("city") as string;

    startTransition(async () => {
      const cleanMobile = mobile.replace(/\D/g, "");
      const phoneRegex = /^01[3-9][0-9]{8}$/;

      // Validation
      if (!phoneRegex.test(cleanMobile)) {
        setErrorMsg("Please enter a valid 11-digit BD mobile number.");
        setLoading(false);
        return;
      }

      try {
        // ১. 12-Hour Duplicate Check Logic
        const { data: existingLead, error: checkError } = await supabase
            .from('leads')
            .select('created_at')
            .eq('mobile', cleanMobile)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();

        if (checkError) throw checkError;

        if (existingLead) {
            const lastSubmittedAt = new Date(existingLead.created_at).getTime();
            const now = Date.now();
            const hoursDifference = (now - lastSubmittedAt) / (1000 * 60 * 60);

            if (hoursDifference < 12) {
                setErrorMsg("This number was already submitted within the last 12 hours. Please try again later.");
                setLoading(false);
                return;
            }
        }

        // ২. Regular Staff দের ডাটাবেস থেকে আনা
        const { data: regularStaffs, error: staffError } = await supabase
            .from('staff_list')
            .select('*')
            .not('on_ad', 'is', false) 
            .order('id', { ascending: true });

        if (staffError || !regularStaffs || regularStaffs.length === 0) {
            throw new Error("No staff available for lead distribution right now.");
        }

        // ৩. Round Robin Distribution
        const { data: lastLead } = await supabase
            .from('leads')
            .select('assigned_to')
            .eq('source', 'paid_leads') 
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();

        let assignedStaff = regularStaffs[0]; 

        if (lastLead && lastLead.assigned_to) {
            const lastIndex = regularStaffs.findIndex(s => s.username === lastLead.assigned_to);
            if (lastIndex !== -1 && lastIndex < regularStaffs.length - 1) {
                assignedStaff = regularStaffs[lastIndex + 1];
            }
        }

        const assignedUsername = assignedStaff.username;
        const assignedPhone = assignedStaff.phone || "01964716016"; 
        const assignedName = assignedStaff.name;

        // ৪. ডাটাবেসে নতুন লিড ইনসার্ট করা এবং Magic Link এর জন্য ID বের করে আনা
        const { data: newLead, error: leadError } = await supabase.from('leads').insert({
            name: name,
            mobile: cleanMobile,
            city: city,
            country: "Saudi Arabia", 
            trade: "Visa Application",
            source: "paid_leads", 
            assigned_to: assignedUsername,
            status: "New"
        }).select().single(); 

        if (leadError) throw leadError;

        // ৫. Follow-up Schedule Logic
        const nowTime = new Date();
        const followUpSchedules =[
            { step: 1, time: new Date(nowTime.getTime() + 30 * 60000) },      
            { step: 2, time: new Date(nowTime.getTime() + 24 * 3600000) },    
            { step: 3, time: new Date(nowTime.getTime() + 48 * 3600000) },    
            { step: 4, time: new Date(nowTime.getTime() + 70 * 3600000) }     
        ];

        const followupData = followUpSchedules.map(s => ({
            lead_mobile: cleanMobile,
            staff_username: assignedUsername,
            step: s.step,
            scheduled_at: s.time.toISOString()
        }));

        await supabase.from('lead_followups').insert(followupData);

        // Pixel Event
        setTimeout(() => {
            if (typeof window !== "undefined" && (window as any).fbq) {
                fpixel.event("Lead", { content_name: "Regular Visa Application", status: "Submitted", currency: "BDT", value: 0 });
            }
        }, 0);

        setIsSuccess(true); 
        setLoading(false);

        // ডেইলি লিড কাউন্ট (Daily Target Tracker)
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0); 

        const { count: dailyLeadCount } = await supabase
            .from('leads')
            .select('id', { count: 'exact' })
            .eq('assigned_to', assignedUsername)
            .eq('source', 'paid_leads') 
            .gte('created_at', todayStart.toISOString());
            
        const currentLeadNumber = (dailyLeadCount || 0).toString().padStart(2, '0'); 

        // 🚀 NEW: ব্যাকগ্রাউন্ডে স্টাফকে নতুন শর্ট মেসেজ পাঠানো
        if (assignedPhone) {
            let staffPhoneForApi = assignedPhone.replace(/\D/g, "");
            if (staffPhoneForApi.startsWith("01")) staffPhoneForApi = "88" + staffPhoneForApi;

            // নাম্বার মাস্কিং
            const maskedMobile = cleanMobile.length === 11 
                ? cleanMobile.slice(0, 5) + "***" + cleanMobile.slice(-3) 
                : cleanMobile;

            // ম্যাজিক লিংক
            const magicLink = `https://www.alislahint.com/management/dashboard/my-leads?action=call&id=${newLead.id}&u=${assignedUsername}&key=alislah_auth_1628`;

            // 🟢 আপডেট করা মেসেজ টেমপ্লেট
            const staffMessage = `🎯 *আজকের লিড নং: ${currentLeadNumber}*\n\n👤 *ক্লায়েন্টের নাম:* ${name}\n📱 *মোবাইল নম্বর:* ${maskedMobile}\n📍 *শহর / জেলা:* ${city}\n\nনতুন লিড এসেছে, দ্রুত যোগাযোগ করতে নিচের লিংকে ক্লিক করুন:\n${magicLink}`;
            
            fetch('/api/send-whatsapp', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    phone: staffPhoneForApi, 
                    message: staffMessage 
                })
            }).catch(err => console.error("Staff WA Notification Error:", err));
        }

        // 🚀 NEW: কাস্টমারকে সরাসরি ফোন কল (Dialer) এ রিডাইরেক্ট করা
        let callPhone = assignedPhone.replace(/\D/g, "");
        if (callPhone.startsWith("01")) callPhone = "+88" + callPhone;
        else if (callPhone.startsWith("880")) callPhone = "+" + callPhone;

        // Open Phone Dialer instantly
        window.location.href = `tel:${callPhone}`;

      } catch (error: any) {
        console.error(error);
        setErrorMsg(error.message || "Submission failed. Please try again or check your connection.");
        setLoading(false);
      }
    });
  };

  return (
    <main className="min-h-screen bg-[#F0F2F5] font-sans relative flex flex-col justify-between">
      <Navbar />

      <section className="pt-28 pb-12 px-4 md:pt-40 md:pb-20 relative flex-grow flex items-center justify-center">
        <BackgroundDecorations />

        {/* Mobile First Card Container */}
        <div className="w-full max-w-xl mx-auto relative z-10 px-2 md:px-0">
          <div className="bg-white rounded-[2rem] shadow-2xl shadow-[#128C7E]/10 border border-white overflow-hidden transition-all duration-500">
            
            {!isSuccess ? (
                // ================= FORM VIEW =================
                <>
                    {/* Header */}
                    <div className="bg-gradient-to-br from-[#075E54] to-[#128C7E] p-8 md:p-10 text-center relative overflow-hidden">
                      {/* Decorative Call Icon pattern */}
                      <svg className="absolute -right-4 -bottom-4 w-32 h-32 text-white opacity-5" viewBox="0 0 24 24" fill="currentColor">
                         <path d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"/>
                      </svg>
                      
                      <h1 className="text-2xl md:text-3xl font-black text-white mb-2 relative z-10">
                        Apply & Connect
                      </h1>
                      <p className="text-emerald-100 text-sm font-medium relative z-10">
                        আপনার তথ্য দিয়ে আমাদের এক্সিকিউটিভকে কল করুন
                      </p>
                    </div>

                    <div className="p-6 md:p-10 bg-white">
                      <form onSubmit={handleSubmit} className="space-y-5">
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest ml-1">
                            Full Name <span className="text-red-500 ml-0.5 text-sm">*</span>
                          </label>
                          <input
                            required
                            name="name"
                            autoComplete="name"
                            type="text"
                            className="w-full px-5 py-4 rounded-2xl bg-[#F0F2F5] border border-transparent focus:border-[#25D366] focus:bg-white focus:ring-4 focus:ring-[#25D366]/10 outline-none transition-all placeholder-slate-400 text-slate-800 font-bold text-base"
                            placeholder="e.g. Md. Rahim"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest ml-1">
                            Mobile Number <span className="text-red-500 ml-0.5 text-sm">*</span>
                          </label>
                          <input
                            required
                            name="mobile"
                            autoComplete="tel"
                            inputMode="numeric"
                            type="tel"
                            maxLength={11}
                            className="w-full px-5 py-4 rounded-2xl bg-[#F0F2F5] border border-transparent focus:border-[#25D366] focus:bg-white focus:ring-4 focus:ring-[#25D366]/10 outline-none transition-all font-mono font-bold tracking-wider text-base text-slate-800"
                            placeholder="017XXXXXXXX"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest ml-1">
                            City / District <span className="text-red-500 ml-0.5 text-sm">*</span>
                          </label>
                          <input
                            required
                            name="city"
                            type="text"
                            className="w-full px-5 py-4 rounded-2xl bg-[#F0F2F5] border border-transparent focus:border-[#25D366] focus:bg-white focus:ring-4 focus:ring-[#25D366]/10 outline-none transition-all placeholder-slate-400 text-slate-800 font-bold text-base"
                            placeholder="e.g. Dhaka"
                          />
                        </div>
                        
                        {errorMsg && (
                          <div className="p-4 bg-red-50 text-red-600 text-sm font-bold rounded-2xl border border-red-100 flex items-center gap-3">
                              <svg className="w-5 h-5 shrink-0" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" /></svg>
                              {errorMsg}
                          </div>
                        )}

                        <div className="pt-4">
                          <button
                            disabled={loading || isPending}
                            type="submit"
                            className="w-full bg-[#25D366] text-white font-black py-4 md:py-5 rounded-2xl hover:bg-[#128C7E] transition-all shadow-xl shadow-[#25D366]/30 active:scale-[0.98] disabled:bg-slate-300 disabled:shadow-none text-sm md:text-base flex items-center justify-center gap-3 uppercase tracking-wide"
                          >
                            {loading || isPending ? (
                                <>
                                    <Loader2 className="animate-spin h-5 w-5" /> Initiating Call...
                                </>
                            ) : (
                                <>
                                    <svg className="w-6 h-6 fill-current" viewBox="0 0 24 24"><path d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"/></svg>
                                    Submit & Call Now
                                </>
                            )}
                          </button>
                        </div>
                      </form>

                      <div className="flex items-center justify-center gap-2 pt-6">
                        <CheckCircle size={16} className="text-[#25D366]" />
                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-tight">
                          Fast & Secure Processing
                        </p>
                      </div>
                    </div>
                </>
            ) : (
                // ================= REDIRECTING SCREEN =================
                <div className="p-12 text-center animate-in zoom-in duration-500 min-h-[400px] flex flex-col items-center justify-center bg-white">
                    <div className="w-24 h-24 bg-[#25D366]/10 rounded-full flex items-center justify-center mx-auto mb-6 relative">
                        <Loader2 className="absolute inset-0 m-auto text-[#25D366] animate-spin" size={96} strokeWidth={1} />
                        <svg className="w-12 h-12 fill-[#25D366] animate-pulse" viewBox="0 0 24 24">
                             <path d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"/>
                        </svg>
                    </div>
                    <h2 className="text-2xl font-black text-slate-800 mb-2">Calling Executive...</h2>
                    <p className="text-slate-500 font-medium">Please wait while we connect your call.</p>
                </div>
            )}
          </div>
          
          <button onClick={() => router.push("/")} className="mt-8 mx-auto flex items-center gap-2 text-[#128C7E] hover:text-[#075E54] transition font-black text-xs uppercase tracking-widest">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg> Return Home
          </button>
        </div>
      </section>
      <Footer />
      {showFloating && <FloatingUI />}
    </main>
  );
}

function Loader2({ className, size }: { className?: string, size?: number }) {
    return (
        <svg className={`animate-spin ${className}`} width={size || 24} height={size || 24} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
        </svg>
    )
}

function CheckCircle({ className, size }: { className?: string, size?: number }) {
    return (
        <svg className={className} width={size || 24} height={size || 24} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
    )
}