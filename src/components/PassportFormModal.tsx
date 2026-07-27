"use client";

import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activityLogger";
import { Loader2, X, UploadCloud, FileText } from "lucide-react";
import { toPng } from 'html-to-image';
import toast from "react-hot-toast";

const PRIMARY_COLOR_CLASS = "bg-[#059669]";

export default function PassportFormModal({ 
    isOpen, onClose, onSuccess, editData, currentUser, categoriesList, staffList, selectedCountry 
}: any) {
  
  const [loading, setLoading] = useState(false);
  const [uploadedFile, setUploadedFile] = useState<string | null>(null);
  const [personPhoto, setPersonPhoto] = useState<string | null>(null);
  const receiptRef = useRef<HTMLDivElement>(null);

  // 🚀 New State for Rate Type Selection
  const [rateType, setRateType] = useState("Normal");

  const [formData, setFormData] = useState({
    name: "", passportNo: "", whatsapp_no: "", category: "", staff: "", 
    amount: 0, medical_fee: "", date: new Date().toISOString().split('T')[0], status: "Active"
  });

  // 🚀 Dynamic Rate Logic (Updated to check Rate Type as well)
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
        // Find the rate type of the existing category
        const existingCategory = categoriesList?.find((c: any) => c.trade === editData.category);
        setRateType(existingCategory?.type || "Normal");

        setFormData({ 
          ...editData, 
          passportNo: editData.passport_no,
          whatsapp_no: editData.whatsapp_no || editData.mobile || "", 
          medical_fee: editData.medical_fee || ""
        });
        setUploadedFile(editData.passport_scan || null); 
        setPersonPhoto(editData.person_photo || null);
    } else {
        setRateType("Normal");
        setFormData({
            name: "", passportNo: "", whatsapp_no: "", category: "", staff: "", 
            amount: 0, medical_fee: "", date: new Date().toISOString().split('T')[0], status: "Active"
        });
        setUploadedFile(null);
        setPersonPhoto(null);
    }
  }, [editData, isOpen, categoriesList]);

  const handleInputChange = (e: any) => {
    const { name, value } = e.target;
    const updatedValue = (name === 'name' || name === 'passportNo') ? value.toUpperCase() : value;
    setFormData({ ...formData, [name]: updatedValue });
  };

  const handleFileChange = (e: any, type: 'passport' | 'photo') => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (type === 'passport') setUploadedFile(reader.result as string);
        else if (type === 'photo') setPersonPhoto(reader.result as string);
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

  const generateAndSendReceipt = async (uniqueId: string) => {
      if (!receiptRef.current || !formData.whatsapp_no) return;

      try {
          const dataUrl = await toPng(receiptRef.current, { quality: 1, backgroundColor: "#ffffff", pixelRatio: 2 });
          const response = await fetch(dataUrl);
          const blob = await response.blob();
          
          const fileName = `registration_${formData.passportNo}_${Date.now()}.png`;
          const { error: uploadError } = await supabase.storage.from('receipts').upload(fileName, blob, { contentType: 'image/png' });
          if (uploadError) throw uploadError;

          const { data: publicUrlData } = supabase.storage.from('receipts').getPublicUrl(fileName);
          const imageUrl = publicUrlData.publicUrl;

          const waPhone = cleanPhone(formData.whatsapp_no);
          const waMessage = `👋 সম্মানিত বিদেশগামী যাত্রী,\n\n✅ আপনার পাসপোর্ট সফলভাবে গ্রহণ করা হয়েছে।\n\n📄 Registration ID: ${uniqueId}\n🛂 Passport Number: ${formData.passportNo.toUpperCase()}\n🌍 Country: ${selectedCountry}\n💼 Trade: ${formData.category}\n💰 Visa Rate: ${formData.amount.toLocaleString()} ৳\n🩺 Medical Fee: ${formData.medical_fee} ৳\n📅 Registration Date: ${formData.date.split('-').reverse().join('/')}\n\nআমাদের প্রতিনিধিরা দ্রুত আপনার পরবর্তী ধাপ সম্পর্কে যোগাযোগ করবে।\n\nআপনার বিশ্বাস ও আস্থার জন্য আন্তরিক ধন্যবাদ।\n\n🏢 আল ইসলাহ ইন্টারন্যাশনাল\nRecruiting License: RL-1628`;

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
                  let staffPhone = staffData?.phone;

                  if (staffPhone) {
                      let cleanPhone = staffPhone.replace(/\D/g, ''); 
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
          await generateAndSendReceipt(uniqueId);

          setLoading(false);
          onSuccess(); 
        }
    } catch (err: any) {
        toast.error("Error saving data!");
        setLoading(false);
    }
  };

  // 🚀 Filter Categories Based on Selected Rate Type
  const filteredCategories = (categoriesList || []).filter((c: any) => (c.type || 'Normal') === rateType);

  if (!isOpen) return null;

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto">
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

            {/* 🚀 Updated Row 3: Rate Type, Category & Staff in 3 Columns */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Rate Type <span className="text-red-500">*</span></label>
                    <select 
                        required 
                        value={rateType} 
                        onChange={(e) => { 
                            setRateType(e.target.value); 
                            setFormData({ ...formData, category: "" }); // Reset category on type change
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
                        {filteredCategories.map((c:any, i:number) => <option key={i} value={c.trade}>{c.trade}</option>)}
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

      {/* 🌟 HIDDEN RECEIPT TEMPLATE (RENDERED TO PNG) 🌟 */}
      <div className="fixed top-[-9999px] left-[-9999px] pointer-events-none">
          <div ref={receiptRef} className="w-[800px] h-[1000px] bg-white p-12 relative overflow-hidden flex flex-col justify-center" style={{ fontFamily: "'Inter', sans-serif" }}>
              
              {/* Watermark */}
              <div className="absolute inset-0 flex items-center justify-center opacity-[0.03] select-none pointer-events-none">
                  <h1 className="text-[180px] font-black text-blue-900 rotate-[-45deg] whitespace-nowrap">AL ISLAH</h1>
              </div>

              {/* Header */}
              <div className="text-center border-b-4 border-blue-900 pb-8 mb-10 relative z-10">
                  <h1 className="text-6xl font-black text-blue-900 tracking-tighter mb-2">AL ISLAH INT.</h1>
                  <p className="text-2xl font-bold text-gray-500 uppercase tracking-[0.3em]">Recruiting Agency (RL-1628)</p>
                  <div className="mt-6 inline-block bg-blue-50 border-2 border-blue-200 px-8 py-2 rounded-full">
                      <h2 className="text-xl font-black text-blue-800 uppercase tracking-widest">Digital Registration Receipt</h2>
                  </div>
              </div>

              {/* Data Table */}
              <div className="bg-gray-50 border-2 border-gray-200 rounded-3xl p-10 relative z-10 space-y-6 text-xl">
                  
                  <div className="grid grid-cols-3 border-b-2 border-gray-200 pb-6 border-dashed">
                      <div className="col-span-1 text-gray-500 font-bold uppercase tracking-wider">Date</div>
                      <div className="col-span-2 font-black text-gray-900">{formData.date.split('-').reverse().join('/')}</div>
                  </div>

                  <div className="grid grid-cols-3 border-b-2 border-gray-200 pb-6 border-dashed">
                      <div className="col-span-1 text-gray-500 font-bold uppercase tracking-wider">Candidate Name</div>
                      <div className="col-span-2 font-black text-blue-900 uppercase text-2xl">{formData.name || "N/A"}</div>
                  </div>

                  <div className="grid grid-cols-3 border-b-2 border-gray-200 pb-6 border-dashed">
                      <div className="col-span-1 text-gray-500 font-bold uppercase tracking-wider">Passport No</div>
                      <div className="col-span-2 font-black text-gray-900 tracking-widest">{formData.passportNo.toUpperCase() || "N/A"}</div>
                  </div>

                  <div className="grid grid-cols-3 border-b-2 border-gray-200 pb-6 border-dashed">
                      <div className="col-span-1 text-gray-500 font-bold uppercase tracking-wider">Country & Trade</div>
                      <div className="col-span-2 font-black text-gray-900 uppercase">{selectedCountry} - {formData.category || "N/A"}</div>
                  </div>

                  <div className="grid grid-cols-3 border-b-2 border-gray-200 pb-6 border-dashed">
                      <div className="col-span-1 text-gray-500 font-bold uppercase tracking-wider">Medical Fee Paid</div>
                      <div className="col-span-2 font-black text-emerald-700 text-3xl">{formData.medical_fee || "0"} ৳</div>
                  </div>

                  <div className="grid grid-cols-3">
                      <div className="col-span-1 text-gray-500 font-bold uppercase tracking-wider">Agreed Package</div>
                      <div className="col-span-2 font-black text-indigo-700 text-3xl">{formData.amount || "0"} ৳</div>
                  </div>

              </div>

              {/* Footer */}
              <div className="mt-16 text-center relative z-10">
                  <div className="flex justify-center mb-4 text-blue-300">
                      <FileText size={48} />
                  </div>
                  <p className="text-sm font-bold text-gray-400 uppercase tracking-widest">This is a system generated digital receipt.</p>
                  <p className="text-xs font-semibold text-gray-300 mt-2">www.alislahint.com | Hotline: 09647-160160</p>
              </div>

          </div>
      </div>
    </>
  );
}