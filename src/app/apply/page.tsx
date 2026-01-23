"use client";

import { useState, useEffect, Suspense } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import * as fpixel from "@/lib/fpixel";
import { sendSmsOTP } from "@/app/actions";

// ১. Navbar এবং Footer ডাইনামিক ইম্পোর্ট
const Navbar = dynamic(() => import("@/components/Navbar"), { ssr: true });
const Footer = dynamic(() => import("@/components/Footer"), { ssr: true });

export default function ApplyPage() {
  const router = useRouter();
  
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(1);
  const [phoneError, setPhoneError] = useState("");
  const [otpError, setOtpError] = useState("");
  const [staffList, setStaffList] = useState<any[]>([]);
  
  const [formData, setFormData] = useState({ name: "", mobile: "", city: "" });
  const [generatedOtp, setGeneratedOtp] = useState("");
  const [userOtp, setUserOtp] = useState("");

  useEffect(() => {
    // ২. স্টাফ লিস্ট ফেচিং
    const fetchStaff = async () => {
      try {
        const { data } = await supabase
          .from('staff_list')
          .select('username')
          .eq('role', 'Staff');
        if (data) setStaffList(data);
      } catch (err) {
        console.error("Staff fetch error:", err);
      }
    };
    fetchStaff();
  }, []);

  const handleInputChange = (e: any) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (name === "mobile") setPhoneError("");
  };

  const handleRequestOtp = async (e: any) => {
    e.preventDefault();
    setPhoneError("");
    setLoading(true);
    
    // মোবাইল নাম্বার ক্লিন করা (স্পেস বা ড্যাশ সরাতে)
    const mobile = formData.mobile.replace(/\D/g, "");
    const phoneRegex = /^01[3-9][0-9]{8}$/; // বাংলাদেশী নাম্বারের সঠিক ভ্যালিডেশন

    if (!phoneRegex.test(mobile)) {
      setPhoneError("Please enter a valid 11-digit BD mobile number.");
      setLoading(false);
      return;
    }

    try {
      const { data: existingLead, error: checkError } = await supabase
        .from('leads')
        .select('mobile')
        .eq('mobile', mobile)
        .maybeSingle();

      if (checkError) throw checkError;

      if (existingLead) {
        setPhoneError("This number is already registered. We will contact you soon.");
        setLoading(false);
        return;
      }

      const code = Math.floor(1000 + Math.random() * 9000).toString();
      const result = await sendSmsOTP(mobile, code);

      if (result.success) {
        setGeneratedOtp(code);
        setStep(2);
      } else {
        alert("SMS Failed: " + result.message);
      }
    } catch (error: any) {
      alert("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyAndSubmit = async (e: any) => {
    e.preventDefault();
    setOtpError("");
    setLoading(true);

    if (userOtp !== generatedOtp) {
      setOtpError("Invalid Code. Please check SMS again.");
      setLoading(false);
      return;
    }

    try {
      let assignedUser = "admin";
      // স্টাফ এসাইন লজিক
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

      const { error: insertError } = await supabase
        .from('leads')
        .insert([{
          name: formData.name,
          mobile: formData.mobile,
          city: formData.city,
          country: "General Inquiry",
          trade: "Website Application",
          status: "Verified",
          source: "apply",
          assigned_to: assignedUser
        }]);

      if (insertError) throw insertError;

      fpixel.event("Lead", {
        content_name: "Website Application",
        status: "Verified",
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
    <main className="min-h-screen bg-slate-50 font-sans relative flex flex-col justify-between">
      <Navbar />
      
      {/* প্যাডিং কমানো হয়েছে মোবাইলের জন্য (pt-24) */}
      <section className="pt-24 pb-8 px-4 md:pt-40 md:pb-20 relative overflow-hidden flex-grow flex items-center justify-center">
        
        {/* ব্যাকগ্রাউন্ড ডেকোরেশন */}
        <div className="absolute top-0 left-0 w-full h-full pointer-events-none -z-10 overflow-hidden">
            <div className="absolute top-10 -right-10 w-48 h-48 md:w-72 md:h-72 bg-blue-100 rounded-full blur-3xl opacity-40"></div>
            <div className="absolute bottom-0 -left-10 w-48 h-48 md:w-64 md:h-64 bg-indigo-100 rounded-full blur-3xl opacity-40"></div>
        </div>

        <div className="w-full max-w-lg mx-auto relative z-10">
          <div className="bg-white rounded-2xl md:rounded-3xl shadow-xl shadow-slate-200/60 border border-slate-100 overflow-hidden">
            
            {/* হেডার সেকশন */}
            <div className="bg-gradient-to-br from-blue-600 to-indigo-700 p-6 md:p-10 text-center">
              <h1 className="text-xl md:text-3xl font-extrabold text-white mb-1 md:mb-2">
                {step === 1 ? "Apply Now" : "Check Your Phone"}
              </h1>
              <p className="text-blue-100/90 text-xs md:text-sm font-medium">
                {step === 1 ? "Complete the form to start your process" : `We sent a 4-digit code to ${formData.mobile}`}
              </p>
            </div>
            
            <div className="p-5 md:p-10">
              {step === 1 && (
                <form onSubmit={handleRequestOtp} className="space-y-4 md:space-y-5 animate-in fade-in duration-500">
                  <div className="space-y-1">
                    <label className="text-[10px] md:text-[11px] font-bold text-slate-400 uppercase tracking-widest ml-1">
                      Full Name <span className="text-red-500 ml-0.5">*</span>
                    </label>
                    <input 
                      required 
                      name="name" 
                      autoComplete="name"
                      value={formData.name}
                      onChange={handleInputChange}
                      type="text" 
                      // text-base prevents iOS zoom on focus
                      className="w-full px-4 py-3.5 md:px-5 md:py-4 rounded-xl md:rounded-2xl bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white outline-none transition-all placeholder-slate-400 text-slate-700 font-medium text-base" 
                      placeholder="e.g. Md. Rahim" 
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] md:text-[11px] font-bold text-slate-400 uppercase tracking-widest ml-1">
                      Mobile Number <span className="text-red-500 ml-0.5">*</span>
                    </label>
                    <input 
                      required 
                      name="mobile" 
                      autoComplete="tel"
                      inputMode="numeric" // Opens numeric keypad on mobile
                      value={formData.mobile}
                      onChange={handleInputChange}
                      type="tel" 
                      maxLength={11} 
                      className={`w-full px-4 py-3.5 md:px-5 md:py-4 rounded-xl md:rounded-2xl bg-slate-50 border outline-none transition-all font-mono font-bold tracking-wider text-base ${phoneError ? 'border-red-400 ring-2 ring-red-50 bg-white' : 'border-slate-200 focus:border-blue-500 focus:bg-white'}`} 
                      placeholder="017XXXXXXXX" 
                    />
                    {phoneError && (
                      <div className="flex items-start gap-2 text-red-600 text-xs font-semibold bg-red-50 p-3 rounded-lg border border-red-100 mt-2 leading-tight">
                        <svg className="w-4 h-4 shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" /></svg>
                        <span>{phoneError}</span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] md:text-[11px] font-bold text-slate-400 uppercase tracking-widest ml-1">
                      City / District <span className="text-red-500 ml-0.5">*</span>
                    </label>
                    <input 
                      required 
                      name="city" 
                      value={formData.city}
                      onChange={handleInputChange}
                      type="text" 
                      className="w-full px-4 py-3.5 md:px-5 md:py-4 rounded-xl md:rounded-2xl bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white outline-none transition-all placeholder-slate-400 text-slate-700 font-medium text-base" 
                      placeholder="e.g. Dhaka" 
                    />
                  </div>

                  <div className="pt-2 md:pt-4">
                    <button 
                      disabled={loading} 
                      type="submit" 
                      className="w-full bg-blue-600 text-white font-bold py-3.5 md:py-4 rounded-xl md:rounded-2xl hover:bg-blue-700 transition-all shadow-lg shadow-blue-200 active:scale-[0.98] disabled:bg-slate-300 text-sm md:text-base"
                    >
                      {loading ? "Sending SMS..." : "Next Step: Verify Mobile"}
                    </button>
                  </div>
                </form>
              )}

              {step === 2 && (
                <form onSubmit={handleVerifyAndSubmit} className="space-y-5 animate-in fade-in slide-in-from-right-8 duration-500">
                  <div className="text-center pb-2">
                     <p className="text-slate-500 text-sm">Enter the code from SMS.</p>
                  </div>

                  <div className="flex justify-center">
                    <input 
                      autoFocus
                      required 
                      name="otp" 
                      type="text" 
                      inputMode="numeric"
                      autoComplete="one-time-code" // Helps with auto-filling OTP from SMS
                      maxLength={4}
                      value={userOtp}
                      onChange={(e) => setUserOtp(e.target.value.replace(/[^0-9]/g, ''))}
                      className={`w-36 md:w-40 text-center text-3xl tracking-[0.5em] px-2 py-3 md:py-4 rounded-xl md:rounded-2xl bg-slate-50 border outline-none transition-all font-mono font-bold ${otpError ? 'border-red-400 ring-2 ring-red-50 bg-white text-red-600' : 'border-slate-200 focus:border-blue-500 focus:bg-white text-slate-700'}`} 
                      placeholder="••••" 
                    />
                  </div>
                  
                  {otpError && <p className="text-center text-red-500 text-xs md:text-sm font-bold bg-red-50 p-2 rounded-lg">{otpError}</p>}

                  <div className="pt-2 md:pt-4">
                    <button 
                      disabled={loading} 
                      type="submit" 
                      className="w-full bg-blue-600 text-white font-bold py-3.5 md:py-4 rounded-xl md:rounded-2xl hover:bg-blue-700 transition-all shadow-lg shadow-blue-200 active:scale-[0.98] disabled:bg-slate-300 text-sm md:text-base"
                    >
                      {loading ? "Verifying..." : "Verify & Submit"}
                    </button>
                  </div>

                  <button 
                    type="button"
                    onClick={() => setStep(1)}
                    className="w-full text-slate-400 hover:text-blue-600 text-xs font-bold uppercase tracking-wider py-2"
                  >
                    Change Number
                  </button>
                </form>
              )}

              <div className="flex items-center justify-center gap-1.5 pt-6 opacity-70">
                 <svg className="w-3.5 h-3.5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                 <p className="text-[10px] text-slate-500 font-bold uppercase tracking-tight">Secure & Verified</p>
              </div>
            </div>
          </div>
          
          <button onClick={() => router.back()} className="mt-6 md:mt-8 mx-auto flex items-center gap-2 text-slate-400 hover:text-blue-600 transition font-bold text-[10px] md:text-xs uppercase tracking-widest py-2 px-4">
             <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
             Return Home
          </button>
        </div>
      </section>

      <Footer />
    </main>
  );
}