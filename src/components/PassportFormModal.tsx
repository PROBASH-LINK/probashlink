// ফাইল পাথ: src/components/PassportFormModal.tsx
"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activityLogger";
import { Loader2, UploadCloud, AlertCircle, CheckCircle2 } from "lucide-react"; 
import toast from "react-hot-toast";

export default function PassportFormModal({ 
    isOpen, onClose, onSuccess, editData, currentUser, categoriesList, staffList, selectedCountry // 🚀 Added selectedCountry Prop
}: any) {
  
  const [loading, setLoading] = useState(false);
  const[uploadedFile, setUploadedFile] = useState<string | null>(null);
  const[personPhoto, setPersonPhoto] = useState<string | null>(null);
  const [proofFile, setProofFile] = useState<string | null>(null);

  const[formData, setFormData] = useState({
    name: "", passportNo: "", mobile: "", category: "", staff: "", 
    amount: 0, // 🚀 Default changed to 0
    date: new Date().toISOString().split('T')[0], status: "Active", age: ""
  });

  // 🎯 Checkbox States for Regular Package (Discounts / Subtractions)
  const [options, setOptions] = useState({
      isMedicalDone: false,
      isTakamolDone: false,
      isOtherDone: false
  });

  // 🎯 Checkbox States for Free Visa Package (Add-ons / Additions)
  const[freeVisaOptions, setFreeVisaOptions] = useState({
      includeTicket: false,
      includeMedical: false,
      includeTakamol: false,
      includeOther: false
  });

  // 🎯 Calculate Dynamic Amount based on Category and Checkboxes
  useEffect(() => {
      // 🚀 ১. প্রথমে সিলেক্টেড ক্যাটাগরি অনুযায়ী ডাটাবেসের রেট (Rate) বের করা
      const selectedCategoryData = categoriesList.find((c: any) => c.trade === formData.category);
      let baseRate = 0;
      
      if (selectedCategoryData && selectedCategoryData.rate) {
          // কমা (,) থাকলে মুছে সংখ্যায় রূপান্তর
          baseRate = parseFloat(String(selectedCategoryData.rate).replace(/,/g, ''));
      }

      let finalAmount = baseRate;
      const isFreeVisa = formData.category && (formData.category.toLowerCase().includes("free visa") || formData.category.includes("ফ্রি ভিসা"));

      // 🚀 ২. শুধুমাত্র সৌদি আরবের জন্যই (Free Visa বা Package Adjustments) লজিক কাজ করবে
      if (selectedCountry === "Saudi Arabia") {
          if (isFreeVisa) {
              // FREE VISA LOGIC
              finalAmount = 250000; 
              if (freeVisaOptions.includeTicket) finalAmount += 50000;
              if (freeVisaOptions.includeMedical) finalAmount += 20000;
              if (freeVisaOptions.includeTakamol) finalAmount += 20000;
              if (freeVisaOptions.includeOther) finalAmount += 10000;
          } else {
              // REGULAR PACKAGE LOGIC
              finalAmount = baseRate || 450000; // যদি ডাটাবেসে রেট না থাকে তবে 4.5L
              if (options.isMedicalDone) finalAmount -= 10000;
              if (options.isTakamolDone) finalAmount -= 7000;
              if (options.isOtherDone) finalAmount -= 1500;
          }
      } else {
          // 🚀 ৩. মালয়েশিয়া বা অন্য দেশের জন্য ডাটাবেসের ফিক্সড রেট বসবে
          finalAmount = baseRate;
      }
      
      setFormData(prev => prev.amount !== finalAmount ? { ...prev, amount: finalAmount } : prev);
  }, [options, freeVisaOptions, formData.category, categoriesList, selectedCountry]);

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
        setOptions({ isMedicalDone: false, isTakamolDone: false, isOtherDone: false });
        setFreeVisaOptions({ includeTicket: false, includeMedical: false, includeTakamol: false, includeOther: false });
        setUploadedFile(null);
        setPersonPhoto(null);
        setProofFile(null);
    }
  },[editData, isOpen]);

  const handleInputChange = (e: any) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
  };

  const handleFileChange = (e: any, type: 'passport' | 'photo' | 'proof') => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (type === 'passport') setUploadedFile(reader.result as string);
        else if (type === 'photo') setPersonPhoto(reader.result as string);
        else setProofFile(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e: any) => {
    e.preventDefault();

    const isFreeVisa = formData.category && (formData.category.toLowerCase().includes("free visa") || formData.category.includes("ফ্রি ভিসা"));

    // 🎯 Mandatory Proof Check for REGULAR package discounts (Only for Saudi Arabia)
    if (selectedCountry === "Saudi Arabia" && !isFreeVisa && (options.isMedicalDone || options.isTakamolDone || options.isOtherDone) && !proofFile && !editData) {
        toast.error("Please upload Proof Document since you selected pre-done options!");
        return;
    }

    setLoading(true);
    
    const finalStaff = (currentUser?.role === "Admin" || currentUser?.role === "HR") ? formData.staff : currentUser?.name;
    const dbData = {
        name: formData.name, passport_no: formData.passportNo, mobile: formData.mobile,
        category: formData.category, staff: finalStaff, age: formData.age,
        date: formData.date || new Date().toISOString().split('T')[0],
        amount: formData.amount, 
        due: formData.amount,
        status: editData ? editData.status : "Active", 
        passport_scan: uploadedFile, person_photo: personPhoto,
        country: selectedCountry, // 🚀 দেশ সেভ হবে
        
        // 🚀 Checkbox Data
        is_medical_done: options.isMedicalDone,
        is_takamol_done: options.isTakamolDone,
        is_other_done: options.isOtherDone
    };

    if (editData) {
      await supabase.from('passport_list').update(dbData).eq('id', editData.id);
      await logActivity('UPDATE', 'Passport List', `Updated passport details of ${dbData.name}`);
    } else {
      const { data: lastEntry } = await supabase.from('passport_list').select('unique_id').order('unique_id', { ascending: false }).limit(1).single();
      const nextId = lastEntry ? parseInt(lastEntry.unique_id) + 1 : 1001;
      
      const { data: newPassport } = await supabase.from('passport_list').insert([{ ...dbData, unique_id: nextId.toString() }]).select().single();
      
      if(newPassport && dbData.staff) {
          const commAmount = isFreeVisa ? 10000 : 30000;
          
          await supabase.from('staff_commissions').insert([{
              passport_id: newPassport.id,
              staff_name: dbData.staff,
              amount: commAmount,
              status: 'LOCKED',
              country: selectedCountry // 🚀 কমিশনেও দেশ সেভ হবে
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

  const isFreeVisaSelected = formData.category && (formData.category.toLowerCase().includes("free visa") || formData.category.includes("ফ্রি ভিসা"));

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
                                {categoriesList.map((c:any, i:number) => <option key={i} value={c.trade}>{c.trade}</option>)}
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
                            {staffList.map((s:any, i:number) => <option key={i} value={s.name}>{s.name}</option>)}
                        </select>
                    </div>

                    {/* ===================================================
                        🎯 DYNAMIC PACKAGE LOGIC (ONLY FOR SAUDI ARABIA)
                        =================================================== */}
                    {!editData && selectedCountry === "Saudi Arabia" && (
                        isFreeVisaSelected ? (
                            <div className="bg-indigo-50 border border-indigo-200 p-5 rounded-2xl shadow-sm mt-2">
                                <div className="flex items-center gap-2 mb-4 border-b border-indigo-100 pb-3">
                                    <CheckCircle2 size={20} className="text-indigo-600"/>
                                    <div>
                                        <h3 className="text-xs font-black text-indigo-800 uppercase tracking-widest">Free Visa Package</h3>
                                        <p className="text-[10px] font-bold text-indigo-500">Base Price: 2,50,000 ৳ (Visa & Processing)</p>
                                    </div>
                                </div>
                                
                                <div className="space-y-3">
                                    <label className="flex items-center gap-3 cursor-pointer p-3 bg-white border border-indigo-100 rounded-xl hover:border-indigo-300 transition shadow-sm">
                                        <input type="checkbox" checked={freeVisaOptions.includeTicket} onChange={(e) => setFreeVisaOptions({...freeVisaOptions, includeTicket: e.target.checked})} className="w-5 h-5 accent-indigo-600 cursor-pointer"/>
                                        <div>
                                            <p className="text-sm font-bold text-gray-800">Include Air Ticket</p>
                                            <p className="text-[10px] text-indigo-600 font-bold uppercase">+ 50,000 ৳ (Add)</p>
                                        </div>
                                    </label>
                                    
                                    <label className="flex items-center gap-3 cursor-pointer p-3 bg-white border border-indigo-100 rounded-xl hover:border-indigo-300 transition shadow-sm">
                                        <input type="checkbox" checked={freeVisaOptions.includeMedical} onChange={(e) => setFreeVisaOptions({...freeVisaOptions, includeMedical: e.target.checked})} className="w-5 h-5 accent-indigo-600 cursor-pointer"/>
                                        <div>
                                            <p className="text-sm font-bold text-gray-800">Include Medical</p>
                                            <p className="text-[10px] text-indigo-600 font-bold uppercase">+ 20,000 ৳ (Add)</p>
                                        </div>
                                    </label>

                                    <label className="flex items-center gap-3 cursor-pointer p-3 bg-white border border-indigo-100 rounded-xl hover:border-indigo-300 transition shadow-sm">
                                        <input type="checkbox" checked={freeVisaOptions.includeTakamol} onChange={(e) => setFreeVisaOptions({...freeVisaOptions, includeTakamol: e.target.checked})} className="w-5 h-5 accent-indigo-600 cursor-pointer"/>
                                        <div>
                                            <p className="text-sm font-bold text-gray-800">Include Takamol</p>
                                            <p className="text-[10px] text-indigo-600 font-bold uppercase">+ 20,000 ৳ (Add)</p>
                                        </div>
                                    </label>

                                    <label className="flex items-center gap-3 cursor-pointer p-3 bg-white border border-indigo-100 rounded-xl hover:border-indigo-300 transition shadow-sm">
                                        <input type="checkbox" checked={freeVisaOptions.includeOther} onChange={(e) => setFreeVisaOptions({...freeVisaOptions, includeOther: e.target.checked})} className="w-5 h-5 accent-indigo-600 cursor-pointer"/>
                                        <div>
                                            <p className="text-sm font-bold text-gray-800 leading-tight">Tasheer, Police Clear & BMET</p>
                                            <p className="text-[10px] text-indigo-600 font-bold uppercase mt-0.5">+ 10,000 ৳ (Add)</p>
                                        </div>
                                    </label>
                                </div>
                            </div>
                        ) : (
                            <div className="bg-orange-50 border border-orange-200 p-5 rounded-2xl shadow-sm mt-2">
                                <div className="flex items-center gap-2 mb-4 border-b border-orange-100 pb-3">
                                    <AlertCircle size={20} className="text-orange-600"/>
                                    <div>
                                        <h3 className="text-xs font-black text-orange-800 uppercase tracking-widest">Package Adjustments</h3>
                                        <p className="text-[10px] font-bold text-orange-600">Apply discounts if already done</p>
                                    </div>
                                </div>
                                
                                <div className="space-y-3">
                                    <div className="bg-white border border-orange-100 rounded-xl overflow-hidden hover:border-orange-300 transition shadow-sm">
                                        <label className="flex items-center gap-3 cursor-pointer p-3">
                                            <input type="checkbox" checked={options.isMedicalDone} onChange={(e) => setOptions({...options, isMedicalDone: e.target.checked})} className="w-5 h-5 accent-orange-600 cursor-pointer"/>
                                            <div>
                                                <p className="text-sm font-bold text-gray-800">Already Medical Done</p>
                                                <p className="text-[10px] text-gray-500 font-bold uppercase">- 10,000 ৳ (Minus)</p>
                                            </div>
                                        </label>
                                        
                                        {options.isMedicalDone && (
                                            <div className="p-3 border-t border-dashed border-orange-100 bg-red-50/50">
                                                <div className="border-2 border-dashed border-red-300 bg-white rounded-xl p-3 text-center relative overflow-hidden transition-all">
                                                    <label className="cursor-pointer flex flex-col items-center gap-1.5">
                                                        <UploadCloud size={20} className={proofFile ? "text-green-500" : "text-red-400"}/>
                                                        <span className="text-[10px] font-black text-gray-700">Upload Medical Slip <span className="text-red-600">*</span></span>
                                                        <input type="file" accept="image/*,application/pdf" onChange={(e) => handleFileChange(e, 'proof')} className="hidden" />
                                                    </label>
                                                    {proofFile && <div className="absolute top-2 right-2 bg-green-500 text-white text-[8px] px-2 py-0.5 rounded font-bold shadow-sm">Attached ✅</div>}
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    <div className="bg-white border border-orange-100 rounded-xl overflow-hidden hover:border-orange-300 transition shadow-sm">
                                        <label className="flex items-center gap-3 cursor-pointer p-3">
                                            <input type="checkbox" checked={options.isTakamolDone} onChange={(e) => setOptions({...options, isTakamolDone: e.target.checked})} className="w-5 h-5 accent-orange-600 cursor-pointer"/>
                                            <div>
                                                <p className="text-sm font-bold text-gray-800">Already Takamol Done</p>
                                                <p className="text-[10px] text-gray-500 font-bold uppercase">- 7,000 ৳ (Minus)</p>
                                            </div>
                                        </label>

                                        {options.isTakamolDone && (
                                            <div className="p-3 border-t border-dashed border-orange-100 bg-red-50/50">
                                                <div className="border-2 border-dashed border-red-300 bg-white rounded-xl p-3 text-center relative overflow-hidden transition-all">
                                                    <label className="cursor-pointer flex flex-col items-center gap-1.5">
                                                        <UploadCloud size={20} className={proofFile ? "text-green-500" : "text-red-400"}/>
                                                        <span className="text-[10px] font-black text-gray-700">Upload Takamol Result <span className="text-red-600">*</span></span>
                                                        <input type="file" accept="image/*,application/pdf" onChange={(e) => handleFileChange(e, 'proof')} className="hidden" />
                                                    </label>
                                                    {proofFile && <div className="absolute top-2 right-2 bg-green-500 text-white text-[8px] px-2 py-0.5 rounded font-bold shadow-sm">Attached ✅</div>}
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    <div className="bg-white border border-orange-100 rounded-xl overflow-hidden hover:border-orange-300 transition shadow-sm">
                                        <label className="flex items-center gap-3 cursor-pointer p-3">
                                            <input type="checkbox" checked={options.isOtherDone} onChange={(e) => setOptions({...options, isOtherDone: e.target.checked})} className="w-5 h-5 accent-orange-600 cursor-pointer"/>
                                            <div>
                                                <p className="text-sm font-bold text-gray-800 leading-tight">Tasheer, Police Clear & BMET Done</p>
                                                <p className="text-[10px] text-gray-500 font-bold uppercase mt-0.5">- 1,500 ৳ (Minus)</p>
                                            </div>
                                        </label>

                                        {options.isOtherDone && (
                                            <div className="p-3 border-t border-dashed border-orange-100 bg-red-50/50">
                                                <div className="border-2 border-dashed border-red-300 bg-white rounded-xl p-3 text-center relative overflow-hidden transition-all">
                                                    <label className="cursor-pointer flex flex-col items-center gap-1.5">
                                                        <UploadCloud size={20} className={proofFile ? "text-green-500" : "text-red-400"}/>
                                                        <span className="text-[10px] font-black text-gray-700">Upload Proof Document <span className="text-red-600">*</span></span>
                                                        <input type="file" accept="image/*,application/pdf" onChange={(e) => handleFileChange(e, 'proof')} className="hidden" />
                                                    </label>
                                                    {proofFile && <div className="absolute top-2 right-2 bg-green-500 text-white text-[8px] px-2 py-0.5 rounded font-bold shadow-sm">Attached ✅</div>}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        )
                    )}

                    <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl shadow-xl mt-4 relative overflow-hidden">
                        <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/20 blur-3xl -z-10 rounded-full"></div>
                        <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest text-center mb-1">Final Package Due</p>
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