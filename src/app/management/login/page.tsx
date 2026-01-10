"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { supabase } from "@/lib/supabase"; // Supabase ইম্পোর্ট নিশ্চিত করুন

export default function ManagementLogin() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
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
        .maybeSingle(); // একটি মাত্র রেজাল্ট খুঁজবে

      if (dbError) {
        throw dbError;
      }

      if (user) {
        // লগইন সফল হলে সেশন সেভ করা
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
    <div className="min-h-screen flex items-center justify-center bg-gray-50 font-sans px-4">
      <div className="bg-white p-8 rounded-2xl shadow-xl w-full max-w-md border border-gray-100">
        <div className="flex flex-col items-center mb-8">
            <Link href="/"><Image src="/images/logo.png" alt="Logo" width={150} height={60} className="object-contain mb-4 h-12 w-auto"/></Link>
            <h2 className="text-xl font-bold text-gray-800 uppercase">Management Portal</h2>
            <p className="text-xs text-gray-400 mt-1 uppercase font-semibold">Staff & Admin Login</p>
        </div>

        {error && <div className="bg-red-50 text-red-600 text-xs p-3 rounded-lg mb-6 text-center font-bold">{error}</div>}

        <form onSubmit={handleLogin} className="space-y-5">
          <input type="text" required className="w-full px-4 py-3 rounded-xl border border-gray-200 outline-none text-sm" placeholder="Username ID" onChange={(e) => setUsername(e.target.value)} />
          <input type="password" required className="w-full px-4 py-3 rounded-xl border border-gray-200 outline-none text-sm" placeholder="Password" onChange={(e) => setPassword(e.target.value)} />
          <button disabled={loading} type="submit" className="w-full bg-blue-600 text-white font-bold py-3.5 rounded-xl hover:bg-blue-700 transition shadow-lg disabled:bg-gray-400">
            {loading ? "Verifying..." : "Login to Dashboard"}
          </button>
        </form>
      </div>
    </div>
  );
}