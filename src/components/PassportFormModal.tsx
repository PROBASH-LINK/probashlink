"use client";

import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activityLogger";
import { Loader2, UploadCloud, Lock, AlertCircle, ShieldAlert } from "lucide-react";
import { toPng } from 'html-to-image';
import toast from "react-hot-toast";

const getDhakaDate = () => {
    const d = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Dhaka" }));
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export default function PassportFormModal({ 
    isOpen, onClose, onSuccess, editData, currentUser, categoriesList, staffList, selectedCountry 
}: any) {
  
  const [loading, setLoading] = useState(false);
  const [uploadedFile, setUploadedFile] = useState<string | null>(null);
  const receiptRef = useRef<HTMLDivElement>(null);

  const [rateType, setRateType] = useState("Normal");

  const [formData, setFormData] = useState({
    name: "", passportNo: "", whatsapp_no: "", category: "", staff: "", 
    amount: 0, medical_fee: "", date: getDhakaDate(), status: "Active"
  });

  const isEditMode = Boolean(editData);

  // অটো-ক্যালকুলেট রেট: ক্যাটাগরি ও রেট টাইপ সিলেক্ট অনুযায়ী ফিক্সড বসবে
  useEffect(() => {
      if (isEditMode) {
          // এডিট মোডে থাকলে পূর্বের সেইভ করা এমাউন্ট বজায় থাকবে
          return;
      }

      const selectedCategoryData = (categoriesList || []).find(
          (c: any) => c.trade === formData.category && (c.type || 'Normal') === rateType
      );
      let baseRate = 0;
      
      if (selectedCategoryData && selectedCategoryData.rate) {
          baseRate = parseFloat(String(selectedCategoryData.rate).replace(/,/g, ''));
      }

      setFormData(prev => ({ ...prev, amount: baseRate }));
  }, [formData.category, rateType, categoriesList, isEditMode]);

  useEffect(() => {
    if (editData) {
        const existingCategory = categoriesList?.find((c: any) => c.trade === editData.category);
        setRateType(existingCategory?.type || "Normal");

        setFormData({ 
          ...editData, 
          passportNo: editData.passport_no,
          whatsapp_no: editData.whatsapp_no || editData.mobile || "", 
          medical_fee: editData.medical_fee || "",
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
  }, [editData, isOpen, categoriesList]);

  const handleInputChange = (e: any) => {
    if (isEditMode) return; // এডিট মোডে টেক্সট ইনপুট চেঞ্জ ব্লক
    const { name, value } = e.target;
    const updatedValue = (name === 'name' || name === 'passportNo') ? value.toUpperCase() : value;
    setFormData({ ...formData, [name]: updatedValue });
  };

  const handleFileChange = (e: any) => {
    const file = e.target.files?.[0];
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
      let digitsOnly = phone.replace(/\D/g, "");
      if (digitsOnly.startsWith("880")) return digitsOnly;
      if (digitsOnly.startsWith("01")) return "88" + digitsOnly;
      return digitsOnly; 
  };

  const generateAndSendReceipt = async (uniqueId: string, staffName: string, staffPhone: string) => {
      if (!receiptRef.current || !formData.whatsapp_no) return;

      try {
          const regNoEl = document.getElementById('receipt-dynamic-reg-no');
          if (regNoEl) regNoEl.innerText = uniqueId;
          
          await new Promise(res => setTimeout(res, 100));

          const dataUrl = await toPng(receiptRef.current, { quality: 1, backgroundColor: "#ffffff", pixelRatio: 2 });
          const response = await fetch(dataUrl);
          const blob = await response.blob();
          
          const fileName = `registration_${formData.passportNo}_${Date.now()}.png`;
          const { error: uploadError } = await supabase.storage.from('receipts').upload(fileName, blob, { contentType: 'image/png' });
          if (uploadError) throw uploadError;

          const { data: publicUrlData } = supabase.storage.from('receipts').getPublicUrl(fileName);
          const imageUrl = publicUrlData.publicUrl;

          const waPhone = cleanPhone(formData.whatsapp_no);
          const displayStaffPhone = staffPhone ? staffPhone : "09647-160160";
          
          const waMessage = `👋 সম্মানিত বিদেশগামী যাত্রী,\n\n✅ আপনার পাসপোর্ট সফলভাবে গ্রহণ করা হয়েছে。\n\n📄 Registration ID: ${uniqueId}\n🛂 Passport Number: ${formData.passportNo.toUpperCase()}\n🌍 Country: ${selectedCountry}\n💼 Trade: ${formData.category}\n💰 Visa Rate: ${formData.amount.toLocaleString()} ৳\n🩺 Medical Fee: ${formData.medical_fee || '0'} ৳\n📅 Registration Date: ${formData.date.split('-').reverse().join('/')}\n\nআপনার পরবর্তী ধাপ সম্পর্কে বিস্তারিত জানতে আমাদের অফিশিয়াল স্টাফ।\n${staffName} : ${displayStaffPhone}\n\nআপনার বিশ্বাস ও আস্থার জন্য আন্তরিক ধন্যবাদ。\n\n🏢 আল ইসলাহ ইন্টারন্যাশনাল\nRecruiting License: RL-1628`;

          const waParams = new URLSearchParams();
          waParams.append('token', 'j4wmrhbthtv5m0w5'); 
          waParams.append('to', "+" + waPhone);
          waParams.append('image', imageUrl);
          waParams.append('caption', waMessage);

          await fetch(`https://api.ultramsg.com/instance165313/messages/image`, {
              method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: waParams.toString()
          });

      } catch (err) {
          console.error("Failed to generate/send WA receipt", err);
      }
  };

  const sendSmsAlert = async (uniqueId: string) => {
      if(!formData.whatsapp_no) return;
      try {
          const smsPhone = cleanPhoneForSms(formData.whatsapp_no);
          const smsText = `আল ইসলাহ ইন্টারন্যাশনাল (RL-1628) আপনার পাসপোর্ট সফলভাবে গ্রহণ করেছে এবং আপনার প্রসেস শুরু হয়েছে।\n\nRegistration ID: ${uniqueId}\nPassport No: ${formData.passportNo.toUpperCase()}\n\nআপনার আস্থার জন্য ধন্যবাদ।`;
          
          const API_KEY = "HQhy3vfn2LSgTHE8RSSw";
          const SENDER_ID = "8809648904790";
          const url = `https://bulksmsbd.net/api/smsapi?api_key=${API_KEY}&type=unicode&number=${smsPhone}&senderid=${SENDER_ID}&message=${encodeURIComponent(smsText)}`;

          await fetch(url, { mode: 'no-cors' });
      } catch (error) {
          console.error("Failed to send SMS", error);
      }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
        // 🚀 ৩। Edit Passport ফর্মে শুধু Passport Scan আপডেট হবে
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
        const finalStaff = (currentUser?.role === "Admin" || currentUser?.role === "HR") ? formData.staff : currentUser?.name;
        const dbData: any = {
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
        
        let staffPhoneForReceipt = "";

        if(newPassport && dbData.staff) {
            const isFreeVisa = formData.category && (formData.category.toLowerCase().includes("free visa") || formData.category.includes("ফ্রি ভিসা"));
            const commAmount = isFreeVisa ? 10000 : 30000;
            
            await supabase.from('staff_commissions').insert([{
                passport_id: newPassport.id,
                staff_name: dbData.staff,
                amount: commAmount,
                status: 'LOCKED',
                country: selectedCountry 
            }]);

            try {
                const { data: staffData } = await supabase.from('staff_list').select('phone').eq('name', dbData.staff).maybeSingle();
                staffPhoneForReceipt = staffData?.phone || "";

                if (staffData?.phone) {
                    let cleanPhone = staffData.phone.replace(/\D/g, ''); 
                    if (cleanPhone.length === 11 && cleanPhone.startsWith('01')) cleanPhone = '88' + cleanPhone;

                    const messageBody = `🎉 *নতুন ফাইল এন্ট্রি*\n\nপ্রিয় ${dbData.staff},\nআপনার প্যানেলে একটি নতুন ক্যান্ডিডেটের ফাইল এন্ট্রি করা হয়েছে।\n\n👤 নাম: ${dbData.name}\n🛂 পাসপোর্ট নং: ${dbData.passport_no}\n🗂️ ক্যাটাগরি: ${dbData.category || 'N/A'}\n🩺 মেডিক্যাল ফি: ${dbData.medical_fee || '0'} ৳\n💰 ভিসা রেট: ${dbData.amount?.toLocaleString() || '0'} ৳\n📍 দেশ: ${selectedCountry}\n\nAL ISLAH INTERNATIONAL (RL-1628)`;

                    await fetch('/api/send-whatsapp', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ phone: cleanPhone, message: messageBody })
                    });
                }
            } catch (error) { 
                console.error("WhatsApp notification error:", error); 
            }
        }

        toast.success("নতুন পাসপোর্ট সফলভাবে যোগ হয়েছে!");
        await logActivity('ADD', 'Passport List', `Added new passport for ${dbData.name} (${selectedCountry})`);

        toast.loading("Sending SMS & WhatsApp Receipt...", { duration: 4000 });
        sendSmsAlert(uniqueId);
        
        setTimeout(async () => {
            await generateAndSendReceipt(uniqueId, dbData.staff, staffPhoneForReceipt);
            setLoading(false);
            onSuccess(); 
        }, 500);

    } catch (err: any) {
        toast.error(`এরর: ${err.message || "ডাটা সেভ করা যায়নি!"}`);
        setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-xs overflow-y-auto print:hidden">
        <div className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl overflow-hidden my-auto border-2 border-slate-300">
          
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
            <button onClick={onClose} className="text-slate-300 hover:text-white transition text-2xl cursor-pointer p-1">✕</button>
          </div>

          <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-4 max-h-[78vh] overflow-y-auto bg-slate-50 text-slate-950">
            
            {/* ৩। Edit Mode সতর্কবার্তা */}
            {isEditMode && (
              <div className="bg-amber-50 border-2 border-amber-300 p-3.5 rounded-2xl flex items-start gap-2.5 text-amber-950">
                <ShieldAlert size={20} className="text-amber-600 shrink-0 mt-0.5" />
                <p className="text-xs font-black leading-relaxed">
                  ⚠️ সতর্কতা: এডিট মোডে অন্য কোনো তথ্য পরিবর্তন করার পারমিশন নেই। আপনি শুধু পাসপোর্ট স্ক্যান কপিটি পরিবর্তন বা আপলোড করতে পারবেন।
                </p>
              </div>
            )}

            {/* নাম */}
            <div>
                <label className="text-xs font-black text-slate-800 uppercase ml-1 block mb-1">
                  Full Name {isEditMode && <span className="text-slate-500 text-[10px]">(Locked)</span>} <span className="text-red-600">*</span>
                </label>
                <input 
                  required 
                  disabled={isEditMode}
                  name="name" 
                  value={formData.name} 
                  onChange={handleInputChange} 
                  className={`w-full border-2 p-3 rounded-xl text-sm font-black uppercase shadow-xs outline-none transition ${
                    isEditMode 
                      ? "bg-slate-200/80 border-slate-300 text-slate-600 cursor-not-allowed" 
                      : "bg-white border-slate-300 text-slate-950 focus:border-blue-600 focus:bg-white"
                  }`} 
                  placeholder="e.g. MOHAMMAD HASAN" 
                />
            </div>

            {/* পাসপোর্ট ও হোয়াটসঅ্যাপ */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                    <label className="text-xs font-black text-slate-800 uppercase ml-1 block mb-1">
                      Passport No {isEditMode && <span className="text-slate-500 text-[10px]">(Locked)</span>} <span className="text-red-600">*</span>
                    </label>
                    <input 
                      required 
                      disabled={isEditMode}
                      name="passportNo" 
                      value={formData.passportNo} 
                      onChange={handleInputChange} 
                      className={`w-full border-2 p-3 rounded-xl text-sm font-mono font-black uppercase shadow-xs outline-none transition ${
                        isEditMode 
                          ? "bg-slate-200/80 border-slate-300 text-slate-600 cursor-not-allowed" 
                          : "bg-white border-slate-300 text-slate-950 focus:border-blue-600 focus:bg-white"
                      }`} 
                      placeholder="A00000000" 
                    />
                </div>
                <div>
                    <label className="text-xs font-black text-emerald-800 uppercase tracking-wider block mb-1 ml-1">
                      WhatsApp No {isEditMode && <span className="text-slate-500 text-[10px]">(Locked)</span>} <span className="text-red-600">*</span>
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
                          ? "bg-slate-200/80 border-slate-300 text-slate-600 cursor-not-allowed" 
                          : "bg-white border-emerald-300 text-emerald-950 focus:border-emerald-600"
                      }`} 
                      placeholder="01XXXXXXXXX" 
                    />
                </div>
            </div>

            {/* ক্যাটাগরি, রেট টাইপ ও স্টাফ */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                    <label className="text-xs font-black text-slate-800 uppercase ml-1 block mb-1">
                      Rate Type <span className="text-red-600">*</span>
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
                            ? "bg-slate-200/80 border-slate-300 text-slate-600 cursor-not-allowed" 
                            : "bg-white border-slate-300 text-slate-900 focus:border-blue-600"
                        }`}
                    >
                        <option value="Normal">Normal Rate</option>
                        <option value="B2B">B2B Rate</option>
                    </select>
                </div>
                <div>
                    <label className="text-xs font-black text-slate-800 uppercase ml-1 block mb-1">
                      Category <span className="text-red-600">*</span>
                    </label>
                    <select 
                      required 
                      disabled={isEditMode || !rateType}
                      name="category" 
                      value={formData.category} 
                      onChange={handleInputChange} 
                      className={`w-full border-2 p-3 rounded-xl text-xs font-black outline-none shadow-xs uppercase cursor-pointer ${
                        isEditMode 
                          ? "bg-slate-200/80 border-slate-300 text-slate-600 cursor-not-allowed" 
                          : "bg-white border-slate-300 text-slate-900 focus:border-blue-600"
                      }`}
                    >
                        <option value="">Select Job</option>
                        {categoriesList?.filter((c: any) => (c.type || 'Normal') === rateType).map((c:any, i:number) => (
                          <option key={i} value={c.trade}>{c.trade}</option>
                        ))}
                    </select>
                </div>
                <div>
                    <label className="text-xs font-black text-slate-800 uppercase ml-1 block mb-1">
                      Staff Reference <span className="text-red-600">*</span>
                    </label>
                    <select 
                      required 
                      disabled={isEditMode || (currentUser?.role !== 'Admin' && currentUser?.role !== 'HR')}
                      name="staff" 
                      value={formData.staff} 
                      onChange={handleInputChange} 
                      className={`w-full border-2 p-3 rounded-xl text-xs font-black outline-none shadow-xs uppercase cursor-pointer ${
                        isEditMode || (currentUser?.role !== 'Admin' && currentUser?.role !== 'HR')
                          ? "bg-slate-200/80 border-slate-300 text-slate-600 cursor-not-allowed" 
                          : "bg-white border-slate-300 text-slate-900 focus:border-blue-600"
                      }`}
                    >
                        <option value="">Select Staff</option>
                        {staffList?.map((s:any) => (
                          <option key={s.username} value={s.name}>{s.name}</option>
                        ))}
                    </select>
                </div>
            </div>

            {/* ২। Visa Rate (Package) লকড + মেডিক্যাল ফি */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-emerald-50/80 p-4 rounded-2xl border-2 border-emerald-300">
                <div>
                    <label className="text-xs font-black text-emerald-950 uppercase tracking-wide block mb-1">
                      Medical Fee (মেডিক্যাল ফি) <span className="text-red-600">*</span>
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
                          ? "bg-slate-200/80 border-slate-300 text-slate-600 cursor-not-allowed" 
                          : "bg-white border-emerald-400 text-emerald-950 focus:border-emerald-600"
                      }`} 
                      placeholder="e.g. 8500" 
                    />
                </div>

                {/* 🚀 ২। Visa Rate: চেঞ্জ বা এডিট করা যাবে না (Locked) */}
                <div>
                    <label className="text-xs font-black text-indigo-950 uppercase tracking-wide block mb-1 flex items-center justify-between">
                      <span className="flex items-center gap-1">
                        <Lock size={13} className="text-indigo-700" /> Visa Rate (Package) *
                      </span>
                      <span className="text-[10px] text-indigo-700 bg-indigo-100 border border-indigo-200 px-1.5 py-0.5 rounded font-black">
                        Auto Fixed
                      </span>
                    </label>
                    <input 
                      readOnly
                      type="number" 
                      name="amount" 
                      value={formData.amount} 
                      className="w-full border-2 border-slate-300 p-3 rounded-xl text-base font-black text-slate-700 bg-slate-200/90 outline-none cursor-not-allowed shadow-inner" 
                      placeholder="0" 
                      title="ভিসা প্যাকেজ রেট অটোমেটিক নির্ধারিত থাকে, ম্যানুয়ালি পরিবর্তন করা যাবে না"
                    />
                    <span className="text-[10px] font-bold text-slate-500 mt-1 block">
                      🔒 ক্যাটাগরি অনুযায়ী প্যাকেজ মূল্য লক করা আছে।
                    </span>
                </div>
            </div>

            {/* মোট প্যাকেজ হাইলাইট কার্ড */}
            <div className="bg-slate-900 border-2 border-slate-800 p-4 rounded-2xl shadow-sm text-center">
                <p className="text-xs font-black text-slate-300 uppercase tracking-widest mb-0.5">Agreed Package Value</p>
                <h2 className="text-3xl sm:text-4xl font-black text-emerald-400 tracking-tight">
                    {Number(formData.amount || 0).toLocaleString()} <span className="text-base text-slate-300 font-bold">৳</span>
                </h2>
            </div>
            
            {/* ৩। পাসপোর্ট স্ক্যান ফাইল আপলোড এরিয়া (এডিট মোডে শুধুমাত্র এটি সক্রিয় থাকবে) */}
            <div className={`p-4 rounded-2xl border-2 transition-all ${
              isEditMode 
                ? "bg-blue-50/80 border-blue-400 shadow-md ring-2 ring-blue-200" 
                : "bg-white border-dashed border-slate-300 hover:bg-slate-100"
            }`}>
                <div className="flex justify-between items-center mb-2">
                  <label className="text-xs font-black uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                    <UploadCloud size={16} className={isEditMode ? "text-blue-600" : "text-slate-600"} />
                    Passport Scan Copy {isEditMode ? "(সক্রিয় / পরিবর্তনযোগ্য)" : "(ঐচ্ছিক)"}
                  </label>
                  {uploadedFile && (
                    <span className="text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300 px-2 py-0.5 rounded-full">
                      ✓ ফাইল সংযুক্ত
                    </span>
                  )}
                </div>

                <label className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-slate-300 rounded-xl cursor-pointer hover:border-blue-500 bg-white transition group">
                    <span className="text-3xl mb-1">{uploadedFile ? "📄" : "☁️"}</span>
                    <span className="text-xs font-black text-slate-800 group-hover:text-blue-600">
                      {uploadedFile ? "নতুন স্ক্যান ফাইল সিলেক্ট করুন" : "পাসপোর্টের ছবি বা PDF আপলোড করতে ক্লিক করুন"}
                    </span>
                    <span className="text-[10px] text-slate-500 font-bold mt-0.5">JPG, PNG বা PDF (সর্বোচ্চ 5MB)</span>
                    <input type="file" accept="image/*,application/pdf" onChange={handleFileChange} className="hidden" />
                </label>
            </div>

            {/* সাবমিট বাটন */}
            <div className="pt-2">
                <button 
                  disabled={loading || (!isEditMode && !formData.category)} 
                  type="submit" 
                  className="w-full bg-blue-600 hover:bg-blue-700 active:scale-95 disabled:bg-slate-400 text-white py-4 rounded-2xl font-black uppercase tracking-wider shadow-lg transition-all flex items-center justify-center gap-2 text-sm cursor-pointer"
                >
                    {loading ? (
                      <><Loader2 className="animate-spin" size={18}/> সংরক্ষণ করা হচ্ছে...</>
                    ) : isEditMode ? (
                      "💾 শুধুমাত্র পাসপোর্ট স্ক্যান আপডেট করুন"
                    ) : (
                      "🚀 রেজিস্টার ও রিসিট পাঠান"
                    )}
                </button>
            </div>

          </form>
        </div>
      </div>

      {/* 🌟 রিসিটের হিডেন টেমপ্লেট 🌟 */}
      <div className="fixed top-[-9999px] left-[-9999px] pointer-events-none print:hidden">
          <div ref={receiptRef} className="w-[850px] bg-white relative p-12 font-sans text-black overflow-hidden">
              <div className="absolute top-0 left-0 w-32 h-32 overflow-hidden">
                  <div className="w-4 h-[120px] bg-[#00AEEF] absolute left-0 top-0"></div>
                  <div className="h-4 w-[120px] bg-[#00AEEF] absolute left-0 top-0"></div>
              </div>
              <div className="absolute top-0 right-0 w-8 h-32 overflow-hidden">
                  <div className="w-2 h-[80px] bg-[#ED1C24] absolute right-0 top-10"></div>
              </div>

              <div className="flex justify-between items-start mb-10 pl-6 relative z-10">
                  <div className="pt-4 flex flex-col items-center">
                      <h1 className="text-5xl font-black tracking-tighter text-black leading-none">
                          <span className="text-[#00AEEF]">AL</span> <span className="text-[#ED1C24]">ISLAH</span>
                      </h1>
                      <p className="text-xs font-bold tracking-widest uppercase text-black mt-1 text-center w-full">INTERNATIONAL RL-1628</p>
                  </div>
                  <div className="text-right pt-2 text-sm leading-relaxed text-black">
                      <h2 className="text-2xl font-bold text-[#ED1C24] uppercase mb-1">AL ISLAH INT</h2>
                      <p className="font-semibold text-black">KA-9, KURATOLI</p>
                      <p className="font-semibold text-black">KHILKHET, DHAKA-1229</p>
                      <p className="text-black underline font-semibold">info@alislahint.com</p>
                      <p className="font-bold text-black">09647-160160</p>
                  </div>
              </div>

              <div className="flex justify-center mb-10 relative z-10">
                  <div className="bg-[#059669] text-white px-12 py-2.5 rounded-full shadow-sm border-2 border-white outline outline-1 outline-[#059669]">
                      <h2 className="text-xl font-bold uppercase tracking-widest">Registration & Medical Receipt</h2>
                  </div>
              </div>

              <div className="space-y-6 px-4 relative z-10 text-lg font-medium text-black">
                  <div className="flex justify-between items-end">
                      <div className="flex items-end gap-2 w-1/2">
                          <span className="whitespace-nowrap font-bold text-black">Reg. No:</span>
                          <div id="receipt-dynamic-reg-no" className="border-b-2 border-dotted border-black flex-1 text-center font-mono font-black text-blue-700 text-xl">
                              PENDING
                          </div>
                      </div>
                      <div className="flex items-end gap-2 w-1/3 justify-end">
                          <span className="whitespace-nowrap font-bold text-black">Date :</span>
                          <div className="border-b-2 border-dotted border-black w-36 text-center font-bold text-black">{formData.date.split('-').reverse().join('/')}</div>
                      </div>
                  </div>
                  
                  <div className="flex items-end gap-2">
                      <span className="whitespace-nowrap font-bold text-black">Received with thanks from :</span>
                      <div className="border-b-2 border-dotted border-black flex-1 px-4 font-black uppercase text-xl text-black">{formData.name || "N/A"}</div>
                  </div>
                  
                  <div className="flex items-end gap-2">
                      <span className="whitespace-nowrap font-bold text-black">Passport No :</span>
                      <div className="border-b-2 border-dotted border-black flex-1 px-4 font-bold tracking-widest text-black">{formData.passportNo.toUpperCase() || "N/A"}</div>
                  </div>

                  <div className="flex items-end gap-2">
                      <span className="whitespace-nowrap font-bold text-black">For the purpose of :</span>
                      <div className="border-b-2 border-dotted border-black flex-1 px-4 font-bold text-black">Visa Processing ({selectedCountry}) - <span className="font-black uppercase">{formData.category || "N/A"}</span></div>
                  </div>

                  <div className="mt-10 border-2 border-black p-6 bg-slate-50">
                      <div className="flex justify-between items-center border-b border-dotted border-gray-400 pb-4 mb-4">
                          <span className="font-bold text-gray-700 text-lg">Total Agreed Package Value</span>
                          <span className="font-black text-2xl">{Number(formData.amount).toLocaleString()} ৳</span>
                      </div>
                      <div className="flex justify-between items-center">
                          <span className="font-black uppercase text-emerald-700 text-xl">Medical Fee Received</span>
                          <span className="font-black text-4xl text-emerald-700">{Number(formData.medical_fee || 0).toLocaleString()} ৳</span>
                      </div>
                  </div>
              </div>

              <div className="mt-8 px-4 text-sm font-bold text-red-600">
                  * This is a system generated digital receipt for tracking registration and medical fee records.
              </div>

              <div className="mt-28 px-4 flex justify-between items-end relative z-10 pb-8">
                  <div className="text-center flex flex-col items-center">
                      <div className="w-60 border-t-2 border-black mt-1 mb-1"></div>
                      <p className="text-sm font-bold text-black uppercase tracking-wider">Candidate Signature</p>
                  </div>
                  <div className="text-center relative flex flex-col items-center">
                      <div className="w-60 border-t-2 border-black mb-1 relative z-10"></div>
                      <p className="text-sm font-black text-black uppercase tracking-wider">Authorized Signature</p>
                      <p className="text-xs font-semibold text-gray-600 uppercase mt-0.5">Al Islah International</p>
                  </div>
              </div>

              <div className="absolute bottom-0 left-0 right-0 h-4 flex">
                  <div className="w-1/3 bg-[#00AEEF]"></div>
                  <div className="w-1/3 bg-slate-700"></div>
                  <div className="w-1/3 bg-[#ED1C24]"></div>
              </div>
              <div className="absolute bottom-4 left-0 w-0 h-0 border-l-[50px] border-l-[#00AEEF] border-t-[30px] border-t-transparent border-b-[0px] border-b-transparent"></div>
          </div>
      </div>
    </>
  );
}