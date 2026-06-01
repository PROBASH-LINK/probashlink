// ফাইল পাথ: src/app/management/dashboard/passports/workflow/useWorkflowLogic.ts
import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import toast from "react-hot-toast";
import { getStaffPhone, uploadPdfToTickets, sendWaDocument, sendWaImage, sendWaText } from "./workflowUtils";

export const ASSIGNED_PERSONS: Record<string, { name: string, phone: string, label: string }> = {
    "SUBHAN": { name: "SUBHAN", phone: "+966546326248", label: "Others Work: SUBHAN" },
    "SANY": { name: "SANY", phone: "+966545267691", label: "Food Delivery Work: SANY" },
    "SAWON": { name: "SAWON", phone: "+966578245124", label: "Food Delivery Work: SAWON" },
    "SHAWON": { name: "SAWON", phone: "+966578245124", label: "Food Delivery Work: SAWON" },
    "MEHEDI": { name: "MEHEDI", phone: "+966531195711", label: "Others Work: MEHEDI" }
};

const toBnNum = (num: number | string) => {
  const bnDigits =['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return num.toString().replace(/\d/g, (d) => bnDigits[parseInt(d)]);
};

export function useWorkflowLogic({ isOpen, passport, editingField, currentStatus, selectedCountry, onSuccess, onClose }: any) {
  const [selectedStatus, setSelectedStatus] = useState("");
  const [uploading, setUploading] = useState(false);

  // 🚀 New: Medical Date State
  const [medicalDate, setMedicalDate] = useState("");

  const [flightDate, setFlightDate] = useState("");
  const [ticketPdf, setTicketPdf] = useState<File | null>(null);
  const [assignedPersonKey, setAssignedPersonKey] = useState(""); 

  const [tasheerDate, setTasheerDate] = useState("");
  const [tasheerTime, setTasheerTime] = useState("");
  const [tasheerPdf, setTasheerPdf] = useState<File | null>(null);
  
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
  const [waTemplate, setWaTemplate] = useState<'visa_ready' | 'payment_warning' | 'visa_expiry_warning'>('visa_ready');

  const getSafeFileName = (baseName: string) => {
      const safeName = passport?.name ? passport.name.replace(/[^a-zA-Z0-9]/g, '_') : 'Client';
      return `${safeName}_${baseName}.pdf`;
  };

  const paidAmount = (passport?.amount || 0) - (passport?.due || 0);
  let daysPassed = 0;
  if (passport?.visa_issued_date) {
      const diffTime = Math.abs(Date.now() - new Date(passport.visa_issued_date).getTime());
      daysPassed = Math.floor(diffTime / (1000 * 60 * 60 * 24));
  }
  const bnDaysPassed = toBnNum(daysPassed);

  useEffect(() => {
    if (isOpen) {
      setFlightDate(passport?.flight_date || ""); 
      setTicketPdf(null); setAssignedPersonKey(""); setTakamolPdf(null);
      setManpowerDate(""); setManpowerPdf(null); setTrainingFile(null); setFingerFile(null);
      setVisaDate(""); setVisaPdf(null); 
      setRequestMofa(true); 
      setTakamolTicketDate(""); setTakamolTicketTime(""); setTakamolTicketCenter(""); setTakamolTicketPdf(null);
      
      // 🚀 Load existing medical date if available
      if (editingField === 'medical_status' && passport?.medical_date) {
          setMedicalDate(passport.medical_date.split('T')[0]);
      } else {
          setMedicalDate("");
      }
      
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
  }, [isOpen, editingField, currentStatus, passport]);

  const updateDB = async (status: string) => {
    setUploading(true);
    try {
        if (editingField === 'fit_card_status' && status === 'UPDATED') {
            let exactStaffName = 'Mjalam';
            const { data: staffList } = await supabase.from('staff_list').select('name');
            if (staffList) {
                const mj = staffList.find(s => (s.name || '').toLowerCase().replace(/\s/g, '').includes('mjalam'));
                if (mj) exactStaffName = mj.name;
            }

            const noteText = `Fit Card Updated for ${passport.name} (PP: ${passport.passport_no})`;
            
            const { data: existingTx } = await supabase
                .from('staff_transactions')
                .select('id')
                .eq('note', noteText)
                .maybeSingle();

            if (!existingTx) {
                await supabase.from('staff_transactions').insert({
                    staff_name: exactStaffName, 
                    type: 'ADJUSTMENT', 
                    amount: 500,
                    note: noteText,
                    country: selectedCountry
                });
                
                const { data: txData } = await supabase
                    .from('staff_transactions')
                    .select('type, amount')
                    .eq('staff_name', exactStaffName) 
                    .eq('country', selectedCountry); 

                let totalAdvance = 0;
                let totalAdjustment = 0;

                if (txData) {
                    txData.forEach(tx => {
                        const tType = (tx.type || '').trim().toUpperCase(); 
                        const amt = parseFloat(tx.amount || 0);

                        if (tType === 'ADVANCE') {
                            totalAdvance += amt;
                        } else if (tType === 'ADJUSTMENT') {
                            totalAdjustment += amt; 
                        }
                    });
                }

                const advanceDue = totalAdvance - totalAdjustment;

                const staffPhone = await getStaffPhone(exactStaffName); 
                if (staffPhone) {
                    let msg = "";

                    if (advanceDue > 0) {
                        msg = `💳 *অ্যাকাউন্ট আপডেট!*\n\nক্যান্ডিডেট *${passport.name}* (PP: ${passport.passport_no})-এর ফিট কার্ড আপডেট সম্পন্ন হয়েছে।\n\n📌 পারিশ্রমিক: *৫০০ ৳*\n📉 যা আপনার অ্যাডভান্স (Advance Due) থেকে মাইনাস/অ্যাডজাস্ট করা হয়েছে।\n\n🚨 আপনার বর্তমান অ্যাডভান্স ডিউ: *${toBnNum(advanceDue.toLocaleString())} ৳*\n\nধন্যবাদ,\nAL ISLAH INT. (RL-1628)`;
                    } else if (advanceDue === 0) {
                        msg = `💳 *অ্যাকাউন্ট আপডেট!*\n\nক্যান্ডিডেট *${passport.name}* (PP: ${passport.passport_no})-এর ফিট কার্ড আপডেট সম্পন্ন হয়েছে।\n\n📌 পারিশ্রমিক: *৫০০ ৳*\n✅ আপনার সম্পূর্ণ অ্যাডভান্স পরিশোধিত হয়েছে। বর্তমান অ্যাডভান্স ডিউ: *০ ৳*\n\nধন্যবাদ,\nAL ISLAH INT. (RL-1628)`;
                    } else {
                        const positiveBalance = Math.abs(advanceDue);
                        msg = `💳 *অ্যাকাউন্ট আপডেট!*\n\nক্যান্ডিডেট *${passport.name}* (PP: ${passport.passport_no})-এর ফিট কার্ড আপডেট সম্পন্ন হয়েছে।\n\n📌 পারিশ্রমিক: *৫০০ ৳*\n💰 আপনার অ্যাকাউন্টে জমা হয়েছে। (আপনার কোনো অ্যাডভান্স ডিউ নেই)।\n\n🟢 আপনার বর্তমান জমা ব্যালেন্স: *${toBnNum(positiveBalance.toLocaleString())} ৳*\n\nধন্যবাদ,\nAL ISLAH INT. (RL-1628)`;
                    }

                    await sendWaText(staffPhone, msg);
                }
            }
        }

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

  // 🚀 Updated: Handle Medical Save with medical_date
  const handleSaveMedical = async () => {
    if (selectedStatus !== "FIT") return toast.error("Please select FIT.");
    if (!medicalDate) return toast.error("Please select the Medical Date."); // 🚀 Validation for Date
    
    setUploading(true);
    try {
        const updatePayload: any = { medical_status: 'FIT' };
        
        // 🚀 Add medical_date to payload if selected
        if (medicalDate) {
            updatePayload.medical_date = new Date(medicalDate).toISOString();
        }

        await supabase.from('passport_list').update(updatePayload).eq('id', passport.id);
        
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
                  if (savedDate === todayDate) currentSerial = parseInt(localStorage.getItem("takamol_serial_count") || "0") + 1;
                  localStorage.setItem("takamol_serial_date", todayDate);
                  localStorage.setItem("takamol_serial_count", currentSerial.toString());
                  const serialText = `${toBnNum(currentSerial)}নং`;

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
    if (!visaDate || !visaPdf) return toast.error("Missing Date or PDF");
    setUploading(true);
    try {
        const pdfUrl = await uploadPdfToTickets(visaPdf, "Visa", passport.passport_no);
        const staffPhone = await getStaffPhone(passport.staff);
        
        if (staffPhone) {
            await sendWaDocument(staffPhone, pdfUrl, getSafeFileName("Visa"), `✅ *ভিসা ইস্যু সম্পন্ন!*\n\n👤 নাম: ${passport.name}\n🛂 পাসপোর্ট নং: ${passport.passport_no}\n💼 পেশা/ট্রেড: ${passport.category || 'N/A'}\n📅 ইস্যুর তারিখ: ${visaDate}\n\n📌 অনুগ্রহ করে দ্রুত BMET ট্রেনিং ও ফিঙ্গারপ্রিন্ট সম্পন্ন করার ব্যবস্থা করুন। ধন্যবাদ।`);
        }
        
        await supabase.from('passport_list').update({ visa_status: 'DONE', visa_issued_date: visaDate, status: 'Visa Issued' }).eq('id', passport.id);
        toast.success("Visa PDF Uploaded & Issued Successfully!");
        onSuccess(passport.id, 'visa_status', 'DONE');
        onSuccess(passport.id, 'status', 'Visa Issued');
        onClose();
    } catch (err: any) { toast.error(err.message); } finally { setUploading(false); }
  };

  const executeWaMessage = async () => {
    setUploading(true);
    try {
        const staffPhone = await getStaffPhone(passport.staff);
        if (staffPhone) {
            let message = "";
            if (waTemplate === 'payment_warning') {
                message = `⚠️ জরুরী নোটিশ:\nHello ${passport.staff}, আপনার ক্যান্ডিডেট ${passport.name} (PP: ${passport.passport_no})-এর ভিসা (${selectedCountry}) স্ট্যাম্পিং হওয়ার ${bnDaysPassed} দিন পার হয়ে গেছে। পেমেন্ট হয়েছে মাত্র ${toBnNum(paidAmount)} ৳。\nদয়া করে দ্রুত ক্যান্ডিডেটের পেমেন্ট জমা করার ব্যবস্থা করুন。\n•⁠  ⁠AL ISLAH INT. RL-1628`;
            } else if (waTemplate === 'visa_expiry_warning') {
                message = `🚨 *জরুরী নোটিশ (ভিসা মেয়াদ শেষ হওয়ার পথে):*\n\nHello ${passport.staff}, আপনার ক্যান্ডিডেট *${passport.name}* (PP: ${passport.passport_no})-এর ভিসা (${selectedCountry}) স্ট্যাম্পিং হওয়ার ইতিমধ্যে *${bnDaysPassed} দিন* পার হয়ে গেছে。\n\nভিসার মেয়াদ আর মাত্র কয়েক দিন আছে। দয়া করে দ্রুত এই ক্যান্ডিডেটের ফ্লাইট দেওয়ার ব্যবস্থা করুন。\n\n⚠️ *সতর্কতা:* অন্যথায় ভিসা এক্সপায়ার হয়ে যেতে পারে। ভিসা এক্সপায়ার হলে কর্তৃপক্ষ এর জন্য কোনোভাবেই দায়ী থাকবে পুনরায় ভিসা প্রসেসিং চার্জ প্রযোজ্য হবে。\n\n- *AL ISLAH INT. RL-1628*`;
            } else if (waTemplate === 'visa_ready') {
                message = `Hello ${passport.staff}, আপনার ক্যান্ডিডেট *${passport.name}* (PP: ${passport.passport_no})-এর *${passport.category}* ভিসা (${selectedCountry}) স্ট্যাম্পিং সম্পন্ন হয়েছে। ✅ দয়া করে ভিসার পেমেন্ট সংগ্রহ করুন। - *AL ISLAH INT. RL-1628*`;
            }
            await sendWaText(staffPhone, message);
            toast.success('সফলভাবে মেসেজ পাঠানো হয়েছে!');
        } else {
             toast.error('স্টাফের ফোন নাম্বার পাওয়া যায়নি!');
        }
    } catch (err) { toast.error('মেসেজ পাঠাতে সমস্যা হয়েছে!'); } finally { setUploading(false); }
  };

  const handleDelivered = async () => {
    setUploading(true);
    try {
        await supabase.from('passport_list').update({ status: 'Delivered' }).eq('id', passport.id);
        toast.success("পাসপোর্ট ডেলিভারি সম্পন্ন!");
        onSuccess(passport.id, 'status', 'Delivered');
        onClose();
    } catch (err) { toast.error("Error updating status"); } finally { setUploading(false); }
  };

  const handleSaveTrainingFinger = async () => {
    if (!trainingFile && !fingerFile) return toast.error("Upload at least one doc");
    setUploading(true);
    try {
        let trainingUrl = null; let fingerUrl = null;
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
    if (!flightDate || !ticketPdf || !assignedPersonKey) return toast.error("Missing fields or Assigned Person!");
    setUploading(true);
    try {
        const pdfUrl = await uploadPdfToTickets(ticketPdf, "Ticket", passport.passport_no);
        const staffPhone = await getStaffPhone(passport.staff);
        const assignedData = ASSIGNED_PERSONS[assignedPersonKey];

        const assignedMsg = `🛬 *এয়ারপোর্ট রিসিভ রিকোয়েস্ট!*\n\n👤 যাত্রীর নাম: ${passport.name}\n🛂 পাসপোর্ট নং: ${passport.passport_no}\n💼 পেশা/ট্রেড: ${passport.category || 'N/A'}\n📅 ফ্লাইট তারিখ: ${flightDate}\n\n📌 *${assignedData.name}*, আপনাকে এই যাত্রীর কাজ ও কাফেলার দায়িত্ব দেওয়া হয়েছে। অনুগ্রহ করে উনাকে এয়ারপোর্ট থেকে রিসিভ করে ভালভাবে কাজ ও কাফেলা করার ব্যবস্থা গ্রহণ করুন।`;
        
        let assignedPhoneWithCode = assignedData.phone;
        if (!assignedPhoneWithCode.startsWith("+")) {
            assignedPhoneWithCode = "+" + assignedPhoneWithCode;
        }

        await sendWaDocument(assignedPhoneWithCode, pdfUrl, getSafeFileName("Ticket"), assignedMsg);

        if (staffPhone) {
            const staffMsg = `✈️ *টিকেট ইস্যু সম্পন্ন! (টিকেট কপি সহ)*\n\n👤 নাম: ${passport.name}\n🛂 পাসপোর্ট নং: ${passport.passport_no}\n📅 ফ্লাইটের তারিখ: ${flightDate}\n📞 এয়ারপোর্ট থেকে রিসিভ কারির নাম্বারঃ ${assignedData.name} (${assignedData.phone})\n\n📌 অনুগ্রহ করে প্যাসেঞ্জারকে দ্রুত টিকেট বুঝিয়ে দিন এবং ফ্লাইটের প্রস্তুতি নিতে বলুন। শুভযাত্রা! 🌍`;
            await sendWaDocument(staffPhone, pdfUrl, getSafeFileName("Ticket"), staffMsg);
        }
        
        await supabase.from('passport_list').update({ ticket_status: 'ISSUE', flight_date: flightDate, ksa_status_note: assignedData.name }).eq('id', passport.id);
        
        const queue = JSON.parse(localStorage.getItem('flight_ikama_queue') || '[]');
        queue.push({ id: passport.id, name: passport.name, passport_no: passport.passport_no, flight_date: flightDate });
        localStorage.setItem('flight_ikama_queue', JSON.stringify(queue));

        toast.success("Ticket Issued & Messages Sent!");
        onSuccess(passport.id, 'ticket_status', 'ISSUE');
        onClose();
    } catch (err: any) { toast.error(err.message); } finally { setUploading(false); }
  };

  return {
      states: {
          selectedStatus, uploading, flightDate, ticketPdf, assignedPersonKey,
          tasheerDate, tasheerTime, tasheerPdf, takamolTicketDate, takamolTicketTime, takamolTicketCenter, takamolTicketPdf,
          takamolPdf, trainingFile, fingerFile, manpowerDate, manpowerPdf, visaDate, visaPdf, requestMofa, waTemplate,
          medicalDate // 🚀 Medical Date exported to views
      },
      setters: {
          setSelectedStatus, setFlightDate, setTicketPdf, setAssignedPersonKey,
          setTasheerDate, setTasheerTime, setTasheerPdf, setTakamolTicketDate, setTakamolTicketTime, setTakamolTicketCenter, setTakamolTicketPdf,
          setTakamolPdf, setTrainingFile, setFingerFile, setManpowerDate, setManpowerPdf, setVisaDate, setVisaPdf, setRequestMofa, setWaTemplate,
          setMedicalDate // 🚀 Medical Date setter exported
      },
      handlers: {
          updateDB, handleSaveMedical, handleSaveTakamolTicket, handleSaveTakamol, handleSaveTasheer, handleSaveVisa,
          executeWaMessage, handleDelivered, handleSaveTrainingFinger, handleSaveManpower, handleSaveTicket
      },
      calculations: {
          paidAmount, daysPassed, bnDaysPassed
      }
  };
}