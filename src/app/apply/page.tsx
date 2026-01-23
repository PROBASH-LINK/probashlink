"use client";

import { useState, useEffect, Suspense } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import * as fpixel from "@/lib/fpixel";
import { sendSmsOTP } from "@/app/actions";

// ১. Navbar এবং Footer ডাইনামিক ইম্পোর্ট (পারফরম্যান্স বুস্টের জন্য)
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
    // ২. স্টাফ লিস্ট ফেচিং (ব্যাকগ্রাউন্ডে চলবে)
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
    
    const { mobile } = formData;
    const phoneRegex = /^[0-9]{11}$/;

    if (!phoneRegex.test(mobile)) {
      setPhoneError("Please enter a valid 11-digit mobile number.");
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
        setPhoneError("This Mobile number is already registered. A representative will contact you shortly.");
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
      setOtpError("Invalid Code. Please check the SMS on your phone.");
      setLoading(false);
      return;
    }

    try {
      let assignedUser = "admin";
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
    <main className="min-h-screen bg-slate-50 font-sans relative">
      <Navbar />
      
      <section className="pt-28 pb-12 px-4 md:pt-40 md:pb-20 relative overflow-hidden">
        {/* Background Decorations - Optimized with pointer-events-none */}
        <div className="absolute top-0 left-0 w-full h-full pointer-events-none -z-10">
            <div className="absolute top-10 right-0 w-72 h-72 bg-blue-100 rounded-full blur-3xl opacity-40"></div>
            <div className="absolute bottom-0 left-0 w-64 h-64 bg-indigo-100 rounded-full blur-3xl opacity-40"></div>
        </div>

        <div className="max-w-xl mx-auto relative z-10">
          <div className="bg-white rounded-3xl shadow-xl shadow-slate-200/60 border border-slate-100 overflow-hidden">
            
            <div className="bg-gradient-to-br from-blue-600 to-indigo-700 p-8 md:p-10 text-center">
              <h1 className="text-2xl md:text-3xl font-extrabold text-white mb-2">
                {step === 1 ? "Apply Now" : "Check Your Phone"}
              </h1>
              <p className="text-blue-100/90 text-sm font-medium">
                {step === 1 ? "Complete the form to start your process" : `We sent a 4-digit code to ${formData.mobile}`}
              </p>
            </div>
            
            <div className="p-6 md:p-10">
              {step === 1 && (
                <form onSubmit={handleRequestOtp} className="space-y-5 animate-in fade-in duration-500">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-400 uppercase tracking-widest ml-1">
                      Full Name <span className="text-red-500 ml-0.5 text-sm">*</span>
                    </label>
                    <input 
                      required 
                      name="name" 
                      value={formData.name}
                      onChange={handleInputChange}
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
                      value={formData.mobile}
                      onChange={handleInputChange}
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
                      value={formData.city}
                      onChange={handleInputChange}
                      type="text" 
                      className="w-full px-5 py-4 rounded-2xl bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white outline-none transition-all placeholder-slate-400 text-slate-700 font-medium" 
                      placeholder="e.g. Dhaka" 
                    />
                  </div>

                  <div className="pt-4">
                    <button 
                      disabled={loading} 
                      type="submit" 
                      className="w-full bg-blue-600 text-white font-bold py-4 rounded-2xl hover:bg-blue-700 transition-all shadow-lg shadow-blue-200 active:scale-[0.98] disabled:bg-slate-300"
                    >
                      {loading ? "Sending SMS..." : "Next Step: Verify Mobile"}
                    </button>
                  </div>
                </form>
              )}

              {step === 2 && (
                <form onSubmit={handleVerifyAndSubmit} className="space-y-5 animate-in fade-in slide-in-from-right-8 duration-500">
                  <div className="text-center pb-4">
                     <p className="text-slate-500 text-sm">Enter the 4-digit code sent to your <span className="font-bold text-slate-800">Mobile Number</span>.</p>
                  </div>

                  <div className="flex justify-center">
                    <input 
                      autoFocus
                      required 
                      name="otp" 
                      type="text" 
                      maxLength={4}
                      value={userOtp}
                      onChange={(e) => setUserOtp(e.target.value.replace(/[^0-9]/g, ''))}
                      className={`w-40 text-center text-3xl tracking-[0.5em] px-2 py-4 rounded-2xl bg-slate-50 border outline-none transition-all font-mono font-bold ${otpError ? 'border-red-400 ring-4 ring-red-50 bg-white text-red-600' : 'border-slate-200 focus:border-blue-500 focus:bg-white text-slate-700'}`} 
                      placeholder="XXXX" 
                    />
                  </div>
                  
                  {otpError && <p className="text-center text-red-500 text-sm font-bold">{otpError}</p>}

                  <div className="pt-4">
                    <button 
                      disabled={loading} 
                      type="submit" 
                      className="w-full bg-blue-600 text-white font-bold py-4 rounded-2xl hover:bg-blue-700 transition-all shadow-lg shadow-blue-200 active:scale-[0.98] disabled:bg-slate-300"
                    >
                      {loading ? "Verifying..." : "Verify & Submit Application"}
                    </button>
                  </div>

                  <button 
                    type="button"
                    onClick={() => setStep(1)}
                    className="w-full text-slate-400 hover:text-blue-600 text-xs font-bold uppercase tracking-wider py-2"
                  >
                    Change Number or Details
                  </button>
                </form>
              )}

              <div className="flex items-center justify-center gap-2 pt-6">
                 <svg className="w-4 h-4 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                 <p className="text-[10px] text-slate-400 font-bold uppercase tracking-tight">Secure Mobile Verification</p>
              </div>
            </div>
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