// ফাইল পাথ: src/app/remote/dashboard/passport-resume/page.tsx
"use client";

import { useState } from "react";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf"; // 🚀 পরিবর্তন: শুধু jsPDF এর বদলে { jsPDF } ব্যবহার করা হয়েছে

export default function PassportResumeBuilder() {
  // === স্টেটস ===
  const [passportImage, setPassportImage] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [resumeData, setResumeData] = useState<any>(null);
  
  const [jobData, setJobData] = useState({
    profession: "",
    experience: ""
  });

  // === ছবি সিলেক্ট হ্যান্ডলার ===
  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setPassportImage(file);
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  // === ড্র্যাগ এন্ড ড্রপ হ্যান্ডলার ===
  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith("image/")) {
      setPassportImage(file);
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  // === ফর্ম সাবমিট (API Call) ===
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passportImage) {
      alert("দয়া করে পাসপোর্টের একটি ক্লিয়ার ছবি আপলোড করুন।");
      return;
    }

    setIsProcessing(true);

    const formData = new FormData();
    formData.append("passport_image", passportImage);
    formData.append("profession", jobData.profession);
    formData.append("experience", jobData.experience);

    try {
      console.log("🚀 Sending passport image to API for OCR...");
      
      // ⚠️ আপনার আসল API কল এখানে হবে
      /*
      const response = await fetch("/api/generate-cv-from-passport", {
        method: "POST",
        body: formData,
      });
      const data = await response.json();
      */

      // 🛠️ ডেমো পারপাস:
      setTimeout(() => {
          setResumeData({
              extracted_photo: previewUrl, 
              passport_info: {
                  passport_no: "A13032645",
                  name: "MD MAHI UDDIN",
                  father_name: "SAFIQUR RAHAMAN",
                  mother_name: "RABEYA BOSRI REKHA",
                  dob: "08 MAR 2003",
                  nationality: "BANGLADESHI",
                  issue_date: "07 NOV 2023",
                  expiry_date: "06 NOV 2033",
                  gender: "M",
                  phone: "+8801703444193",
                  address: "NASHRATPUR, LAKSAM, LAKSAM - 3570, CUMILLA"
              },
              english: {
                  profession: jobData.profession || "General Worker",
                  experience: jobData.experience || "Fresh",
              },
              arabic: {
                  name: "محمد محي الدين",
                  profession: "عامل", 
                  experience: jobData.experience || "جديد",
              }
          });
          setIsProcessing(false);
      }, 2500);

    } catch (error: any) {
      console.error("❌ FRONTEND CRASH:", error);
      setIsProcessing(false);
    }
  };

  // === 🚀 আপডেটেড PDF ডাউনলোড ফাংশন ===
  const downloadPDF = async () => {
      const element = document.getElementById("resume-print-area");
      if (!element) return;

      setIsDownloading(true);
      
      try {
          // html2canvas এর স্ক্রলিং ও ইমেজ রেন্ডারিং ইস্যু ফিক্স করা হয়েছে
          const canvas = await html2canvas(element, { 
              scale: 2, 
              useCORS: true,
              allowTaint: true, // 🚀 ইমেজ ব্লক হলে তা ফিক্স করবে
              scrollY: -window.scrollY, // 🚀 স্ক্রল করা থাকলে ডিজাইন যেন না ভাঙে
              backgroundColor: "#ffffff" 
          });
          
          const imgData = canvas.toDataURL("image/png", 1.0);
          
          const pdf = new jsPDF("p", "mm", "a4");
          const pdfWidth = pdf.internal.pageSize.getWidth();
          const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
          
          pdf.addImage(imgData, "PNG", 0, 0, pdfWidth, pdfHeight);
          pdf.save(`Resume_${resumeData.passport_info?.name || "Candidate"}.pdf`);
          
      } catch (error) {
          console.error("Error generating PDF:", error);
          alert("PDF ডাউনলোড করতে সমস্যা হচ্ছে। পেজটি একবার রিলোড দিয়ে আবার চেষ্টা করুন।");
      } finally {
          setIsDownloading(false);
      }
  };

  return (
    <div className="max-w-3xl mx-auto p-4 md:p-6 font-sans pb-20">
      
      {/* হেডার */}
      <div className="text-center mb-8">
        <h2 className="text-2xl md:text-3xl font-black text-slate-800 uppercase tracking-tight">Passport Resume</h2>
        <p className="text-sm font-bold text-slate-400 mt-2">পাসপোর্ট আপলোড করুন, AI স্বয়ংক্রিয়ভাবে সিভি তৈরি করে দিবে</p>
      </div>

      {/* ১. পাসপোর্ট আপলোড ও ইনপুট ফর্ম */}
      {!resumeData && (
        <form onSubmit={handleSubmit} className="space-y-6 bg-white p-6 md:p-8 rounded-[2rem] shadow-sm border border-slate-100 animate-in fade-in zoom-in-95 duration-300">
          
          {/* File Upload Box */}
          <div>
              <label className="block text-xs font-black text-slate-500 mb-2 uppercase tracking-widest ml-1">Upload Passport Copy <span className="text-red-500">*</span></label>
              
              <div 
                  onDragOver={(e) => e.preventDefault()} 
                  onDrop={handleDrop}
                  className={`relative border-2 border-dashed rounded-2xl p-6 flex flex-col items-center justify-center text-center transition-all cursor-pointer overflow-hidden
                  ${previewUrl ? 'border-blue-500 bg-blue-50/30' : 'border-slate-300 hover:border-blue-400 bg-slate-50 hover:bg-slate-100'}`}
              >
                  <input 
                      type="file" 
                      accept="image/*" 
                      onChange={handleImageChange} 
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10" 
                  />
                  
                  {previewUrl ? (
                      <div className="relative w-full flex justify-center">
                          <img src={previewUrl} alt="Passport Preview" className="h-48 md:h-64 object-contain rounded-lg shadow-sm border border-slate-200" />
                          <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity rounded-lg">
                              <span className="text-white font-bold text-sm bg-black/60 px-4 py-2 rounded-full">Change Image</span>
                          </div>
                      </div>
                  ) : (
                      <div className="py-8 flex flex-col items-center gap-3">
                          <div className="w-16 h-16 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center text-3xl shadow-sm">
                             🛂
                          </div>
                          <div>
                              <p className="font-black text-slate-700 text-sm">Click to upload or drag and drop</p>
                              <p className="text-xs font-bold text-slate-400 mt-1">Clear photo of Passport Information Page</p>
                          </div>
                      </div>
                  )}
              </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block text-[10px] font-black text-slate-500 mb-1.5 uppercase tracking-widest ml-1">Job Profession <span className="text-red-500">*</span></label>
              <input 
                type="text" required
                value={jobData.profession}
                onChange={(e) => setJobData({...jobData, profession: e.target.value})}
                placeholder="e.g. Electrician, Driver"
                className="w-full px-4 py-3.5 rounded-xl border-2 border-slate-200 bg-white focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 outline-none transition font-bold text-slate-800 text-sm shadow-sm"
              />
            </div>
            <div>
              <label className="block text-[10px] font-black text-slate-500 mb-1.5 uppercase tracking-widest ml-1">Total Experience <span className="text-red-500">*</span></label>
              <input 
                type="text" required
                value={jobData.experience}
                onChange={(e) => setJobData({...jobData, experience: e.target.value})}
                placeholder="e.g. 5 Years"
                className="w-full px-4 py-3.5 rounded-xl border-2 border-slate-200 bg-white focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 outline-none transition font-bold text-slate-800 text-sm shadow-sm"
              />
            </div>
          </div>

          <button 
            type="submit"
            disabled={isProcessing || !passportImage}
            className="w-full bg-blue-600 disabled:bg-slate-300 text-white font-black text-sm uppercase tracking-widest py-4 rounded-xl shadow-lg shadow-blue-600/20 hover:bg-blue-700 active:scale-95 transition mt-4 flex justify-center items-center gap-2"
          >
            {isProcessing ? (
                <>
                    <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                    Scanning Passport Data...
                </>
            ) : "🚀 Generate Resume"}
          </button>
        </form>
      )}

      {/* ২. তৈরি হওয়া সিভি (রেজাল্ট ও PDF সেকশন) */}
      {resumeData && (
        <div className="animate-in fade-in slide-in-from-bottom-6 duration-500">
          
          {/* 🖨️ প্রিন্ট এরিয়া (এই ডিভের ভেতরের অংশটুকু PDF এ কনভার্ট হবে) */}
          <div id="resume-print-area" className="bg-white border border-slate-200 rounded-3xl relative overflow-hidden shadow-2xl">
            
            {/* Top Banner / Header */}
            <div className="bg-slate-900 p-8 flex flex-col sm:flex-row items-center gap-6 text-center sm:text-left relative">
                
                {/* 📸 ক্যান্ডিডেটের ছবি */}
                <div className="w-32 h-32 md:w-36 md:h-36 rounded-2xl overflow-hidden border-4 border-white shadow-xl bg-slate-100 shrink-0">
                    <img src={resumeData.extracted_photo || "/images/placeholder.jpg"} alt="Candidate" className="w-full h-full object-cover object-top" crossOrigin="anonymous" />
                </div>
                
                <div className="flex-1 text-white">
                    <h1 className="text-3xl md:text-4xl font-black uppercase tracking-wide leading-none">{resumeData.passport_info?.name}</h1>
                    <p className="text-blue-400 font-bold text-base mt-2 uppercase tracking-widest">{resumeData.english?.profession}</p>
                    
                    <div className="mt-5 flex flex-wrap justify-center sm:justify-start gap-3">
                        <span className="bg-white/10 border border-white/20 px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5">
                            🛂 PP NO: {resumeData.passport_info?.passport_no}
                        </span>
                        <span className="bg-white/10 border border-white/20 px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5">
                            📞 {resumeData.passport_info?.phone}
                        </span>
                    </div>
                </div>
            </div>

            {/* Content Body */}
            <div className="p-8 bg-white space-y-6">
                
                {/* Professional Summary (English & Arabic) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* English Details */}
                    <div className="bg-slate-50 border border-slate-100 p-5 rounded-2xl">
                        <h3 className="text-[10px] font-black text-indigo-600 uppercase tracking-widest mb-3 border-b border-indigo-100 pb-2">
                            Professional Summary
                        </h3>
                        <div className="space-y-3">
                            <div className="flex justify-between items-center bg-white p-3 rounded-xl border border-slate-100 shadow-sm">
                                <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Experience</span>
                                <span className="text-xs font-black text-slate-900 uppercase">{resumeData.english?.experience}</span>
                            </div>
                            <div className="flex justify-between items-center bg-white p-3 rounded-xl border border-slate-100 shadow-sm">
                                <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Nationality</span>
                                <span className="text-xs font-black text-slate-900 uppercase">{resumeData.passport_info?.nationality}</span>
                            </div>
                            <div className="flex justify-between items-center bg-white p-3 rounded-xl border border-slate-100 shadow-sm">
                                <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Gender</span>
                                <span className="text-xs font-black text-slate-900 uppercase">{resumeData.passport_info?.gender === 'M' ? 'MALE' : 'FEMALE'}</span>
                            </div>
                        </div>
                    </div>

                    {/* Arabic Details */}
                    <div className="bg-emerald-50 border border-emerald-100 p-5 rounded-2xl text-right" dir="rtl">
                        <h3 className="text-[10px] font-black text-emerald-600 uppercase tracking-widest mb-3 border-b border-emerald-200/50 pb-2 text-left">
                            الملف الشخصي
                        </h3>
                        <p className="text-xl font-black text-emerald-950 mb-1">{resumeData.arabic?.name}</p>
                        <p className="text-emerald-700 font-bold text-sm mb-4">{resumeData.arabic?.profession}</p>
                        
                        <div className="flex justify-start gap-4 text-xs font-bold text-emerald-800 bg-white p-3 rounded-xl border border-emerald-100 shadow-sm">
                           <p>الخبرة: <span className="font-black">{resumeData.arabic?.experience}</span></p>
                           <p>الجنسية: <span className="font-black">بنغلاديش</span></p>
                        </div>
                    </div>
                </div>

                {/* Passport Extracted Information */}
                <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100">
                    <h3 className="text-xs font-black text-blue-600 uppercase tracking-widest mb-4 flex items-center gap-2 border-b border-slate-200 pb-3">
                        📋 Extracted Passport Details
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-5 gap-x-6">
                        <div className="flex flex-col">
                            <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Father's Name</span>
                            <span className="text-sm font-bold text-slate-800 uppercase">{resumeData.passport_info?.father_name}</span>
                        </div>
                        <div className="flex flex-col">
                            <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Mother's Name</span>
                            <span className="text-sm font-bold text-slate-800 uppercase">{resumeData.passport_info?.mother_name}</span>
                        </div>
                        <div className="flex flex-col">
                            <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Date of Birth</span>
                            <span className="text-sm font-bold text-slate-800 uppercase">{resumeData.passport_info?.dob}</span>
                        </div>
                        <div className="flex flex-col">
                            <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Issue Date</span>
                            <span className="text-sm font-bold text-slate-800 uppercase">{resumeData.passport_info?.issue_date}</span>
                        </div>
                        <div className="flex flex-col">
                            <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Expiry Date</span>
                            <span className="text-sm font-bold text-slate-800 uppercase">{resumeData.passport_info?.expiry_date}</span>
                        </div>
                        <div className="flex flex-col sm:col-span-2 pt-2 border-t border-slate-200">
                            <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Permanent Address</span>
                            <span className="text-sm font-bold text-slate-800 uppercase leading-relaxed">{resumeData.passport_info?.address}</span>
                        </div>
                    </div>
                </div>

            </div>
          </div>

          {/* 🎯 অ্যাকশন বাটনস */}
          <div className="mt-6 flex flex-col sm:flex-row gap-3">
              <button 
                  onClick={() => setResumeData(null)} 
                  disabled={isDownloading}
                  className="flex-1 bg-white border border-slate-200 text-slate-600 py-4 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-slate-50 active:scale-95 transition shadow-sm"
              >
                 🔄 Scan Another
              </button>
              
              <button 
                  onClick={downloadPDF}
                  disabled={isDownloading}
                  className="flex-1 bg-blue-600 disabled:bg-blue-400 text-white py-4 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-blue-700 active:scale-95 transition shadow-lg shadow-blue-500/20 flex justify-center items-center gap-2"
              >
                 {isDownloading ? (
                     <>
                        <svg className="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                        Generating PDF...
                     </>
                 ) : "📥 Download PDF"}
              </button>
          </div>

        </div>
      )}
    </div>
  );
}