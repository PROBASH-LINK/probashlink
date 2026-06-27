// ফাইল পাথ: src/app/management/dashboard/visa-apply/useVisaApplyLogic.ts
import { useState, useEffect, useCallback, useMemo, useDeferredValue, useRef } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import toast from "react-hot-toast";
import Swal from "sweetalert2";

export const sendUltraMsg = async (phone: string, text: string) => {
    try {
        const formData = new URLSearchParams();
        formData.append('token', 'j4wmrhbthtv5m0w5');
        formData.append('to', '+88' + phone.replace(/\D/g, '').slice(-11));
        formData.append('body', text);

        await fetch('https://api.ultramsg.com/instance165313/messages/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: formData
        });
    } catch(e) { console.error("UltraMsg Error:", e); }
};

export function useVisaApplyLogic(selectedCountry: string) {
    const router = useRouter();
    const [passports, setPassports] = useState<any[]>([]);
    const [currentUser, setCurrentUser] = useState<any>(null);
    const [loading, setLoading] = useState(true);

    const [searchPp, setSearchPp] = useState("");
    const deferredSearchPp = useDeferredValue(searchPp); 
    const [isAdding, setIsAdding] = useState(false);
    const [isDownloading, setIsDownloading] = useState(false); 
    
    const [filterOffice, setFilterOffice] = useState("ALL"); 
    const [filterStatus, setFilterStatus] = useState("SEND TO OFFICE"); 
    
    // 🚀 New Tab State
    const [activeTab, setActiveTab] = useState<'APPLY' | 'ISSUED'>('APPLY');

    const reportRef = useRef<HTMLDivElement>(null);

    const fetchPassports = useCallback(async () => {
        setLoading(true);
        const sessionUser = JSON.parse(localStorage.getItem("currentUser") || "{}");
        if (sessionUser.role !== "Admin" && sessionUser.role !== "HR") return router.replace("/management/dashboard");

        const { data, error } = await supabase
            .from('passport_list')
            .select('id, name, passport_no, staff, amount, due, takamol_status, processing_office, visa_submission_status, is_pp_received, visa_issued_date, medical_date, is_important')
            .eq('country', selectedCountry)
            .eq('is_in_visa_excel', true);

        if (!error && data) {
            setPassports(data);
        }
        setLoading(false);
    }, [router, selectedCountry]);

    useEffect(() => {
        const session = localStorage.getItem("currentUser");
        if (session) {
            setCurrentUser(JSON.parse(session));
            fetchPassports();
        }
    }, [fetchPassports]);

    const handleAddPassport = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!searchPp.trim()) return toast.error("পাসপোর্ট নাম্বার লিখুন!");
        setIsAdding(true);
        const ppNo = searchPp.trim().toUpperCase();

        try {
            const { data: ppData, error: ppError } = await supabase.from('passport_list').select('id, name, is_in_visa_excel').eq('passport_no', ppNo).eq('country', selectedCountry).maybeSingle();
            if (ppError) throw ppError;
            if (!ppData) { toast.error("এই পাসপোর্টটি পাওয়া যায়নি!"); setIsAdding(false); return; }
            if (ppData.is_in_visa_excel) { toast.error("আগেই লিস্টে অ্যাড করা হয়েছে!"); setIsAdding(false); setSearchPp(""); return; }

            const { error: updateError } = await supabase.from('passport_list').update({ 
                is_in_visa_excel: true, visa_submission_status: 'MOFA DONE', processing_office: 'AL ISLAH INT', is_pp_received: false 
            }).eq('id', ppData.id);

            if (updateError) throw updateError;
            toast.success(`${ppData.name} লিস্টে অ্যাড হয়েছে!`);
            setSearchPp(""); fetchPassports(); 
        } catch (error: any) { toast.error("সার্ভার এরর!"); } finally { setIsAdding(false); }
    };

    const handleInlineUpdate = async (id: number, field: string, value: any) => {
        if (field === 'visa_submission_status' && value === 'ISSUE VISA') {
            const { value: selectedDate, isConfirmed } = await Swal.fire({
                title: 'ভিসা ইস্যুর তারিখ নির্বাচন করুন',
                html: `
                  <p class="text-sm text-gray-500 mb-4">এই তারিখ থেকেই পেমেন্ট ডিউ এবং মেয়াদের অটোমেটিক মেসেজ যাওয়া শুরু হবে।</p>
                  <input type="date" id="visa-date" class="w-full p-3 border-2 border-blue-500 rounded-lg outline-none font-bold text-gray-800" value="${new Date().toISOString().split('T')[0]}" />
                `,
                icon: 'calendar',
                showCancelButton: true,
                confirmButtonColor: '#2563eb',
                cancelButtonColor: '#d33',
                confirmButtonText: 'ভিসা সেভ করুন',
                cancelButtonText: 'বাতিল',
                preConfirm: () => (document.getElementById('visa-date') as HTMLInputElement).value
            });

            if (isConfirmed && selectedDate) {
                setPassports(prev => prev.map(p => p.id === id ? { ...p, visa_submission_status: value, visa_status: 'DONE', visa_issued_date: new Date(selectedDate).toISOString() } : p));
                const { error } = await supabase.from('passport_list').update({ 
                    visa_submission_status: value, visa_status: 'DONE', visa_issued_date: new Date(selectedDate).toISOString() 
                }).eq('id', id);

                if (error) { toast.error("আপডেট ফেইল হয়েছে!"); fetchPassports(); } 
                else { toast.success("ভিসা স্ট্যাটাস ও তারিখ সফলভাবে সেভ হয়েছে!"); }
            }
            return; 
        }

        setPassports(prev => prev.map(p => p.id === id ? { ...p, [field]: value } : p));
        const { error } = await supabase.from('passport_list').update({ [field]: value }).eq('id', id);
        
        if (error) { toast.error("আপডেট ফেইল হয়েছে!"); fetchPassports(); } 
        else { toast.success("Updated!", { duration: 1000, position: 'bottom-right' }); }
    };

    const handleReceivePP = async (item: any) => {
        setPassports(prev => prev.map(p => p.id === item.id ? { ...p, is_pp_received: true } : p));
        const { error } = await supabase.from('passport_list').update({ is_pp_received: true }).eq('id', item.id);
        
        if (!error) {
            toast.success("পাসপোর্ট রিসিভড এবং ডেলিভারি পেজে পাঠানো হয়েছে!");
            const msg = `✅ *পাসপোর্ট রিসিভড!*\n\n👤 নাম: ${item.name}\n🛂 পাসপোর্ট নং: ${item.passport_no}\n\nআপনার পাসপোর্টটি বুঝে পেয়েছি। দ্রুত প্রসেসিং ও ম্যানপাওয়ার করার জন্য আপনাকে ধন্যবাদ।`;
            const targetPhone = item.processing_office === 'REZA VAI' ? "01630299458" : "01985525215";
            await sendUltraMsg(targetPhone, msg);
        } else { toast.error("আপডেট ফেইল হয়েছে!"); fetchPassports(); }
    };

    const handleImportantToggle = async (item: any) => {
        const newValue = !item.is_important;
        setPassports(prev => prev.map(p => p.id === item.id ? { ...p, is_important: newValue } : p));
        const { error } = await supabase.from('passport_list').update({ is_important: newValue }).eq('id', item.id);
        if (!error) toast.success(newValue ? "Important হিসেবে মার্ক করা হয়েছে 🌟" : "Important রিমুভ করা হয়েছে");
        else { toast.error("আপডেট ফেইল হয়েছে!"); fetchPassports(); }
    };

    const handleRemoveFromExcel = async (item: any) => {
        const confirm = await Swal.fire({
            title: 'লিস্ট থেকে রিমুভ করবেন?',
            text: `${item.name} কে এই পেজ থেকে মুছে ফেলতে চান?`,
            icon: 'warning',
            showCancelButton: true, confirmButtonColor: '#ef4444', cancelButtonColor: '#64748b', confirmButtonText: 'হ্যাঁ, মুছুন'
        });

        if (confirm.isConfirmed) {
            setPassports(prev => prev.filter(p => p.id !== item.id));
            const { error } = await supabase.from('passport_list').update({ is_in_visa_excel: false }).eq('id', item.id);
            if (error) { toast.error("রিমুভ করা যায়নি!"); fetchPassports(); } 
            else toast.success("লিস্ট থেকে সফলভাবে মুছে ফেলা হয়েছে!");
        }
    };

    const handleDownloadPNG = async () => {
        if (!reportRef.current) return;
        setIsDownloading(true);
        const toastId = toast.loading("Generating High Quality PNG...");
        try {
            const htmlToImage = await import('html-to-image');
            const dataUrl = await htmlToImage.toPng(reportRef.current, { quality: 1, backgroundColor: "#ffffff", pixelRatio: 2 });
            const link = document.createElement("a");
            link.href = dataUrl;
            link.download = `Visa_Report_${selectedCountry}_${Date.now()}.png`;
            link.click();
            toast.success("সফলভাবে ডাউনলোড হয়েছে!", { id: toastId });
        } catch (error) { toast.error("ডাউনলোড ফেইল হয়েছে!", { id: toastId }); } 
        finally { setIsDownloading(false); }
    };

    // 🚀 Filters exactly for Apply Sheet
    const filteredApplyPassports = useMemo(() => {
        let result = passports.filter(p => p.visa_submission_status !== 'ISSUE VISA' && p.is_pp_received === false);
        if (deferredSearchPp) result = result.filter(p => p.passport_no.toLowerCase().includes(deferredSearchPp.toLowerCase()) || p.name.toLowerCase().includes(deferredSearchPp.toLowerCase()));
        if (filterOffice !== 'ALL') result = result.filter(p => p.processing_office === filterOffice);
        if (filterStatus === 'IMPORTANT') return result.filter(p => p.is_important === true);
        if (filterStatus !== 'ALL') result = result.filter(p => p.visa_submission_status === filterStatus);
        return result.sort((a, b) => a.id - b.id);
    }, [passports, deferredSearchPp, filterStatus, filterOffice]);

    // 🚀 Filters exactly for Issued Visas (New Tab)
    const issuedPassports = useMemo(() => {
        let result = passports.filter(p => p.visa_submission_status === 'ISSUE VISA' && p.is_pp_received === false);
        if (deferredSearchPp) result = result.filter(p => p.passport_no.toLowerCase().includes(deferredSearchPp.toLowerCase()) || p.name.toLowerCase().includes(deferredSearchPp.toLowerCase()));
        if (filterOffice !== 'ALL') result = result.filter(p => p.processing_office === filterOffice);
        
        return result.sort((a, b) => {
            const dateA = a.visa_issued_date ? new Date(a.visa_issued_date).getTime() : 0;
            const dateB = b.visa_issued_date ? new Date(b.visa_issued_date).getTime() : 0;
            return dateB - dateA; // Recently issued at top
        });
    }, [passports, deferredSearchPp, filterOffice]);

    return {
        states: { passports, currentUser, loading, searchPp, deferredSearchPp, isAdding, isDownloading, filterOffice, filterStatus, reportRef, activeTab, filteredApplyPassports, issuedPassports },
        setters: { setSearchPp, setIsAdding, setFilterOffice, setFilterStatus, setActiveTab },
        handlers: { handleAddPassport, handleInlineUpdate, handleReceivePP, handleImportantToggle, handleRemoveFromExcel, handleDownloadPNG }
    };
}