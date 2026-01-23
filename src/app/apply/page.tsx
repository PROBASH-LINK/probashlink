"use client";

import { useState, useTransition, useEffect, memo, useRef } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import * as fpixel from "@/lib/fpixel";
import { sendSmsOTP, createLeadWithStaffAssignment } from "@/app/actions";
import Navbar from "@/components/Navbar";

// Dynamic Imports
const Footer = dynamic(() => import("@/components/Footer"), { ssr: false });
const FloatingUI = dynamic(() => import("@/components/FloatingUI"), { ssr: false });

// 1. Heavy Background Component Memoized
// ব্যাকগ্রাউন্ড ব্লার এফেক্ট ভারী, তাই এটি আলাদা করে memo করা হলো যেন ইনপুট টাইপিংয়ের সময় এটি রি-রেন্ডার না হয়।
const BackgroundDecorations = memo(() => (
  <div className="absolute top-0 left-0 w-full h-full pointer-events-none transform-gpu overflow-hidden">
    <div className="absolute top-10 right-0 w-72 h-72 bg-blue-100 rounded-full blur-3xl opacity-40 will-change-transform"></div>
    <div className="absolute bottom-0 left-0 w-64 h-64 bg-indigo-100 rounded-full blur-3xl opacity-40 will-change-transform"></div>
  </div>
));
BackgroundDecorations.displayName = "BackgroundDecorations";

