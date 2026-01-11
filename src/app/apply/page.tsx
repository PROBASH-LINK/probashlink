"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function ApplyPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [phoneError, setPhoneError] = useState("");
  const [staffList, setStaffList] = useState<any[]>([]);

  // ১. লোড হওয়ার সময় স্টাফদের তালিকা নিয়ে আসা
  useEffect(() => {
    const fetchStaff = async () => {
      const { data } = await supabase
        .from('staff_list')
        .select('username')
        .in('role', ['Staff', 'HR']);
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

    // === মোবাইল নাম্বার ভ্যালিডেশন (১১ ডিজিট) ===
    const phoneRegex = /^[0-9]{11}$/;
    if (!phoneRegex.test(mobile)) {
      setPhoneError("Mobile number must be exactly 11 digits");
      const phoneInput = document.getElementsByName('mobile')[0];
      if (phoneInput) (phoneInput as HTMLElement).focus();
      return;
    }

    setLoading(true);

    try {
      // === ২. ডিস্ট্রিবিউশন লজিক (৩০ লিড লিমিট + র‍্যান্ডম) ===
      let assignedUser = "admin"; // ডিফল্ট

      if (staffList.length > 0) {
        const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const shuffledStaff = [...staffList].sort(() => 0.5 - Math.random());

        for (const staff of shuffledStaff) {
          const { count } = await supabase
            .from('leads')
            .select('*', { count: 'exact', head: true })
            .eq('assigned_to', staff.username)
            .gte('created_at', yesterday);

          if (count !== null && count < 30) {
            assignedUser = staff.username;
            break;
          }
        }
      }

      // ৩. ডাটাবেসে সেভ করা
      const formData = {
        name: name,
        mobile: mobile,
        city: city,
        country: "General Inquiry",
        trade: "Website Application",
        status: "New",
        source: "apply",
        assigned_to: assignedUser
      };

      const { error } = await supabase
        .from('leads')
        .insert([formData]);

      if (error) throw error;

      router.push("/apply/success");
      
    } catch (error: any) {
      alert("Error: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 font-sans">
      <Navbar />
      
      <section className="py-20 px-4 md:py-28 relative overflow-hidden">
        
        {/* Background Decor */}
        <div className="absolute top-0 left-0 w-full h-full pointer-events-none">
            <div className="absolute top-20 right-0 w-96 h-96 bg-blue-100 rounded-full blur-3xl opacity-50"></div>
            <div className="absolute bottom-0 left-0 w-72 h-72 bg-purple-100 rounded-full blur-3xl opacity-50"></div>
        </div>

        <div className="max-w-xl mx-auto relative z-10">
          
          {/* Main Card */}
          <div className="bg-white rounded-[2rem] shadow-2xl shadow-slate-200 border border-white/50 overflow-hidden backdrop-blur-sm animate-in fade-in slide-in-from-bottom-8 duration-700">
            
            {/* Header Section */}
            <div className="bg-gradient-to-r from-blue-600 to-indigo-700 p-10 text-center relative overflow-hidden">
              <div className="absolute inset-0 bg-[url('/images/pattern.png')] opacity-10 bg-repeat"></div>
              <h1 className="text-3xl md:text-4xl font-black text-white mb-2 tracking-tight">Apply Now</h1>
              <p className="text-blue-100 font-medium text-sm md:text-base">Start your journey with us today</p>
            </div>
            
            {/* Form Body */}
            <form onSubmit={handleApply} className="p-8 md:p-10 space-y-6">
              
              {/* Name Field */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">Full Name</label>
                <div className="relative group">
                   <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                      <svg className="h-5 w-5 text-gray-400 group-focus-within:text-blue-500 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                      </svg>
                   </div>
                   <input 
                    required 
                    name="name" 
                    type="text" 
                    className="w-full pl-12 pr-4 py-4 rounded-xl bg-slate-50 border border-slate-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-50 outline-none transition text-slate-800 placeholder-slate-400 font-medium" 
                    placeholder="e.g. Md. Rahim" 
                  />
                </div>
              </div>

              {/* Mobile Field */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">Mobile Number</label>
                <div className="relative group">
                   <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                      <svg className="h-5 w-5 text-gray-400 group-focus-within:text-blue-500 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                      </svg>
                   </div>
                   <input 
                    required 
                    name="mobile" 
                    type="tel" 
                    maxLength={11}
                    className={`w-full pl-12 pr-4 py-4 rounded-xl bg-slate-50 border outline-none transition text-slate-800 placeholder-slate-400 font-mono font-bold tracking-wide ${phoneError ? 'border-red-300 focus:border-red-500 focus:ring-4 focus:ring-red-50' : 'border-slate-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-50'}`} 
                    placeholder="017XXXXXXXX" 
                  />
                </div>
                {phoneError && (
                  <div className="flex items-center gap-2 text-red-500 text-xs font-bold bg-red-50 p-2 rounded-lg animate-pulse">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                    {phoneError}
                  </div>
                )}
              </div>

              {/* City Field */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">City / District</label>
                <div className="relative group">
                   <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                      <svg className="h-5 w-5 text-gray-400 group-focus-within:text-blue-500 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                      </svg>
                   </div>
                   <input 
                    required 
                    name="city" 
                    type="text" 
                    className="w-full pl-12 pr-4 py-4 rounded-xl bg-slate-50 border border-slate-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-50 outline-none transition text-slate-800 placeholder-slate-400 font-medium" 
                    placeholder="e.g. Dhaka" 
                  />
                </div>
              </div>

              {/* Submit Button */}
              <div className="pt-4">
                <button 
                  disabled={loading} 
                  type="submit" 
                  className="group relative w-full bg-blue-600 text-white font-bold py-4 rounded-xl hover:bg-blue-700 transition-all shadow-lg hover:shadow-blue-200 active:scale-[0.98] disabled:bg-slate-400 disabled:cursor-not-allowed overflow-hidden"
                >
                  <div className="relative z-10 flex items-center justify-center gap-2">
                    {loading ? (
                      <>
                        <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                        <span>Processing...</span>
                      </>
                    ) : (
                      <>
                        <span>Submit Application</span>
                        <svg className="w-5 h-5 group-hover:translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" /></svg>
                      </>
                    )}
                  </div>
                </button>
              </div>

              {/* Security Note */}
              <p className="text-center text-[10px] text-slate-400 font-bold uppercase tracking-widest flex items-center justify-center gap-1.5 opacity-80">
                <svg className="w-3 h-3 text-green-500" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd"/></svg>
                Secure & Confidential Submission
              </p>

            </form>
          </div>
          
          {/* Back Button */}
          <button 
            onClick={() => router.back()} 
            className="group mt-8 mx-auto flex items-center gap-2 text-slate-400 hover:text-blue-600 transition font-bold text-sm"
          >
             <span className="group-hover:-translate-x-1 transition-transform">←</span> Return Home
          </button>

        </div>
      </section>

      <Footer />
    </main>
  );
}