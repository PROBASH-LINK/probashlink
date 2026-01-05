"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";

export default function ManagementLogin() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const handleLogin = (e: any) => {
    e.preventDefault();
    
    // === শুধুমাত্র নির্দিষ্ট লগইন এক্সেস (Production Ready) ===
    const VALID_USERNAME = "AC-Minhaj-402";
    const VALID_PASSWORD = "6zd$Dkprj4EN@yY";

    if (username === VALID_USERNAME && password === VALID_PASSWORD) {
        // লগইন সফল হলে সেশন ডাটা সেট করা
        const accountsUser = { 
            name: "Minhaj (Accounts)", 
            username: VALID_USERNAME, 
            role: "Admin", 
            isAccountant: true 
        };
        localStorage.setItem("currentUser", JSON.stringify(accountsUser));
        router.push("/management/dashboard");
    } else {
        // ভুল তথ্য দিলে এরর দেখাবে
        setError("❌ Access Denied! Invalid Username or Password.");
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 font-sans px-4">
      <div className="bg-white p-8 rounded-2xl shadow-xl w-full max-w-md border border-gray-100 relative overflow-hidden">
        
        {/* লোগো সেকশন */}
        <div className="flex flex-col items-center mb-8">
            <Link href="/">
                <Image 
                    src="/images/logo.png" 
                    alt="Logo" 
                    width={150} 
                    height={60} 
                    className="object-contain mb-4 h-12 w-auto"
                />
            </Link>
            <h2 className="text-xl font-bold text-gray-800 uppercase tracking-tight">Management Portal</h2>
            <p className="text-xs text-gray-400 mt-1 uppercase font-semibold">Authorized Personnel Only</p>
        </div>

        {/* এরর মেসেজ */}
        {error && (
            <div className="bg-red-50 text-red-600 text-xs p-3 rounded-lg mb-6 text-center font-bold border border-red-100 animate-shake">
                {error}
            </div>
        )}

        {/* লগইন ফর্ম */}
        <form onSubmit={handleLogin} className="space-y-5">
          <div>
            <label className="block text-xs font-bold text-gray-500 uppercase mb-2 ml-1">Username ID</label>
            <input 
              type="text" 
              required 
              className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition text-sm text-gray-700 bg-gray-50"
              placeholder="Enter Username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-500 uppercase mb-2 ml-1">Secure Password</label>
            <input 
              type="password" 
              required 
              className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition text-sm text-gray-700 bg-gray-50"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button 
            type="submit" 
            className="w-full bg-blue-600 text-white font-bold py-3.5 rounded-xl hover:bg-blue-700 transition shadow-lg shadow-blue-100 active:scale-[0.98] transform"
          >
            Login to Dashboard
          </button>
        </form>

        <div className="mt-8 text-center">
            <Link href="/" className="text-xs text-gray-400 hover:text-blue-600 transition flex items-center justify-center gap-2">
                <span>←</span> Back to Main Website
            </Link>
        </div>

        {/* বটম ডেকোরেশন */}
        <div className="absolute bottom-0 left-0 w-full h-1 bg-gradient-to-r from-blue-500 via-indigo-500 to-blue-500"></div>
      </div>
    </div>
  );
}