export default function ApplyPage() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  
  // Error States
  const [errorMsg, setErrorMsg] = useState("");
  
  // Data States (Only store verified data, not while typing)
  const [verifiedMobile, setVerifiedMobile] = useState("");
  const [formDataCache, setFormDataCache] = useState<any>(null);
  
  const [generatedOtp, setGeneratedOtp] = useState("");
  const [showFloating, setShowFloating] = useState(false);

  // Refs for OTP inputs to avoid re-renders on every keystroke
  const otpRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const floatTimer = setTimeout(() => setShowFloating(true), 3000);
    return () => clearTimeout(floatTimer);
  }, []);

  // 2. Optimized Handler using FormData (No State Update on Typing)
  const handleRequestOtp = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg("");
    setLoading(true);

    const formData = new FormData(e.currentTarget);
    const name = formData.get("name") as string;
    const mobile = formData.get("mobile") as string;
    const city = formData.get("city") as string;

    // Use transition to keep UI responsive
    startTransition(async () => {
      const cleanMobile = mobile.replace(/\D/g, "");
      const phoneRegex = /^01[3-9][0-9]{8}$/;

      if (!phoneRegex.test(cleanMobile)) {
        setErrorMsg("Please enter a valid 11-digit mobile number.");
        setLoading(false);
        return;
      }

      try {
        const code = Math.floor(1000 + Math.random() * 9000).toString();
        const result = await sendSmsOTP(cleanMobile, code);

        if (result.success) {
          setGeneratedOtp(code);
          setVerifiedMobile(cleanMobile);
          setFormDataCache({ name, city }); // Cache data for next step
          setStep(2);
        } else {
          setErrorMsg("SMS Failed: " + result.message);
        }
      } catch (error) {
        console.error(error);
        setErrorMsg("Network error. Please try again.");
      } finally {
        setLoading(false);
      }
    });
  };

  const handleVerifyAndSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg("");
    setLoading(true);

    const enteredOtp = otpRef.current?.value || "";

    startTransition(async () => {
      if (enteredOtp !== generatedOtp) {
        setErrorMsg("Invalid Code. Please check the SMS.");
        setLoading(false);
        return;
      }

      try {
        const result = await createLeadWithStaffAssignment({
          name: formDataCache.name,
          mobile: verifiedMobile,
          city: formDataCache.city,
          country: "General Inquiry",
          trade: "Website Application",
          source: "apply_verified",
        });

        if (!result.success) throw new Error(result.message);

        // Non-blocking Pixel Event
        setTimeout(() => {
            if (typeof window !== "undefined" && (window as any).fbq) {
                fpixel.event("Lead", { content_name: "Website Application", status: "Verified", currency: "BDT", value: 0 });
            }
        }, 0);

        router.push("/apply/success");
      } catch (error) {
        console.error(error);
        setErrorMsg("Submission failed. Please try again.");
        setLoading(false);
      }
    });
  };

  return (
    <main className="min-h-screen bg-slate-50 font-sans relative flex flex-col justify-between">
      <Navbar />

      <section className="pt-28 pb-12 px-4 md:pt-40 md:pb-20 relative flex-grow flex items-center justify-center">
        {/* Memoized Background to prevent re-paints */}
        <BackgroundDecorations />

        <div className="w-full max-w-xl mx-auto relative z-10">
          <div className="bg-white rounded-3xl shadow-xl shadow-slate-200/60 border border-slate-100 overflow-hidden">
            <div className="bg-gradient-to-br from-blue-600 to-indigo-700 p-8 md:p-10 text-center">
              <h1 className="text-2xl md:text-3xl font-extrabold text-white mb-2">
                {step === 1 ? "Apply Now" : "Check Your Phone"}
              </h1>
              <p className="text-blue-100/90 text-sm font-medium">
                {step === 1
                  ? "Complete the form to start your process"
                  : `We sent a 4-digit code to ${verifiedMobile}`}
              </p>
            </div>

            <div className="p-6 md:p-10">
              {step === 1 && (
                <form onSubmit={handleRequestOtp} className="space-y-5">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-400 uppercase tracking-widest ml-1">
                      Full Name <span className="text-red-500 ml-0.5 text-sm">*</span>
                    </label>
                    <input
                      required
                      name="name"
                      autoComplete="name"
                      type="text"
                      defaultValue={formDataCache?.name || ""}
                      className="w-full px-5 py-4 rounded-2xl bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white outline-none transition-all placeholder-slate-400 text-slate-700 font-medium text-base"
                      placeholder="e.g. Md. Rahim"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-400 uppercase tracking-widest ml-1">
                      Mobile Number <span className="text-red-500 ml-0.5 text-sm">*</span>
                    </label>
                    <input
                      required
                      name="mobile"
                      autoComplete="tel"
                      inputMode="numeric"
                      type="tel"
                      maxLength={11}
                      defaultValue={verifiedMobile || ""}
                      className="w-full px-5 py-4 rounded-2xl bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white outline-none transition-all font-mono font-bold tracking-wider text-base"
                      placeholder="017XXXXXXXX"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-400 uppercase tracking-widest ml-1">
                      City / District <span className="text-red-500 ml-0.5 text-sm">*</span>
                    </label>
                    <input
                      required
                      name="city"
                      type="text"
                      defaultValue={formDataCache?.city || ""}
                      className="w-full px-5 py-4 rounded-2xl bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white outline-none transition-all placeholder-slate-400 text-slate-700 font-medium text-base"
                      placeholder="e.g. Dhaka"
                    />
                  </div>
                  
                  {/* Inline Error Display instead of Alert */}
                  {errorMsg && step === 1 && (
                    <div className="p-3 bg-red-50 text-red-600 text-sm font-semibold rounded-xl border border-red-100 flex items-center gap-2">
                        <svg className="w-5 h-5 shrink-0" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" /></svg>
                        {errorMsg}
                    </div>
                  )}

                  <div className="pt-4">
                    <button
                      disabled={loading || isPending}
                      type="submit"
                      className="w-full bg-blue-600 text-white font-bold py-3.5 md:py-4 rounded-xl md:rounded-2xl hover:bg-blue-700 transition-all shadow-lg shadow-blue-200 active:scale-[0.98] disabled:bg-slate-300 disabled:shadow-none text-sm md:text-base"
                    >
                      {loading || isPending ? "Processing..." : "Next Step: Verify Mobile"}
                    </button>
                  </div>
                </form>
              )}

              {step === 2 && (
                <form onSubmit={handleVerifyAndSubmit} className="space-y-5">
                  <div className="text-center pb-4">
                    <p className="text-slate-500 text-sm">
                      Enter the 4-digit code sent to your{" "}
                      <span className="font-bold text-slate-800">Mobile Number</span>.
                    </p>
                  </div>
                  <div className="flex justify-center">
                    <input
                      ref={otpRef}
                      autoFocus
                      required
                      name="otp"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={4}
                      className={`w-40 text-center text-3xl tracking-[0.5em] px-2 py-4 rounded-2xl bg-slate-50 border outline-none transition-all font-mono font-bold ${
                        errorMsg ? "border-red-400 ring-4 ring-red-50 bg-white text-red-600" : "border-slate-200 focus:border-blue-500 focus:bg-white text-slate-700"
                      }`}
                      placeholder="XXXX"
                    />
                  </div>

                  {errorMsg && (
                    <p className="text-center text-red-500 text-sm font-bold animate-pulse">
                      {errorMsg}
                    </p>
                  )}

                  <div className="pt-4">
                    <button
                      disabled={loading || isPending}
                      type="submit"
                      className="w-full bg-blue-600 text-white font-bold py-3.5 md:py-4 rounded-xl md:rounded-2xl hover:bg-blue-700 transition-all shadow-lg shadow-blue-200 active:scale-[0.98] disabled:bg-slate-300 disabled:shadow-none text-sm md:text-base"
                    >
                      {loading || isPending ? "Verifying..." : "Verify & Submit Application"}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                        setStep(1);
                        setErrorMsg("");
                    }}
                    className="w-full text-slate-400 hover:text-blue-600 text-xs font-bold uppercase tracking-wider py-2"
                  >
                    Change Number or Details
                  </button>
                </form>
              )}

              <div className="flex items-center justify-center gap-2 pt-6">
                <svg className="w-4 h-4 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-tight">
                  Secure Mobile Verification
                </p>
              </div>
            </div>
          </div>
          
          <button onClick={() => router.back()} className="mt-8 mx-auto flex items-center gap-2 text-slate-400 hover:text-blue-600 transition font-bold text-xs uppercase tracking-widest"><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg> Return Home</button>
        </div>
      </section>
      <Footer />
      {showFloating && <FloatingUI />}
    </main>
  );
}