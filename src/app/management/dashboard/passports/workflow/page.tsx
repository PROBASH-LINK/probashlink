// ফাইল পাথ: src/app/management/dashboard/passports/workflow/page.tsx
"use client";

import { useState, useEffect, useCallback, useMemo, useDeferredValue, useRef } from "react";
import dynamic from "next/dynamic";
import { supabase } from "@/lib/supabase";
import { Search, Loader2, RefreshCw, CheckCircle, Clock, AlertCircle, CheckCircle2, MessageCircle, Download } from "lucide-react";
import toast, { Toaster } from "react-hot-toast";
import Swal from "sweetalert2";
import { useCountry } from "@/context/CountryContext"; 

const WorkflowModal = dynamic(() => import('./WorkflowModal'), { ssr: false });

const ITEMS_PER_PAGE = 21; 

const toBnNum = (num: number | string) => {
    const bnDigits =['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
    return num.toString().replace(/\d/g, (d) => bnDigits[parseInt(d)]);
};

const workflowColumns = [
  { key: "medical_status", label: "Medical", options: ["FIT", "UNFIT", "IN-PROGRESS", "UNDER REVIEW"] }, 
  { key: "takamol_ticket_status", label: "Takamol Ticket", options: ["LOAD-UNLOAD WORKER", "WAREHOUSE WORKER", "TRANSPORT CAR WORKER", "PACKAGING WORKER"] },
  { key: "takamol_status", label: "Takamol", options: ["LOAD-UNLOAD WORKER", "WAREHOUSE WORKER", "TRANSPORT CAR WORKER", "PACKAGING WORKER"] }, 
  { key: "tasheer_status", label: "Tasheer", options: ["MISSED", "DONE"] },
  { key: "police_status", label: "Police Clear", options: ["NO", "YES"] },
  { key: "fit_card_status", label: "Fit Card", options: ["NOT UPDATE", "UPDATED"] },
  { key: "visa_status", label: "Visa", options: ["DONE"] },
  { key: "bmet_training_status", label: "Training & Finger", options: ["DONE"] }, 
  { key: "bmet_status", label: "Manpower", options: ["COMPLETE"] }, 
  { key: "ticket_status", label: "Ticket", options: ["BOOKING", "ISSUE"] },
];

const getStatusStyles = (status: string) => {
  if (!status || status === "Pending") return { bg: "bg-gray-100", border: "border-gray-200", text: "text-gray-500", icon: <Clock size={14} className="opacity-50" /> };
  const s = status.toUpperCase();
  if (s.startsWith("SCHEDULED|")) return { bg: "bg-blue-100", border: "border-blue-300", text: "text-blue-800", icon: <Clock size={14} className="animate-pulse" /> };
  if (s.startsWith("PASSED") || s.startsWith("DONE") || s.startsWith("COMPLETED") || ["FIT", "YES", "UPDATED", "COMPLETE", "ISSUE", "LOAD-UNLOAD WORKER", "WAREHOUSE WORKER", "TRANSPORT CAR WORKER", "PACKAGING WORKER"].includes(s)) {
      return { bg: "bg-green-100", border: "border-green-300", text: "text-green-800", icon: <CheckCircle size={14} /> };
  }
  if (["UNFIT", "FAILED", "MISSED", "NO", "NOT UPDATE"].includes(s)) {
      return { bg: "bg-red-100", border: "border-red-300", text: "text-red-700", icon: <AlertCircle size={14} /> };
  }
  if (["BOOKING", "PROCESSING", "IN-PROGRESS", "UNDER REVIEW"].includes(s)) {
      return { bg: "bg-yellow-100", border: "border-yellow-300", text: "text-yellow-800", icon: <RefreshCw size={14} className="animate-spin-slow" /> };
  }
  return { bg: "bg-gray-100", border: "border-gray-300", text: "text-black", icon: <span className="text-[10px]">●</span> };
};

const formatDisplayStatus = (status: string) => {
    if (status?.startsWith("SCHEDULED|")) return "SCHEDULED";
    if (status?.startsWith("DONE|")) return "DONE"; 
    if (status?.startsWith("COMPLETED|")) return "COMPLETED"; 
    return status || "PENDING";
};

// 🚀 ম্যানেজারদের হোয়াটসঅ্যাপ নাম্বার
const MANAGER_PHONES: Record<string, string> = {
    "SHAWON": "+8801313384227",
    "SUBHAN": "+966546326248",
    "SANY": "+966545267691"
};

const sendUltraMsgText = async (phone: string, text: string) => {
    try {
        const formData = new URLSearchParams();
        formData.append('token', 'j4wmrhbthtv5m0w5');
        formData.append('to', phone);
        formData.append('body', text);
        await fetch('https://api.ultramsg.com/instance165313/messages/chat', { method: 'POST', body: formData });
    } catch(e) {}
};

export default function PassportWorkflowPage() {
  const { selectedCountry } = useCountry(); 

  const [currentUser, setCurrentUser] = useState<any>(null); 
  const [passports, setPassports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [searchTerm, setSearchTerm] = useState("");
  const deferredSearchTerm = useDeferredValue(searchTerm);
  
  const [selectedStaff, setSelectedStaff] = useState(""); 
  const [staffList, setStaffList] = useState<string[]>([]);
  
  const [issuedFilter, setIssuedFilter] = useState("ALL_PASSPORT");
  const [assignedFilter, setAssignedFilter] = useState("ALL"); 
  const [ksaStatusFilter, setKsaStatusFilter] = useState("ALL_STATUS"); 
  
  const [page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [canEdit, setCanEdit] = useState(false);

  const [modalConfig, setModalConfig] = useState({ isOpen: false, passport: null as any, editingField: "", currentStatus: "" });
  
  const [waModalConfig, setWaModalConfig] = useState<{isOpen: boolean, item: any}>({isOpen: false, item: null});
  const [waTemplate, setWaTemplate] = useState<'visa_ready' | 'payment_warning' | 'visa_expiry_warning'>('visa_ready');

  const [isDownloading, setIsDownloading] = useState(false);
  const reportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const user = JSON.parse(localStorage.getItem("currentUser") || "{}");
    setCurrentUser(user);
    if (user.role === "Admin" || user.role === "HR" || user.username === "Mehedi" || user.name === "Mehedi") setCanEdit(true);
    if (user.role === "Admin" || user.role === "HR") supabase.from('staff_list').select('name').then(({data}) => { if(data) setStaffList(data.map(s => s.name)); });
  },[]);

  // =======================================================
  // 🚀 MEGA AUTOMATION ENGINE (Runs in Background)
  // =======================================================
  useEffect(() => {
      const runAutomations = async () => {
          const now = new Date();
          const todayStr = now.toISOString().split('T')[0];

          // ---------------------------------------------------------
          // ⏰ 1. DAILY 10:00 AM ALERTS (Visa Due/Expire & In Room)
          // ---------------------------------------------------------
          if (now.getHours() === 10) { 
              const lastSent = localStorage.getItem('daily_alerts_10am');
              
              if (lastSent !== todayStr && passports.length > 0) {
                  localStorage.setItem('daily_alerts_10am', todayStr); // Lock for today
                  
                  // Fetch all staff phones efficiently
                  const { data: staffData } = await supabase.from('staff_list').select('name, phone');
                  const staffPhoneMap: any = {};
                  if (staffData) staffData.forEach(s => staffPhoneMap[s.name] = s.phone);
                  
                  const inroomTracking = JSON.parse(localStorage.getItem('inroom_tracking') || '{}');

                  for (const p of passports) {
                      // ➡️ A. Visa Alerts to Staff
                      if (p.visa_status === 'DONE' && p.status !== 'Delivered' && p.visa_issued_date) {
                          const paidAmount = (p.amount || 0) - (p.due || 0);
                          const daysPassed = Math.floor(Math.abs(Date.now() - new Date(p.visa_issued_date).getTime()) / (1000 * 60 * 60 * 24));
                          
                          let staffPhone = staffPhoneMap[p.staff];
                          if (staffPhone) {
                              if (staffPhone.startsWith("01")) staffPhone = "+88" + staffPhone;
                              else if (!staffPhone.startsWith("+")) staffPhone = "+" + staffPhone;

                              if (daysPassed >= 75) {
                                  // 🚨 Expiry Message
                                  const msg = `🚨 *জরুরী নোটিশ (ভিসা মেয়াদ শেষ হওয়ার পথে):*\n\nHello ${p.staff}, আপনার ক্যান্ডিডেট *${p.name}* (PP: ${p.passport_no})-এর ভিসা (${selectedCountry}) স্ট্যাম্পিং হওয়ার ইতিমধ্যে *${toBnNum(daysPassed)} দিন* পার হয়ে গেছে।\n\nভিসার মেয়াদ আর মাত্র কয়েক দিন আছে। দয়া করে দ্রুত এই ক্যান্ডিডেটের ফ্লাইট দেওয়ার ব্যবস্থা করুন।\n\n⚠️ *সতর্কতা:* অন্যথায় ভিসা এক্সপায়ার হয়ে যেতে পারে। ভিসা এক্সপায়ার হলে কর্তৃপক্ষ এর জন্য কোনোভাবেই দায়ী থাকবে পুনরায় ভিসা প্রসেসিং চার্জ প্রযোজ্য হবে।\n\n- *AL ISLAH INT. RL-1628*`;
                                  await sendUltraMsgText(staffPhone, msg);
                              } else if (daysPassed >= 3 && paidAmount < 50000) {
                                  // ⚠️ Payment Due Message
                                  const msg = `⚠️ জরুরী নোটিশ:\nHello ${p.staff}, আপনার ক্যান্ডিডেট ${p.name} (PP: ${p.passport_no})-এর ভিসা (${selectedCountry}) স্ট্যাম্পিং হওয়ার ${toBnNum(daysPassed)} দিন পার হয়ে গেছে। পেমেন্ট হয়েছে মাত্র ${toBnNum(paidAmount)} ৳。\nদয়া করে দ্রুত ক্যান্ডিডেটের পেমেন্ট জমা করার ব্যবস্থা করুন。\n•  AL ISLAH INT. RL-1628`;
                                  await sendUltraMsgText(staffPhone, msg);
                              }
                          }
                      }

                      // ➡️ B. In Room Alerts to Manager
                      const currentKsaStatus = p.ksa_status || 'In Room';
                      if (currentKsaStatus === 'In Room' && p.ksa_status_note) {
                          const assignedTime = inroomTracking[p.id];
                          if (assignedTime) {
                              const daysInRoom = Math.floor((Date.now() - assignedTime) / (1000 * 60 * 60 * 24));
                              if (daysInRoom >= 3) {
                                  const mngPhone = MANAGER_PHONES[p.ksa_status_note];
                                  if (mngPhone) {
                                      const msg = `⚠️ *কাজের আপডেট (জরুরী রিমাইন্ডার)*\n\n👤 যাত্রীর নাম: *${p.name}*\n🛂 পাসপোর্ট নং: *${p.passport_no}*\n💼 পেশা/ট্রেড: *${p.category || 'N/A'}*\n\n📌 এই যাত্রী *${daysInRoom} দিন* ধরে রুমে বসে আছেন।\nদয়া করে দ্রুত উনাকে কাজে দেওয়ার ব্যবস্থা করুন।`;
                                      await sendUltraMsgText(mngPhone, msg);
                                  }
                              }
                          }
                      }
                  }
              }
          }

          // ---------------------------------------------------------
          // ✈️ 2. FLIGHT + 12 HOURS ALERTS (Runs Anytime)
          // ---------------------------------------------------------
          const queueStr = localStorage.getItem('flight_ikama_queue');
          if (queueStr) {
              let queue = JSON.parse(queueStr);
              let updatedQueue = [...queue];
              let hasChanges = false;

              for (let i = 0; i < queue.length; i++) {
                  const item = queue[i];
                  const flightTime = new Date(item.flight_date).getTime();
                  if (now.getTime() >= flightTime + 43200000) { // 12 hours passed
                      try {
                          let visaFile = null; let folderPath = '';
                          const { data: rootFiles } = await supabase.storage.from('tickets').list('', { search: item.passport_no });
                          visaFile = rootFiles?.find((f:any) => f.name.toLowerCase().includes('visa') && f.name.includes(item.passport_no));
                          
                          if (!visaFile) {
                              const { data: passFiles } = await supabase.storage.from('tickets').list('passports', { search: item.passport_no });
                              visaFile = passFiles?.find((f:any) => f.name.toLowerCase().includes('visa') && f.name.includes(item.passport_no));
                              if (visaFile) folderPath = 'passports/';
                          }
                          
                          if (visaFile) {
                              const { data: urlData } = supabase.storage.from('tickets').getPublicUrl(folderPath + visaFile.name);
                              const msg = `✈️ *ফ্লাইট সম্পন্ন!*\n\n👤 নাম: ${item.name}\n🛂 পাসপোর্ট নং: ${item.passport_no}\n\n📌 এই পাসপোর্টটির ফ্লাইট সফলভাবে সম্পন্ন হয়েছে। দয়া করে ইকামার জন্য সাবমিট করুন।`;
                              
                              const formData = new URLSearchParams();
                              formData.append('token', 'j4wmrhbthtv5m0w5'); 
                              formData.append('to', '+8801979492515');
                              formData.append('document', urlData.publicUrl); 
                              const safeName = item.name ? item.name.replace(/[^a-zA-Z0-9]/g, '_') : 'Client';
                              formData.append('filename', `${safeName}_Visa.pdf`);
                              formData.append('caption', msg);
                              
                              await fetch('https://api.ultramsg.com/instance165313/messages/document', { method: 'POST', body: formData });
                          }
                      } catch (err) {}
                      updatedQueue = updatedQueue.filter((q: any) => q.passport_no !== item.passport_no);
                      hasChanges = true;
                  }
              }
              if (hasChanges) localStorage.setItem('flight_ikama_queue', JSON.stringify(updatedQueue));
          }
      };

      const intervalId = setInterval(runAutomations, 60000); // Check every 1 minute
      runAutomations(); // Run immediately on mount
      return () => clearInterval(intervalId);
  }, [passports, selectedCountry]);

  const fetchWorkflows = useCallback(async () => {
    setLoading(true);
    const user = JSON.parse(localStorage.getItem("currentUser") || "{}");
    const fetchLimit = (issuedFilter === "ALL_PASSPORT" && assignedFilter === "ALL" && ksaStatusFilter === "ALL_STATUS" && !deferredSearchTerm) ? ITEMS_PER_PAGE : 500;
    const from = page * fetchLimit;
    const to = from + fetchLimit - 1;

    let query = supabase
      .from('passport_list')
      .select('id, name, passport_no, staff, category, amount, due, status, visa_issued_date, medical_status, takamol_ticket_status, takamol_status, police_status, visa_status, bmet_training_status, bmet_status, ticket_status, tasheer_status, fit_card_status, flight_date, mobile, ksa_status_note, ksa_status', { count: 'estimated' })
      .eq('country', selectedCountry); 

    if (user.role !== "Admin" && user.role !== "HR") query = query.eq('staff', user.name);
    else if (selectedStaff) query = query.eq('staff', selectedStaff);

    const { data, count, error } = await query.order('id', { ascending: false }).range(from, to);

    if (!error && data) {
      const now = new Date();
      let processedData = data.filter(item => item.ksa_status !== 'Kafela Done' && item.ksa_status !== 'Settlement').map((item) => {
          let updatedItem = { ...item };
          let dbUpdates: any = {};
          ['tasheer_status', 'takamol_ticket_status'].forEach(key => { 
              if (item[key] && item[key].startsWith("SCHEDULED|")) {
                  const scheduledTime = new Date(item[key].split("|")[1]);
                  if (now >= scheduledTime) {
                      const finalStat = key === 'takamol_ticket_status' ? "COMPLETED" : "DONE";
                      updatedItem[key] = finalStat; dbUpdates[key] = finalStat;
                  }
              }
          });
          if (Object.keys(dbUpdates).length > 0) supabase.from('passport_list').update(dbUpdates).eq('id', item.id).then();
          return updatedItem;
      });

      setPassports(processedData);
      setTotalCount((issuedFilter === "ALL_PASSPORT" && assignedFilter === "ALL" && ksaStatusFilter === "ALL_STATUS" && !deferredSearchTerm) ? (count || 0) : processedData.length);
    }
    setLoading(false);
  }, [page, selectedCountry, selectedStaff, issuedFilter, assignedFilter, ksaStatusFilter, deferredSearchTerm]); 

  useEffect(() => {
    const timer = setTimeout(() => fetchWorkflows(), 400);
    return () => clearTimeout(timer);
  }, [fetchWorkflows]); 

  const handleUpdateOptimistic = (id: number, field: string, value: string) => {
      setPassports(prev => prev.map(p => {
          if (p.id === id) {
              if(field === 'tasheer_status' && (value.startsWith('SCHEDULED|') || value.startsWith('DONE|'))) return { ...p, tasheer_status: value };
              if(field === 'takamol_ticket_status' && (value.startsWith('SCHEDULED|') || value.startsWith('DONE|') || value.startsWith('COMPLETED|') || value === 'COMPLETED')) return { ...p, takamol_ticket_status: value };
              return { ...p, [field]: value };
          }
          return p;
      }));
  };

  const handleQuickStatusUpdate = async (id: number, val: string) => {
      setPassports(prev => prev.map(p => p.id === id ? { ...p, ksa_status: val } : p));
      const { error } = await supabase.from('passport_list').update({ ksa_status: val }).eq('id', id);
      if (error) {
          toast.error("Failed to update status!");
          fetchWorkflows(); 
      } else {
          if (val === 'Kafela Done' || val === 'Settlement') {
              toast.success(`${val} সিলেক্ট করায় লিস্ট থেকে হাইড হয়ে গেছে!`);
          } else {
              toast.success("Status Updated!");
          }
          
          const tracking = JSON.parse(localStorage.getItem('inroom_tracking') || '{}');
          if (val === 'In Room') tracking[id] = Date.now();
          else delete tracking[id];
          localStorage.setItem('inroom_tracking', JSON.stringify(tracking));
      }
  };

  const executeWaMessage = async () => {
    const item = waModalConfig.item;
    const toastId = toast.loading('মেসেজ পাঠানো হচ্ছে...');
    setWaModalConfig({ isOpen: false, item: null });

    try {
        const { data: staffData } = await supabase.from('staff_list').select('phone').eq('name', item.staff).single();
        let staffPhone = staffData?.phone || "";
        if (staffPhone.startsWith("01")) staffPhone = "88" + staffPhone;

        if (staffPhone) {
            let message = "";
            const paidAmount = (item.amount || 0) - (item.due || 0);
            let daysPassed = 0;
            if (item.visa_issued_date) {
                daysPassed = Math.floor(Math.abs(Date.now() - new Date(item.visa_issued_date).getTime()) / (1000 * 60 * 60 * 24));
            }

            if (waTemplate === 'payment_warning') message = `⚠️ জরুরী নোটিশ:\nHello ${item.staff}, আপনার ক্যান্ডিডেট ${item.name} (PP: ${item.passport_no})-এর ভিসা (${selectedCountry}) স্ট্যাম্পিং হওয়ার ${toBnNum(daysPassed)} দিন পার হয়ে গেছে। পেমেন্ট হয়েছে মাত্র ${toBnNum(paidAmount)} ৳。\nদয়া করে দ্রুত ক্যান্ডিডেটের পেমেন্ট জমা করার ব্যবস্থা করুন。\n•⁠  ⁠AL ISLAH INT. RL-1628`;
            else if (waTemplate === 'visa_expiry_warning') message = `🚨 *জরুরী নোটিশ (ভিসা মেয়াদ শেষ হওয়ার পথে):*\n\nHello ${item.staff}, আপনার ক্যান্ডিডেট *${item.name}* (PP: ${item.passport_no})-এর ভিসা (${selectedCountry}) স্ট্যাম্পিং হওয়ার ইতিমধ্যে *${toBnNum(daysPassed)} দিন* পার হয়ে গেছে।\n\nভিসার মেয়াদ আর মাত্র কয়েক দিন আছে। দয়া করে দ্রুত এই ক্যান্ডিডেটের ফ্লাইট দেওয়ার ব্যবস্থা করুন।\n\n⚠️ *সতর্কতা:* অন্যথায় ভিসা এক্সপায়ার হয়ে যেতে পারে। ভিসা এক্সপায়ার হলে কর্তৃপক্ষ এর জন্য কোনোভাবেই দায়ী থাকবে পুনরায় ভিসা প্রসেসিং চার্জ প্রযোজ্য হবে।\n\n- *AL ISLAH INT. RL-1628*`;
            else if (waTemplate === 'visa_ready') message = `Hello ${item.staff}, আপনার ক্যান্ডিডেট *${item.name}* (PP: ${item.passport_no})-এর *${item.category}* ভিসা (${selectedCountry}) স্ট্যাম্পিং সম্পন্ন হয়েছে। ✅ দয়া করে ভিসার পেমেন্ট সংগ্রহ করুন। - *AL ISLAH INT. RL-1628*`;

            await fetch('/api/send-whatsapp', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ phone: staffPhone, message: message, target: 'staff' })
            });
            toast.success('সফলভাবে স্টাফকে মেসেজ পাঠানো হয়েছে!', { id: toastId });
        } else { toast.error('স্টাফের ফোন নাম্বার পাওয়া যায়নি!', { id: toastId }); }
    } catch (err) { toast.error('মেসেজ পাঠাতে সমস্যা হয়েছে!', { id: toastId }); }
  };

  const handleDelivered = async (id: number, name: string, passport_no: string) => {
    const result = await Swal.fire({
        title: 'পাসপোর্ট ডেলিভারি?', text: `${name} এর পাসপোর্ট কি ডেলিভারি করা হয়েছে?`, icon: 'info',
        showCancelButton: true, confirmButtonColor: '#10b981', confirmButtonText: 'হ্যাঁ, ডেলিভারি সম্পন্ন', cancelButtonText: 'বাতিল'
    });
    
    if(result.isConfirmed){
        await supabase.from('passport_list').update({ status: 'Delivered' }).eq('id', id);
        toast.success("ডেলিভারি সম্পন্ন!");
        setPassports(prev => prev.map(p => p.id === id ? { ...p, status: 'Delivered' } : p));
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
        link.download = `Workflow_Report_${selectedCountry}_${Date.now()}.png`;
        link.click();
        toast.success("সফলভাবে ডাউনলোড হয়েছে!", { id: toastId });
    } catch (error) { toast.error("ডাউনলোড ফেইল হয়েছে!", { id: toastId }); } 
    finally { setIsDownloading(false); }
  };

  // ⚡ Filtering Logic
  const displayPassports = useMemo(() => {
      let filtered = passports;
      
      if (deferredSearchTerm) {
          const lowerSearch = deferredSearchTerm.toLowerCase();
          filtered = filtered.filter(p => p.name.toLowerCase().includes(lowerSearch) || p.passport_no.toLowerCase().includes(lowerSearch));
      }

      if (assignedFilter !== 'ALL') {
          filtered = filtered.filter(item => item.ksa_status_note === assignedFilter);
      }

      if (ksaStatusFilter !== 'ALL_STATUS') {
          filtered = filtered.filter(item => (item.ksa_status || 'In Room') === ksaStatusFilter);
      }

      if (issuedFilter !== 'ALL_PASSPORT') {
          const now = Date.now();
          filtered = filtered.filter(item => {
              const isVisaDone = item.visa_status === 'DONE';
              if (issuedFilter === 'ALL_VISAS') return isVisaDone && item.status !== 'Delivered';
              
              const paid = (item.amount || 0) - (item.due || 0);
              let daysPassed = 0;
              if (item.visa_issued_date) daysPassed = Math.floor(Math.abs(now - new Date(item.visa_issued_date).getTime()) / (1000 * 60 * 60 * 24));
              
              if (issuedFilter === 'DUE') return isVisaDone && item.status !== 'Delivered' && paid < 50000;
              if (issuedFilter === 'EXPIRE') return isVisaDone && item.status !== 'Delivered' && daysPassed >= 75;
              if (issuedFilter === 'COMPLETE') return item.status === 'Delivered';
              
              return true;
          });
      }

      return filtered;
  }, [passports, issuedFilter, assignedFilter, ksaStatusFilter, deferredSearchTerm]);

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-20 font-sans text-black tracking-wide">
      <Toaster position="top-center" />
      
      {/* === HEADER === */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-30 px-6 py-5">
        <div className="max-w-[1400px] mx-auto flex flex-col lg:flex-row justify-between items-start lg:items-center gap-5">
          <div>
            <p className="text-blue-600 text-[10px] uppercase font-black tracking-widest leading-none mb-1.5 flex items-center gap-1">
                <RefreshCw size={12}/> Workflow Tracker
            </p>
            <h1 className="text-2xl md:text-3xl font-black text-black tracking-tight">Passport Processing <span className="text-blue-600 text-xl">({selectedCountry})</span></h1>
          </div>
          
          <div className="w-full lg:w-auto flex flex-col sm:flex-row flex-wrap gap-3">
              <select 
                  value={issuedFilter}
                  onChange={(e) => {setIssuedFilter(e.target.value); setPage(0);}}
                  className="w-full sm:w-auto px-4 py-3 bg-white border border-gray-300 rounded-xl text-sm outline-none focus:ring-2 focus:ring-black transition-all shadow-sm font-bold text-gray-700 cursor-pointer"
              >
                  <option value="ALL_PASSPORT">📋 All Passports</option>
                  <option value="ALL_VISAS">✈️ All Visas</option>
                  <option value="DUE">⚠️ Due Visas (Payment &lt; 50k)</option>
                  <option value="EXPIRE">🚨 Expire Visas (&gt; 75 Days)</option>
                  <option value="COMPLETE">✅ Complete (Delivered)</option>
              </select>

              <select 
                  value={assignedFilter}
                  onChange={(e) => {setAssignedFilter(e.target.value); setPage(0);}}
                  className="w-full sm:w-auto px-4 py-3 bg-white border border-gray-300 rounded-xl text-sm outline-none focus:ring-2 focus:ring-black transition-all shadow-sm font-bold text-gray-700 cursor-pointer"
              >
                  <option value="ALL">👤 All Assigned</option>
                  <option value="SUBHAN">SUBHAN</option>
                  <option value="SANY">SANY</option>
                  <option value="SAWON">SAWON</option>
              </select>

              <select 
                  value={ksaStatusFilter}
                  onChange={(e) => {setKsaStatusFilter(e.target.value); setPage(0);}}
                  className="w-full sm:w-auto px-4 py-3 bg-white border border-gray-300 rounded-xl text-sm outline-none focus:ring-2 focus:ring-black transition-all shadow-sm font-bold text-gray-700 cursor-pointer"
              >
                  <option value="ALL_STATUS">🌍 All Status</option>
                  <option value="In Room">🏨 In Room</option>
                  <option value="In Work">👷 In Work</option>
              </select>

              <div className="relative w-full sm:w-64">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" size={18} />
                  <input 
                    type="text" 
                    value={searchTerm}
                    onChange={(e) => {setSearchTerm(e.target.value); setPage(0);}}
                    placeholder="Search passports..." 
                    className="w-full border border-gray-300 bg-gray-100 pl-12 pr-4 py-3 rounded-xl text-sm outline-none focus:ring-2 focus:ring-black focus:bg-white transition-all shadow-sm font-bold text-black" 
                  />
              </div>

              <button 
                  onClick={handleDownloadPNG} disabled={isDownloading || displayPassports.length === 0}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-3 rounded-xl text-sm font-bold shadow-md transition flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0"
              >
                  {isDownloading ? <Loader2 size={16} className="animate-spin"/> : <Download size={16}/>} Download PNG
              </button>
          </div>
        </div>
      </div>

      {/* === MAIN CONTENT === */}
      <div className="max-w-[1400px] mx-auto w-full px-4 mt-8">
        {loading && passports.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-black">
              <Loader2 className="animate-spin mb-3 text-blue-600" size={40} />
          </div>
        ) : (
          <>
            {displayPassports.length === 0 ? (
                <div className="text-center py-20 bg-white rounded-3xl border border-gray-200 shadow-sm">
                    <p className="text-gray-400 font-black tracking-widest uppercase">No data found in this filter.</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {displayPassports.map((item) => {
                      const completedCount = workflowColumns.filter(c => {
                          const val = item[c.key]?.toUpperCase() || "";
                          return val.startsWith("PASSED") || val.startsWith("DONE") || val.startsWith("COMPLETED") || ["FIT", "YES", "UPDATED", "COMPLETE", "ISSUE", "LOAD-UNLOAD WORKER", "WAREHOUSE WORKER", "TRANSPORT CAR WORKER", "PACKAGING WORKER"].includes(val);
                      }).length;
                      const progressPercentage = (completedCount / workflowColumns.length) * 100;
                      const isFullyCompleted = progressPercentage === 100;

                      const paidAmount = (item.amount || 0) - (item.due || 0);
                      let daysPassed = 0;
                      if (item.visa_issued_date) {
                          daysPassed = Math.floor(Math.abs(Date.now() - new Date(item.visa_issued_date).getTime()) / (1000 * 60 * 60 * 24));
                      }
                      const showWarning = item.visa_status === 'DONE' && item.status !== 'Delivered' && daysPassed >= 3 && paidAmount < 50000;
                      const isExpiringSoon = item.visa_status === 'DONE' && item.status !== 'Delivered' && daysPassed >= 75;

                      return (
                      <div key={item.id} className={`bg-white rounded-2xl shadow-sm border overflow-hidden hover:shadow-lg transition-shadow duration-300 relative ${isExpiringSoon ? 'border-red-400' : showWarning ? 'border-orange-400' : isFullyCompleted ? 'border-green-400' : 'border-gray-200'}`}>
                        
                        {isFullyCompleted && (
                            <div className="absolute top-3 right-3 bg-green-600 text-white text-[9px] px-2 py-1 rounded-md font-black uppercase shadow-md z-20 flex items-center gap-1">
                                <CheckCircle size={10}/> 100% Done
                            </div>
                        )}

                        <div className="p-5 border-b border-gray-200 bg-gray-50">
                            <h3 className="font-black text-black text-lg uppercase tracking-tight">{item.name}</h3>
                            <div className="flex justify-between items-end mt-1">
                                <div>
                                    <p className="text-blue-700 font-mono font-bold text-sm tracking-widest">🛂 {item.passport_no}</p>
                                    <p className="text-[10px] font-bold text-gray-500 uppercase mt-1 border-t border-gray-100 pt-1 flex items-center flex-wrap gap-x-2 gap-y-1">
                                        <span>Staff: <span className="text-gray-700">{item.staff}</span></span>
                                        {item.ksa_status_note && (
                                            <span className="border-l border-gray-300 pl-2">Assign: <span className="text-indigo-600">{item.ksa_status_note}</span></span>
                                        )}
                                    </p>
                                    
                                    {item.ksa_status_note && (
                                        <div className="mt-2 flex items-center gap-1.5">
                                            <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Status:</span>
                                            <select 
                                                value={item.ksa_status || "In Room"}
                                                onChange={(e) => handleQuickStatusUpdate(item.id, e.target.value)}
                                                className={`text-[9px] font-black uppercase border rounded px-1.5 py-0.5 outline-none cursor-pointer transition shadow-sm ${
                                                    item.ksa_status === 'In Work' ? 'bg-blue-100 text-blue-700 border-blue-200' :
                                                    'bg-gray-200 text-gray-600 border-gray-300'
                                                }`}
                                            >
                                                <option value="In Room">In Room</option>
                                                <option value="In Work">In Work</option>
                                                <option value="Kafela Done">Kafela Done</option>
                                                <option value="Settlement">Settlement</option>
                                            </select>
                                        </div>
                                    )}
                                </div>
                                <div className="text-right border-l border-gray-200 pl-3 flex flex-col justify-center">
                                    {item.visa_issued_date && item.visa_status === 'DONE' && item.status !== 'Delivered' && (
                                        <p className="text-[10px] font-black text-indigo-600 uppercase tracking-widest mb-1.5">📅 Passed: {daysPassed} Days</p>
                                    )}
                                    <p className="text-[10px] font-black text-emerald-600 uppercase tracking-widest">💰 Paid: {paidAmount} ৳</p>
                                    <p className={`text-[10px] font-black uppercase tracking-widest mt-0.5 ${item.due > 0 ? 'text-red-500' : 'text-gray-400'}`}>Due: {item.due} ৳</p>
                                </div>
                            </div>
                        </div>

                        <div className="h-1.5 w-full bg-gray-200">
                            <div className={`h-full transition-all duration-500 ${isFullyCompleted ? 'bg-green-500' : 'bg-blue-500'}`} style={{ width: `${progressPercentage}%` }}></div>
                        </div>

                        <div className="p-5 grid grid-cols-2 gap-3">
                          {workflowColumns.map((col, i) => {
                            let styles = getStatusStyles(item[col.key]);
                            
                            if (col.key === 'visa_status' && item.visa_status === 'DONE') {
                                if (isExpiringSoon) styles = { bg: "bg-red-500", border: "border-red-600", text: "text-white", icon: <AlertCircle size={14} className="animate-pulse" /> };
                                else if (showWarning) styles = { bg: "bg-orange-500", border: "border-orange-600", text: "text-white", icon: <AlertCircle size={14} className="animate-pulse" /> };
                            }

                            const hasPermission = canEdit || col.key === 'bmet_training_status';

                            return (
                              <div key={i} className="flex flex-col gap-1.5 relative group">
                                <div className="flex justify-between items-center pr-1">
                                    <span className={`text-[10px] uppercase font-black tracking-wider pl-1 ${col.key === 'bmet_training_status' ? 'text-purple-600' : 'text-gray-500'}`}>{col.label}</span>
                                </div>
                                <button 
                                  onClick={() => hasPermission && setModalConfig({ isOpen: true, passport: item, editingField: col.key, currentStatus: item[col.key] })}
                                  disabled={!hasPermission}
                                  className={`w-full py-2.5 px-2 rounded-xl text-[10px] font-black uppercase transition-all border flex items-center justify-between ${styles.bg} ${styles.border} ${styles.text} ${hasPermission ? 'hover:brightness-95 active:scale-95 cursor-pointer hover:border-black' : 'cursor-not-allowed opacity-70 grayscale-[30%]'}`}
                                >
                                  <span className="truncate pr-1">{formatDisplayStatus(item[col.key])}</span>
                                  {styles.icon}
                                </button>
                              </div>
                            )
                          })}
                        </div>

                        {item.visa_status === 'DONE' && (
                            <div className="px-5 pb-5 pt-0 flex gap-2">
                                <button
                                    onClick={() => setWaModalConfig({isOpen: true, item})}
                                    className="flex-1 bg-orange-50 hover:bg-orange-100 text-orange-600 border border-orange-200 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition flex justify-center items-center gap-1.5 shadow-sm active:scale-95"
                                >
                                    <MessageCircle size={14}/> Send Alert
                                </button>
                                {item.status !== 'Delivered' ? (
                                    <button
                                        onClick={() => handleDelivered(item.id, item.name, item.passport_no)}
                                        className="flex-1 bg-gray-800 hover:bg-black text-white py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition shadow-md flex justify-center items-center gap-1.5 active:scale-95"
                                    >
                                        <CheckCircle2 size={14}/> Delivered
                                    </button>
                                ) : (
                                    <div className="flex-1 bg-emerald-50 text-emerald-600 border border-emerald-200 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest flex justify-center items-center gap-1.5 shadow-sm">
                                        📦 Completed
                                    </div>
                                )}
                            </div>
                        )}

                      </div>
                    )})}
                </div>
            )}

            <div className="flex justify-between items-center bg-white p-5 rounded-2xl border border-gray-200 shadow-sm mt-8 mb-10">
                <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="px-6 py-2.5 bg-gray-100 border border-gray-300 rounded-xl text-sm font-black text-black disabled:opacity-40 hover:bg-gray-200 transition shadow-sm">
                    Previous
                </button>
                <div className="text-center">
                    <span className="text-sm font-black text-black block">Page {page + 1}</span>
                </div>
                <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount || issuedFilter !== 'ALL_PASSPORT' || assignedFilter !== 'ALL' || ksaStatusFilter !== 'ALL_STATUS' || searchTerm !== ''} onClick={() => setPage(p => p + 1)} className="px-8 py-2.5 bg-black text-white rounded-xl text-sm font-black disabled:opacity-40 hover:bg-gray-900 transition shadow-md">
                    Next
                </button>
            </div>
          </>
        )}
      </div>

      {modalConfig.isOpen && (
          <WorkflowModal 
              isOpen={modalConfig.isOpen}
              onClose={() => setModalConfig({...modalConfig, isOpen: false})}
              onSuccess={handleUpdateOptimistic}
              passport={modalConfig.passport}
              editingField={modalConfig.editingField}
              currentStatus={modalConfig.currentStatus}
              selectedCountry={selectedCountry}
              workflowColumns={workflowColumns}
          />
      )}

      {/* 🚀 WhatsApp Message Template Modal */}
      {waModalConfig.isOpen && waModalConfig.item && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm px-4">
              <div className="bg-white rounded-3xl w-full max-w-md p-6 shadow-2xl animate-in zoom-in-95">
                  <div className="flex justify-between items-center mb-4">
                      <h3 className="font-bold text-lg text-gray-800">💬 Select Message</h3>
                      <button onClick={() => setWaModalConfig({isOpen: false, item: null})} className="text-gray-400 hover:text-red-500 font-bold text-xl">✕</button>
                  </div>
                  
                  <p className="text-sm text-gray-500 mb-5">Send to <span className="font-bold text-blue-600">{waModalConfig.item.staff}</span> about <span className="font-bold text-gray-800">{waModalConfig.item.name}</span></p>

                  <div className="space-y-3 mb-6">
                      <label className={`block border p-4 rounded-2xl cursor-pointer transition ${waTemplate === 'visa_ready' ? 'border-green-500 bg-green-50 ring-2 ring-green-200' : 'hover:bg-gray-50'}`}>
                          <div className="flex items-center gap-3">
                              <input type="radio" checked={waTemplate === 'visa_ready'} onChange={() => setWaTemplate('visa_ready')} className="accent-green-600 w-4 h-4"/>
                              <span className="font-bold text-sm text-green-800">✅ Visa Ready Message</span>
                          </div>
                      </label>
                      <label className={`block border p-4 rounded-2xl cursor-pointer transition ${waTemplate === 'payment_warning' ? 'border-orange-500 bg-orange-50 ring-2 ring-orange-200' : 'hover:bg-gray-50'}`}>
                          <div className="flex items-center gap-3">
                              <input type="radio" checked={waTemplate === 'payment_warning'} onChange={() => setWaTemplate('payment_warning')} className="accent-orange-600 w-4 h-4"/>
                              <span className="font-bold text-sm text-orange-800">⚠️ Payment Warning</span>
                          </div>
                      </label>
                      <label className={`block border p-4 rounded-2xl cursor-pointer transition ${waTemplate === 'visa_expiry_warning' ? 'border-red-600 bg-red-50 ring-2 ring-red-200' : 'hover:bg-gray-50'}`}>
                          <div className="flex items-center gap-3">
                              <input type="radio" checked={waTemplate === 'visa_expiry_warning'} onChange={() => setWaTemplate('visa_expiry_warning')} className="accent-red-600 w-4 h-4"/>
                              <span className="font-black text-sm text-red-700">🚨 ভিসা মেয়াদের সতর্কবার্তা</span>
                          </div>
                      </label>
                  </div>
                  <button onClick={executeWaMessage} className="w-full py-4 bg-[#25D366] hover:bg-[#128C7E] text-white rounded-xl font-black uppercase tracking-wider shadow-lg active:scale-95 transition flex justify-center items-center gap-2">
                      Send to WhatsApp
                  </button>
              </div>
          </div>
      )}

      {/* 🚀 HIDDEN PRINTABLE REPORT TEMPLATE */}
      <div className="absolute left-[-9999px] top-0 pointer-events-none">
          <div ref={reportRef} className="w-[1100px] bg-white p-12 font-sans" style={{ width: '1100px', backgroundColor: '#ffffff' }}>
              <div className="text-center mb-8 border-b-4 border-blue-900 pb-6">
                  <h1 className="text-5xl font-black text-blue-900 uppercase tracking-wider">AL ISLAH INT.</h1>
                  <p className="text-xl font-bold text-gray-600 mt-2 tracking-widest uppercase">RL - 1628</p>
                  <h2 className="text-2xl font-bold text-gray-800 mt-4 bg-gray-100 inline-block px-6 py-2 rounded-xl border border-gray-200">
                      Workflow Status: <span className="text-blue-700">{issuedFilter}</span> ({selectedCountry})
                  </h2>
              </div>
              
              <table className="w-full border-collapse border-2 border-gray-400">
                  <thead>
                      <tr className="bg-gray-200 text-gray-900 text-sm uppercase tracking-wider">
                          <th className="border border-gray-400 p-4 text-center font-black">SL</th>
                          <th className="border border-gray-400 p-4 font-black">Candidate Name</th>
                          <th className="border border-gray-400 p-4 font-black">Passport No</th>
                          <th className="border border-gray-400 p-4 font-black">Assigned To</th>
                          <th className="border border-gray-400 p-4 font-black">KSA Status</th>
                          
                          {/* 🚀 New Dynamic Columns for Due and Expire */}
                          {issuedFilter === 'DUE' && <th className="border border-gray-400 p-4 font-black">Paid Amount</th>}
                          {issuedFilter === 'EXPIRE' && <th className="border border-gray-400 p-4 font-black">Days Left (Validity)</th>}
                          
                          <th className="border border-gray-400 p-4 font-black">Visa Status</th>
                      </tr>
                  </thead>
                  <tbody>
                      {displayPassports.map((item, index) => {
                          const paidAmount = (item.amount || 0) - (item.due || 0);
                          let daysPassed = 0;
                          if (item.visa_issued_date) {
                              daysPassed = Math.floor(Math.abs(Date.now() - new Date(item.visa_issued_date).getTime()) / (1000 * 60 * 60 * 24));
                          }
                          const daysLeft = 90 - daysPassed;

                          return (
                          <tr key={item.id} className={`text-base ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
                              <td className="border border-gray-300 p-4 text-center font-bold text-gray-600">{index + 1}</td>
                              <td className="border border-gray-300 p-4 font-black text-gray-800 uppercase">{item.name}</td>
                              <td className="border border-gray-300 p-4 font-mono font-bold text-blue-700">{item.passport_no}</td>
                              <td className="border border-gray-300 p-4 font-black text-indigo-800">
                                  {item.ksa_status_note ? `${item.ksa_status_note} [${item.ksa_status || "In Room"}]` : "-"}
                              </td>
                              
                              {/* 🚀 Dynamic Cells */}
                              {issuedFilter === 'DUE' && (
                                  <td className="border border-gray-300 p-4 font-black text-red-600">{paidAmount.toLocaleString()} ৳</td>
                              )}
                              {issuedFilter === 'EXPIRE' && (
                                  <td className="border border-gray-300 p-4 font-black text-red-600">
                                      {daysLeft > 0 ? `${daysLeft} দিন আছে` : 'Expired'}
                                  </td>
                              )}

                              <td className={`border border-gray-300 p-4 font-black ${item.visa_status === 'DONE' ? 'text-blue-700' : 'text-gray-800'}`}>
                                  {item.status || "Pending"}
                              </td>
                          </tr>
                      )})}
                  </tbody>
              </table>

              <div className="mt-10 flex justify-between items-center text-gray-500 font-bold border-t-2 border-gray-200 pt-6">
                  <p className="text-lg">Total Records: <span className="text-black font-black">{displayPassports.length}</span></p>
                  <div className="text-right">
                      <p>Date: {new Date().toLocaleDateString('en-GB')}</p>
                      <p className="text-xs font-semibold mt-1 uppercase tracking-widest text-gray-400">System Generated Report</p>
                  </div>
              </div>
          </div>
      </div>
    </div>
  );
}