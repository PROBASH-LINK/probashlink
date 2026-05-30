// ফাইল পাথ: src/app/management/dashboard/passports/workflow/useWorkflowPageLogic.ts
import { useState, useEffect, useCallback, useMemo, useDeferredValue, useRef } from "react";
import { supabase } from "@/lib/supabase";
import toast from "react-hot-toast";
import Swal from "sweetalert2";
import { useCountry } from "@/context/CountryContext";

const ITEMS_PER_PAGE = 21;

const MANAGER_PHONES: Record<string, string> = {
    "SHAWON": "+8801313384227",
    "SUBHAN": "+966546326248",
    "SANY": "+966545267691",
    "MEHEDI": "+966531195711"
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
  const [ksaStatusFilter, setKsaStatusFilter] = useState("ALL_STATUS"); 
  
  const [page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [canEdit, setCanEdit] = useState(false);

  const [modalConfig, setModalConfig] = useState({ isOpen: false, passport: null as any, editingField: "", currentStatus: "" });
  
  const [isDownloading, setIsDownloading] = useState(false);
  const reportRef = useRef<HTMLDivElement>(null);

  const [costModalConfig, setCostModalConfig] = useState({ isOpen: false, item: null as any });
  const [costingData, setCostingData] = useState<any>({});
  const [jobCost, setJobCost] = useState<number | string>(""); 
  const [otherCost, setOtherCost] = useState<number | string>(""); 
  const [savingCost, setSavingCost] = useState(false);

  const [isOldPassModalOpen, setIsOldPassModalOpen] = useState(false);
  // 🚀 Added ksa_status_note for Old Passport
  const [newOldPass, setNewOldPass] = useState({ name: "", passport_no: "", staff: "", category: "", ksa_status_note: "" });
  const [addingOldPass, setAddingOldPass] = useState(false);

  useEffect(() => {
    const user = JSON.parse(localStorage.getItem("currentUser") || "{}");
    setCurrentUser(user);
    
    const isMjalam = user?.name?.toLowerCase() === 'mjalam' || user?.username?.toLowerCase() === 'mjalam';
    
    if (user.role === "Admin" || user.role === "HR" || user.username === "Mehedi" || user.name === "Mehedi") setCanEdit(true);
    
    if (user.role === "Admin" || user.role === "HR" || isMjalam) {
        supabase.from('staff_list').select('name').then(({data}) => { if(data) setStaffList(data.map(s => s.name)); });
    }
  },[]);

  const fetchWorkflows = useCallback(async () => {
    setLoading(true);
    const user = JSON.parse(localStorage.getItem("currentUser") || "{}");
    const isMjalam = user?.name?.toLowerCase() === 'mjalam' || user?.username?.toLowerCase() === 'mjalam';

    const fetchLimit = (issuedFilter === "ALL_PASSPORT" && assignedFilter === "ALL" && ksaStatusFilter === "ALL_STATUS" && !deferredSearchTerm) ? ITEMS_PER_PAGE : 500;
    const from = page * fetchLimit;
    const to = from + fetchLimit - 1;

    let query = supabase
      .from('passport_list')
      .select('id, name, passport_no, staff, category, amount, due, status, visa_issued_date, medical_status, takamol_ticket_status, takamol_status, police_status, visa_status, bmet_training_status, bmet_status, ticket_status, tasheer_status, fit_card_status, flight_date, mobile, ksa_status_note, ksa_status, in_room_date, in_work_date, iqama_no', { count: 'estimated' })
      .eq('country', selectedCountry); 

    if (user.role !== "Admin" && user.role !== "HR" && !isMjalam) query = query.eq('staff', user.name);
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
      if (issuedFilter === "ALL_PASSPORT" && assignedFilter === "ALL" && ksaStatusFilter === "ALL_STATUS" && !deferredSearchTerm) {
          setTotalCount(count || 0);
      }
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
      const nowIso = new Date().toISOString(); 
      const currentPassport = passports.find(p => p.id === id);
      
      const shouldUpdateRoomDate = val === 'In Room' && !currentPassport?.in_room_date;
      const shouldUpdateWorkDate = val === 'In Work' && !currentPassport?.in_work_date;

      setPassports(prev => prev.map(p => {
          if (p.id === id) {
              return {
                  ...p,
                  ksa_status: val,
                  ...(shouldUpdateRoomDate ? { in_room_date: nowIso } : {}),
                  ...(shouldUpdateWorkDate ? { in_work_date: nowIso } : {})
              };
          }
          return p;
      }));
      
      const updateData: any = { ksa_status: val };
      if (shouldUpdateRoomDate) updateData.in_room_date = nowIso;
      if (shouldUpdateWorkDate) updateData.in_work_date = nowIso;

      const { error } = await supabase.from('passport_list').update(updateData).eq('id', id);
      
      if (error) {
          toast.error("Failed to update status!");
          fetchWorkflows(); 
      } else {
          if (val === 'Kafela Done' || val === 'Settlement') toast.success(`${val} সিলেক্ট করায় লিস্ট থেকে হাইড হয়ে গেছে!`);
          else toast.success("Status Updated Successfully!");
      }
  };

  const handleUpdateIqama = async (id: number, iqamaNumber: string, ksaStatusNote: string, name: string, passportNo: string) => {
      setPassports(prev => prev.map(p => p.id === id ? { ...p, iqama_no: iqamaNumber } : p));
      const { error } = await supabase.from('passport_list').update({ iqama_no: iqamaNumber }).eq('id', id);
      
      if (error) {
          toast.error("Failed to save Iqama!");
          fetchWorkflows(); 
      } else {
          toast.success("Iqama Number Saved!");
          if (ksaStatusNote) {
              const mngPhone = MANAGER_PHONES[ksaStatusNote];
              if (mngPhone) {
                  const msg = `✅ *ইকামা নাম্বার আপডেট!*\n\n👤 যাত্রীর নাম: *${name}*\n🛂 পাসপোর্ট নং: *${passportNo}*\n💳 ইকামা নাম্বার: *${iqamaNumber}*\n\n📌 এই যাত্রীর ইকামা নাম্বার বের হয়েছে। দ্রুত কাজে ও কাফেলার ব্যবস্থা করুন।`;
                  const formData = new URLSearchParams();
                  formData.append('token', 'j4wmrhbthtv5m0w5');
                  formData.append('to', mngPhone);
                  formData.append('body', msg);
                  fetch('https://api.ultramsg.com/instance165313/messages/chat', { method: 'POST', body: formData }).catch(() => {});
              }
          }
      }
  };

  const handleOpenCostModal = async (item: any) => {
      toast.loading("Fetching cost data...", { id: 'costLoad' });
      const { data } = await supabase.from('passport_costs').select('*').eq('passport_id', item.id).maybeSingle();
      toast.dismiss('costLoad');
      
      setCostingData(data || {});
      setJobCost(data?.job_arrangement_cost || "");
      setOtherCost(data?.other_costs || "");
      setCostModalConfig({ isOpen: true, item });
  };

  const handleSaveCosting = async (e: React.FormEvent) => {
      e.preventDefault();
      setSavingCost(true);
      const item = costModalConfig.item;

      try {
          const newJobCost = parseFloat(jobCost.toString()) || 0;
          const newOtherCost = parseFloat(otherCost.toString()) || 0;
          const workCostTotal = newJobCost + newOtherCost; 

          const paidAmount = (item.amount || 0) - (item.due || 0);
          const totalCost = (costingData.medical_cost || 0) + (costingData.takamol_cost || 0) + (costingData.mofa_police_bmet_cost || 0) + (costingData.work_visa_cost || 0) + (costingData.visa_processing_cost || 0) + (costingData.ticket_cost || 0) + newJobCost + (costingData.staff_commission || 0) + (costingData.kafeel_refund || 0) + newOtherCost;
          const grossProfit = paidAmount - totalCost;

          const costPayload = { 
              passport_id: item.id, ...costingData, job_arrangement_cost: newJobCost, other_costs: newOtherCost, total_cost: totalCost, gross_profit: grossProfit, updated_by: currentUser?.name || "Admin", country: selectedCountry 
          };
          delete costPayload.id; 

          if (costingData.id) await supabase.from('passport_costs').update(costPayload).eq('id', costingData.id);
          else await supabase.from('passport_costs').insert([costPayload]);
          
          toast.success("Cost Saved Successfully!");

          if (workCostTotal > 0 && item.ksa_status_note) {
              const mngPhone = MANAGER_PHONES[item.ksa_status_note];
              if (mngPhone) {
                  const msg = `💰 *পেমেন্ট আপডেট (ওয়ার্ক কস্ট)*\n\n👤 যাত্রীর নাম: *${item.name}*\n🛂 পাসপোর্ট নং: *${item.passport_no}*\n💵 পেমেন্ট: *${workCostTotal.toLocaleString()} ৳*\n\n📌 এই যাত্রীর কাজ ও অন্যান্য খরচ বাবদ উক্ত টাকা পেমেন্ট করা হয়েছে। দয়া করে উনাকে ভালোভাবে এবং একটি ভালো কোম্পানিতে কাজে দেওয়ার জন্য বিশেষভাবে অনুরোধ করা হলো।\n\nধন্যবাদ!`;
                  
                  const formData = new URLSearchParams();
                  formData.append('token', 'j4wmrhbthtv5m0w5');
                  formData.append('to', mngPhone);
                  formData.append('body', msg);
                  fetch('https://api.ultramsg.com/instance165313/messages/chat', { method: 'POST', body: formData }).catch(()=>{});
              }
          }

          setCostModalConfig({ isOpen: false, item: null });
      } catch (err) { toast.error("Error saving costs."); }
      setSavingCost(false);
  };

  const handleDelivered = async (id: number, name: string) => {
    const result = await Swal.fire({ title: 'পাসপোর্ট ডেলিভারি?', text: `${name} এর পাসপোর্ট কি ডেলিভারি করা হয়েছে?`, icon: 'info', showCancelButton: true, confirmButtonColor: '#10b981', confirmButtonText: 'হ্যাঁ, ডেলিভারি সম্পন্ন', cancelButtonText: 'বাতিল' });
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
        link.href = dataUrl; link.download = `Workflow_Report_${selectedCountry}_${Date.now()}.png`; link.click();
        toast.success("সফলভাবে ডাউনলোড হয়েছে!", { id: toastId });
    } catch (error) { toast.error("ডাউনলোড ফেইল হয়েছে!", { id: toastId }); } 
    finally { setIsDownloading(false); }
  };

  const handleAddOldPassport = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddingOldPass(true);
    try {
        const payload = {
            name: newOldPass.name,
            passport_no: newOldPass.passport_no.toUpperCase(),
            staff: newOldPass.staff,
            category: newOldPass.category,
            ksa_status_note: newOldPass.ksa_status_note || null, // 🚀 Saves the assigned person directly
            country: selectedCountry,
            status: 'Delivered', 
            visa_status: 'DONE',
            visa_issued_date: new Date().toISOString(),
            age: 9999, 
            date: new Date().toISOString()
        };
        const { error } = await supabase.from('passport_list').insert([payload]);
        if (error) throw error;
        toast.success("পুরাতন পাসপোর্ট সফলভাবে অ্যাড হয়েছে!");
        setIsOldPassModalOpen(false);
        setNewOldPass({ name: "", passport_no: "", staff: "", category: "", ksa_status_note: "" });
        fetchWorkflows();
    } catch (err: any) {
        toast.error("ফেইল হয়েছে: " + err.message);
    } finally {
        setAddingOldPass(false);
    }
  };

  const displayPassports = useMemo(() => {
      let filtered = passports;
      const now = Date.now();

      if (deferredSearchTerm) {
          const lowerSearch = deferredSearchTerm.toLowerCase();
          filtered = filtered.filter(p => p.name.toLowerCase().includes(lowerSearch) || p.passport_no.toLowerCase().includes(lowerSearch));
      }

      if (assignedFilter !== 'ALL') filtered = filtered.filter(item => item.ksa_status_note === assignedFilter);

      if (ksaStatusFilter !== 'ALL_STATUS') {
          filtered = filtered.filter(item => (item.ksa_status || 'In Room') === ksaStatusFilter);
      } else {
          filtered = filtered.filter(item => item.ksa_status !== 'Kafela Done' && item.ksa_status !== 'Settlement');
      }

      if (issuedFilter !== 'ALL_PASSPORT') {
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

  useEffect(() => {
      if (issuedFilter !== "ALL_PASSPORT" || assignedFilter !== "ALL" || ksaStatusFilter !== "ALL_STATUS" || deferredSearchTerm) {
          setTotalCount(displayPassports.length);
      }
  }, [displayPassports, issuedFilter, assignedFilter, ksaStatusFilter, deferredSearchTerm]);

  return {
    states: { currentUser, loading, searchTerm, selectedStaff, staffList, issuedFilter, assignedFilter, ksaStatusFilter, page, totalCount, canEdit, modalConfig, displayPassports, selectedCountry, isDownloading, reportRef, costModalConfig, jobCost, otherCost, savingCost, isOldPassModalOpen, newOldPass, addingOldPass },
    setters: { setSearchTerm, setSelectedStaff, setIssuedFilter, setAssignedFilter, setKsaStatusFilter, setPage, setModalConfig, setCostModalConfig, setJobCost, setOtherCost, setIsOldPassModalOpen, setNewOldPass },
    handlers: { handleDelivered, handleUpdateOptimistic, handleQuickStatusUpdate, handleDownloadPNG, handleOpenCostModal, handleSaveCosting, handleAddOldPassport, handleUpdateIqama }
  };
}