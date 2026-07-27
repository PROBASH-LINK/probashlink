"use client";

import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activityLogger";
import { Loader2, X, UploadCloud, FileText } from "lucide-react";
import { toPng } from 'html-to-image';
import toast from "react-hot-toast";

// --- Number to English Words Converter ---
const toWords = (num: number): string => {
  const first =['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens =['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const mad = ['', 'Thousand', 'Lakh', 'Crore'];
  let word = '';
  const helper = (n: number): string => {
    if (n === 0) return '';
    if (n < 20) return first[n] + ' ';
    if (n < 100) return tens[Math.floor(n / 10)] + ' ' + helper(n % 10);
    return first[Math.floor(n / 100)] + ' Hundred ' + helper(n % 100);
  };
  if (num === 0) return 'Zero';
  let chunks = [];
  chunks.push(num % 1000); 
  num = Math.floor(num / 1000);
  chunks.push(num % 100); 
  num = Math.floor(num / 100);
  chunks.push(num % 100); 
  num = Math.floor(num / 100);
  chunks.push(num % 100); 
  for (let j = 0; j < chunks.length; j++) {
    let part = helper(chunks[j]);
    if (part) word = part + mad[j] + ' ' + word;
  }
  return word.trim() + " Taka Only";
};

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
  const [registrationId, setRegistrationId] = useState<string>("TBA"); // Used for Receipt Rendering

  const [formData, setFormData] = useState({
    name: "", passportNo: "", whatsapp_no: "", category: "", staff: "", 
    amount: 0, medical_fee: "", date: getDhakaDate(), status: "Active"
  });

  useEffect(() => {
      const selectedCategoryData = (categoriesList || []).find((c: any) => c.trade === formData.category);
      let baseRate = 0;
      if (selectedCategoryData && selectedCategoryData.rate) {
          baseRate = parseFloat(String(selectedCategoryData.rate).replace(/,/g, ''));
      }

      if (editData && editData.category === formData.category) {
          setFormData(prev => prev.amount !== editData.amount ? { ...prev, amount: editData.amount } : prev);
      } else {
          setFormData(prev => prev.amount !== baseRate ? { ...prev, amount: baseRate } : prev);
      }
  }, [formData.category, categoriesList, editData]);

  useEffect(() => {
    if (editData) {
        setRegistrationId(editData.unique_id || "TBA");
        setFormData({ 
          ...editData, 
          passportNo: editData.passport_no,
          whatsapp_no: editData.whatsapp_no || editData.mobile || "", 
          medical_fee: editData.medical_fee || "",
          date: editData.date || getDhakaDate() 
        });
        setUploadedFile(editData.passport_scan || null); 
    } else {
        setRegistrationId("TBA");
        setFormData({
            name: "", passportNo: "", whatsapp_no: "", category: "", staff: "", 
            amount: 0, medical_fee: "", date: getDhakaDate(), status: "Active"
        });
        setUploadedFile(null);
    }
  }, [editData, isOpen]);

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

  // 🚀 Generate High Quality PNG Receipt & Send to WhatsApp
  const generateAndSendReceipt = async (uniqueId: string) => {
      if (!receiptRef.current || !formData.whatsapp_no) return;

      try {
          const dataUrl = await toPng(receiptRef.current, { quality: 1, backgroundColor: "#ffffff", pixelRatio: 3 });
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
          
          // 🚀 Set the registration ID for the image to render
          setRegistrationId(uniqueId);
          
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
          }

          toast.success("New Passport Added Successfully!");
          await logActivity('ADD', 'Passport List', `Added new passport for ${dbData.name} (${selectedCountry})`);

          toast.loading("Sending SMS & WhatsApp Receipt...", { duration: 4000 });
          
          // 🚀 Give DOM 500ms to update the hidden div with the new registrationId before taking picture
          await new Promise(resolve => setTimeout(resolve, 500));
          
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

  if (!isOpen) return null;

  return (
    <>
      {/* Registration Form Modal */}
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

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Category <span className="text-red-500">*</span></label>
                    <select required name="category" value={formData.category} onChange={handleInputChange} className="w-full border border-gray-200 p-3 rounded-xl text-sm font-bold outline-none focus:border-blue-500 uppercase cursor-pointer bg-white shadow-sm text-gray-700">
                        <option value="">Select Job</option>
                        {categoriesList?.map((c:any, i:number) => <option key={i} value={c.trade}>{c.trade}</option>)}
                    </select>
                </div>
                <div>
                    <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Staff Reference <span className="text-red-500">*</span></label>
                    <select required name="staff" value={formData.staff} onChange={handleInputChange} disabled={currentUser?.role !== 'Admin' && currentUser?.role !== 'HR'} className="w-full border border-gray-200 p-3.5 rounded-xl outline-none bg-white shadow-sm font-bold text-sm text-gray-700 cursor-pointer disabled:bg-gray-100 disabled:opacity-70">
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

      {/* 🌟 PRO DESIGN: HIDDEN RECEIPT TEMPLATE (RENDERED TO PNG) 🌟 */}
      <div className="fixed top-[-9999px] left-[-9999px] pointer-events-none print:hidden">
          <div ref={receiptRef} className="w-[850px] bg-white relative p-12 font-serif text-black overflow-hidden" style={{ backgroundColor: '#ffffff' }}>

              {/* Top Left Design Elements */}
              <div className="absolute top-0 left-0 w-32 h-32 overflow-hidden">
                  <div className="w-4 h-[120px] bg-[#059669] absolute left-0 top-0"></div>
                  <div className="h-4 w-[120px] bg-[#059669] absolute left-0 top-0"></div>
              </div>

              {/* Header Section */}
              <div className="flex justify-between items-start mb-8 pl-4 relative z-10">
                  <div className="pt-2 flex flex-col items-center">
                      <h1 className="text-6xl font-sans font-black tracking-tighter text-black leading-none">
                          <span className="text-[#00AEEF]">AL</span> <span className="text-[#ED1C24]">ISLAH</span>
                      </h1>
                      <p className="text-sm font-bold tracking-widest uppercase text-black mt-1 text-center w-full">INTERNATIONAL RL-1628</p>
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
              <div className="flex justify-center mb-8 relative z-10">
                  <div className="bg-[#059669] text-white px-10 py-2.5 rounded-full shadow-sm border-2 border-white outline outline-1 outline-[#059669]">
                      <h2 className="text-xl font-bold uppercase tracking-widest text-white">Registration Receipt</h2>
                  </div>
              </div>

              {/* Receipt Data Body */}
              <div className="space-y-6 px-4 relative z-10 text-base font-medium text-black">
                  <div className="flex justify-between items-end">
                      <div className="flex items-end gap-2 w-1/2">
                          <span className="whitespace-nowrap font-bold text-black">Reg. No.</span>
                          <div className="border-b-2 border-dotted border-black flex-1 text-center font-mono font-bold text-black text-lg">MR-{registrationId}</div>
                      </div>
                      <div className="flex items-end gap-2 w-1/3 justify-end">
                          <span className="whitespace-nowrap font-bold text-black">Date :</span>
                          <div className="border-b-2 border-dotted border-black w-36 text-center font-bold text-black text-lg">{formData.date.split('-').reverse().join('-')}</div>
                      </div>
                  </div>

                  <div className="flex items-end gap-2 pt-2">
                      <span className="whitespace-nowrap font-bold text-black">Candidate Name</span>
                      <div className="border-b-2 border-dotted border-black flex-1 px-4 font-black uppercase text-xl text-black">{formData.name || "N/A"}</div>
                  </div>

                  <div className="flex justify-between items-end gap-6 pt-2">
                      <div className="flex items-end gap-2 w-1/2">
                          <span className="whitespace-nowrap font-bold text-black">Passport Number</span>
                          <div className="border-b-2 border-dotted border-black flex-1 text-center font-black text-black text-xl uppercase">{formData.passportNo || "N/A"}</div>
                      </div>
                      <div className="flex items-end gap-2 w-1/2">
                          <span className="whitespace-nowrap font-bold text-black">Country</span>
                          <div className="border-b-2 border-dotted border-black flex-1 text-center font-bold text-black uppercase text-lg">{selectedCountry}</div>
                      </div>
                  </div>
                  
                  <div className="flex items-end gap-2 pt-2">
                      <span className="whitespace-nowrap font-bold text-black">Trade / Category</span>
                      <div className="border-b-2 border-dotted border-black flex-1 px-4 font-bold uppercase text-lg text-black">{formData.category || "N/A"}</div>
                  </div>

                  <div className="flex items-end gap-2 pt-2">
                      <span className="whitespace-nowrap font-bold text-black">Amount of pay</span>
                      <div className="border-b-2 border-dotted border-black flex-1 px-4 italic font-bold text-black capitalize text-lg">
                          {toWords(parseFloat(formData.medical_fee || "0"))}
                      </div>
                  </div>

                  {/* Charge Breakdown Box */}
                  <div className="mt-8 border-2 border-black p-5 text-base bg-slate-50">
                      <div className="flex justify-between border-b border-dotted border-gray-400 pb-2 mb-2">
                          <span className="font-bold">Agreed Visa Package Rate</span>
                          <span className="font-black text-xl">{Number(formData.amount).toLocaleString()} ৳</span>
                      </div>
                      <div className="flex justify-between border-b border-dotted border-gray-400 pb-2 mb-2 text-[#059669]">
                          <span className="font-bold">Received Medical Fee (Advance)</span>
                          <span className="font-black text-xl">{Number(formData.medical_fee || 0).toLocaleString()} ৳</span>
                      </div>
                      <div className="flex justify-between pt-1">
                          <span className="font-black uppercase text-red-600 text-lg">Total Net Due</span>
                          <span className="font-black text-2xl text-red-600">
                              {Math.max(0, parseFloat(formData.amount || "0") - parseFloat(formData.medical_fee || "0")).toLocaleString()} ৳
                          </span>
                      </div>
                  </div>

                  {/* Note */}
                  <div className="text-sm mt-4"><span className="font-bold">Note: </span>This is a system generated digital registration receipt. For any queries, contact your assigned agent.</div>

                  {/* Total Box Highlight */}
                  <div className="flex items-center mt-8">
                      <span className="font-bold mr-3 text-black text-lg">Received</span>
                      <div className="border-[3px] border-black px-8 py-3 min-w-[200px] text-2xl font-black bg-white text-black text-center">
                          ৳ {parseFloat(formData.medical_fee || "0").toLocaleString()} /-
                      </div>
                  </div>
              </div>

              {/* SIGNATURE SECTION */}
              <div className="mt-20 px-4 flex justify-between items-end relative z-10 pb-10">
                  <div className="text-center flex flex-col items-center opacity-70">
                      <p className="text-sm font-black text-black uppercase tracking-wider">SYSTEM GENERATED</p>
                      <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1">Al Islah ERP</p>
                      <div className="w-64 border-t-2 border-black mt-1 mb-1"></div>
                      <p className="text-sm font-bold text-black uppercase">ISSUED BY</p>
                  </div>

                  <div className="text-center relative flex flex-col items-center">
                      <div className="absolute -top-14">
                          <img src="/sing.png" alt="Signature" className="h-14 object-contain opacity-80" onError={(e) => e.currentTarget.style.display = 'none'} />
                      </div>
                      <div className="w-64 border-t-2 border-black mb-1 relative z-10"></div>
                      <p className="text-sm font-bold text-black uppercase tracking-wider">Authorized Signature</p>
                      <p className="text-xs font-semibold text-gray-600 uppercase mt-0.5">Al Islah International</p>
                  </div>
              </div>

              {/* Bottom Design Elements */}
              <div className="absolute bottom-0 left-0 right-0 h-5 flex">
                  <div className="w-1/3 bg-[#059669]"></div>
                  <div className="w-1/3 bg-slate-700"></div>
                  <div className="w-1/3 bg-[#ED1C24]"></div>
              </div>
              
              <div className="absolute bottom-5 left-0 w-0 h-0 border-l-[60px] border-l-[#059669] border-t-[40px] border-t-transparent border-b-[0px] border-b-transparent"></div>
          </div>
      </div>
    </>
  );
}