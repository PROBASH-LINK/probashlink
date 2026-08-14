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

// 🚀 Jawazat Services Categories
const JAWAZAT_SERVICES = [
  { id: "new-iqama", title: "নিউ ইকামা ইস্যু", icon: "🪪" },
  { id: "expire-iqama", title: "এক্সপায়ার ইকামা ইস্যু", icon: "⏳" },
  { id: "talab", title: "তলব একসেপ্ট", icon: "✅" },
  { id: "check", title: "এয়ারপোর্ট/হুরুপ-খুরুজ চেক", icon: "✈️" }
];

export default function KsaJawazatServicePage() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [isSuccess, setIsSuccess] = useState(false);
  const [showFloating, setShowFloating] = useState(false);

  const [formData, setFormData] = useState({
    name: "",
    whatsappNo: "",
    serviceType: ""
  });

  const handleSelectService = (title: string) => {
    setFormData((prev) => ({ ...prev, serviceType: title }));
  };

  const cleanPhoneForWA = (phone: string) => {
    let digitsOnly = String(phone).replace(/\D/g, "");
    if (digitsOnly.startsWith("01")) digitsOnly = "88" + digitsOnly;
    if (!digitsOnly.startsWith("880")) digitsOnly = "880" + digitsOnly;
    return digitsOnly;
  };

  const cleanStaffPhoneForWA = (phone: string) => {
    let digitsOnly = String(phone).replace(/\D/g, "");
    if (digitsOnly.length === 11 && digitsOnly.startsWith("01")) {
      digitsOnly = "88" + digitsOnly;
    } else if (digitsOnly.startsWith("05")) {
      digitsOnly = "966" + digitsOnly.slice(1);
    } else if (digitsOnly.length === 9 && digitsOnly.startsWith("5")) {
      digitsOnly = "966" + digitsOnly;
    }
    return digitsOnly;
  };

  // 2. Direct Submission Handler
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg("");

    if (!formData.name.trim()) return setErrorMsg("অনুগ্রহ করে আপনার নাম লিখুন!");
    if (!formData.serviceType) return setErrorMsg("অনুগ্রহ করে একটি জাওয়াজাত সেবা সিলেক্ট করুন!");
    if (!formData.whatsappNo.trim()) return setErrorMsg("অনুগ্রহ করে WhatsApp নাম্বার দিন!");

    setLoading(true);

    startTransition(async () => {
      try {
        const clientWaNumber = cleanPhoneForWA(formData.whatsappNo);
        const phoneRegex = /^8801[3-9][0-9]{8}$/;

        if (!phoneRegex.test(clientWaNumber)) {
          setErrorMsg("Please enter a valid BD WhatsApp number.");
          setLoading(false);
          return;
        }

        // 🚀 ১. ksa_branch_staff_list টেবিল থেকে এক্টিভ স্টাফদের ফেচ ও র‍্যান্ডমলি সিলেক্ট করা
        const { data: staffData } = await supabase
          .from("ksa_branch_staff_list")
          .select("name, phone")
          .eq("status", "Active");

        let targetStaffName = "Unassigned";
        let targetStaffPhone = "8801901883401"; // ফলব্যাক নম্বর

        if (staffData && staffData.length > 0) {
          const randomIndex = Math.floor(Math.random() * staffData.length);
          const pickedStaff = staffData[randomIndex];
          targetStaffName = pickedStaff.name;
          targetStaffPhone = cleanStaffPhoneForWA(pickedStaff.phone);
        }

        // 🚀 ২. নির্বাচিত স্টাফের নামসহ 'ksa_leads' টেবিলে ডাটা সেভ করা
        await supabase.from("ksa_leads").insert({
          name: formData.name,
          mobile: clientWaNumber,
          service_category: "জাওয়াজাত সেবা",
          service_type: formData.serviceType,
          source: "/ksa/jajo",
          assigned_to: targetStaffName,
          status: "New"
        });

        // 🚀 ৩. UltraMsg এর মাধ্যমে নির্বাচিত স্টাফের নম্বরে WhatsApp বার্তা পাঠানো
        const waMessage = `🚀 *নতুন জাওয়াজাত সেবার আবেদন! (KSA)*\n\n👤 আবেদনকারীর নাম: *${formData.name}*\n📱 WhatsApp নাম্বার: ${clientWaNumber}\n💼 পছন্দকৃত সেবা: *${formData.serviceType}*\n👤 আসাইন স্টাফ: *${targetStaffName}*\n\n📌 দয়া করে দ্রুত কাস্টমারের সাথে যোগাযোগ করে বিস্তারিত জানান।`;

        const params = new URLSearchParams();
        params.append("token", "j4wmrhbthtv5m0w5");
        params.append("to", "+" + targetStaffPhone);
        params.append("body", waMessage);

        await fetch(`https://api.ultramsg.com/instance165313/messages/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: params.toString()
        });

        // Pixel Event
        setTimeout(() => {
          if (typeof window !== "undefined" && (window as any).fbq) {
            fpixel.event("Lead", {
              content_name: "KSA Jawazat Service Application",
              status: "Submitted",
              currency: "BDT",
              value: 0
            });
          }
        }, 0);

        setIsSuccess(true);
        setLoading(false);

        // 🚀 ৪. কাস্টমারকে নির্বাচিত স্টাফের WhatsApp-এ রিডাইরেক্ট করা
        const msg = `আসসালামু আলাইকুম, আমি আপনাদের ওয়েবসাইটে আবেদন করেছি।\nআমার বিস্তারিত তথ্য:\n👤 নাম: ${formData.name}\n📱 WhatsApp: ${clientWaNumber}\n💼 প্রয়োজনীয় সেবা: ${formData.serviceType}\n\nআমি সৌদি আরবের জাওয়াজাত সেবার বিষয়ে বিস্তারিত জানতে চাচ্ছি।`;
        const encodedMsg = encodeURIComponent(msg);
        const waUrl = `https://wa.me/${targetStaffPhone}?text=${encodedMsg}`;

        window.location.href = waUrl;
      } catch (error: any) {
        console.error(error);
        setErrorMsg("Submission failed. Please try again or check your connection.");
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
                {/* Header */}
                <div className="bg-gradient-to-br from-[#075E54] to-[#128C7E] p-8 md:p-10 text-center relative overflow-hidden">
                  <svg
                    className="absolute -right-4 -bottom-4 w-32 h-32 text-white opacity-5"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                  >
                    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.305-.883-.653-1.48-1.459-1.653-1.756-.173-.298-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 0 0-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
                  </svg>

                  <span className="inline-block py-1 px-3 rounded-full bg-white/20 text-white font-bold uppercase tracking-widest text-[10px] mb-3 relative z-10">
                    🇸🇦 KSA Jawazat Services
                  </span>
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
                        ১। আপনার নাম <span className="text-red-500 ml-0.5 text-sm">*</span>
                      </label>
                      <div className="relative">
                        <svg
                          className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 w-5 h-5"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                          />
                        </svg>
                        <input
                          required
                          name="name"
                          value={formData.name}
                          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                          type="text"
                          className="w-full pl-12 pr-5 py-4 rounded-2xl bg-[#F0F2F5] border border-transparent focus:border-[#25D366] focus:bg-white focus:ring-4 focus:ring-[#25D366]/10 outline-none transition-all placeholder-slate-400 text-slate-800 font-bold text-base"
                          placeholder="e.g. Md. Rahim"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest ml-1 mb-2 block">
                        ২। জাওয়াজাত সেবা (পছন্দের পেশা নির্বাচন করুন){" "}
                        <span className="text-red-500 ml-0.5 text-sm">*</span>
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {JAWAZAT_SERVICES.map((service) => (
                          <div
                            key={service.id}
                            onClick={() => handleSelectService(service.title)}
                            className={`cursor-pointer p-4 rounded-2xl border-2 transition-all duration-200 flex items-center gap-3 select-none ${
                              formData.serviceType === service.title
                                ? "border-[#25D366] bg-[#25D366]/5 shadow-md"
                                : "border-[#F0F2F5] bg-[#F0F2F5] hover:border-[#25D366]/30 hover:bg-[#F0F2F5]/80"
                            }`}
                          >
                            <span className="text-2xl">{service.icon}</span>
                            <span
                              className={`text-sm font-bold ${
                                formData.serviceType === service.title
                                  ? "text-[#075E54]"
                                  : "text-slate-700"
                              }`}
                            >
                              {service.title}
                            </span>
                            {formData.serviceType === service.title && (
                              <svg
                                className="w-5 h-5 ml-auto text-[#25D366] shrink-0"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={3}
                                  d="M5 13l4 4L19 7"
                                />
                              </svg>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest ml-1">
                        ৩। আপনার WhatsApp নাম্বার <span className="text-red-500 ml-0.5 text-sm">*</span>
                      </label>
                      <div className="relative">
                        <svg
                          className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 w-5 h-5"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"
                          />
                        </svg>
                        <input
                          required
                          name="whatsappNo"
                          value={formData.whatsappNo}
                          onChange={(e) => setFormData({ ...formData, whatsappNo: e.target.value })}
                          inputMode="numeric"
                          type="tel"
                          maxLength={11}
                          className="w-full px-5 py-4 rounded-2xl bg-[#F0F2F5] border border-transparent focus:border-[#25D366] focus:bg-white focus:ring-4 focus:ring-[#25D366]/10 outline-none transition-all font-mono font-bold tracking-wider text-base text-slate-800 pl-12"
                          placeholder="01XXXXXXXXX"
                        />
                      </div>
                    </div>

                    {errorMsg && (
                      <div className="p-4 bg-red-50 text-red-600 text-sm font-bold rounded-2xl border border-red-100 flex items-center gap-3">
                        <svg className="w-5 h-5 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                          <path
                            fillRule="evenodd"
                            d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
                            clipRule="evenodd"
                          />
                        </svg>
                        {errorMsg}
                      </div>
                    )}

                    <div className="pt-4 border-t border-slate-100">
                      <button
                        disabled={loading || isPending || !formData.serviceType}
                        type="submit"
                        className="w-full bg-[#25D366] text-white font-black py-4 md:py-5 rounded-2xl hover:bg-[#128C7E] transition-all shadow-xl shadow-[#25D366]/30 active:scale-[0.98] disabled:bg-slate-300 disabled:shadow-none text-sm md:text-base flex items-center justify-center gap-3 uppercase tracking-wide cursor-pointer"
                      >
                        {loading || isPending ? (
                          <>
                            <svg
                              className="animate-spin h-5 w-5"
                              xmlns="http://www.w3.org/2000/svg"
                              fill="none"
                              viewBox="0 0 24 24"
                            >
                              <circle
                                className="opacity-25"
                                cx="12"
                                cy="12"
                                r="10"
                                stroke="currentColor"
                                strokeWidth="4"
                              ></circle>
                              <path
                                className="opacity-75"
                                fill="currentColor"
                                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                              ></path>
                            </svg>{" "}
                            Connecting WhatsApp...
                          </>
                        ) : (
                          <>
                            <svg className="w-6 h-6 fill-current" viewBox="0 0 24 24">
                              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.305-.883-.653-1.48-1.459-1.653-1.756-.173-.298-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 0 0-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
                            </svg>
                            Submit & WA Message
                          </>
                        )}
                      </button>
                      <p className="text-center text-[10px] text-slate-400 font-bold mt-4 uppercase tracking-widest">
                        AL ISLAH INTERNATIONAL (RL-1628)
                      </p>
                    </div>
                  </form>
                </div>
              </>
            ) : (
              <div className="p-12 text-center animate-in zoom-in duration-500 min-h-[400px] flex flex-col items-center justify-center bg-white">
                <div className="w-24 h-24 bg-[#25D366]/10 rounded-full flex items-center justify-center mx-auto mb-6 relative">
                  <svg
                    className="absolute inset-0 m-auto text-[#25D366] animate-spin h-24 w-24"
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="1"
                    ></circle>
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    ></path>
                  </svg>
                  <svg className="w-12 h-12 fill-[#25D366] animate-pulse" viewBox="0 0 24 24">
                    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.305-.883-.653-1.48-1.459-1.653-1.756-.173-.298-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 0 0-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
                  </svg>
                </div>
                <h2 className="text-2xl font-black text-slate-800 mb-2">Connecting to WhatsApp...</h2>
                <p className="text-slate-500 font-medium">Please wait while we transfer you to our executive.</p>
              </div>
            )}
          </div>

          <button
            onClick={() => router.push("/")}
            className="mt-8 mx-auto flex items-center gap-2 text-[#128C7E] hover:text-[#075E54] transition font-black text-xs uppercase tracking-widest"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>{" "}
            Return Home
          </button>
        </div>
      </section>
      <Footer />
      {showFloating && <FloatingUI />}
    </main>
  );
}