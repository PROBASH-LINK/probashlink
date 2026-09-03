"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase"; 
import { Loader2 } from "lucide-react";

export default function ManagementLogin() {
  const router = useRouter();
  
  // === States ===
  const [step, setStep] = useState(1); // 1 = Input Phone, 2 = Input OTP
  const [phone, setPhone] = useState("");
  const [enteredOtp, setEnteredOtp] = useState("");
  const[generatedOtp, setGeneratedOtp] = useState("");
  
  const [loading, setLoading] = useState(false);
  const[error, setError] = useState("");
  const [tempUser, setTempUser] = useState<any>(null);

  // ============================================
  // STEP 1: Request OTP via WhatsApp
  // ============================================
  const handleRequestOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const cleanPhone = phone.replace(/\D/g, "");
      const searchPhone = cleanPhone.slice(-10); // শেষ ১০ ডিজিট নিচ্ছি (+880 বা 01 ইস্যু এড়াতে)

      if (searchPhone.length < 10) {
          throw new Error("Please enter a valid 11-digit mobile number.");
      }

      // ১. ডাটাবেসের staff_list থেকে ইউজার চেক করা হচ্ছে
      const { data: user, error: dbError } = await supabase
          .from('staff_list')
          .select('*')
          .ilike('phone', `%${searchPhone}%`)
          .maybeSingle();

      // যদি নাম্বার না পাওয়া যায়
      if (dbError || !user) {
          throw new Error("This number is not registered in our Staff Database.");
      }

      // ২. ৪-ডিজিটের Random OTP জেনারেট করা
      const otp = Math.floor(1000 + Math.random() * 9000).toString();
      setGeneratedOtp(otp);

      // ৩. WhatsApp API-তে পাঠানোর জন্য ফোন নম্বর ফরম্যাট করা
      let waPhone = cleanPhone;
      if (waPhone.startsWith("01")) waPhone = "88" + waPhone;
      if (!waPhone.startsWith("+")) waPhone = "+" + waPhone;

      const message = `🔐 *Al Islah Staff Portal*\n\nHello *${user.name}*,\n\nYour Login Code (OTP) is: *${otp}*\n\nPlease do not share this code with anyone.`;

      // ৪. Ultramsg API Call
      const instanceId = "instance165313";
      const token = "j4wmrhbthtv5m0w5";

      if (cleanPhone.length >= 10) {
          const res = await fetch(`https://api.ultramsg.com/${instanceId}/messages/chat`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ token: token, to: waPhone, body: message })
          });

          const data = await res.json();
          if (data.error) throw new Error("Failed to send WhatsApp message.");
      }

      // ৫. সাকসেস হলে ইউজারের ডাটা সেভ করে Step 2 তে নেওয়া
      setTempUser({
        username: user.username,
        name: user.name || user.username,
        role: user.role || "Staff",
        image: user.image || null,
        loginTime: new Date().getTime()
      });

      setStep(2);

    } catch (err: any) {
      setError("❌ " + err.message);
    } finally {
      setLoading(false);
    }
  };

  // ============================================
  // STEP 2: Verify OTP and Auto Login
  // ============================================
  const handleVerifyOTP = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    setTimeout(() => {
        if (enteredOtp.trim() === generatedOtp) {
            // OTP মিলে গেলে লগইন সাকসেস!
            localStorage.clear();
            localStorage.setItem("currentUser", JSON.stringify(tempUser));
            router.push("/management/dashboard");
        } else {
            setError("❌ Invalid OTP! Please try again.");
            setLoading(false);
        }
    }, 800); // হালকা ডিলের জন্য (UI ফিল)
  };

  return (
    <div className="min-h-screen flex bg-white font-sans relative overflow-hidden">
      
      {/* LEFT SIDE - BRANDING */}
      <div className="hidden lg:flex w-1/2 bg-blue-600 relative overflow-hidden items-center justify-center">
        <div className="absolute inset-0 bg-gradient-to-br from-blue-600 to-indigo-900 opacity-90"></div>
        <div className="absolute -top-24 -left-24 w-96 h-96 bg-white opacity-10 rounded-full blur-3xl"></div>
        <div className="absolute -bottom-24 -right-24 w-96 h-96 bg-blue-400 opacity-20 rounded-full blur-3xl"></div>
        <div className="relative z-10 text-center px-10 text-white">
            <h1 className="text-5xl font-extrabold mb-6">Welcome Back!</h1>
            <p className="text-blue-100 text-lg leading-relaxed max-w-md mx-auto">
                Secure access for Staff & Administration. Manage passports, interviews, and leads efficiently.
            </p>
            <div className="mt-10 p-4 bg-white/10 backdrop-blur-sm rounded-xl border border-white/20 inline-block">
                <p className="text-sm font-bold">AL ISLAH INTERNATIONAL</p>
                <p className="text-xs opacity-70">RL-1628 | Trusted Partner</p>
            </div>
        </div>
      </div>

      {/* RIGHT SIDE - FORMS */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-8 bg-gray-50 lg:bg-white relative">
        <div className="w-full max-w-md bg-white lg:bg-transparent p-8 lg:p-0 rounded-[2rem] shadow-2xl lg:shadow-none animate-in fade-in slide-in-from-bottom-4 duration-700">
            
            <div className="text-center mb-10">
                <Link href="/" className="inline-block hover:opacity-80 transition">
                    <img src="/images/logo.png" alt="Logo" className="object-contain h-14 w-auto mx-auto mb-6"/>
                </Link>
                <h2 className="text-2xl font-black text-gray-900">
                    {step === 1 ? "Staff Portal Login" : "Verify WhatsApp"}
                </h2>
                <p className="text-sm text-gray-500 font-medium mt-2">
                    {step === 1 
                        ? "Enter your registered mobile number to continue." 
                        : `We sent a 4-digit code to ${phone}`}
                </p>
            </div>

            {error && (
                <div className="mb-6 bg-red-50 border border-red-100 text-red-600 text-sm px-4 py-4 rounded-2xl flex items-center gap-3 animate-pulse shadow-sm">
                    <svg className="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                    <span className="font-bold">{error}</span>
                </div>
            )}

            {/* ========================================================= */}
            {/* VIEW 1: PHONE NUMBER FORM                                 */}
            {/* ========================================================= */}
            {step === 1 && (
                <form onSubmit={handleRequestOTP} className="space-y-6">
                    <div className="space-y-1.5 group">
                        <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-1 transition-colors group-focus-within:text-blue-600">
                            Registered Mobile Number
                        </label>
                        <div className="relative">
                            <span className="absolute left-5 top-1/2 -translate-y-1/2 text-xl opacity-50 grayscale">📞</span>
                            <input 
                                type="tel" 
                                required 
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                                className="w-full pl-14 pr-6 py-4 bg-gray-50 border-2 border-transparent rounded-2xl focus:border-blue-200 focus:bg-white focus:shadow-inner outline-none transition-all text-gray-800 font-bold font-mono tracking-wider placeholder:text-gray-300 placeholder:font-sans placeholder:font-normal placeholder:tracking-normal" 
                                placeholder="017XXXXXXXX" 
                            />
                        </div>
                    </div>

                    <button 
                        disabled={loading} type="submit" 
                        className="w-full bg-blue-600 text-white font-black py-4 rounded-2xl hover:bg-blue-700 transition shadow-lg shadow-blue-200 active:scale-[0.98] disabled:bg-blue-300 disabled:cursor-not-allowed flex items-center justify-center gap-3 uppercase tracking-widest text-sm"
                    >
                        {loading ? <><Loader2 className="w-5 h-5 animate-spin"/> Connecting...</> : "Send Login Code →"}
                    </button>
                </form>
            )}

            {/* ========================================================= */}
            {/* VIEW 2: OTP VERIFICATION FORM                             */}
            {/* ========================================================= */}
            {step === 2 && (
                <form onSubmit={handleVerifyOTP} className="space-y-6 animate-in fade-in slide-in-from-right-8 duration-300">
                    <div className="space-y-1.5 group text-center">
                        <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-1 transition-colors group-focus-within:text-[#25D366]">
                            Enter 4-Digit Code
                        </label>
                        <input
                            type="number"
                            required
                            maxLength={4}
                            value={enteredOtp}
                            onChange={(e) => setEnteredOtp(e.target.value)}
                            placeholder="••••"
                            className="w-full px-6 py-5 bg-gray-50 border-2 border-transparent rounded-2xl focus:border-[#25D366] focus:bg-white focus:shadow-inner outline-none transition-all text-gray-800 font-black text-3xl tracking-[1em] text-center placeholder:text-gray-300 placeholder:tracking-normal"
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-4 rounded-2xl text-white font-black text-sm shadow-lg shadow-green-200 bg-[#25D366] hover:bg-[#1DA851] active:scale-[0.98] transition-all flex items-center justify-center gap-3 disabled:opacity-70 disabled:active:scale-100 uppercase tracking-widest"
                    >
                        {loading ? <><Loader2 className="w-5 h-5 animate-spin" /> Verifying...</> : "Verify & Login ✓"}
                    </button>

                    <div className="text-center mt-2">
                        <button 
                            type="button" 
                            onClick={() => { setStep(1); setError(""); setEnteredOtp(""); }}
                            className="text-[10px] font-bold text-gray-400 hover:text-blue-600 transition uppercase tracking-widest"
                        >
                            ← Change Number
                        </button>
                    </div>
                </form>
            )}

            <div className="mt-10 pt-6 border-t border-gray-100 text-center">
                <Link href="/" className="text-xs text-gray-500 hover:text-blue-600 font-bold transition flex items-center justify-center gap-1 uppercase tracking-widest">
                    ← Back to Website
                </Link>
            </div>
            <div className="mt-4 text-center">
                <p className="text-[9px] text-gray-400 uppercase tracking-widest font-bold">Powered by Al Islah IT Dept.</p>
            </div>
        </div>
      </div>
    </div>
  );
}