// ফাইল পাথ: src/app/services/asia/malaysia/thank-you/page.tsx
"use client";

import { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { CheckCircle2, User, FileText, MapPin, Phone, Loader2 } from "lucide-react";
import toast, { Toaster } from "react-hot-toast";
import { supabase } from "@/lib/supabase"; 

function ThankYouContent() {
  const searchParams = useSearchParams();
  const invoiceId = searchParams.get('invoice_id') || ""; // UddoktaPay থেকে ফেরত আসা ইনভয়েস আইডি

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const [formData, setFormData] = useState({
      name: "",
      passport_no: "",
      address: "",
      whatsapp: "",
      alt_phone: "",
      trx_id: invoiceId
  });

  const handleFinalSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setIsSubmitting(true);

      try {
          // ১. ডাটাবেসে সেভ করা
          const { error } = await supabase.from('online_payments').insert([{
              name: formData.name,
              passport_no: formData.passport_no,
              address: formData.address,
              whatsapp: formData.whatsapp,
              alt_phone: formData.alt_phone,
              trx_id: formData.trx_id || "Auto_Paid",
              amount: 3000,
              country: "Malaysia",
              status: "Pending" // Admin will verify
          }]);

          if (error) throw error;

          // ২. WhatsApp মেসেজ পাঠানো
          let cleanPhone = formData.whatsapp.replace(/\D/g, "");
          if (cleanPhone.startsWith("01")) cleanPhone = "88" + cleanPhone;
          if (!cleanPhone.startsWith("+")) cleanPhone = "+" + cleanPhone;

          const msg = `🎉 *অভিনন্দন ${formData.name}!*\n\nআপনার রেজিস্ট্রেশন ফি এবং তথ্য (Invoice: ${formData.trx_id}) আমাদের সিস্টেমে সফলভাবে জমা হয়েছে। 🇲🇾 মালয়েশিয়া কলিং ভিসার জন্য আপনার ফাইল প্রসেসিং শুরু করা হবে।\n\nআমাদের একজন প্রতিনিধি খুব দ্রুত আপনার সাথে যোগাযোগ করবেন।\n\n- *AL ISLAH INT. (RL-1628)*`;

          const params = new URLSearchParams();
          params.append('token', 'u5vg1nipbiuzwz34'); 
          params.append('to', cleanPhone);
          params.append('body', msg);

          await fetch(`https://api.ultramsg.com/instance165608/messages/chat`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body: params.toString()
          });

          setIsSuccess(true);
          toast.success("অ্যাপ্লিকেশন সফলভাবে জমা হয়েছে!");

      } catch (error) {
          console.error("Submission Error:", error);
          toast.error("কোথাও কোনো সমস্যা হয়েছে। আবার চেষ্টা করুন।");
      } finally {
          setIsSubmitting(false);
      }
  };

  return (
    <main className="bg-[#F8FAFC] min-h-screen font-sans text-slate-800 flex flex-col">
      <Navbar />
      <Toaster position="top-center" />

      <section className="flex-1 flex items-center justify-center py-32 px-6">
        <div className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-2xl overflow-hidden border border-slate-100">
            
            {/* Header */}
            <div className="bg-green-600 p-8 text-center text-white relative overflow-hidden">
                <div className="absolute -top-10 -right-10 w-40 h-40 bg-white/10 rounded-full blur-2xl"></div>
                <CheckCircle2 size={60} className="mx-auto mb-4 text-green-200" />
                <h1 className="text-3xl font-black mb-2">Payment Successful!</h1>
                <p className="text-green-100 font-medium">Please complete your registration by filling out the form below.</p>
            </div>

            {/* Form Area */}
            <div className="p-8 md:p-10">
                {isSuccess ? (
                    <div className="text-center py-10 animate-in zoom-in duration-300">
                        <div className="w-20 h-20 bg-green-50 text-green-500 rounded-full flex items-center justify-center mx-auto mb-6">
                            <CheckCircle2 size={40} />
                        </div>
                        <h3 className="text-2xl font-black text-slate-900 mb-2">Application Received!</h3>
                        <p className="text-sm font-medium text-slate-500 mb-6">Your details have been recorded. We have sent a confirmation message to your WhatsApp.</p>
                        <a href="/" className="bg-slate-100 text-slate-600 px-8 py-3 rounded-xl font-bold hover:bg-slate-200 transition uppercase tracking-widest text-xs">Back to Home</a>
                    </div>
                ) : (
                    <form onSubmit={handleFinalSubmit} className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="relative">
                                <User size={16} className="absolute left-4 top-4 text-slate-400"/>
                                <input required type="text" placeholder="Full Name *" value={formData.name} onChange={e=>setFormData({...formData, name: e.target.value})} className="w-full border-2 border-slate-200 bg-slate-50 focus:bg-white rounded-xl pl-11 pr-4 py-3.5 outline-none focus:border-blue-500 transition-all text-sm font-bold text-slate-800 uppercase" />
                            </div>
                            <div className="relative">
                                <FileText size={16} className="absolute left-4 top-4 text-slate-400"/>
                                <input required type="text" placeholder="Passport Number *" value={formData.passport_no} onChange={e=>setFormData({...formData, passport_no: e.target.value})} className="w-full border-2 border-slate-200 bg-slate-50 focus:bg-white rounded-xl pl-11 pr-4 py-3.5 outline-none focus:border-blue-500 transition-all text-sm font-bold text-slate-800 uppercase font-mono" />
                            </div>
                        </div>

                        <div className="relative">
                            <MapPin size={16} className="absolute left-4 top-4 text-slate-400"/>
                            <input required type="text" placeholder="Full Address (Zilla, Thana) *" value={formData.address} onChange={e=>setFormData({...formData, address: e.target.value})} className="w-full border-2 border-slate-200 bg-slate-50 focus:bg-white rounded-xl pl-11 pr-4 py-3.5 outline-none focus:border-blue-500 transition-all text-sm font-bold text-slate-800" />
                        </div>
                        
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="relative">
                                <Phone size={16} className="absolute left-4 top-4 text-green-500"/>
                                <input required type="text" placeholder="WhatsApp Number *" value={formData.whatsapp} onChange={e=>setFormData({...formData, whatsapp: e.target.value})} className="w-full border-2 border-green-200 bg-green-50 focus:bg-white rounded-xl pl-11 pr-4 py-3.5 outline-none focus:border-green-500 transition-all text-sm font-bold text-green-800 font-mono" />
                            </div>
                            <div className="relative">
                                <Phone size={16} className="absolute left-4 top-4 text-slate-400"/>
                                <input type="text" placeholder="Alternative Number (Optional)" value={formData.alt_phone} onChange={e=>setFormData({...formData, alt_phone: e.target.value})} className="w-full border-2 border-slate-200 bg-slate-50 focus:bg-white rounded-xl pl-11 pr-4 py-3.5 outline-none focus:border-blue-500 transition-all text-sm font-bold text-slate-800 font-mono" />
                            </div>
                        </div>

                        <div className="bg-blue-50 border border-blue-100 p-4 rounded-xl flex items-center justify-between">
                            <p className="text-[10px] font-black text-blue-600 uppercase tracking-widest">Payment ID</p>
                            <input type="text" required value={formData.trx_id} onChange={e=>setFormData({...formData, trx_id: e.target.value})} placeholder="Invoice or TrxID" className="bg-white border border-blue-200 px-3 py-1.5 rounded-lg text-sm font-mono font-bold text-blue-800 outline-none w-1/2 text-right" />
                        </div>

                        <button disabled={isSubmitting} type="submit" className="w-full bg-slate-900 hover:bg-black disabled:bg-slate-400 text-white py-4 mt-2 rounded-xl font-black uppercase tracking-widest shadow-xl active:scale-95 transition-all flex items-center justify-center gap-2 text-xs">
                            {isSubmitting ? <Loader2 className="animate-spin" size={18} /> : "Submit Application"}
                        </button>
                    </form>
                )}
            </div>
        </div>
      </section>

      <Footer />
    </main>
  );
}

export default function ThankYouPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-[#F8FAFC]"><div className="animate-spin w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full"></div></div>}>
      <ThankYouContent />
    </Suspense>
  );
}