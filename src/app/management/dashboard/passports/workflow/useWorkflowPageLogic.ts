import { useState, useEffect, useCallback, useMemo, useDeferredValue } from "react";
import { supabase } from "@/lib/supabase";
import toast from "react-hot-toast";
import Swal from "sweetalert2";
import { useCountry } from "@/context/CountryContext";

const ITEMS_PER_PAGE = 21;

const toBnNum = (num: number | string) => {
    const bnDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
    return num.toString().replace(/\d/g, (d) => bnDigits[parseInt(d)]);
};

export function useWorkflowPageLogic() {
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
  
  const [page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [canEdit, setCanEdit] = useState(false);

  const [modalConfig, setModalConfig] = useState({ isOpen: false, passport: null as any, editingField: "", currentStatus: "" });
  const [waModalConfig, setWaModalConfig] = useState<{isOpen: boolean, item: any}>({isOpen: false, item: null});
  const [waTemplate, setWaTemplate] = useState<'visa_ready' | 'payment_warning' | 'visa_expiry_warning'>('visa_ready');

  useEffect(() => {
    const user = JSON.parse(localStorage.getItem("currentUser") || "{}");
    setCurrentUser(user);
    if (user.role === "Admin" || user.role === "HR" || user.username === "Mehedi" || user.name === "Mehedi") setCanEdit(true);
    if (user.role === "Admin" || user.role === "HR") supabase.from('staff_list').select('name').then(({data}) => { if(data) setStaffList(data.map(s => s.name)); });
  },[]);

  // 12-Hour Flight Queue Logic
  useEffect(() => {
      const checkFlightQueue = async () => {
          const queueStr = localStorage.getItem('flight_ikama_queue');
          if (!queueStr) return;
          let queue = JSON.parse(queueStr);
          const now = Date.now();
          let updatedQueue = [...queue];
          let hasChanges = false;

          for (let i = 0; i < queue.length; i++) {
              const item = queue[i];
              const flightTime = new Date(item.flight_date).getTime();
              if (now >= flightTime + 43200000) { 
                  try {
                      let visaFile = null; let folderPath = '';
                      const { data: rootFiles } = await supabase.storage.from('tickets').list('', { search: item.passport_no });
                      visaFile = rootFiles?.find(f => f.name.toLowerCase().includes('visa') && f.name.includes(item.passport_no));
                      if (!visaFile) {
                          const { data: passFiles } = await supabase.storage.from('tickets').list('passports', { search: item.passport_no });
                          visaFile = passFiles?.find(f => f.name.toLowerCase().includes('visa') && f.name.includes(item.passport_no));
                          if (visaFile) folderPath = 'passports/';
                      }
                      if (visaFile) {
                          const { data: urlData } = supabase.storage.from('tickets').getPublicUrl(folderPath + visaFile.name);
                          const msg = `✈️ *ফ্লাইট সম্পন্ন!*\n\n👤 নাম: ${item.name}\n🛂 পাসপোর্ট নং: ${item.passport_no}\n\n📌 এই পাসপোর্টটির ফ্লাইট সফলভাবে সম্পন্ন হয়েছে। দয়া করে ইকামার জন্য সাবমিট করুন।`;
                          const formData = new URLSearchParams();
                          formData.append('token', 'j4wmrhbthtv5m0w5'); formData.append('to', '+8801979492515');
                          formData.append('document', urlData.publicUrl); formData.append('filename', `Visa_${item.passport_no}.pdf`);
                          formData.append('caption', msg);
                          await fetch('https://api.ultramsg.com/instance165313/messages/document', { method: 'POST', body: formData });
                      }
                  } catch (err) {}
                  updatedQueue = updatedQueue.filter((q: any) => q.passport_no !== item.passport_no);
                  hasChanges = true;
              }
          }
          if (hasChanges) localStorage.setItem('flight_ikama_queue', JSON.stringify(updatedQueue));
      };
      const intervalId = setInterval(checkFlightQueue, 60000); 
      checkFlightQueue();
      return () => clearInterval(intervalId);
  }, []);

  // 72-Hour Ikama Queue Logic
  useEffect(() => {
      const checkIkamaQueue = async () => {
          const queueStr = localStorage.getItem('ikama_queue');
          if (!queueStr) return;
          let queue = JSON.parse(queueStr);
          const now = Date.now();
          let updatedQueue = [...queue];
          let hasChanges = false;

          for (let i = 0; i < queue.length; i++) {
              const item = queue[i];
              if (now - item.time >= 259200000) { 
                  try {
                      let visaFile = null; let folderPath = '';
                      const { data: rootFiles } = await supabase.storage.from('tickets').list('', { search: item.passport_no });
                      visaFile = rootFiles?.find(f => f.name.toLowerCase().includes('visa') && f.name.includes(item.passport_no));
                      if (!visaFile) {
                          const { data: passFiles } = await supabase.storage.from('tickets').list('passports', { search: item.passport_no });
                          visaFile = passFiles?.find(f => f.name.toLowerCase().includes('visa') && f.name.includes(item.passport_no));
                          if (visaFile) folderPath = 'passports/';
                      }
                      if (visaFile) {
                          const { data: urlData } = supabase.storage.from('tickets').getPublicUrl(folderPath + visaFile.name);
                          const msg = `এই পাসপোর্ট টির ফ্লাইট সম্পূর্ণ হয়েছে। দয়া করে ইকামা এর জন্য সাবমিট করুন।\n\n👤 নাম: ${item.name}\n🛂 পাসপোর্ট নং: ${item.passport_no}`;
                          const formData = new URLSearchParams();
                          formData.append('token', 'j4wmrhbthtv5m0w5'); formData.append('to', '+8801979492515');
                          formData.append('document', urlData.publicUrl); formData.append('filename', `Visa_${item.passport_no}.pdf`);
                          formData.append('caption', msg);
                          await fetch('https://api.ultramsg.com/instance165313/messages/document', { method: 'POST', body: formData });
                      }
                  } catch (err) {}
                  updatedQueue = updatedQueue.filter((q: any) => q.passport_no !== item.passport_no);
                  hasChanges = true;
              }
          }
          if (hasChanges) localStorage.setItem('ikama_queue', JSON.stringify(updatedQueue));
      };
      const intervalId = setInterval(checkIkamaQueue, 60000); 
      checkIkamaQueue();
      return () => clearInterval(intervalId);
  }, []);

  const fetchWorkflows = useCallback(async () => {
    setLoading(true);
    const user = JSON.parse(localStorage.getItem("currentUser") || "{}");
    const fetchLimit = (issuedFilter === "ALL_PASSPORT" && assignedFilter === "ALL" && !deferredSearchTerm) ? ITEMS_PER_PAGE : 500;
    const from = page * fetchLimit;
    const to = from + fetchLimit - 1;

    let query = supabase.from('passport_list').select('id, name, passport_no, staff, category, amount, due, status, visa_issued_date, medical_status, takamol_ticket_status, takamol_status, police_status, visa_status, bmet_training_status, bmet_status, ticket_status, tasheer_status, fit_card_status, flight_date, mobile, ksa_status_note', { count: 'estimated' }).eq('country', selectedCountry); 

    if (user.role !== "Admin" && user.role !== "HR") query = query.eq('staff', user.name);
    else if (selectedStaff) query = query.eq('staff', selectedStaff);

    const { data, count, error } = await query.order('id', { ascending: false }).range(from, to);

    if (!error && data) {
      const now = new Date();
      let processedData = data.map((item) => {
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
      setTotalCount((issuedFilter === "ALL_PASSPORT" && assignedFilter === "ALL" && !deferredSearchTerm) ? (count || 0) : processedData.length);
    }
    setLoading(false);
  }, [page, selectedCountry, selectedStaff, issuedFilter, assignedFilter, deferredSearchTerm]); 

  useEffect(() => {
    fetchWorkflows();
  }, [fetchWorkflows]); 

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
        const queue = JSON.parse(localStorage.getItem('ikama_queue') || '[]');
        queue.push({ id, name, passport_no, time: Date.now() });
        localStorage.setItem('ikama_queue', JSON.stringify(queue));

        toast.success("ডেলিভারি সম্পন্ন!");
        setPassports(prev => prev.map(p => p.id === id ? { ...p, status: 'Delivered' } : p));
    }
  };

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

  const displayPassports = useMemo(() => {
      let filtered = passports;
      
      if (deferredSearchTerm) {
          const lowerSearch = deferredSearchTerm.toLowerCase();
          filtered = filtered.filter(p => p.name.toLowerCase().includes(lowerSearch) || p.passport_no.toLowerCase().includes(lowerSearch));
      }

      if (assignedFilter !== 'ALL') {
          filtered = filtered.filter(item => item.ksa_status_note === assignedFilter);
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
  }, [passports, issuedFilter, assignedFilter, deferredSearchTerm]);

  return {
    states: { currentUser, loading, searchTerm, deferredSearchTerm, selectedStaff, staffList, issuedFilter, assignedFilter, page, totalCount, canEdit, modalConfig, waModalConfig, waTemplate, displayPassports, selectedCountry },
    setters: { setSearchTerm, setSelectedStaff, setIssuedFilter, setAssignedFilter, setPage, setModalConfig, setWaModalConfig, setWaTemplate },
    handlers: { executeWaMessage, handleDelivered, handleUpdateOptimistic }
  };
}