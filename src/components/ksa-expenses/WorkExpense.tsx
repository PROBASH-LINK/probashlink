// ফাইল পাথ: src/app/management/dashboard/ksa-work-expense/page.tsx
"use client";

import { useState, useEffect, useCallback, useMemo, useRef, useId } from "react";
import {useQuery} from '@tanstack/react-query';
import {ksaCandidate,assigneeRate,paymentRecord,type KsaCandidate,type AssigneeRate,type PaymentRecord} from './expense-records';
import { useRouter } from "next/navigation";
import { supabase as legacySupabase } from "@/lib/supabase";
import toast from "react-hot-toast";

import { toPng } from 'html-to-image';
import { Wallet, DollarSign, Settings, Plus, Search, CheckCircle2, RefreshCw, UserCheck, Building2, X, Printer, Loader2, UserPlus, Download } from "lucide-react";

import {checkedLegacyBalances, ksaLegacyGuidance, legacyWorkStatus, type LegacyBalances} from '@/lib/alislah-ksa-work/legacy';
import type {KsaWorkspace} from '@/lib/company-finance/ksa-client';
export default function KsaWorkExpensePage(props:{workspace?:KsaWorkspace;canOpenMaster?:boolean;initialRepresentative?:string|null}={}) {
  return <WorkExpenseContent key={props.workspace?.company??'alislah'} {...props}/>;
}
function WorkExpenseContent({workspace,canOpenMaster=false,initialRepresentative}:{workspace?:KsaWorkspace;canOpenMaster?:boolean;initialRepresentative?:string|null}) {
  const queryInstance=useId();
  const supabase=workspace?.client??legacySupabase;
  const router = useRouter();
  const selectedCountry = "Saudi Arabia";

  const canonical = !workspace;
  const [balances, setBalances] = useState<LegacyBalances | null>(null);
  const [balanceError, setBalanceError] = useState(false);
  const [ratesFailed,setRatesFailed]=useState(false);
  const loadNumber = useRef(0);
  const posting = useRef(false);
  const paymentAttempts = useRef(new Map<string,string>());
  const rateRequests = useRef(new Map<string,string>());
  const rateBase = useRef<LegacyBalances['representatives']>([]);
  const workflowLink = '/admin/companies/alislah/workflow';
  const masterLedger = '/admin/companies/alislah/ksa?tab=work';
  const [loading, setLoading] = useState(true);

  // Data States
  const [rates, setRates] = useState<AssigneeRate[]>([]);
  const [selectedAssignee, setSelectedAssignee] = useState<string>(workspace?(initialRepresentative??""):"MEHEDI");
  const [candidates, setCandidates] = useState<KsaCandidate[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [assigneeCounts, setAssigneeCounts] = useState<Record<string, number>>({});

  // Search & Filter
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [officeFilter, setOfficeFilter] = useState("ALL");

  // Payment Modal
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [paymentNote, setPaymentNote] = useState("");
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split("T")[0]);
  const [isSubmittingPayment, setIsSubmittingPayment] = useState(false);

  // Rate Settings Modal
  const [isRateModalOpen, setIsRateModalOpen] = useState(false);
  const [editingRates, setEditingRates] = useState<AssigneeRate[]>([]);
  const [newAssigneeName, setNewAssigneeName] = useState("");
  const [newWorkAmount, setNewWorkAmount] = useState("");
  const [newKafalaAmount, setNewKafalaAmount] = useState("");
  const [isSavingRates, setIsSavingRates] = useState(false);

  // Quick Assign Modal
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [searchPassportInput, setSearchPassportInput] = useState("");
  const [searchedPassports, setSearchedPassports] = useState<KsaCandidate[]>([]);
  const [isSearchingPassport, setIsSearchingPassport] = useState(false);

  // PNG Export State
  const ledgerReportRef = useRef<HTMLDivElement>(null);
  const [isDownloading, setIsDownloading] = useState(false);

  // Helper to determine the actual Office Name
  const getOfficeName = useCallback((item: KsaCandidate) => {
    const raw = (item.processing_office || item.office || item.admin || "").trim();
    if (!raw) return workspace?.name??"AL ISLAH INT";
    if (raw.toUpperCase().includes("THAWABET") || raw.toUpperCase().includes("REZA")) {
      return "THAWABET";
    }
    if (raw.toUpperCase().includes("ISLAH")) {
      return "AL ISLAH INT";
    }
    return raw.toUpperCase();
  }, [workspace]);

  // The legacy Management layout and authenticated balance RPC check the current user.
  // 2. Fetch Rates Configuration
  const fetchRates = useCallback(async () => {
    if (canonical) return;
    try {
      const { data, error } = await supabase
        .from("ksa_assignee_rates")
        .select("*")
        .order("assignee_name", { ascending: true });

      if (!error && data && data.length > 0) {
        const checkedRates=data.map(assigneeRate);setRatesFailed(false);setRates(checkedRates);if(workspace)setSelectedAssignee(current=>checkedRates.some(r=>r.assignee_name===current)?current:checkedRates[0].assignee_name);
      } else if(workspace){setRatesFailed(!!error);setRates([]);setSelectedAssignee("");setLoading(false);} else {
        const defaults: AssigneeRate[] = [
          { assignee_name: "MEHEDI", work_amount: 20000, kafala_amount: 29500 },
          { assignee_name: "SANY", work_amount: 0, kafala_amount: 49500 },
          { assignee_name: "SAWON", work_amount: 0, kafala_amount: 33000 },
          { assignee_name: "RASHAD", work_amount: 0, kafala_amount: 60000 }
        ];
        setRates(defaults);
      }
    } catch {
      setRatesFailed(true);
    }
  }, [canonical, supabase, workspace]);

  // 3. Ultra-Fast Data Fetching (Lightweight columns, eliminating timeout)
  const fetchData = useCallback(async () => {
    if (!selectedAssignee && !canonical) return;
    const generation = ++loadNumber.current;
    workspace?.client.refresh();
    setLoading(true);

    try {
      if (canonical) {
        const {data, error} = await legacySupabase.rpc('alislah_ksa_legacy_balances');
        if (error) throw Error('Cannot verify the current ledger. Please refresh.');
        const current = checkedLegacyBalances(data);
        if (generation !== loadNumber.current) return;
        const representatives = current.representatives;
        const name = representatives.find(r => r.name === selectedAssignee)?.name ?? representatives[0]?.name ?? '';
        const charges = new Map(current.passengers.filter(p => p.representative === name).map(p => [p.passportId, p]));
        const ids = [...charges.keys()];
        const chunks = Array.from({length: Math.ceil(ids.length / 150)}, (_, i) => ids.slice(150*i, 150*(i+1)));
        const loadPaymentRows = async () => {
          const entries: PaymentRecord[] = [];
          for (let offset = 0; generation === loadNumber.current; offset += 250) {
            const result = await legacySupabase.from('ksa_assignee_payments').select('*').eq('assignee_name',name)
              .order('date',{ascending:false}).order('id',{ascending:false}).range(offset,offset+249);
            if (result.error) throw Error('Could not load the payment history.');
            entries.push(...(result.data ?? []).filter(p => !p.country || p.country === 'Saudi Arabia').map(paymentRecord));
            if (!result.data || result.data.length < 250) break;
          }
          return entries;
        };
        const [pages, paymentRows] = await Promise.all([
          Promise.all(chunks.map(chunk => legacySupabase.from('passport_list')
            .select('id,name,passport_no,category,status,ksa_status,ksa_status_note,flight_date,iqama_no,staff,date,processing_office')
            .eq('country','Saudi Arabia').in('id',chunk))),
          loadPaymentRows(),
        ]);
        if (pages.some(page => page.error)) throw Error('Could not load the ledger. Please refresh.');
        if (generation !== loadNumber.current) return;
        setBalances(current); setBalanceError(false);
        setRates(representatives.map(r => ({assignee_name:r.name,work_amount:r.workRate,kafala_amount:r.kafalaRate})));
        setAssigneeCounts(Object.fromEntries(representatives.map(r => [r.name,r.total])));
        setCandidates(pages.flatMap(page => page.data ?? []).sort((a,b) => a.id-b.id)
          .map(p => ({...ksaCandidate(p), canonicalCharge:charges.get(p.id)})));
        setPayments(paymentRows);
        if (name !== selectedAssignee) setSelectedAssignee(name);
        return;
      }
      // 🚀 Fetch lightweight passport list for accurate counter and table mapping
      const { data: allPassports, error: ppErr } = await supabase
        .from("passport_list")
        .select("id, name, passport_no, category, status, ksa_status, ksa_status_note, flight_date, iqama_no, staff, date, processing_office")
        .not("ksa_status_note", "is", null)
        .order("id", { ascending: true });

      if(ppErr||!allPassports)throw Error('Could not verify the passport ledger.');
      if(generation!==loadNumber.current)return;
      const validList = (allPassports || []).map(ksaCandidate);

      // Calculate tab count badges
      const counts: Record<string, number> = {};
      validList.forEach((row) => {
        const note = (row.ksa_status_note || "").toUpperCase().trim();
        if(workspace){counts[note]=(counts[note]??0)+1;return;}
        if (note.includes("MEHEDI")) counts["MEHEDI"] = (counts["MEHEDI"] || 0) + 1;
        if (note.includes("SANY")) counts["SANY"] = (counts["SANY"] || 0) + 1;
        if (note.includes("SAWON") || note.includes("SHAWON")) counts["SAWON"] = (counts["SAWON"] || 0) + 1;
        if (note.includes("RASHAD") || note.includes("SUBHAN")) counts["RASHAD"] = (counts["RASHAD"] || 0) + 1;
      });
      setAssigneeCounts(counts);

      // Filter candidates for selected assignee
      const targetName = selectedAssignee.toUpperCase().trim();
      const myCandidates = validList.filter((item: KsaCandidate) => {
        const note = (item.ksa_status_note || "").toUpperCase().trim();
        if(workspace)return note===targetName;
        if (targetName === "SAWON") return note.includes("SAWON") || note.includes("SHAWON");
        if (targetName === "RASHAD") return note.includes("RASHAD") || note.includes("SUBHAN");
        return note.includes(targetName);
      });

      setCandidates(myCandidates);

      // Fetch payment ledger
      const { data: payData,error:payError } = await supabase
        .from("ksa_assignee_payments")
        .select("*")
        .eq("assignee_name", selectedAssignee)
        .order("date", { ascending: false });

      if(payError||!payData)throw Error('Could not verify the repayment ledger.');
      if(generation!==loadNumber.current)return;
      setPayments(payData.map(paymentRecord));
      setBalanceError(false);

    } catch (err) {
      if (generation !== loadNumber.current) return;
      setBalanceError(true);setBalances(null);setCandidates([]);setPayments([]);if(canonical)setRates([]);
      toast.error((err instanceof Error ? err.message : 'The ledger could not be verified.') || "Failed to load database records!");
    } finally {
      if (generation === loadNumber.current) setLoading(false);
    }
  }, [selectedAssignee,canonical,supabase,workspace]);

  useQuery({queryKey:['ksa-work-rates',queryInstance,workspace?.company??'alislah'],queryFn:async()=>{await fetchRates();return true;},enabled:!canonical,retry:false,refetchOnWindowFocus:false});
  useQuery({queryKey:['ksa-work-ledger',queryInstance,workspace?.company??'alislah',selectedAssignee],queryFn:async()=>{await fetchData();return true;},enabled:canonical||!!selectedAssignee,retry:false,refetchOnWindowFocus:false});
  useEffect(()=>()=>{loadNumber.current++;},[]);

  const currentBalance = canonical ? balances?.representatives.find(r => r.name === selectedAssignee) : undefined;

  // 4. Current Rate Configuration
  const currentPersonRate = useMemo(() => {
    return (
      rates.find((r) => r.assignee_name.toUpperCase() === selectedAssignee.toUpperCase()) || {
        assignee_name: selectedAssignee,
        work_amount: 0,
        kafala_amount: workspace?0:49500
      }
    );
  }, [rates, selectedAssignee, workspace]);

  // 5. Costing & FIFO Payment Deduction Calculation
  const { processedCandidates, totalBill, totalPaid, netDue } = useMemo(() => {
    if (canonical) {
      const processed = candidates.flatMap(candidate => {
        const line = candidate.canonicalCharge;
        if (!line || line.representative !== selectedAssignee) return [];
        const ksaStatus = legacyWorkStatus(line);
        return [{...candidate, ksaStatus, officeName:getOfficeName(candidate), workCost:line.workCost,
          kafalaCost:line.kafalaCost, candidateTotalBill:line.totalBill, paidForThisCandidate:0, dueForThisCandidate:0}];
      });
      return {processedCandidates:processed, totalBill:currentBalance?.bill ?? 0, totalPaid:currentBalance?.paid ?? 0, netDue:currentBalance?.due ?? 0};
    }
    const totalPaidAmount = payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    let remainingPaymentPool = totalPaidAmount;
    let grossBill = 0;

    const processed = candidates.map((candidate) => {
      const ksaStatus = candidate.ksa_status || "In Room";
      const officeName = getOfficeName(candidate);

      let workCost = 0;
      let kafalaCost = 0;

      if (ksaStatus === "In Work") {
        workCost = Number(currentPersonRate.work_amount) || 0;
      } else if (ksaStatus === "Kafela Done") {
        workCost = Number(currentPersonRate.work_amount) || 0;
        kafalaCost = Number(currentPersonRate.kafala_amount) || 0;
      }

      const candidateTotalBill = workCost + kafalaCost;
      grossBill += candidateTotalBill;

      // FIFO Deduction Allocation
      let paidForThisCandidate = 0;
      let dueForThisCandidate = candidateTotalBill;

      if (candidateTotalBill > 0) {
        if (remainingPaymentPool >= candidateTotalBill) {
          paidForThisCandidate = candidateTotalBill;
          dueForThisCandidate = 0;
          remainingPaymentPool -= candidateTotalBill;
        } else if (remainingPaymentPool > 0) {
          paidForThisCandidate = remainingPaymentPool;
          dueForThisCandidate = candidateTotalBill - remainingPaymentPool;
          remainingPaymentPool = 0;
        }
      }

      return {
        ...candidate,
        ksaStatus,
        officeName,
        workCost,
        kafalaCost,
        candidateTotalBill,
        paidForThisCandidate,
        dueForThisCandidate
      };
    });

    return {
      processedCandidates: processed,
      totalBill: grossBill,
      totalPaid: totalPaidAmount,
      netDue: grossBill - totalPaidAmount
    };
  }, [candidates, payments, currentPersonRate, canonical, currentBalance, selectedAssignee, getOfficeName]);

  // Search & Multi-Filters (Office & Status)
  const filteredCandidates = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();

    return processedCandidates.filter((c) => {
      const matchSearch =
        !q ||
        (c.name && c.name.toLowerCase().includes(q)) ||
        (c.passport_no && c.passport_no.toLowerCase().includes(q)) ||
        (c.category && c.category.toLowerCase().includes(q)) ||
        (c.officeName && c.officeName.toLowerCase().includes(q)) ||
        (c.iqama_no && c.iqama_no.toLowerCase().includes(q));

      const matchStatus =
        statusFilter === "ALL" ||
        (statusFilter === "In Room" && c.ksaStatus === "In Room") ||
        (statusFilter === "In Work" && c.ksaStatus === "In Work") ||
        (statusFilter === "Kafela Done" && c.ksaStatus === "Kafela Done") ||
        (statusFilter === "PAID" && c.candidateTotalBill > 0 && c.dueForThisCandidate === 0) ||
        (statusFilter === "DUE" && c.dueForThisCandidate > 0);

      const matchOffice =
        officeFilter === "ALL" || c.officeName === officeFilter;

      return matchSearch && matchStatus && matchOffice;
    });
  }, [processedCandidates, searchTerm, statusFilter, officeFilter]);

  // Update Work Status
  const handleUpdateStatus = async (candidateId: number, newStatus: string) => {
    setCandidates((prevList) =>
      prevList.map((c) => (c.id === candidateId ? { ...c, ksa_status: newStatus } : c))
    );

    const updatePayload: {ksa_status: string; in_room_date?: string; in_work_date?: string} = { ksa_status: newStatus };
    if (newStatus === "In Room") updatePayload.in_room_date = new Date().toISOString();
    if (newStatus === "In Work") updatePayload.in_work_date = new Date().toISOString();

    const { error } = await supabase
      .from("passport_list")
      .update(updatePayload)
      .eq("id", candidateId);

    if (error) {
      toast.error(ksaLegacyGuidance(error.message) || "Failed to update status!");
      fetchData();
    } else {
      toast.success(`Status updated to '${newStatus}'!`);
    }
  };

  // Search & Assign candidate
  const handleSearchPassportToAssign = async () => {
    if (!searchPassportInput.trim()) return;
    setIsSearchingPassport(true);
    const term = searchPassportInput.trim();

    const { data, error } = await supabase
      .from("passport_list")
      .select("id, name, passport_no, category, staff, ksa_status_note, processing_office")
      .or(`passport_no.ilike.%${term}%,name.ilike.%${term}%`)
      .limit(6);

    if (!error && data) {
      setSearchedPassports(data.map(ksaCandidate));
    } else {
      setSearchedPassports([]);
    }
    setIsSearchingPassport(false);
  };

  const handleAssignToCurrentPerson = async (passportId: number, passportName: string) => {
    const { error } = await supabase
      .from("passport_list")
      .update({ ksa_status_note: selectedAssignee })
      .eq("id", passportId);

    if (!error) {
      toast.success(`${passportName} assigned to ${selectedAssignee}!`);
      setIsAssignModalOpen(false);
      setSearchPassportInput("");
      setSearchedPassports([]);
      fetchData();
    } else {
      toast.error("Assignment failed!");
    }
  };

  // Submit Payment Record
  const handleAddPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = parseFloat(paymentAmount);
    if (!amountNum || amountNum <= 0) {
      toast.error("Please enter a valid amount!");
      return;
    }

    if (posting.current) return;
    if (canonical && (loading || !currentBalance || balanceError || amountNum > currentBalance.due || !/^\d+(?:\.\d{1,2})?$/.test(paymentAmount.trim()))) {
      toast.error('Check the amount against the current balance.'); return;
    }
    posting.current = true;
    setIsSubmittingPayment(true);
    try {
      if (canonical && currentBalance) {
        const input = {name:selectedAssignee,amount:amountNum,date:paymentDate,method:paymentMethod,
          note:paymentNote.trim(),expectedDue:currentBalance.due};
        const signature = JSON.stringify(input);
        const requestId = paymentAttempts.current.get(signature) ?? crypto.randomUUID();
        paymentAttempts.current.set(signature,requestId);
        const {data,error} = await legacySupabase.rpc('alislah_ksa_legacy_payment_save',{p_request_id:requestId,p_input:input});
        if (error || data?.ok !== true) throw Error(error?.message ?? 'Payment not confirmed');
        paymentAttempts.current.delete(signature);
      } else {
        const { error } = await supabase.from("ksa_assignee_payments").insert({
        assignee_name: selectedAssignee,
        amount: amountNum,
        payment_method: paymentMethod,
        date: paymentDate,
        note: paymentNote || `Payment to ${selectedAssignee}`,
        country: "Saudi Arabia"
      });

        if (error) throw error;
      }

      toast.success(`Payment of ${amountNum.toLocaleString()} BDT recorded!`);
      setIsPaymentModalOpen(false);
      setPaymentAmount("");
      setPaymentNote("");
      fetchData();
    } catch (err) {
      toast.error(ksaLegacyGuidance((err instanceof Error ? err.message : 'The ledger could not be verified.')) || "Payment was not confirmed. Refresh the payment records before retrying.");
      if (canonical) {setIsPaymentModalOpen(false); setPaymentAmount(''); setPaymentNote(''); void fetchData();}
    } finally {
      posting.current = false;
      setIsSubmittingPayment(false);
    }
  };



  // Save Rate Configuration
  const handleOpenRateModal = () => {
    rateBase.current = balances?.representatives ?? [];
    setEditingRates([...rates]);
    setIsRateModalOpen(true);
  };

  const handleSaveRates = async () => {
    setIsSavingRates(true);
    try {
      if (canonical) {
        const changes: {action:'rep_add'|'rep_rates'; input:Record<string,unknown>}[] = [];
        for (const entry of editingRates) {
          const original = rateBase.current.find(r => r.name === entry.assignee_name);
          if (!original) throw Error('Representative rates changed. Reopen Rate Settings.');
          if (entry.work_amount !== original.workRate || entry.kafala_amount !== original.kafalaRate) {
            changes.push({action:'rep_rates', input:{name:original.name,revision:original.revision,
              workRate:entry.work_amount,kafalaRate:entry.kafala_amount}});
          }
        }
        if (newAssigneeName.trim()) changes.push({action:'rep_add',input:{
          name:newAssigneeName.trim().replace(/\s+/g,' '),workRate:Number(newWorkAmount),kafalaRate:Number(newKafalaAmount),
        }});
        if (changes.some(({input}) => [input.workRate,input.kafalaRate].some(value =>
          typeof value !== 'number' || !Number.isFinite(value) || value < 0 || !/^\d+(?:\.\d{1,2})?$/.test(String(value))
        )) || (newAssigneeName.trim() && (!newWorkAmount.trim() || !newKafalaAmount.trim()))) {
          toast.error('Enter both non-negative rates with up to two decimal places.'); return;
        }
        for (const {action,input} of changes) {
          const signature = JSON.stringify([action,input]);
          const requestId = rateRequests.current.get(signature) ?? crypto.randomUUID();
          rateRequests.current.set(signature,requestId);
          const {data,error} = await legacySupabase.rpc('alislah_ksa_legacy_rate_save',{
            p_request_id:requestId,p_action:action,p_input:input,
          });
          if (error || data?.ok !== true) throw Error('Rate change not confirmed. Reopen the rates to check current values.');
        }
        rateRequests.current.clear();setIsRateModalOpen(false);
        setNewAssigneeName('');setNewWorkAmount('');setNewKafalaAmount('');
        await fetchData();toast.success('Rates saved for future assignments.');return;
      }
      for (const r of editingRates) {
        const result=await supabase
          .from("ksa_assignee_rates")
          .upsert({
            assignee_name: r.assignee_name,
            work_amount: Number(r.work_amount) || 0,
            kafala_amount: Number(r.kafala_amount) || 0,
            country: "Saudi Arabia"
          }, { onConflict: "assignee_name" });
        if(result.error)throw result.error;
      }

      if (newAssigneeName.trim()) {
        const nameUpper = newAssigneeName.trim().toUpperCase();
        const result=await supabase.from("ksa_assignee_rates").insert({
          assignee_name: nameUpper,
          work_amount: Number(newWorkAmount) || 0,
          kafala_amount: Number(newKafalaAmount) || 0,
          country: "Saudi Arabia"
        });
        if(result.error)throw result.error;
        setNewAssigneeName("");
        setNewWorkAmount("");
        setNewKafalaAmount("");
      }

      toast.success("Rate settings saved successfully!");
      setIsRateModalOpen(false);
      fetchRates();
      fetchData();
    } catch (error) {
      if (canonical) {void fetchData();setIsRateModalOpen(false);}
      toast.error(error instanceof Error && canonical ? error.message : "Failed to update rates!");
    } finally {
      setIsSavingRates(false);
    }
  };

  // 🚀 Download PNG Ledger
  const handleDownloadLedgerPNG = async () => {
    if (!ledgerReportRef.current) return;
    setIsDownloading(true);
    const toastId = toast.loading("Generating PNG Ledger...");
    try {
      const dataUrl = await toPng(ledgerReportRef.current, { quality: 1, backgroundColor: "#ffffff", pixelRatio: 2 });
      const link = document.createElement("a");
      link.href = dataUrl;
      link.download = `WorkExpense_Ledger_${selectedAssignee}_${selectedCountry}_${Date.now()}.png`;
      link.click();
      toast.success("Ledger downloaded successfully!", { id: toastId });
    } catch (error) {
      console.error(error);
      toast.error("Failed to download image", { id: toastId });
    } finally {
      setIsDownloading(false);
    }
  };

  // 🎨 Distinct Row / Card styling helper based on Work Status
  const getStatusColorStyle = (status: string) => {
    if (status === "Kafela Done") {
      return {
        rowBg: "bg-surface-emerald-50/90 hover:bg-surface-emerald-100/70 border-l-4 border-l-emerald-500",
        cardBg: "bg-surface-emerald-50/90 border-2 border-line-emerald-300 shadow-sm",
        selectBg: "bg-emerald-700 text-white border-emerald-800 focus:ring-emerald-700 font-bold",
        badge: "bg-surface-emerald-100 text-ink-emerald-800 border-line-emerald-300"
      };
    }
    if (status === "In Work") {
      return {
        rowBg: "bg-surface-blue-50/90 hover:bg-surface-blue-100/70 border-l-4 border-l-blue-500",
        cardBg: "bg-surface-blue-50/90 border-2 border-line-blue-300 shadow-sm",
        selectBg: "bg-action-blue-600 text-white border-blue-700 focus:ring-blue-600 font-bold",
        badge: "bg-surface-blue-100 text-ink-blue-800 border-line-blue-300"
      };
    }
    return {
      rowBg: "bg-surface-white hover:bg-surface-slate-50 border-l-4 border-l-slate-300",
      cardBg: "bg-surface-white border border-line-slate-200",
      selectBg: "bg-surface-slate-100 text-ink-slate-700 border-line-slate-300 focus:ring-slate-400 font-bold",
      badge: "bg-surface-slate-100 text-ink-slate-600 border-line-slate-300"
    };
  };

  if(workspace && (ratesFailed||balanceError))return <p role="alert">কোম্পানির কাজের হিসাব যাচাই করা যায়নি। <button type="button" onClick={()=>void (ratesFailed?fetchRates():fetchData())}>আবার চেষ্টা করুন</button></p>;
  if(workspace && loading)return <p role="status">কোম্পানির কাজের হিসাব লোড হচ্ছে…</p>;
  if (canonical && (!balances || balanceError)) return <div className="p-6" role="status">
    {balanceError ? <>Could not verify the AL ISLAH work ledger. <button type="button" onClick={() => void fetchData()}>Retry</button></> : 'Loading ledger…'}
  </div>;

  function openAssignment() {
    if (!canonical) setIsAssignModalOpen(true);
    else if (canOpenMaster) router.push(workflowLink);
    else toast('Master Workflow → Flight / Ticket: ask the Master owner to assign the passenger.');
  }
  return (
    <div className="w-full flex flex-col min-h-screen bg-surface-f8fafc pb-24 font-sans text-ink-slate-800">

      {/* 🌟 Header Bar */}
      <div className="bg-surface-white shadow-xs border-b sticky top-0 z-20 px-4 py-4 print:hidden">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs print:text-[10px] font-black uppercase text-ink-indigo-600 tracking-widest">
              <span>Accounts</span>
              <span>/</span>
              <span>KSA Operations</span>
            </div>
            <h2 className="text-xl md:text-2xl font-black text-ink-slate-900 tracking-tight flex items-center gap-2 mt-0.5">
              <span>🇸🇦</span> KSA Work Expense Ledger
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
            {canonical && canOpenMaster && <a href={masterLedger + '&rep=' + encodeURIComponent(selectedAssignee)} className="font-bold text-ink-indigo-700">Master Work Expense ↗</a>}
            <button
              disabled={!!workspace&&!selectedAssignee} onClick={openAssignment}
              className="bg-surface-indigo-50 hover:bg-surface-indigo-100 text-ink-indigo-700 border border-line-indigo-200 font-bold text-xs md:text-sm px-3.5 py-2 rounded-xl transition flex items-center gap-1.5 active:scale-95 cursor-pointer"
            >
              <UserPlus size={16} /> {canonical ? "Flight / Ticket" : "+ Assign Passport"}
            </button>

            <button
              disabled={!!workspace&&!selectedAssignee || canonical && (loading || !currentBalance || currentBalance.due <= 0)} onClick={() => setIsPaymentModalOpen(true)}
              className="bg-action-emerald-600 hover:bg-emerald-700 text-white font-black text-xs md:text-sm px-4 py-2 rounded-xl shadow-md transition flex items-center gap-1.5 active:scale-95 cursor-pointer"
            >
              <Plus size={16} /> Pay to {selectedAssignee}
            </button>

            <button
              onClick={handleOpenRateModal} disabled={canonical && (loading || balanceError)}
              className="bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs md:text-sm px-3.5 py-2 rounded-xl shadow-xs transition flex items-center gap-1.5 active:scale-95 cursor-pointer"
            >
              <Settings size={16} /> Rate Settings
            </button>

            {/* 🚀 New Download PNG Button */}
            <button
              onClick={handleDownloadLedgerPNG}
              disabled={isDownloading}
              className="p-2 bg-surface-slate-100 hover:bg-surface-slate-200 text-ink-slate-700 rounded-xl transition cursor-pointer flex items-center gap-1.5 font-bold text-xs md:text-sm px-3.5 py-2 disabled:opacity-50"
              title="Download PNG Ledger"
            >
              {isDownloading ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
              <span className="hidden sm:inline">Download PNG</span>
            </button>

            <button
              onClick={() => window.print()}
              className="p-2 bg-surface-slate-100 hover:bg-surface-slate-200 text-ink-slate-700 rounded-xl transition cursor-pointer"
              title="Print Statement"
            >
              <Printer size={16} />
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto w-full px-4 pt-4 space-y-5">

        {/* 👤 Assign Person Selector Tabs with Live Count Badge */}
        <div className="flex bg-surface-white p-2 rounded-2xl border border-line-slate-200 shadow-xs overflow-x-auto gap-2 print:hidden">
          {rates.map((r) => {
            const isSelected = r.assignee_name.toUpperCase() === selectedAssignee.toUpperCase();
            const count = assigneeCounts[r.assignee_name] || 0;

            return (
              <button
                key={r.assignee_name}
                onClick={() => {if(canonical && r.assignee_name !== selectedAssignee){setBalances(null);setLoading(true);}setSelectedAssignee(r.assignee_name);setIsPaymentModalOpen(false);setPaymentAmount('');setPaymentNote('');}}
                className={`flex-1 min-w-[140px] py-2.5 px-4 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center justify-between gap-3 cursor-pointer ${
                  isSelected
                    ? "bg-action-indigo-600 text-white shadow-md shadow-line-indigo-200 scale-100"
                    : "text-ink-slate-700 hover:bg-surface-slate-100 border border-transparent"
                }`}
              >
                <div className="text-left">
                  <span className="text-sm font-black block">{r.assignee_name}</span>
                  <span className={`text-xs print:text-[9px] font-medium block ${isSelected ? "text-indigo-200" : "text-ink-slate-600"}`}>
                    Work: {r.work_amount || 0} | Kafala: {r.kafala_amount || 0}
                  </span>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-xs font-black ${
                  isSelected ? "bg-surface-white text-ink-indigo-700" : "bg-surface-slate-100 text-ink-slate-700"
                }`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* 🧮 Financial Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-surface-white border border-line-slate-200 p-4 md:p-5 rounded-2xl shadow-xs flex flex-col justify-between">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-xs print:text-[10px] md:text-xs font-bold uppercase tracking-wider text-ink-slate-600">Total Candidates</p>
                <h3 className="text-2xl md:text-3xl font-black text-ink-slate-900 mt-1">{canonical ? (currentBalance?.total ?? 0) : candidates.length}</h3>
              </div>
              <span className="p-2.5 bg-surface-blue-50 text-ink-blue-700 rounded-xl">
                <UserCheck size={20} />
              </span>
            </div>
            <p className="text-xs print:text-[10px] text-ink-slate-500 font-semibold mt-2">
              Assigned under {selectedAssignee}
            </p>
          </div>

          <div className="bg-surface-white border border-line-slate-200 p-4 md:p-5 rounded-2xl shadow-xs flex flex-col justify-between">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-xs print:text-[10px] md:text-xs font-bold uppercase tracking-wider text-ink-slate-600">Total Payable Bill</p>
                <h3 className="text-2xl md:text-3xl font-black text-ink-indigo-700 mt-1">
                  {totalBill.toLocaleString()} BDT
                </h3>
              </div>
              <span className="p-2.5 bg-surface-indigo-50 text-ink-indigo-600 rounded-xl">
                <Building2 size={20} />
              </span>
            </div>
            <p className="text-xs print:text-[10px] text-ink-slate-500 font-semibold mt-2">
              Work & Kafala Total Expenses
            </p>
          </div>

          <div className="bg-surface-white border border-line-slate-200 p-4 md:p-5 rounded-2xl shadow-xs flex flex-col justify-between">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-xs print:text-[10px] md:text-xs font-bold uppercase tracking-wider text-ink-slate-600">Total Paid Out</p>
                <h3 className="text-2xl md:text-3xl font-black text-ink-emerald-700 mt-1">
                  {totalPaid.toLocaleString()} BDT
                </h3>
              </div>
              <span className="p-2.5 bg-surface-emerald-50 text-ink-emerald-700 rounded-xl">
                <CheckCircle2 size={20} />
              </span>
            </div>
            <p className="text-xs print:text-[10px] text-ink-slate-500 font-semibold mt-2">
              {canonical ? "All recorded payments" : <>Across {payments.length} Payment Transactions</>}
            </p>
          </div>

          <div className={`p-4 md:p-5 rounded-2xl shadow-md text-white flex flex-col justify-between ${
            netDue > 0 ? "bg-gradient-to-br from-rose-600 to-red-600" : "bg-gradient-to-br from-emerald-600 to-teal-700"
          }`}>
            <div className="flex justify-between items-start">
              <div>
                <p className="text-xs print:text-[10px] md:text-xs font-bold uppercase tracking-widest text-white/80">
                  {netDue > 0 ? "Current Net Due" : "All Accounts Cleared"}
                </p>
                <h3 className="text-2xl md:text-3xl font-black mt-1">
                  {netDue.toLocaleString()} BDT
                </h3>
              </div>
              <span className="p-2.5 bg-white/20 rounded-xl">
                <Wallet size={20} />
              </span>
            </div>
            <p className="text-xs print:text-[10px] text-white/90 font-medium mt-2">
              Remaining balance for {selectedAssignee}
            </p>
          </div>
        </div>

        {/* 🔍 Search & Multi-Filters (Office & Status) */}
        <div className="bg-surface-white border border-line-slate-200 p-3.5 rounded-2xl shadow-xs flex flex-col sm:flex-row justify-between items-center gap-3 print:hidden">
          <div className="relative w-full sm:w-80">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-slate-600" size={16} />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search Candidate, Passport, Office..."
              className="w-full pl-10 pr-4 py-2 bg-surface-slate-50 border border-line-slate-200 rounded-xl text-xs md:text-sm font-bold outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {/* 🏢 Office Filter */}
            <select
              value={officeFilter}
              onChange={(e) => setOfficeFilter(e.target.value)}
              className="px-3 py-2 bg-surface-indigo-50 border border-line-indigo-200 rounded-xl text-xs font-black text-ink-indigo-700 outline-none cursor-pointer"
            >
              <option value="ALL">All Offices</option>
              {workspace?[...new Set(candidates.map(p=>getOfficeName(p)))].map(name=><option key={name} value={name}>{name}</option>):<><option value="AL ISLAH INT">AL ISLAH INT</option><option value="THAWABET">THAWABET</option></>}
            </select>

            {/* 📊 Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 bg-surface-slate-50 border border-line-slate-200 rounded-xl text-xs font-black text-ink-slate-700 outline-none cursor-pointer"
            >
              <option value="ALL">All Statuses ({processedCandidates.length})</option>
              <option value="In Room">In Room (0 BDT)</option>
              <option value="In Work">In Work (Work Cost)</option>
              <option value="Kafela Done">{canonical ? "Kafala confirmed" : "Kafela Done (Full Package)"}</option>
              {!canonical && <option value="PAID">Payment Completed</option>}
              {!canonical && <option value="DUE">Due Remaining</option>}
            </select>

            <button
              onClick={fetchData}
              className="p-2 bg-surface-slate-100 hover:bg-surface-slate-200 rounded-xl text-ink-slate-700 transition cursor-pointer"
              title="Refresh Data"
            >
              <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            </button>
          </div>
        </div>

        {/* 📋 Candidates Table Area */}
        <div className="bg-surface-white border border-line-slate-200 rounded-2xl shadow-xs overflow-hidden print:hidden">
          <div className="p-4 bg-surface-slate-50 border-b border-line-slate-200 flex justify-between items-center">
            <div>
              <h3 className="font-black text-ink-slate-800 uppercase text-xs tracking-wider">
                {canonical ? "Registered passengers" : "Candidates"} under {selectedAssignee} ({filteredCandidates.length})
              </h3>
              <p className="text-xs print:text-[10px] text-ink-slate-600 font-bold">
                Rates: Work = {currentPersonRate.work_amount || 0} BDT | Kafala = {currentPersonRate.kafala_amount || 0} BDT
              </p>
            </div>
          </div>

          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3">
              <Loader2 className="animate-spin text-ink-indigo-600" size={36} />
              <p className="text-xs font-bold text-ink-slate-600 uppercase tracking-widest">Loading records...</p>
            </div>
          ) : filteredCandidates.length === 0 ? (
            <div className="py-16 text-center text-ink-slate-600 text-sm font-bold flex flex-col items-center justify-center gap-3">
              <p>No candidates found under {selectedAssignee}.</p>
              <button
                disabled={!!workspace&&!selectedAssignee} onClick={openAssignment}
                className="bg-action-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-4 py-2 rounded-xl transition flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Plus size={14} /> {canonical ? "Flight / Ticket" : "+ Assign Passport Now"}
              </button>
            </div>
          ) : (
            <>
              {/* 🖥️ Desktop Table View */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs whitespace-nowrap border-collapse">
                  <thead className="bg-surface-slate-100 text-ink-slate-700 font-black text-xs print:text-[10px] uppercase tracking-wider border-b border-line-slate-200">
                    <tr>
                      <th className="px-4 py-3 text-center w-10">SL</th>
                      <th className="px-5 py-3 text-ink-slate-900 font-black">Candidate Name</th>
                      <th className="px-4 py-3 text-ink-blue-700 font-black">Passport No</th>
                      <th className="px-4 py-3 text-ink-indigo-700 font-black">Office</th>
                      <th className="px-4 py-3 text-center">Work Status</th>
                      <th className="px-4 py-3 text-right">Work Cost</th>
                      <th className="px-4 py-3 text-right">Kafala Cost</th>
                      <th className="px-4 py-3 text-right">Total Bill</th>
                      <th className="px-4 py-3 text-center">Payment Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-slate-200">
                    {filteredCandidates.map((c, idx) => {
                      const isFullyPaid = c.candidateTotalBill > 0 && c.dueForThisCandidate === 0;
                      const isPartial = c.dueForThisCandidate > 0 && c.paidForThisCandidate > 0;
                      const style = getStatusColorStyle(c.ksaStatus);

                      return (
                        <tr key={c.id} className={`transition-colors ${style.rowBg}`}>
                          <td className="px-4 py-2.5 text-center font-bold text-ink-slate-600">
                            {idx + 1}
                          </td>

                          {/* 1. Candidate Name */}
                          <td className="px-5 py-2.5">
                            <p className="font-black text-ink-slate-900 uppercase text-xs">
                              {c.name || "N/A"}
                            </p>
                            <p className="text-xs print:text-[10px] text-ink-slate-500 font-semibold mt-0.5">
                              Staff: {c.staff || "-"}
                            </p>
                          </td>

                          {/* 2. Passport No */}
                          <td className="px-4 py-2.5 font-mono font-black text-ink-blue-700 text-xs">
                            🛂 {c.passport_no || "N/A"}
                            {c.iqama_no && (
                              <span className="block text-xs print:text-[9px] text-ink-emerald-800 font-bold font-mono">
                                IQ: {c.iqama_no}
                              </span>
                            )}
                          </td>

                          {/* 🚀 3. Combined Work Category & Office Column */}
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-1.5 leading-none">
                              <span className={`text-xs print:text-[10px] font-black uppercase px-2 py-1 rounded-lg border shadow-2xs shrink-0 ${
                                c.officeName === "THAWABET"
                                  ? "bg-surface-purple-50 text-ink-purple-700 border-line-purple-200"
                                  : "bg-surface-indigo-50 text-ink-indigo-700 border-line-indigo-200"
                              }`}>
                                {c.officeName}
                              </span>
                            </div>
                          </td>

                          {/* Dynamic Color Work Status Selector */}
                          <td className="px-4 py-2.5 text-center">
                            <select
                              value={c.ksaStatus}
                              disabled={workspace?.requiresDepartureCommand || canonical && (c.canonicalCharge?.managedTicket || !c.canonicalCharge?.legacy || c.canonicalCharge?.left || c.canonicalCharge?.completed)}
                              onChange={(e) => handleUpdateStatus(c.id, e.target.value)}
                              title={workspace?.requiresDepartureCommand?"Departure service authorization required":canonical && c.canonicalCharge?.managedTicket ? "Managed in Master Work Expense" : undefined}
                              className={`px-3 py-1.5 rounded-xl font-black text-xs uppercase border outline-none cursor-pointer shadow-xs transition-all ${style.selectBg}`}
                            >
                              <option value="In Room">In Room (0 BDT)</option>
                              {canonical && !["In Room","In Work","Kafela Done"].includes(c.ksaStatus) && <option value={c.ksaStatus}>{c.ksaStatus}</option>}
                              <option value="In Work">In Work</option>
                              <option value="Kafela Done">Kafela Done</option>
                            </select>
                            {canonical && c.canonicalCharge?.legacyKafalaUnbilled && <small className="block">Confirmed · no historical Kafala bill</small>}
                          </td>

                          {/* Cost Breakdowns */}
                          <td className="px-4 py-2.5 text-right font-mono font-bold text-ink-slate-700">
                            {c.workCost > 0 ? `${c.workCost.toLocaleString()} BDT` : "-"}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-bold text-ink-slate-700">
                            {c.kafalaCost > 0 ? `${c.kafalaCost.toLocaleString()} BDT` : "-"}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-black text-ink-slate-900 text-sm">
                            {c.candidateTotalBill > 0 ? `${c.candidateTotalBill.toLocaleString()} BDT` : "-"}
                          </td>

                          {/* FIFO Payment Status */}
                          <td className="px-4 py-2.5 text-center">
                            {canonical ? <span>Representative account</span> : c.candidateTotalBill === 0 ? (
                              <span className="text-xs print:text-[10px] font-bold text-ink-slate-600 bg-surface-white/80 border border-line-slate-200 px-2.5 py-1 rounded-lg">
                                No Cost (In Room)
                              </span>
                            ) : isFullyPaid ? (
                              <span className="inline-flex items-center gap-1 text-xs print:text-[11px] font-black text-ink-emerald-800 bg-surface-emerald-100 px-2.5 py-1 rounded-lg border border-line-emerald-300 shadow-2xs">
                                <CheckCircle2 size={13} /> Payment Complete
                              </span>
                            ) : isPartial ? (
                              <div className="flex flex-col items-center leading-tight">
                                <span className="text-xs print:text-[10px] font-black text-ink-amber-900 bg-surface-amber-100 px-2 py-0.5 rounded border border-line-amber-300">
                                  Partial Paid ({c.paidForThisCandidate.toLocaleString()} BDT)
                                </span>
                                <span className="text-xs print:text-[10px] font-black text-ink-red-700 mt-0.5">
                                  Due: {c.dueForThisCandidate.toLocaleString()} BDT
                                </span>
                              </div>
                            ) : (
                              <span className="text-xs print:text-[11px] font-black text-ink-rose-800 bg-surface-rose-100 px-2.5 py-1 rounded-lg border border-line-rose-300">
                                Due: {c.dueForThisCandidate.toLocaleString()} BDT
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>

                  <tfoot className="bg-slate-900 text-white font-black text-xs border-t-2 border-slate-900">
                    <tr>
                      <td colSpan={7} className="px-4 py-3.5 text-right uppercase tracking-wider text-slate-300">
                        Total Bill for {selectedAssignee}:
                      </td>
                      <td className="px-4 py-3.5 text-right text-sm font-mono text-indigo-300">
                        {totalBill.toLocaleString()} BDT
                      </td>
                      <td colSpan={2} className="px-4 py-3.5 text-center text-sm font-mono text-ink-red-400">
                        Net Due: {netDue.toLocaleString()} BDT
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* 📱 Mobile Card View with Dynamic Status Color Coding */}
              <div className="grid grid-cols-1 gap-3.5 p-3.5 md:hidden">
                {filteredCandidates.map((c, idx) => {
                  const isFullyPaid = c.candidateTotalBill > 0 && c.dueForThisCandidate === 0;
                  const isPartial = c.dueForThisCandidate > 0 && c.paidForThisCandidate > 0;
                  const style = getStatusColorStyle(c.ksaStatus);

                  return (
                    <div
                      key={c.id}
                      className={`p-4 rounded-2xl flex flex-col gap-3 transition-all ${style.cardBg}`}
                    >
                      {/* Top Row: SL, Name, Office */}
                      <div className="flex justify-between items-start border-b border-black/5 pb-2.5">
                        <div>
                          <span className="text-xs print:text-[10px] font-black bg-slate-900 text-white px-2 py-0.5 rounded mr-1.5">
                            #{idx + 1}
                          </span>
                          <span className="font-black text-ink-slate-900 uppercase text-sm">
                            {c.name || "N/A"}
                          </span>
                          <p className="font-mono text-xs font-bold text-ink-blue-700 mt-0.5">
                            🛂 {c.passport_no || "N/A"} {c.iqama_no && `| IQ: ${c.iqama_no}`}
                          </p>
                        </div>

                        {/* Combined Office Badge */}
                        <span className={`text-xs print:text-[10px] font-black uppercase px-2 py-0.5 rounded border ${
                          c.officeName === "THAWABET"
                            ? "bg-surface-purple-50 text-ink-purple-700 border-line-purple-200"
                            : "bg-surface-indigo-50 text-ink-indigo-700 border-line-indigo-200"
                        }`}>
                          {c.officeName}
                        </span>
                      </div>

                      {/* Work Category Badge */}
                      <div className="flex justify-between items-center">
                        <span className="text-xs print:text-[10px] text-ink-slate-500 font-semibold">
                          Staff: {c.staff || "-"}
                        </span>
                      </div>

                      {/* Status Selector & Costs in Box */}
                      <div className="bg-surface-white/80 p-3 rounded-xl border border-black/5 space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="text-xs print:text-[10px] font-bold text-ink-slate-500 uppercase">Work Status</span>
                          <select
                            value={c.ksaStatus}
                              disabled={workspace?.requiresDepartureCommand || canonical && (c.canonicalCharge?.managedTicket || !c.canonicalCharge?.legacy || c.canonicalCharge?.left || c.canonicalCharge?.completed)}
                            onChange={(e) => handleUpdateStatus(c.id, e.target.value)}
                              title={workspace?.requiresDepartureCommand?"Departure service authorization required":canonical && c.canonicalCharge?.managedTicket ? "Managed in Master Work Expense" : undefined}
                            className={`px-2.5 py-1 rounded-lg font-black text-xs print:text-[11px] uppercase border outline-none ${style.selectBg}`}
                          >
                            <option value="In Room">In Room</option>
                            {canonical && !["In Room","In Work","Kafela Done"].includes(c.ksaStatus) && <option value={c.ksaStatus}>{c.ksaStatus}</option>}
                              <option value="In Work">In Work</option>
                            <option value="Kafela Done">Kafela Done</option>
                          </select>
                        </div>

                        <div className="grid grid-cols-3 gap-1 pt-2 border-t border-dashed border-line-slate-200 text-center font-mono">
                          <div>
                            <span className="text-xs print:text-[9px] text-ink-slate-600 block uppercase">Work</span>
                            <span className="text-xs font-bold text-ink-slate-700">{c.workCost || 0}</span>
                          </div>
                          <div>
                            <span className="text-xs print:text-[9px] text-ink-slate-600 block uppercase">Kafala</span>
                            <span className="text-xs font-bold text-ink-slate-700">{c.kafalaCost || 0}</span>
                          </div>
                          <div>
                            <span className="text-xs print:text-[9px] text-ink-slate-600 block uppercase">Total</span>
                            <span className="text-xs font-black text-ink-slate-900">{c.candidateTotalBill || 0}</span>
                          </div>
                        </div>
                      </div>

                      {/* Footer: Payment Status & Unassign Action */}
                      <div className="flex justify-between items-center pt-1">
                        <div>
                          {canonical ? <span>Representative account</span> : c.candidateTotalBill === 0 ? (
                            <span className="text-xs print:text-[10px] font-bold text-ink-slate-600">In Room (No Cost)</span>
                          ) : isFullyPaid ? (
                            <span className="text-xs print:text-[11px] font-black text-ink-emerald-700 flex items-center gap-1">
                              <CheckCircle2 size={13} /> Payment Complete
                            </span>
                          ) : isPartial ? (
                            <span className="text-xs print:text-[10px] font-black text-ink-amber-800">
                              Partial (Due: {c.dueForThisCandidate.toLocaleString()} BDT)
                            </span>
                          ) : (
                            <span className="text-xs print:text-[10px] font-black text-ink-rose-700">
                              Due: {c.dueForThisCandidate.toLocaleString()} BDT
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* 💳 Payment History Table */}
        <div className="bg-surface-white border border-line-slate-200 rounded-2xl shadow-xs overflow-hidden print:hidden">
          <div className="p-4 bg-surface-slate-50 border-b border-line-slate-200 flex justify-between items-center">
            <h3 className="font-black text-ink-slate-800 uppercase text-xs tracking-wider flex items-center gap-1.5">
              <DollarSign size={16} className="text-ink-emerald-700" />
              Payment records to {selectedAssignee}
            </h3>
            <span className="text-xs font-black text-ink-emerald-700 bg-surface-emerald-50 px-2.5 py-1 rounded-lg border border-line-emerald-200">
              Total Paid: {totalPaid.toLocaleString()} BDT
            </span>
          </div>

          {payments.length === 0 ? (
            <p className="text-center py-10 text-xs font-bold text-ink-slate-600">
              No payments recorded yet. Click &quot;Pay to {selectedAssignee}&quot; above to add payment.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs whitespace-nowrap">
                <thead className="bg-surface-slate-100 text-ink-slate-600 font-black text-xs print:text-[10px] uppercase border-b">
                  <tr>
                    <th className="px-4 py-3 text-center w-10">#</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Method</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3">Note</th>
                    <th className="px-4 py-3 text-center w-16">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-slate-100">
                  {payments.map((p, idx) => (
                    <tr key={p.id} className="hover:bg-surface-slate-50">
                      <td className="px-4 py-3 text-center text-ink-slate-600 font-bold">{idx + 1}</td>
                      <td className="px-4 py-3 font-mono font-bold text-ink-slate-700">{p.date}</td>
                      <td className="px-4 py-3 font-bold text-ink-slate-600">
                        <span className="bg-surface-slate-100 px-2 py-0.5 rounded text-xs print:text-[10px] uppercase">
                          {p.payment_method}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-black text-ink-emerald-700 text-sm">
                        {Number(p.amount).toLocaleString()} BDT
                      </td>
                      <td className="px-4 py-3 text-ink-slate-600 font-medium">{p.note || "-"}</td>
                      <td className="px-4 py-3 text-center">

                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* 🚀 HIDDEN PRINTABLE REPORT TEMPLATE */}
      <div className="absolute left-[-9999px] top-0 pointer-events-none">
        <div ref={ledgerReportRef} className="theme-paper w-[1000px] bg-surface-white p-12 font-sans" style={{ width: '1000px', backgroundColor: '#ffffff' }}>
          <div className="text-center mb-8 border-b-4 border-indigo-900 pb-6">
              <h1 className="text-5xl font-black text-ink-indigo-900 uppercase tracking-wider">{workspace?.name??"AL ISLAH INT."}</h1>
              <p className="text-xl font-bold text-ink-gray-600 mt-2 tracking-widest uppercase">{workspace?.license??"RL - 1628"}</p>
              <h2 className="text-2xl font-bold text-ink-gray-800 mt-4 bg-surface-indigo-50 inline-block px-6 py-2 rounded-xl border border-line-indigo-200">
                  Work Expense Ledger: {selectedAssignee} ({selectedCountry})
              </h2>
          </div>

          <table className="w-full border-collapse border-2 border-gray-400 mt-4">
              <thead>
                  <tr className="bg-surface-gray-200 text-ink-gray-900 text-sm uppercase tracking-wider">
                      <th className="border border-gray-400 p-3 text-center font-black w-[50px]">SL</th>
                      <th className="border border-gray-400 p-3 font-black">Candidate Name</th>
                      <th className="border border-gray-400 p-3 font-black text-center">Passport No</th>
                      <th className="border border-gray-400 p-3 font-black text-center">Status</th>
                      <th className="border border-gray-400 p-3 font-black text-right">Work Cost</th>
                      <th className="border border-gray-400 p-3 font-black text-right">Kafala Cost</th>
                      <th className="border border-gray-400 p-3 font-black text-right">Total Bill</th>
                      <th className="border border-gray-400 p-3 font-black text-right">Due</th>
                  </tr>
              </thead>
              <tbody>
                  {filteredCandidates.map((c, idx) => (
                      <tr key={c.id} className={idx % 2 === 0 ? 'bg-surface-white' : 'bg-surface-gray-50'}>
                          <td className="border border-line-gray-300 p-3 text-center font-bold text-ink-gray-600">{idx + 1}</td>
                          <td className="border border-line-gray-300 p-3 font-black text-ink-gray-800 uppercase">{c.name}</td>
                          <td className="border border-line-gray-300 p-3 text-center font-mono font-bold text-ink-blue-700">{c.passport_no}</td>
                          <td className="border border-line-gray-300 p-3 text-center font-bold text-ink-gray-700">{c.ksaStatus}</td>
                          <td className="border border-line-gray-300 p-3 text-right font-bold text-ink-gray-700">{c.workCost.toLocaleString()}</td>
                          <td className="border border-line-gray-300 p-3 text-right font-bold text-ink-gray-700">{c.kafalaCost.toLocaleString()}</td>
                          <td className="border border-line-gray-300 p-3 text-right font-black text-ink-indigo-700">{c.candidateTotalBill.toLocaleString()}</td>
                          <td className="border border-line-gray-300 p-3 text-right font-black text-ink-red-600">{canonical ? "—" : c.dueForThisCandidate.toLocaleString()}</td>
                      </tr>
                  ))}
              </tbody>
              <tfoot className="bg-surface-gray-100 font-black text-sm uppercase">
                  <tr>
                      <td colSpan={6} className="border border-gray-400 p-3 text-right">{canonical ? "Representative total:" : "Total:"}</td>
                      <td className="border border-gray-400 p-3 text-right text-ink-indigo-700">{totalBill.toLocaleString()} ৳</td>
                      <td className="border border-gray-400 p-3 text-right text-ink-red-700">{netDue.toLocaleString()} ৳</td>
                  </tr>
              </tfoot>
          </table>

          <div className="mt-6 border-2 border-indigo-900 p-4 rounded-xl flex justify-between items-center bg-surface-indigo-50">
              <div>
                  <p className="text-sm font-bold text-ink-gray-600">Total Paid Amount</p>
                  <p className="text-2xl font-black text-ink-emerald-700">{totalPaid.toLocaleString()} ৳</p>
              </div>
              <div className="text-right">
                  <p className="text-sm font-bold text-ink-gray-600">Current Net Due</p>
                  <p className="text-2xl font-black text-ink-red-700">{netDue.toLocaleString()} ৳</p>
              </div>
          </div>

          <div className="mt-10 flex justify-between items-center text-ink-gray-500 font-bold border-t-2 border-line-gray-200 pt-6">
              <p className="text-lg">Total Records: <span className="text-ink-black font-black">{filteredCandidates.length}</span></p>
              <div className="text-right">
                  <p>Report Date: {new Date().toLocaleDateString('en-GB')}</p>
                  <p className="text-xs font-semibold mt-1 uppercase tracking-widest text-ink-gray-600">System Generated Report</p>
              </div>
          </div>
        </div>
      </div>

      {/* 🚀 Modal 1: Assign Passport */}
      {isAssignModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in">
          <div className="bg-surface-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95">
            <div className="bg-action-indigo-600 p-5 text-white flex justify-between items-center">
              <div>
                <h3 className="font-black text-base uppercase tracking-wide">
                  Assign Passport to {selectedAssignee}
                </h3>
                <p className="text-xs text-indigo-100 mt-0.5">
                  Search by Passport No or Name to assign
                </p>
              </div>
              <button onClick={() => setIsAssignModalOpen(false)} className="p-1.5 hover:bg-white/20 rounded-full cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Type Passport No or Name..."
                  value={searchPassportInput}
                  onChange={(e) => setSearchPassportInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSearchPassportToAssign()}
                  className="w-full p-3 bg-surface-slate-50 border border-line-slate-200 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-indigo-500 uppercase"
                />
                <button
                  type="button"
                  onClick={handleSearchPassportToAssign}
                  className="bg-action-indigo-600 text-white px-4 py-3 rounded-xl font-bold text-xs uppercase transition hover:bg-indigo-700 flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  {isSearchingPassport ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
                  Search
                </button>
              </div>

              {searchedPassports.length > 0 && (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {searchedPassports.map((p) => (
                    <div
                      key={p.id}
                      className="p-3 bg-surface-slate-50 border border-line-slate-200 rounded-xl flex justify-between items-center hover:bg-surface-slate-100 transition"
                    >
                      <div>
                        <p className="font-black text-ink-slate-800 text-xs uppercase">{p.name}</p>
                        <p className="font-mono text-xs print:text-[11px] text-ink-blue-700 font-bold">🛂 {p.passport_no}</p>
                        <p className="text-xs print:text-[10px] text-ink-slate-500">
                          Trade: {p.category || "General"} | Office: {getOfficeName(p)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAssignToCurrentPerson(p.id, p.name)}
                        className="bg-action-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg text-xs font-black transition active:scale-95 cursor-pointer shrink-0"
                      >
                        + Assign
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 🚀 Modal 2: Payment Entry */}
      {isPaymentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in">
          <div className="bg-surface-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95">
            <div className="bg-action-emerald-600 p-5 text-white flex justify-between items-center">
              <div>
                <h3 className="font-black text-base uppercase tracking-wide">
                  Pay to {selectedAssignee}
                </h3>
                <p className="text-xs text-emerald-100 mt-0.5">
                  Current Net Due: {netDue.toLocaleString()} BDT
                </p>
              </div>
              <button
                onClick={() => setIsPaymentModalOpen(false)}
                className="p-1.5 hover:bg-white/20 rounded-full cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddPayment} className="p-6 space-y-4 text-xs font-bold text-ink-slate-700">
              <div>
                <label className="block mb-1 text-xs print:text-[11px] font-black uppercase text-ink-slate-500">
                  Payment Amount (BDT) *
                </label>
                <input
                  type="number"
                  required
                  autoFocus
                  placeholder="e.g. 100000"
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  className="w-full p-3.5 bg-surface-slate-50 border border-line-slate-200 rounded-xl text-lg font-black text-ink-slate-900 outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1 text-xs print:text-[11px] font-black uppercase text-ink-slate-500">Date</label>
                  <input
                    type="date"
                    required
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full p-3 bg-surface-slate-50 border border-line-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-emerald-500 font-bold"
                  />
                </div>
                <div>
                  <label className="block mb-1 text-xs print:text-[11px] font-black uppercase text-ink-slate-500">Payment Method</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full p-3 bg-surface-slate-50 border border-line-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-emerald-500 font-bold cursor-pointer"
                  >
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="bKash / Nagad">bKash / Nagad</option>
                    <option value="Hawala / Hundi">Hawala / Hundi</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block mb-1 text-xs print:text-[11px] font-black uppercase text-ink-slate-500">Remarks / Note</label>
                <input
                  type="text"
                  placeholder={canonical ? "Payment reference" : "e.g. Advance for 3 candidates"}
                  value={paymentNote}
                  onChange={(e) => setPaymentNote(e.target.value)}
                  className="w-full p-3 bg-surface-slate-50 border border-line-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-emerald-500 font-bold"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmittingPayment}
                className="w-full py-3.5 bg-action-emerald-600 hover:bg-emerald-700 text-white font-black text-sm rounded-xl transition shadow-md flex items-center justify-center gap-2 cursor-pointer mt-2"
              >
                {isSubmittingPayment ? "Saving..." : "Confirm & Record Payment"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 🚀 Modal 3: Rate Settings */}
      {isRateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in">
          <div className="bg-surface-white w-full max-w-xl rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 max-h-[90vh] flex flex-col">
            <div className="bg-slate-900 p-5 text-white flex justify-between items-center shrink-0">
              <div className="flex items-center gap-2">
                <Settings size={20} className="text-ink-indigo-400" />
                <h3 className="font-black text-base uppercase tracking-wide">Assign Person Rate Settings</h3>
              </div>
              <button
                onClick={() => setIsRateModalOpen(false)}
                className="p-1.5 hover:bg-white/20 rounded-full cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto flex-1">
              <p className="text-xs text-ink-slate-500 font-medium">
                Configure Work Cost and Kafala Cost per person:
              </p>

              <div className="space-y-3">
                {editingRates.map((r, i) => (
                  <div key={r.assignee_name} className="bg-surface-slate-50 p-3.5 rounded-2xl border border-line-slate-200 flex flex-col sm:flex-row items-center gap-3">
                    <div className="w-full sm:w-28 font-black text-sm text-ink-slate-800 uppercase">
                      {r.assignee_name}
                    </div>

                    <div className="flex-1 w-full grid grid-cols-2 gap-2">
                      <div>
                        <span className="text-xs print:text-[10px] text-ink-slate-600 font-bold uppercase block mb-0.5">Work Cost</span>
                        <input
                          type="number"
                          value={r.work_amount}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value) || 0;
                            setEditingRates((prev) =>
                              prev.map((item, idx) => (idx === i ? { ...item, work_amount: val } : item))
                            );
                          }}
                          className="w-full p-2 bg-surface-white border border-line-slate-200 rounded-lg text-xs font-black text-ink-indigo-700 outline-none"
                        />
                      </div>
                      <div>
                        <span className="text-xs print:text-[10px] text-ink-slate-600 font-bold uppercase block mb-0.5">Kafala Cost</span>
                        <input
                          type="number"
                          value={r.kafala_amount}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value) || 0;
                            setEditingRates((prev) =>
                              prev.map((item, idx) => (idx === i ? { ...item, kafala_amount: val } : item))
                            );
                          }}
                          className="w-full p-2 bg-surface-white border border-line-slate-200 rounded-lg text-xs font-black text-ink-emerald-700 outline-none"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Add New Assign Person */}
              <div className="pt-3 border-t border-line-slate-200">
                <p className="text-xs font-black uppercase text-ink-slate-700 mb-2">+ Add New Assign Person</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    placeholder="NAME (e.g. SANY)"
                    value={newAssigneeName}
                    onChange={(e) => setNewAssigneeName(e.target.value)}
                    className="p-2.5 bg-surface-slate-50 border border-line-slate-200 rounded-xl text-xs font-bold uppercase outline-none"
                  />
                  <input
                    type="number"
                    placeholder="Work Cost"
                    value={newWorkAmount}
                    onChange={(e) => setNewWorkAmount(e.target.value)}
                    className="p-2.5 bg-surface-slate-50 border border-line-slate-200 rounded-xl text-xs font-bold outline-none"
                  />
                  <input
                    type="number"
                    placeholder="Kafala Cost"
                    value={newKafalaAmount}
                    onChange={(e) => setNewKafalaAmount(e.target.value)}
                    className="p-2.5 bg-surface-slate-50 border border-line-slate-200 rounded-xl text-xs font-bold outline-none"
                  />
                </div>
              </div>

              <div className="pt-3">
                <button
                  type="button"
                  onClick={handleSaveRates}
                  disabled={isSavingRates}
                  className="w-full py-3.5 bg-action-indigo-600 hover:bg-indigo-700 text-white font-black text-xs uppercase tracking-wider rounded-xl transition shadow-md flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isSavingRates ? "Saving..." : "Save All Rate Changes"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
