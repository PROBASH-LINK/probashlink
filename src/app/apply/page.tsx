// ফাইল পাথ: src/app/apply/page.tsx
"use client";

import { useState, useTransition, memo } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import * as fpixel from "@/lib/fpixel";
import Navbar from "@/components/Navbar";

// 🚀 UltraMsg লিড সার্ভিস ক্রেডেনশিয়াল
const ULTRAMSG_INSTANCE_ID = 'instance165608';
const ULTRAMSG_TOKEN = 'u5vg1nipbiuzwz34';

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
    const name = (formData.get("name") as string || "").trim();
    const mobile = (formData.get("mobile") as string || "").trim();
    const targetCountry = (formData.get("target_country") as string || "Saudi Arabia").trim();

    startTransition(async () => {
      const cleanMobile = mobile.replace(/\D/g, "");
      const phoneRegex = /^01[3-9][0-9]{8}$/;

      if (!phoneRegex.test(cleanMobile)) {
        setErrorMsg("দয়া করে সঠিক ১১ ডিজিটের সচল মোবাইল নম্বর দিন।");
        setLoading(false);
        return;
      }

      try {
        // ডুপ্লিকেট চেক (গত ১২ ঘণ্টায় আবেদন হয়েছে কি না)
        const { data: existingLead } = await supabase
            .from('leads')
            .select('created_at')
            .eq('mobile', cleanMobile)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();

        if (existingLead) {
            const lastSubmittedAt = new Date(existingLead.created_at).getTime();
            const hoursDiff = (Date.now() - lastSubmittedAt) / (1000 * 60 * 60);
            if (hoursDiff < 12) {
                setErrorMsg("এই নম্বরটি থেকে গত ১২ ঘণ্টার মধ্যে আবেদন করা হয়েছে। দয়া করে কিছুক্ষণ পর চেষ্টা করুন।");
                setLoading(false);
                return;
            }
        }

        // বাংলাদেশ সময় রাত ১২:০০ AM এর টাইমস্ট্যাম্প
        const dhakaDateStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
        const utcStartIso = new Date(`${dhakaDateStr}T00:00:00+06:00`).toISOString();

        // আজকের লিডসমূহ ফেচ
        const { data: todayLeads } = await supabase
            .from('leads')
            .select('id, assigned_to, status, created_at')
            .gte('created_at', utcStartIso)
            .order('created_at', { ascending: true });

        // স্টাফদের তথ্য ফেচ
        const { data: allStaffs } = await supabase
            .from('staff_list')
            .select('id, name, username, phone, on_ad, admin, last_active_at')
            .eq('on_ad', true)
            .order('id', { ascending: true });

        let regularStaffs = allStaffs || [];
        if (regularStaffs.length === 0) {
            const { data: fallbackStaffs } = await supabase
              .from('staff_list')
              .select('id, name, username, phone, on_ad, admin, last_active_at')
              .limit(5);
            regularStaffs = fallbackStaffs || [];
        }

        if (regularStaffs.length === 0) {
            throw new Error("বর্তমানে কোনো সক্রিয় স্টাফ পাওয়া যায়নি।");
        }

        const nowTime = Date.now();

        // স্টাফদের যোগ্যতা যাচাই
        const evaluatedStaffs = regularStaffs.map((staff) => {
            const uLower = (staff.username || '').toLowerCase();
            const nLower = (staff.name || '').toLowerCase();

            const myLeads = (todayLeads || []).filter(l => {
                const aLower = (l.assigned_to || '').toLowerCase();
                return aLower === uLower || aLower === nLower;
            });

            const uncalledLeads = myLeads.filter(l => l.status === 'New');
            const uncalledCount = uncalledLeads.length;

            const isCapExceeded = myLeads.length >= 50;

            let isInactive = false;
            if (staff.last_active_at) {
                const minsSinceActive = (nowTime - new Date(staff.last_active_at).getTime()) / (1000 * 60);
                if (minsSinceActive > 60) isInactive = true;
            }

            let isBlocked = uncalledCount >= 5;
            if (!isBlocked && uncalledCount >= 4 && myLeads.length >= 4) {
                const sortedUncalled = uncalledLeads.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
                if (sortedUncalled.length > 0) {
                    const minsSinceRecent = (nowTime - new Date(sortedUncalled[0].created_at).getTime()) / (1000 * 60);
                    if (minsSinceRecent < 60) {
                        isBlocked = true;
                    }
                }
            }

            return {
                ...staff,
                uncalledCount,
                myLeadsCount: myLeads.length,
                isEligible: !isCapExceeded && !isInactive && !isBlocked
            };
        });

        let eligibleStaffs = evaluatedStaffs.filter(s => s.isEligible);
        if (eligibleStaffs.length === 0) eligibleStaffs = evaluatedStaffs.filter(s => !s.isBlocked);
        if (eligibleStaffs.length === 0) eligibleStaffs = evaluatedStaffs;

        // প্রাইম পুল থেকে নির্বাচন
        const minUncalled = Math.min(...eligibleStaffs.map(s => s.uncalledCount));
        const primePool = eligibleStaffs.filter(s => s.uncalledCount === minUncalled);

        const lastAssignedUsername = (todayLeads && todayLeads.length > 0)
            ? (todayLeads[todayLeads.length - 1].assigned_to || '').toLowerCase()
            : '';

        const lastIndexInPool = primePool.findIndex(s => (s.username || '').toLowerCase() === lastAssignedUsername);

        let assignedStaff: any;
        if (lastIndexInPool !== -1 && lastIndexInPool < primePool.length - 1) {
            assignedStaff = primePool[lastIndexInPool + 1];
        } else {
            assignedStaff = primePool[0];
        }

        const assignedUsername = assignedStaff.username || "admin";
        const assignedPhone = assignedStaff.phone || "01964716016"; 
        const assignedName = assignedStaff.name || "Executive";
        const staffWorkspace = (assignedStaff.admin && assignedStaff.admin !== "ALL") ? assignedStaff.admin : "AL ISLAH INT";

        // ডাটাবেসে লিড ইনসার্ট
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

        setTimeout(() => {
            if (typeof window !== "undefined" && (window as any).fbq) {
                fpixel.event("Lead", { content_name: "Regular Visa Application", status: "Submitted", currency: "BDT", value: 0 });
            }
        }, 0);

        setIsSuccess(true); 
        setLoading(false);

        // আজকের লিড নম্বর
        const { count: dailyLeadCount } = await supabase
            .from('leads')
            .select('id', { count: 'exact' })
            .eq('assigned_to', assignedUsername)
            .gte('created_at', utcStartIso);
            
        const currentLeadNumber = (dailyLeadCount || 1).toString().padStart(2, '0'); 

        let waRedirectPhone = assignedPhone.replace(/\D/g, "");
        if (waRedirectPhone.startsWith("0")) waRedirectPhone = "88" + waRedirectPhone;
        if (!waRedirectPhone.startsWith("880")) waRedirectPhone = "880" + waRedirectPhone;

        // ⚡ ১. কাস্টমারকে পাঠানো মেসেজে স্টাফের নাম + ফোন নম্বর যুক্ত
        let clientWaPhone = cleanMobile;
        if (clientWaPhone.startsWith("0")) clientWaPhone = "88" + clientWaPhone;

        const clientAutoMsg = `আসসালামু আলাইকুম *${name}*!\n\n🏢 *AL ISLAH INTERNATIONAL (RL-1628)*-এ আবেদনের জন্য আপনাকে ধন্যবাদ।\n\nআপনার ভিসা আবেদনের দায়িত্বপ্রাপ্ত কর্মকর্তা:\n👤 *ভিসা কনসালট্যান্ট:* ${assignedName}\n📞 *মোবাইল / WhatsApp:* ${assignedPhone}\n\n📌 *আপনার কি পাসপোর্ট রেডি আছে?*\n১. হ্যাঁ, রেডি আছে\n২. না, এখনও করিনি\n\n(দয়া করে ১ অথবা ২ লিখে রিপ্লাই দিন অথবা সরাসরি কনসালট্যান্টের সাথে কথা বলুন: https://wa.me/${waRedirectPhone})`;

        const waClientParams = new URLSearchParams();
        waClientParams.append('token', ULTRAMSG_TOKEN);
        waClientParams.append('to', `${clientWaPhone}@c.us`);
        waClientParams.append('body', clientAutoMsg);

        fetch(`https://api.ultramsg.com/${ULTRAMSG_INSTANCE_ID}/messages/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: waClientParams.toString()
        }).catch(err => console.error("Client Auto-Bot WA Error:", err));

        // 📲 ২. স্টাফের কাছে লিড অ্যালার্ট পাঠানো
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
            
            const waStaffParams = new URLSearchParams();
            waStaffParams.append('token', ULTRAMSG_TOKEN);
            waStaffParams.append('to', `${staffPhoneForApi}@c.us`);
            waStaffParams.append('body', staffMessage);

            fetch(`https://api.ultramsg.com/${ULTRAMSG_INSTANCE_ID}/messages/chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: waStaffParams.toString()
            }).catch(err => console.error("Staff WA Alert Error:", err));
        }

        // কাস্টমারকে সরাসরি স্টাফের WhatsApp-এ রিডাইরেক্ট
        const customerChatMsg = `আসসালামু আলাইকুম ${assignedName}, আমি আপনাদের ওয়েবসাইটে আবেদন করেছি।\nআমার তথ্য:\n👤 নাম: ${name}\n📱 মোবাইল: ${cleanMobile}\n🌍 গন্তব্য দেশ: ${targetCountry}\nআমি ভিসা সংক্রান্ত বিস্তারিত জানতে চাচ্ছি।`;
        const waUrl = `https://wa.me/${waRedirectPhone}?text=${encodeURIComponent(customerChatMsg)}`;
        
        window.location.href = waUrl;

      } catch (error: any) {
        console.error(error);
        setErrorMsg(error.message || "আবেদনটি সম্পন্ন হতে সমস্যা হয়েছে। দয়া করে আবার চেষ্টা করুন।");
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
                      <h1 className="text-2xl md:text-3xl font-black text-white mb-2 relative z-10">
                        Apply & Connect
                      </h1>
                      <p className="text-emerald-100 text-sm font-medium relative z-10">
                        আপনার সঠিক তথ্য দিয়ে আমাদের WhatsApp-এ যুক্ত হোন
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
                          </div>
                        </div>
                        
                        {errorMsg && (
                          <div className="p-4 bg-red-50 text-red-600 text-sm font-bold rounded-2xl border border-red-100">
                              {errorMsg}
                          </div>
                        )}

                        <div className="pt-4">
                          <button
                            disabled={loading || isPending}
                            type="submit"
                            className="w-full bg-[#25D366] text-white font-black py-4 md:py-5 rounded-2xl hover:bg-[#128C7E] transition-all shadow-xl shadow-[#25D366]/30 active:scale-[0.98] disabled:bg-slate-300 text-sm md:text-base flex items-center justify-center gap-3 uppercase tracking-wide cursor-pointer"
                          >
                            {loading || isPending ? "Connecting WhatsApp..." : "Submit & WA Message"}
                          </button>
                        </div>
                      </form>
                    </div>
                </>
            ) : (
                <div className="p-12 text-center min-h-[350px] flex flex-col items-center justify-center bg-white">
                    <h2 className="text-2xl font-black text-slate-800 mb-2">Connecting to WhatsApp...</h2>
                    <p className="text-slate-500 font-medium">Please wait while we transfer you to our executive.</p>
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