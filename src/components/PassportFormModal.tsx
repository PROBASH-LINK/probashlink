// ফাইল পাথ: src/components/PassportFormModal.tsx
"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activityLogger";
import { Loader2 } from "lucide-react"; 
import toast from "react-hot-toast";

const PRIMARY_COLOR_CLASS = "bg-[#059669]";

export default function PassportFormModal({ 
    isOpen, onClose, onSuccess, editData, currentUser, categoriesList, staffList, selectedCountry 
}: any) {
  
  const [loading, setLoading] = useState(false);
  const [uploadedFile, setUploadedFile] = useState<string | null>(null);
  const [personPhoto, setPersonPhoto] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    name: "", passportNo: "", mobile: "", category: "", staff: "", 
    amount: 0, 
    date: new Date().toISOString().split('T')[0], status: "Active", age: ""
  });

  // 🚀 FIXED: Dynamic Rate Logic (Categories থেকে রেট নিবে এবং আগেরগুলোর রেট সেভ রাখবে)
  useEffect(() => {
      const selectedCategoryData = (categoriesList || []).find((c: any) => c.trade === formData.category);
      let baseRate = 0;
      
      if (selectedCategoryData && selectedCategoryData.rate) {
          baseRate = parseFloat(String(selectedCategoryData.rate).replace(/,/g, ''));
      }

      // যদি এডিট মোড হয় এবং ক্যাটাগরি আগেরটাই থাকে, তবে আগের সেভ করা এমাউন্টই থাকবে (চেঞ্জ হবে না)
      if (editData && editData.category === formData.category) {
          setFormData(prev => prev.amount !== editData.amount ? { ...prev, amount: editData.amount } : prev);
      } else {
          // নতুন এন্ট্রি বা ক্যাটাগরি পরিবর্তন করলে Work Categories এর রেট অটোমেটিক বসবে
          setFormData(prev => prev.amount !== baseRate ? { ...prev, amount: baseRate } : prev);
      }
  }, [formData.category, categoriesList, editData]);

  useEffect(() => {
    if (editData) {
        setFormData({ 
          ...editData, 
          passportNo: editData.passport_no
        });
        setUploadedFile(editData.passport_scan || null); 
        setPersonPhoto(editData.person_photo || null);
    } else {
        setFormData({
            name: "", passportNo: "", mobile: "", category: "", staff: "", 
            amount: 0, date: new Date().toISOString().split('T')[0], status: "Active", age: ""
        });
        setUploadedFile(null);
        setPersonPhoto(null);
    }
  }, [editData, isOpen]);

  const handleInputChange = (e: any) => {
    const { name, value } = e.target;
    // 🚀 Name & Passport No always uppercase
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

  const handleSubmit = async (e: any) => {
    e.preventDefault();
    setLoading(true);
    
    const finalStaff = (currentUser?.role === "Admin" || currentUser?.role === "HR") ? formData.staff : currentUser?.name;
    const dbData = {
        name: formData.name.toUpperCase().trim(), 
        passport_no: formData.passportNo.toUpperCase().trim(), 
        mobile: formData.mobile,
        category: formData.category, 
        staff: finalStaff, 
        age: formData.age,
        date: formData.date || new Date().toISOString().split('T')[0],
        amount: formData.amount, 
        due: formData.amount, // Initially due is same as amount
        status: editData ? editData.status : "Active", 
        passport_scan: uploadedFile, person_photo: personPhoto,
        country: selectedCountry
    };

    if (editData) {
      // 🚀 এডিট করার সময় Due ঠিক রাখতে আগের পেইড এমাউন্ট মাইনাস করা হচ্ছে
      const previousPaid = parseFloat(editData.amount || 0) - parseFloat(editData.due || 0);
      dbData.due = Math.max(0, formData.amount - previousPaid);
      
      await supabase.from('passport_list').update(dbData).eq('id', editData.id);
      await logActivity('UPDATE', 'Passport List', `Updated passport details of ${dbData.name}`);
    } else {
      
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
              if (lastIdNum >= 1230) {
                  nextId = lastIdNum + 1;
              }
          }
      }
      
      const { data: newPassport } = await supabase.from('passport_list').insert([{ ...dbData, unique_id: nextId.toString() }]).select().single();
      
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

                  const messageBody = `🎉 *নতুন ফাইল এন্ট্রি*\n\nপ্রিয় ${dbData.staff},\nআপনার প্যানেলে একটি নতুন ক্যান্ডিডেটের ফাইল এন্ট্রি করা হয়েছে।\n\n👤 নাম: ${dbData.name}\n🛂 পাসপোর্ট নং: ${dbData.passport_no}\n🗂 ক্যাটাগরি: ${dbData.category || 'N/A'}\n📍 দেশ: ${selectedCountry}\n\nAL ISLAH INTERNATIONAL (RL-1628)`;

                  await fetch('/api/send-whatsapp', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ phone: cleanPhone, message: messageBody })
                  });
              }
          } catch (error) { console.error("WhatsApp notification error:", error); }
      }
      await logActivity('ADD', 'Passport List', `Added new passport for ${dbData.name} (${selectedCountry})`);
    }
    
    setLoading(false);
    toast.success("Passport data saved successfully!");
    onSuccess(); 
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto">
        <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden my-auto mt-10 mb-10">
            <div className="bg-blue-600 p-6 text-white flex justify-between items-center">
                <h2 className="font-bold uppercase tracking-widest text-sm">{editData ? "Update Details" : "New Registration"} <span className="text-blue-200">({selectedCountry})</span></h2>
                <button onClick={onClose} className="text-white hover:opacity-70 transition text-2xl">✕</button>
            </div>
            
            <form onSubmit={handleSubmit} className="p-8 space-y-5 max-h-[75vh] overflow-y-auto bg-gray-50 scrollbar-hide">
                <div className="grid grid-cols-1 gap-4">
                    <div>
                        <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Full Name <span className="text-red-500">*</span></label>
                        <input required name="name" value={formData.name} onChange={handleInputChange} className="w-full border border-gray-200 p-3.5 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 bg-white shadow-sm font-bold text-sm uppercase" placeholder="Applicant Name" />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Passport No <span className="text-red-500">*</span></label>
                            <input required name="passportNo" value={formData.passportNo} onChange={handleInputChange} className="w-full border border-gray-200 p-3.5 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 bg-white shadow-sm font-mono font-bold text-sm uppercase" placeholder="E0..." />
                        </div>
                        <div>
                            <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Mobile No <span className="text-red-500">*</span></label>
                            <input required name="mobile" value={formData.mobile} onChange={handleInputChange} className="w-full border border-gray-200 p-3.5 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 bg-white shadow-sm font-mono font-bold text-sm" placeholder="017..." />
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Category <span className="text-red-500">*</span></label>
                            <select required name="category" value={formData.category} onChange={handleInputChange} className="w-full border border-gray-200 p-3.5 rounded-xl outline-none bg-white shadow-sm font-bold text-sm text-gray-700 uppercase cursor-pointer">
                                <option value="">Select Job</option>
                                {categoriesList?.map((c:any, i:number) => <option key={i} value={c.trade}>{c.trade}</option>)}
                            </select>
                        </div>
                        <div>
                            <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Age <span className="text-red-500">*</span></label>
                            <input required type="number" name="age" value={formData.age} onChange={handleInputChange} className="w-full border border-gray-200 p-3.5 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 bg-white shadow-sm font-bold text-sm" placeholder="e.g. 28" />
                        </div>
                    </div>
                    
                    <div>
                        <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Staff Reference <span className="text-red-500">*</span></label>
                        <select required name="staff" value={formData.staff} onChange={handleInputChange} className="w-full border border-gray-200 p-3.5 rounded-xl outline-none bg-white shadow-sm font-bold text-sm text-gray-700 cursor-pointer">
                            <option value="">Select Staff</option>
                            {staffList?.map((s:any, i:number) => <option key={i} value={s.name}>{s.name}</option>)}
                        </select>
                    </div>

                    {/* 🚀 Dynamic Final Amount Block */}
                    <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl shadow-xl mt-4 relative overflow-hidden">
                        <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/20 blur-3xl -z-10 rounded-full"></div>
                        <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest text-center mb-1">Final Package Amount</p>
                        <h2 className="text-4xl font-black text-white text-center tracking-tight">
                            {formData.amount.toLocaleString()} <span className="text-lg text-gray-400 font-normal">৳</span>
                        </h2>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4 mt-2">
                        <label className="flex flex-col items-center justify-center border-2 border-dashed border-gray-200 p-4 rounded-2xl cursor-pointer hover:bg-gray-100 transition group bg-white">
                            <span className="text-2xl mb-1">{uploadedFile ? "✅" : "📄"}</span>
                            <span className="text-[8px] font-black uppercase text-gray-500">Passport Scan</span>
                            <input type="file" accept="image/*" onChange={(e) => handleFileChange(e, 'passport')} className="hidden" />
                        </label>
                        <label className="flex flex-col items-center justify-center border-2 border-dashed border-gray-200 p-4 rounded-2xl cursor-pointer hover:bg-gray-100 transition group bg-white">
                            <span className="text-2xl mb-1">{personPhoto ? "✅" : "👤"}</span>
                            <span className="text-[8px] font-black uppercase text-gray-500">Applicant Photo</span>
                            <input type="file" accept="image/*" onChange={(e) => handleFileChange(e, 'photo')} className="hidden" />
                        </label>
                    </div>
                </div>

                <div className="pt-2">
                    <button disabled={loading || !formData.category} type="submit" className="w-full bg-blue-600 hover:bg-blue-700 text-white py-4.5 rounded-2xl font-black uppercase tracking-widest shadow-xl shadow-blue-200 transition-all active:scale-95 disabled:bg-gray-400 disabled:shadow-none flex items-center justify-center gap-2 text-sm">
                        {loading ? <><Loader2 className="animate-spin" size={18}/> Processing...</> : (editData ? "Update Passport" : "Confirm Registration")}
                    </button>
                </div>
            </form>
        </div>
    </div>
  );
}