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

export default function AgentRegisterPage() {
  const[submitted, setSubmitted] = useState(false);
  const[loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // States for dynamic dropdowns and files
  const [selectedDivision, setSelectedDivision] = useState("");
  const[districts, setDistricts] = useState<string[]>([]);
  
  const[photoFile, setPhotoFile] = useState<File | null>(null);
  const[nidFrontFile, setNidFrontFile] = useState<File | null>(null);
  const[nidBackFile, setNidBackFile] = useState<File | null>(null);
  const[tradeLicenseFile, setTradeLicenseFile] = useState<File | null>(null);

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
    
    const { error } = await supabase.storage.from('agent_docs').upload(fileName, file);
    if (error) throw error;

    const { data } = supabase.storage.from('agent_docs').getPublicUrl(fileName);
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
      let tradeLicenseUrl = "";

      if (photoFile) photoUrl = await uploadFileToSupabase(photoFile, 'photos');
      if (nidFrontFile) nidFrontUrl = await uploadFileToSupabase(nidFrontFile, 'nid_front');
      if (nidBackFile) nidBackUrl = await uploadFileToSupabase(nidBackFile, 'nid_back');
      if (tradeLicenseFile) tradeLicenseUrl = await uploadFileToSupabase(tradeLicenseFile, 'trade_license');

      // 2. Data Preparation
      const data = {
        full_name: fullName,
        agency_name: form.get("agency_name") as string,
        whatsapp_number: whatsappNumber,
        mobile_number: form.get("mobile_number") as string,
        age: form.get("age") as string,
        education: form.get("education") as string,
        nid_number: form.get("nid_number") as string,
        division: form.get("division") as string,
        district: form.get("district") as string,
        address: form.get("address") as string,
        photo_url: photoUrl,
        nid_front_url: nidFrontUrl,
        nid_back_url: nidBackUrl,
        trade_license_url: tradeLicenseUrl,
        status: "Pending"
      };

      // 3. Database Insert
      const { error } = await supabase.from('agent_list').insert([data]);
      if (error) throw error;

      // ==========================================
      // 🚀 4. AUTO WHATSAPP CONFIRMATION MESSAGE
      // ==========================================
      let cleanPhone = whatsappNumber.replace(/\D/g, "");
      if (cleanPhone.startsWith("01")) cleanPhone = "88" + cleanPhone;
      if (!cleanPhone.startsWith("+")) cleanPhone = "+" + cleanPhone;

      // 🎯 নতুন আপডেটেড মেসেজ (ইমোজি সহ)
      const agentMessage = `🎉 *অভিনন্দন ${fullName}! আপনার আবেদনটি আমরা সফলভাবে গ্রহণ করেছি।* 🤝\n\n*AL ISLAH INTERNATIONAL (RL-1628)*-এর 'অফিসিয়াল এজেন্ট' হিসেবে যুক্ত হওয়ার আগ্রহ প্রকাশের জন্য আপনাকে অসংখ্য ধন্যবাদ! 🚀\n\n📌 *পরবর্তী ধাপ:*\nআপনার দেওয়া তথ্যগুলো আমাদের ম্যানেজমেন্ট প্যানেল সতর্কতার সাথে যাচাই-বাছাই (Review) করছে। খুব শীঘ্রই আমাদের প্রতিনিধি আপনার সাথে বিস্তারিত আলোচনা করবেন এবং সব ঠিক থাকলে আপনার অ্যাকাউন্টটি Approve করা হবে। ✅\n\nঅ্যাকাউন্টটি অনুমোদিত হওয়ার পর আপনাকে আমাদের *অফিসিয়াল এজেন্ট WhatsApp গ্রুপে* অ্যাড করা হবে। 📢\n\nআমাদের সাথে আপনার ব্যবসায়িক পথচলা দীর্ঘ ও সফল হোক! 💼✨\n*- Management, AL ISLAH INT.*`;

      const instanceId = "instance165608";
      const token = "u5vg1nipbiuzwz34";

      if (cleanPhone.length >= 13) {
          fetch(`https://api.ultramsg.com/${instanceId}/messages/chat`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ 
                  token: token,
                  to: cleanPhone, 
                  body: agentMessage 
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
  // SUCCESS SCREEN
  // ============================================
  if (submitted) {
    return (
      <main className="bg-slate-50 min-h-screen font-sans flex flex-col justify-between">
        <Navbar />
        <div className="flex-grow flex items-center justify-center py-20 px-4 relative overflow-hidden">
            <div className="absolute top-[-10%] right-[-10%] w-[40%] h-[40%] bg-blue-200/40 rounded-full blur-[120px] pointer-events-none" />
            
            <div className="max-w-md w-full text-center py-12 px-6 md:px-8 bg-white rounded-[3rem] shadow-2xl shadow-blue-200/40 border border-blue-50 animate-in fade-in zoom-in duration-500 relative z-10">
                <div className="w-24 h-24 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center text-5xl mx-auto mb-6 shadow-inner border-4 border-blue-100">
                  ✓
                </div>
                <h2 className="text-2xl md:text-3xl font-black text-black mb-3">Application Submitted!</h2>
                <p className="text-slate-600 text-sm md:text-base mb-8 leading-relaxed font-bold">
                  Your agent profile has been securely uploaded. Please check your WhatsApp and join our official Agents group for the latest demands and updates.
                </p>
                
                <div className="flex flex-col gap-4">
                    <a 
                      href="https://chat.whatsapp.com/DhpMkA1IdOS4JDRDH03CUY?mode=gi_t" 
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-4 bg-[#25D366] text-white rounded-2xl font-black shadow-xl shadow-green-200 hover:bg-[#1DA851] transition-all active:scale-95 uppercase tracking-widest text-xs flex items-center justify-center gap-2"
                    >
                      <span className="text-lg">💬</span> Join Agent WhatsApp Group
                    </a>
                    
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
    <main className="bg-[#F4F7FB] min-h-screen font-sans">
      <Navbar />
      
      {/* Background Decor - Blue Theme for Agents */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute top-[-10%] right-[-5%] w-[40%] h-[40%] bg-blue-200/40 rounded-full blur-[120px]" />
        <div className="absolute bottom-[-10%] left-[-10%] w-[40%] h-[40%] bg-cyan-200/40 rounded-full blur-[120px]" />
      </div>

      <div className="relative z-10 pt-28 pb-20 px-4 md:px-6">
        <div className="max-w-4xl mx-auto">
          
          <div className="bg-white rounded-[2rem] md:rounded-[3rem] shadow-[0_20px_50px_rgba(0,0,0,0.05)] border border-slate-50 overflow-hidden transition-all">
            
            {/* Header */}
            <div className="relative px-6 py-10 md:p-14 text-center md:text-left flex flex-col md:flex-row items-center gap-6 bg-blue-50/50">
              <div className="w-20 h-20 md:w-24 md:h-24 bg-white rounded-[1.5rem] shadow-lg shadow-blue-200/30 flex items-center justify-center text-4xl md:text-5xl shrink-0">
                🤝
              </div>
              <div>
                  <span className="inline-block px-3 py-1 rounded-md text-[10px] font-black uppercase tracking-widest mb-3 text-blue-600 bg-white shadow-sm border border-blue-100">
                    Agent Registration
                  </span>
                  <h1 className="text-2xl md:text-4xl font-black text-black tracking-tight leading-tight">Apply as Official Agent</h1>
                  <p className="text-black font-bold text-sm md:text-base mt-2">Partner with us & earn smart commissions per file.</p>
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
                  <h3 className="text-sm font-black text-black uppercase tracking-widest mb-4 border-b pb-2 border-slate-200">1. Personal & Agency Details</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <FormField name="full_name" label="Full Name (As per NID)" placeholder="e.g. Md. Rahim" type="text" icon="👤" />
                    
                    {/* Agency Name (Optional) */}
                    <FormField name="agency_name" label="Agency / Office Name" placeholder="e.g. Rahim Travels" type="text" icon="🏢" optional />

                    <FormField name="age" label="Age" placeholder="e.g. 35" type="number" icon="📅" />
                    
                    <div className="space-y-1.5 group">
                        <label className="text-[10px] font-black text-black uppercase tracking-widest ml-1 transition-colors group-focus-within:text-blue-600">
                          Highest Education <span className="text-red-500 text-sm leading-none ml-0.5">*</span>
                        </label>
                        <div className="relative">
                            <span className="absolute left-5 top-1/2 -translate-y-1/2 text-lg opacity-50 grayscale">🎓</span>
                            <select required name="education" className="w-full pl-14 pr-6 py-4 bg-slate-50 border border-slate-200 rounded-xl focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-100 outline-none transition-all text-black font-bold text-sm md:text-base appearance-none">
                                <option value="">Select Education...</option>
                                <option value="Under SSC">Under SSC</option>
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
                        <label className="text-[10px] font-black text-black uppercase tracking-widest ml-1 transition-colors group-focus-within:text-blue-600">
                          Division <span className="text-red-500 text-sm leading-none ml-0.5">*</span>
                        </label>
                        <select required name="division" value={selectedDivision} onChange={handleDivisionChange} className="w-full px-5 py-4 bg-slate-50 border border-slate-200 rounded-xl focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-100 outline-none transition-all text-black font-bold text-sm md:text-base appearance-none">
                            <option value="">Select Division...</option>
                            {Object.keys(bdGeoData).map(div => <option key={div} value={div}>{div}</option>)}
                        </select>
                    </div>

                    <div className="space-y-1.5 group">
                        <label className="text-[10px] font-black text-black uppercase tracking-widest ml-1 transition-colors group-focus-within:text-blue-600">
                          District <span className="text-red-500 text-sm leading-none ml-0.5">*</span>
                        </label>
                        <select required name="district" disabled={!selectedDivision} className="w-full px-5 py-4 bg-slate-50 border border-slate-200 rounded-xl focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-100 outline-none transition-all text-black font-bold text-sm md:text-base appearance-none disabled:opacity-50 disabled:cursor-not-allowed">
                            <option value="">Select District...</option>
                            {districts.map(dist => <option key={dist} value={dist}>{dist}</option>)}
                        </select>
                    </div>

                    <div className="md:col-span-2">
                        <FormField name="address" label="Detailed Address" placeholder="e.g. Village/Street, Post Office, Upazila" type="text" icon="📍" optional />
                    </div>
                  </div>
              </div>

              {/* === Section 3: Documents Upload === */}
              <div className="mb-10">
                  <h3 className="text-sm font-black text-black uppercase tracking-widest mb-4 border-b pb-2 border-slate-200">3. Document Upload</h3>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      <FileUploadField label="Recent Photo" icon="📷" accept="image/*" file={photoFile} setFile={setPhotoFile} />
                      <FileUploadField label="NID (Front Side)" icon="🪪" accept="image/*" file={nidFrontFile} setFile={setNidFrontFile} />
                      <FileUploadField label="NID (Back Side)" icon="🪪" accept="image/*" file={nidBackFile} setFile={setNidBackFile} />
                      <FileUploadField label="Trade License" icon="📄" accept="image/*,.pdf" file={tradeLicenseFile} setFile={setTradeLicenseFile} optional />
                  </div>
              </div>

              {/* Submit Button */}
              <div className="mt-8 group">
                <button 
                  type="submit" 
                  disabled={loading}
                  className="w-full py-4 md:py-5 rounded-2xl text-white font-black text-sm md:text-base shadow-xl shadow-blue-200 flex items-center justify-center gap-3 transition-all active:scale-[0.98] bg-blue-600 hover:bg-blue-700 disabled:opacity-70 uppercase tracking-widest"
                >
                  {loading ? (
                    <><Loader2 className="w-6 h-6 animate-spin" /> Uploading Documents & Submitting...</>
                  ) : (
                    <>Submit Agent Application <span className="group-hover:translate-x-2 transition-transform">→</span></>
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

// === রি-ইউজেবল টেক্সট ইনপুট ===
function FormField({ name, label, placeholder, type, icon, optional }: any) {
  return (
    <div className="space-y-1.5 group">
      <label className="text-[10px] font-black text-black uppercase tracking-widest ml-1 transition-colors group-focus-within:text-blue-600">
        {label} {!optional && <span className="text-red-500 text-sm leading-none ml-0.5">*</span>}
        {optional && <span className="text-slate-400 font-medium normal-case ml-1">(Optional)</span>}
      </label>
      <div className="relative">
        <span className="absolute left-5 top-1/2 -translate-y-1/2 text-lg opacity-50 grayscale">{icon}</span>
        <input 
          required={!optional} 
          name={name}
          type={type} 
          placeholder={placeholder} 
          className="w-full pl-14 pr-6 py-4 bg-slate-50 border border-slate-200 rounded-xl focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-100 outline-none transition-all text-black font-bold text-sm md:text-base placeholder:text-slate-400 placeholder:font-medium"
        />
      </div>
    </div>
  );
}

// === ফাইল আপলোড ===
function FileUploadField({ label, icon, accept, file, setFile, optional }: any) {
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files && e.target.files.length > 0) {
          setFile(e.target.files[0]);
      }
  };

  return (
    <div className="space-y-1.5">
       <label className="text-[10px] font-black text-black uppercase tracking-widest ml-1 truncate block">
         {label} {!optional && <span className="text-red-500 text-sm leading-none ml-0.5">*</span>}
         {optional && <span className="text-slate-400 font-medium normal-case ml-1">(Optional)</span>}
       </label>
       <label className={`flex flex-col items-center justify-center p-5 border-2 border-dashed rounded-xl cursor-pointer transition-all text-center h-[120px] ${file ? 'border-blue-400 bg-blue-50' : 'border-slate-200 bg-slate-50 hover:bg-blue-50/50 hover:border-blue-300'}`}>
          <span className="text-2xl mb-2 grayscale">{icon}</span>
          <span className="text-[11px] font-black text-black truncate w-full px-2">
             {file ? <span className="text-blue-600">{file.name}</span> : "Tap to Upload"}
          </span>
          <input required={!optional} type="file" accept={accept} onChange={handleFileChange} className="hidden" />
       </label>
    </div>
  );
}