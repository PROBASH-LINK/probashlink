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
        // ১. ১২ ঘণ্টার ডুপ্লিকেট চেক
        const { data: existingLead } = await supabase
            .from('leads')
            .select('created_at')
            .eq('mobile', cleanMobile)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();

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

        // ২. শুধুমাত্র যেসব স্টাফের ON AD চালু আছে (on_ad = true) তাদের ফেচ করা
        const { data: allStaffs, error: staffError } = await supabase
            .from('staff_list')
            .select('id, name, username, phone, on_ad, admin, last_active_at')
            .eq('on_ad', true) // 🚀 শুধুমাত্র অন-অ্যাড স্টাফরা পাবে
            .order('id', { ascending: true });

        if (staffError) {
            console.error("Staff fetch error:", staffError);
        }

        let regularStaffs = allStaffs || [];

        // যদি কোনো কারণে কাউকেই ON AD না পায়, তবে ব্যাকআপ হিসেবে স্টাফদের নেবে
        if (regularStaffs.length === 0) {
            const { data: fallbackStaffs } = await supabase
              .from('staff_list')
              .select('id, name, username, phone, on_ad, admin, last_active_at')
              .not('on_ad', 'is', false)
              .limit(5);
            regularStaffs = fallbackStaffs || [];
        }

        if (regularStaffs.length === 0) {
            throw new Error("No active staff available for lead distribution right now.");
        }

        // =========================================================================
        // 🚀 ৩. FAIR ROUND-ROBIN & 5-LEADS 30-MIN COOLDOWN BLOCKING ENGINE
        // =========================================================================
        
        // বাংলাদেশ সময় অনুযায়ী আজকের শুরু (রাত ১২:০০ AM)
        const now = new Date();
        const bdTime = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Dhaka' }));
        bdTime.setHours(0, 0, 0, 0); 
        const utcStartIso = new Date(bdTime.getTime() - (6 * 60 * 60 * 1000)).toISOString(); 

        // আজকের লিডগুলো ফেচ করা
        const { data: todayLeads } = await supabase
            .from('leads')
            .select('id, assigned_to, status, created_at')
            .gte('created_at', utcStartIso)
            .order('created_at', { ascending: true });

        // প্রতিটি স্টাফের আজকের লিড স্ট্যাটাস এবং ৩০ মিনিটের ব্লক কুলডাউন যাচাই
        const evaluatedStaffs = regularStaffs.map((staff) => {
            const uLower = (staff.username || '').toLowerCase();
            const nLower = (staff.name || '').toLowerCase();

            // এই স্টাফের আজকের সমস্ত লিড
            const myLeads = (todayLeads || []).filter(l => {
                const aLower = (l.assigned_to || '').toLowerCase();
                return aLower === uLower || aLower === nLower;
            });

            // আজকের আনকল্ড (New) লিড সংখ্যা
            const uncalledLeads = myLeads.filter(l => l.status === 'New');
            const uncalledCount = uncalledLeads.length;

            // 🚨 ৫টি লিড ব্লক + ৩০ মিনিটের কুলডাউন লজিক
            let isBlocked = uncalledCount >= 5;

            // যদি ৫টি লিড জমে থাকে অথবা ৫ম লিডটি পাওয়ার পর ৩০ মিনিট পার না হয়
            if (uncalledCount >= 5) {
                isBlocked = true;
            } else if (uncalledCount >= 4 && myLeads.length >= 5) {
                // ৫ম আনকল্ড লিডটির টাইম চেক
                const sortedUncalled = uncalledLeads.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
                if (sortedUncalled.length > 0) {
                    const minsSinceRecent = (Date.now() - new Date(sortedUncalled[0].created_at).getTime()) / 60000;
                    if (minsSinceRecent < 30) {
                        isBlocked = true; // ৩০ মিনিট কুলডাউনে থাকবে
                    }
                }
            }

            return {
                ...staff,
                uncalledCount,
                myLeadsCount: myLeads.length,
                isBlocked
            };
        });

        // 🛑 ফিল্টার ১: যারা ব্লক নয় (আনকল্ড < ৫ এবং কুলডাউন মুক্ত) শুধুমাত্র তাদের রাখা হবে
        let eligibleStaffs = evaluatedStaffs.filter(s => !s.isBlocked);

        let assignedStaff: any;

        if (eligibleStaffs.length > 0) {
            // 🎯 স্টেপ ১: যে স্টাফদের কাছে সবচেয়ে কম আনকল্ড (New) লিড আছে তাদের খুঁজে বের করা
            const minUncalled = Math.min(...eligibleStaffs.map(s => s.uncalledCount));
            
            // 🎯 স্টেপ ২: সর্বনিম্ন আনকল্ড লিড থাকা যোগ্য স্টাফদের পুল (Prime Pool) তৈরি
            const primePool = eligibleStaffs.filter(s => s.uncalledCount === minUncalled);

            // 🎯 স্টেপ ৩: প্রাইম পুলের সবার মাঝে সমানভাবে রাউন্ড-রবিন (Round-Robin) বণ্টন
            const lastLeadAssignedTo = (todayLeads && todayLeads.length > 0) 
                ? todayLeads[todayLeads.length - 1].assigned_to 
                : null;

            const lastIndex = primePool.findIndex(s => (s.username || '').toLowerCase() === (lastLeadAssignedTo || '').toLowerCase());

            if (lastIndex !== -1 && lastIndex < primePool.length - 1) {
                assignedStaff = primePool[lastIndex + 1];
            } else {
                assignedStaff = primePool[0]; // সাইকেল ঘুরে প্রথম স্টাফের কাছে যাবে
            }

        } else {
            // ⚠️ যদি সবারই ৫টি করে লিড জমে যায়, তবে যার কাছে সবচেয়ে কম আনকল্ড তাকে দেওয়া হবে
            evaluatedStaffs.sort((a, b) => a.uncalledCount - b.uncalledCount);
            assignedStaff = evaluatedStaffs[0];
        }

        const assignedUsername = assignedStaff.username || "admin";
        const assignedPhone = assignedStaff.phone || "01964716016"; 
        const assignedName = assignedStaff.name || "Executive";

        const staffWorkspace = (assignedStaff.admin && assignedStaff.admin !== "ALL") 
            ? assignedStaff.admin 
            : "AL ISLAH INT";

        // ৪. ডাটাবেসে লিড ইনসার্ট করা
        const { data: newLead, error: leadError } = await supabase.from('leads').insert({
            name: name,
            mobile: cleanMobile,
            target_country: targetCountry || "Saudi Arabia", 
            admin: staffWorkspace,
            trade: "Visa Application",
            source: "paid_leads", 
            assigned_to: assignedUsername,
            status: "New"
        }).select().single(); 

        if (leadError) throw leadError;

        // Meta Pixel Event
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

        // ৫. স্টাফের কাছে WhatsApp নোটিফিকেশন পাঠানো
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

            const staffMessage = `🎯 *আজকের লিড নং: ${currentLeadNumber}*\n\n👤 *ক্লায়েন্টের নাম:* ${name}\n📱 *মোবাইল নম্বর:* ${maskedMobile}\n🌍 *গন্তব্য দেশ:* ${targetCountry}\n🏢 *অফিস:* ${staffWorkspace}\n\n🔗 *কল করতে ও আপডেট দিতে নিচের লিংকে ক্লিক করুন:*\n${magicLink}`;
            
            fetch('/api/send-whatsapp', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    phone: staffPhoneForApi, 
                    message: staffMessage 
                })
            }).catch(err => console.error("Staff WA Notification Error:", err));
        }

        // ৬. কাস্টমারকে সরাসরি স্টাফের WhatsApp চ্যাটে রিডাইরেক্ট করা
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
                            className="w-full bg-[#25D366] text-white font-black py-4 md:py-5 rounded-2xl hover:bg-[#128C7E] transition-all shadow-xl shadow-[#25D366]/30 active:scale-[0.98] disabled:bg-slate-300 disabled:shadow-none text-sm md:text-base flex items-center justify-center gap-3 uppercase tracking-wide cursor-pointer"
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