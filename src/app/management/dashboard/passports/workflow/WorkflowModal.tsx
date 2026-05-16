// ফাইল পাথ: src/app/management/dashboard/passports/workflow/WorkflowModal.tsx
"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { X, CheckCircle, Save, Calendar, FileText, Clock, Loader2, AlertCircle } from "lucide-react";
import toast from "react-hot-toast";

interface WorkflowModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (id: number, field: string, value: string) => void;
  passport: any;
  editingField: string;
  currentStatus: string;
  selectedCountry: string;
  workflowColumns: any[];
}

export default function WorkflowModal({ isOpen, onClose, onSuccess, passport, editingField, currentStatus, selectedCountry, workflowColumns }: WorkflowModalProps) {
  const [selectedStatus, setSelectedStatus] = useState(currentStatus || "");
  const [uploading, setUploading] = useState(false);

  // Ticket States
  const [flightDate, setFlightDate] = useState("");
  const [ticketPdf, setTicketPdf] = useState<File | null>(null);

  // Tasheer States
  const [tasheerDate, setTasheerDate] = useState("");
  const [tasheerTime, setTasheerTime] = useState("");
  const [tasheerPdf, setTasheerPdf] = useState<File | null>(null);

  const columnData = workflowColumns.find(col => col.key === editingField);
  const currentOptions = columnData ? columnData.options : [];

  if (!isOpen || !passport) return null;

  // ==========================================
  // DIRECT STATUS UPDATE (For MISSED Tasheer)
  // ==========================================
  const handleDirectStatusUpdate = async (status: string) => {
    setUploading(true);
    const { error } = await supabase.from('passport_list').update({ [editingField]: status }).eq('id', passport.id);

    if (error) {
      toast.error("System Error! Please try again.");
    } else {
      toast.success("Status Updated!");
      onSuccess(passport.id, editingField, status);
      onClose();
    }
    setUploading(false);
  };

  // ==========================================
  // REGULAR STATUS UPDATE (WITH TAKAMOL WA)
  // ==========================================
  const handleSaveStatus = async () => {
    if (!selectedStatus) {
      toast.error("Please select a valid option.");
      return;
    }

    setUploading(true);
    const { error } = await supabase.from('passport_list').update({ [editingField]: selectedStatus }).eq('id', passport.id);

    if (error) {
      toast.error("System Error! Please try again.");
    } else {
      toast.success("Status Updated!");
      
      // ========================================================
      // 🚀 TAKAMOL "PASSED" WhatsApp Logic (Updated Token)
      // ========================================================
      if (editingField === 'takamol_status' && selectedStatus.startsWith('PASSED FOR')) {
          try {
              const { data: mediaData } = await supabase.from('passport_list').select('passport_scan, person_photo').eq('id', passport.id).maybeSingle();

              // 🎯 যাকে মেসেজ যাবে তার নাম্বার
              const TARGET_PHONE_NUMBER = "01326767701"; 
              let cleanPhone = TARGET_PHONE_NUMBER.replace(/\D/g, '');
              if (cleanPhone.length === 11 && cleanPhone.startsWith('01')) cleanPhone = '88' + cleanPhone;

              const profession = selectedStatus.replace("PASSED FOR ", "");
              const msg = `✅ *তাকামুল সম্পন্ন!*\n\nনাম: ${passport.name}\nপাসপোর্ট নং: ${passport.passport_no}\nপেশা: *${profession}*\n\n📌 এই পেশায় তাকামুল কমপ্লিট। দয়া করে এই পেশায় মোফা করে তাসির ফিঙ্গার শিডিউল তুলে দিন।`;

              // 🚀 আপনার দেওয়া নতুন টোকেন
              const instanceId = "instance165313";
              const token = "j4wmrhbthtv5m0w5"; 

              // 🚀 ছবি পাঠানোর ফাংশন (JSON Format)
              const sendWaImage = async (imageUrl: string, captionText: string) => {
                  const payload = {
                      token: token,
                      to: "+" + cleanPhone,
                      image: imageUrl,
                      caption: captionText
                  };
                  const res = await fetch(`https://api.ultramsg.com/${instanceId}/messages/image`, { 
                      method: 'POST', 
                      headers: { 'Content-Type': 'application/json' }, 
                      body: JSON.stringify(payload) 
                  });
                  const result = await res.json();
                  if (result.error) throw new Error(result.error);
              };

              // 🚀 টেক্সট পাঠানোর ফাংশন (JSON Format)
              const sendWaText = async (text: string) => {
                  const payload = {
                      token: token,
                      to: "+" + cleanPhone,
                      body: text
                  };
                  const res = await fetch(`https://api.ultramsg.com/${instanceId}/messages/chat`, { 
                      method: 'POST', 
                      headers: { 'Content-Type': 'application/json' }, 
                      body: JSON.stringify(payload) 
                  });
                  const result = await res.json();
                  if (result.error) throw new Error(result.error);
              };

              const ppScan = mediaData?.passport_scan;
              const pPhoto = mediaData?.person_photo;

              // ডাটাবেসে ছবি থাকলে ছবিসহ পাঠাবে, না থাকলে শুধু টেক্সট পাঠাবে
              if (ppScan && pPhoto) {
                  await sendWaImage(ppScan, msg); // পাসপোর্ট স্ক্যান + মেইন মেসেজ
                  await sendWaImage(pPhoto, "Applicant Photo"); // ক্যান্ডিডেটের ছবি
              } else if (ppScan) {
                  await sendWaImage(ppScan, msg);
              } else if (pPhoto) {
                  await sendWaImage(pPhoto, msg);
              } else {
                  await sendWaText(msg + "\n\n(No images found in database)");
              }
              
              toast.success("Takamol update & Images sent to WhatsApp!");
          } catch (waErr: any) {
              console.error("Takamol WA Error:", waErr);
              toast.error("WhatsApp message failed: " + (waErr.message || "API Error"));
          }
      }

      onSuccess(passport.id, editingField, selectedStatus);
      onClose();
    }
    setUploading(false);
  };

  // ==========================================
  // 🚀 TASHEER ISSUE & WHATSAPP LOGIC
  // ==========================================
  const handleSaveTasheer = async () => {
    if (!tasheerDate || !tasheerTime) return toast.error("Please select date and time.");
    if (!tasheerPdf) return toast.error("Please upload the Tasheer PDF schedule.");

    setUploading(true);
    try {
        const fileExt = tasheerPdf.name.split('.').pop();
        const fileName = `Tasheer_${passport.passport_no}_${Date.now()}.${fileExt}`;
        
        const { error: uploadError } = await supabase.storage.from('tickets').upload(fileName, tasheerPdf);
        if (uploadError) throw new Error("Failed to upload Tasheer PDF.");

        const { data: publicUrlData } = supabase.storage.from('tickets').getPublicUrl(fileName);
        const pdfUrl = publicUrlData.publicUrl;

        let staffPhone = "";
        if (passport.staff) {
            const { data: staffData } = await supabase.from('staff_list').select('phone').or(`name.eq."${passport.staff}",username.eq."${passport.staff}"`).maybeSingle();
            if (staffData && staffData.phone) {
                staffPhone = staffData.phone.replace(/\D/g, "");
                if (staffPhone.length === 11 && staffPhone.startsWith("01")) staffPhone = "88" + staffPhone;
            }
        }

        if (staffPhone.length >= 13) {
            const message = `🗓️ *তাসির (Tasheer) ফিঙ্গার শিডিউল!*\n\nহ্যালো *${passport.staff}*,\nআপনার ক্লায়েন্ট *${passport.name}* (PP: *${passport.passport_no}*)-এর তাসির ফিঙ্গারের শিডিউল সফলভাবে বুক করা হয়েছে।\n\n📅 *তারিখ:* ${tasheerDate}\n⏰ *সময়:* ${tasheerTime}\n📄 *শিডিউল কপি:* এই মেসেজের সাথে PDF আকারে যুক্ত করা হয়েছে।\n\n📌 *বিশেষ নির্দেশনা:* আপনার ক্লায়েন্টকে জানিয়ে দিন যেন সঠিক তারিখে এবং নির্দিষ্ট সময়ে *Jamuna Future Park*-এ ফিঙ্গার দিতে উপস্থিত থাকেন।\n\nধন্যবাদ,\n*AL ISLAH INT. (RL-1628)*`;
            
            // 🚀 আপনার দেওয়া নতুন টোকেন
            const instanceId = "instance165313";
            const token = "j4wmrhbthtv5m0w5";

            await fetch(`https://api.ultramsg.com/${instanceId}/messages/document`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token: token, to: staffPhone, document: pdfUrl, filename: `${passport.name}_Tasheer.pdf`, caption: message })
            });
        }

        await supabase.from('passport_list').update({ tasheer_status: 'DONE' }).eq('id', passport.id);
        toast.success("Tasheer Scheduled & Sent via WhatsApp!");
        onSuccess(passport.id, editingField, 'DONE');
        onClose();
    } catch (err: any) {
        toast.error(err.message || "Something went wrong!");
    } finally {
        setUploading(false);
    }
  };

  // ==========================================
  // 🚀 TICKET ISSUE & WHATSAPP LOGIC
  // ==========================================
  const handleSaveTicket = async () => {
    if (!flightDate) return toast.error("Please select a flight date.");
    if (!ticketPdf) return toast.error("Please upload the Ticket PDF.");

    setUploading(true);
    try {
        const fileExt = ticketPdf.name.split('.').pop();
        const fileName = `Ticket_${passport.passport_no}_${Date.now()}.${fileExt}`;
        
        const { error: uploadError } = await supabase.storage.from('tickets').upload(fileName, ticketPdf);
        if (uploadError) throw new Error("Failed to upload PDF to tickets bucket.");

        const { data: publicUrlData } = supabase.storage.from('tickets').getPublicUrl(fileName);
        const pdfUrl = publicUrlData.publicUrl;

        let staffPhone = "";
        if (passport.staff) {
            const { data: staffData } = await supabase.from('staff_list').select('phone').or(`name.eq."${passport.staff}",username.eq."${passport.staff}"`).maybeSingle();
            if (staffData && staffData.phone) {
                staffPhone = staffData.phone.replace(/\D/g, "");
                if (staffPhone.startsWith("01")) staffPhone = "88" + staffPhone;
            }
        }

        if (staffPhone.length >= 13) {
            const message = `✈️ *ফ্লাইট কনফার্মেশন ও টিকেট ইস্যু!*\n\nহ্যালো *${passport.staff}*,\nআপনার প্যাসেঞ্জার *${passport.name}* (পাসপোর্ট নং: *${passport.passport_no}*)-এর টিকেট সফলভাবে ইস্যু করা হয়েছে।\n\n📅 *ফ্লাইটের তারিখ:* ${flightDate}\n📄 *টিকেটের কপি:* এই মেসেজের সাথে PDF আকারে যুক্ত করা হয়েছে।\n\n*⚠️ বিশেষ সতর্কতা:*\nদয়া করে দ্রুত নিজ দায়িত্বে টিকেটটি প্যাসেঞ্জারকে বুঝিয়ে দিন এবং ফ্লাইট কনফার্ম করুন।\n\nধন্যবাদ,\n*AL ISLAH INT. (RL-1628)*`;
            
            // Ticket এর জন্য মেইন কোম্পানির API ব্যবহার হচ্ছে
            const instanceId = "instance165608";
            const token = "u5vg1nipbiuzwz34";

            await fetch(`https://api.ultramsg.com/${instanceId}/messages/document`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token: token, to: staffPhone, document: pdfUrl, filename: `${passport.name}_Ticket.pdf`, caption: message })
            });
        }

        await supabase.from('passport_list').update({ ticket_status: 'ISSUE' }).eq('id', passport.id);
        toast.success("Ticket Issued & Sent via WhatsApp!");
        onSuccess(passport.id, editingField, 'ISSUE');
        onClose();
    } catch (err: any) {
        toast.error(err.message || "Something went wrong!");
    } finally {
        setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white w-full max-w-sm rounded-[2rem] shadow-2xl overflow-hidden scale-in-95 border border-gray-100">
        <div className="bg-slate-900 p-6 text-white flex justify-between items-center">
          <div>
            <p className="text-[9px] text-gray-400 uppercase font-black tracking-widest mb-1">Updating Stage</p>
            <h3 className="font-black text-xl text-white">{columnData?.label}</h3>
          </div>
          <button onClick={onClose} className="bg-white/10 hover:bg-red-500 hover:text-white text-gray-300 w-8 h-8 rounded-full flex items-center justify-center transition"><X size={18}/></button>
        </div>
        
        <div className="p-6 bg-white space-y-4 max-h-[80vh] overflow-y-auto custom-scrollbar">
          
          {editingField === 'ticket_status' ? (
            <div className="space-y-5">
                <div className="bg-blue-50 border border-blue-100 p-4 rounded-xl text-blue-800 text-xs font-bold leading-relaxed mb-4">
                    Upon confirming, the PDF ticket and flight details will be sent to the assigned staff via WhatsApp.
                </div>
                <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest ml-1">Flight Date</label>
                    <div className="relative">
                        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"><Calendar size={16}/></span>
                        <input type="date" required value={flightDate} onChange={(e) => setFlightDate(e.target.value)} className="w-full pl-12 pr-4 py-3.5 bg-gray-50 border border-gray-200 rounded-xl focus:border-blue-500 focus:bg-white outline-none transition font-bold text-gray-800 text-sm cursor-pointer"/>
                    </div>
                </div>
                <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest ml-1">Upload Ticket (PDF)</label>
                    <label className={`flex flex-col items-center justify-center p-6 border-2 border-dashed rounded-xl cursor-pointer transition-all text-center ${ticketPdf ? 'border-blue-400 bg-blue-50' : 'border-gray-200 bg-gray-50 hover:bg-gray-100'}`}>
                        <FileText size={28} className={`mb-2 ${ticketPdf ? 'text-blue-500' : 'text-gray-400'}`} />
                        <span className="text-[11px] font-black text-gray-700 truncate w-full px-2">{ticketPdf ? <span className="text-blue-600">{ticketPdf.name}</span> : "Tap to Upload PDF"}</span>
                        <input type="file" accept="application/pdf" onChange={(e) => { if(e.target.files) setTicketPdf(e.target.files[0]) }} className="hidden" />
                    </label>
                </div>
                <button onClick={handleSaveTicket} disabled={uploading} className="w-full mt-4 bg-blue-600 text-white py-4 rounded-xl font-black hover:bg-blue-700 transition shadow-lg active:scale-95 text-sm uppercase tracking-widest flex items-center justify-center gap-2 disabled:opacity-70">
                    {uploading ? <><Loader2 size={18} className="animate-spin"/> Processing...</> : <><Save size={18}/> Confirm & Issue Ticket</>}
                </button>
            </div>
          ) : editingField === 'tasheer_status' ? (
            <div className="space-y-5">
                <div className="bg-indigo-50 border border-indigo-100 p-4 rounded-xl text-indigo-800 text-xs font-bold leading-relaxed mb-4">
                    Upon confirming, the PDF schedule and time details will be sent to the assigned staff via WhatsApp.
                </div>
                <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                        <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest ml-1">Date</label>
                        <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"><Calendar size={14}/></span>
                            <input type="date" required value={tasheerDate} onChange={(e) => setTasheerDate(e.target.value)} className="w-full pl-9 pr-3 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:border-indigo-500 focus:bg-white outline-none transition font-bold text-gray-800 text-sm cursor-pointer" />
                        </div>
                    </div>
                    <div className="space-y-1.5">
                        <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest ml-1">Time</label>
                        <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"><Clock size={14}/></span>
                            <input type="time" required value={tasheerTime} onChange={(e) => setTasheerTime(e.target.value)} className="w-full pl-9 pr-3 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:border-indigo-500 focus:bg-white outline-none transition font-bold text-gray-800 text-sm cursor-pointer" />
                        </div>
                    </div>
                </div>
                <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest ml-1">Upload Schedule (PDF)</label>
                    <label className={`flex flex-col items-center justify-center p-6 border-2 border-dashed rounded-xl cursor-pointer transition-all text-center ${tasheerPdf ? 'border-indigo-400 bg-indigo-50' : 'border-gray-200 bg-gray-50 hover:bg-gray-100'}`}>
                        <FileText size={28} className={`mb-2 ${tasheerPdf ? 'text-indigo-500' : 'text-gray-400'}`} />
                        <span className="text-[11px] font-black text-gray-700 truncate w-full px-2">{tasheerPdf ? <span className="text-indigo-600">{tasheerPdf.name}</span> : "Tap to Upload PDF"}</span>
                        <input type="file" accept="application/pdf" onChange={(e) => { if(e.target.files) setTasheerPdf(e.target.files[0]) }} className="hidden" />
                    </label>
                </div>
                <div className="pt-2 flex flex-col gap-3">
                    <button onClick={handleSaveTasheer} disabled={uploading} className="w-full bg-indigo-600 text-white py-4 rounded-xl font-black hover:bg-indigo-700 transition shadow-lg active:scale-95 text-sm uppercase tracking-widest flex items-center justify-center gap-2 disabled:opacity-70">
                        {uploading ? <><Loader2 size={18} className="animate-spin"/> Processing...</> : <><Save size={18}/> Send Schedule to Staff</>}
                    </button>
                    <button onClick={() => handleDirectStatusUpdate("MISSED")} className="w-full bg-red-50 text-red-600 border border-red-100 py-3 rounded-xl font-black hover:bg-red-100 transition active:scale-95 text-xs uppercase tracking-widest flex items-center justify-center gap-2">
                        <AlertCircle size={16}/> Mark as MISSED
                    </button>
                </div>
            </div>
          ) : (
            // =====================================
            // REGULAR STATUS UPDATE UI
            // =====================================
            <>
              {currentOptions.map((opt, i) => {
                  const isPositive = opt.startsWith("PASSED") || ["FIT", "DONE", "YES", "UPDATED", "COMPLETE", "ISSUE"].includes(opt);
                  const isWarning = ["IN-PROGRESS", "PROCESSING", "UNDER REVIEW"].includes(opt);
                  
                  const activeClass = isPositive 
                      ? 'bg-green-600 text-white border-green-700 shadow-md' 
                      : isWarning 
                          ? 'bg-yellow-500 text-white border-yellow-600 shadow-md'
                          : 'bg-red-600 text-white border-red-700 shadow-md';
                      
                  const inactiveClass = 'bg-white text-black border-gray-200 hover:border-black';

                  return (
                    <button key={i} onClick={() => setSelectedStatus(opt)} className={`w-full p-4 rounded-2xl text-[10px] font-black uppercase tracking-wider transition-all border-2 ${selectedStatus === opt ? activeClass : inactiveClass}`}>
                        <div className="flex justify-between items-center text-left">
                            <span className="leading-snug pr-2">{opt}</span>
                            {selectedStatus === opt && <CheckCircle size={18} className="shrink-0"/>}
                        </div>
                    </button>
                  );
              })}
              
              <button onClick={handleSaveStatus} disabled={!selectedStatus || uploading} className="w-full mt-6 bg-slate-900 disabled:bg-slate-400 text-white py-4 rounded-xl font-black hover:bg-black transition shadow-lg active:scale-95 text-sm uppercase tracking-widest flex items-center justify-center gap-2">
                {uploading ? <Loader2 size={18} className="animate-spin"/> : <Save size={18}/>} Save Status
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}