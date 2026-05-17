// ফাইল পাথ: src/app/management/dashboard/passports/workflow/WorkflowModal.tsx
"use client";

import { useState, useEffect } from "react";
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
  const initialStatus = currentStatus?.startsWith('SCHEDULED|') ? "" : (currentStatus || "");
  const [selectedStatus, setSelectedStatus] = useState(initialStatus);
  const [uploading, setUploading] = useState(false);

  // Ticket States
  const [flightDate, setFlightDate] = useState("");
  const [ticketPdf, setTicketPdf] = useState<File | null>(null);

  // Tasheer States
  const [tasheerDate, setTasheerDate] = useState("");
  const [tasheerTime, setTasheerTime] = useState("");
  const [tasheerPdf, setTasheerPdf] = useState<File | null>(null);

  // Takamol States
  const [takamolPdf, setTakamolPdf] = useState<File | null>(null);

  // Training & Finger States
  const [trainingFile, setTrainingFile] = useState<File | null>(null);
  const [fingerFile, setFingerFile] = useState<File | null>(null);

  // Manpower States
  const [manpowerDate, setManpowerDate] = useState("");
  const [manpowerPdf, setManpowerPdf] = useState<File | null>(null);

  // 🚀 Visa States
  const [visaDate, setVisaDate] = useState("");
  const [visaPdf, setVisaPdf] = useState<File | null>(null);

  const columnData = workflowColumns.find(col => col.key === editingField);
  const currentOptions = columnData ? columnData.options : [];

  // 🚀 Auto-fill existing date and time & Reset States
  useEffect(() => {
    if (isOpen) {
      setFlightDate(""); setTicketPdf(null);
      setTakamolPdf(null);
      setManpowerDate(""); setManpowerPdf(null);
      setTrainingFile(null); setFingerFile(null);
      setVisaDate(""); setVisaPdf(null); // Reset Visa States
      
      // 🎯 Tasheer Date Auto-Fill
      if (editingField === 'tasheer_status' && currentStatus?.includes('|')) {
          const dtStr = currentStatus.split('|')[1];
          if (dtStr) {
              const [d, t] = dtStr.split('T');
              setTasheerDate(d);
              setTasheerTime(t ? t.substring(0, 5) : "");
          }
      } else {
          setTasheerDate(""); setTasheerTime("");
      }
      setTasheerPdf(null);

      setSelectedStatus(currentStatus?.startsWith('SCHEDULED|') || currentStatus?.startsWith('DONE|') ? "" : (currentStatus || ""));
    }
  }, [isOpen, editingField, currentStatus]);

  if (!isOpen || !passport) return null;

  const getStaffPhone = async (staffName: string) => {
      if (!staffName) return "";
      const { data } = await supabase.from('staff_list').select('phone').or(`name.eq."${staffName}",username.eq."${staffName}"`).maybeSingle();
      if (data && data.phone) {
          let p = data.phone.replace(/\D/g, "");
          return p.length === 11 && p.startsWith("01") ? "88" + p : p;
      }
      return "";
  };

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
  // 🚀 TAKAMOL UPDATE & WHATSAPP LOGIC
  // ==========================================
  const handleSaveTakamol = async () => {
      if (!selectedStatus) return toast.error("Please select a valid option.");
      
      setUploading(true);
      try {
          let pdfUrl = null;
          // Upload PDF if exists
          if (selectedStatus.startsWith('PASSED FOR') && takamolPdf) {
              const fileExt = takamolPdf.name.split('.').pop();
              const fileName = `Takamol_${passport.passport_no}_${Date.now()}.${fileExt}`;
              const { error: uploadError } = await supabase.storage.from('tickets').upload(fileName, takamolPdf);
              if (!uploadError) {
                  pdfUrl = supabase.storage.from('tickets').getPublicUrl(fileName).data.publicUrl;
              }
          }

          const { error } = await supabase.from('passport_list').update({ takamol_status: selectedStatus }).eq('id', passport.id);
          if (error) throw error;

          if (selectedStatus.startsWith('PASSED FOR')) {
              const profession = selectedStatus.replace("PASSED FOR ", "");
              const instanceId = "instance165313";
              const token = "j4wmrhbthtv5m0w5"; 

              // 1. Send to MOFA Handler
              const mofaPhone = "8801326767701"; 
              const { data: mediaData } = await supabase.from('passport_list').select('passport_scan, person_photo').eq('id', passport.id).maybeSingle();
              const msgMofa = `✅ *তাকামুল সম্পন্ন!*\n\nনাম: ${passport.name}\nপাসপোর্ট নং: ${passport.passport_no}\nপেশা: *${profession}*\n\n📌 এই পেশায় তাকামুল কমপ্লিট। দয়া করে এই পেশায় মোফা করে তাসির ফিঙ্গার শিডিউল তুলে দিন।`;
              
              const sendWaImage = async (phone: string, imageUrl: string, captionText: string) => {
                  const payload = { token, to: "+" + phone, image: imageUrl, caption: captionText };
                  await fetch(`https://api.ultramsg.com/${instanceId}/messages/image`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
              };
              const sendWaText = async (phone: string, text: string) => {
                  const payload = { token, to: "+" + phone, body: text };
                  await fetch(`https://api.ultramsg.com/${instanceId}/messages/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
              };

              if (mediaData?.passport_scan && mediaData?.person_photo) {
                  await sendWaImage(mofaPhone, mediaData.passport_scan, msgMofa); 
                  await sendWaImage(mofaPhone, mediaData.person_photo, "Applicant Photo"); 
              } else if (mediaData?.passport_scan) {
                  await sendWaImage(mofaPhone, mediaData.passport_scan, msgMofa);
              } else {
                  await sendWaText(mofaPhone, msgMofa);
              }

              // 2. Send to Assigned Staff (If PDF is uploaded)
              if (pdfUrl) {
                  const staffPhone = await getStaffPhone(passport.staff);
                  if (staffPhone && staffPhone.length >= 13) {
                      const msgStaff = `✅ *তাকামুল সম্পন্ন!*\n\nহ্যালো *${passport.staff}*,\nআপনার ক্লায়েন্ট *${passport.name}* (PP: *${passport.passport_no}*)-এর তাকামুল সফলভাবে পাস হয়েছে।\n\n📄 *তাকামুল কপি:* মেসেজের সাথে যুক্ত করা হয়েছে।`;
                      await fetch(`https://api.ultramsg.com/${instanceId}/messages/document`, {
                          method: 'POST', headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ token, to: staffPhone, document: pdfUrl, filename: `${passport.name}_Takamol.pdf`, caption: msgStaff })
                      });
                  }
              }
          }

          toast.success("Takamol Status Updated Successfully!");
          onSuccess(passport.id, 'takamol_status', selectedStatus);
          onClose();
      } catch (err: any) {
          toast.error("Error: " + err.message);
      } finally {
          setUploading(false);
      }
  };

  const handleSaveRegularStatus = async () => {
      if (!selectedStatus) return toast.error("Please select an option.");
      setUploading(true);
      const { error } = await supabase.from('passport_list').update({ [editingField]: selectedStatus }).eq('id', passport.id);
      if (error) {
          toast.error("System Error!");
      } else {
          toast.success("Status Updated!");
          onSuccess(passport.id, editingField, selectedStatus);
          onClose();
      }
      setUploading(false);
  };

  // ==========================================
  // 🚀 TASHEER ISSUE & AUTO DONE LOGIC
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

        const pdfUrl = supabase.storage.from('tickets').getPublicUrl(fileName).data.publicUrl;
        const staffPhone = await getStaffPhone(passport.staff);

        if (staffPhone && staffPhone.length >= 13) {
            const message = `🗓️ *তাসির (Tasheer) ফিঙ্গার শিডিউল!*\n\nহ্যালো *${passport.staff}*,\nআপনার ক্লায়েন্ট *${passport.name}* (PP: *${passport.passport_no}*)-এর তাসির ফিঙ্গারের শিডিউল সফলভাবে বুক করা হয়েছে।\n\n📅 *তারিখ:* ${tasheerDate}\n⏰ *সময়:* ${tasheerTime}\n📄 *শিডিউল কপি:* এই মেসেজের সাথে PDF আকারে যুক্ত করা হয়েছে।\n\n📌 *বিশেষ নির্দেশনা:* আপনার ক্লায়েন্টকে জানিয়ে দিন যেন সঠিক তারিখে এবং নির্দিষ্ট সময়ে *Jamuna Future Park*-এ ফিঙ্গার দিতে উপস্থিত থাকেন।\n\nধন্যবাদ,\n*AL ISLAH INT. (RL-1628)*`;
            const instanceId = "instance165313";
            const token = "j4wmrhbthtv5m0w5";
            await fetch(`https://api.ultramsg.com/${instanceId}/messages/document`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token: token, to: staffPhone, document: pdfUrl, filename: `${passport.name}_Tasheer.pdf`, caption: message })
            });
        }

        const scheduledDateTimeStr = `${tasheerDate}T${tasheerTime}:00`;
        const scheduledTimeObj = new Date(scheduledDateTimeStr);
        const now = new Date();

        const finalStatus = now >= scheduledTimeObj ? `DONE|${scheduledDateTimeStr}` : `SCHEDULED|${scheduledDateTimeStr}`;

        const { error: dbError } = await supabase.from('passport_list').update({ tasheer_status: finalStatus, mofa_status: finalStatus }).eq('id', passport.id);
        if (dbError) throw dbError;

        if (now >= scheduledTimeObj) toast.success("Tasheer & Mofa marked as DONE immediately!");
        else toast.success("Tasheer Scheduled! Will auto-update to DONE.");
        
        onSuccess(passport.id, 'tasheer_status', finalStatus);
        onSuccess(passport.id, 'mofa_status', finalStatus);
        onClose();
    } catch (err: any) {
        toast.error(err.message || "Something went wrong!");
    } finally {
        setUploading(false);
    }
  };

  // ==========================================
  // 🚀 VISA UPLOAD & WHATSAPP LOGIC
  // ==========================================
  const handleSaveVisa = async () => {
    if (!visaDate) return toast.error("Please select a Visa issue date.");
    if (!visaPdf) return toast.error("Please upload the Visa PDF.");

    setUploading(true);
    try {
        const fileExt = visaPdf.name.split('.').pop();
        const fileName = `Visa_${passport.passport_no}_${Date.now()}.${fileExt}`;
        const { error: uploadError } = await supabase.storage.from('tickets').upload(fileName, visaPdf);
        if (uploadError) throw new Error("Upload Failed");

        const pdfUrl = supabase.storage.from('tickets').getPublicUrl(fileName).data.publicUrl;
        const staffPhone = await getStaffPhone(passport.staff);

        if (staffPhone && staffPhone.length >= 13) {
            const message = `✅ *ভিসা ইস্যু সম্পন্ন!*\n\nহ্যালো *${passport.staff}*,\nআপনার ক্লায়েন্ট *${passport.name}* (PP: *${passport.passport_no}*)-এর ভিসা সফলভাবে ইস্যু করা হয়েছে।\n\n📅 *ভিসা ইস্যুর তারিখ:* ${visaDate}\n📄 *ভিসা কপি:* মেসেজের সাথে যুক্ত করা হয়েছে।\n\n📌 *বিশেষ নির্দেশনা:* দয়া করে আপনার ক্লায়েন্টকে দ্রুত BMET ট্রেনিং ও ফিঙ্গারপ্রিন্ট কমপ্লিট করতে বলুন।\n\nধন্যবাদ,\n*AL ISLAH INT. (RL-1628)*`;
            const instanceId = "instance165313";
            const token = "j4wmrhbthtv5m0w5";
            await fetch(`https://api.ultramsg.com/${instanceId}/messages/document`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token: token, to: staffPhone, document: pdfUrl, filename: `${passport.name}_Visa.pdf`, caption: message })
            });
        }

        await supabase.from('passport_list').update({ visa_status: 'DONE', visa_issued_date: visaDate }).eq('id', passport.id);
        toast.success("Visa Issued & Sent via WhatsApp!");
        onSuccess(passport.id, 'visa_status', 'DONE');
        onClose();
    } catch (err: any) { toast.error(err.message); } 
    finally { setUploading(false); }
  };

  // ==========================================
  // 🚀 TICKET ISSUE LOGIC
  // ==========================================
  const handleSaveTicket = async () => {
    if (!flightDate || !ticketPdf) return toast.error("Please provide date and upload PDF.");
    setUploading(true);
    try {
        const fileExt = ticketPdf.name.split('.').pop();
        const fileName = `Ticket_${passport.passport_no}_${Date.now()}.${fileExt}`;
        const { error: uploadError } = await supabase.storage.from('tickets').upload(fileName, ticketPdf);
        if (uploadError) throw new Error("Upload Failed");

        const pdfUrl = supabase.storage.from('tickets').getPublicUrl(fileName).data.publicUrl;
        const staffPhone = await getStaffPhone(passport.staff);

        if (staffPhone && staffPhone.length >= 13) {
            const message = `✈️ *ফ্লাইট কনফার্মেশন ও টিকেট ইস্যু!*\n\nহ্যালো *${passport.staff}*,\nআপনার প্যাসেঞ্জার *${passport.name}* (PP: *${passport.passport_no}*)-এর টিকেট সফলভাবে ইস্যু করা হয়েছে।\n\n📅 *ফ্লাইটের তারিখ:* ${flightDate}\n📄 *টিকেটের কপি:* মেসেজের সাথে যুক্ত করা হয়েছে।\n\n*⚠️ বিশেষ সতর্কতা:* দ্রুত নিজ দায়িত্বে টিকেটটি প্যাসেঞ্জারকে বুঝিয়ে দিন এবং ফ্লাইট কনফার্ম করুন।\n\nধন্যবাদ,\n*AL ISLAH INT. (RL-1628)*`;
            await fetch(`https://api.ultramsg.com/instance165608/messages/document`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token: "u5vg1nipbiuzwz34", to: staffPhone, document: pdfUrl, filename: `${passport.name}_Ticket.pdf`, caption: message })
            });
        }

        await supabase.from('passport_list').update({ ticket_status: 'ISSUE' }).eq('id', passport.id);
        toast.success("Ticket Issued & Sent via WhatsApp!");
        onSuccess(passport.id, 'ticket_status', 'ISSUE');
        onClose();
    } catch (err: any) { toast.error(err.message); } 
    finally { setUploading(false); }
  };

  // ==========================================
  // 🚀 TRAINING & FINGER UPLOAD LOGIC
  // ==========================================
  const handleSaveTrainingFinger = async () => {
    if (!trainingFile && !fingerFile) return toast.error("Please upload at least one document.");
    setUploading(true);
    try {
        if (trainingFile) {
            const tName = `Training_${passport.passport_no}_${Date.now()}.${trainingFile.name.split('.').pop()}`;
            await supabase.storage.from('tickets').upload(tName, trainingFile);
        }
        if (fingerFile) {
            const fName = `Finger_${passport.passport_no}_${Date.now()}.${fingerFile.name.split('.').pop()}`;
            await supabase.storage.from('tickets').upload(fName, fingerFile);
        }

        await supabase.from('passport_list').update({ bmet_training_status: 'DONE' }).eq('id', passport.id);
        toast.success("✅ Training & Fingerprint Uploaded Successfully!");
        onSuccess(passport.id, 'bmet_training_status', 'DONE');
        onClose();
    } catch (err: any) { toast.error(err.message); } 
    finally { setUploading(false); }
  };

  // ==========================================
  // 🚀 MANPOWER UPLOAD LOGIC
  // ==========================================
  const handleSaveManpower = async () => {
      if (!manpowerDate || !manpowerPdf) return toast.error("Please provide date and upload PDF.");
      setUploading(true);
      try {
          const fileExt = manpowerPdf.name.split('.').pop();
          const fileName = `Manpower_${passport.passport_no}_${Date.now()}.${fileExt}`;
          const { error: uploadError } = await supabase.storage.from('tickets').upload(fileName, manpowerPdf);
          if (uploadError) throw new Error("Upload Failed");

          const pdfUrl = supabase.storage.from('tickets').getPublicUrl(fileName).data.publicUrl;
          const staffPhone = await getStaffPhone(passport.staff);

          if (staffPhone && staffPhone.length >= 13) {
              const message = `✅ *ম্যানপাওয়ার সম্পন্ন!*\n\nহ্যালো *${passport.staff}*,\nআপনার ক্লায়েন্ট *${passport.name}* (PP: *${passport.passport_no}*)-এর ম্যানপাওয়ার সফলভাবে সম্পন্ন হয়েছে।\n\n📅 *তারিখ:* ${manpowerDate}\n📄 *ম্যানপাওয়ার কপি:* মেসেজের সাথে যুক্ত করা হয়েছে।\n\n📌 *বিশেষ নির্দেশনা:* ক্লায়েন্টের সাথে কথা বলে দ্রুত ফ্লাইট দেওয়ার জন্য রেডি করুন।\n\nধন্যবাদ,\n*AL ISLAH INT. (RL-1628)*`;
              const instanceId = "instance165313";
              const token = "j4wmrhbthtv5m0w5";

              await fetch(`https://api.ultramsg.com/${instanceId}/messages/document`, {
                  method: 'POST', headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ token, to: staffPhone, document: pdfUrl, filename: `${passport.name}_Manpower.pdf`, caption: message })
              });
          }

          await supabase.from('passport_list').update({ bmet_status: 'COMPLETE' }).eq('id', passport.id);
          toast.success("Manpower Completed & Sent via WhatsApp!");
          onSuccess(passport.id, 'bmet_status', 'COMPLETE');
          onClose();
      } catch (err: any) { toast.error(err.message); } 
      finally { setUploading(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white w-full max-w-sm rounded-[2rem] shadow-2xl overflow-hidden scale-in-95 border border-gray-100">
        <div className="bg-slate-900 p-6 text-white flex justify-between items-center">
          <div>
            <p className="text-[9px] text-gray-400 uppercase font-black tracking-widest mb-1">Updating Stage</p>
            <h3 className="font-black text-xl text-white">{columnData?.label || "Update"}</h3>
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
          ) : editingField === 'visa_status' ? (
            // =====================================
            // 🚀 VISA UPLOAD UI
            // =====================================
            <div className="space-y-5">
                <div className="bg-emerald-50 border border-emerald-100 p-4 rounded-xl text-emerald-800 text-xs font-bold leading-relaxed mb-4">
                    Upon confirming, the PDF Visa copy and issue date will be sent to the assigned staff via WhatsApp.
                </div>
                <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest ml-1">Visa Issue Date</label>
                    <div className="relative">
                        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"><Calendar size={16}/></span>
                        <input type="date" required value={visaDate} onChange={(e) => setVisaDate(e.target.value)} className="w-full pl-12 pr-4 py-3.5 bg-gray-50 border border-gray-200 rounded-xl focus:border-emerald-500 focus:bg-white outline-none transition font-bold text-gray-800 text-sm cursor-pointer"/>
                    </div>
                </div>
                <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest ml-1">Upload Visa (PDF)</label>
                    <label className={`flex flex-col items-center justify-center p-6 border-2 border-dashed rounded-xl cursor-pointer transition-all text-center ${visaPdf ? 'border-emerald-400 bg-emerald-50' : 'border-gray-200 bg-gray-50 hover:bg-gray-100'}`}>
                        <FileText size={28} className={`mb-2 ${visaPdf ? 'text-emerald-500' : 'text-gray-400'}`} />
                        <span className="text-[11px] font-black text-gray-700 truncate w-full px-2">{visaPdf ? <span className="text-emerald-600">{visaPdf.name}</span> : "Tap to Upload PDF"}</span>
                        <input type="file" accept="application/pdf" onChange={(e) => { if(e.target.files) setVisaPdf(e.target.files[0]) }} className="hidden" />
                    </label>
                </div>
                <button onClick={handleSaveVisa} disabled={uploading} className="w-full mt-4 bg-emerald-600 text-white py-4 rounded-xl font-black hover:bg-emerald-700 transition shadow-lg active:scale-95 text-sm uppercase tracking-widest flex items-center justify-center gap-2 disabled:opacity-70">
                    {uploading ? <><Loader2 size={18} className="animate-spin"/> Processing...</> : <><Save size={18}/> Confirm & Issue Visa</>}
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
          ) : editingField === 'bmet_training_status' ? (
            <div className="space-y-5">
                <div className="bg-purple-50 border border-purple-100 p-4 rounded-xl text-purple-800 text-xs font-bold leading-relaxed mb-4">
                    Please upload the Training and Fingerprint documents to mark this step as complete.
                </div>
                <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                        <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest ml-1">Training Card</label>
                        <label className={`flex flex-col items-center justify-center p-4 border-2 border-dashed rounded-xl cursor-pointer transition-all text-center ${trainingFile ? 'border-purple-400 bg-purple-50' : 'border-gray-200 bg-gray-50 hover:bg-gray-100'}`}>
                            <FileText size={24} className={`mb-2 ${trainingFile ? 'text-purple-500' : 'text-gray-400'}`} />
                            <span className="text-[10px] font-black text-gray-700 truncate w-full px-2">{trainingFile ? <span className="text-purple-600">{trainingFile.name}</span> : "Upload File"}</span>
                            <input type="file" accept="image/*,application/pdf" onChange={(e) => { if(e.target.files) setTrainingFile(e.target.files[0]) }} className="hidden" />
                        </label>
                    </div>
                    <div className="space-y-1.5">
                        <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest ml-1">Fingerprint</label>
                        <label className={`flex flex-col items-center justify-center p-4 border-2 border-dashed rounded-xl cursor-pointer transition-all text-center ${fingerFile ? 'border-purple-400 bg-purple-50' : 'border-gray-200 bg-gray-50 hover:bg-gray-100'}`}>
                            <FileText size={24} className={`mb-2 ${fingerFile ? 'text-purple-500' : 'text-gray-400'}`} />
                            <span className="text-[10px] font-black text-gray-700 truncate w-full px-2">{fingerFile ? <span className="text-purple-600">{fingerFile.name}</span> : "Upload File"}</span>
                            <input type="file" accept="image/*,application/pdf" onChange={(e) => { if(e.target.files) setFingerFile(e.target.files[0]) }} className="hidden" />
                        </label>
                    </div>
                </div>
                <button onClick={handleSaveTrainingFinger} disabled={uploading} className="w-full mt-4 bg-purple-600 text-white py-4 rounded-xl font-black hover:bg-purple-700 transition shadow-lg active:scale-95 text-sm uppercase tracking-widest flex items-center justify-center gap-2 disabled:opacity-70">
                    {uploading ? <><Loader2 size={18} className="animate-spin"/> Uploading...</> : <><Save size={18}/> Submit Documents</>}
                </button>
            </div>
          ) : editingField === 'bmet_status' ? (
            // =====================================
            // 🚀 MANPOWER UPLOAD UI
            // =====================================
            <div className="space-y-5">
                <div className="bg-emerald-50 border border-emerald-100 p-4 rounded-xl text-emerald-800 text-xs font-bold leading-relaxed mb-4">
                    Upon confirming, the PDF document and details will be sent to the assigned staff via WhatsApp.
                </div>
                <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest ml-1">Manpower Date</label>
                    <div className="relative">
                        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"><Calendar size={16}/></span>
                        <input type="date" required value={manpowerDate} onChange={(e) => setManpowerDate(e.target.value)} className="w-full pl-12 pr-4 py-3.5 bg-gray-50 border border-gray-200 rounded-xl focus:border-emerald-500 focus:bg-white outline-none transition font-bold text-gray-800 text-sm cursor-pointer"/>
                    </div>
                </div>
                <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest ml-1">Upload Manpower (PDF)</label>
                    <label className={`flex flex-col items-center justify-center p-6 border-2 border-dashed rounded-xl cursor-pointer transition-all text-center ${manpowerPdf ? 'border-emerald-400 bg-emerald-50' : 'border-gray-200 bg-gray-50 hover:bg-gray-100'}`}>
                        <FileText size={28} className={`mb-2 ${manpowerPdf ? 'text-emerald-500' : 'text-gray-400'}`} />
                        <span className="text-[11px] font-black text-gray-700 truncate w-full px-2">{manpowerPdf ? <span className="text-emerald-600">{manpowerPdf.name}</span> : "Tap to Upload PDF"}</span>
                        <input type="file" accept="application/pdf" onChange={(e) => { if(e.target.files) setManpowerPdf(e.target.files[0]) }} className="hidden" />
                    </label>
                </div>
                <button onClick={handleSaveManpower} disabled={uploading} className="w-full mt-4 bg-emerald-600 text-white py-4 rounded-xl font-black hover:bg-emerald-700 transition shadow-lg active:scale-95 text-sm uppercase tracking-widest flex items-center justify-center gap-2 disabled:opacity-70">
                    {uploading ? <><Loader2 size={18} className="animate-spin"/> Processing...</> : <><Save size={18}/> Confirm & Issue Manpower</>}
                </button>
            </div>
          ) : editingField === 'takamol_status' ? (
            // =====================================
            // 🚀 TAKAMOL UPLOAD UI
            // =====================================
            <div className="space-y-4">
              {currentOptions.map((opt, i) => {
                  const isPositive = opt.startsWith("PASSED");
                  const isWarning = ["IN-PROGRESS", "PROCESSING", "UNDER REVIEW"].includes(opt);
                  
                  const activeClass = isPositive ? 'bg-green-600 text-white border-green-700 shadow-md' : isWarning ? 'bg-yellow-500 text-white border-yellow-600 shadow-md' : 'bg-red-600 text-white border-red-700 shadow-md';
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
              
              {/* TAKAMOL PDF UPLOAD (Only if PASSED is selected) */}
              {selectedStatus.startsWith("PASSED FOR") && (
                  <div className="mt-4 space-y-1.5 animate-in fade-in">
                       <label className="text-[10px] font-black text-gray-500 uppercase ml-1">Upload Takamol PDF (Optional)</label>
                       <label className="flex flex-col items-center justify-center p-6 border-2 border-dashed rounded-xl cursor-pointer bg-gray-50 hover:bg-gray-100">
                           <FileText size={24} className={takamolPdf ? 'text-blue-500' : 'text-gray-400'} />
                           <span className="text-[11px] font-black mt-2 text-center w-full truncate px-2">{takamolPdf ? takamolPdf.name : 'Tap to Upload PDF'}</span>
                           <input type="file" accept="application/pdf" onChange={(e) => { if(e.target.files) setTakamolPdf(e.target.files[0]) }} className="hidden" />
                       </label>
                  </div>
              )}

              <button onClick={handleSaveTakamol} disabled={!selectedStatus || uploading} className="w-full mt-6 bg-slate-900 disabled:bg-slate-400 text-white py-4 rounded-xl font-black hover:bg-black transition shadow-lg active:scale-95 text-sm uppercase tracking-widest flex items-center justify-center gap-2">
                {uploading ? <Loader2 size={18} className="animate-spin"/> : <Save size={18}/>} Save Takamol
              </button>
            </div>
          ) : (
            <>
              {currentOptions.map((opt, i) => {
                  const isPositive = ["FIT", "DONE", "YES", "UPDATED", "COMPLETE", "ISSUE"].includes(opt);
                  const isWarning = ["IN-PROGRESS", "PROCESSING", "UNDER REVIEW"].includes(opt);
                  
                  const activeClass = isPositive ? 'bg-green-600 text-white border-green-700 shadow-md' : isWarning ? 'bg-yellow-500 text-white border-yellow-600 shadow-md' : 'bg-red-600 text-white border-red-700 shadow-md';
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