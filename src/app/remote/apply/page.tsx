"use client";

import { useState, useTransition, memo } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import * as fpixel from "@/lib/fpixel";
import { createLeadWithStaffAssignment } from "@/app/actions";
import Navbar from "@/components/Navbar";
import { Loader2, CheckCircle } from "lucide-react";

// Dynamic Imports
const Footer = dynamic(() => import("@/components/Footer"), { ssr: false });

// 1. Heavy Background Component Memoized (WhatsApp Color Theme)
const BackgroundDecorations = memo(() => (
  <div className="absolute top-0 left-0 w-full h-full pointer-events-none transform-gpu overflow-hidden">
    <div className="absolute top-10 right-0 w-72 h-72 bg-[#25D366] rounded-full blur-3xl opacity-20 will-change-transform"></div>
    <div className="absolute bottom-0 left-0 w-64 h-64 bg-[#128C7E] rounded-full blur-3xl opacity-20 will-change-transform"></div>
  </div>
));
BackgroundDecorations.displayName = "BackgroundDecorations";

export default function RemoteApplyPage() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const[loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const[isSuccess, setIsSuccess] = useState(false);

  // 2. Direct Submission Handler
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

      if (!phoneRegex.test(cleanMobile)) {
        setErrorMsg("Please enter a valid 11-digit BD mobile number.");
        setLoading(false);
        return;
      }

      try {
        // ১. ডুপ্লিকেট চেক (Duplicate Check)
        const { data: existingLead, error: checkError } = await supabase
            .from('leads')
            .select('mobile')
            .eq('mobile', cleanMobile)
            .maybeSingle();

        if (checkError) throw checkError;

        if (existingLead) {
            setErrorMsg("This number is already registered.");
            setLoading(false);
            return;
        }

        // ২. Approved Remote Staff দের ডাটাবেস থেকে আনা
        const { data: remoteStaffs, error: staffError } = await supabase
            .from('remote_staff_list')
            .select('*')
            .eq('status', 'Approved')
            .order('id', { ascending: true });

        if (staffError || !remoteStaffs || remoteStaffs.length === 0) {
            throw new Error("No remote staff available at the moment. Please try again later.");
        }

        // রিমোট স্টাফের ইউজারনেম জেনারেট করার লজিক
        const getUsername = (staff: any) => staff.email ? staff.email.split('@')[0] : staff.full_name.replace(/\s/g, '').toLowerCase();

        // ৩. Round Robin Distribution: সর্বশেষ কার কাছে লিড গেছে সেটা চেক করা
        const { data: lastLead } = await supabase
            .from('leads')
            .select('assigned_to')
            .eq('source', 'remote')
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();

        let assignedStaff = remoteStaffs[0]; // ডিফল্ট হিসেবে প্রথম জনকে দেওয়া হলো

        if (lastLead && lastLead.assigned_to) {
            const lastIndex = remoteStaffs.findIndex(s => getUsername(s) === lastLead.assigned_to);
            if (lastIndex !== -1 && lastIndex < remoteStaffs.length - 1) {
                // সিরিয়ালে পরের জনকে দেওয়া হলো
                assignedStaff = remoteStaffs[lastIndex + 1];
            }
        }

        const assignedUsername = getUsername(assignedStaff);
        const assignedPhone = assignedStaff.whatsapp_number || assignedStaff.phone_number;

        // ৪. ডাটাবেসে নতুন লিড ইনসার্ট করা
        const { error: leadError } = await supabase.from('leads').insert({
            name: name,
            mobile: cleanMobile,
            city: city,
            country: "Laos", 
            trade: "Visa Application",
            source: "remote", // 🎯 Remote staff der lead
            assigned_to: assignedUsername,
            status: "New"
        });

        if (leadError) throw leadError;

        // ৫. Follow-up Schedule Logic
        const now = new Date();
        const followUpSchedules =[
            { step: 1, time: new Date(now.getTime() + 30 * 60000) },      // 30 Min
            { step: 2, time: new Date(now.getTime() + 24 * 3600000) },    // 24 Hours
            { step: 3, time: new Date(now.getTime() + 48 * 3600000) },    // 48 Hours
            { step: 4, time: new Date(now.getTime() + 70 * 3600000) }     // 70 Hours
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
                fpixel.event("Lead", { content_name: "Remote Application", status: "Submitted", currency: "BDT", value: 0 });
            }
        }, 0);

        setIsSuccess(true); 
        setLoading(false);

        // ========================================================
        // 🚀 NEW: ব্যাকগ্রাউন্ডে কাস্টমারকে WhatsApp গাইডলাইন মেসেজ পাঠানো
        // ========================================================
        let applicantPhone = cleanMobile;
        if (applicantPhone.startsWith("01")) applicantPhone = "88" + applicantPhone;
        if (!applicantPhone.startsWith("+")) applicantPhone = "+" + applicantPhone;

        const customerMessage = `🎉 *অভিনন্দন ${name}! আপনার আবেদনটি সফলভাবে জমা হয়েছে।*\nAL ISLAH INTERNATIONAL (RL-1628)-এর 'রিমোট স্টাফ' রিক্রুটমেন্ট প্রক্রিয়ায় অংশগ্রহণ করার জন্য আপনাকে ধন্যবাদ! 🚀\n\n📌 *পরবর্তী ধাপ ও কাজের আপডেট:*\nআমাদের রিমোট টিমের আনুষ্ঠানিক কার্যক্রম শুরু হবে আগামী *১ এপ্রিল, ২০২৬* থেকে।\n\n📅 *যাচাই-বাছাই ও ফ্রি ট্রেনিং সেশন:*\n১ এপ্রিল থেকে ৭ এপ্রিল পর্যন্ত আপনাদের জন্য একটি বিশেষ অরিয়েন্টেশন ও ট্রেনিং পিরিয়ড চলবে। এই ৭ দিন প্রতিদিন ১ ঘণ্টা করে অনলাইন লাইভ সেশন (Google Meet/Zoom) নেওয়া হবে, যেখানে কাজের ধরন, ইনকাম স্ট্রাকচার এবং ড্যাশবোর্ড ব্যবহারের সম্পূর্ণ গাইডলাইন দেওয়া হবে।\n\n👇 *এখন আপনার প্রথম কাজ কী?*\nআমাদের সকল লাইভ ক্লাসের লিংক, কাজের আপডেট এবং গুরুত্বপূর্ণ নোটিশ পেতে এখনই আমাদের অফিশিয়াল WhatsApp গ্রুপে জয়েন করুন:\n🔗 *গ্রুপ লিংক:* https://chat.whatsapp.com/Bq622m94d07Fs5IUuKTKFY?mode=gi_t\n*(বিঃদ্রঃ গ্রুপে জয়েন না করলে আপনি ট্রেনিং লিংক বা কাজের সুযোগ পাবেন না।)*\n\n🤝 *রেফার করুন আপনার বন্ধুদেরও!*\nআপনি চাইলে আপনার পরিচিত, দক্ষ ও আগ্রহী বন্ধুদেরও আমাদের এই রিমোট টিমে যুক্ত হওয়ার সুযোগ করে দিতে পারেন। আবেদন করার লিংকটি তাদের সাথে শেয়ার করুন:\n🌐 https://alislahint.com/remote/register\n\nনতুন ক্যারিয়ারের এই যাত্রায় আপনার জন্য অনেক শুভকামনা! 💼✨\n*- HR Department, AL ISLAH INT.*`;

        const instanceId = "instance165608";
        const token = "u5vg1nipbiuzwz34";

        if (applicantPhone.length >= 13) {
            fetch(`https://api.ultramsg.com/${instanceId}/messages/chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    token: token,
                    to: applicantPhone, 
                    body: customerMessage 
                })
            }).catch(err => console.error("Customer WA Notification Error:", err));
        }
        // ========================================================

        // ========================================================
        // 🚀 NEW: ব্যাকগ্রাউন্ডে স্টাফকে WhatsApp নোটিফিকেশন পাঠানো
        // ========================================================
        if (assignedPhone) {
            let staffPhoneForApi = assignedPhone.replace(/\D/g, "");
            if (staffPhoneForApi.startsWith("01")) staffPhoneForApi = "88" + staffPhoneForApi;
            if (!staffPhoneForApi.startsWith("+")) staffPhoneForApi = "+" + staffPhoneForApi;

            const staffMessage = `🚀 *New Remote Lead Assigned!*\n\nনতুন লিড এসেছে, দ্রুত যোগাযোগ করুন। WHATSAPP না থাকলে সিমে সরাসরি কল করুন\n\n👤 *নাম:* ${name}\n📱 *মোবাইল:* ${cleanMobile}\n📍 *জেলা:* ${city}\n\n*‼️ বিশেষ দ্রষ্টব্যঃ ৫ মিনিট এর মধ্য যোগাযোগ না করলে নাম্বারটি অন্য স্টাফকে দেওয়া হতে পারে।`;
            
            fetch(`https://api.ultramsg.com/${instanceId}/messages/chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    token: token,
                    to: staffPhoneForApi, 
                    body: staffMessage 
                })
            }).catch(err => console.error("Staff WA Notification Error:", err));
        }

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
                // ================= FORM VIEW =================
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
                                    <Loader2 className="animate-spin h-5 w-5" /> Processing...
                                </>
                            ) : (
                                <>
                                    <svg className="w-6 h-6 fill-current" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.305-.883-.653-1.48-1.459-1.653-1.756-.173-.298-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 0 0-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/></svg>
                                    Submit Application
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
                // ================= SUCCESS SCREEN =================
                <div className="p-12 text-center animate-in zoom-in duration-500 min-h-[400px] flex flex-col items-center justify-center bg-white">
                    <div className="w-24 h-24 bg-[#25D366]/10 rounded-full flex items-center justify-center mx-auto mb-6 relative">
                        <CheckCircle className="absolute inset-0 m-auto text-[#25D366]" size={64} strokeWidth={1.5} />
                    </div>
                    <h2 className="text-2xl font-black text-slate-800 mb-2">Application Received!</h2>
                    <p className="text-slate-500 font-medium mb-6">
                        We have sent the joining instructions to your WhatsApp number. Please check your message.
                    </p>
                    <a 
                      href="https://chat.whatsapp.com/Bq622m94d07Fs5IUuKTKFY?mode=gi_t" 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="bg-[#25D366] text-white px-6 py-3 rounded-2xl font-black uppercase tracking-widest text-xs shadow-lg shadow-green-200 hover:bg-[#1DA851] transition active:scale-95 flex items-center gap-2"
                    >
                        <span>💬</span> Join WhatsApp Group Now
                    </a>
                </div>
            )}
          </div>
          
          <button onClick={() => router.push("/")} className="mt-8 mx-auto flex items-center gap-2 text-[#128C7E] hover:text-[#075E54] transition font-black text-xs uppercase tracking-widest">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg> Return Home
          </button>
        </div>
      </section>
      <Footer />
    </main>
  );
}