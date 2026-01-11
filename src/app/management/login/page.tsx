"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { supabase } from "@/lib/supabase"; 

export default function ManagementLogin() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false); // পাসওয়ার্ড শো/হাইড স্টেট
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: any) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      // ১. স্পেশাল একাউন্টস চেক (আপনার দেওয়া Minhaj একাউন্ট)
      if (username === "AC-Minhaj-402" && password === "6zd$Dkprj4EN@yY") {
        const accountsUser = { 
          name: "Minhaj (Accounts)", 
          username: "AC-Minhaj-402", 
          role: "Admin", 
          isAccountant: true 
        };
        localStorage.setItem("currentUser", JSON.stringify(accountsUser));
        router.push("/management/dashboard");
        return;
      }

      // ২. ডাটাবেস (Supabase) থেকে ইউজার চেক করা
      const { data: user, error: dbError } = await supabase
        .from('staff_list')
        .select('*')
        .eq('username', username)
        .eq('password', password)
        .maybeSingle(); 

      if (dbError) {
        throw dbError;
      }

      if (user) {
        localStorage.setItem("currentUser", JSON.stringify(user));
        router.push("/management/dashboard");
      } else {
        setError("❌ Invalid Username or Password!");
      }
    } catch (err: any) {
      setError("❌ Connection Error: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-white font-sans">
      
      {/* === Left Side: Visual/Branding (Hidden on Mobile) === */}
      <div className="hidden lg:flex w-1/2 bg-blue-600 relative overflow-hidden items-center justify-center">
        <div className="absolute inset-0 bg-gradient-to-br from-blue-600 to-indigo-900 opacity-90"></div>
        {/* Abstract Pattern */}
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

      {/* === Right Side: Login Form === */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-8 bg-gray-50 lg:bg-white">
        <div className="w-full max-w-md bg-white lg:bg-transparent p-8 lg:p-0 rounded-3xl shadow-xl lg:shadow-none animate-in fade-in slide-in-from-bottom-4 duration-700">
            
            {/* Logo & Header */}
            <div className="text-center mb-10">
                <Link href="/" className="inline-block hover:opacity-80 transition">
                    <Image src="/images/logo.png" alt="Logo" width={180} height={70} className="object-contain h-14 w-auto mx-auto mb-6"/>
                </Link>
                <h2 className="text-2xl font-bold text-gray-900">Sign in to Dashboard</h2>
                <p className="text-sm text-gray-500 mt-2">Enter your credentials to access the panel</p>
            </div>

            {/* Error Message */}
            {error && (
                <div className="mb-6 bg-red-50 border border-red-100 text-red-600 text-sm px-4 py-3 rounded-xl flex items-center gap-2 animate-pulse">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                    <span className="font-semibold">{error}</span>
                </div>
            )}

            <form onSubmit={handleLogin} className="space-y-6">
                {/* Username Input */}
                <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-2 ml-1">Username ID</label>
                    <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                            <svg className="h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                            </svg>
                        </div>
                        <input 
                            type="text" 
                            required 
                            className="w-full pl-11 pr-4 py-3.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none transition text-sm font-medium text-gray-700" 
                            placeholder="Enter your username" 
                            onChange={(e) => setUsername(e.target.value)} 
                        />
                    </div>
                </div>

                {/* Password Input */}
                <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-2 ml-1">Password</label>
                    <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                            <svg className="h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                            </svg>
                        </div>
                        <input 
                            type={showPassword ? "text" : "password"} 
                            required 
                            className="w-full pl-11 pr-12 py-3.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none transition text-sm font-medium text-gray-700" 
                            placeholder="••••••••" 
                            onChange={(e) => setPassword(e.target.value)} 
                        />
                        <button 
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute inset-y-0 right-0 pr-4 flex items-center text-gray-400 hover:text-gray-600 transition focus:outline-none"
                        >
                            {showPassword ? (
                                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" /></svg>
                            ) : (
                                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                            )}
                        </button>
                    </div>
                </div>

                <button 
                    disabled={loading} 
                    type="submit" 
                    className="w-full bg-blue-600 text-white font-bold py-4 rounded-xl hover:bg-blue-700 transition shadow-lg hover:shadow-xl active:scale-95 disabled:bg-blue-300 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                    {loading ? (
                        <>
                           <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                           <span>Verifying...</span>
                        </>
                    ) : "Sign In"}
                </button>
            </form>

            <div className="mt-8 text-center">
                <Link href="/" className="text-sm text-gray-500 hover:text-blue-600 font-medium transition flex items-center justify-center gap-1">
                    ← Back to Website
                </Link>
            </div>

            <div className="mt-8 text-center">
                <p className="text-[10px] text-gray-400 uppercase">Powered by Al Islah IT Dept.</p>
            </div>
        </div>
      </div>
    </div>
  );
}