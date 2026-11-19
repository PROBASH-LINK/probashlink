// ফাইল পাথ: src/app/services/asia/malaysia/thank-you/page.tsx
"use client";
import Link from "next/link";

import { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { CheckCircle2, User, FileText, MapPin, Phone, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { Toaster } from "@/components/theme/ThemedToaster";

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
          // Load the browser client only after an explicit form submission. This keeps
          // the confirmation page statically renderable; missing auth configuration
          // still rejects the submission and is shown to the user below.
          const { supabase } = await import("@/lib/supabase");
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

          // The persisted Pending application event queues a receipt acknowledgement.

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
    <main className="bg-surface-f8fafc min-h-screen font-sans text-ink-slate-800 flex flex-col">
      <Navbar />
      <Toaster position="top-center" />

      <section className="flex-1 flex items-center justify-center py-32 px-6">
        <div className="bg-surface-white rounded-[2.5rem] shadow-2xl w-full max-w-2xl overflow-hidden border border-line-slate-100">

            {/* Header */}
            <div className="bg-green-800 p-8 text-center text-white relative overflow-hidden">
                <div className="absolute -top-10 -right-10 w-40 h-40 bg-white/10 rounded-full blur-2xl"></div>
                <CheckCircle2 size={60} className="mx-auto mb-4 text-green-200" />
                <h1 className="text-3xl font-black mb-2">Payment Successful!</h1>
                <p className="text-white font-medium">Please complete your registration by filling out the form below.</p>
            </div>

            {/* Form Area */}
            <div className="p-8 md:p-10">
                {isSuccess ? (
                    <div className="text-center py-10 animate-in zoom-in duration-300">
                        <div className="w-20 h-20 bg-surface-green-50 text-ink-green-700 rounded-full flex items-center justify-center mx-auto mb-6">
                            <CheckCircle2 size={40} />
                        </div>
                        <h3 className="text-2xl font-black text-ink-slate-900 mb-2">Application Received!</h3>
                        <p className="text-sm font-medium text-ink-slate-500 mb-6">Your details have been recorded. We have sent a confirmation message to your WhatsApp.</p>
                        <Link href="/" className="bg-surface-slate-100 text-ink-slate-600 px-8 py-3 rounded-xl font-bold hover:bg-surface-slate-200 transition uppercase tracking-widest text-xs">Back to Home</Link>
                    </div>
                ) : (
                    <form onSubmit={handleFinalSubmit} className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="relative">
                                <User size={16} className="absolute left-4 top-4 text-ink-slate-600"/>
                                <input required type="text" placeholder="Full Name *" value={formData.name} onChange={e=>setFormData({...formData, name: e.target.value})} className="w-full border-2 border-line-slate-200 bg-surface-slate-50 focus:bg-surface-white rounded-xl pl-11 pr-4 py-3.5 outline-none focus:border-blue-500 transition-all text-sm font-bold text-ink-slate-800 uppercase" />
                            </div>
                            <div className="relative">
                                <FileText size={16} className="absolute left-4 top-4 text-ink-slate-600"/>
                                <input required type="text" placeholder="Passport Number *" value={formData.passport_no} onChange={e=>setFormData({...formData, passport_no: e.target.value})} className="w-full border-2 border-line-slate-200 bg-surface-slate-50 focus:bg-surface-white rounded-xl pl-11 pr-4 py-3.5 outline-none focus:border-blue-500 transition-all text-sm font-bold text-ink-slate-800 uppercase font-mono" />
                            </div>
                        </div>

                        <div className="relative">
                            <MapPin size={16} className="absolute left-4 top-4 text-ink-slate-600"/>
                            <input required type="text" placeholder="Full Address (Zilla, Thana) *" value={formData.address} onChange={e=>setFormData({...formData, address: e.target.value})} className="w-full border-2 border-line-slate-200 bg-surface-slate-50 focus:bg-surface-white rounded-xl pl-11 pr-4 py-3.5 outline-none focus:border-blue-500 transition-all text-sm font-bold text-ink-slate-800" />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="relative">
                                <Phone size={16} className="absolute left-4 top-4 text-ink-green-700"/>
                                <input required type="text" placeholder="WhatsApp Number *" value={formData.whatsapp} onChange={e=>setFormData({...formData, whatsapp: e.target.value})} className="w-full border-2 border-line-green-200 bg-surface-green-50 focus:bg-surface-white rounded-xl pl-11 pr-4 py-3.5 outline-none focus:border-green-500 transition-all text-sm font-bold text-ink-green-800 font-mono" />
                            </div>
                            <div className="relative">
                                <Phone size={16} className="absolute left-4 top-4 text-ink-slate-600"/>
                                <input type="text" placeholder="Alternative Number (Optional)" value={formData.alt_phone} onChange={e=>setFormData({...formData, alt_phone: e.target.value})} className="w-full border-2 border-line-slate-200 bg-surface-slate-50 focus:bg-surface-white rounded-xl pl-11 pr-4 py-3.5 outline-none focus:border-blue-500 transition-all text-sm font-bold text-ink-slate-800 font-mono" />
                            </div>
                        </div>

                        <div className="bg-surface-blue-50 border border-line-blue-100 p-4 rounded-xl flex items-center justify-between">
                            <p className="text-xs print:text-[10px] font-black text-ink-blue-700 uppercase tracking-widest">Payment ID</p>
                            <input type="text" required value={formData.trx_id} onChange={e=>setFormData({...formData, trx_id: e.target.value})} placeholder="Invoice or TrxID" className="bg-surface-white border border-line-blue-200 px-3 py-1.5 rounded-lg text-sm font-mono font-bold text-ink-blue-800 outline-none w-1/2 text-right" />
                        </div>

                        <button disabled={isSubmitting} type="submit" className="w-full bg-slate-900 hover:bg-black disabled:bg-slate-600 text-white py-4 mt-2 rounded-xl font-black uppercase tracking-widest shadow-xl active:scale-95 transition-all flex items-center justify-center gap-2 text-xs">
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
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-surface-f8fafc"><div className="animate-spin w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full"></div></div>}>
      <ThankYouContent />
    </Suspense>
  );
}
