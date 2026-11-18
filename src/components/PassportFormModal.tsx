"use client";
import {isUuid} from '@/lib/security/policy';
import {validPassportUpload} from '@/lib/passport-reader/registration-model';
import {allowLegacyCentralAction} from '@/lib/central-services/legacy-client';
import { sendOfficialNotification } from '@/lib/operations/notification-client';

import { useState, useEffect, useMemo, useRef, type ChangeEvent } from "react";
import {flushSync} from "react-dom";
import PassportReaderSavedDetails from "@/components/passport-reader/PassportReaderSavedDetails";
import PassportReaderRegistration, {type RegisteredPassport, type RegistrationInput} from "@/components/passport-reader/PassportReaderRegistration";
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activityLogger";
import {isCommissionRate390000, openingCommissionAmount} from "@/lib/finance/commission-rate";
import { Loader2, UploadCloud, Lock, ShieldAlert } from "lucide-react";
import { toPng } from 'html-to-image';
import toast from "react-hot-toast";

import {passportRecord, workCategory, type PassportUser, type PassportWorkspace, type StaffIdentity} from './passports/passport-types';
export type PassportFormModalProps={isOpen:boolean;onClose:()=>void;onSuccess:()=>void;editData?:Record<string,unknown>|null;currentUser?:PassportUser|null;categoriesList?:Record<string,unknown>[];staffList?:StaffIdentity[];selectedCountry:string;workspace?:PassportWorkspace;allPassportsForRef?:unknown[]};

