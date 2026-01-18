"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import * as fpixel from "@/lib/fpixel";

export default function ApplyPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [phoneError, setPhoneError] = useState("");
  const [staffList, setStaffList] = useState<any[]>([]);

  useEffect(() => {
    const fetchStaff = async () => {
      // শুধুমাত্র 'Staff' রোলের ইউজারদের ফেচ করা হবে (Admin ও HR বাদ)
      const { data } = await supabase
        .from('staff_list')
        .select('username')
        .eq('role', 'Staff'); // <--- পরিবর্তন: শুধুমাত্র Staff রোল
      setStaffList(data || []);
    };
    fetchStaff();
  }, []);

  const handleApply = async (e: any) => {
    e.preventDefault();
    setPhoneError("");
    
    const name = e.target.name.value;
    const mobile = e.target.mobile.value;
    const city = e.target.city.value;

    const phoneRegex = /^[0-9]{11}$/;
    if (!phoneRegex.test(mobile)) {
      setPhoneError("Please enter a valid 11-digit mobile number.");
      return;
    }

    setLoading(true);

    try {
      // ডুপ্লিকেট চেক
      const { data: existingLead, error: checkError } = await supabase
        .from('leads')
        .select('mobile')
        .eq('mobile', mobile)
        .maybeSingle();

      if (checkError) throw checkError;

      if (existingLead) {
        setPhoneError("This mobile number is already registered. A representative will contact you shortly.");
        setLoading(false);
        return;
      }

      // লিড ডিস্ট্রিবিউশন লজিক
      let assignedUser = "admin"; // ডিফল্ট বা ফলব্যাক ইউজার

      if (staffList.length > 0) {
        const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        // স্টাফ লিস্ট র‍্যান্ডম করা যাতে সবাই সমান সুযোগ পায়
        const shuffledStaff = [...staffList].sort(() => 0.5 - Math.random());

        for (const staff of shuffledStaff) {
          // গত ২৪ ঘন্টায় এই স্টাফের কতগুলো লিড আছে তা চেক করা
          const { count } = await supabase
            .from('leads')
            .select('*', { count: 'exact', head: true })
            .eq('assigned_to', staff.username)
            .gte('created_at', yesterday);

          // যদি ৩০ টির কম লিড থাকে, তাকে অ্যাসাইন করা হবে
          if (count !== null && count < 30) {
            assignedUser = staff.username;
            break;
          }
        }
      }

      // ডাটাবেসে নতুন লিড ইনসার্ট
      const { error: insertError } = await supabase
        .from('leads')
        .insert([{
          name,
          mobile,
          city,
          country: "General Inquiry",
          trade: "Website Application",
          status: "New",
          source: "apply",
          assigned_to: assignedUser // এখানে শুধুমাত্র স্টাফ ইউজার বসবে
        }]);

      if (insertError) throw insertError;

      // পিক্সেল ইভেন্ট ট্র্যাকিং
      fpixel.event("Lead", {
        content_name: "Website Application",
        status: "Submitted",
        currency: "BDT",
        value: 0
      });

      router.push("/apply/success");
      
    } catch (error: any) {
      alert("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 font-sans">
      <Navbar />
      
      <section className="pt-28 pb-12 px-4 md:pt-40 md:pb-20 relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-full pointer-events-none">
            <div className="absolute top-10 right-0 w-72 h-72 bg-blue-100 rounded-full blur-3xl opacity-40"></div>
            <div className="absolute bottom-0 left-0 w-64 h-64 bg-indigo-100 rounded-full blur-3xl opacity-40"></div>
        </div>

        <div className="max-w-xl mx-auto relative z-10">
          <div className="bg-white rounded-3xl shadow-xl shadow-slate-200/60 border border-slate-100 overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-700">
            
            <div className="bg-gradient-to-br from-blue-600 to-indigo-700 p-8 md:p-10 text-center">
              <h1 className="text-2xl md:text-3xl font-extrabold text-white mb-2">Apply Now</h1>
              <p className="text-blue-100/90 text-sm font-medium">Complete the form to start your process</p>
            </div>
            
            <form onSubmit={handleApply} className="p-6 md:p-10 space-y-5">
              
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-widest ml-1">
                  Full Name <span className="text-red-500 ml-0.5 text-sm">*</span>
                </label>
                <input 
                  required 
                  name="name" 
                  type="text" 
                  className="w-full px-5 py-4 rounded-2xl bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white outline-none transition-all placeholder-slate-400 text-slate-700 font-medium" 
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
                  type="tel" 
                  maxLength={11} 
                  className={`w-full px-5 py-4 rounded-2xl bg-slate-50 border outline-none transition-all font-mono font-bold tracking-wider ${phoneError ? 'border-red-400 ring-4 ring-red-50 bg-white' : 'border-slate-200 focus:border-blue-500 focus:bg-white'}`} 
                  placeholder="017XXXXXXXX" 
                />
                {phoneError && (
                  <div className="flex items-start gap-2 text-red-600 text-[13px] font-semibold bg-red-50 p-3.5 rounded-xl border border-red-100 mt-2">
                    <svg className="w-5 h-5 shrink-0" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" /></svg>
                    <span>{phoneError}</span>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-widest ml-1">
                  City / District <span className="text-red-500 ml-0.5 text-sm">*</span>
                </label>
                <input 
                  required 
                  name="city" 
                  type="text" 
                  className="w-full px-5 py-4 rounded-2xl bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white outline-none transition-all placeholder-slate-400 text-slate-700 font-medium" 
                  placeholder="e.g. Dhaka" 
                />
              </div>

              <div className="pt-4">
                <button 
                  disabled={loading} 
                  type="submit" 
                  className="w-full bg-blue-600 text-white font-bold py-4 rounded-2xl hover:bg-blue-700 transition-all shadow-lg shadow-blue-200 active:scale-[0.98] disabled:bg-slate-300 disabled:shadow-none"
                >
                  {loading ? (
                    <div className="flex items-center justify-center gap-2">
                      <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                      <span>Processing...</span>
                    </div>
                  ) : (
                    "Submit Application"
                  )}
                </button>
              </div>

              <div className="flex items-center justify-center gap-2 pt-2">
                 <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></span>
                 <p className="text-[10px] text-slate-400 font-bold uppercase tracking-tight">Secure & Data Encrypted</p>
              </div>

            </form>
          </div>
          
          <button onClick={() => router.back()} className="mt-8 mx-auto flex items-center gap-2 text-slate-400 hover:text-blue-600 transition font-bold text-xs uppercase tracking-widest">
             <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
             Return Home
          </button>

        </div>
      </section>

      <Footer />
    </main>
  );
}