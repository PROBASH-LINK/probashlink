"use client";

import { useState } from "react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { Loader2 } from "lucide-react";

// === বাংলাদেশ এর ডিভিশন ও জেলা লিস্ট ===
const bdGeoData: Record<string, string[]> = {
  "Dhaka":["Dhaka", "Faridpur", "Gazipur", "Gopalganj", "Kishoreganj", "Madaripur", "Manikganj", "Munshiganj", "Narayanganj", "Narsingdi", "Rajbari", "Shariatpur", "Tangail"],
  "Chattogram":["Bandarban", "Brahmanbaria", "Chandpur", "Chattogram", "Cumilla", "Cox's Bazar", "Feni", "Khagrachhari", "Lakshmipur", "Noakhali", "Rangamati"],
  "Rajshahi":["Bogura", "Joypurhat", "Naogaon", "Natore", "Chapainawabganj", "Pabna", "Rajshahi", "Sirajganj"],
  "Khulna":["Bagerhat", "Chuadanga", "Jashore", "Jhenaidah", "Khulna", "Kushtia", "Magura", "Meherpur", "Narail", "Satkhira"],
  "Barishal":["Barguna", "Barishal", "Bhola", "Jhalokati", "Patuakhali", "Pirojpur"],
  "Sylhet":["Habiganj", "Moulvibazar", "Sunamganj", "Sylhet"],
  "Rangpur":["Dinajpur", "Gaibandha", "Kurigram", "Lalmonirhat", "Nilphamari", "Panchagarh", "Rangpur", "Thakurgaon"],
  "Mymensingh":["Jamalpur", "Mymensingh", "Netrokona", "Sherpur"]
};

