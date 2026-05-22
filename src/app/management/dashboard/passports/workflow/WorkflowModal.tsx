"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { X, Save, Loader2, AlertCircle } from "lucide-react";
import toast from "react-hot-toast";

// 🚀 ইম্পোর্ট করা হলো নতুন কম্পোনেন্টগুলো
import { getStaffPhone, uploadPdfToTickets, sendWaDocument, sendWaImage, sendWaText } from "./workflowUtils";
import { UploadField, DateField, TimeField, StatusButtons, NoticeBox } from "./WorkflowForms";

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

export default function WorkflowModal({ isOpen, onClose, onSuccess, passport, editingField, currentStatus, workflowColumns }: WorkflowModalProps) {
  const [selectedStatus, setSelectedStatus] = useState("");
  const [uploading, setUploading] = useState(false);

  // Form States
  const [flightDate, setFlightDate] = useState("");
  const [ticketPdf, setTicketPdf] = useState<File | null>(null);
  const [tasheerDate, setTasheerDate] = useState("");
  const [tasheerTime, setTasheerTime] = useState("");
  const [tasheerPdf, setTasheerPdf] = useState<File | null>(null);
  
  // Takamol Ticket States
  const [takamolTicketDate, setTakamolTicketDate] = useState("");
  const [takamolTicketTime, setTakamolTicketTime] = useState("");
  const [takamolTicketCenter, setTakamolTicketCenter] = useState("");
  const [takamolTicketPdf, setTakamolTicketPdf] = useState<File | null>(null);

  const [takamolPdf, setTakamolPdf] = useState<File | null>(null);
  const [trainingFile, setTrainingFile] = useState<File | null>(null);
  const [fingerFile, setFingerFile] = useState<File | null>(null);
  const [manpowerDate, setManpowerDate] = useState("");
  const [manpowerPdf, setManpowerPdf] = useState<File | null>(null);
  const [visaDate, setVisaDate] = useState("");
  const [visaPdf, setVisaPdf] = useState<File | null>(null);
  
  const [requestMofa, setRequestMofa] = useState(true);

  const columnData = workflowColumns.find(col => col.key === editingField);
  const currentOptions = columnData ? columnData.options : [];

  const getSafeFileName = (baseName: string) => {
      const safeName = passport?.name ? passport.name.replace(/[^a-zA-Z0-9]/g, '_') : 'Client';
      return `${safeName}_${baseName}.pdf`;
  };

  useEffect(() => {
    if (isOpen) {
      setFlightDate(""); setTicketPdf(null); setTakamolPdf(null);
      setManpowerDate(""); setManpowerPdf(null); setTrainingFile(null); setFingerFile(null);
      setVisaDate(""); setVisaPdf(null); 
      setRequestMofa(true); 
      setTakamolTicketDate(""); setTakamolTicketTime(""); setTakamolTicketCenter(""); setTakamolTicketPdf(null);
      
      if ((editingField === 'tasheer_status' || editingField === 'takamol_ticket_status') && currentStatus?.includes('|')) {
          const dtStr = currentStatus.split('|')[1];
          if (dtStr) {
              const [d, t] = dtStr.split('T');
              if (editingField === 'tasheer_status') {
                  setTasheerDate(d); setTasheerTime(t ? t.substring(0, 5) : "");
              } else {
                  setTakamolTicketDate(d); setTakamolTicketTime(t ? t.substring(0, 5) : "");
              }
          }
      } else {
          setTasheerDate(""); setTasheerTime("");
      }
      setTasheerPdf(null);
      setSelectedStatus(currentStatus?.startsWith('SCHEDULED|') || currentStatus?.startsWith('DONE|') ? "" : (currentStatus || ""));
    }
  }, [isOpen, editingField, currentStatus]);

  if (!isOpen || !passport) return null;

  const updateDB = async (status: string) => {
    setUploading(true);
    const { error } = await supabase.from('passport_list').update({ [editingField]: status }).eq('id', passport.id);
    if (!error) { toast.success("Status Updated!"); onSuccess(passport.id, editingField, status); onClose(); }
    else { toast.error("System Error!"); }
    setUploading(false);
  };

  const handleSaveMedical = async () => {
    if (selectedStatus !== "FIT") return toast.error("Please select FIT.");
    setUploading(true);
    try {
        await supabase.from('passport_list').update({ medical_status: 'FIT' }).eq('id', passport.id);
        
        const staffPhone = await getStaffPhone(passport.staff);
        const { data: pData } = await supabase.from('passport_list').select('mobile').eq('id', passport.id).maybeSingle();
        
        if (pData?.mobile) {
            let cp = pData.mobile.replace(/\D/g, "");
            if (cp.startsWith("01")) cp = "88" + cp;
            
            const displayPhone = staffPhone?.startsWith("88") ? staffPhone.substring(2) : staffPhone;
            const smsText = `অভিনন্দন! আপনি গামকা মেডিকেলে ফিট হয়েছেন। পরবর্তী ধাপের জন্য আপনার এজেন্ট ${passport.staff}-এর সাথে যোগাযোগ করুন।${displayPhone ? ` কলঃ ${displayPhone}` : ""}`;
            
            const smsUrl = `https://bulksmsbd.net/api/smsapi?api_key=HQhy3vfn2LSgTHE8RSSw&type=unicode&number=${cp}&senderid=8809648904790&message=${encodeURIComponent(smsText)}`;
            fetch(smsUrl).catch(() => {});
        }
        toast.success("Medical FIT & SMS Sent to client!");
        onSuccess(passport.id, 'medical_status', 'FIT');
        onClose();
    } catch (err) { toast.error("Error occurred"); } finally { setUploading(false); }
  };

  const handleSaveTakamolTicket = async () => {
    if (!selectedStatus) return toast.error("Please select a Takamol Profession.");
    if (!takamolTicketDate || !takamolTicketTime || !takamolTicketCenter || !takamolTicketPdf) return toast.error("Missing fields!");
    setUploading(true);
    try {
        const pdfUrl = await uploadPdfToTickets(takamolTicketPdf, "TakamolTicket", passport.passport_no);
        const staffPhone = await getStaffPhone(passport.staff);
        
        if (staffPhone) {
            const msg = `🎟️ *তাকামুল টেস্ট শিডিউল*\n\nআপনার ক্লায়েন্ট: *${passport.name}*\nপাসপোর্ট নং: *${passport.passport_no}*\nতাকামুল পেশা: *${selectedStatus}*\n\n*${takamolTicketDate}* তারিখ *${takamolTicketTime}* টায় *${takamolTicketCenter}* সেন্টারে তাকামুল টিকেট তোলা হয়েছে।\n\n📌 দয়া করে আপনার ক্লায়েন্টকে ১ দিন আগে উপস্থিত থাকার জন্য বিশেষভাবে বলা হল।`;
            await sendWaDocument(staffPhone, pdfUrl, getSafeFileName("Takamol_Ticket"), msg);
        }
        
        const scheduledTime = new Date(`${takamolTicketDate}T${takamolTicketTime}:00`);
        const finalStatus = new Date() >= scheduledTime ? `DONE|${takamolTicketDate}T${takamolTicketTime}:00` : `SCHEDULED|${takamolTicketDate}T${takamolTicketTime}:00`;

        await supabase.from('passport_list').update({ takamol_ticket_status: finalStatus }).eq('id', passport.id);
        toast.success("Takamol Ticket Uploaded & Sent!");
        onSuccess(passport.id, 'takamol_ticket_status', finalStatus);
        onClose();
    } catch (err: any) { toast.error(err.message); } finally { setUploading(false); }
  };

  const handleSaveTakamol = async () => {
      if (!selectedStatus) return toast.error("Please select an option.");
      setUploading(true);
      try {
          let pdfUrl = null;
          const isTakamolPassed = ["LOAD-UNLOAD WORKER", "WAREHOUSE WORKER", "TRANSPORT CAR WORKER", "PACKAGING WORKER"].includes(selectedStatus);

          if (isTakamolPassed && takamolPdf) {
              pdfUrl = await uploadPdfToTickets(takamolPdf, "Takamol", passport.passport_no);
          }

          await supabase.from('passport_list').update({ takamol_status: selectedStatus }).eq('id', passport.id);

          if (isTakamolPassed) {
              const profession = selectedStatus; 
              
              if (requestMofa) {
                  const mofaPhone = "8801326767701"; 

                  const todayDate = new Date().toISOString().split("T")[0];
                  const savedDate = localStorage.getItem("takamol_serial_date");
                  let currentSerial = 1;

                  if (savedDate === todayDate) {
                      currentSerial = parseInt(localStorage.getItem("takamol_serial_count") || "0") + 1;
                  }

                  localStorage.setItem("takamol_serial_date", todayDate);
                  localStorage.setItem("takamol_serial_count", currentSerial.toString());

                  const toBn = (num: number) => num.toString().replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[parseInt(d)]);
                  const serialText = `${toBn(currentSerial)}নং`;

                  const msgMofa = `✅ *তাকামুল সম্পন্ন (${serialText})*\n\n👤 নাম: ${passport.name}\n🛂 পাসপোর্ট নং: ${passport.passport_no}\n💼 পেশা: *${profession}*\n\n📌 অনুগ্রহ করে মোফা (MOFA) সম্পন্ন করে দ্রুত তাসির ফিঙ্গার শিডিউল তুলে দিন। ধন্যবাদ।`;
                  
                  const { data: media } = await supabase.from('passport_list').select('passport_scan, person_photo').eq('id', passport.id).maybeSingle();

                  if (media?.passport_scan) await sendWaImage(mofaPhone, media.passport_scan, msgMofa);
                  else await sendWaText(mofaPhone, msgMofa);
              }

              if (pdfUrl) {
                  const staffPhone = await getStaffPhone(passport.staff);
                  if (staffPhone) await sendWaDocument(staffPhone, pdfUrl, getSafeFileName("Takamol"), `✅ *তাকামুল সম্পন্ন!*\n\nআপনার ক্লায়েন্ট *${passport.name}* (PP: *${passport.passport_no}*)-এর তাকামুল সফলভাবে সম্পন্ন হয়েছে।`);
              }
          }
          toast.success("Takamol Status Updated!");
          onSuccess(passport.id, 'takamol_status', selectedStatus);
          onClose();
      } catch (err: any) { toast.error(err.message); } finally { setUploading(false); }
  };

  const handleSaveTasheer = async () => {
    if (!tasheerDate || !tasheerTime || !tasheerPdf) return toast.error("Missing fields");
    setUploading(true);
    try {
        const pdfUrl = await uploadPdfToTickets(tasheerPdf, "Tasheer", passport.passport_no);
        const staffPhone = await getStaffPhone(passport.staff);
        if (staffPhone) {
            await sendWaDocument(staffPhone, pdfUrl, getSafeFileName("Tasheer"), `🗓️ *তাসির ফিঙ্গার শিডিউল*\n\n👤 নাম: ${passport.name}\n🛂 পাসপোর্ট নং: ${passport.passport_no}\n📅 তারিখ: ${tasheerDate}\n⏰ সময়: ${tasheerTime}\n\n📌 অনুগ্রহ করে ক্লায়েন্টকে নির্ধারিত সময়ে 'Jamuna Future Park'-এ উপস্থিত থাকতে নির্দেশ দিন।`);
        }
        
        const extraMofaPhone = "8801715269711";
        const extraMofaMessage = `✅ *মোফা সম্পন্ন!*\n\n👤 যাত্রীর নাম: ${passport.name}\n🛂 পাসপোর্ট নং: ${passport.passport_no}\n📅 মোফা তারিখ: ${tasheerDate}\n\n📌 এর মোফা সম্পূর্ণ হয়েছে। দয়া করে অফিস থেকে মোফা ও মেডিকেল স্লিপ সংগ্রহ করে দ্রুত ফিট কার্ডটি আপডেট করার জন্য বলা হল।`;
        await sendWaText(extraMofaPhone, extraMofaMessage);
        
        const scheduledTime = new Date(`${tasheerDate}T${tasheerTime}:00`);
        const finalStatus = new Date() >= scheduledTime ? `DONE|${tasheerDate}T${tasheerTime}:00` : `SCHEDULED|${tasheerDate}T${tasheerTime}:00`;

        await supabase.from('passport_list').update({ tasheer_status: finalStatus, mofa_status: finalStatus }).eq('id', passport.id);
        toast.success("Tasheer Scheduled!");
        onSuccess(passport.id, 'tasheer_status', finalStatus);
        onClose();
    } catch (err: any) { toast.error(err.message); } finally { setUploading(false); }
  };

  const handleSaveVisa = async () => {
    if (!visaDate || !visaPdf) return toast.error("Missing fields");
    setUploading(true);
    try {
        const pdfUrl = await uploadPdfToTickets(visaPdf, "Visa", passport.passport_no);
        const staffPhone = await getStaffPhone(passport.staff);
        if (staffPhone) {
            await sendWaDocument(staffPhone, pdfUrl, getSafeFileName("Visa"), `✅ *ভিসা ইস্যু সম্পন্ন!*\n\n👤 নাম: ${passport.name}\n🛂 পাসপোর্ট নং: ${passport.passport_no}\n📅 ইস্যুর তারিখ: ${visaDate}\n\n📌 অনুগ্রহ করে দ্রুত BMET ট্রেনিং ও ফিঙ্গারপ্রিন্ট সম্পন্ন করার ব্যবস্থা করুন। ধন্যবাদ।`);
        }
        await supabase.from('passport_list').update({ 
            visa_status: 'DONE', 
            visa_issued_date: visaDate,
            status: 'Visa Issued' 
        }).eq('id', passport.id);
        
        toast.success("Visa Issued & Moved to Visa Issued Page!");
        onSuccess(passport.id, 'visa_status', 'DONE');
        onClose();
    } catch (err: any) { toast.error(err.message); } finally { setUploading(false); }
  };

  const handleSaveTrainingFinger = async () => {
    if (!trainingFile && !fingerFile) return toast.error("Upload at least one doc");
    setUploading(true);
    try {
        let trainingUrl = null;
        let fingerUrl = null;

        if (trainingFile) trainingUrl = await uploadPdfToTickets(trainingFile, "Training", passport.passport_no);
        if (fingerFile) fingerUrl = await uploadPdfToTickets(fingerFile, "Finger", passport.passport_no);
        
        await supabase.from('passport_list').update({ bmet_training_status: 'DONE' }).eq('id', passport.id);

        const targetPhone = "8801813382455";
        
        const mainMessage = `✅ *ট্রেনিং ও ফিঙ্গারপ্রিন্ট সম্পন্ন*\n\n👤 নাম: ${passport.name}\n🛂 পাসপোর্ট নং: ${passport.passport_no}\n\n📌 ক্লায়েন্টের BMET ট্রেনিং ও ফিঙ্গারপ্রিন্ট সফলভাবে সম্পন্ন হয়েছে। অনুগ্রহ করে ম্যানপাওয়ার (Manpower) প্রক্রিয়ার কাজ শুরু করুন। ধন্যবাদ।`;

        if (trainingUrl) {
            const caption = fingerUrl ? "📄 BMET Training Card" : mainMessage; 
            if (trainingFile?.type.startsWith('image/')) await sendWaImage(targetPhone, trainingUrl, caption);
            else await sendWaDocument(targetPhone, trainingUrl, getSafeFileName("Training"), caption);
        }

        if (fingerUrl) {
            const caption = mainMessage; 
            if (fingerFile?.type.startsWith('image/')) await sendWaImage(targetPhone, fingerUrl, caption);
            else await sendWaDocument(targetPhone, fingerUrl, getSafeFileName("Fingerprint"), caption);
        }

        toast.success("Training Uploaded & Sent!");
        onSuccess(passport.id, 'bmet_training_status', 'DONE');
        onClose();
    } catch (err: any) { toast.error(err.message); } finally { setUploading(false); }
  };

  const handleSaveManpower = async () => {
      if (!manpowerDate || !manpowerPdf) return toast.error("Missing fields");
      setUploading(true);
      try {
          const pdfUrl = await uploadPdfToTickets(manpowerPdf, "Manpower", passport.passport_no);
          const staffPhone = await getStaffPhone(passport.staff);
          if (staffPhone) {
              await sendWaDocument(staffPhone, pdfUrl, getSafeFileName("Manpower"), `✅ *ম্যানপাওয়ার সম্পন্ন!*\n\n👤 নাম: ${passport.name}\n🛂 পাসপোর্ট নং: ${passport.passport_no}\n📅 তারিখ: ${manpowerDate}\n\n📌 ক্লায়েন্টের ম্যানপাওয়ার সম্পন্ন হয়েছে। ফ্লাইটের প্রস্তুতির জন্য দ্রুত পদক্ষেপ নিন। ধন্যবাদ।`);
          }
          await supabase.from('passport_list').update({ bmet_status: 'COMPLETE' }).eq('id', passport.id);
          toast.success("Manpower Completed!");
          onSuccess(passport.id, 'bmet_status', 'COMPLETE');
          onClose();
      } catch (err: any) { toast.error(err.message); } finally { setUploading(false); }
  };

  const handleSaveTicket = async () => {
    if (!flightDate || !ticketPdf) return toast.error("Missing fields");
    setUploading(true);
    try {
        const pdfUrl = await uploadPdfToTickets(ticketPdf, "Ticket", passport.passport_no);
        const staffPhone = await getStaffPhone(passport.staff);
        if (staffPhone) {
            await sendWaDocument(staffPhone, pdfUrl, getSafeFileName("Ticket"), `✈️ *টিকেট ইস্যু সম্পন্ন!*\n\n👤 নাম: ${passport.name}\n🛂 পাসপোর্ট নং: ${passport.passport_no}\n📅 ফ্লাইটের তারিখ: ${flightDate}\n\n📌 অনুগ্রহ করে প্যাসেঞ্জারকে দ্রুত টিকেট বুঝিয়ে দিন এবং ফ্লাইটের প্রস্তুতি নিতে বলুন। শুভযাত্রা! 🌍`);
        }
        await supabase.from('passport_list').update({ ticket_status: 'ISSUE' }).eq('id', passport.id);
        
        // 🚀 NEW: Add to Flight Ikama Queue for auto message after 12 hours
        const queue = JSON.parse(localStorage.getItem('flight_ikama_queue') || '[]');
        queue.push({ id: passport.id, name: passport.name, passport_no: passport.passport_no, flight_date: flightDate });
        localStorage.setItem('flight_ikama_queue', JSON.stringify(queue));

        toast.success("Ticket Issued & Added to Flight Queue!");
        onSuccess(passport.id, 'ticket_status', 'ISSUE');
        onClose();
    } catch (err: any) { toast.error(err.message); } finally { setUploading(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
      <div className="bg-white w-full max-w-sm rounded-[2rem] shadow-2xl overflow-hidden scale-in-95 border border-gray-100 flex flex-col max-h-[90vh]">
        <div className="bg-slate-900 p-6 text-white flex justify-between items-center shrink-0">
          <div><p className="text-[9px] text-gray-400 uppercase tracking-widest mb-1">Updating Stage</p><h3 className="font-black text-xl">{columnData?.label || "Update"}</h3></div>
          <button onClick={onClose} className="hover:text-red-500 w-8 h-8 flex items-center justify-center transition"><X size={18}/></button>
        </div>
        
        <div className="p-6 space-y-4 overflow-y-auto flex-1">
          
          {editingField === 'ticket_status' && (
            <div className="space-y-4">
                <NoticeBox color="blue" text="PDF ticket and flight details will be sent to the assigned staff via WhatsApp." />
                <DateField label="Flight Date" value={flightDate} setValue={setFlightDate} />
                <UploadField label="Upload Ticket (PDF)" file={ticketPdf} setFile={setTicketPdf} iconColor="text-blue-500" />
                <ActionButton label="Confirm & Issue Ticket" onClick={handleSaveTicket} loading={uploading} color="blue" />
            </div>
          )}

          {editingField === 'visa_status' && (
            <div className="space-y-4">
                <NoticeBox color="emerald" text="Visa PDF will be sent to the assigned staff via WhatsApp." />
                <DateField label="Visa Issue Date" value={visaDate} setValue={setVisaDate} />
                <UploadField label="Upload Visa (PDF)" file={visaPdf} setFile={setVisaPdf} iconColor="text-emerald-500" />
                <ActionButton label="Confirm & Issue Visa" onClick={handleSaveVisa} loading={uploading} color="emerald" />
            </div>
          )}

          {editingField === 'takamol_ticket_status' && (
            <div className="space-y-4">
                <NoticeBox color="indigo" text="Takamol PDF test ticket and details will be sent to the staff." />
                
                <StatusButtons options={currentOptions} selectedStatus={selectedStatus} setSelectedStatus={setSelectedStatus} />
                
                <div className="grid grid-cols-2 gap-4 mt-2">
                    <DateField label="Exam Date" value={takamolTicketDate} setValue={setTakamolTicketDate} />
                    <TimeField label="Exam Time" value={takamolTicketTime} setValue={setTakamolTicketTime} />
                </div>

                <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest ml-1">Center Name</label>
                    <select
                        value={takamolTicketCenter}
                        onChange={(e) => setTakamolTicketCenter(e.target.value)}
                        className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold text-gray-800 outline-none focus:ring-2 focus:ring-indigo-500 transition-all cursor-pointer"
                    >
                        <option value="">Select Center...</option>
                        <option value="Noakhali Technical Training Centre">Noakhali Technical Training Centre.</option>
                        <option value="Bogura Technical Training Centre">Bogura Technical Training Centre.</option>
                        <option value="Narsingdi Technical Training Center">Narsingdi Technical Training Center.</option>
                        <option value="Bangladesh German TTC. Mirpur -2">Bangladesh German TTC. Mirpur -2,</option>
                        <option value="Bangladesh Korea TTC Chattogram">Bangladesh Korea TTC Chattogram.</option>
                    </select>
                </div>

                <UploadField label="Upload Test Ticket (PDF)" file={takamolTicketPdf} setFile={setTakamolTicketPdf} iconColor="text-indigo-500" />
                <ActionButton label="Submit & Send Ticket" onClick={handleSaveTakamolTicket} loading={uploading} color="indigo" />
            </div>
          )}

          {editingField === 'tasheer_status' && (
            <div className="space-y-4">
                <NoticeBox color="indigo" text="Tasheer schedule will be sent to the assigned staff." />
                <div className="grid grid-cols-2 gap-4">
                    <DateField label="Date" value={tasheerDate} setValue={setTasheerDate} />
                    <TimeField label="Time" value={tasheerTime} setValue={setTasheerTime} />
                </div>
                <UploadField label="Upload Schedule (PDF)" file={tasheerPdf} setFile={setTasheerPdf} iconColor="text-indigo-500" />
                <ActionButton label="Send Schedule" onClick={handleSaveTasheer} loading={uploading} color="indigo" />
                <button onClick={() => updateDB("MISSED")} className="w-full bg-red-50 text-red-600 border border-red-100 py-3 rounded-xl font-black uppercase text-xs flex justify-center gap-2"><AlertCircle size={16}/> Mark as MISSED</button>
            </div>
          )}

          {editingField === 'bmet_training_status' && (
            <div className="space-y-4">
                <NoticeBox color="purple" text="Please upload Training and Fingerprint documents." />
                <div className="grid grid-cols-2 gap-4">
                    <UploadField label="Training Card" file={trainingFile} setFile={setTrainingFile} accept="image/*,application/pdf" iconColor="text-purple-500" />
                    <UploadField label="Fingerprint" file={fingerFile} setFile={setFingerFile} accept="image/*,application/pdf" iconColor="text-purple-500" />
                </div>
                <ActionButton label="Submit Documents" onClick={handleSaveTrainingFinger} loading={uploading} color="purple" />
            </div>
          )}

          {editingField === 'bmet_status' && (
            <div className="space-y-4">
                <NoticeBox color="emerald" text="Manpower PDF will be sent to the staff via WhatsApp." />
                <DateField label="Manpower Date" value={manpowerDate} setValue={setManpowerDate} />
                <UploadField label="Upload Manpower (PDF)" file={manpowerPdf} setFile={setManpowerPdf} iconColor="text-emerald-500" />
                <ActionButton label="Confirm & Issue Manpower" onClick={handleSaveManpower} loading={uploading} color="emerald" />
            </div>
          )}

          {editingField === 'takamol_status' && (
            <div className="space-y-4">
                <StatusButtons options={currentOptions} selectedStatus={selectedStatus} setSelectedStatus={setSelectedStatus} />
                {["LOAD-UNLOAD WORKER", "WAREHOUSE WORKER", "TRANSPORT CAR WORKER", "PACKAGING WORKER"].includes(selectedStatus) && (
                    <>
                        <UploadField label="Upload Takamol Result PDF (Optional)" file={takamolPdf} setFile={setTakamolPdf} iconColor="text-blue-500" />
                        
                        <label className="flex items-center gap-3 text-sm font-bold text-gray-700 cursor-pointer bg-blue-50 p-3.5 rounded-xl border border-blue-100 transition-all hover:bg-blue-100">
                            <input 
                                type="checkbox" 
                                checked={requestMofa} 
                                onChange={(e) => setRequestMofa(e.target.checked)} 
                                className="w-5 h-5 text-blue-600 rounded border-gray-300 focus:ring-blue-500"
                            />
                            Request MOFA & Finger (মেসেজ পাঠান)
                        </label>
                    </>
                )}
                <ActionButton label="Save Takamol Result" onClick={handleSaveTakamol} loading={uploading} disabled={!selectedStatus} color="slate" />
            </div>
          )}

          {editingField === 'medical_status' && (
            <div className="space-y-4">
                <StatusButtons isMedical={true} selectedStatus={selectedStatus} setSelectedStatus={setSelectedStatus} />
                <ActionButton label="Save Medical" onClick={handleSaveMedical} loading={uploading} disabled={!selectedStatus} color="slate" />
            </div>
          )}

          {/* Regular Fallback */}
          {!['ticket_status','visa_status','tasheer_status','bmet_training_status','bmet_status','takamol_status','medical_status','takamol_ticket_status'].includes(editingField) && (
            <div className="space-y-4">
                <StatusButtons options={currentOptions} selectedStatus={selectedStatus} setSelectedStatus={setSelectedStatus} />
                <ActionButton label="Save Status" onClick={() => updateDB(selectedStatus)} loading={uploading} disabled={!selectedStatus} color="slate" />
            </div>
          )}

        </div>
      </div>
    </div>
  );
}

function ActionButton({ label, onClick, loading, color, disabled = false }: any) {
    const colorClasses: any = {
        blue: "bg-blue-600 hover:bg-blue-700", emerald: "bg-emerald-600 hover:bg-emerald-700",
        indigo: "bg-indigo-600 hover:bg-indigo-700", purple: "bg-purple-600 hover:bg-purple-700",
        slate: "bg-slate-900 hover:bg-black"
    };
    return (
        <button onClick={onClick} disabled={loading || disabled} className={`w-full text-white py-4 rounded-xl font-black uppercase text-sm flex justify-center gap-2 transition disabled:opacity-70 ${colorClasses[color]}`}>
            {loading ? <Loader2 size={18} className="animate-spin"/> : <Save size={18}/>} {label}
        </button>
    );
}