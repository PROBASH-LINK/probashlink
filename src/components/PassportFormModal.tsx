// ফাইল পাথ: src/components/PassportFormModal.tsx
"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activityLogger";

export default function PassportFormModal({ 
    isOpen, onClose, onSuccess, editData, currentUser, categoriesList, staffList, allPassportsForRef 
}: any) {
  
  const [loading, setLoading] = useState(false);
  const [uploadedFile, setUploadedFile] = useState<string | null>(null);
  const [personPhoto, setPersonPhoto] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    name: "", passportNo: "", mobile: "", category: "", staff: "", 
    amount: "0", date: new Date().toISOString().split('T')[0], status: "Active", age: "", 
    referred_by: "", is_free_medical: false 
  });

  // যদি এডিট মোড হয়, তবে আগের ডাটা ফর্মে বসানো
  useEffect(() => {
    if (editData) {
        setFormData({ 
          ...editData, 
          passportNo: editData.passport_no,
          referred_by: editData.referred_by || "", 
          is_free_medical: editData.is_free_medical || false 
        });
        setUploadedFile(editData.passport_scan || null); 
        setPersonPhoto(editData.person_photo || null);
    } else {
        setFormData({
            name: "", passportNo: "", mobile: "", category: "", staff: "", 
            amount: "0", date: new Date().toISOString().split('T')[0], status: "Active", age: "", 
            referred_by: "", is_free_medical: false 
        });
        setUploadedFile(null);
        setPersonPhoto(null);
    }
  }, [editData, isOpen]);

  const handleInputChange = (e: any) => {
    const { name, value, type, checked } = e.target;
    let updatedFormData = { ...formData, [name]: type === 'checkbox' ? checked : value };
    
    if (name === "category") {
        const selectedCat = categoriesList.find((c: any) => c.trade === value);
        if (selectedCat) updatedFormData.amount = selectedCat.rate;
        
        const isFreeVisa = value.toLowerCase().includes("free visa") || value.includes("ফ্রি ভিসা");
        if (isFreeVisa) {
            updatedFormData.referred_by = "";
            updatedFormData.is_free_medical = false;
        }
    }

    if (name === "staff") {
        updatedFormData.referred_by = "";
        updatedFormData.is_free_medical = false;
    }

    if (name === "referred_by") {
        updatedFormData.is_free_medical = value !== "";
    }

    setFormData(updatedFormData);
  };

  const handleFileChange = (e: any, type: 'passport' | 'photo') => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (type === 'passport') setUploadedFile(reader.result as string);
        else setPersonPhoto(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e: any) => {
    e.preventDefault();
    setLoading(true);
    
    const finalStaff = (currentUser?.role === "Admin" || currentUser?.role === "HR") ? formData.staff : currentUser?.name;
    const dbData = {
        name: formData.name, passport_no: formData.passportNo, mobile: formData.mobile,
        category: formData.category, staff: finalStaff, age: formData.age,
        date: formData.date || new Date().toISOString().split('T')[0],
        amount: parseFloat(formData.amount), 
        due: parseFloat(formData.amount),
        status: editData ? editData.status : "Active", // Keep old status if editing
        passport_scan: uploadedFile, person_photo: personPhoto,
        referred_by: formData.referred_by ? parseInt(formData.referred_by) : null,
        is_free_medical: formData.is_free_medical 
    };

    if (editData) {
      // Update
      await supabase.from('passport_list').update(dbData).eq('id', editData.id);
      await logActivity('UPDATE', 'Passport List', `Updated passport details of ${dbData.name}`);
    } else {
      // Insert New
      const { data: lastEntry } = await supabase.from('passport_list').select('unique_id').order('unique_id', { ascending: false }).limit(1).single();
      const nextId = lastEntry ? parseInt(lastEntry.unique_id) + 1 : 1001;
      
      const { data: newPassport } = await supabase.from('passport_list').insert([{ ...dbData, unique_id: nextId.toString() }]).select().single();
      
      if(newPassport && dbData.staff) {
          const isFreeVisa = dbData.category.toLowerCase().includes("free visa") || dbData.category.includes("ফ্রি ভিসা");
          const commAmount = isFreeVisa ? 10000 : 30000;
          
          await supabase.from('staff_commissions').insert([{
              passport_id: newPassport.id,
              staff_name: dbData.staff,
              amount: commAmount,
              status: 'LOCKED'
          }]);

          // ==========================================
          // WHATSAPP NOTIFICATION LOGIC START
          // ==========================================
          try {
              // ডেটাবেস থেকে স্টাফের ফোন নম্বর বের করা
              const { data: staffData } = await supabase
                  .from('staff_list')
                  .select('phone')
                  .eq('name', dbData.staff)
                  .maybeSingle();

              let staffPhone = staffData?.phone;

              if (staffPhone) {
                  // নম্বরে +88 যুক্ত করা
                  let cleanPhone = staffPhone.replace(/\D/g, ''); 
                  if (cleanPhone.length === 11 && cleanPhone.startsWith('01')) {
                      cleanPhone = '88' + cleanPhone;
                  }

                  // মেসেজের টেমপ্লেট
                  const messageBody = `🎉 *নতুন ফাইল এন্ট্রি*\n\nপ্রিয় ${dbData.staff},\nআপনার প্যানেলে একটি নতুন ক্যান্ডিডেটের ফাইল এন্ট্রি করা হয়েছে।\n\n👤 নাম: ${dbData.name}\n🛂 পাসপোর্ট নং: ${dbData.passport_no}\n🗂 ক্যাটাগরি: ${dbData.category || 'N/A'}\n\nAL ISLAH INTERNATIONAL (RL-1628)`;

                  // API এর মাধ্যমে মেসেজ সেন্ড করা
                  await fetch('/api/send-whatsapp', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                          phone: cleanPhone,
                          message: messageBody
                      })
                  });
              }
          } catch (error) {
              console.error("WhatsApp notification error:", error);
          }
          // ==========================================
          // WHATSAPP NOTIFICATION LOGIC END
          // ==========================================
      }
      await logActivity('ADD', 'Passport List', `Added new passport for ${dbData.name}`);
    }
    
    setLoading(false);
    onSuccess(); // Close modal and refresh data in main page
  };

  if (!isOpen) return null;

  const availableReferrals = allPassportsForRef.filter((p: any) => p.staff === formData.staff);
  const isFreeVisaSelected = formData.category && (formData.category.toLowerCase().includes("free visa") || formData.category.includes("ফ্রি ভিসা"));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto">
        <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden my-auto mt-10 mb-10">
            <div className="bg-blue-600 p-6 text-white flex justify-between items-center">
                <h2 className="font-bold uppercase tracking-widest text-sm">{editData ? "Update Details" : "New Registration"}</h2>
                <button onClick={onClose} className="text-white hover:opacity-70 transition text-2xl">✕</button>
            </div>
            
            <form onSubmit={handleSubmit} className="p-8 space-y-5 max-h-[75vh] overflow-y-auto bg-gray-50">
                <div className="grid grid-cols-1 gap-4">
                    <div>
                        <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Full Name <span className="text-red-500">*</span></label>
                        <input required name="name" value={formData.name} onChange={handleInputChange} className="w-full border p-3.5 rounded-2xl outline-none focus:ring-2 focus:ring-blue-500 bg-white shadow-sm" />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Passport No <span className="text-red-500">*</span></label>
                            <input required name="passportNo" value={formData.passportNo} onChange={handleInputChange} className="w-full border p-3.5 rounded-2xl outline-none focus:ring-2 focus:ring-blue-500 bg-white shadow-sm font-mono" />
                        </div>
                        <div>
                            <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Mobile No <span className="text-red-500">*</span></label>
                            <input required name="mobile" value={formData.mobile} onChange={handleInputChange} className="w-full border p-3.5 rounded-2xl outline-none focus:ring-2 focus:ring-blue-500 bg-white shadow-sm" />
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Category <span className="text-red-500">*</span></label>
                            <select required name="category" value={formData.category} onChange={handleInputChange} className="w-full border p-3.5 rounded-2xl outline-none bg-white shadow-sm">
                                <option value="">Select Job</option>
                                {categoriesList.map((c:any, i:number) => <option key={i} value={c.trade}>{c.trade}</option>)}
                            </select>
                        </div>
                        <div>
                            <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Staff Reference <span className="text-red-500">*</span></label>
                            <select required name="staff" value={formData.staff} onChange={handleInputChange} className="w-full border p-3.5 rounded-2xl outline-none bg-white shadow-sm">
                                <option value="">Select Staff</option>
                                {staffList.map((s:any, i:number) => <option key={i} value={s.name}>{s.name}</option>)}
                            </select>
                        </div>
                    </div>

                    {isFreeVisaSelected ? (
                        <div className="bg-gray-100 border border-gray-200 p-4 rounded-2xl shadow-sm opacity-70">
                            <label className="text-[10px] font-black text-gray-400 uppercase ml-1 block">🤝 Referred By (Client to Client)</label>
                            <p className="text-[11px] font-bold text-red-500 mt-2">🚫 Not Applicable for Free Visa Trade</p>
                        </div>
                    ) : (
                        <div className="bg-green-50 border border-green-200 p-4 rounded-2xl shadow-sm">
                            <label className="text-[10px] font-black text-green-700 uppercase ml-1 mb-2 block">🤝 Referred By (Client to Client)</label>
                            <select 
                                name="referred_by" value={formData.referred_by} onChange={handleInputChange} disabled={!formData.staff}
                                className="w-full border border-green-300 p-3 rounded-xl outline-none focus:ring-2 focus:ring-green-500 bg-white shadow-sm text-sm disabled:bg-gray-100 disabled:text-gray-400"
                            >
                                <option value="">{formData.staff ? "No Referral (Direct Entry)" : "Please Select Staff Reference First..."}</option>
                                {availableReferrals.map((p:any) => (
                                    <option key={p.id} value={p.id}>{p.name} - {p.passport_no}</option>
                                ))}
                            </select>
                            
                            {formData.referred_by && (
                                <div className="mt-3 flex items-center gap-2 text-xs font-bold text-green-700">
                                    <input type="checkbox" name="is_free_medical" checked={formData.is_free_medical} onChange={handleInputChange} className="w-4 h-4 accent-green-600" />
                                    <span>🎁 Apply "Free GAMCA & Medical" Campaign</span>
                                </div>
                            )}
                        </div>
                    )}
                    
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Age <span className="text-red-500">*</span></label>
                            <input required type="number" name="age" value={formData.age} onChange={handleInputChange} className="w-full border p-3.5 rounded-2xl outline-none focus:ring-2 focus:ring-blue-500 bg-white shadow-sm" />
                        </div>
                        <div>
                            <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">TOTAL DUE</label>
                            <div className="w-full bg-red-50 border border-red-100 p-3.5 rounded-2xl font-black text-red-600 text-center shadow-sm">
                                {formData.amount} ৳
                            </div>
                        </div>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                        <label className="flex flex-col items-center justify-center border-2 border-dashed border-gray-200 p-4 rounded-3xl cursor-pointer hover:bg-white transition group">
                            <span className="text-2xl mb-1">{uploadedFile ? "✅" : "📄"}</span>
                            <span className="text-[8px] font-black uppercase text-gray-400">Passport Scan</span>
                            <input type="file" accept="image/*" onChange={(e) => handleFileChange(e, 'passport')} className="hidden" />
                        </label>
                        <label className="flex flex-col items-center justify-center border-2 border-dashed border-gray-200 p-4 rounded-3xl cursor-pointer hover:bg-white transition group">
                            <span className="text-2xl mb-1">{personPhoto ? "✅" : "👤"}</span>
                            <span className="text-[8px] font-black uppercase text-gray-400">Applicant Photo</span>
                            <input type="file" accept="image/*" onChange={(e) => handleFileChange(e, 'photo')} className="hidden" />
                        </label>
                    </div>
                </div>
                <button disabled={loading} type="submit" className="w-full bg-blue-600 hover:bg-blue-700 text-white py-4 rounded-2xl font-black shadow-xl transition-all active:scale-95 disabled:bg-gray-300">
                    {loading ? "PROCESSING..." : (editData ? "UPDATE PASSPORT" : "CONFIRM REGISTRATION")}
                </button>
            </form>
        </div>
    </div>
  );
}