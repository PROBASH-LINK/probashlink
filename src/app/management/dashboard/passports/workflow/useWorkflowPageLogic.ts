import {workflowPassport, type WorkflowPassport} from './workflow-types';
import {readCompleteWorkflow, filterWorkflowRows, workflowPage} from '@/lib/passports/complete-workflow';
import {loadVerifiedProfile} from '@/lib/security/browser-session';
import {confirmWorkflowDelivery} from '@/lib/passports/delivery-confirmation';
import { sendOfficialNotification } from '@/lib/operations/notification-client';
import { useState, useEffect, useCallback, useLayoutEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { assertWorkCostCountry, readWorkCosts, saveWorkCosts } from "@/lib/finance/work-costs";
import toast from "react-hot-toast";
import Swal from "sweetalert2";
import { useCountry } from "@/context/CountryContext";


const MANAGER_PHONES: Record<string, string> = {
    "SAWON": "+966578245124",
    "RONI": "+966576416118",
    "SANY": "+966545267691",
    "MEHEDI": "+966531195711",
    "RASHAD": "+966571646879"
};

export function useWorkflowPageLogic() {
  const { selectedCountry } = useCountry();

  const [currentUser, setCurrentUser] = useState<{name: string; role: string} | null>(null);
  const [passports, setPassports] = useState<WorkflowPassport[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchTerm, setSearchTerm] = useState("");

  const [selectedStaff, setSelectedStaff] = useState("");
  const [staffList, setStaffList] = useState<string[]>([]);

  const [issuedFilter, setIssuedFilter] = useState("ALL_PASSPORT");

  const [page, setPage] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [loadedScope, setLoadedScope] = useState<string|null>(null);
  const scopeKey = JSON.stringify([selectedCountry, selectedStaff]);
  const [pageScope, setPageScope] = useState(scopeKey);
  if (pageScope !== scopeKey) { setPageScope(scopeKey); setPage(0); }
  const requestVersion = useRef(0);
  const readController = useRef<AbortController|null>(null);
  const exportScope = useRef("");
  const passportsRef = useRef(passports);
  useLayoutEffect(() => { passportsRef.current = passports; }, [passports]);
  const [canEdit, setCanEdit] = useState(false);

  const [modalConfig, setModalConfig] = useState({ isOpen: false, passport: null as WorkflowPassport | null, editingField: "", currentStatus: "" });

  const [isDownloading, setIsDownloading] = useState(false);
  const reportRef = useRef<HTMLDivElement>(null);

  const [costModalConfig, setCostModalConfig] = useState({ isOpen: false, item: null as WorkflowPassport | null });
  const [jobCost, setJobCost] = useState<number | string>("");
  const [otherCost, setOtherCost] = useState<number | string>("");
  const [savingCost, setSavingCost] = useState(false);
  const costSaveInFlight = useRef(false);
  const deliveryInFlight = useRef(new Set<number>());

  const fetchWorkflows = useCallback(() => {
    readController.current?.abort();
    const controller = new AbortController();
    readController.current = controller;
    const version = ++requestVersion.current;
    const active = () => version === requestVersion.current && !controller.signal.aborted;
    return loadVerifiedProfile('management', {signal: controller.signal}).then(async user => {
      if (!active()) return;
      setLoading(true);setLoadError("");setLoadedScope(null);setPassports([]);
      if (!active()) return;
      setCurrentUser(user);
      setCanEdit(user.role === 'Admin' || user.role === 'HR');
      const rows = await readCompleteWorkflow(supabase, {
        country: selectedCountry, selectedStaff,
        actor: {role: user.role, name: user.name},
      }, controller.signal);
      if (!active()) return;
      setPassports(rows.map(workflowPassport));setLoadedScope(scopeKey);
      if (user.role === 'Admin' || user.role === 'HR') {
        void supabase.from('staff_list').select('name').abortSignal(controller.signal).then(({data}) => {
          if (active() && data) setStaffList(data.map(s => s.name));
        });
      } else setStaffList([]);
    }).catch((error: unknown) => {
      if (!active()) return;
      setPassports([]);setLoadedScope(scopeKey);
      setLoadError(error instanceof Error ? error.message : 'ওয়ার্কফ্লোর সম্পূর্ণ তালিকা পড়া যায়নি। আবার চেষ্টা করুন।');
    }).finally(() => {
      if (active()) setLoading(false);
    });
  }, [selectedCountry, selectedStaff, scopeKey]);

  useEffect(() => {
    void fetchWorkflows();
    return () => { requestVersion.current += 1; readController.current?.abort(); };
  }, [fetchWorkflows]);

  const handleUpdateOptimistic = (id: number, field: string, value: string) => {
      setPassports(prev => prev.map(p => {
          if (p.id === id) {
              if (field === 'tasheer_status' && (value.startsWith('SCHEDULED|') || value.startsWith('DONE|'))) return { ...p, tasheer_status: value };
              if (field === 'takamol_ticket_status' && (value.startsWith('SCHEDULED|') || value.startsWith('DONE|') || value.startsWith('COMPLETED|') || value === 'COMPLETED')) return { ...p, takamol_ticket_status: value };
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

      const updateData: {ksa_status: string; in_room_date?: string; in_work_date?: string} = { ksa_status: val };
      if (shouldUpdateRoomDate) updateData.in_room_date = nowIso;
      if (shouldUpdateWorkDate) updateData.in_work_date = nowIso;

      const { error } = await supabase.from('passport_list').update(updateData).eq('id', id);

      if (error) {
          toast.error("Failed to update status!");
          fetchWorkflows();
      } else {
          if (val === 'Kafela Done' || val === 'Settlement') toast.success(`${val} সিলেক্ট করায় লিস্ট থেকে হাইড হয়ে গেছে!`);
          else toast.success("Status & Date Updated Successfully!");
      }
  };

  const handleOpenCostModal = async (item: WorkflowPassport) => {
      toast.loading("Fetching cost data...", { id: 'costLoad' });
      try {
          assertWorkCostCountry(item.country, selectedCountry);
          const data = await readWorkCosts(supabase, item.id);
          if (data) assertWorkCostCountry(data.country, item.country);
          setJobCost(data?.job_arrangement_cost ?? "");
          setOtherCost(data?.other_costs ?? "");
          setCostModalConfig({ isOpen: true, item });
      } catch (error) {
          toast.error(error instanceof Error ? error.message : "Costing পড়া যায়নি। আবার চেষ্টা করুন।");
      } finally { toast.dismiss('costLoad'); }
  };

  const handleSaveCosting = async (e: React.FormEvent) => {
      e.preventDefault();
      if (costSaveInFlight.current) return;
      costSaveInFlight.current = true;
      setSavingCost(true);
      const item = costModalConfig.item;
      if (!item) {costSaveInFlight.current = false; setSavingCost(false); return;}

      try {
          const saved = await saveWorkCosts(supabase, {
              passportId: item.id,
              passportCountry: item.country,
              selectedCountry,
              jobCost,
              otherCost,
              updatedBy: currentUser?.name || "Admin",
          });
          const workCostTotal = saved.jobCost + saved.otherCost;
          toast.success("Cost Saved Successfully!");

          if (workCostTotal > 0 && item.ksa_status_note) {
              const mngPhone = MANAGER_PHONES[item.ksa_status_note];
              if (mngPhone) {
                  const msg = `💰 *পেমেন্ট আপডেট (ওয়ার্ক কস্ট)*\n\n👤 যাত্রীর নাম: *${item.name}*\n🛂 পাসপোর্ট নং: *${item.passport_no}*\n💵 পেমেন্ট: *${workCostTotal.toLocaleString()} ৳*\n\n📌 এই যাত্রীর কাজ ও অন্যান্য খরচ বাবদ উক্ত টাকা পেমেন্ট করা হয়েছে। দয়া করে উনাকে ভালোভাবে এবং একটি ভালো কোম্পানিতে কাজে দেওয়ার জন্য বিশেষভাবে অনুরোধ করা হলো।\n\nধন্যবাদ!`;

                  const formData = new URLSearchParams();
                  void 0 /* Provider credentials belong only in server configuration. */;
                  formData.append('to', mngPhone);
                  formData.append('body', msg);
                  await sendOfficialNotification(formData).catch(()=>toast.error('খরচ সংরক্ষিত; WhatsApp notification queue-তে যোগ হয়নি।'));
              }
          }

          setCostModalConfig({ isOpen: false, item: null });
      } catch (err) { toast.error(err instanceof Error ? err.message : "খরচ সংরক্ষণ নিশ্চিত করা যায়নি। বর্তমান Costing যাচাই করুন।"); }
      finally { costSaveInFlight.current = false; setSavingCost(false); }
  };

  const handleDelivered = async (id: number, name: string) => {
    if (deliveryInFlight.current.has(id)) return;
    deliveryInFlight.current.add(id);
    const version = requestVersion.current;
    const item = passports.find(p => p.id === id);
    try {
      const result = await Swal.fire({ title: 'পাসপোর্ট ডেলিভারি?', text: `${name} এর পাসপোর্ট কি ডেলিভারি করা হয়েছে?`, icon: 'info', showCancelButton: true, confirmButtonColor: '#10b981', confirmButtonText: 'হ্যাঁ, ডেলিভারি সম্পন্ন', cancelButtonText: 'বাতিল' });
      if (!result.isConfirmed) return;
      if (!item || version !== requestVersion.current || item.country !== selectedCountry) throw new Error('তালিকা বদলেছে। বর্তমান রেকর্ডটি আবার খুলুন।');
      await confirmWorkflowDelivery(supabase, {id, country: item.country, status: item.status ?? null});
      if (version !== requestVersion.current) return;
      setPassports(prev => prev.map(p => p.id === id ? { ...p, status: 'Delivered' } : p));
      toast.success("ডেলিভারি সম্পন্ন!");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'ডেলিভারি সংরক্ষণ নিশ্চিত হয়নি। তালিকা আবার যাচাই করুন।');
      if (version === requestVersion.current) void fetchWorkflows();
    } finally { deliveryInFlight.current.delete(id); }
  };

  const handleDownloadPNG = async () => {
    if (!reportRef.current || visibleLoading || loadError || !displayPassports.length) return;
    const exportToken = exportScope.current;
    const exportVersion = requestVersion.current;
    const exportRows = passportsRef.current;
    const exportNode = reportRef.current;
    setIsDownloading(true);
    const toastId = toast.loading("Generating High Quality PNG...");
    try {
        const htmlToImage = await import('html-to-image');
        const dataUrl = await htmlToImage.toPng(exportNode, { quality: 1, backgroundColor: "#ffffff", pixelRatio: 2 });
        if (exportToken !== exportScope.current || exportVersion !== requestVersion.current || exportRows !== passportsRef.current || exportNode !== reportRef.current) throw new Error("তালিকা বদলেছে। বর্তমান পৃষ্ঠাটি আবার ডাউনলোড করুন।");
        const link = document.createElement("a");
        link.href = dataUrl; link.download = `Workflow_Report_${selectedCountry}_${Date.now()}.png`; link.click();
        toast.success("সফলভাবে ডাউনলোড হয়েছে!", { id: toastId });
    } catch (error) { toast.error("ডাউনলোড ফেইল হয়েছে!", { id: toastId }); }
    finally { setIsDownloading(false); }
  };

  const visibleLoading = loading || loadedScope !== scopeKey;
  const filteredRows = visibleLoading || loadError ? [] : filterWorkflowRows(passports, issuedFilter, searchTerm);
  const snapshot = workflowPage(filteredRows, page);
  const displayPassports = snapshot.rows;
  const totalCount = snapshot.totalCount;
  useLayoutEffect(() => {
    exportScope.current = JSON.stringify([scopeKey, requestVersion.current, visibleLoading, loadError, issuedFilter, searchTerm, snapshot.page]);
  }, [scopeKey, visibleLoading, loadError, issuedFilter, searchTerm, snapshot.page]);
  if (page !== snapshot.page) setPage(snapshot.page);

  return {
    states: { currentUser, loading: visibleLoading, ...(loadError ? {loadError} : {}), searchTerm, selectedStaff, staffList, issuedFilter, page: snapshot.page, totalCount, canEdit, modalConfig, displayPassports, selectedCountry, isDownloading, reportRef, costModalConfig, jobCost, otherCost, savingCost },
    setters: { setSearchTerm, setSelectedStaff, setIssuedFilter, setPage, setModalConfig, setCostModalConfig, setJobCost, setOtherCost },
    handlers: { ...({fetchWorkflows} as {fetchWorkflows?:()=>Promise<void>}), handleDelivered, handleUpdateOptimistic, handleQuickStatusUpdate, handleDownloadPNG, handleOpenCostModal, handleSaveCosting }
  };
}