export default function RemoteStaffRegisterPage() {
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // States for dynamic dropdowns and files
  const[selectedDivision, setSelectedDivision] = useState("");
  const [districts, setDistricts] = useState<string[]>([]);
  
  const[photoFile, setPhotoFile] = useState<File | null>(null);
  const[nidFrontFile, setNidFrontFile] = useState<File | null>(null);
  const[nidBackFile, setNidBackFile] = useState<File | null>(null);

  // ডিভিশন চেঞ্জ হ্যান্ডলার
  const handleDivisionChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const div = e.target.value;
    setSelectedDivision(div);
    setDistricts(bdGeoData[div] ||[]);
  };

  // ফাইল আপলোড ফাংশন
  const uploadFileToSupabase = async (file: File, folder: string) => {
    const fileExt = file.name.split('.').pop();
    const fileName = `${folder}_${Date.now()}.${fileExt}`;
    
    const { error } = await supabase.storage.from('remote_docs').upload(fileName, file);
    if (error) throw error;

    const { data } = supabase.storage.from('remote_docs').getPublicUrl(fileName);
    return data.publicUrl;
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg("");

    const form = new FormData(e.currentTarget);
    const fullName = form.get("full_name") as string;
    const whatsappNumber = form.get("whatsapp_number") as string;
    
    try {
      // 1. Files Upload
      let photoUrl = "";
      let nidFrontUrl = "";
      let nidBackUrl = "";

      if (photoFile) photoUrl = await uploadFileToSupabase(photoFile, 'photos');
      if (nidFrontFile) nidFrontUrl = await uploadFileToSupabase(nidFrontFile, 'nid_front');
      if (nidBackFile) nidBackUrl = await uploadFileToSupabase(nidBackFile, 'nid_back');

      // 2. Data Preparation
      const data = {
        full_name: fullName,
        whatsapp_number: whatsappNumber,
        mobile_number: form.get("mobile_number") as string,
        age: form.get("age") as string,
        education: form.get("education") as string,
        nid_number: form.get("nid_number") as string,
        division: form.get("division") as string,
        district: form.get("district") as string,
        photo_url: photoUrl,
        nid_front_url: nidFrontUrl,
        nid_back_url: nidBackUrl,
        status: "Pending"
      };

      // 3. Database Insert
      const { error } = await supabase.from('remote_staff_list').insert([data]);
      if (error) throw error;

      // ==========================================
      // 🚀 4. AUTO WHATSAPP CONFIRMATION MESSAGE
      // ==========================================
      let cleanPhone = whatsappNumber.replace(/\D/g, "");
      if (cleanPhone.startsWith("01")) cleanPhone = "88" + cleanPhone;
      if (!cleanPhone.startsWith("+")) cleanPhone = "+" + cleanPhone;

      // 🎯 আপডেটেড মেসেজ টেমপ্লেট
      const customerMessage = `🎉 *অভিনন্দন ${fullName}! আপনার আবেদনটি সফলভাবে জমা হয়েছে。*\n*AL ISLAH INTERNATIONAL (RL-1628)*-এর 'রিমোট স্টাফ' রিক্রুটমেন্ট প্রক্রিয়ায় অংশগ্রহণ করার জন্য আপনাকে ধন্যবাদ! 🚀\n\n🎯 *আপনার মূল কাজ কী হবে? (Job Responsibilities)*\nঅনেকের মনেই প্রশ্ন থাকে— আসলে আমাদের কাজটা কী? 🤷‍♂️ \nউত্তর হলো: আপনার কাজ খুবই সিম্পল এবং *সম্পূর্ণ স্মার্টফোন-ভিত্তিক!* 📱✨\n\nনিচে কাজের ৩টি সহজ ধাপ দেওয়া হলো:\n\n📲 *১. অটোমেটিক কাস্টমার পাওয়া:*\nআপনাকে নিজে থেকে কোনো কাস্টমার খুঁজতে হবে না! আমাদের সোশ্যাল মিডিয়া অ্যাড থেকে যারা বিদেশ যেতে আগ্রহী, তাদের নাম ও ফোন নম্বর স্বয়ংক্রিয়ভাবে আপনার ডিজিটাল ড্যাশবোর্ডে চলে আসবে। \n\n📞 *২. কাস্টমারকে কল ও গাইড করা:*\nড্যাশবোর্ডে আসা কাস্টমারদের কল দিয়ে আমাদের ভিসা প্রসেস সম্পর্কে বিস্তারিত বোঝানো, সঠিক গাইডলাইন দেওয়া এবং কনভিন্স করাই হবে আপনার প্রধান কাজ。\n\n🏢 *৩. অফিসে আমন্ত্রণ (আপনার ফাইনাল কাজ):*\nকাস্টমারকে ভালোভাবে বুঝিয়ে আমাদের হেড অফিসে ইন্টারভিউ বা কথা বলার জন্য পাঠানোই আপনার মূল লক্ষ্য। *কাস্টমার অফিসে উপস্থিত হলেই আপনার কাজ শেষ!* 🤝 এরপরের বাকি সব ভিসা ও মেডিকেল প্রসেসিং হেড অফিসের স্টাফরাই কমপ্লিট করবে।\n\n💡 *অর্থাৎ, ঘরে বসে শুধু স্মার্টফোনে কথা বলেই আপনি নিশ্চিত করতে পারেন আপনার স্মার্ট ইনকাম!* 💸\n\n📌 *পরবর্তী ধাপ ও কাজের আপডেট:*\nআমাদের রিমোট টিমের আনুষ্ঠানিক কার্যক্রম শুরু হবে আগামী *১ এপ্রিল, ২০২৬* থেকে।\n\n📅 *যাচাই-বাছাই ও ফ্রি ট্রেনিং সেশন:*\n১ এপ্রিল থেকে ৭ এপ্রিল পর্যন্ত আপনাদের জন্য একটি বিশেষ অরিয়েন্টেশন ও ট্রেনিং পিরিয়ড চলবে। এই ৭ দিন প্রতিদিন ১ ঘণ্টা করে অনলাইন লাইভ সেশন (Google Meet/Zoom) নেওয়া হবে, যেখানে কাজের ধরন, ইনকাম স্ট্রাকচার এবং ড্যাশবোর্ড ব্যবহারের সম্পূর্ণ গাইডলাইন দেওয়া হবে।\n\n👇 *এখন আপনার প্রথম কাজ কী?*\nআমাদের সকল লাইভ ক্লাসের লিংক, কাজের আপডেট এবং গুরুত্বপূর্ণ নোটিশ পেতে এখনই আমাদের অফিশিয়াল WhatsApp গ্রুপে জয়েন করুন:\n🔗 *গ্রুপ লিংক:* https://chat.whatsapp.com/Bq622m94d07Fs5IUuKTKFY?mode=gi_t\n*(বিঃদ্রঃ গ্রুপে জয়েন না করলে আপনি ট্রেনিং লিংক বা কাজের সুযোগ পাবেন না।)*\n\n🤝 *রেফার করুন আপনার বন্ধুদেরও!*\nআপনি চাইলে আপনার পরিচিত, দক্ষ ও আগ্রহী বন্ধুদেরও আমাদের এই রিমোট টিমে যুক্ত হওয়ার সুযোগ করে দিতে পারেন। আবেদন করার লিংকটি তাদের সাথে শেয়ার করুন:\n🌐 https://alislahint.com/remote/register\n\nনতুন ক্যারিয়ারের এই যাত্রায় আপনার জন্য অনেক শুভকামনা! 💼✨\n*- HR Department, AL ISLAH INT.*`;

      // API Credentials
      const instanceId = "instance165608";
      const token = "u5vg1nipbiuzwz34";

      // API Call
      if (cleanPhone.length >= 13) {
          fetch(`https://api.ultramsg.com/${instanceId}/messages/chat`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ 
                  token: token,
                  to: cleanPhone, 
                  body: customerMessage 
              })
          }).catch(err => console.error("Welcome WA Notification Error:", err));
      }

      setSubmitted(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      setErrorMsg("Error: " + (err.message || "Failed to submit application."));
    } finally {
      setLoading(false);
    }
  };

  // ============================================
  // SUCCESS SCREEN (WITH WHATSAPP GROUP LINK)
  // ============================================
  if (submitted) {
    return (
      <main className="bg-slate-50 min-h-screen font-sans flex flex-col justify-between">
        <Navbar />
        <div className="flex-grow flex items-center justify-center py-20 px-4 relative overflow-hidden">
            {/* Success BG Decor */}
            <div className="absolute top-[-10%] right-[-10%] w-[40%] h-[40%] bg-green-200/40 rounded-full blur-[120px] pointer-events-none" />
            
            <div className="max-w-md w-full text-center py-12 px-6 md:px-8 bg-white rounded-[3rem] shadow-2xl shadow-green-200/40 border border-green-50 animate-in fade-in zoom-in duration-500 relative z-10">
                <div className="w-24 h-24 bg-green-50 text-[#25D366] rounded-full flex items-center justify-center text-5xl mx-auto mb-6 shadow-inner border-4 border-green-100">
                  ✓
                </div>
                <h2 className="text-2xl md:text-3xl font-black text-black mb-3">Application Submitted!</h2>
                <p className="text-slate-600 text-sm md:text-base mb-8 leading-relaxed font-bold">
                  Your profile has been securely uploaded. Please check your WhatsApp and join our official group for next steps and training updates.
                </p>
                
                <div className="flex flex-col gap-4">
                    {/* WhatsApp Group Link */}
                    <a 
                      href="https://chat.whatsapp.com/Bq622m94d07Fs5IUuKTKFY?mode=gi_t" 
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-4 bg-[#25D366] text-white rounded-2xl font-black shadow-xl shadow-green-200 hover:bg-[#1DA851] transition-all active:scale-95 uppercase tracking-widest text-xs flex items-center justify-center gap-2"
                    >
                      <span className="text-lg">💬</span> Join WhatsApp Group
                    </a>
                    
                    {/* Return Home Link */}
                    <Link 
                      href="/" 
                      className="w-full py-4 bg-slate-100 text-slate-500 hover:text-slate-700 rounded-2xl font-bold hover:bg-slate-200 transition-all active:scale-95 uppercase tracking-widest text-xs"
                    >
                      Return to Home
                    </Link>
                </div>
            </div>
        </div>
        <Footer />
      </main>
    );
  }

  // ============================================
  // REGISTRATION FORM SCREEN
  // ============================================
  return (
    <main className="bg-[#F8F9FD] min-h-screen font-sans">
      <Navbar />
      
      {/* Background Decor */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute top-[-10%] right-[-5%] w-[40%] h-[40%] bg-purple-200/40 rounded-full blur-[120px]" />
        <div className="absolute bottom-[-10%] left-[-10%] w-[40%] h-[40%] bg-indigo-200/40 rounded-full blur-[120px]" />
      </div>

      <div className="relative z-10 pt-28 pb-20 px-4 md:px-6">
        <div className="max-w-4xl mx-auto">
          
          <div className="bg-white rounded-[2rem] md:rounded-[3rem] shadow-[0_20px_50px_rgba(0,0,0,0.05)] border border-slate-50 overflow-hidden transition-all">
            
            {/* Header */}
            <div className="relative px-6 py-10 md:p-14 text-center md:text-left flex flex-col md:flex-row items-center gap-6 bg-purple-50/50">
              <div className="w-20 h-20 md:w-24 md:h-24 bg-white rounded-[1.5rem] shadow-lg shadow-purple-200/30 flex items-center justify-center text-4xl md:text-5xl shrink-0">
                💻
              </div>
              <div>
                  <span className="inline-block px-3 py-1 rounded-md text-[10px] font-black uppercase tracking-widest mb-3 text-purple-600 bg-white shadow-sm border border-purple-100">
                    Registration Form
                  </span>
                  <h1 className="text-2xl md:text-4xl font-black text-black tracking-tight leading-tight">Apply for Remote Staff</h1>
                  <p className="text-black font-bold text-sm md:text-base mt-2">Work from home, earn commission per file.</p>
              </div>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="p-6 md:p-12">
              
              {errorMsg && (
                <div className="mb-8 p-4 bg-red-50 text-red-600 font-bold rounded-xl border border-red-100 text-sm text-center animate-in shake">
                  {errorMsg}
                </div>
              )}

              {/* === Section 1: Basic Info === */}
              <div className="mb-8">
                  <h3 className="text-sm font-black text-black uppercase tracking-widest mb-4 border-b pb-2 border-slate-200">1. Personal Details</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <FormField name="full_name" label="Full Name (As per NID)" placeholder="e.g. Md. Rahim" type="text" icon="👤" />
                    <FormField name="age" label="Age" placeholder="e.g. 25" type="number" icon="📅" />
                    
                    <div className="space-y-1.5 group">
                        <label className="text-[10px] font-black text-black uppercase tracking-widest ml-1 transition-colors group-focus-within:text-purple-600">
                          Highest Education <span className="text-red-500 text-sm leading-none ml-0.5">*</span>
                        </label>
                        <div className="relative">
                            <span className="absolute left-5 top-1/2 -translate-y-1/2 text-lg opacity-50 grayscale">🎓</span>
                            <select required name="education" className="w-full pl-14 pr-6 py-4 bg-slate-50 border border-slate-200 rounded-xl focus:border-purple-400 focus:bg-white focus:ring-4 focus:ring-purple-100 outline-none transition-all text-black font-bold text-sm md:text-base appearance-none">
                                <option value="">Select Education...</option>
                                <option value="SSC">SSC / Equivalent</option>
                                <option value="HSC">HSC / Equivalent</option>
                                <option value="Diploma">Diploma</option>
                                <option value="Bachelor">Bachelor (Honors/Pass)</option>
                                <option value="Masters">Masters</option>
                            </select>
                        </div>
                    </div>

                    <FormField name="nid_number" label="NID Number (Smart Card)" placeholder="19XXXXXXXXXX" type="number" icon="🆔" />
                  </div>
              </div>

              {/* === Section 2: Contact & Location === */}
              <div className="mb-8">
                  <h3 className="text-sm font-black text-black uppercase tracking-widest mb-4 border-b pb-2 border-slate-200">2. Contact & Address</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <FormField name="whatsapp_number" label="WhatsApp Number" placeholder="017XXXXXXXX" type="tel" icon="💬" />
                    <FormField name="mobile_number" label="Alternative Mobile" placeholder="018XXXXXXXX" type="tel" icon="📞" />
                    
                    <div className="space-y-1.5 group">
                        <label className="text-[10px] font-black text-black uppercase tracking-widest ml-1 transition-colors group-focus-within:text-purple-600">
                          Division <span className="text-red-500 text-sm leading-none ml-0.5">*</span>
                        </label>
                        <select required name="division" value={selectedDivision} onChange={handleDivisionChange} className="w-full px-5 py-4 bg-slate-50 border border-slate-200 rounded-xl focus:border-purple-400 focus:bg-white focus:ring-4 focus:ring-purple-100 outline-none transition-all text-black font-bold text-sm md:text-base appearance-none">
                            <option value="">Select Division...</option>
                            {Object.keys(bdGeoData).map(div => <option key={div} value={div}>{div}</option>)}
                        </select>
                    </div>

                    <div className="space-y-1.5 group">
                        <label className="text-[10px] font-black text-black uppercase tracking-widest ml-1 transition-colors group-focus-within:text-purple-600">
                          District <span className="text-red-500 text-sm leading-none ml-0.5">*</span>
                        </label>
                        <select required name="district" disabled={!selectedDivision} className="w-full px-5 py-4 bg-slate-50 border border-slate-200 rounded-xl focus:border-purple-400 focus:bg-white focus:ring-4 focus:ring-purple-100 outline-none transition-all text-black font-bold text-sm md:text-base appearance-none disabled:opacity-50 disabled:cursor-not-allowed">
                            <option value="">Select District...</option>
                            {districts.map(dist => <option key={dist} value={dist}>{dist}</option>)}
                        </select>
                    </div>
                  </div>
              </div>

              {/* === Section 3: Documents Upload === */}
              <div className="mb-10">
                  <h3 className="text-sm font-black text-black uppercase tracking-widest mb-4 border-b pb-2 border-slate-200">3. Document Upload</h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <FileUploadField label="Recent Photo" icon="📷" accept="image/*" file={photoFile} setFile={setPhotoFile} />
                      <FileUploadField label="NID (Front Side)" icon="🪪" accept="image/*" file={nidFrontFile} setFile={setNidFrontFile} />
                      <FileUploadField label="NID (Back Side)" icon="🪪" accept="image/*" file={nidBackFile} setFile={setNidBackFile} />
                  </div>
              </div>

              {/* Submit Button */}
              <div className="mt-8 group">
                <button 
                  type="submit" 
                  disabled={loading}
                  className="w-full py-4 md:py-5 rounded-2xl text-white font-black text-sm md:text-base shadow-xl shadow-purple-200 flex items-center justify-center gap-3 transition-all active:scale-[0.98] bg-purple-600 hover:bg-purple-700 disabled:opacity-70 uppercase tracking-widest"
                >
                  {loading ? (
                    <><Loader2 className="w-6 h-6 animate-spin" /> Uploading Documents & Submitting...</>
                  ) : (
                    <>Submit Application <span className="group-hover:translate-x-2 transition-transform">→</span></>
                  )}
                </button>
              </div>
            </form>

          </div>
        </div>
      </div>
      <Footer />
    </main>
  );
}

// === রি-ইউজেবল টেক্সট/নাম্বার ইনপুট কম্পোনেন্ট ===
function FormField({ name, label, placeholder, type, icon }: any) {
  return (
    <div className="space-y-1.5 group">
      <label className="text-[10px] font-black text-black uppercase tracking-widest ml-1 transition-colors group-focus-within:text-purple-600">
        {label} <span className="text-red-500 text-sm leading-none ml-0.5">*</span>
      </label>
      <div className="relative">
        <span className="absolute left-5 top-1/2 -translate-y-1/2 text-lg opacity-50 grayscale">{icon}</span>
        <input 
          required 
          name={name}
          type={type} 
          placeholder={placeholder} 
          className="w-full pl-14 pr-6 py-4 bg-slate-50 border border-slate-200 rounded-xl focus:border-purple-400 focus:bg-white focus:ring-4 focus:ring-purple-100 outline-none transition-all text-black font-bold text-sm md:text-base placeholder:text-slate-400 placeholder:font-medium"
        />
      </div>
    </div>
  );
}

// === রি-ইউজেবল ফাইল আপলোড কম্পোনেন্ট ===
function FileUploadField({ label, icon, accept, file, setFile }: any) {
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files && e.target.files.length > 0) {
          setFile(e.target.files[0]);
      }
  };

  return (
    <div className="space-y-1.5">
       <label className="text-[10px] font-black text-black uppercase tracking-widest ml-1">
         {label} <span className="text-red-500 text-sm leading-none ml-0.5">*</span>
       </label>
       <label className={`flex flex-col items-center justify-center p-5 border-2 border-dashed rounded-xl cursor-pointer transition-all text-center ${file ? 'border-purple-400 bg-purple-50' : 'border-slate-200 bg-slate-50 hover:bg-purple-50/50 hover:border-purple-300'}`}>
          <span className="text-2xl mb-2 grayscale">{icon}</span>
          <span className="text-[11px] font-black text-black truncate w-full px-2">
             {file ? <span className="text-purple-600">{file.name}</span> : "Tap to Upload"}
          </span>
          <input required type="file" accept={accept} onChange={handleFileChange} className="hidden" />
       </label>
    </div>
  );
}