"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Loader2, Phone, ArrowRight, ShieldCheck, Lock } from "lucide-react";
import toast, { Toaster } from "react-hot-toast";

export default function KsaLoginPage() {
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phone) return toast.error("Please enter your WhatsApp number.");

    setLoading(true);

    try {
      let cleanPhone = phone.replace(/\D/g, "");
      if (cleanPhone.startsWith("01")) cleanPhone = "88" + cleanPhone;
      if (cleanPhone.startsWith("05")) cleanPhone = "966" + cleanPhone.substring(1); // Handle Saudi format
      if (!cleanPhone.startsWith("880") && !cleanPhone.startsWith("966")) cleanPhone = "880" + cleanPhone;

      // 🚀 Verify in staff_list (Admin can add them to staff list and give 'KSA Staff' role)
      const { data, error } = await supabase
        .from('staff_list')
        .select('*')
        .ilike('phone', `%${cleanPhone.slice(-10)}%`) // Match last 10 digits
        .maybeSingle();

      if (error || !data) {
        toast.error("Account not found. Please contact admin.");
        setLoading(false);
        return;
      }

      // Save session safely
      const sessionUser = {
          username: data.username,
          name: data.name,
          role: data.role || "KSA Staff",
          phone: data.phone,
          isKsaPortal: true,
          loginTime: new Date().getTime()
      };

      localStorage.setItem("ksaUser", JSON.stringify(sessionUser));
      toast.success("Login Successful!");
      router.push("/ksa/dashboard");

    } catch (err) {
      toast.error("System error. Try again.");
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 flex items-center justify-center p-4 font-sans relative overflow-hidden">
      <Toaster position="top-center" />
      
      {/* Background Ornaments */}
      <div className="absolute top-[-10%] left-[-10%] w-96 h-96 bg-emerald-500 rounded-full blur-3xl opacity-20"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-96 h-96 bg-blue-500 rounded-full blur-3xl opacity-20"></div>

      <div className="w-full max-w-md bg-white rounded-[2rem] shadow-2xl p-8 relative z-10 border border-slate-100 animate-in zoom-in-95 duration-500">
        
        <div className="text-center mb-8">
            <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-inner">
                <Lock size={28} />
            </div>
            <h1 className="text-2xl font-black text-slate-800">KSA Branch Portal</h1>
            <p className="text-xs font-bold text-slate-400 mt-1 uppercase tracking-widest">Authorized Staff Only</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-6">
            <div>
                <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest ml-1 mb-2 block">WhatsApp Number</label>
                <div className="relative">
                    <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                    <input 
                        required
                        type="tel" 
                        value={phone} 
                        onChange={(e) => setPhone(e.target.value)} 
                        className="w-full pl-12 pr-4 py-4 rounded-2xl bg-slate-50 border border-transparent focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10 outline-none transition-all font-mono font-bold text-slate-800 tracking-wider"
                        placeholder="e.g. 05XXXXXXXX"
                    />
                </div>
            </div>

            <button 
                disabled={loading} 
                type="submit" 
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-4 rounded-2xl font-black uppercase tracking-widest text-sm flex items-center justify-center gap-2 transition-all shadow-lg shadow-emerald-600/30 active:scale-95 disabled:opacity-70"
            >
                {loading ? <Loader2 className="animate-spin" size={18}/> : <><ShieldCheck size={18}/> Verify & Login</>}
            </button>
        </form>
        
        <div className="mt-8 text-center border-t border-slate-100 pt-6">
            <button onClick={() => router.push("/ksa")} className="text-[10px] font-bold text-slate-400 hover:text-emerald-600 uppercase tracking-widest transition flex items-center justify-center gap-1 mx-auto">
                Return to Website <ArrowRight size={12}/>
            </button>
        </div>
      </div>
    </main>
  );
}