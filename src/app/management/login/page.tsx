"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase"; 

export default function ManagementLogin() {
  const router = useRouter();
  
  // === Login States ===
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const[error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // === Forgot Password States ===
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const[fpStep, setFpStep] = useState(1); // 1 = Input Info, 2 = Input OTP
  const [fpUsername, setFpUsername] = useState("");
  const [fpPhone, setFpPhone] = useState("");
  const [generatedOtp, setGeneratedOtp] = useState("");
  const[enteredOtp, setEnteredOtp] = useState("");
  const [fpLoading, setFpLoading] = useState(false);
  const [tempUserData, setTempUserData] = useState<any>(null);

  // ============================================
  // NORMAL LOGIN LOGIC
  // ============================================
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    const cleanUsername = username.trim();
    const cleanPassword = password.trim();

    try {
      localStorage.clear();
      let userData = null;

      // Special Account
      if (cleanUsername === "AC-Minhaj-402" && cleanPassword === "6zd$Dkprj4EN@yY") {
        userData = { 
          username: "AC-Minhaj-402", 
          name: "Minhaj", 
          role: "HR", 
          loginTime: new Date().getTime()
        };
      } else {
        // Database Check
        const { data: user, error: dbError } = await supabase
          .from('staff_list')
          .select('*') 
          .ilike('username', cleanUsername)
          .eq('password', cleanPassword)
          .maybeSingle(); 

        if (dbError) throw dbError;

        if (user) {
          userData = { 
            username: user.username,
            name: user.name || user.username,
            role: user.role || "Staff",
            loginTime: new Date().getTime()
          };
        }
      }

      if (userData) {
        localStorage.setItem("currentUser", JSON.stringify(userData));
        window.location.href = "/management/dashboard";
      } else {
        setError("❌ Invalid Username or Password!");
      }
    } catch (err: any) {
      setError("❌ Connection Error: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  // ============================================
  // FORGOT PASSWORD LOGIC (STEP 1: Request OTP)
  // ============================================
  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setFpLoading(true);

    try {
      // 1. Check user in database by username
      const { data: user, error: dbError } = await supabase
        .from('staff_list')
        .select('*')
        .ilike('username', fpUsername.trim())
        .maybeSingle();

      if (dbError || !user) {
        throw new Error("User not found!");
      }

      // 2. Verify Phone Number (Matching last 10 digits to avoid +880/01 issues)
      const userPhone = user.phone || user.staff_phone || "";
      const inputPhone = fpPhone.trim().slice(-10); // get last 10 digits

      if (!userPhone.includes(inputPhone) || inputPhone.length < 10) {
        throw new Error("Phone number does not match our records!");
      }

      // 3. Generate 4-Digit Random OTP
      const otp = Math.floor(1000 + Math.random() * 9000).toString();
      setGeneratedOtp(otp);

      // 4. Format Phone for WhatsApp (Add 88 if missing)
      let waPhone = fpPhone.trim();
      if (waPhone.startsWith("0")) waPhone = "88" + waPhone;

      // 5. Send WhatsApp Message
      const res = await fetch('/api/send-whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: waPhone,
          message: `🔐 *Al Islah Security Alert*\n\nHello *${user.name}*,\n\nYour Login Code (OTP) is: *${otp}*\n\nPlease do not share this code with anyone.`
        })
      });

      const data = await res.json();
      if (!data.success) {
   throw new Error(data.error || "Failed to send WhatsApp message.");
}

      // Save user details temporarily for auto-login
      setTempUserData({
        username: user.username,
        name: user.name || user.username,
        role: user.role || "Staff",
        loginTime: new Date().getTime()
      });

      setFpStep(2); // Move to OTP input step

    } catch (err: any) {
      setError("❌ " + err.message);
    } finally {
      setFpLoading(false);
    }
  };

  // ============================================
  // FORGOT PASSWORD LOGIC (STEP 2: Verify OTP)
  // ============================================
  const handleVerifyOtp = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (enteredOtp.trim() === generatedOtp) {
        // Correct OTP -> Auto Login
        localStorage.clear();
        localStorage.setItem("currentUser", JSON.stringify(tempUserData));
        window.location.href = "/management/dashboard";
    } else {
        setError("❌ Invalid OTP! Please try again.");
    }
  };

  return (
    <div className="min-h-screen flex bg-white font-sans">
      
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
        <div className="w-full max-w-md bg-white lg:bg-transparent p-8 lg:p-0 rounded-3xl shadow-xl lg:shadow-none animate-in fade-in slide-in-from-bottom-4 duration-700">
            
            <div className="text-center mb-10">
                <Link href="/" className="inline-block hover:opacity-80 transition">
                    <img src="/images/logo.png" alt="Logo" className="object-contain h-14 w-auto mx-auto mb-6"/>
                </Link>
                <h2 className="text-2xl font-bold text-gray-900">
                    {!isForgotPassword ? "Sign in to Dashboard" : (fpStep === 1 ? "Forgot Password" : "Enter OTP")}
                </h2>
                <p className="text-sm text-gray-500 mt-2">
                    {!isForgotPassword 
                        ? "Enter your credentials to access the panel" 
                        : (fpStep === 1 ? "Verify your identity to get login code" : "Check your WhatsApp for the 4-digit code")}
                </p>
            </div>

            {error && (
                <div className="mb-6 bg-red-50 border border-red-100 text-red-600 text-sm px-4 py-3 rounded-xl flex items-center gap-2 animate-pulse">
                    <svg className="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                    <span className="font-semibold">{error}</span>
                </div>
            )}

            {/* ========================================================= */}
            {/* VIEW 1: NORMAL LOGIN FORM                                 */}
            {/* ========================================================= */}
            {!isForgotPassword && (
                <form onSubmit={handleLogin} className="space-y-5">
                    <div>
                        <label className="block text-xs font-bold text-gray-500 uppercase mb-2 ml-1">Username ID</label>
                        <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                <svg className="h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
                            </div>
                            <input 
                                type="text" required 
                                className="w-full pl-11 pr-4 py-3.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none transition text-sm font-medium text-gray-700" 
                                placeholder="Enter your username" 
                                onChange={(e) => setUsername(e.target.value)} 
                            />
                        </div>
                    </div>

                    <div>
                        <div className="flex justify-between items-center mb-2">
                            <label className="block text-xs font-bold text-gray-500 uppercase ml-1">Password</label>
                            <button 
                                type="button" 
                                onClick={() => { setIsForgotPassword(true); setError(""); }} 
                                className="text-xs font-bold text-blue-600 hover:text-blue-800 transition mr-1"
                            >
                                Forgot Password?
                            </button>
                        </div>
                        <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                <svg className="h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>
                            </div>
                            <input 
                                type={showPassword ? "text" : "password"} required 
                                className="w-full pl-11 pr-12 py-3.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none transition text-sm font-medium text-gray-700" 
                                placeholder="••••••••" 
                                onChange={(e) => setPassword(e.target.value)} 
                            />
                            <button 
                                type="button" onClick={() => setShowPassword(!showPassword)}
                                className="absolute inset-y-0 right-0 pr-4 flex items-center text-gray-400 hover:text-gray-600 transition focus:outline-none"
                            >
                                {showPassword ? (
                                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268-2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" /></svg>
                                ) : (
                                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268-2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                                )}
                            </button>
                        </div>
                    </div>

                    <button 
                        disabled={loading} type="submit" 
                        className="w-full bg-blue-600 text-white font-bold py-4 rounded-xl hover:bg-blue-700 transition shadow-lg hover:shadow-xl active:scale-95 disabled:bg-blue-300 disabled:cursor-not-allowed flex items-center justify-center gap-2 mt-2"
                    >
                        {loading ? "Verifying..." : "Sign In"}
                    </button>
                </form>
            )}

            {/* ========================================================= */}
            {/* VIEW 2: FORGOT PASSWORD - STEP 1 (Input Info)           */}
            {/* ========================================================= */}
            {isForgotPassword && fpStep === 1 && (
                <form onSubmit={handleRequestOtp} className="space-y-5 animate-in fade-in zoom-in-95 duration-300">
                    <div>
                        <label className="block text-xs font-bold text-gray-500 uppercase mb-2 ml-1">Username ID</label>
                        <input 
                            type="text" required value={fpUsername}
                            className="w-full px-4 py-3.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none transition text-sm font-medium text-gray-700" 
                            placeholder="Enter your username" 
                            onChange={(e) => setFpUsername(e.target.value)} 
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-gray-500 uppercase mb-2 ml-1">Registered Phone</label>
                        <input 
                            type="number" required value={fpPhone}
                            className="w-full px-4 py-3.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none transition text-sm font-medium text-gray-700" 
                            placeholder="e.g. 017XXXXXXX" 
                            onChange={(e) => setFpPhone(e.target.value)} 
                        />
                    </div>

                    <button 
                        disabled={fpLoading} type="submit" 
                        className="w-full bg-slate-800 text-white font-bold py-4 rounded-xl hover:bg-slate-900 transition shadow-lg active:scale-95 disabled:bg-slate-400 disabled:cursor-not-allowed mt-2"
                    >
                        {fpLoading ? "Sending OTP..." : "Get Login Code"}
                    </button>

                    <div className="text-center mt-4">
                        <button 
                            type="button" 
                            onClick={() => { setIsForgotPassword(false); setError(""); }}
                            className="text-sm font-bold text-gray-500 hover:text-blue-600 transition"
                        >
                            ← Back to Login
                        </button>
                    </div>
                </form>
            )}

            {/* ========================================================= */}
            {/* VIEW 3: FORGOT PASSWORD - STEP 2 (Input OTP)            */}
            {/* ========================================================= */}
            {isForgotPassword && fpStep === 2 && (
                <form onSubmit={handleVerifyOtp} className="space-y-5 animate-in fade-in slide-in-from-right-8 duration-300">
                    <div className="bg-emerald-50 border border-emerald-100 p-4 rounded-xl text-emerald-800 text-sm text-center mb-6">
                        <span className="text-xl block mb-1">💬</span>
                        OTP sent to WhatsApp: <b>{fpPhone}</b>
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-gray-500 uppercase mb-2 text-center">Enter 4-Digit Code</label>
                        <input 
                            type="number" required value={enteredOtp}
                            maxLength={4}
                            className="w-full px-4 py-4 text-center text-2xl tracking-[1em] font-black bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:bg-white outline-none transition text-gray-800" 
                            placeholder="••••" 
                            onChange={(e) => setEnteredOtp(e.target.value)} 
                        />
                    </div>

                    <button 
                        type="submit" 
                        className="w-full bg-emerald-600 text-white font-bold py-4 rounded-xl hover:bg-emerald-700 transition shadow-lg active:scale-95 mt-2"
                    >
                        Verify & Auto Login
                    </button>

                    <div className="text-center mt-4 flex justify-between px-2">
                        <button 
                            type="button" 
                            onClick={() => setFpStep(1)}
                            className="text-xs font-bold text-gray-500 hover:text-blue-600 transition"
                        >
                            Change Number
                        </button>
                        <button 
                            type="button" 
                            onClick={() => { setIsForgotPassword(false); setError(""); setFpStep(1); }}
                            className="text-xs font-bold text-gray-500 hover:text-blue-600 transition"
                        >
                            Back to Login
                        </button>
                    </div>
                </form>
            )}

            <div className="mt-8 pt-8 border-t border-gray-100 text-center">
                <Link href="/" className="text-sm text-gray-500 hover:text-blue-600 font-medium transition flex items-center justify-center gap-1">← Back to Website</Link>
            </div>
            <div className="mt-4 text-center">
                <p className="text-[10px] text-gray-400 uppercase tracking-widest">Powered by Al Islah IT Dept.</p>
            </div>
        </div>
      </div>
    </div>
  );
}