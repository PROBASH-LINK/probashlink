// ফাইল পাথ: src/app/management/dashboard/passports/workflow/useWorkflowLogic.ts
"use client";

import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import toast from "react-hot-toast";
import { getStaffPhone, uploadPdfToTickets, sendWaDocument, sendWaImage, sendWaText } from "./workflowUtils";
import { toPng } from 'html-to-image'; 

export const ASSIGNED_PERSONS: Record<string, { name: string, phone: string, label: string }> = {
    "RASHAD": { name: "RASHAD", phone: "+966571646879", label: "Others Work: RASHAD" },
    "SANY": { name: "SANY", phone: "+966545267691", label: "Food Delivery Work: SANY" },
    "SHAWON": { name: "SAWON", phone: "+966578245124", label: "Food Delivery Work: SAWON" },
    "MEHEDI": { name: "MEHEDI", phone: "+966531195711", label: "Others Work: MEHEDI" }
};

const toBnNum = (num: number | string) => {
  const bnDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return num.toString().replace(/\d/g, (d) => bnDigits[parseInt(d)]);
};

export function useWorkflowLogic({ isOpen, passport, editingField, currentStatus, onSuccess, onClose }: any) {
  const [selectedStatus, setSelectedStatus] = useState("");
  const [uploading, setUploading] = useState(false);

  const takamolReceiptRef = useRef<HTMLDivElement>(null);
  const manpowerReceiptRef = useRef<HTMLDivElement>(null);

  const [medicalDate, setMedicalDate] = useState("");
  const [flightDate, setFlightDate] = useState("");
  const [ticketPdf, setTicketPdf] = useState<File | null>(null);
  const [assignedPersonKey, setAssignedPersonKey] = useState(""); 

  const [tasheerDate, setTasheerDate] = useState("");
  const [tasheerTime, setTasheerTime] = useState("");
  const [tasheerPdf, setTasheerPdf] = useState<File | null>(null);

  const [takamolFee, setTakamolFee] = useState("");
  const [takamolType, setTakamolType] = useState("Normal"); 
  const [takamolPdf, setTakamolPdf] = useState<File | null>(null);

  const [manpowerType, setManpowerType] = useState("Contact"); 
  const [manpowerFee, setManpowerFee] = useState("");
  const [trainingFile, setTrainingFile] = useState<File | null>(null);
  const [fingerFile, setFingerFile] = useState<File | null>(null);
  
  const [manpowerDate, setManpowerDate] = useState("");
  const [manpowerPdf, setManpowerPdf] = useState<File | null>(null);
  const [visaDate, setVisaDate] = useState("");
  const [visaPdf, setVisaPdf] = useState<File | null>(null);
  
  const [requestMofa, setRequestMofa] = useState(true);
  const [mofaOffice, setMofaOffice] = useState("AL ISLAH INT");

  const getSafeFileName = (baseName: string) => {
      const safeName = passport?.name ? passport.name.replace(/[^a-zA-Z0-9]/g, '_') : 'Client';
      return `${safeName}_${baseName}.pdf`;
  };

  useEffect(() => {
    if (isOpen && passport) {
      setFlightDate(passport?.flight_date || ""); 
      setTicketPdf(null); 
      setAssignedPersonKey(""); 
      setTakamolPdf(null);
      setManpowerDate(""); 
      setManpowerPdf(null); 
      setTrainingFile(null); 
      setFingerFile(null);
      
      if (editingField === 'visa_status' && passport?.visa_issued_date) {
          setVisaDate(passport.visa_issued_date.split('T')[0]);
      } else {
          setVisaDate(""); 
      }
      setVisaPdf(null); 
      
      setRequestMofa(true); 
      setMofaOffice(passport?.processing_office || "AL ISLAH INT"); 
      
      setTakamolFee(passport?.takamol_fee || "");
      setTakamolType(passport?.takamol_type || "Normal");

      if (passport?.id) {
        supabase.from('passport_list')
          .select('takamol_type, takamol_fee')
          .eq('id', passport.id)
          .maybeSingle()
          .then(({ data }) => {
            if (data?.takamol_type) {
              setTakamolType(data.takamol_type);
              passport.takamol_type = data.takamol_type;
            }
          });
      }

      setManpowerType("Contact");
      setManpowerFee(passport?.manpower_fee || "");
      
      if (editingField === 'medical_status' && passport?.medical_date) {
          setMedicalDate(passport.medical_date.split('T')[0]);
      } else {
          setMedicalDate("");
      }
      
      if (editingField === 'tasheer_status' && currentStatus?.includes('|')) {
          const dtStr = currentStatus.split('|')[1];
          if (dtStr) {
              const [d, t] = dtStr.split('T');
              setTasheerDate(d); 
              setTasheerTime(t ? t.substring(0, 5) : "");
          }
      } else {
          setTasheerDate(""); 
          setTasheerTime("");
      }
      setTasheerPdf(null);
      setSelectedStatus(currentStatus?.startsWith('SCHEDULED|') || currentStatus?.startsWith('DONE|') ? "" : (currentStatus || ""));
    }
  }, [isOpen, editingField, currentStatus, passport]);

  const updateDB = async (status: string) => {
    setUploading(true);
    try {
        const { error } = await supabase.from('passport_list').update({ [editingField]: status }).eq('id', passport.id);
        if (error) throw error;
        toast.success("Status Updated!"); 
        onSuccess(passport.id, editingField, status); 
        onClose();
    } catch (err: any) {
        toast.error("System Error!");
    } finally {
        setUploading(false);
    }
  };

  const handleSaveMedical = async () => { /* ... */ };
  
  // 🚀 ১. তাকামুল রিকোয়েস্ট সেভ (কাস্টমারের কাছে রিসিট যাবে)
  const handleSaveTakamolTicket = async () => {
    if (!selectedStatus) return toast.error("Please select a Profession.");
    
    setUploading(true);
    try {
        const isPreviousNormalFail = passport?.takamol_status?.includes("FAILED");

        const updatePayload: any = { 
            takamol_ticket_status: selectedStatus,
            takamol_fee: takamolFee || "0",
            takamol_type: takamolType
        };

        if (isPreviousNormalFail && takamolType === "Contact") {
            updatePayload.takamol_status = "NON-TAKAMOL (CONTACT PAID)";
        }

        await supabase.from('passport_list').update(updatePayload).eq('id', passport.id);

        // 📲 കাস্টমারের কাছে WhatsApp-এ মেসেজ ও রিসিট পাঠানো
        const { data: pData } = await supabase.from('passport_list').select('whatsapp_no, mobile').eq('id', passport.id).maybeSingle();
        const waNumber = pData?.whatsapp_no || pData?.mobile;

        if (waNumber && takamolReceiptRef.current) {
            let cleanPhone = waNumber.replace(/\D/g, "");
            if (cleanPhone.startsWith("01")) cleanPhone = "88" + cleanPhone;
            if (!cleanPhone.startsWith("880")) cleanPhone = "880" + cleanPhone;

            const dataUrl = await toPng(takamolReceiptRef.current, { quality: 1, backgroundColor: "#ffffff", pixelRatio: 2 });
            const response = await fetch(dataUrl);
            const blob = await response.blob();

            const fileName = `takamol_${passport.passport_no}_${Date.now()}.png`;
            const { error: uploadError } = await supabase.storage.from('receipts').upload(fileName, blob, { contentType: 'image/png' });
            
            if (!uploadError) {
                const { data: publicUrlData } = supabase.storage.from('receipts').getPublicUrl(fileName);
                const imageUrl = publicUrlData.publicUrl;

                const waMessage = `👋 সম্মানিত বিদেশগামী যাত্রী,\n\n✅ আপনার তাকামুল (Takamol) রিকোয়েস্ট সফলভাবে সাবমিট করা হয়েছে।\n\n👤 নাম: ${passport.name}\n🛂 পাসপোর্ট নং: ${passport.passport_no}\n💼 পেশা/ট্রেড: ${selectedStatus}\n🔄 তাকামুল টাইপ: ${takamolType}\n💰 তাকামুল ফি: ${takamolFee} ৳\n\nআমাদের প্রতিনিধিরা দ্রুত আপনার তাকামুল পরীক্ষার তারিখ ও সময় জানিয়ে দেবে।\nআপনার আস্থার জন্য ধন্যবাদ।\n\n🏢 আল ইসলাহ ইন্টারন্যাশনাল\nRecruiting License: RL-1628`;

                await sendWaImage(cleanPhone, imageUrl, waMessage);
            }
        }

        toast.success(isPreviousNormalFail ? "MOFA রিকোয়েস্ট আনলক হয়েছে।" : "Takamol Request Submitted!");
        onSuccess(passport.id, 'takamol_ticket_status', selectedStatus);
        
        if (isPreviousNormalFail && takamolType === "Contact") {
            onSuccess(passport.id, 'takamol_status', 'NON-TAKAMOL (CONTACT PAID)');
        }
        onClose();
    } catch (err: any) { 
        toast.error(err.message); 
    } finally { 
        setUploading(false); 
    }
  };

  // 🚀 ২. তাকামুল পাস হওয়া (অফিসে ও স্টাফের কাছে মেসেজ যাবে)
  const handleSaveTakamol = async () => {
      if (!selectedStatus) return toast.error("Please select an option.");
      setUploading(true);
      try {
          const finalOffice = requestMofa ? mofaOffice : (passport.processing_office || "AL ISLAH INT");

          let pdfUrl = null;
          if (takamolPdf) {
              pdfUrl = await uploadPdfToTickets(takamolPdf, "Takamol", passport.passport_no);
          }

          const updatePayload: any = { 
              takamol_status: selectedStatus,
              processing_office: finalOffice 
          };

          await supabase.from('passport_list').update(updatePayload).eq('id', passport.id);
          
          if (requestMofa) {
              // 🏢 MOFA Office এ মেসেজ পাঠানো
              const { data: offRecord } = await supabase.from('processing_offices').select('contact_phone').eq('name', finalOffice).maybeSingle();

              let mofaPhone = offRecord?.contact_phone || "8801979492515";
              let cleanMofaPhone = mofaPhone.replace(/\D/g, "");
              if (cleanMofaPhone.startsWith("01")) cleanMofaPhone = "88" + cleanMofaPhone;
              
              const todayDate = new Date().toISOString().split("T")[0];
              const savedDate = localStorage.getItem("takamol_serial_date");
              let currentSerial = 1;
              if (savedDate === todayDate) currentSerial = parseInt(localStorage.getItem("takamol_serial_count") || "0") + 1;
              localStorage.setItem("takamol_serial_date", todayDate);
              localStorage.setItem("takamol_serial_count", currentSerial.toString());
              const serialText = `${toBnNum(currentSerial)}নং`;

              const msgMofa = `✅ *তাকামুল সম্পন্ন (${serialText})*\n\n👤 নাম: ${passport.name}\n🛂 পাসপোর্ট নং: ${passport.passport_no}\n💼 পেশা: *${selectedStatus}*\n🏢 *মোফা অফিস: ${finalOffice}*\n\n📌 অনুগ্রহ করে মোফা (MOFA) সম্পন্ন করে দ্রুত তাসির ফিঙ্গার শিডিউল তুলে দিন। ধন্যবাদ।`;
              
              const { data: media } = await supabase.from('passport_list').select('passport_scan, person_photo').eq('id', passport.id).maybeSingle();

              if (media?.passport_scan) await sendWaImage(cleanMofaPhone, media.passport_scan, msgMofa);
              else await sendWaText(cleanMofaPhone, msgMofa);
          }

          if (pdfUrl) {
              // 👤 Staff কে মেসেজ পাঠানো
              const staffPhone = await getStaffPhone(passport.staff);
              if (staffPhone) {
                  const staffMsg = `✅ *তাকামুল সম্পন্ন!*\n\nআপনার ক্লায়েন্ট *${passport.name}* (PP: *${passport.passport_no}*)-এর তাকামুল সফলভাবে সম্পন্ন হয়েছে।`;
                  await sendWaDocument(staffPhone, pdfUrl, getSafeFileName("Takamol"), staffMsg);
              }
          }

          toast.success(`Takamol Passed & Office Set to ${finalOffice}!`);
          onSuccess(passport.id, 'takamol_status', selectedStatus);
          if (requestMofa) onSuccess(passport.id, 'processing_office', finalOffice);
          onClose();
      } catch (err: any) { 
          toast.error(err.message || "Failed to save Takamol."); 
      } finally { 
          setUploading(false); 
      }
  };

  // 🚀 ৩. চূড়ান্ত ফেল হ্যান্ডলার (Type সম্পূর্ণ হাইড করা হয়েছে এবং মূল category পরিবর্তন বন্ধ করা হয়েছে)
  const handleFailTakamol = async (
    takamolTypeParam?: string,
    nonTakamolCategoryName?: string, 
    shouldSendMofaDirectly: boolean = false, 
    targetMofaOffice: string = "AL ISLAH INT"
  ) => {
    setUploading(true);
    try {
        const resolvedType = (takamolTypeParam || takamolType || passport?.takamol_type || "Normal").trim();
        const isContact = resolvedType.toLowerCase() === "contact";

        if (isContact) {
            // 🎯 Contact এ ফেল: অটো NON-TAKAMOL ও সরাসরি MOFA (মূল category অপরিবর্তিত থাকবে)
            let targetCategory = nonTakamolCategoryName;

            if (!targetCategory) {
                const { data: nonTakCat } = await supabase
                    .from("takamol_categories")
                    .select("name")
                    .eq("is_non_takamol", true)
                    .eq("status", "Active")
                    .limit(1)
                    .maybeSingle();

                targetCategory = nonTakCat?.name || "CLEANER";
            }

            const updatePayload: any = {
                takamol_status: `NON-TAKAMOL (MOFA READY)`,
                takamol_ticket_status: `SWITCHED TO ${targetCategory}`,
                processing_office: targetMofaOffice
            };

            await supabase.from("passport_list").update(updatePayload).eq("id", passport.id);

            // 🏢 MOFA Office এ মেসেজ পাঠানো
            const { data: offRecord } = await supabase.from('processing_offices').select('contact_phone').eq('name', targetMofaOffice).maybeSingle();
            let mofaPhone = offRecord?.contact_phone || "8801979492515";
            let cleanMofaPhone = mofaPhone.replace(/\D/g, "");
            if (cleanMofaPhone.startsWith("01")) cleanMofaPhone = "88" + cleanMofaPhone;

            const msgMofa = `✅ *মোফা রিকোয়েস্ট (NON-TAKAMOL)*\n\n👤 নাম: ${passport.name}\n🛂 পাসপোর্ট নং: ${passport.passport_no}\n💼 পেশা: *${targetCategory}*\n🏢 *মোফা অফিস: ${targetMofaOffice}*\n\n📌 প্রার্থী তাকামুলে অকৃতকার্য হওয়ায় পেশা পরিবর্তন করে রিকোয়েস্ট দেওয়া হলো। অনুগ্রহ করে দ্রুত মোফা (MOFA) সম্পন্ন করে তাসির শিডিউল তুলে দিন। ধন্যবাদ।`;
            
            const { data: media } = await supabase.from('passport_list').select('passport_scan, person_photo').eq('id', passport.id).maybeSingle();
            if (media?.passport_scan) await sendWaImage(cleanMofaPhone, media.passport_scan, msgMofa);
            else await sendWaText(cleanMofaPhone, msgMofa);

            // 👤 Staff কে মেসেজ পাঠানো
            const staffPhone = await getStaffPhone(passport.staff);
            if (staffPhone) {
                const staffMsg = `⚠️ *তাকামুল আপডেট!*\n\nআপনার ক্যান্ডিডেট *${passport.name}* (PP: ${passport.passport_no}) তাকামুল পরীক্ষায় অকৃতকার্য হয়েছেন।\nযেহেতু Contact ফি প্রদান করা আছে, তাই স্বয়ংক্রিয়ভাবে উনার পেশা *${targetCategory}* তে পরিবর্তন করে মোফা (MOFA) রিকোয়েস্ট পাঠানো হয়েছে।`;
                await sendWaText(staffPhone, staffMsg);
            }

            toast.success(`পেশা পরিবর্তন (NON-TAKAMOL) ও MOFA আনলক হয়েছে!`, { duration: 5000 });
            onSuccess(passport.id, 'takamol_status', `NON-TAKAMOL (MOFA READY)`);
            onSuccess(passport.id, 'takamol_ticket_status', `SWITCHED TO ${targetCategory}`);
            onSuccess(passport.id, 'processing_office', targetMofaOffice);
            onClose();

        } else {
            // 🎯 Normal এ ফেল: MOFA ব্লক ও রিকোয়েস্ট রিসেট
            const updatePayload = {
                takamol_status: "FAILED (RETRY REQUIRED)",
                takamol_ticket_status: null 
            };

            await supabase.from("passport_list").update(updatePayload).eq("id", passport.id);

            // 👤 Staff কে মেসেজ পাঠানো
            const staffPhone = await getStaffPhone(passport.staff);
            if (staffPhone) {
                const staffMsg = `🚨 *তাকামুল অকৃতকার্য!*\n\nআপনার ক্যান্ডিডেট *${passport.name}* (PP: ${passport.passport_no}) তাকামুল পরীক্ষায় অকৃতকার্য হয়েছেন (Normal Type)।\nউনার MOFA রিকোয়েস্ট সাময়িকভাবে ব্লক করা হয়েছে। অনুগ্রহ করে ড্যাশবোর্ড থেকে পুনরায় রিকোয়েস্ট করুন।`;
                await sendWaText(staffPhone, staffMsg);
            }

            toast.error("প্রার্থী পরীক্ষায় ফেল করেছে। MOFA ব্লক করা হয়েছে। পুনরায় রিকোয়েস্ট করুন।", { duration: 6000 });
            onSuccess(passport.id, 'takamol_status', 'FAILED (RETRY REQUIRED)');
            onSuccess(passport.id, 'takamol_ticket_status', 'PENDING');
            onClose();
        }
    } catch (err: any) {
        toast.error("ফেল স্ট্যাটাস সেভ করতে সমস্যা হয়েছে: " + err.message);
    } finally {
        setUploading(false);
    }
  };

  const handleSaveTasheer = async () => { /* ... */ };
  const handleSaveVisa = async () => { /* ... */ };
  const handleDelivered = async () => { /* ... */ };
  const handleSaveTrainingFinger = async () => { /* ... */ };
  const handleSaveManpower = async () => { /* ... */ };
  const handleSaveTicket = async () => { /* ... */ };

  return {
      states: {
          selectedStatus, uploading, flightDate, ticketPdf, assignedPersonKey,
          tasheerDate, tasheerTime, tasheerPdf,
          takamolFee, takamolType,
          manpowerType, manpowerFee, 
          takamolPdf, trainingFile, fingerFile, manpowerDate, manpowerPdf, visaDate, visaPdf, requestMofa,
          medicalDate, mofaOffice,
          takamolReceiptRef, manpowerReceiptRef 
      },
      setters: {
          setSelectedStatus, setFlightDate, setTicketPdf, setAssignedPersonKey,
          setTasheerDate, setTasheerTime, setTasheerPdf,
          setTakamolFee, setTakamolType,
          setManpowerType, setManpowerFee, 
          setTakamolPdf, setTrainingFile, setFingerFile, setManpowerDate, setManpowerPdf, setVisaDate, setVisaPdf, setRequestMofa,
          setMedicalDate, setMofaOffice 
      },
      handlers: {
          updateDB, handleSaveMedical, handleSaveTakamolTicket, handleSaveTakamol, handleSaveTasheer, handleSaveVisa,
          handleDelivered, handleSaveTrainingFinger, handleSaveManpower, handleSaveTicket, handleFailTakamol
      },
      calculations: {}
  };
}