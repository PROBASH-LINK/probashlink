// ফাইল পাথ: src/app/apply/page.tsx
"use client";

import { useState, useTransition, memo } from "react";
import dynamic from "next/dynamic";
import styles from "./apply.module.css";

import * as fpixel from "@/lib/fpixel";
import Navbar from "@/components/Navbar";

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
  const [confirmation, setConfirmation] = useState<{id:number;staff?:string;url?:string;duplicate?:boolean}|null>(null);
  const [isPending, startTransition] = useTransition();

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [isSuccess, setIsSuccess] = useState(false);
  const [showFloating] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg("");
    setLoading(true);

    const formData = new FormData(e.currentTarget);
    const name = (formData.get("name") as string || "").trim();
    const mobile = (formData.get("mobile") as string || "").trim();

    // 🎯 কান্ট্রি ফিল্ড ফর্ম থেকে বাদ দেওয়া হয়েছে, তাই ডিফল্ট সেট করা হলো
    const targetCountry = "Saudi Arabia";

    startTransition(async () => {
      const cleanMobile = mobile.replace(/\D/g, "");
      const phoneRegex = /^01[3-9][0-9]{8}$/;

      if (!phoneRegex.test(cleanMobile)) {
        setErrorMsg("দয়া করে সঠিক ১১ ডিজিটের সচল মোবাইল নম্বর দিন।");
        setLoading(false);
        return;
      }

      try {
        const response = await fetch('/api/apply', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({name,mobile:cleanMobile,whatsapp_opt_in:formData.get('whatsapp_opt_in')==='on',passport_ready:formData.get('passport_ready')==='yes',office_visit_intent:formData.get('office_visit_intent')==='on',preferred_job:String(formData.get('preferred_job')||'').trim(),city:String(formData.get('city')||'').trim(),attribution:Object.fromEntries(['utm_source','utm_medium','utm_campaign','utm_content','campaign_id','adset_id','ad_id'].map(k=>[k,new URLSearchParams(window.location.search).get(k)||'']))}), credentials: 'same-origin'
        });
        const application = await response.json();
        if(!response.ok || !application.success){
          const errors:Record<string,string>={INVALID_APPLICATION:'সঠিক নাম ও মোবাইল নম্বর দিন।',DUPLICATE_APPLICATION:'এই নম্বরটি থেকে সম্প্রতি আবেদন করা হয়েছে।',RATE_LIMITED:'এখন আবেদন বেশি হচ্ছে। কিছুক্ষণ পরে চেষ্টা করুন।',NO_ELIGIBLE_STAFF:'এখন দায়িত্ব নেওয়ার মতো স্টাফ পাওয়া যাচ্ছে না। পরে চেষ্টা করুন।',STAFF_WHATSAPP_MISSING:'স্টাফের WhatsApp নম্বর পাওয়া যায়নি। পরে চেষ্টা করুন।'};
          throw new Error(errors[application.error]||'আবেদনটি সম্পন্ন হয়নি। কিছুক্ষণ পর চেষ্টা করুন।');
        }
        if(application.duplicate){setConfirmation({id:application.id,duplicate:true});setIsSuccess(true);setLoading(false);return;}
        const assignedPhone = application.staff_phone;
        const assignedName = application.staff_name || application.assigned_to;
        if(!/^8801[3-9][0-9]{8}$/.test(assignedPhone||''))throw new Error('স্টাফের WhatsApp নম্বর পাওয়া যায়নি।');

        setTimeout(() => {
            if (typeof window !== "undefined" && 'fbq' in window) {
                fpixel.event("Lead", { content_name: "Regular Visa Application", status: "Submitted", currency: "BDT", value: 0 });
            }
        }, 0);

        setIsSuccess(true);
        setLoading(false);

        const waRedirectPhone = assignedPhone;

        // 🎯 কাস্টমারকে পাঠানো মেসেজের লজিক সম্পূর্ণ রিমুভ করা হয়েছে

        // The persisted lead event queues its staff alert on the server.

        // কাস্টমারকে সরাসরি স্টাফের WhatsApp চ্যাটে রিডাইরেক্ট
        const customerChatMsg = `আসসালামু আলাইকুম ${assignedName}, আমি আপনাদের ওয়েবসাইটে আবেদন করেছি।\nআমার তথ্য:\n👤 নাম: ${name}\n📱 মোবাইল: ${cleanMobile}\n🌍 গন্তব্য দেশ: ${targetCountry}\nআমি ভিসা সংক্রান্ত বিস্তারিত জানতে চাচ্ছি।`;
        const waUrl = `https://wa.me/${waRedirectPhone}?text=${encodeURIComponent(customerChatMsg)}`;

        setConfirmation({id:application.id,staff:assignedName,url:waUrl});

      } catch (error: unknown) {
        setErrorMsg((error instanceof Error ? error.message : '') || "আবেদনটি সম্পন্ন হতে সমস্যা হয়েছে। দয়া করে আবার চেষ্টা করুন।");
        setLoading(false);
      }
    });
  };

  return (
    <main lang="bn" className={`${styles.page} min-h-screen bg-surface-f0f2f5 relative flex flex-col justify-between`}>
      <Navbar />

      <section className="pt-28 pb-12 px-4 md:pt-40 md:pb-20 relative flex-grow flex items-center justify-center">
        <BackgroundDecorations />

        <div className="w-full max-w-2xl mx-auto relative z-10 min-w-0">
          <div className="bg-surface-white rounded-[2rem] shadow-xl shadow-emerald-900/10 border border-emerald-100 overflow-hidden transition-all duration-500">

            {!isSuccess ? (
                <>
                    <div className="bg-gradient-to-br from-[#064e3b] via-[#075E54] to-[#128C7E] px-6 py-8 md:px-10 md:py-10 text-left relative overflow-hidden">
                      <p className="mb-4 text-xs font-semibold tracking-[0.18em] text-emerald-100">AL ISLAH INTERNATIONAL</p>
                      <h1 className="text-2xl md:text-3xl leading-relaxed font-bold text-white mb-2 relative z-10">
                        আবেদন করুন, যুক্ত থাকুন
                      </h1>
                      <p className="text-emerald-50 text-sm leading-7 font-medium relative z-10 max-w-md">
                        আপনার বিদেশযাত্রার পরিকল্পনা জানান। পরবর্তী ধাপে আমাদের প্রতিনিধি আপনাকে সহায়তা করবেন।
                      </p>
                    </div>

                    <div className="p-4 sm:p-6 md:p-10 bg-surface-white">
                      <form onSubmit={handleSubmit} className="space-y-6">
                        <div className="space-y-2">
                          <label htmlFor="apply-name" className="text-sm font-semibold text-ink-slate-800">
                            পূর্ণ নাম <span className="text-ink-red-700 ml-0.5 text-sm">*</span>
                          </label>
                          <input
                            required
                            name="name"
                            id="apply-name"
                            autoComplete="name"
                            type="text"
                            className="w-full px-5 py-4 rounded-2xl bg-slate-50 border border-slate-200 focus:border-emerald-600 focus:bg-surface-white focus:ring-4 focus:ring-emerald-600/10 outline-none transition-all placeholder-slate-400 text-ink-slate-800 font-bold text-base"
                            placeholder="যেমন: মোঃ রহিম"
                          />
                        </div>

                        <div className="space-y-2">
                          <label htmlFor="apply-mobile" className="text-sm font-semibold text-ink-slate-800">
                            মোবাইল নম্বর <span className="text-ink-red-700 ml-0.5 text-sm">*</span>
                          </label>
                          <input
                            required
                            name="mobile"
                            id="apply-mobile"
                            autoComplete="tel-national"
                            inputMode="numeric"
                            type="tel"
                            maxLength={11}
                            className="w-full px-5 py-4 rounded-2xl bg-slate-50 border border-slate-200 focus:border-emerald-600 focus:bg-surface-white focus:ring-4 focus:ring-emerald-600/10 outline-none transition-all font-mono font-medium tracking-wider text-base text-ink-slate-800"
                            placeholder="017XXXXXXXX"
                          />
                        </div>

                        <div className="grid gap-4 sm:grid-cols-2">
                          <label className="text-sm font-semibold">পাসপোর্ট আছে?<select name="passport_ready" className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-ink-slate-800 font-normal outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10 transition-shadow"><option value="">উল্লেখ করতে চাই না</option><option value="yes">হ্যাঁ, প্রস্তুত আছে</option><option value="no">এখনও নেই</option></select></label>
                          <label className="text-sm font-semibold">আপনার জেলা<input name="city" maxLength={80} className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-ink-slate-800 font-normal outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10 transition-shadow" placeholder="ঐচ্ছিক"/></label>
                        </div>
                        <label className="block text-sm font-semibold">পছন্দের কাজ<input name="preferred_job" maxLength={80} className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-ink-slate-800 font-normal outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10 transition-shadow" placeholder="যেমন: ড্রাইভার — ঐচ্ছিক"/></label>
                        <label className="flex items-start gap-3 rounded-xl bg-slate-50 p-4 text-sm leading-6 text-ink-slate-800"><input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-emerald-700" name="office_visit_intent"/>আমি অফিসে এসে বিস্তারিত জানতে আগ্রহী।</label>
                        <label className="flex items-start gap-3 rounded-xl border border-emerald-100 bg-emerald-50/50 p-4 text-sm leading-6 text-ink-slate-800"><input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-emerald-700" name="whatsapp_opt_in"/>আমার আবেদন, অ্যাপয়েন্টমেন্ট ও পরবর্তী যোগাযোগ সম্পর্কে AL ISLAH INTERNATIONAL থেকে WhatsApp বার্তা পেতে সম্মতি দিচ্ছি। STOP লিখে বন্ধ করা যাবে। এই সম্মতি ঐচ্ছিক।</label>

                        {errorMsg && (
                          <div role="alert" className="p-4 bg-surface-red-50 text-ink-red-700 text-sm font-bold rounded-2xl border border-line-red-100">
                              {errorMsg}
                          </div>
                        )}

                        <div className="pt-4">
                          <button
                            disabled={loading || isPending}
                            type="submit"
                            className="w-full bg-[#087f5b] text-white font-black py-4 md:py-5 rounded-2xl hover:bg-[#075E54] transition-all shadow-lg shadow-emerald-800/15 active:scale-[0.98] disabled:bg-slate-600 text-sm md:text-base flex items-center justify-center gap-3 uppercase tracking-wide cursor-pointer"
                          >
                            {loading || isPending ? "আবেদন জমা হচ্ছে…" : "আবেদন জমা দিন"}
                          </button>
                        </div>
                      </form>
                    </div>
                </>
            ) : (
                <div className="p-5 sm:p-8 md:p-12 text-center min-h-[350px] flex flex-col items-center justify-center bg-surface-white">
                    <span className="mb-4 rounded-full bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-800">AL ISLAH INTERNATIONAL</span>
                    <h2 className="text-2xl font-black text-ink-slate-800 mb-2">আপনার আবেদন গ্রহণ করা হয়েছে</h2>
                    <p className="text-sm text-ink-slate-500">রেফারেন্স #{confirmation?.id}</p>
                    <ol className="my-6 w-full space-y-4 text-left">
                      <li>✓ Application received — আবেদন সংরক্ষিত</li>
                      <li>✓ Executive assigned — {confirmation?.staff||'দায়িত্বপ্রাপ্ত এক্সিকিউটিভ নির্ধারিত'}</li>
                      <li>◷ Call expected — অফিস সময়ে যোগাযোগের অপেক্ষায়</li>
                    </ol>
                    <p className="text-sm text-ink-slate-500">অফিস সময়: সকাল ১০টা–সন্ধ্যা ৬টা, শুক্রবার বন্ধ। প্রথম যোগাযোগের লক্ষ্য ৩০ অফিস-মিনিট; এটি নিশ্চিত কলের প্রতিশ্রুতি নয়।</p>
                    {confirmation?.duplicate&&<p className="mt-4 text-sm">আপনার আগের আবেদনটি পাওয়া গেছে। নতুন আবেদন বা দ্বিতীয় notification তৈরি হয়নি।</p>}
                    {confirmation?.url&&<a href={confirmation.url} rel="noreferrer" className="mt-6 rounded-xl bg-emerald-700 px-5 py-3 font-semibold text-white">{confirmation.staff}-কে WhatsApp করুন →</a>}
                </div>
            )}
          </div>
        </div>
      </section>
      <Footer />
      {showFloating && <FloatingUI />}
    </main>
  );
}
