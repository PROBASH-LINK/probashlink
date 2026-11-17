"use client";

import { useState } from "react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Link from "next/link";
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

  // The historical agent_list store is absent in production. Never upload NID
  // files anonymously while there is no authorized application to bind them to.
  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg("নতুন এজেন্ট আবেদন আপাতত বন্ধ। অনুগ্রহ করে অফিসে যোগাযোগ করুন। কোনো নথি আপলোড করা হয়নি।");
  };

  // ============================================
  // SUCCESS SCREEN
  // ============================================
  if (submitted) {
    return (
      <main className="bg-surface-slate-50 min-h-screen font-sans flex flex-col justify-between">
        <Navbar />
        <div className="flex-grow flex items-center justify-center py-20 px-4 relative overflow-hidden">
            <div className="absolute top-[-10%] right-[-10%] w-[40%] h-[40%] bg-surface-blue-200/40 rounded-full blur-[120px] pointer-events-none" />

            <div className="max-w-md w-full text-center py-12 px-6 md:px-8 bg-surface-white rounded-[3rem] shadow-2xl shadow-line-blue-200/40 border border-line-blue-50 animate-in fade-in zoom-in duration-500 relative z-10">
                <div className="w-24 h-24 bg-surface-blue-50 text-ink-blue-700 rounded-full flex items-center justify-center text-5xl mx-auto mb-6 shadow-inner border-4 border-line-blue-100">
                  ✓
                </div>
                <h2 className="text-2xl md:text-3xl font-black text-ink-black mb-3">Application Submitted!</h2>
                <p className="text-ink-slate-600 text-sm md:text-base mb-8 leading-relaxed font-bold">
                  Your agent application has been received and is awaiting review. You can join our official Agents group for the latest demands and updates.
                </p>

                <div className="flex flex-col gap-4">
                    <a
                      href="https://chat.whatsapp.com/DhpMkA1IdOS4JDRDH03CUY?mode=gi_t"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-4 bg-[#087f5b] text-white rounded-2xl font-black shadow-xl shadow-line-green-200 hover:bg-[#075E54] transition-all active:scale-95 uppercase tracking-widest text-xs flex items-center justify-center gap-2"
                    >
                      <span className="text-lg">💬</span> Join Agent WhatsApp Group
                    </a>

                    <Link
                      href="/"
                      className="w-full py-4 bg-surface-slate-100 text-ink-slate-500 hover:text-ink-slate-700 rounded-2xl font-bold hover:bg-surface-slate-200 transition-all active:scale-95 uppercase tracking-widest text-xs"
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
    <main className="bg-surface-f4f7fb min-h-screen font-sans">
      <Navbar />

      {/* Background Decor - Blue Theme for Agents */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute top-[-10%] right-[-5%] w-[40%] h-[40%] bg-surface-blue-200/40 rounded-full blur-[120px]" />
        <div className="absolute bottom-[-10%] left-[-10%] w-[40%] h-[40%] bg-surface-cyan-200/40 rounded-full blur-[120px]" />
      </div>

      <div className="relative z-10 pt-28 pb-20 px-4 md:px-6">
        <div className="max-w-4xl mx-auto">

          <div className="bg-surface-white rounded-[2rem] md:rounded-[3rem] shadow-[0_20px_50px_rgba(0,0,0,0.05)] border border-line-slate-50 overflow-hidden transition-all">

            {/* Header */}
            <div className="relative px-6 py-10 md:p-14 text-center md:text-left flex flex-col md:flex-row items-center gap-6 bg-surface-blue-50/50">
              <div className="w-20 h-20 md:w-24 md:h-24 bg-surface-white rounded-[1.5rem] shadow-lg shadow-line-blue-200/30 flex items-center justify-center text-4xl md:text-5xl shrink-0">
                🤝
              </div>
              <div>
                  <span className="inline-block px-3 py-1 rounded-md text-xs print:text-[10px] font-black uppercase tracking-widest mb-3 text-ink-blue-700 bg-surface-white shadow-sm border border-line-blue-100">
                    Agent Registration
                  </span>
                  <h1 className="text-2xl md:text-4xl font-black text-ink-black tracking-tight leading-tight">Apply as Official Agent</h1>
                  <p className="text-ink-black font-bold text-sm md:text-base mt-2">Partner with us & earn smart commissions per file.</p>
              </div>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="p-6 md:p-12">
              <p role="status" className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">নতুন এজেন্ট আবেদন আপাতত বন্ধ। আবেদন করতে অফিসে যোগাযোগ করুন। এখানে কোনো পরিচয়পত্র বা ব্যক্তিগত নথি আপলোড হবে না।</p>

              {errorMsg && (
                <div className="mb-8 p-4 bg-surface-red-50 text-ink-red-700 font-bold rounded-xl border border-line-red-100 text-sm text-center animate-in shake">
                  {errorMsg}
                </div>
              )}

              {/* === Section 1: Basic Info === */}
              <div className="mb-8">
                  <h3 className="text-sm font-black text-ink-black uppercase tracking-widest mb-4 border-b pb-2 border-line-slate-200">1. Personal & Agency Details</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <FormField name="full_name" label="Full Name (As per NID)" placeholder="e.g. Md. Rahim" type="text" icon="👤" />

                    {/* Agency Name (Optional) */}
                    <FormField name="agency_name" label="Agency / Office Name" placeholder="e.g. Rahim Travels" type="text" icon="🏢" optional />

                    <FormField name="age" label="Age" placeholder="e.g. 35" type="number" icon="📅" />

                    <div className="space-y-1.5 group">
                        <label className="text-xs print:text-[10px] font-black text-ink-black uppercase tracking-widest ml-1 transition-colors group-focus-within:text-ink-blue-600">
                          Highest Education <span className="text-ink-red-700 text-sm leading-none ml-0.5">*</span>
                        </label>
                        <div className="relative">
                            <span className="absolute left-5 top-1/2 -translate-y-1/2 text-lg opacity-50 grayscale">🎓</span>
                            <select required name="education" className="w-full pl-14 pr-6 py-4 bg-surface-slate-50 border border-line-slate-200 rounded-xl focus:border-blue-400 focus:bg-surface-white focus:ring-4 focus:ring-line-blue-100 outline-none transition-all text-ink-black font-bold text-sm md:text-base appearance-none">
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
                  <h3 className="text-sm font-black text-ink-black uppercase tracking-widest mb-4 border-b pb-2 border-line-slate-200">2. Contact & Address</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <FormField name="whatsapp_number" label="WhatsApp Number" placeholder="017XXXXXXXX" type="tel" icon="💬" />
                    <FormField name="mobile_number" label="Alternative Mobile" placeholder="018XXXXXXXX" type="tel" icon="📞" />

                    <div className="space-y-1.5 group">
                        <label className="text-xs print:text-[10px] font-black text-ink-black uppercase tracking-widest ml-1 transition-colors group-focus-within:text-ink-blue-600">
                          Division <span className="text-ink-red-700 text-sm leading-none ml-0.5">*</span>
                        </label>
                        <select required name="division" value={selectedDivision} onChange={handleDivisionChange} className="w-full px-5 py-4 bg-surface-slate-50 border border-line-slate-200 rounded-xl focus:border-blue-400 focus:bg-surface-white focus:ring-4 focus:ring-line-blue-100 outline-none transition-all text-ink-black font-bold text-sm md:text-base appearance-none">
                            <option value="">Select Division...</option>
                            {Object.keys(bdGeoData).map(div => <option key={div} value={div}>{div}</option>)}
                        </select>
                    </div>

                    <div className="space-y-1.5 group">
                        <label className="text-xs print:text-[10px] font-black text-ink-black uppercase tracking-widest ml-1 transition-colors group-focus-within:text-ink-blue-600">
                          District <span className="text-ink-red-700 text-sm leading-none ml-0.5">*</span>
                        </label>
                        <select required name="district" disabled={!selectedDivision} className="w-full px-5 py-4 bg-surface-slate-50 border border-line-slate-200 rounded-xl focus:border-blue-400 focus:bg-surface-white focus:ring-4 focus:ring-line-blue-100 outline-none transition-all text-ink-black font-bold text-sm md:text-base appearance-none disabled:opacity-50 disabled:cursor-not-allowed">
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
                  <h3 className="text-sm font-black text-ink-black uppercase tracking-widest mb-4 border-b pb-2 border-line-slate-200">3. Document Upload</h3>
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
                  className="w-full py-4 md:py-5 rounded-2xl text-white font-black text-sm md:text-base shadow-xl shadow-line-blue-200 flex items-center justify-center gap-3 transition-all active:scale-[0.98] bg-action-blue-600 hover:bg-blue-700 disabled:opacity-70 uppercase tracking-widest"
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
function FormField({ name, label, placeholder, type, icon, optional }: {name:string;label:string;placeholder?:string;type?:string;icon:React.ReactNode;optional?:boolean}) {
  return (
    <div className="space-y-1.5 group">
      <label className="text-xs print:text-[10px] font-black text-ink-black uppercase tracking-widest ml-1 transition-colors group-focus-within:text-ink-blue-600">
        {label} {!optional && <span className="text-ink-red-700 text-sm leading-none ml-0.5">*</span>}
        {optional && <span className="text-ink-slate-600 font-medium normal-case ml-1">(Optional)</span>}
      </label>
      <div className="relative">
        <span className="absolute left-5 top-1/2 -translate-y-1/2 text-lg opacity-50 grayscale">{icon}</span>
        <input
          required={!optional}
          name={name}
          type={type}
          placeholder={placeholder}
          className="w-full pl-14 pr-6 py-4 bg-surface-slate-50 border border-line-slate-200 rounded-xl focus:border-blue-400 focus:bg-surface-white focus:ring-4 focus:ring-line-blue-100 outline-none transition-all text-ink-black font-bold text-sm md:text-base placeholder:text-ink-slate-600 placeholder:font-medium"
        />
      </div>
    </div>
  );
}

// === ফাইল আপলোড ===
function FileUploadField({ label, icon, accept, file, setFile, optional }: {label:string;icon:React.ReactNode;accept:string;file:File|null;setFile:(file:File)=>void;optional?:boolean}) {
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files && e.target.files.length > 0) {
          setFile(e.target.files[0]);
      }
  };

  return (
    <div className="space-y-1.5">
       <label className="text-xs print:text-[10px] font-black text-ink-black uppercase tracking-widest ml-1 truncate block">
         {label} {!optional && <span className="text-ink-red-700 text-sm leading-none ml-0.5">*</span>}
         {optional && <span className="text-ink-slate-600 font-medium normal-case ml-1">(Optional)</span>}
       </label>
       <label className={`flex flex-col items-center justify-center p-5 border-2 border-dashed rounded-xl cursor-pointer transition-all text-center h-[120px] ${file ? 'border-blue-400 bg-surface-blue-50' : 'border-line-slate-200 bg-surface-slate-50 hover:bg-surface-blue-50/50 hover:border-line-blue-300'}`}>
          <span className="text-2xl mb-2 grayscale">{icon}</span>
          <span className="text-xs print:text-[11px] font-black text-ink-black truncate w-full px-2">
             {file ? <span className="text-ink-blue-600">{file.name}</span> : "Tap to Upload"}
          </span>
          <input required={!optional} type="file" accept={accept} onChange={handleFileChange} className="hidden" />
       </label>
    </div>
  );
}