const getDhakaDate = () => {
    const d = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Dhaka" }));
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export default function PassportFormModal({
    isOpen, onClose, onSuccess, editData:rawEditData, currentUser, categoriesList:rawCategories, staffList, selectedCountry, workspace
}: PassportFormModalProps) {
  const editData=useMemo(()=>rawEditData?passportRecord(rawEditData):null,[rawEditData]);
  const categoriesList=useMemo(()=>rawCategories?.map(workCategory),[rawCategories]);

  const [loading, setLoading] = useState(false);
  const [uploadedFile, setUploadedFile] = useState<string | null>(editData?.passport_scan??null);
  const [manualRegistration,setManualRegistration]=useState(false);
  const [selectedDocument,setSelectedDocument]=useState<File|null>(null);
  const uploadAttempt=useRef<{file:File;key:string;verified?:string}|null>(null);
  const pendingSave=useRef<AbortController|null>(null);
  const isolatedOperations=!!workspace?.operationsPassport&&workspace.company!=='alislah';
  useEffect(()=>()=>{pendingSave.current?.abort();},[isOpen,workspace?.company,editData?.id,currentUser?.id,currentUser?.role]);
  const submissionBusy=useRef(false);
  const savedPassport=useRef<string|null>(null);
  const receiptRef = useRef<HTMLDivElement>(null);

  const [rateType, setRateType] = useState(()=>categoriesList?.find(category=>category.trade===editData?.category)?.type||"Normal");

  const [formData, setFormData] = useState(()=>({name:editData?.name??"",passportNo:editData?.passport_no??"",whatsapp_no:editData?.whatsapp_no||editData?.mobile||"",category:editData?.category??"",staff:editData?.staff??"",amount:Number(editData?.amount??0),medical_fee:String(editData?.medical_fee||""),date:editData?.date||getDhakaDate(),status:editData?.status??"Active"}));

  const isEditMode = editData !== null;

  useEffect(() => { if (isOpen) savedPassport.current = null; }, [isOpen, editData?.id]);

  // অটো-ক্যালকুলেট রেট: ক্যাটাগরি ও রেট টাইপ সিলেক্ট অনুযায়ী ফিক্সড বসবে
  useEffect(() => {
      if (isEditMode || savedPassport.current) {
          // এডিট মোডে থাকলে পূর্বের সেইভ করা এমাউন্ট বজায় থাকবে
          return;
      }

      const selectedCategoryData = (categoriesList || []).find(
          (c) => c.trade === formData.category && (c.type || 'Normal') === rateType
      );
      let baseRate = 0;

      if (selectedCategoryData && selectedCategoryData.rate) {
          baseRate = parseFloat(String(selectedCategoryData.rate).replace(/,/g, ''));
      }

      setFormData(prev => ({ ...prev, amount: baseRate }));
  }, [formData.category, rateType, categoriesList, isEditMode]);

  const [draftSource,setDraftSource]=useState({editData:rawEditData,isOpen,categories:rawCategories,operations:workspace?.operationsPassport});
  if(draftSource.editData!==rawEditData||draftSource.isOpen!==isOpen||draftSource.categories!==rawCategories||draftSource.operations!==workspace?.operationsPassport){
    setDraftSource({editData:rawEditData,isOpen,categories:rawCategories,operations:workspace?.operationsPassport});
    if (editData) {
        const existingCategory = categoriesList?.find((c) => c.trade === editData.category);
        setRateType(existingCategory?.type || "Normal");

        setFormData({
          name:editData.name,category:editData.category??'',staff:editData.staff??'',amount:Number(editData.amount??0),status:editData.status??'Active',
          passportNo: editData.passport_no,
          whatsapp_no: editData.whatsapp_no || editData.mobile || "",
          medical_fee: String(editData.medical_fee || ""),
          date: editData.date || getDhakaDate()
        });
        setUploadedFile(editData.passport_scan || null);
    } else {
        setRateType("Normal");
        setFormData({
            name: "", passportNo: "", whatsapp_no: "", category: "", staff: "",
            amount: 0, medical_fee: "", date: getDhakaDate(), status: "Active"
        });
        setUploadedFile(null);
    }
  }

  const handleInputChange = (e: ChangeEvent<HTMLInputElement|HTMLSelectElement>) => {
    if (isEditMode) return;
    const { name, value } = e.target;
    const updatedValue = (name === 'name' || name === 'passportNo') ? value.toUpperCase() : value;
    setFormData({ ...formData, [name]: updatedValue });
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && workspace) {
      const metadata={company:workspace.company,kind:'passport',fileName:file.name,mimeType:file.type,byteSize:file.size};
      if (!validPassportUpload(metadata)||(!isolatedOperations&&file.type==='application/pdf')) {
        e.target.value='';setSelectedDocument(null);uploadAttempt.current=null;
        toast.error('সঠিক ফরম্যাটের সর্বোচ্চ ৫ MB ফাইল নির্বাচন করুন।');return;
      }
      uploadAttempt.current={file,key:crypto.randomUUID()};
      setSelectedDocument(file);return;
    }
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        toast.error("ফাইল সাইজ সর্বোচ্চ 5MB হতে হবে!");
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        setUploadedFile(reader.result as string);
        toast.success("স্ক্যান ফাইল সংযুক্ত হয়েছে!");
      };
      reader.readAsDataURL(file);
    }
  };

  const cleanPhone = (phone: string) => {
      let digitsOnly = phone.replace(/\D/g, "");
      if (digitsOnly.startsWith("01")) digitsOnly = "88" + digitsOnly;
      if (!digitsOnly.startsWith("880")) digitsOnly = "880" + digitsOnly;
      return digitsOnly;
  };

  const cleanPhoneForSms = (phone: string) => {
      const digitsOnly = phone.replace(/\D/g, "");
      if (digitsOnly.startsWith("880")) return digitsOnly;
      if (digitsOnly.startsWith("01")) return "88" + digitsOnly;
      return digitsOnly;
  };

  const generateAndSendReceipt = async (uniqueId: string, staffName: string, staffPhone: string, receiptData = formData, eventKey?: string) => {
      if (!receiptRef.current || !receiptData.whatsapp_no) return false;

      try {
          const regNoEl = document.getElementById('receipt-dynamic-reg-no');
          if (regNoEl) regNoEl.innerText = uniqueId;

          await new Promise(res => setTimeout(res, 100));

          const dataUrl = await toPng(receiptRef.current, { quality: 1, backgroundColor: "#ffffff", pixelRatio: 2 });
          const imageUrl = dataUrl;

          const waPhone = cleanPhone(receiptData.whatsapp_no);
          const displayStaffPhone = staffPhone ? staffPhone : "09647-160160";

          const waMessage = `👋 সম্মানিত বিদেশগামী যাত্রী,\n\n✅ আপনার পাসপোর্ট সফলভাবে গ্রহণ করা হয়েছে。\n\n📄 Registration ID: ${uniqueId}\n🛂 Passport Number: ${receiptData.passportNo.toUpperCase()}\n🌍 Country: ${selectedCountry}\n💼 Trade: ${receiptData.category}\n💰 Visa Rate: ${receiptData.amount.toLocaleString()} ৳\n🩺 Medical Fee: ${receiptData.medical_fee || '0'} ৳\n📅 Registration Date: ${receiptData.date.split('-').reverse().join('/')}\n\nআপনার পরবর্তী ধাপ সম্পর্কে বিস্তারিত জানতে আমাদের অফিশিয়াল স্টাফ।\n${staffName} : ${displayStaffPhone}\n\nআপনার বিশ্বাস ও আস্থার জন্য আন্তরিক ধন্যবাদ。\n\n🏢 আল ইসলাহ ইন্টারন্যাশনাল\nRecruiting License: RL-1628`;

          const waParams = new URLSearchParams();
          void 0 /* Provider credentials belong only in server configuration. */;
          waParams.append('to', "+" + waPhone);
          waParams.append('image', imageUrl);
          waParams.append('caption', waMessage);

          if (eventKey) waParams.append('eventKey', eventKey);
          await sendOfficialNotification(waParams, 'receipt');
          return true;

      } catch (err) {
          toast.error("রেকর্ড সংরক্ষিত; WhatsApp receipt queue-তে যোগ হয়নি।");
          return false;
      }
  };

  const sendSmsAlert = async (uniqueId: string) => {
      if(!formData.whatsapp_no) return;
      try {
          const smsPhone = cleanPhoneForSms(formData.whatsapp_no);
          const smsText = `আল ইসলাহ ইন্টারন্যাশনাল (RL-1628) আপনার পাসপোর্ট সফলভাবে গ্রহণ করেছে এবং আপনার প্রসেস শুরু হয়েছে।\n\nRegistration ID: ${uniqueId}\nPassport No: ${formData.passportNo.toUpperCase()}\n\nআপনার আস্থার জন্য ধন্যবাদ।`;

          const API_KEY = "";
          const SENDER_ID = "8809648904790";
          const url = `https://bulksmsbd.net/api/smsapi?api_key=${API_KEY}&type=unicode&number=${smsPhone}&senderid=${SENDER_ID}&message=${encodeURIComponent(smsText)}`;

          await fetch(url, { mode: 'no-cors' });
      } catch (error) {
          console.error("Failed to send SMS", error);
      }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if(submissionBusy.current)return;
    if(!workspace && !isEditMode && savedPassport.current){
      toast.error(`পাসপোর্ট ID ${savedPassport.current} ইতিমধ্যে সংরক্ষিত। একই পাসপোর্ট আবার রেজিস্ট্রেশন করবেন না।`);
      return;
    }
    submissionBusy.current=true;
    const abort=new AbortController();pendingSave.current=abort;
    setLoading(true);

    try {
        if(!isEditMode&&!await allowLegacyCentralAction(workspace?workspace.company:'alislah','passport_entry',formData.passportNo,!!workspace?.operationsPassport)){setLoading(false);return;}
        if(workspace){
          abort.signal.throwIfAborted();
          let scan=editData?.scanRef??null;
          if(selectedDocument){
            const attempt=uploadAttempt.current;
            if(attempt?.file!==selectedDocument)throw Error('ফাইলটি আবার নির্বাচন করুন।');
            if(!attempt.verified){
              attempt.verified=await workspace.upload(attempt.file,'scan',editData?.id,abort.signal,attempt.key);
            }
            scan=attempt.verified;
          }
          abort.signal.throwIfAborted();
          if(isEditMode){
            if(workspace.operationsPassport){
              if(!selectedDocument||!scan||(isolatedOperations?!isUuid(scan):!scan.startsWith('data:')||scan===editData.passport_scan))throw Error('নতুন পাসপোর্ট স্ক্যান নির্বাচন করুন।');
              await workspace.save('passport-scan',{id:editData.id,expected:editData.editVersion,patch:{scan}},abort.signal);
            }else{
              if(!scan)throw Error('Choose a passport scan.');
              await workspace.save('passport-scan',{id:editData.id,scan,expectedScan:editData.scanRef??null},abort.signal);
            }
          }else{
            await workspace.save('passport-create',{name:formData.name.trim().toUpperCase(),passport_no:formData.passportNo.trim().toUpperCase(),mobile:formData.whatsapp_no,category:formData.category,rateType,staff:formData.staff,date:formData.date,medical_fee:formData.medical_fee||'0',scan},abort.signal);
          }
          abort.signal.throwIfAborted();
          toast.success(isEditMode?'Passport scan updated.':'Passport registered.');onSuccess();onClose();return;
        }
        // 🚀 ৩。 Edit Passport ফর্মে শুধু Passport Scan আপডেট হবে
        if (isEditMode) {
          if (!uploadedFile) {
            toast.error("অনুগ্রহ করে একটি পাসপোর্ট স্ক্যান ফাইল নির্বাচন করুন!");
            setLoading(false);
            return;
          }

          const { error: editErr } = await supabase
            .from('passport_list')
            .update({
              passport_scan: uploadedFile
            })
            .eq('id', editData.id);

          if (editErr) throw editErr;

          await logActivity('UPDATE', 'Passport List', `Updated scan copy for ${editData.name} (${editData.passport_no})`);
          toast.success("পাসপোর্ট স্ক্যান কপি সফলভাবে আপডেট হয়েছে!");
          setLoading(false);
          onSuccess();
          return;
        }

        // নতুন পাসপোর্ট রেজিস্ট্রেশন লজিক
        const finalStaff = (currentUser?.role === "Admin" || currentUser?.role === "HR" || currentUser?.role === "Operations") ? formData.staff : currentUser?.name??'';
        const dbData = {
            unique_id: "",
            name: formData.name.toUpperCase().trim(),
            passport_no: formData.passportNo.toUpperCase().trim(),
            mobile: formData.whatsapp_no,
            whatsapp_no: formData.whatsapp_no,
            medical_fee: formData.medical_fee || "0",
            category: formData.category,
            staff: finalStaff,
            date: formData.date,
            amount: formData.amount,
            due: formData.amount,
            status: "Active",
            passport_scan: uploadedFile,
            country: selectedCountry
        };

        let nextId = 1231;
        const { data: lastEntry } = await supabase
            .from('passport_list')
            .select('unique_id')
            .order('id', { ascending: false })
            .limit(1)
            .maybeSingle();

        if (lastEntry && lastEntry.unique_id) {
            const numOnly = String(lastEntry.unique_id).replace(/\D/g, '');
            if (numOnly) {
                const lastIdNum = parseInt(numOnly, 10);
                if (lastIdNum >= 1230) nextId = lastIdNum + 1;
            }
        }

        const uniqueId = String(nextId);
        dbData.unique_id = uniqueId;

        const { data: newPassport, error: insErr } = await supabase.from('passport_list').insert([dbData]).select().single();
        if (insErr) throw insErr;
        if (!newPassport?.id) throw Error('পাসপোর্ট সংরক্ষণের ফল নিশ্চিত হয়নি। তালিকা যাচাই করে তারপর আবার চেষ্টা করুন।');
        savedPassport.current=String(newPassport.id);

        let staffPhoneForReceipt = "";

        if(newPassport && dbData.staff) {
            const commAmount = openingCommissionAmount(newPassport.amount, newPassport.category, 'alislah');

            try {
                const {error: commissionError} = await supabase.from('staff_commissions').insert([{
                    passport_id: newPassport.id,
                    staff_name: dbData.staff,
                    amount: commAmount,
                    status: 'LOCKED',
                    country: selectedCountry
                }]);
                if (commissionError) throw commissionError;
            } catch {
                toast.error(`পাসপোর্ট ID ${newPassport.id} সংরক্ষিত হয়েছে, কিন্তু স্টাফ কমিশন সংরক্ষিত হয়েছে কি না নিশ্চিত করা যায়নি। কমিশনের তালিকা যাচাই করুন; একই পাসপোর্ট আবার রেজিস্ট্রেশন করবেন না।`, {duration: 12000});
            }

            try {
                const { data: staffData } = await supabase.from('staff_list').select('phone').eq('name', dbData.staff).maybeSingle();
                staffPhoneForReceipt = staffData?.phone || "";

                if (staffData?.phone) {
                    let cleanPhone = staffData.phone.replace(/\D/g, '');
                    if (cleanPhone.length === 11 && cleanPhone.startsWith('01')) cleanPhone = '88' + cleanPhone;

                    const messageBody = `🎉 *নতুন ফাইল এন্ট্রি*\n\nপ্রিয় ${dbData.staff},\nআপনার প্যানেলে একটি নতুন ক্যান্ডিডেটের ফাইল এন্ট্রি করা হয়েছে।\n\n👤 নাম: ${dbData.name}\n🛂 পাসপোর্ট নং: ${dbData.passport_no}\n🗂️ ক্যাটাগরি: ${dbData.category || 'N/A'}\n🩺 মেডিক্যাল ফি: ${dbData.medical_fee || '0'} ৳\n💰 ভিসা রেট: ${dbData.amount?.toLocaleString() || '0'} ৳\n📍 দেশ: ${selectedCountry}\n\nAL ISLAH INTERNATIONAL (RL-1628)`;

                    await sendOfficialNotification({phone:cleanPhone, message:messageBody, eventKey:`passport-created:${newPassport.id}`});
                }
            } catch (error) {
                console.error("WhatsApp notification error:", error); toast.error("রেকর্ড সংরক্ষিত; staff notification queue-তে যোগ হয়নি।");
            }
        }

        toast.success("নতুন পাসপোর্ট সফলভাবে যোগ হয়েছে!");
        await logActivity('ADD', 'Passport List', `Added new passport for ${dbData.name} (${selectedCountry})`);

        toast.loading("Sending SMS & WhatsApp Receipt...", { duration: 4000 });
        sendSmsAlert(uniqueId);

        await new Promise(resolve => setTimeout(resolve, 500));
        await generateAndSendReceipt(uniqueId, dbData.staff, staffPhoneForReceipt);
        onSuccess();

    } catch (error) {
        if(abort.signal.aborted)return;
        const err=error instanceof Error?error:new Error("Registration was not confirmed.");
        toast.error(workspace?(err.message||"Registration was not confirmed. Check before retrying."):savedPassport.current
          ? `পাসপোর্ট ID ${savedPassport.current} সংরক্ষিত আছে; পরবর্তী কাজ সম্পূর্ণ করা যায়নি। তালিকা যাচাই করুন, একই পাসপোর্ট আবার রেজিস্ট্রেশন করবেন না।`
          : `এরর: ${err.message || "ডাটা সেভ করা যায়নি!"}`);
        setLoading(false);
    }finally{if(!abort.signal.aborted){submissionBusy.current=false;setLoading(false);}}
  };

  // The new medical flow issues its receipt only after Master confirmation.
  // Legacy registration keeps its established follow-up outside that flow.
  const onReaderRegistered = async (saved: RegisteredPassport, input: RegistrationInput, options?: {medicalPayment?: boolean; medicalAlreadyCompleted?: boolean}) => {
    if (options?.medicalPayment || options?.medicalAlreadyCompleted) {
      if (savedPassport.current === String(saved.id)) return;
      if (!workspace) await logActivity('ADD', 'Passport List', `Added new passport for ${saved.name || input.fields.firstName} (${selectedCountry})`);
      savedPassport.current = String(saved.id);
      return;
    }
    if (workspace || savedPassport.current === String(saved.id)) return;
    savedPassport.current = String(saved.id);
    const receiptData = {
      name: saved.name || `${input.fields.firstName} ${input.fields.lastName}`.trim(),
      passportNo: input.fields.passportNo, whatsapp_no: input.business.mobile,
      category: input.business.category, staff: saved.staff || input.business.staff,
      amount: Number(saved.amount ?? input.business.amount), medical_fee: input.business.medical_fee,
      date: input.business.date, status: 'Active',
    };
    flushSync(() => setFormData(receiptData));
    let staffPhone = '';
    let failed = false;
    try {
      const {data, error} = await supabase.from('staff_list').select('phone').eq('name', receiptData.staff).maybeSingle();
      if (error) throw error;
      staffPhone = data?.phone || '';
      if (staffPhone) {
        await sendOfficialNotification({
          phone: cleanPhoneForSms(staffPhone), eventKey: `passport-created:${saved.id}`,
          message: `🎉 *নতুন ফাইল এন্ট্রি*\n\nপ্রিয় ${receiptData.staff},\nআপনার প্যানেলে একটি নতুন ক্যান্ডিডেটের ফাইল এন্ট্রি করা হয়েছে।\n\n👤 নাম: ${receiptData.name}\n🛂 পাসপোর্ট নং: ${receiptData.passportNo}\n🗂️ ক্যাটাগরি: ${receiptData.category}\n🩺 মেডিক্যাল ফি: ${receiptData.medical_fee || '0'} ৳\n💰 ভিসা রেট: ${receiptData.amount.toLocaleString()} ৳\n📍 দেশ: ${selectedCountry}\n\nAL ISLAH INTERNATIONAL (RL-1628)`,
        });
      }
    } catch { failed = true; }
    try { await logActivity('ADD', 'Passport List', `Added new passport for ${receiptData.name} (${selectedCountry})`); }
    catch { failed = true; }
    if (!await generateAndSendReceipt(saved.unique_id, receiptData.staff, staffPhone, receiptData, `passport-receipt:${saved.id}`)) failed = true;
    if (failed) throw Error('REGISTRATION_FOLLOWUP_UNCONFIRMED');
  };

  if (!isOpen) return null;
  const canRegisterManually=isolatedOperations&&currentUser?.role==='Operations';
  const showScanField=!isolatedOperations||workspace?.operationsScanReady===true;
  const hasDocument=!!(selectedDocument||uploadedFile);


  return (
    <>
      {!isEditMode && !(canRegisterManually && manualRegistration) ? <PassportReaderRegistration company={workspace?.company || 'alislah'} currentUser={currentUser || {}} categoriesList={categoriesList} staffList={staffList} selectedCountry={selectedCountry} onClose={onClose} onSuccess={onSuccess} onRegistered={onReaderRegistered} onManualRegistration={canRegisterManually?()=>setManualRegistration(true):undefined}/> : <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-xs overflow-y-auto print:hidden">
        <div className="bg-surface-white w-full max-w-2xl rounded-3xl shadow-2xl overflow-hidden my-auto border-2 border-line-slate-300">

          {/* হেডার */}
          <div className="bg-slate-900 px-6 py-4.5 flex justify-between items-center text-white shrink-0">
            <div>
                <h3 className="font-black text-lg uppercase tracking-wider text-white">
                  {isEditMode ? "Edit Passport Scan Copy" : "New Candidate Registration"}
                </h3>
                <p className="text-xs text-blue-300 font-extrabold tracking-widest uppercase mt-0.5">
                  Workspace: {selectedCountry}
                </p>
            </div>
            <button onClick={onClose} disabled={loading} aria-label="Close" className="text-slate-300 hover:text-white transition text-2xl cursor-pointer p-1">✕</button>
          </div>

          <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-4 max-h-[78vh] overflow-y-auto bg-surface-slate-50 text-ink-slate-950">

            {/* ৩। Edit Mode সতর্কবার্তা */}
            {isEditMode && (
              <div className="bg-surface-amber-50 border-2 border-line-amber-300 p-3.5 rounded-2xl flex items-start gap-2.5 text-ink-amber-950">
                <ShieldAlert size={20} className="text-ink-amber-800 shrink-0 mt-0.5" />
                <p className="text-xs font-black leading-relaxed">
                  ⚠️ সতর্কতা: এডিট মোডে অন্য কোনো তথ্য পরিবর্তন করার পারমিশন নেই। আপনি শুধু পাসপোর্ট স্ক্যান কপিটি পরিবর্তন বা আপলোড করতে পারবেন।
                </p>
              </div>
            )}

            {isEditMode && <PassportReaderSavedDetails company={workspace?.company || 'alislah'} passportId={editData.id} role={currentUser?.role}/>}

            {/* নাম */}
            <div>
                <label className="text-xs font-black text-ink-slate-800 uppercase ml-1 block mb-1">
                  Full Name {isEditMode && <span className="text-ink-slate-500 text-xs print:text-[10px]">(Locked)</span>} <span className="text-ink-red-700">*</span>
                </label>
                <input
                  required
                  disabled={isEditMode}
                  name="name"
                  value={formData.name}
                  onChange={handleInputChange}
                  className={`w-full border-2 p-3 rounded-xl text-sm font-black uppercase shadow-xs outline-none transition ${
                    isEditMode
                      ? "bg-surface-slate-200/80 border-line-slate-300 text-ink-slate-600 cursor-not-allowed"
                      : "bg-surface-white border-line-slate-300 text-ink-slate-950 focus:border-blue-600 focus:bg-surface-white"
                  }`}
                  placeholder="e.g. MOHAMMAD HASAN"
                />
            </div>

            {/* পাসপোর্ট ও হোয়াটসঅ্যাপ */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                    <label className="text-xs font-black text-ink-slate-800 uppercase ml-1 block mb-1">
                      Passport No {isEditMode && <span className="text-ink-slate-500 text-xs print:text-[10px]">(Locked)</span>} <span className="text-ink-red-700">*</span>
                    </label>
                    <input
                      required
                      disabled={isEditMode}
                      name="passportNo"
                      value={formData.passportNo}
                      onChange={handleInputChange}
                      className={`w-full border-2 p-3 rounded-xl text-sm font-mono font-black uppercase shadow-xs outline-none transition ${
                        isEditMode
                          ? "bg-surface-slate-200/80 border-line-slate-300 text-ink-slate-600 cursor-not-allowed"
                          : "bg-surface-white border-line-slate-300 text-ink-slate-950 focus:border-blue-600 focus:bg-surface-white"
                      }`}
                      placeholder="A00000000"
                    />
                </div>
                <div>
                    <label className="text-xs font-black text-ink-emerald-800 uppercase tracking-wider block mb-1 ml-1">
                      WhatsApp No {isEditMode && <span className="text-ink-slate-500 text-xs print:text-[10px]">(Locked)</span>} <span className="text-ink-red-700">*</span>
                    </label>
                    <input
                      required
                      disabled={isEditMode}
                      type="text"
                      name="whatsapp_no"
                      value={formData.whatsapp_no}
                      onChange={handleInputChange}
                      className={`w-full border-2 p-3 rounded-xl text-sm font-mono font-black shadow-xs outline-none transition ${
                        isEditMode
                          ? "bg-surface-slate-200/80 border-line-slate-300 text-ink-slate-600 cursor-not-allowed"
                          : "bg-surface-white border-line-emerald-300 text-ink-emerald-950 focus:border-emerald-600"
                      }`}
                      placeholder="01XXXXXXXXX"
                    />
                </div>
            </div>

            {/* ক্যাটাগরি, রেট টাইপ ও স্টাফ */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                    <label className="text-xs font-black text-ink-slate-800 uppercase ml-1 block mb-1">
                      Rate Type <span className="text-ink-red-700">*</span>
                    </label>
                    <select
                        required
                        disabled={isEditMode}
                        value={rateType}
                        onChange={(e) => {
                            setRateType(e.target.value);
                            setFormData({ ...formData, category: "" });
                        }}
                        className={`w-full border-2 p-3 rounded-xl text-xs font-black outline-none shadow-xs cursor-pointer ${
                          isEditMode
                            ? "bg-surface-slate-200/80 border-line-slate-300 text-ink-slate-600 cursor-not-allowed"
                            : "bg-surface-white border-line-slate-300 text-ink-slate-900 focus:border-blue-600"
                        }`}
                    >
                        <option value="Normal">Normal Rate</option>
                        <option value="B2B">B2B Rate</option>
                    </select>
                </div>
                <div>
                    <label className="text-xs font-black text-ink-slate-800 uppercase ml-1 block mb-1">
                      Category <span className="text-ink-red-700">*</span>
                    </label>
                    <select
                      required
                      disabled={isEditMode || !rateType}
                      name="category"
                      value={formData.category}
                      onChange={handleInputChange}
                      className={`w-full border-2 p-3 rounded-xl text-xs font-black outline-none shadow-xs uppercase cursor-pointer ${
                        isEditMode
                          ? "bg-surface-slate-200/80 border-line-slate-300 text-ink-slate-600 cursor-not-allowed"
                          : "bg-surface-white border-line-slate-300 text-ink-slate-900 focus:border-blue-600"
                      }`}
                    >
                        <option value="">Select Job</option>
                        {categoriesList?.filter((c) => (c.type || 'Normal') === rateType).map((c, i) => (
                          <option key={i} value={c.trade}>{c.trade}</option>
                        ))}
                    </select>
                </div>
                <div>
                    <label className="text-xs font-black text-ink-slate-800 uppercase ml-1 block mb-1">
                      Staff Reference <span className="text-ink-red-700">*</span>
                    </label>
                    <select
                      required
                      disabled={isEditMode || (currentUser?.role !== 'Admin' && currentUser?.role !== 'HR' && currentUser?.role !== 'Operations')}
                      name="staff"
                      value={formData.staff}
                      onChange={handleInputChange}
                      className={`w-full border-2 p-3 rounded-xl text-xs font-black outline-none shadow-xs uppercase cursor-pointer ${
                        isEditMode || (currentUser?.role !== 'Admin' && currentUser?.role !== 'HR' && currentUser?.role !== 'Operations')
                          ? "bg-surface-slate-200/80 border-line-slate-300 text-ink-slate-600 cursor-not-allowed"
                          : "bg-surface-white border-line-slate-300 text-ink-slate-900 focus:border-blue-600"
                      }`}
                    >
                        <option value="">Select Staff</option>
                        {staffList?.map((s) => (
                          <option key={s.username} value={isolatedOperations&&!isEditMode?String(s.id):s.name}>{s.name}</option>
                        ))}
                    </select>
                </div>
            </div>

            {/* ২। Visa Rate (Package) লকড + মেডিক্যাল ফি */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-surface-emerald-50/80 p-4 rounded-2xl border-2 border-line-emerald-300">
                <div>
                    <label className="text-xs font-black text-ink-emerald-950 uppercase tracking-wide block mb-1">
                      Medical Fee (মেডিক্যাল ফি) <span className="text-ink-red-700">*</span>
                    </label>
                    <input
                      required
                      disabled={isEditMode}
                      type="number"
                      name="medical_fee"
                      value={formData.medical_fee}
                      onChange={handleInputChange}
                      className={`w-full border-2 p-3 rounded-xl text-sm font-black outline-none ${
                        isEditMode
                          ? "bg-surface-slate-200/80 border-line-slate-300 text-ink-slate-600 cursor-not-allowed"
                          : "bg-surface-white border-emerald-400 text-ink-emerald-950 focus:border-emerald-600"
                      }`}
                      placeholder="e.g. 8500"
                    />
                </div>

                {/* 🚀 ২। Visa Rate: চেঞ্জ বা এডিট করা যাবে না (Locked) */}
                <div>
                    <label className="text-xs font-black text-ink-indigo-950 uppercase tracking-wide block mb-1 flex items-center justify-between">
                      <span className="flex items-center gap-1">
                        <Lock size={13} className="text-ink-indigo-700" /> Visa Rate (Package) *
                      </span>
                      <span className="text-xs print:text-[10px] text-ink-indigo-700 bg-surface-indigo-100 border border-line-indigo-200 px-1.5 py-0.5 rounded font-black">
                        Auto Fixed
                      </span>
                    </label>
                    <input
                      readOnly
                      type="number"
                      name="amount"
                      value={formData.amount}
                      className="w-full border-2 border-line-slate-300 p-3 rounded-xl text-base font-black text-ink-slate-700 bg-surface-slate-200/90 outline-none cursor-not-allowed shadow-inner"
                      placeholder="0"
                      title="ভিসা প্যাকেজ রেট অটোমেটিক নির্ধারিত থাকে, ম্যানুয়ালি পরিবর্তন করা যাবে না"
                    />
                    <span className="text-xs print:text-[10px] font-bold text-ink-slate-500 mt-1 block">
                      🔒 ক্যাটাগরি অনুযায়ী প্যাকেজ মূল্য লক করা আছে।
                    </span>
                    {!workspace && !isEditMode && isCommissionRate390000(formData.amount) && (
                      <p className="mt-2 text-xs font-bold text-ink-indigo-700">এই প্যাকেজে স্টাফ কমিশন স্বয়ংক্রিয়ভাবে ২০,০০০ টাকা হবে।</p>
                    )}
                </div>
            </div>

            {/* মোট প্যাকেজ হাইলাইট কার্ড */}
            <div className="bg-slate-900 border-2 border-slate-800 p-4 rounded-2xl shadow-sm text-center">
                <p className="text-xs font-black text-slate-300 uppercase tracking-widest mb-0.5">Agreed Package Value</p>
                <h2 className="text-3xl sm:text-4xl font-black text-ink-emerald-400 tracking-tight">
                    {Number(formData.amount || 0).toLocaleString()} <span className="text-base text-slate-300 font-bold">৳</span>
                </h2>
            </div>

            {/* ৩। পাসপোর্ট স্ক্যান ফাইল আপলোড এরিয়া (এডিট মোডে শুধুমাত্র এটি সক্রিয় থাকবে) */}
            {showScanField&&<div className={`p-4 rounded-2xl border-2 transition-all ${
              isEditMode
                ? "bg-surface-blue-50/80 border-blue-400 shadow-md ring-2 ring-line-blue-200"
                : "bg-surface-white border-dashed border-line-slate-300 hover:bg-surface-slate-100"
            }`}>
                <div className="flex justify-between items-center mb-2">
                  <label className="text-xs font-black uppercase tracking-wider text-ink-slate-900 flex items-center gap-1.5">
                    <UploadCloud size={16} className={isEditMode ? "text-ink-blue-600" : "text-ink-slate-600"} />
                    Passport Scan Copy {isEditMode ? "(সক্রিয় / পরিবর্তনযোগ্য)" : "(ঐচ্ছিক)"}
                  </label>
                  {hasDocument && (
                    <span className="text-xs print:text-[10px] font-black bg-surface-emerald-100 text-ink-emerald-800 border border-line-emerald-300 px-2 py-0.5 rounded-full">
                      {selectedDocument?'ফাইল নির্বাচিত':'✓ ফাইল সংযুক্ত'}
                    </span>
                  )}
                </div>

                <label className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-line-slate-300 rounded-xl cursor-pointer hover:border-blue-500 bg-surface-white transition group">
                    <span className="text-3xl mb-1">{hasDocument ? "📄" : "☁️"}</span>
                    <span className="text-xs font-black text-ink-slate-800 group-hover:text-ink-blue-600">
                      {workspace?(selectedDocument?.name||(hasDocument?"Replace passport scan":"Choose a passport scan")):uploadedFile ? "নতুন স্ক্যান ফাইল সিলেক্ট করুন" : "পাসপোর্টের ছবি বা PDF আপলোড করতে ক্লিক করুন"}
                    </span>
                    <span className="text-xs print:text-[10px] text-ink-slate-500 font-bold mt-0.5">{workspace?(isolatedOperations?"JPG, PNG, WebP or PDF · Up to 5 MB":"JPG, PNG or WebP · Up to 5 MB"):"JPG, PNG বা PDF (সর্বোচ্চ 5MB)"}</span>
                    <input type="file" disabled={loading} accept={workspace?(isolatedOperations?"image/jpeg,image/png,image/webp,application/pdf":"image/jpeg,image/png,image/webp"):"image/*,application/pdf"} onChange={handleFileChange} className="hidden" />
                </label>
            </div>}

            {/* সাবমিট বাটন */}
            <div className="pt-2">
                <button
                  disabled={loading || (!isEditMode && !formData.category) || (!!workspace?.operationsPassport && isEditMode && !selectedDocument)}
                  type="submit"
                  className="w-full bg-action-blue-600 hover:bg-blue-700 active:scale-95 disabled:bg-slate-600 text-white py-4 rounded-2xl font-black uppercase tracking-wider shadow-lg transition-all flex items-center justify-center gap-2 text-sm cursor-pointer"
                >
                    {loading ? (
                      <><Loader2 className="animate-spin" size={18}/>{workspace?"Saving…":"সংরক্ষণ করা হচ্ছে..."}</>
                    ) : isEditMode ? (
                      workspace?"Update Passport Scan":"💾 শুধুমাত্র পাসপোর্ট স্ক্যান আপডেট করুন"
                    ) : (
                      workspace?"Register Passport":"🚀 রেজিস্টার ও রিসিট পাঠান"
                    )}
                </button>
            </div>

          </form>
        </div>
      </div>}

      {/* 🌟 রিসিটের হিডেন টেমপ্লেট 🌟 */}
      {!workspace&&<div className="fixed top-[-9999px] left-[-9999px] pointer-events-none print:hidden">
          <div ref={receiptRef} className="theme-paper w-[850px] bg-surface-white relative p-12 font-sans text-ink-black overflow-hidden">
              <div className="absolute top-0 left-0 w-32 h-32 overflow-hidden">
                  <div className="w-4 h-[120px] bg-[#00AEEF] absolute left-0 top-0"></div>
                  <div className="h-4 w-[120px] bg-[#00AEEF] absolute left-0 top-0"></div>
              </div>
              <div className="absolute top-0 right-0 w-8 h-32 overflow-hidden">
                  <div className="w-2 h-[80px] bg-[#ED1C24] absolute right-0 top-10"></div>
              </div>

              <div className="flex justify-between items-start mb-10 pl-6 relative z-10">
                  <div className="pt-4 flex flex-col items-center">
                      <h1 className="text-5xl font-black tracking-tighter text-ink-black leading-none">
                          <span className="text-[#00AEEF]">AL</span> <span className="text-[#ED1C24]">ISLAH</span>
                      </h1>
                      <p className="text-xs font-bold tracking-widest uppercase text-ink-black mt-1 text-center w-full">INTERNATIONAL RL-1628</p>
                  </div>
                  <div className="text-right pt-2 text-sm leading-relaxed text-ink-black">
                      <h2 className="text-2xl font-bold text-[#ED1C24] uppercase mb-1">AL ISLAH INT</h2>
                      <p className="font-semibold text-ink-black">KA-9, KURATOLI</p>
                      <p className="font-semibold text-ink-black">KHILKHET, DHAKA-1229</p>
                      <p className="text-ink-black underline font-semibold">info@alislahint.com</p>
                      <p className="font-bold text-ink-black">09647-160160</p>
                  </div>
              </div>

              <div className="flex justify-center mb-10 relative z-10">
                  <div className="bg-[#059669] text-white px-12 py-2.5 rounded-full shadow-sm border-2 border-white outline outline-1 outline-[#059669]">
                      <h2 className="text-xl font-bold uppercase tracking-widest">Registration & Medical Receipt</h2>
                  </div>
              </div>

              <div className="space-y-6 px-4 relative z-10 text-lg font-medium text-ink-black">
                  <div className="flex justify-between items-end">
                      <div className="flex items-end gap-2 w-1/2">
                          <span className="whitespace-nowrap font-bold text-ink-black">Reg. No:</span>
                          <div id="receipt-dynamic-reg-no" className="border-b-2 border-dotted border-black flex-1 text-center font-mono font-black text-ink-blue-700 text-xl">
                              PENDING
                          </div>
                      </div>
                      <div className="flex items-end gap-2 w-1/3 justify-end">
                          <span className="whitespace-nowrap font-bold text-ink-black">Date :</span>
                          <div className="border-b-2 border-dotted border-black w-36 text-center font-bold text-ink-black">{formData.date.split('-').reverse().join('/')}</div>
                      </div>
                  </div>

                  <div className="flex items-end gap-2">
                      <span className="whitespace-nowrap font-bold text-ink-black">Received with thanks from :</span>
                      <div className="border-b-2 border-dotted border-black flex-1 px-4 font-black uppercase text-xl text-ink-black">{formData.name || "N/A"}</div>
                  </div>

                  <div className="flex items-end gap-2">
                      <span className="whitespace-nowrap font-bold text-ink-black">Passport No :</span>
                      <div className="border-b-2 border-dotted border-black flex-1 px-4 font-bold tracking-widest text-ink-black">{formData.passportNo.toUpperCase() || "N/A"}</div>
                  </div>

                  <div className="flex items-end gap-2">
                      <span className="whitespace-nowrap font-bold text-ink-black">For the purpose of :</span>
                      <div className="border-b-2 border-dotted border-black flex-1 px-4 font-bold text-ink-black">Visa Processing ({selectedCountry}) - <span className="font-black uppercase">{formData.category || "N/A"}</span></div>
                  </div>

                  <div className="mt-10 border-2 border-black p-6 bg-surface-slate-50">
                      <div className="flex justify-between items-center border-b border-dotted border-gray-400 pb-4 mb-4">
                          <span className="font-bold text-ink-gray-700 text-lg">Total Agreed Package Value</span>
                          <span className="font-black text-2xl">{Number(formData.amount).toLocaleString()} ৳</span>
                      </div>
                      <div className="flex justify-between items-center">
                          <span className="font-black uppercase text-ink-emerald-700 text-xl">Medical Fee Received</span>
                          <span className="font-black text-4xl text-ink-emerald-700">{Number(formData.medical_fee || 0).toLocaleString()} ৳</span>
                      </div>
                  </div>
              </div>

              <div className="mt-8 px-4 text-sm font-bold text-ink-red-700">
                  * This is a system generated digital receipt for tracking registration and medical fee records.
              </div>

              <div className="mt-28 px-4 flex justify-between items-end relative z-10 pb-8">
                  <div className="text-center flex flex-col items-center">
                      <div className="w-60 border-t-2 border-black mt-1 mb-1"></div>
                      <p className="text-sm font-bold text-ink-black uppercase tracking-wider">Candidate Signature</p>
                  </div>
                  <div className="text-center relative flex flex-col items-center">
                      <div className="w-60 border-t-2 border-black mb-1 relative z-10"></div>
                      <p className="text-sm font-black text-ink-black uppercase tracking-wider">Authorized Signature</p>
                      <p className="text-xs font-semibold text-ink-gray-600 uppercase mt-0.5">Al Islah International</p>
                  </div>
              </div>

              <div className="absolute bottom-0 left-0 right-0 h-4 flex">
                  <div className="w-1/3 bg-[#00AEEF]"></div>
                  <div className="w-1/3 bg-slate-700"></div>
                  <div className="w-1/3 bg-[#ED1C24]"></div>
              </div>
              <div className="absolute bottom-4 left-0 w-0 h-0 border-l-[50px] border-l-[#00AEEF] border-t-[30px] border-t-transparent border-b-[0px] border-b-transparent"></div>
          </div>
      </div>}
    </>
  );
}
