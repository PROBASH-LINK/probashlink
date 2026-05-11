"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { supabase } from "@/lib/supabase";
import { Loader2 } from "lucide-react";

export default function RemoteStaffLogin() {
  const router = useRouter();
  
  // === States ===
  const [step, setStep] = useState(1); // Step 1: Input Phone, Step 2: Input OTP
  const [phone, setPhone] = useState("");
  const [enteredOtp, setEnteredOtp] = useState("");
  const [generatedOtp, setGeneratedOtp] = useState("");
  
  const[loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const[tempUser, setTempUser] = useState<any>(null);

  // ============================================
  // STEP 1: Unified Check (Main Staff OR Remote Staff)
  // ============================================
  const handleRequestOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const cleanPhone = phone.replace(/\D/g, "");
      const searchPhone = cleanPhone.slice(-10); // শেষ ১০ ডিজিট

      if (searchPhone.length < 10) {
          throw new Error("Please enter a valid 11-digit mobile number.");
      }

      let targetUser = null;
      let isMainStaff = false;

      // 🎯 ১. প্রথমে চেক করবো সে Main Staff কিনা (`staff_list` টেবিল)
      const { data: mainStaff } = await supabase
          .from('staff_list')
          .select('*')
          .ilike('phone', `%${searchPhone}%`)
          .maybeSingle();

      if (mainStaff) {
          targetUser = mainStaff;
          isMainStaff = true;
      } else {
          // 🎯 ২. Main Staff না হলে চেক করবো Remote Staff কিনা (`remote_staff_list` টেবিল)
          const { data: remoteStaffs, error: dbError } = await supabase
              .from('remote_staff_list')
              .select('*')
              .or(`whatsapp_number.ilike.%${searchPhone}%,mobile_number.ilike.%${searchPhone}%`)
              .order('id', { ascending: false })
              .limit(1);

          const remoteStaff = remoteStaffs?.[0];

          if (dbError || !remoteStaff) {
              throw new Error("This number is not registered as a Staff or Remote Partner.");
          }
          
          // রিমোট স্টাফ হলে স্ট্যাটাস ভ্যালিডেশন
          if (remoteStaff.status === 'Pending') {
              throw new Error("Your application is currently pending HR approval.");
          }
          if (remoteStaff.status === 'Rejected') {
              throw new Error("Your application was not approved by HR.");
          }

          targetUser = remoteStaff;
          isMainStaff = false;
      }

      // 🎯 ৩. OTP জেনারেট করা
      const otp = Math.floor(1000 + Math.random() * 9000).toString();
      setGeneratedOtp(otp);

      // 🎯 ৪. WhatsApp API-তে পাঠানোর জন্য নম্বর ফরম্যাট করা
      let waPhone = cleanPhone;
      if (waPhone.startsWith("01")) waPhone = "88" + waPhone;
      if (!waPhone.startsWith("+")) waPhone = "+" + waPhone;

      const userName = isMainStaff ? (targetUser.name || targetUser.username) : targetUser.full_name;
      const portalName = isMainStaff ? "Al Islah Staff Portal" : "Al Islah Remote Portal";

      const messageBody = `🔐 *${portalName}*\n\nHello *${userName}*,\n\nYour Login Code (OTP) is: *${otp}*\n\nPlease do not share this code with anyone.`;

      // 🎯 ৫. WhatsApp এ মেসেজ পাঠানো
      const instanceId = "instance165608";
      const token = "u5vg1nipbiuzwz34";

      if (cleanPhone.length >= 10) {
          const res = await fetch(`https://api.ultramsg.com/${instanceId}/messages/chat`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ token: token, to: waPhone, body: messageBody })
          });

          const data = await res.json();
          if (data.error) {
              throw new Error("Failed to send WhatsApp message.");
          }
      }

      // 🎯 ৬. ইউজার ডাটা এবং সঠিক Redirect URL সেভ করে রাখা
      if (isMainStaff) {
          setTempUser({
              username: targetUser.username,
              name: targetUser.name || targetUser.username,
              role: targetUser.role || "Staff",
              image: targetUser.image || null,
              loginTime: new Date().getTime(),
              redirectUrl: "/management/dashboard" // 🚀 Main Staff Dashboard
          });
      } else {
          setTempUser({
              username: targetUser.email ? targetUser.email.split('@')[0] : targetUser.full_name.replace(/\s/g, '').toLowerCase(),
              name: targetUser.full_name,
              role: "Remote Staff",
              loginTime: new Date().getTime(),
              redirectUrl: "/remote/dashboard" // 🚀 Remote Staff Dashboard
          });
      }

      setStep(2);

    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // ============================================
  // STEP 2: Verify OTP and Login
  // ============================================
  const handleVerifyOTP = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    setTimeout(() => {
        if (enteredOtp.trim() === generatedOtp) {
            // OTP মিলে গেলে লগইন সাকসেস!
            const { redirectUrl, ...userDataToSave } = tempUser; // redirectUrl বাদে বাকি ডাটা সেভ করবো
            
            localStorage.clear();
            localStorage.setItem("currentUser", JSON.stringify(userDataToSave));
            
            // 🚀 ইউজার অনুযায়ী সঠিক ড্যাশবোর্ডে পাঠিয়ে দেওয়া হচ্ছে
            router.push(redirectUrl);
        } else {
            setError("❌ Invalid OTP! Please try again.");
            setLoading(false);
        }
    }, 800);
  };

  return (
    <main className="bg-[#F8F9FD] min-h-screen font-sans flex flex-col justify-between relative overflow-hidden">
      <Navbar />

      {/* Background Decor (Purple Theme) */}
      <div className="absolute top-0 left-0 w-full h-full pointer-events-none z-0">
        <div className="absolute top-10 right-0 w-80 h-80 bg-purple-200/40 rounded-full blur-[100px]" />
        <div className="absolute bottom-10 left-0 w-72 h-72 bg-indigo-200/40 rounded-full blur-[100px]" />
      </div>

      <div className="flex-grow flex items-center justify-center relative z-10 px-4 py-24">
        <div className="max-w-[420px] w-full bg-white rounded-[2.5rem] shadow-2xl shadow-purple-200/50 border border-purple-50 p-10 transition-all duration-500">
          
          {/* === Header Area === */}
          <div className="text-center mb-8">
            <div className="w-20 h-20 bg-purple-50 text-purple-600 rounded-[2rem] flex items-center justify-center text-4xl mx-auto mb-6 shadow-inner">
              {step === 1 ? "💻" : "💬"}
            </div>
            <span className="inline-block px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-[0.2em] mb-2 text-purple-600 bg-purple-50 border border-purple-100">
              Staff & Partner Login
            </span>
            <h1 className="text-2xl font-black text-slate-800">
                {step === 1 ? "Welcome Back" : "Verify WhatsApp"}
            </h1>
            <p className="text-slate-500 font-medium text-sm mt-2">
                {step === 1 ? "Enter your phone number to login securely." : `We sent a 4-digit code to ${phone}`}
            </p>
          </div>

          {/* === Error Alert === */}
          {error && (
            <div className="mb-6 p-4 bg-red-50 text-red-600 text-sm font-bold rounded-2xl flex items-start gap-3 border border-red-100 animate-in shake">
              <svg className="w-5 h-5 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
              <span>{error}</span>
            </div>
          )}

          {/* ================================================= */}
          {/* STEP 1: PHONE NUMBER FORM                         */}
          {/* ================================================= */}
          {step === 1 && (
              <form onSubmit={handleRequestOTP} className="space-y-6 animate-in fade-in zoom-in-95 duration-300">
                <div className="space-y-1.5 group">
                  <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1 transition-colors group-focus-within:text-purple-600">
                    Registered Mobile Number
                  </label>
                  <div className="relative">
                    <span className="absolute left-5 top-1/2 -translate-y-1/2 text-xl opacity-50 grayscale">📞</span>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="017XXXXXXXX"
                      className="w-full pl-14 pr-6 py-4 bg-slate-50 border-2 border-transparent rounded-2xl focus:border-purple-200 focus:bg-white focus:shadow-inner outline-none transition-all text-slate-800 font-bold font-mono tracking-wider placeholder:text-slate-300 placeholder:font-sans placeholder:font-normal placeholder:tracking-normal"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-5 rounded-2xl text-white font-black text-sm shadow-xl shadow-purple-200 bg-purple-600 hover:bg-purple-700 active:scale-[0.98] transition-all flex items-center justify-center gap-3 disabled:opacity-70 disabled:active:scale-100 uppercase tracking-widest"
                >
                  {loading ? <><Loader2 className="w-5 h-5 animate-spin" /> Connecting...</> : "Send Login Code →"}
                </button>
              </form>
          )}

          {/* ================================================= */}
          {/* STEP 2: OTP VERIFICATION FORM                     */}
          {/* ================================================= */}
          {step === 2 && (
              <form onSubmit={handleVerifyOTP} className="space-y-6 animate-in fade-in slide-in-from-right-8 duration-300">
                <div className="space-y-1.5 group text-center">
                  <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1 transition-colors group-focus-within:text-[#25D366]">
                    Enter 4-Digit Code
                  </label>
                  <input
                    type="number"
                    required
                    maxLength={4}
                    value={enteredOtp}
                    onChange={(e) => setEnteredOtp(e.target.value)}
                    placeholder="••••"
                    className="w-full px-6 py-5 bg-slate-50 border-2 border-transparent rounded-2xl focus:border-[#25D366] focus:bg-white focus:shadow-inner outline-none transition-all text-slate-800 font-black text-3xl tracking-[1em] text-center placeholder:text-slate-300 placeholder:tracking-normal"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-5 rounded-2xl text-white font-black text-sm shadow-xl shadow-green-200 bg-[#25D366] hover:bg-[#1DA851] active:scale-[0.98] transition-all flex items-center justify-center gap-3 disabled:opacity-70 disabled:active:scale-100 uppercase tracking-widest"
                >
                  {loading ? <><Loader2 className="w-5 h-5 animate-spin" /> Verifying...</> : "Verify & Login ✓"}
                </button>

                <div className="text-center mt-2">
                    <button 
                        type="button" 
                        onClick={() => { setStep(1); setError(""); setEnteredOtp(""); }}
                        className="text-[11px] font-bold text-slate-400 hover:text-purple-600 transition uppercase tracking-widest"
                    >
                        ← Change Number
                    </button>
                </div>
              </form>
          )}

          {/* Registration Link */}
          {step === 1 && (
            <p className="text-center mt-8 text-slate-400 text-xs font-bold uppercase tracking-widest leading-relaxed">
              Don't have an account? <br />
              <Link href="/remote/register" className="text-purple-600 hover:text-purple-700 transition hover:underline mt-1.5 inline-block">
                Apply as Remote Staff
              </Link>
            </p>
          )}

        </div>
      </div>
      
      <Footer />
    </main>
  );
}