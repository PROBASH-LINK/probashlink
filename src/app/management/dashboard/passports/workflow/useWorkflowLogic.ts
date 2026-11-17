// ফাইল পাথ: src/app/management/dashboard/passports/workflow/useWorkflowLogic.ts
"use client";

import {workflowSource, type WorkflowPassport} from './workflow-types';
import type {OperationsAdapter} from '@/lib/companies/srp-operations';
import {allowLegacyCentralAction} from '@/lib/central-services/legacy-client';
import {protectedWorkflowFields} from '@/lib/central-services/legacy-control';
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

export function useWorkflowLogic({ isOpen, passport, editingField, currentStatus, onSuccess, onClose, workspace }: {isOpen: boolean; passport: WorkflowPassport; editingField: string; currentStatus: string; selectedCountry: string; onSuccess: (id: number, field: string, value: string) => void; onClose: () => void; workspace?: OperationsAdapter}) {
  const [selectedStatus, setSelectedStatus] = useState(currentStatus?.startsWith('SCHEDULED|') || currentStatus?.startsWith('DONE|') ? '' : currentStatus || '');
  const [uploading, setUploading] = useState(false);

  const takamolReceiptRef = useRef<HTMLDivElement>(null);
  const manpowerReceiptRef = useRef<HTMLDivElement>(null);
  const srpSaving=useRef(false);

  const [medicalDate, setMedicalDate] = useState(editingField === 'medical_status' ? passport.medical_date.split('T')[0] : '');
  const [flightDate, setFlightDate] = useState(passport.flight_date);
  const [ticketPdf, setTicketPdf] = useState<File | null>(null);
  const [assignedPersonKey, setAssignedPersonKey] = useState("");

  const [tasheerDate, setTasheerDate] = useState(editingField === 'tasheer_status' ? currentStatus.split('|')[1]?.split('T')[0] || '' : '');
  const [tasheerTime, setTasheerTime] = useState(editingField === 'tasheer_status' ? currentStatus.split('|')[1]?.split('T')[1]?.slice(0, 5) || '' : '');
  const [tasheerPdf, setTasheerPdf] = useState<File | null>(null);

  const [takamolFee, setTakamolFee] = useState(passport.takamol_fee);
  const [takamolType, setTakamolType] = useState(passport.takamol_type || "Normal");
  const [takamolPdf, setTakamolPdf] = useState<File | null>(null);

  const [manpowerType, setManpowerType] = useState("Contact");
  const [manpowerFee, setManpowerFee] = useState(passport.manpower_fee);
  const [trainingFile, setTrainingFile] = useState<File | null>(null);
  const [fingerFile, setFingerFile] = useState<File | null>(null);

  const [manpowerDate, setManpowerDate] = useState("");
  const [manpowerPdf, setManpowerPdf] = useState<File | null>(null);
  const [visaDate, setVisaDate] = useState(editingField === 'visa_status' ? passport.visa_issued_date.split('T')[0] : '');
  const [visaPdf, setVisaPdf] = useState<File | null>(null);

  const [requestMofa, setRequestMofa] = useState(true);
  const [mofaOffice, setMofaOffice] = useState(passport.processing_office || (workspace ? "SRP INT" : "AL ISLAH INT"));

  const getSafeFileName = (baseName: string) => {
      const safeName = passport?.name ? passport.name.replace(/[^a-zA-Z0-9]/g, '_') : 'Client';
      return `${safeName}_${baseName}.pdf`;
  };

  useEffect(() => {
    if (!isOpen || !passport.id || workspace) return;
    const controller = new AbortController();
    supabase.from('passport_list').select('takamol_type').eq('id', passport.id).abortSignal(controller.signal).maybeSingle().then(({data}) => {
      if (!controller.signal.aborted && data?.takamol_type) setTakamolType(data.takamol_type);
    });
    return () => controller.abort();
  }, [isOpen, passport.id, workspace]);

  const savePassport = async (payload: Record<string, unknown>) => {
    if(workspace){await workspace.workflow(passport[workflowSource],payload);return;}
    const { data, error } = await supabase.from('passport_list').update(payload).eq('id', passport.id).select('id').single();
    if (error || !data) throw new Error("Status could not be saved. Check your access and try again.");
  };

  const updateDB = async (status: string) => {
    setUploading(true);
    try {
        await savePassport({ [editingField]: status });
        toast.success("Status Updated!");
        onSuccess(passport.id, editingField, status);
        onClose();
    } catch (err) {
        toast.error("System Error!");
    } finally {
        setUploading(false);
    }
  };

  const handleSaveMedical = async () => {
    if (!['FIT', 'UNFIT', 'IN-PROGRESS', 'UNDER REVIEW'].includes(selectedStatus)) return toast.error("Please select a medical status.");
    if (selectedStatus === 'FIT' && !medicalDate) return toast.error("Please select the Medical Date.");
    setUploading(true);
    try {
      await savePassport({ medical_status: selectedStatus, ...(selectedStatus === 'FIT' ? { medical_date: new Date(medicalDate).toISOString() } : {}) });
      onSuccess(passport.id, 'medical_status', selectedStatus);
      toast.success("Medical status saved.");
      onClose();
    } catch { toast.error("Medical status could not be saved. Please try again."); }
    finally { setUploading(false); }
  };

  // 🚀 ১. তাকামুল রিকোয়েস্ট সেভ (কাস্টমারের কাছে রিসিট যাবে)
  const handleSaveTakamolTicket = async () => {
    if (!selectedStatus) return toast.error("Please select a Profession.");

    setUploading(true);
    try {
        const isPreviousNormalFail = passport?.takamol_status?.includes("FAILED");

        const updatePayload: Record<string, unknown> = {
            takamol_ticket_status: selectedStatus,
            takamol_fee: takamolFee || "0",
            takamol_type: takamolType
        };

        if (isPreviousNormalFail && takamolType === "Contact") {
            updatePayload.takamol_status = "NON-TAKAMOL (CONTACT PAID)";
        }

        await savePassport(updatePayload);

        // 📲 കাস্টমারের কাছে WhatsApp-এ মেসেজ ও রিসিট পাঠানো
        const { data: pData } = await supabase.from('passport_list').select('whatsapp_no, mobile').eq('id', passport.id).maybeSingle();
        const waNumber = pData?.whatsapp_no || pData?.mobile;

        if (waNumber && takamolReceiptRef.current) {
            let cleanPhone = waNumber.replace(/\D/g, "");
            if (cleanPhone.startsWith("01")) cleanPhone = "88" + cleanPhone;
            if (!cleanPhone.startsWith("880")) cleanPhone = "880" + cleanPhone;

            const dataUrl = await toPng(takamolReceiptRef.current, { quality: 1, backgroundColor: "#ffffff", pixelRatio: 2 });
            {
                const imageUrl = dataUrl;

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
    } catch (err) {
        toast.error((err instanceof Error ? err.message : 'The workflow change could not be confirmed.'));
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
              pdfUrl = await uploadPdfToTickets(takamolPdf, "Takamol", passport.id);
          }

          const updatePayload: Record<string, unknown> = {
              takamol_status: selectedStatus,
              processing_office: finalOffice
          };

          await savePassport(updatePayload);

          if (requestMofa) {
              // 🏢 MOFA Office এ মেসেজ পাঠানো
              const { data: offRecord } = await supabase.from('processing_offices').select('contact_phone').eq('name', finalOffice).maybeSingle();

              const mofaPhone = offRecord?.contact_phone || "8801979492515";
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
              const staffPhone = await getStaffPhone(passport.staff || "");
              if (staffPhone) {
                  const staffMsg = `✅ *তাকামুল সম্পন্ন!*\n\nআপনার ক্লায়েন্ট *${passport.name}* (PP: *${passport.passport_no}*)-এর তাকামুল সফলভাবে সম্পন্ন হয়েছে।`;
                  await sendWaDocument(staffPhone, pdfUrl, getSafeFileName("Takamol"), staffMsg);
              }
          }

          toast.success(`Takamol Passed & Office Set to ${finalOffice}!`);
          onSuccess(passport.id, 'takamol_status', selectedStatus);
          if (requestMofa) onSuccess(passport.id, 'processing_office', finalOffice);
          onClose();
      } catch (err) {
          toast.error((err instanceof Error ? err.message : 'The workflow change could not be confirmed.') || "Failed to save Takamol.");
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

            const updatePayload: Record<string, unknown> = {
                takamol_status: `NON-TAKAMOL (MOFA READY)`,
                takamol_ticket_status: `SWITCHED TO ${targetCategory}`,
                processing_office: targetMofaOffice
            };

            await savePassport(updatePayload);

            // 🏢 MOFA Office এ মেসেজ পাঠানো
            const { data: offRecord } = await supabase.from('processing_offices').select('contact_phone').eq('name', targetMofaOffice).maybeSingle();
            const mofaPhone = offRecord?.contact_phone || "8801979492515";
            let cleanMofaPhone = mofaPhone.replace(/\D/g, "");
            if (cleanMofaPhone.startsWith("01")) cleanMofaPhone = "88" + cleanMofaPhone;

            const msgMofa = `✅ *মোফা রিকোয়েস্ট (NON-TAKAMOL)*\n\n👤 নাম: ${passport.name}\n🛂 পাসপোর্ট নং: ${passport.passport_no}\n💼 পেশা: *${targetCategory}*\n🏢 *মোফা অফিস: ${targetMofaOffice}*\n\n📌 প্রার্থী তাকামুলে অকৃতকার্য হওয়ায় পেশা পরিবর্তন করে রিকোয়েস্ট দেওয়া হলো। অনুগ্রহ করে দ্রুত মোফা (MOFA) সম্পন্ন করে তাসির শিডিউল তুলে দিন। ধন্যবাদ।`;

            const { data: media } = await supabase.from('passport_list').select('passport_scan, person_photo').eq('id', passport.id).maybeSingle();
            if (media?.passport_scan) await sendWaImage(cleanMofaPhone, media.passport_scan, msgMofa);
            else await sendWaText(cleanMofaPhone, msgMofa);

            // 👤 Staff কে মেসেজ পাঠানো
            const staffPhone = await getStaffPhone(passport.staff || "");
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

            await savePassport(updatePayload);

            // 👤 Staff কে মেসেজ পাঠানো
            const staffPhone = await getStaffPhone(passport.staff || "");
            if (staffPhone) {
                const staffMsg = `🚨 *তাকামুল অকৃতকার্য!*\n\nআপনার ক্যান্ডিডেট *${passport.name}* (PP: ${passport.passport_no}) তাকামুল পরীক্ষায় অকৃতকার্য হয়েছেন (Normal Type)।\nউনার MOFA রিকোয়েস্ট সাময়িকভাবে ব্লক করা হয়েছে। অনুগ্রহ করে ড্যাশবোর্ড থেকে পুনরায় রিকোয়েস্ট করুন।`;
                await sendWaText(staffPhone, staffMsg);
            }

            toast.error("প্রার্থী পরীক্ষায় ফেল করেছে। MOFA ব্লক করা হয়েছে। পুনরায় রিকোয়েস্ট করুন।", { duration: 6000 });
            onSuccess(passport.id, 'takamol_status', 'FAILED (RETRY REQUIRED)');
            onSuccess(passport.id, 'takamol_ticket_status', 'PENDING');
            onClose();
        }
    } catch (err) {
        toast.error("ফেল স্ট্যাটাস সেভ করতে সমস্যা হয়েছে: " + (err instanceof Error ? err.message : 'The workflow change could not be confirmed.'));
    } finally {
        setUploading(false);
    }
  };

  const handleSaveTasheer = async () => {
    if (!tasheerDate || !tasheerTime || !tasheerPdf) return toast.error("Missing fields");
    setUploading(true);
    try {
        const pdfUrl = await uploadPdfToTickets(tasheerPdf, "Tasheer", passport.id);
        const finalStatus = `SCHEDULED|${tasheerDate}T${tasheerTime}:00`;

        await savePassport({ tasheer_status: finalStatus, mofa_status: finalStatus });
        const staffPhone = await getStaffPhone(passport.staff || "");
        if (staffPhone) {
            await sendWaDocument(staffPhone, pdfUrl, getSafeFileName("Tasheer"), `🗓️ *তাসির ফিঙ্গার শিডিউল*\n\n👤 নাম: ${passport.name}\n🛂 পাসপোর্ট নং: ${passport.passport_no}\n📅 তারিখ: ${tasheerDate}\n⏰ সময়: ${tasheerTime}\n\n📌 অনুগ্রহ করে ক্লায়েন্টকে নির্ধারিত সময়ে 'Jamuna Future Park'-এ উপস্থিত থাকতে নির্দেশ দিন।`);
        }


        toast.success("Tasheer Scheduled!");
        onSuccess(passport.id, 'tasheer_status', finalStatus);
        onClose();
    } catch (err) {
        toast.error((err instanceof Error ? err.message : 'The workflow change could not be confirmed.'));
    } finally {
        setUploading(false);
    }
  };

  const handleSaveVisa = async () => {
    if (!visaDate || !visaPdf) return toast.error("Missing Date or PDF");
    setUploading(true);
    try {
        const safeName = (passport?.name || "Candidate")
            .trim()
            .replace(/\s+/g, '_')
            .replace(/[^a-zA-Z0-9_\u0980-\u09FF-]/g, '');
        const safePp = String(passport?.passport_no || passport?.id || "").trim();
        const fileName = `${safeName}_${safePp}.pdf`;

        const pdfUrl = await uploadPdfToTickets(visaPdf, 'Visa', passport.id);

        await savePassport({
            visa_status: 'DONE',
            visa_issued_date: visaDate,
            status: 'Visa Issued',
            visa_pdf: pdfUrl
        });
        const staffPhone = await getStaffPhone(passport.staff || "");
        if (staffPhone) {
            await sendWaDocument(
                staffPhone,
                pdfUrl,
                fileName,
                `✅ *ভিসা ইস্যু সম্পন্ন!*\n\n👤 নাম: ${passport.name}\n🛂 পাসপোর্ট নং: ${passport.passport_no}\n💼 পেশা/ট্রেড: ${passport.category || 'N/A'}\n📅 ইস্যুর তারিখ: ${visaDate}\n\n📌 অনুগ্রহ করে দ্রুত BMET ট্রেনিং ও ফিঙ্গারপ্রিন্ট সম্পন্ন করার ব্যবস্থা করুন। ধন্যবাদ।`
            );
        }



        toast.success("ভিসা PDF সফলভাবে আপলোড ও আপডেট হয়েছে!");
        onSuccess(passport.id, 'visa_status', 'DONE');
        onSuccess(passport.id, 'status', 'Visa Issued');
        onClose();
    } catch (err) {
        toast.error((err instanceof Error ? err.message : 'The workflow change could not be confirmed.') || "Failed to save Visa");
    } finally {
        setUploading(false);
    }
  };

  const handleDelivered = async () => {
    setUploading(true);
    try {
        await savePassport({ status: 'Delivered' });
        toast.success("পাসপোর্ট ডেলিভারি সম্পন্ন!");
        onSuccess(passport.id, 'status', 'Delivered');
        onClose();
    } catch (err) {
        toast.error("Error updating status");
    } finally {
        setUploading(false);
    }
  };

  const handleSaveTrainingFinger = async () => {
    if (!Number.isFinite(Number(manpowerFee)) || Number(manpowerFee) < 0) return toast.error("Please enter a valid fee.");
    setUploading(true);
    try {
      const trainingUrl = trainingFile ? await uploadPdfToTickets(trainingFile, "Training", passport.id) : null;
      const fingerUrl = fingerFile ? await uploadPdfToTickets(fingerFile, "Finger", passport.id) : null;
      await savePassport({ bmet_training_status: 'DONE', manpower_type: manpowerType, manpower_fee: Number(manpowerFee || 0) });
      onSuccess(passport.id, 'bmet_training_status', 'DONE');
      const staffPhone = await getStaffPhone(passport.staff || "");
      if (staffPhone && trainingUrl) await sendWaDocument(staffPhone, trainingUrl, trainingFile!.name, "Manpower training document");
      if (staffPhone && fingerUrl) await sendWaDocument(staffPhone, fingerUrl, fingerFile!.name, "Manpower fingerprint document");
      toast.success("Manpower request saved.");
      onClose();
    } catch { toast.error("Manpower request could not be completed. Refresh to check its status before retrying."); }
    finally { setUploading(false); }
  };
  const handleSaveManpower = async () => {
      if (!manpowerDate || !manpowerPdf) return toast.error("Missing fields");
      setUploading(true);
      try {
          const pdfUrl = await uploadPdfToTickets(manpowerPdf, "Manpower", passport.id);
          await savePassport({ bmet_status: 'COMPLETE' });
          const staffPhone = await getStaffPhone(passport.staff || "");
          if (staffPhone) {
              await sendWaDocument(staffPhone, pdfUrl, getSafeFileName("Manpower"), `✅ *ম্যানপাওয়ার সম্পন্ন!*\n\n👤 নাম: ${passport.name}\n🛂 পাসপোর্ট নং: ${passport.passport_no}\n📅 তারিখ: ${manpowerDate}\n\n📌 ক্লায়েন্টের ম্যানপাওয়ার সম্পন্ন হয়েছে। ফ্লাইটের প্রস্তুতির জন্য দ্রুত পদক্ষেপ নিন। ধন্যবাদ।`);
          }

          toast.success("Manpower Completed!");
          onSuccess(passport.id, 'bmet_status', 'COMPLETE');
          onClose();
      } catch (err) {
          toast.error((err instanceof Error ? err.message : 'The workflow change could not be confirmed.'));
      } finally {
          setUploading(false);
      }
  };

  const handleSaveTicket = async () => {
    if (!flightDate || !ticketPdf || !assignedPersonKey) return toast.error("Missing fields or Assigned Person!");
    setUploading(true);
    try {
        const pdfUrl = await uploadPdfToTickets(ticketPdf, "Ticket", passport.id);
        const staffPhone = await getStaffPhone(passport.staff || "");
        const assignedData = ASSIGNED_PERSONS[assignedPersonKey];

        await savePassport({ ticket_status: 'ISSUE', flight_date: flightDate, ksa_status_note: assignedData.name });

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



        toast.success("Ticket saved.");
        onSuccess(passport.id, 'ticket_status', 'ISSUE');
        onClose();
    } catch (err) {
        toast.error((err instanceof Error ? err.message : 'The workflow change could not be confirmed.'));
    } finally {
        setUploading(false);
    }
  };


  const srpSave=async(patch:Record<string,unknown>,files:Record<string,File|null>={})=>{
      if (!workspace) return;
      if(srpSaving.current)return;srpSaving.current=true;setUploading(true);
      try{for(const [purpose,file] of Object.entries(files))if(file)patch[`${purpose}_pdf`]=await workspace.upload(file,purpose,passport.id);
          await workspace.workflow(passport[workflowSource],patch);toast.success('Workflow saved.');onSuccess(passport.id,editingField,String(patch[editingField]??''));onClose();
      }catch(e){toast.error(e instanceof Error?e.message:'The save could not be confirmed. Refresh before retrying.');}finally{srpSaving.current=false;setUploading(false);}
  };
  const srpHandlers=workspace?{
      updateDB:(status:string)=>srpSave({[editingField]:status}),
      handleSaveMedical:()=>!['FIT','UNFIT','IN-PROGRESS','UNDER REVIEW'].includes(selectedStatus)||selectedStatus==='FIT'&&!medicalDate?toast.error('Choose a status and required date.'):srpSave({medical_status:selectedStatus,...(selectedStatus==='FIT'?{medical_date:`${medicalDate}T00:00:00+06:00`}:{})}),
      handleSaveTakamolTicket:()=>!selectedStatus?toast.error('Select a profession.'):srpSave({takamol_ticket_status:selectedStatus,takamol_fee:takamolFee||'0',takamol_type:takamolType,...(passport.takamol_status?.includes('FAILED')&&takamolType==='Contact'?{takamol_status:'NON-TAKAMOL (CONTACT PAID)'}:{})}),
      handleSaveTakamol:()=>!selectedStatus?toast.error('Select a profession.'):srpSave({takamol_status:selectedStatus,processing_office:mofaOffice||'SRP INT'},{takamol:takamolPdf}),
      handleFailTakamol:(type?:string,category?:string,_send?:boolean,office?:string)=>(type||takamolType).toLowerCase()==='contact'?srpSave({takamol_status:'NON-TAKAMOL (MOFA READY)',takamol_ticket_status:`SWITCHED TO ${category||'VEHICLE CLEANER'}`,processing_office:office||'SRP INT'}):srpSave({takamol_status:'FAILED (RETRY REQUIRED)',takamol_ticket_status:null}),
      handleSaveTasheer:()=>{if(!tasheerDate||!tasheerTime||!tasheerPdf)return toast.error('Select the date, time and PDF.');const dt=`${tasheerDate}T${tasheerTime}:00`,status=`SCHEDULED|${dt}`;return srpSave({tasheer_status:status,mofa_status:status},{tasheer:tasheerPdf});},
      handleSaveVisa:()=>!visaDate||!visaPdf?toast.error('Select the issue date and PDF.'):srpSave({visa_status:'DONE',visa_issued_date:`${visaDate}T00:00:00+06:00`,status:'Visa Issued'},{visa:visaPdf}),
      handleDelivered:()=>srpSave({status:'Delivered'}),
      handleSaveTrainingFinger:()=>srpSave({bmet_training_status:'DONE',manpower_type:manpowerType,manpower_fee:Number(manpowerFee||0)},{training:trainingFile,finger:fingerFile}),
      handleSaveManpower:()=>!manpowerDate||!manpowerPdf?toast.error('Select the date and PDF.'):srpSave({bmet_status:'COMPLETE',manpower_date:`${manpowerDate}T00:00:00+06:00`},{manpower:manpowerPdf}),
      handleSaveTicket:()=>!flightDate||!ticketPdf||!assignedPersonKey?toast.error('Select the flight date, PDF and assigned staff.'):srpSave({ticket_status:'ISSUE',flight_date:`${flightDate}T00:00:00+06:00`,ksa_status_note:assignedPersonKey},{ticket:ticketPdf})
  }:{};
  const rawHandlers={updateDB,handleSaveMedical,handleSaveTakamolTicket,handleSaveTakamol,handleSaveTasheer,handleSaveVisa,handleDelivered,handleSaveTrainingFinger,handleSaveManpower,handleSaveTicket,handleFailTakamol,...srpHandlers};
  const canSave = async (name: string) => {
    const protectedChange=name!=='handleDelivered'&&(name!=='updateDB'||protectedWorkflowFields.has(editingField)||editingField==='status');
    return !protectedChange || await allowLegacyCentralAction(workspace ? workspace.company : 'alislah','workflow');
  };
  const controlledHandlers = {
    updateDB: async (status: string) => { if (await canSave('updateDB')) return rawHandlers.updateDB(status); },
    handleSaveMedical: async () => { if (await canSave('handleSaveMedical')) return rawHandlers.handleSaveMedical(); },
    handleSaveTakamolTicket: async () => { if (await canSave('handleSaveTakamolTicket')) return rawHandlers.handleSaveTakamolTicket(); },
    handleSaveTakamol: async () => { if (await canSave('handleSaveTakamol')) return rawHandlers.handleSaveTakamol(); },
    handleSaveTasheer: async () => { if (await canSave('handleSaveTasheer')) return rawHandlers.handleSaveTasheer(); },
    handleSaveVisa: async () => { if (await canSave('handleSaveVisa')) return rawHandlers.handleSaveVisa(); },
    handleDelivered: async () => { if (await canSave('handleDelivered')) return rawHandlers.handleDelivered(); },
    handleSaveTrainingFinger: async () => { if (await canSave('handleSaveTrainingFinger')) return rawHandlers.handleSaveTrainingFinger(); },
    handleSaveManpower: async () => { if (await canSave('handleSaveManpower')) return rawHandlers.handleSaveManpower(); },
    handleSaveTicket: async () => { if (await canSave('handleSaveTicket')) return rawHandlers.handleSaveTicket(); },
    handleFailTakamol: async (type?: string, category?: string, send?: boolean, office?: string) => { if (await canSave('handleFailTakamol')) return rawHandlers.handleFailTakamol(type, category, send, office); },
  };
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
      handlers: controlledHandlers,
      calculations: {}
  };
}
