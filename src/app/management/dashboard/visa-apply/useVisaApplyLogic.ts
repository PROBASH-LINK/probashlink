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

export const sendUltraMsgImage = async (phone: string, imageUrl: string, caption: string) => {
    try {
        const formData = new URLSearchParams();
        formData.append('token', 'j4wmrhbthtv5m0w5');
        formData.append('to', '+88' + phone.replace(/\D/g, '').slice(-11));
        formData.append('image', imageUrl);
        formData.append('caption', caption);

        await fetch('https://api.ultramsg.com/instance165313/messages/image', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: formData
        });
    } catch(e) { console.error("UltraMsg Image Error:", e); }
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
    const [isSendingWA, setIsSendingWA] = useState(false); 
    
    const [filterOffice, setFilterOffice] = useState("ALL"); 
    const [filterStatus, setFilterStatus] = useState("SEND TO OFFICE"); 
    
    const [activeTab, setActiveTab] = useState<'APPLY' | 'ISSUED' | 'IQAMA'>('APPLY');

    const reportRef = useRef<HTMLDivElement>(null);

    const fetchPassports = useCallback(async () => {
        setLoading(true);
        const sessionUser = JSON.parse(localStorage.getItem("currentUser") || "{}");
        if (sessionUser.role !== "Admin" && sessionUser.role !== "HR") return router.replace("/management/dashboard");

        try {
            let query = supabase
                .from('passport_list')
                .select('id, name, passport_no, staff, amount, due, takamol_status, processing_office, visa_submission_status, is_pp_received, visa_issued_date, medical_date, is_important, is_delivered, status, flight_date, iqama_no, ksa_status_note, visa_pdf')
                .eq('is_in_visa_excel', true);

            if (selectedCountry && selectedCountry !== "All") {
                query = query.eq('country', selectedCountry);
            }

            const { data, error } = await query;

            if (error) {
                console.error("fetchPassports error:", error.message || error);
                const fallback = await supabase
                    .from('passport_list')
                    .select('id, name, passport_no, staff, amount, due, takamol_status, processing_office, visa_submission_status, is_pp_received, visa_issued_date, medical_date, is_important, is_delivered, status, flight_date, iqama_no, ksa_status_note')
                    .eq('is_in_visa_excel', true);
                if (fallback.data) setPassports(fallback.data);
            } else if (data) {
                setPassports(data);
            }
        } catch (err: any) {
            console.error("fetchPassports catch error:", err);
            setPassports([]);
        } finally {
            setLoading(false);
        }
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
            const { data: ppData, error: ppError } = await supabase
                .from('passport_list')
                .select('id, name, is_in_visa_excel, processing_office')
                .eq('passport_no', ppNo)
                .eq('country', selectedCountry)
                .maybeSingle();

            if (ppError) throw ppError;
            if (!ppData) { toast.error("এই পাসপোর্টটি পাওয়া যায়নি!"); setIsAdding(false); return; }
            if (ppData.is_in_visa_excel) { toast.error("আগেই লিস্টে অ্যাড করা হয়েছে!"); setIsAdding(false); setSearchPp(""); return; }

            const updatePayload: any = { 
                is_in_visa_excel: true, 
                visa_submission_status: 'MOFA DONE', 
                is_pp_received: false 
            };

            if (!ppData.processing_office || ppData.processing_office.trim() === '') {
                updatePayload.processing_office = 'AL ISLAH INT';
            }

            const { error: updateError } = await supabase.from('passport_list').update(updatePayload).eq('id', ppData.id);

            if (updateError) throw updateError;
            toast.success(`${ppData.name} লিস্টে অ্যাড হয়েছে!`);
            setSearchPp(""); fetchPassports(); 
        } catch (error: any) { toast.error("সার্ভার এরর!"); } finally { setIsAdding(false); }
    };

    const handleAddIqamaPassport = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!searchPp.trim()) return toast.error("পাসপোর্ট নাম্বার লিখুন!");
        setIsAdding(true);
        const ppNo = searchPp.trim().toUpperCase();

        try {
            const { data: ppData, error: ppError } = await supabase.from('passport_list').select('id, name, is_delivered, status, iqama_no').eq('passport_no', ppNo).eq('country', selectedCountry).maybeSingle();
            if (ppError) throw ppError;
            if (!ppData) { toast.error("এই পাসপোর্টটি ডাটাবেজে পাওয়া যায়নি!"); setIsAdding(false); return; }
            
            const hasIqama = ppData.iqama_no && ppData.iqama_no.trim() !== '' && ppData.iqama_no !== 'null';
            if ((ppData.is_delivered || ppData.status === 'Delivered') && !hasIqama) { 
                toast.error("এটি ইতিমধ্যেই ইকামা লিস্টে আছে!"); 
                setIsAdding(false); 
                setSearchPp(""); 
                return; 
            }

            const { value: selectedDate, isConfirmed } = await Swal.fire({
                title: 'ফ্লাইটের তারিখ নির্বাচন করুন',
                html: `
                  <p class="text-sm text-gray-500 mb-4">আগের পাসপোর্টের ফ্লাইটের তারিখটি দিন।</p>
                  <input type="date" id="old-flight-date" class="w-full p-3 border-2 border-red-500 rounded-lg outline-none font-bold text-gray-800" value="${new Date().toISOString().split('T')[0]}" />
                `,
                icon: 'calendar',
                showCancelButton: true,
                confirmButtonColor: '#ef4444',
                cancelButtonColor: '#64748b',
                confirmButtonText: 'ইকামা লিস্টে অ্যাড করুন',
                cancelButtonText: 'বাতিল',
                preConfirm: () => (document.getElementById('old-flight-date') as HTMLInputElement).value
            });

            if (isConfirmed) {
                const { error: updateError } = await supabase.from('passport_list').update({ 
                    is_in_visa_excel: true, 
                    is_delivered: true, 
                    status: 'Delivered',
                    flight_date: selectedDate || new Date().toISOString().split('T')[0],
                    iqama_no: null
                }).eq('id', ppData.id);

                if (updateError) throw updateError;
                toast.success(`${ppData.name} কে ইকামা লিস্টে অ্যাড করা হয়েছে!`);
                setSearchPp(""); 
                fetchPassports(); 
            }
        } catch (error: any) { 
            toast.error("সার্ভার এরর!"); 
        } finally { 
            setIsAdding(false); 
        }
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

    const handleSaveIqamaWithWA = async (item: any, iqamaNo: string) => {
        const { error } = await supabase.from('passport_list').update({ iqama_no: iqamaNo }).eq('id', item.id);
        
        if (error) { 
            toast.error("ইকামা সেভ করতে সমস্যা হয়েছে!"); 
            fetchPassports(); 
            return; 
        }

        setPassports(prev => prev.map(p => p.id === item.id ? { ...p, iqama_no: iqamaNo } : p));
        toast.success("ইকামা সফলভাবে সেভ হয়েছে!");

        if (item.ksa_status_note) {
            // 🚀 UPDATED: Assigned Persons Phone Numbers
            const assigneePhones: { [key: string]: string } = {
                "SANY": "+966545267691",
                "SAWON": "+966578245124",
                "MEHEDI": "+966531195711",
                "RASHAD": "+966571646879" 
            };

            let targetPhone = assigneePhones[item.ksa_status_note];

            if (!targetPhone) {
                const { data: staffData } = await supabase.from('staff_list').select('phone').eq('name', item.ksa_status_note).maybeSingle();
                if (staffData && staffData.phone) targetPhone = staffData.phone;
            }

            if (targetPhone) {
                let formattedPhone = targetPhone.replace(/\D/g, "");
                if (formattedPhone.length === 11 && formattedPhone.startsWith("01")) {
                    formattedPhone = "88" + formattedPhone;
                } else if (!formattedPhone.startsWith("966") && !formattedPhone.startsWith("880")) {
                    if(targetPhone.includes("+966")) formattedPhone = "966" + formattedPhone;
                }

                const msg = `✅ *ইকামা নাম্বার আপডেট!*\n\n👤 যাত্রীর নাম: ${item.name}\n🛂 পাসপোর্ট নং: ${item.passport_no}\n💳 ইকামা নাম্বার: ${iqamaNo}\n\n📌 এই যাত্রীর ইকামা নাম্বার বের হয়েছে। দ্রুত কাজে ও কাফেলার ব্যবস্থা করুন।`;
                
                const formData = new URLSearchParams();
                formData.append('token', 'j4wmrhbthtv5m0w5');
                formData.append('to', `+${formattedPhone}`);
                formData.append('body', msg);

                await fetch('https://api.ultramsg.com/instance165313/messages/chat', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    body: formData.toString()
                }).catch(err => console.error("Iqama WA error:", err));
            }
        }
    };

    const handleReceivePP = async (item: any) => {
        setPassports(prev => prev.map(p => p.id === item.id ? { ...p, is_pp_received: true } : p));
        const { error } = await supabase.from('passport_list').update({ is_pp_received: true }).eq('id', item.id);
        
        if (!error) {
            toast.success("পাসপোর্ট রিসিভড এবং ডেলিভারি পেজে পাঠানো হয়েছে!");
            const msg = `✅ *পাসপোর্ট রিসিভড!*\n\n👤 নাম: ${item.name}\n🛂 পাসপোর্ট নং: ${item.passport_no}\n\nআপনার পাসপোর্টটি বুঝে পেয়েছি। দ্রুত প্রসেসিং ও ম্যানপাওয়ার করার জন্য আপনাকে ধন্যবাদ।`;
            const targetPhone = item.processing_office === 'REZA VAI' || item.processing_office === 'THAWABET' ? "01630299458" : "01985525215";
            await sendUltraMsg(targetPhone, msg);
        } else { toast.error("আপডেট ফেইল হয়েছে!"); fetchPassports(); }
    };

    const handleImportantToggle = async (item: any) => {
        const newValue = !item.is_important;
        setPassports(prev => prev.map(p => p.id === item.id ? { ...p, is_important: newValue } : p));
        const { error } = await supabase.from('passport_list').update({ is_important: newValue }).eq('id', item.id);
        if (!error) toast.success(newValue ? "HOLD হিসেবে মার্ক করা হয়েছে 🛑" : "HOLD রিমুভ করা হয়েছে");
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
            link.download = `Report_${selectedCountry}_${Date.now()}.png`;
            link.click();
            toast.success("সফলভাবে ডাউনলোড হয়েছে!", { id: toastId });
        } catch (error) { toast.error("ডাউনলোড ফেইল হয়েছে!", { id: toastId }); } 
        finally { setIsDownloading(false); }
    };

    const handleSendIqamaReminder = async () => {
        const targetPassports = iqamaPassports.filter((p: any) => {
            if (filterOffice === "ALL") return true;
            const pOffice = (p.processing_office || p.office || p.admin || "").toUpperCase();
            return pOffice.includes(filterOffice.toUpperCase());
        });

        if (!targetPassports || targetPassports.length === 0) {
            return toast.error("পাঠানোর মতো কোনো পাসপোর্ট পাওয়া যায়নি!");
        }

        setIsSendingWA(true);
        const toastId = toast.loading("ভিসা ফাইল খোঁজা হচ্ছে...");

        const INSTANCE_ID = "instance165313";
        const TOKEN = "j4wmrhbthtv5m0w5";

        const OFFICE_NUMBERS: Record<string, string> = {
            "AL ISLAH INT": "8801979492515",
            "THAWABET": "8801630299458"
        };

        try {
            const ids = targetPassports.map((p: any) => p.id);
            const { data: dbRows } = await supabase
                .from('passport_list')
                .select('id, passport_no, name, visa_pdf, visa_copy, processing_office')
                .in('id', ids);

            const passportMap = new Map((dbRows || []).map((r: any) => [r.id, r]));
            const readyToSend: { item: any; fileUrl: string; targetPhone: string; fileName: string }[] = [];

            for (const item of targetPassports) {
                const dbItem = passportMap.get(item.id) || item;
                let fileUrl = dbItem.visa_pdf || dbItem.visa_copy || item.visa_pdf || item.visa_copy;
                const ppNo = (item.passport_no || dbItem.passport_no || "").trim();

                if (!fileUrl && ppNo) {
                    try {
                        const { data: storageFiles } = await supabase.storage
                            .from('tickets')
                            .list('', { search: `Visa_${ppNo}` });

                        if (storageFiles && storageFiles.length > 0) {
                            const latestFile = storageFiles.sort((a, b) => 
                                new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
                            )[0];

                            const { data: pubData } = supabase.storage.from('tickets').getPublicUrl(latestFile.name);
                            fileUrl = pubData.publicUrl;
                            supabase.from('passport_list').update({ visa_pdf: fileUrl }).eq('id', item.id).then();
                        }
                    } catch (storageErr) {
                        console.warn("Storage search error for:", ppNo, storageErr);
                    }
                }

                if (fileUrl) {
                    const officeName = (dbItem.processing_office || item.processing_office || "").toUpperCase();
                    let targetPhone = OFFICE_NUMBERS["AL ISLAH INT"]; 

                    if (officeName.includes("THAWABET") || officeName.includes("REZA")) {
                        targetPhone = OFFICE_NUMBERS["THAWABET"];
                    }

                    const safeName = (item.name || dbItem.name || "Candidate")
                        .trim()
                        .replace(/\s+/g, '_')
                        .replace(/[^a-zA-Z0-9_\u0980-\u09FF-]/g, '');
                    const fileName = `${safeName}_${ppNo || item.id}`;

                    readyToSend.push({ item, fileUrl, targetPhone, fileName });
                }
            }

            if (readyToSend.length === 0) {
                toast.error("নির্বাচিত পাসপোর্টগুলোর কোনো ভিসা ফাইল ডাটাবেজ বা স্টোরেজে পাওয়া যায়নি!", { id: toastId, duration: 5000 });
                setIsSendingWA(false);
                return;
            }

            toast.loading(`${readyToSend.length}টি ভিসা ফাইল পাঠানো হচ্ছে...`, { id: toastId });

            let sentCount = 0;
            for (const { fileUrl, targetPhone, fileName } of readyToSend) {
                const isImage = fileUrl.match(/\.(jpeg|jpg|png|webp)/i);

                if (isImage) {
                    const waParams = new URLSearchParams();
                    waParams.append('token', TOKEN);
                    waParams.append('to', `+${targetPhone}`);
                    waParams.append('image', fileUrl);
                    waParams.append('caption', '');

                    await fetch(`https://api.ultramsg.com/${INSTANCE_ID}/messages/image`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                        body: waParams.toString()
                    });
                } else {
                    const waParams = new URLSearchParams();
                    waParams.append('token', TOKEN);
                    waParams.append('to', `+${targetPhone}`);
                    waParams.append('document', fileUrl);
                    waParams.append('filename', `${fileName}.pdf`);
                    waParams.append('caption', '');

                    await fetch(`https://api.ultramsg.com/${INSTANCE_ID}/messages/document`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                        body: waParams.toString()
                    });
                }

                sentCount++;
                await new Promise((resolve) => setTimeout(resolve, 600));
            }

            toast.success(`সফলভাবে ${sentCount}টি ভিসা ফাইল পাঠানো হয়েছে!`, { id: toastId, duration: 4000 });
        } catch (err: any) {
            console.error("WA Send Error:", err);
            toast.error("ফাইল পাঠাতে সমস্যা হয়েছে!", { id: toastId });
        } finally {
            setIsSendingWA(false);
        }
    };

    const handleSendManpowerReminder = async () => {
        if (!reportRef.current) return;
        
        if (filterOffice === 'ALL') {
            return toast.error("মেসেজ পাঠানোর জন্য দয়া করে নির্দিষ্ট Office সিলেক্ট করুন (AL ISLAH INT অথবা THAWABET)!", { duration: 4000 });
        }

        setIsSendingWA(true);
        const toastId = toast.loading("Uploading and Sending Manpower Reminder...");

        try {
            const htmlToImage = await import('html-to-image');
            const dataUrl = await htmlToImage.toPng(reportRef.current, { quality: 1, backgroundColor: "#ffffff", pixelRatio: 2 });
            
            const response = await fetch(dataUrl);
            const blob = await response.blob();
            
            const fileName = `manpower_reminder_${Date.now()}.png`;
            const { error: uploadError } = await supabase.storage.from('receipts').upload(fileName, blob, { contentType: 'image/png' });
            
            if (uploadError) throw new Error("Image Upload Failed");

            const { data: publicUrlData } = supabase.storage.from('receipts').getPublicUrl(fileName);
            const imageUrl = publicUrlData.publicUrl;

            const caption = `🔔 *Manpower Processing Reminder*\n\n✅ এই পাসপোর্টগুলোর ভিসা ইতিমধ্যেই স্ট্যাম্পিং সম্পূর্ণ হয়েছে।\n\n🙏 দয়া করে এগুলোর ম্যানপাওয়ার দ্রুত করে দেওয়ার জন্য বিশেষভাবে অনুরোধ করা হলো।\n\n🤝 ধন্যবাদ,\n🏢 AL ISLAH INT. (RL-1628)`;
            
            const targetPhone = filterOffice === 'THAWABET' || filterOffice === 'REZA VAI' ? "01630299458" : "01813382455";
            
            await sendUltraMsgImage(targetPhone, imageUrl, caption);

            toast.success("WhatsApp Reminder Sent Successfully!", { id: toastId });
        } catch (error) {
            console.error(error);
            toast.error("Failed to send WhatsApp Reminder!", { id: toastId });
        } finally {
            setIsSendingWA(false);
        }
    };

    const handleSendApplyReminder = async (filteredData: any[]) => {
        if (!reportRef.current) return;

        if (filterOffice !== 'AL ISLAH INT' || filterStatus !== 'SEND TO OFFICE') {
            return toast.error("মেসেজ পাঠানোর জন্য দয়া করে Office: 'AL ISLAH INT' এবং Status: 'SEND TO OFFICE' সিলেক্ট করুন!", { duration: 5000 });
        }

        setIsSendingWA(true);
        const toastId = toast.loading("Uploading and Sending Stamping Reminder...");

        try {
            const htmlToImage = await import('html-to-image');
            const dataUrl = await htmlToImage.toPng(reportRef.current, { quality: 1, backgroundColor: "#ffffff", pixelRatio: 2 });

            const response = await fetch(dataUrl);
            const blob = await response.blob();

            const fileName = `stamping_reminder_${Date.now()}.png`;
            const { error: uploadError } = await supabase.storage.from('receipts').upload(fileName, blob, { contentType: 'image/png' });

            if (uploadError) throw new Error("Image Upload Failed");

            const { data: publicUrlData } = supabase.storage.from('receipts').getPublicUrl(fileName);
            const imageUrl = publicUrlData.publicUrl;

            const counts: Record<string, number> = {};
            filteredData.forEach(p => {
                const status = p.takamol_status?.trim().toUpperCase();
                if (status) counts[status] = (counts[status] || 0) + 1;
            });

            const toBnNum = (num: number | string) => {
                const bnDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
                return num.toString().replace(/\d/g, (d) => bnDigits[parseInt(d)]);
            };

            let countText = "";
            let index = 1;
            for (const [trade, count] of Object.entries(counts)) {
                if (count > 0) {
                    countText += `${toBnNum(index)}। ${trade} এর ${toBnNum(count)}টি পাসপোর্ট রেডি।\n`;
                    index++;
                }
            }

            if (countText === "") countText = "কোনো নির্দিষ্ট ট্রেডের হিসাব পাওয়া যায়নি।\n";

            const caption = `🔔 *Visa Stamping Reminder*\n\n✅ এগুলো পাসপোর্ট ভিসা স্ট্যাম্পিং করার জন্য রেডি আছে।\n\n📌 *ট্রেড অনুযায়ী হিসাব:*\n${countText}\n🙏 দয়া করে ভিসা স্ট্যাম্পিং এর জন্য প্রয়োজনীয় ব্যবস্থা গ্রহণ করুন।\n\n🤝 ধন্যবাদ,\n🏢 AL ISLAH INT. (RL-1628)`;

            await sendUltraMsgImage("01979492515", imageUrl, caption);
            await sendUltraMsgImage("01326767701", imageUrl, caption);

            toast.success("WhatsApp Reminder Sent Successfully!", { id: toastId });
        } catch (error) {
            console.error(error);
            toast.error("Failed to send WhatsApp Reminder!", { id: toastId });
        } finally {
            setIsSendingWA(false);
        }
    };

    const handleSendApplyStaffReminder = async (filteredData: any[]) => {
        if (!reportRef.current || filteredData.length === 0) return;

        setIsSendingWA(true);
        const toastId = toast.loading("Generating and Sending Staff Reminders...");

        try {
            const htmlToImage = await import('html-to-image');
            
            const staffGroups: Record<string, any[]> = {};
            filteredData.forEach(p => {
                if (p.staff) {
                    if (!staffGroups[p.staff]) staffGroups[p.staff] = [];
                    staffGroups[p.staff].push(p);
                }
            });

            const uniqueStaffNames = Object.keys(staffGroups);
            if (uniqueStaffNames.length === 0) {
                 toast.error("লিস্টে কোনো স্টাফ অ্যাসাইন করা নেই!", { id: toastId });
                 setIsSendingWA(false);
                 return;
            }

            const { data: staffData } = await supabase.from('staff_list').select('name, phone').in('name', uniqueStaffNames);

            let sentCount = 0;
            if (staffData && staffData.length > 0) {
                for (const staff of staffData) {
                    if (staff.phone && staffGroups[staff.name]) {
                        
                        const safeStaffNameId = staff.name.replace(/[^a-zA-Z0-9]/g, '_');
                        const staffElement = document.getElementById(`staff-report-${safeStaffNameId}`);

                        if (staffElement) {
                            const dataUrl = await htmlToImage.toPng(staffElement, { quality: 1, backgroundColor: "#ffffff", pixelRatio: 2 });
                            const response = await fetch(dataUrl);
                            const blob = await response.blob();

                            const fileName = `staff_reminder_${safeStaffNameId}_${Date.now()}.png`;
                            const { error: uploadError } = await supabase.storage.from('receipts').upload(fileName, blob, { contentType: 'image/png' });
                            
                            if (uploadError) continue;

                            const { data: publicUrlData } = supabase.storage.from('receipts').getPublicUrl(fileName);
                            const imageUrl = publicUrlData.publicUrl;

                            const caption = `🔔 *Visa Stamping Alert*\n\nপ্রিয় *${staff.name}*,\nআপনার এই পাসপোর্টগুলো ভিসা স্ট্যাম্পিংয়ের জন্য রেডি আছে। আগামী মঙ্গলবার ভিসা দেওয়া হবে ইনশাআল্লাহ।\n\n⚠️ কোনো ভিসা হোল্ড করতে হলে জানাবেন। স্ট্যাম্পিং এর পরে পেমেন্ট তুলতে না পারলে সম্পূর্ণ দায়ভার আপনার। দয়া করে প্যাসেঞ্জারদের সাথে কনফার্ম করুন।\n\n🏢 AL ISLAH INT. (RL-1628)`;

                            const formData = new URLSearchParams();
                            formData.append('token', 'j4wmrhbthtv5m0w5');
                            formData.append('to', '+88' + staff.phone.replace(/\D/g, '').slice(-11));
                            formData.append('image', imageUrl);
                            formData.append('caption', caption);

                            await fetch('https://api.ultramsg.com/instance165313/messages/image', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                                body: formData
                            });
                            sentCount++;
                        }
                    }
                }
            }

            if(sentCount > 0) {
                toast.success(`সফলভাবে ${sentCount} জন স্টাফকে মেসেজ পাঠানো হয়েছে!`, { id: toastId });
            } else {
                toast.error("স্টাফদের কোনো ফোন নাম্বার পাওয়া যায়নি বা ছবি তৈরি করা যায়নি!", { id: toastId });
            }

        } catch (error) {
            console.error(error);
            toast.error("Failed to send Staff WhatsApp Reminder!", { id: toastId });
        } finally {
            setIsSendingWA(false);
        }
    };

    const filteredApplyPassports = useMemo(() => {
        let result = passports.filter(p => p.visa_submission_status !== 'ISSUE VISA' && p.is_pp_received === false && p.is_delivered !== true && p.status !== 'Delivered');
        if (deferredSearchPp) result = result.filter(p => p.passport_no.toLowerCase().includes(deferredSearchPp.toLowerCase()) || p.name.toLowerCase().includes(deferredSearchPp.toLowerCase()));
        if (filterOffice !== 'ALL') result = result.filter(p => p.processing_office === filterOffice || (filterOffice === 'THAWABET' && p.processing_office === 'REZA VAI'));
        if (filterStatus === 'IMPORTANT') return result.filter(p => p.is_important === true);
        if (filterStatus !== 'ALL') result = result.filter(p => p.visa_submission_status === filterStatus);
        return result.sort((a, b) => a.id - b.id);
    }, [passports, deferredSearchPp, filterStatus, filterOffice]);

    const issuedPassports = useMemo(() => {
        let result = passports.filter(p => p.visa_submission_status === 'ISSUE VISA' && p.is_pp_received === false && p.is_delivered !== true && p.status !== 'Delivered');
        if (deferredSearchPp) result = result.filter(p => p.passport_no.toLowerCase().includes(deferredSearchPp.toLowerCase()) || p.name.toLowerCase().includes(deferredSearchPp.toLowerCase()));
        if (filterOffice !== 'ALL') result = result.filter(p => p.processing_office === filterOffice || (filterOffice === 'THAWABET' && p.processing_office === 'REZA VAI'));
        
        return result.sort((a, b) => {
            const dateA = a.visa_issued_date ? new Date(a.visa_issued_date).getTime() : 0;
            const dateB = b.visa_issued_date ? new Date(b.visa_issued_date).getTime() : 0;
            return dateB - dateA; 
        });
    }, [passports, deferredSearchPp, filterOffice]);

    const iqamaPassports = useMemo(() => {
        let result = passports.filter(p => {
            const isDelivered = p.is_delivered === true || p.status === 'Delivered';
            if (!isDelivered) return false;

            const iqamaVal = (p.iqama_no || '').trim();
            const hasIqama = iqamaVal !== '' && iqamaVal !== 'null';

            return !hasIqama;
        });

        if (deferredSearchPp) {
            const term = deferredSearchPp.toLowerCase();
            result = result.filter(p => 
                (p.passport_no && p.passport_no.toLowerCase().includes(term)) || 
                (p.name && p.name.toLowerCase().includes(term))
            );
        }

        if (filterOffice !== 'ALL') {
            result = result.filter(p => {
                const off = (p.processing_office || '').toUpperCase();
                if (filterOffice === 'THAWABET') {
                    return off.includes('THAWABET') || off.includes('REZA');
                }
                return off.includes(filterOffice.toUpperCase());
            });
        }
        
        return result.sort((a, b) => {
            const dateA = a.flight_date ? new Date(a.flight_date).getTime() : 0;
            const dateB = b.flight_date ? new Date(b.flight_date).getTime() : 0;
            return dateA - dateB; 
        });
    }, [passports, deferredSearchPp, filterOffice]);

    return {
        states: { passports, currentUser, loading, searchPp, deferredSearchPp, isAdding, isDownloading, isSendingWA, filterOffice, filterStatus, reportRef, activeTab, filteredApplyPassports, issuedPassports, iqamaPassports },
        setters: { setSearchPp, setIsAdding, setFilterOffice, setFilterStatus, setActiveTab },
        handlers: { handleAddPassport, handleAddIqamaPassport, handleInlineUpdate, handleSaveIqamaWithWA, handleReceivePP, handleImportantToggle, handleRemoveFromExcel, handleDownloadPNG, handleSendIqamaReminder, handleSendManpowerReminder, handleSendApplyReminder, handleSendApplyStaffReminder }
    };
}