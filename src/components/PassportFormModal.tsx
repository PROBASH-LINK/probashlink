"use client";

import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activityLogger";
import { Loader2, X, UploadCloud, FileText } from "lucide-react";
import { toPng } from 'html-to-image';
import toast from "react-hot-toast";

const PRIMARY_COLOR_CLASS = "bg-[#059669]";

// 🚀 Helper function to get the current date in Dhaka timezone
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

  useEffect(() => {
      const selectedCategoryData = (categoriesList || []).find((c: any) => c.trade === formData.category && (c.type || 'Normal') === rateType);
      let baseRate = 0;
      
      if (selectedCategoryData && selectedCategoryData.rate) {
          baseRate = parseFloat(String(selectedCategoryData.rate).replace(/,/g, ''));
      }

      if (editData && editData.category === formData.category) {
          setFormData(prev => prev.amount !== editData.amount ? { ...prev, amount: editData.amount } : prev);
      } else {
          setFormData(prev => prev.amount !== baseRate ? { ...prev, amount: baseRate } : prev);
      }
  }, [formData.category, rateType, categoriesList, editData]);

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
    const { name, value } = e.target;
    const updatedValue = (name === 'name' || name === 'passportNo') ? value.toUpperCase() : value;
    setFormData({ ...formData, [name]: updatedValue });
  };

  const handleFileChange = (e: any, type: 'passport') => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (type === 'passport') setUploadedFile(reader.result as string);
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

  // 🚀 Updated: Dynamic WA Message format with Staff Details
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
          const displayStaffPhone = staffPhone ? staffPhone : "09647-160160"; // Fallback to office number if staff phone missing
          
          // 🎯 New Format Applied Here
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
        status: editData ? editData.status : "Active", 
        passport_scan: uploadedFile, 
        country: selectedCountry
    };

    try {
        if (editData) {
          const previousPaid = parseFloat(editData.amount || 0) - parseFloat(editData.due || 0);
          dbData.due = Math.max(0, formData.amount - previousPaid);
          
          await supabase.from('passport_list').update(dbData).eq('id', editData.id);
          await logActivity('UPDATE', 'Passport List', `Updated passport details of ${dbData.name}`);
          toast.success("Passport data saved successfully!");
          setLoading(false);
          onSuccess(); 
        } else {
          
          let nextId = 1231;
          const { data: lastEntry } = await supabase.from('passport_list').select('unique_id').order('id', { ascending: false }).limit(1).maybeSingle();
          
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
              } catch (error) { console.error("WhatsApp notification error:", error); }
          }

          toast.success("New Passport Added Successfully!");
          await logActivity('ADD', 'Passport List', `Added new passport for ${dbData.name} (${selectedCountry})`);

          toast.loading("Sending SMS & WhatsApp Receipt...", { duration: 4000 });
          sendSmsAlert(uniqueId);
          
          setTimeout(async () => {
              // 🚀 Passing the dynamically fetched staffPhone to the receipt generation function
              await generateAndSendReceipt(uniqueId, dbData.staff, staffPhoneForReceipt);
              setLoading(false);
              onSuccess(); 
          }, 500);

        }
    } catch (err: any) {
        toast.error("Error saving data!");
        setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto print:hidden">
        <div className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl overflow-hidden my-auto mt-10 mb-10">
          <div className="bg-blue-600 px-6 py-4 flex justify-between items-center text-white shrink-0">
            <div>
                <h3 className="font-black text-lg uppercase tracking-wider">{editData ? "Edit Passport" : "New Registration"}</h3>
                <p className="text-[10px] text-blue-200 font-bold tracking-widest">{selectedCountry}</p>
            </div>
            <button onClick={onClose} className="text-white hover:opacity-70 transition text-2xl">✕</button>
          </div>

          <form onSubmit={handleSubmit} className="p-8 space-y-5 max-h-[75vh] overflow-y-auto bg-gray-50 scrollbar-hide">
            
            <div>
                <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Full Name <span className="text-red-500">*</span></label>
                <input required name="name" value={formData.name} onChange={handleInputChange} className="w-full border border-gray-200 p-3.5 rounded-xl text-sm font-bold outline-none focus:border-blue-500 uppercase bg-white shadow-sm" placeholder="JOHN DOE" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Passport No <span className="text-red-500">*</span></label>
                    <input required name="passportNo" value={formData.passportNo} onChange={handleInputChange} className="w-full border border-gray-200 p-3.5 rounded-xl text-sm font-bold outline-none focus:border-blue-500 uppercase bg-white shadow-sm font-mono" placeholder="A12345678" />
                </div>
                <div>
                    <label className="text-[10px] font-black text-green-600 uppercase tracking-widest block mb-1 ml-1">WhatsApp No <span className="text-red-500">*</span></label>
                    <input required type="text" name="whatsapp_no" value={formData.whatsapp_no} onChange={handleInputChange} className="w-full border-2 border-green-200 p-3.5 rounded-xl text-sm font-bold outline-none focus:border-green-500 font-mono bg-green-50/50 shadow-sm" placeholder="01XXXXXXXXX" />
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Rate Type <span className="text-red-500">*</span></label>
                    <select 
                        required 
                        value={rateType} 
                        onChange={(e) => { 
                            setRateType(e.target.value); 
                            setFormData({ ...formData, category: "" });
                        }} 
                        className="w-full border border-gray-200 p-3.5 rounded-xl text-sm font-bold outline-none focus:border-blue-500 bg-white shadow-sm text-gray-700 cursor-pointer"
                    >
                        <option value="Normal">Normal Rate</option>
                        <option value="B2B">B2B Rate</option>
                    </select>
                </div>
                <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Category <span className="text-red-500">*</span></label>
                    <select required name="category" value={formData.category} onChange={handleInputChange} disabled={!rateType} className="w-full border border-gray-200 p-3.5 rounded-xl text-sm font-bold outline-none focus:border-blue-500 uppercase cursor-pointer bg-white shadow-sm text-gray-700 disabled:bg-gray-100 disabled:opacity-70">
                        <option value="">Select Job</option>
                        {categoriesList?.filter((c: any) => (c.type || 'Normal') === rateType).map((c:any, i:number) => <option key={i} value={c.trade}>{c.trade}</option>)}
                    </select>
                </div>
                <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Staff Reference <span className="text-red-500">*</span></label>
                    <select required name="staff" value={formData.staff} onChange={handleInputChange} disabled={currentUser?.role !== 'Admin' && currentUser?.role !== 'HR'} className="w-full border border-gray-200 p-3.5 rounded-xl text-sm font-bold outline-none focus:border-blue-500 uppercase cursor-pointer bg-white shadow-sm text-gray-700 disabled:bg-gray-100 disabled:opacity-70">
                        <option value="">Select Staff</option>
                        {staffList?.map((s:any, i:number) => <option key={s.username} value={s.name}>{s.name}</option>)}
                    </select>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-emerald-50/50 p-4 rounded-xl border border-emerald-100">
                <div>
                    <label className="text-[10px] font-black text-emerald-700 uppercase tracking-widest block mb-1">Medical Fee Paid <span className="text-red-500">*</span></label>
                    <input required type="number" name="medical_fee" value={formData.medical_fee} onChange={handleInputChange} className="w-full border-2 border-emerald-200 p-3 rounded-xl text-sm font-black text-emerald-800 outline-none focus:border-emerald-500" placeholder="e.g., 8500" />
                </div>
                <div>
                    <label className="text-[10px] font-black text-indigo-700 uppercase tracking-widest block mb-1">Visa Rate (Package) <span className="text-red-500">*</span></label>
                    <input required type="number" name="amount" value={formData.amount} onChange={handleInputChange} className="w-full border-2 border-indigo-200 p-3 rounded-xl text-sm font-black text-indigo-800 outline-none focus:border-indigo-500" placeholder="e.g., 450000" />
                </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl shadow-xl mt-4 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/20 blur-3xl -z-10 rounded-full"></div>
                <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest text-center mb-1">Final Package Amount</p>
                <h2 className="text-4xl font-black text-white text-center tracking-tight">
                    {formData.amount.toLocaleString()} <span className="text-lg text-gray-400 font-normal">৳</span>
                </h2>
            </div>
            
            <div className="mt-2">
                <label className="flex flex-col items-center justify-center border-2 border-dashed border-gray-200 p-4 rounded-2xl cursor-pointer hover:bg-gray-100 transition group bg-white">
                    <span className="text-2xl mb-1">{uploadedFile ? "✅" : "📄"}</span>
                    <span className="text-[8px] font-black uppercase text-gray-500">Passport Scan</span>
                    <input type="file" accept="image/*" onChange={(e) => handleFileChange(e, 'passport')} className="hidden" />
                </label>
            </div>

            <div className="pt-2 border-t border-gray-100">
                <button disabled={loading || !formData.category} type="submit" className="w-full mt-2 bg-blue-600 hover:bg-blue-700 text-white py-4 rounded-2xl font-black uppercase tracking-widest shadow-xl shadow-blue-200 transition-all active:scale-95 disabled:bg-gray-400 disabled:shadow-none flex items-center justify-center gap-2 text-sm">
                    {loading ? <><Loader2 className="animate-spin" size={18}/> Processing...</> : (editData ? "Update Passport" : <><UploadCloud size={18}/> Register & Send Receipt</>)}
                </button>
                {!editData && <p className="text-[9px] text-center font-bold text-gray-400 mt-3">SMS & Digital Receipt will be sent instantly upon registration.</p>}
            </div>

          </form>
        </div>
      </div>

      {/* 🌟 PRO HIDDEN RECEIPT TEMPLATE (RENDERED TO PNG) 🌟 */}
      <div className="fixed top-[-9999px] left-[-9999px] pointer-events-none print:hidden">
          <div ref={receiptRef} className="w-[850px] bg-white relative p-12 font-sans text-black overflow-hidden" style={{ fontFamily: "'Inter', sans-serif" }}>
              
              {/* Top Left Design Elements */}
              <div className="absolute top-0 left-0 w-32 h-32 overflow-hidden">
                  <div className="w-4 h-[120px] bg-[#00AEEF] absolute left-0 top-0"></div>
                  <div className="h-4 w-[120px] bg-[#00AEEF] absolute left-0 top-0"></div>
              </div>
              
              {/* Top Right Design Element */}
              <div className="absolute top-0 right-0 w-8 h-32 overflow-hidden">
                  <div className="w-2 h-[80px] bg-[#ED1C24] absolute right-0 top-10"></div>
              </div>

              {/* Header Section */}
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

              {/* Receipt Title */}
              <div className="flex justify-center mb-10 relative z-10">
                  <div className="bg-[#059669] text-white px-12 py-2.5 rounded-full shadow-sm border-2 border-white outline outline-1 outline-[#059669]">
                      <h2 className="text-xl font-bold uppercase tracking-widest">Registration & Medical Receipt</h2>
                  </div>
              </div>

              {/* Receipt Data */}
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

                  {/* Breakdown Box */}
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

              {/* Note */}
              <div className="mt-8 px-4 text-sm font-bold text-red-600">
                  * This is a system generated digital receipt for tracking registration and medical fee records.
              </div>

              {/* Signatures */}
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

              {/* Bottom Design Elements */}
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