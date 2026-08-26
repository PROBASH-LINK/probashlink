// ফাইল পাথ: src/app/apply/page.tsx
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

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg("");
    setLoading(true);

    const formData = new FormData(e.currentTarget);
    const name = formData.get("name") as string;
    const mobile = formData.get("mobile") as string;
    const targetCountry = formData.get("target_country") as string;

    startTransition(async () => {
      const cleanMobile = mobile.replace(/\D/g, "");
      const phoneRegex = /^01[3-9][0-9]{8}$/;

      if (!phoneRegex.test(cleanMobile)) {
        setErrorMsg("Please enter a valid 11-digit BD mobile number.");
        setLoading(false);
        return;
      }

      try {
        // ১. 12-Hour Duplicate Check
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

        // ২. 🚀 স্টাফ ফেচিং: নিরাপদ ফলব্যাক লজিক যুক্ত করা হয়েছে
        let { data: regularStaffs, error: staffError } = await supabase
            .from('staff_list')
            .select('id, name, username, phone, on_ad, admin, last_active_at')
            .or('on_ad.eq.true,on_ad.is.null') // null বা true দুটোই নেবে
            .order('id', { ascending: true });

        // যদি উপরের কুয়েরিতে কোনো স্টাফ না পায়, তবে ডাটাবেজের সব স্টাফ ফেচ করবে (যাতে সাইট ক্র্যাশ না করে)
        if (!regularStaffs || regularStaffs.length === 0) {
            const { data: fallbackStaffs } = await supabase
              .from('staff_list')
              .select('id, name, username, phone, on_ad, admin, last_active_at')
              .limit(5);
            regularStaffs = fallbackStaffs || [];
        }

        if (!regularStaffs || regularStaffs.length === 0) {
            throw new Error("No active staff available for lead distribution right now.");
        }

        // =========================================================================
        // 🚀 ৩. STRICT REAL-TIME BLOCKING ENGINE (TIMEZONE FIXED & 5 LEADS LIMIT)
        // =========================================================================
        
        // 🎯 বাংলাদেশ সময় অনুযায়ী আজকের রাত ১২টা বের করে ডাটাবেজের জন্য UTC-তে কনভার্ট করা
        const now = new Date();
        const bdTime = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Dhaka' }));
        bdTime.setHours(0, 0, 0, 0); // বাংলাদেশ সময়ের আজকের শুরু
        const utcStartIso = new Date(bdTime.getTime() - (6 * 60 * 60 * 1000)).toISOString(); 

        // 🎯 শুধুমাত্র আজকের লিড ফেচ করা
        const { data: todayLeads } = await supabase
            .from('leads')
            .select('assigned_to, status')
            .gte('created_at', utcStartIso);

        const { data: todayCalls } = await supabase
            .from('lead_call_logs')
            .select('staff_username, created_at')
            .gte('created_at', utcStartIso);

        // প্রতিটি স্টাফের আজকের আনকল্ড লিড ও স্কোর যাচাই
        const evaluatedStaffs = regularStaffs.map((staff) => {
            const staffUsername = (staff.username || '').toLowerCase();

            // এই স্টাফের শুধুমাত্র আজকের লিড
            const myLeads = todayLeads?.filter(l => (l.assigned_to || '').toLowerCase() === staffUsername) || [];
            
            // আজকের আনকল্ড (New) লিড কয়টি আছে?
            const uncalledCount = myLeads.filter(l => l.status === 'New').length;
            const updatedCount = myLeads.filter(l => l.status !== 'New').length;

            const callCount = todayCalls?.filter(c => (c.staff_username || '').toLowerCase() === staffUsername).length || 0;

            let score = 100;
            score -= (uncalledCount * 30);       
            score += (updatedCount * 25);        
            score += (callCount * 15);           

            if (staff.last_active_at) {
                const minsSinceActive = (Date.now() - new Date(staff.last_active_at).getTime()) / 60000;
                if (minsSinceActive <= 30) score += 25; 
            }

            return {
                ...staff,
                uncalledCount,
                updatedCount,
                callCount,
                score: Math.max(1, score),
                isBlocked: uncalledCount >= 5 // 🚨 শুধুমাত্র আজকের ৫ বা তার বেশি আনকল্ড থাকলে ব্লক হবে!
            };
        });

        // 🛑 ফিল্টার: যারা ব্লক নয় (আনকল্ড < ৫) শুধুমাত্র তাদের রাখা হবে
        let eligibleStaffs = evaluatedStaffs.filter(s => !s.isBlocked);

        let assignedStaff: any;

        if (eligibleStaffs.length > 0) {
            eligibleStaffs.sort((a, b) => {
                if (b.score !== a.score) return b.score - a.score;
                return a.uncalledCount - b.uncalledCount;
            });
            assignedStaff = eligibleStaffs[0];
        } else {
            // যদি সবাই ব্লক হয়ে যায় (সবারই ৫টি জমে থাকে), তবে যার সবচেয়ে কম তাকে বাধ্য হয়ে দেওয়া হবে
            evaluatedStaffs.sort((a, b) => a.uncalledCount - b.uncalledCount);
            assignedStaff = evaluatedStaffs[0];
        }

        const assignedUsername = assignedStaff.username;
        const assignedPhone = assignedStaff.phone || "01964716016"; 
        const assignedName = assignedStaff.name;

        const staffWorkspace = (assignedStaff.admin && assignedStaff.admin !== "ALL") 
            ? assignedStaff.admin 
            : "AL ISLAH INT";

        // ৪. লিড ইনসার্ট করা
        const { data: newLead, error: leadError } = await supabase.from('leads').insert({
            name: name,
            mobile: cleanMobile,
            target_country: targetCountry, 
            admin: staffWorkspace,
            trade: "Visa Application",
            source: "paid_leads", 
            assigned_to: assignedUsername,
            status: "New"
        }).select().single(); 

        if (leadError) throw leadError;

        // ৫. Follow-up Schedules
        const nowTime = new Date();
        const followUpSchedules = [
            { step: 1, time: new Date(nowTime.getTime() + 30 * 60000) },      
            { step: 2, time: new Date(nowTime.getTime() + 24 * 3600000) },    
            { step: 3, time: new Date(nowTime.getTime() + 48 * 3600000) },    
            { step: 4, time: new Date(nowTime.getTime() + 70 * 3600000) }     
        ];

        const followupData = followUpSchedules.map(s => ({
            lead_mobile: cleanMobile,
            staff_username: assignedUsername,
            step: s.step,
            scheduled_at: s.time.toISOString(),
            admin: staffWorkspace
        }));

        await supabase.from('lead_followups').insert(followupData);

        setTimeout(() => {
            if (typeof window !== "undefined" && (window as any).fbq) {
                fpixel.event("Lead", { content_name: "Regular Visa Application", status: "Submitted", currency: "BDT", value: 0 });
            }
        }, 0);

        setIsSuccess(true); 
        setLoading(false);

        // Daily Lead Count
        const { count: dailyLeadCount } = await supabase
            .from('leads')
            .select('id', { count: 'exact' })
            .eq('assigned_to', assignedUsername)
            .eq('source', 'paid_leads') 
            .gte('created_at', utcStartIso); 
            
        const currentLeadNumber = (dailyLeadCount || 0).toString().padStart(2, '0'); 

        // স্টাফের কাছে WhatsApp নোটিফিকেশন পাঠানো
        if (assignedPhone) {
            let staffPhoneForApi = assignedPhone.replace(/\D/g, "");
            if (staffPhoneForApi.startsWith("01")) staffPhoneForApi = "88" + staffPhoneForApi;

            const maskedMobile = cleanMobile.length === 11 
                ? cleanMobile.slice(0, 5) + "***" + cleanMobile.slice(-3) 
                : cleanMobile;

            const isAlIslah = typeof window !== 'undefined' && window.location.hostname.includes('alislahint');
            const siteDomain = isAlIslah ? 'https://www.alislahint.com' : 'https://thawabetra.com';
            const authKey = isAlIslah ? 'alislah_auth_1628' : 'thawabet_auth_1439';
            
            const magicLink = `${siteDomain}/management/dashboard/my-leads?action=call&id=${newLead.id}&u=${assignedUsername}&key=${authKey}`;

            const staffMessage = `🎯 *আজকের লিড নং: ${currentLeadNumber}*\n\n👤 *ক্লায়েন্টের নাম:* ${name}\n📱 *মোবাইল নম্বর:* ${maskedMobile}\n🌍 *গন্তব্য দেশ:* ${targetCountry}\n🏢 *অফিস:* ${staffWorkspace}\n\n⚡ _আপনি দ্রুত রেসপন্স ও স্ট্যাটাস আপডেট করায় এই লিডটি আপনার কাছে এসেছে!_\n\n🔗 *কল করতে ও আপডেট দিতে নিচের লিংকে ক্লিক করুন:*\n${magicLink}`;
            
            fetch('/api/send-whatsapp', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    phone: staffPhoneForApi, 
                    message: staffMessage 
                })
            }).catch(err => console.error("Staff WA Notification Error:", err));
        }

        // কাস্টমারকে স্টাফের WhatsApp-এ রিডাইরেক্ট করা
        let waPhone = assignedPhone.replace(/\D/g, "");
        if (waPhone.startsWith("0")) waPhone = "88" + waPhone;
        if (!waPhone.startsWith("880")) waPhone = "880" + waPhone;

        const msg = `আসসালামু আলাইকুম ${assignedName}, আমি আপনাদের ওয়েবসাইটে আবেদন করেছি।\nআমার বিস্তারিত তথ্য:\n👤 ক্লায়েন্টের নাম: ${name}\n📱 মোবাইল নম্বর: ${cleanMobile}\n🌍 গন্তব্য দেশ: ${targetCountry}\nআমি ভিসা সংক্রান্ত বিষয়ে বিস্তারিত জানতে চাচ্ছি।`;

        const encodedMsg = encodeURIComponent(msg);
        const waUrl = `https://wa.me/${waPhone}?text=${encodedMsg}`;
        
        window.location.href = waUrl;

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

        <div className="w-full max-w-xl mx-auto relative z-10 px-2 md:px-0">
          <div className="bg-white rounded-[2rem] shadow-2xl shadow-[#128C7E]/10 border border-white overflow-hidden transition-all duration-500">
            
            {!isSuccess ? (
                <>
                    <div className="bg-gradient-to-br from-[#075E54] to-[#128C7E] p-8 md:p-10 text-center relative overflow-hidden">
                      <svg className="absolute -right-4 -bottom-4 w-32 h-32 text-white opacity-5" viewBox="0 0 24 24" fill="currentColor">
                         <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.305-.883-.653-1.48-1.459-1.653-1.756-.173-.298-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 0 0-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/>
                      </svg>
                      
                      <h1 className="text-2xl md:text-3xl font-black text-white mb-2 relative z-10">
                        Apply & Connect
                      </h1>
                      <p className="text-emerald-100 text-sm font-medium relative z-10">
                        আপনার তথ্য দিয়ে আমাদের WhatsApp-এ যুক্ত হোন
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
                            Country <span className="text-red-500 ml-0.5 text-sm">*</span>
                          </label>
                          <div className="relative">
                              <select
                                required
                                name="target_country"
                                defaultValue="Saudi Arabia"
                                className="w-full px-5 py-4 rounded-2xl bg-[#F0F2F5] border border-transparent focus:border-[#25D366] focus:bg-white focus:ring-4 focus:ring-[#25D366]/10 outline-none transition-all text-slate-800 font-bold text-base cursor-pointer appearance-none"
                              >
                                <option value="Saudi Arabia">Saudi Arabia</option>
                                <option value="Malaysia">Malaysia</option>
                                <option value="Europe Country">Europe Country</option>
                              </select>
                              <div className="absolute inset-y-0 right-5 flex items-center pointer-events-none">
                                  <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                              </div>
                          </div>
                        </div>
                        
                        {errorMsg && (
                          <div className="p-4 bg-red-50 text-red-600 text-sm font-bold rounded-2xl border border-red-100 flex items-center gap-3">
                              <svg className="w-5 h-5 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                              </svg>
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
                                    <Loader2 className="animate-spin h-5 w-5" /> Connecting WhatsApp...
                                </>
                            ) : (
                                <>
                                    <svg className="w-6 h-6 fill-current" viewBox="0 0 24 24">
                                      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.305-.883-.653-1.48-1.459-1.653-1.756-.173-.298-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 0 0-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/>
                                      </svg>
                                    Submit & WA Message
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
                <div className="p-12 text-center animate-in zoom-in duration-500 min-h-[400px] flex flex-col items-center justify-center bg-white">
                    <div className="w-24 h-24 bg-[#25D366]/10 rounded-full flex items-center justify-center mx-auto mb-6 relative">
                        <Loader2 className="absolute inset-0 m-auto text-[#25D366] animate-spin" size={96} strokeWidth={1} />
                        <svg className="w-12 h-12 fill-[#25D366] animate-pulse" viewBox="0 0 24 24">
                             <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.305-.883-.653-1.48-1.459-1.653-1.756-.173-.298-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 0 0-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/>
                        </svg>
                    </div>
                    <h2 className="text-2xl font-black text-slate-800 mb-2">Connecting to WhatsApp...</h2>
                    <p className="text-slate-500 font-medium">Please wait while we transfer you to our executive.</p>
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
    );
}

function CheckCircle({ className, size }: { className?: string, size?: number }) {
    return (
        <svg className={className} width={size || 24} height={size || 24} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
    );
}