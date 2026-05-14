// ফাইল পাথ: src/app/management/dashboard/online-payments/page.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { useCountry } from "@/context/CountryContext";
import { Loader2, CheckCircle, XCircle, Clock, Search, Phone, FileText, MapPin } from "lucide-react";
import toast, { Toaster } from "react-hot-toast";
import Swal from "sweetalert2";

export default function OnlinePaymentsPage() {
  const { selectedCountry } = useCountry();
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [payments, setPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeTab, setActiveTab] = useState<"Pending" | "Verified" | "Rejected">("Pending");

  const fetchPayments = useCallback(async () => {
    setLoading(true);
    let query = supabase
      .from('online_payments')
      .select('*')
      .eq('country', selectedCountry)
      .eq('status', activeTab)
      .order('created_at', { ascending: false });

    if (searchTerm) {
      query = query.or(`name.ilike.%${searchTerm}%,passport_no.ilike.%${searchTerm}%,trx_id.ilike.%${searchTerm}%`);
    }

    const { data, error } = await query;
    if (!error && data) {
      setPayments(data);
    }
    setLoading(false);
  }, [selectedCountry, activeTab, searchTerm]);

  useEffect(() => {
    const user = JSON.parse(localStorage.getItem("currentUser") || "{}");
    setCurrentUser(user);
    fetchPayments();
  }, [fetchPayments]);

  const handleAction = async (id: number, newStatus: string, clientName: string) => {
    const actionText = newStatus === 'Verified' ? 'Approve' : 'Reject';
    const result = await Swal.fire({
        title: `${actionText} Payment?`,
        text: `Are you sure you want to ${actionText.toLowerCase()} the payment for ${clientName}?`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: newStatus === 'Verified' ? '#10b981' : '#ef4444',
        cancelButtonColor: '#6b7280',
        confirmButtonText: `Yes, ${actionText}`
    });

    if (result.isConfirmed) {
        const { error } = await supabase
            .from('online_payments')
            .update({ status: newStatus, verified_by: currentUser?.name })
            .eq('id', id);

        if (!error) {
            toast.success(`Payment ${newStatus}!`);
            fetchPayments();
            
            // 🚀 এখানে চাইলে WhatsApp API কল করে ক্লায়েন্টকে জানাতে পারেন যে তার পেমেন্ট অ্যাপ্রুভ হয়েছে।
        } else {
            toast.error("Failed to update status.");
        }
    }
  };

  const cleanPhone = (phone: string) => {
    const digitsOnly = String(phone).replace(/\D/g, "");
    return digitsOnly.startsWith("88") ? "+" + digitsOnly : "+88" + digitsOnly;
  };

  return (
    <div className="w-full min-h-screen bg-gray-50 pb-20 font-sans text-slate-800">
      <Toaster position="top-center" />
      
      {/* Header */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-20 px-4 py-4 mb-6">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
            <div>
                <p className="text-teal-600 text-[10px] uppercase font-black tracking-widest leading-none mb-1.5 flex items-center gap-1">
                    Finance & Accounts
                </p>
                <h1 className="text-2xl font-black text-black tracking-tight">Online Payments <span className="text-teal-600">({selectedCountry})</span></h1>
            </div>
            <div className="relative w-full md:w-80">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                <input 
                    type="text" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} 
                    placeholder="Search TrxID, Passport, Name..." 
                    className="w-full pl-10 pr-4 py-2.5 bg-gray-100 border-none rounded-xl text-sm outline-none focus:ring-2 focus:ring-teal-500 font-medium" 
                />
            </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto w-full px-4">
        {/* Tabs */}
        <div className="flex gap-3 border-b border-gray-200 mb-6 overflow-x-auto whitespace-nowrap">
            <button onClick={() => setActiveTab('Pending')} className={`pb-3 px-4 text-sm font-bold uppercase tracking-wider border-b-2 transition ${activeTab === 'Pending' ? 'border-orange-500 text-orange-600' : 'border-transparent text-gray-400 hover:text-gray-600'}`}>
                ⏳ Pending
            </button>
            <button onClick={() => setActiveTab('Verified')} className={`pb-3 px-4 text-sm font-bold uppercase tracking-wider border-b-2 transition ${activeTab === 'Verified' ? 'border-green-500 text-green-600' : 'border-transparent text-gray-400 hover:text-gray-600'}`}>
                ✅ Verified
            </button>
            <button onClick={() => setActiveTab('Rejected')} className={`pb-3 px-4 text-sm font-bold uppercase tracking-wider border-b-2 transition ${activeTab === 'Rejected' ? 'border-red-500 text-red-600' : 'border-transparent text-gray-400 hover:text-gray-600'}`}>
                ❌ Rejected
            </button>
        </div>

        {/* Content */}
        {loading ? (
            <div className="flex flex-col items-center justify-center py-20 text-teal-600">
                <Loader2 className="animate-spin mb-2" size={32} />
                <p className="text-xs font-bold uppercase tracking-widest">Loading Payments...</p>
            </div>
        ) : payments.length === 0 ? (
            <div className="text-center py-20 bg-white rounded-3xl border border-dashed border-gray-200 text-gray-400 font-bold uppercase tracking-widest">
                No {activeTab} payments found.
            </div>
        ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {payments.map(item => (
                    <div key={item.id} className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 flex flex-col md:flex-row gap-4 relative overflow-hidden transition hover:shadow-md">
                        <div className={`absolute top-0 left-0 w-1.5 h-full ${activeTab === 'Pending' ? 'bg-orange-400' : activeTab === 'Verified' ? 'bg-green-500' : 'bg-red-500'}`}></div>
                        
                        <div className="flex-1 space-y-3">
                            <div className="flex justify-between items-start">
                                <div>
                                    <h3 className="font-black text-gray-800 uppercase text-lg">{item.name}</h3>
                                    <p className="text-[10px] text-gray-400 font-bold tracking-widest mt-0.5">{new Date(item.created_at).toLocaleString()}</p>
                                </div>
                                <div className="text-right">
                                    <p className="text-[10px] font-black text-teal-600 uppercase tracking-widest bg-teal-50 px-2 py-1 rounded-md border border-teal-100 mb-1">
                                        TrxID: {item.trx_id}
                                    </p>
                                    <h4 className="text-lg font-black text-gray-800">{item.amount.toLocaleString()} ৳</h4>
                                </div>
                            </div>
                            
                            <div className="grid grid-cols-2 gap-2 text-xs font-medium text-gray-600 bg-gray-50 p-3 rounded-xl border border-gray-100">
                                <p className="flex items-center gap-1.5"><FileText size={12} className="text-blue-500"/> <span className="font-mono font-bold">{item.passport_no}</span></p>
                                <p className="flex items-center gap-1.5"><Phone size={12} className="text-green-500"/> <span className="font-mono font-bold">{item.whatsapp}</span></p>
                                <p className="col-span-2 flex items-start gap-1.5"><MapPin size={12} className="text-red-400 mt-0.5 shrink-0"/> {item.address || "N/A"}</p>
                            </div>
                        </div>

                        {activeTab === 'Pending' && currentUser?.role === 'Admin' && (
                            <div className="flex flex-row md:flex-col gap-2 shrink-0 md:border-l border-gray-100 md:pl-4 pt-2 md:pt-0">
                                <button onClick={() => handleAction(item.id, 'Verified', item.name)} className="flex-1 bg-green-50 hover:bg-green-600 text-green-600 hover:text-white border border-green-200 px-4 py-3 rounded-xl text-xs font-black uppercase tracking-widest transition flex items-center justify-center gap-1.5 shadow-sm">
                                    <CheckCircle size={14}/> Approve
                                </button>
                                <button onClick={() => handleAction(item.id, 'Rejected', item.name)} className="flex-1 bg-red-50 hover:bg-red-600 text-red-600 hover:text-white border border-red-200 px-4 py-3 rounded-xl text-xs font-black uppercase tracking-widest transition flex items-center justify-center gap-1.5 shadow-sm">
                                    <XCircle size={14}/> Reject
                                </button>
                            </div>
                        )}
                        
                        {activeTab !== 'Pending' && (
                            <div className="flex flex-row md:flex-col gap-2 shrink-0 md:border-l border-gray-100 md:pl-4 pt-2 md:pt-0 justify-center">
                                <div className="text-center">
                                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest mb-1">{activeTab} By</p>
                                    <p className="text-sm font-black text-gray-800">{item.verified_by || "Admin"}</p>
                                </div>
                                <a href={`https://wa.me/${cleanPhone(item.whatsapp)}`} target="_blank" className="w-full bg-[#25D366] text-white px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest shadow-sm flex items-center justify-center gap-1.5 mt-2">
                                    WhatsApp
                                </a>
                            </div>
                        )}
                    </div>
                ))}
            </div>
        )}
      </div>
    </div>
  );
}