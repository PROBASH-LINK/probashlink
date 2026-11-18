"use client";

import { useState, useMemo, useRef, useCallback, useId } from "react";
import {useQuery} from '@tanstack/react-query';
import {visaLedgerRow, visaLedgerSource, type VisaLedgerRow} from './expense-records';
import { supabase as legacySupabase } from "@/lib/supabase";
import toast from "react-hot-toast";

import { Plus, Search, Printer, RefreshCw, Wallet, ArrowDownLeft, ArrowUpRight, Calendar, X, Edit3, Loader2, ChevronLeft, ChevronRight, ArrowUpDown, Building2 } from "lucide-react";

const ITEMS_PER_PAGE = 10;

import type {KsaWorkspace} from '@/lib/company-finance/ksa-client';
type PartyType = string;

export default function KsaVisaExpensePage(props:{workspace?:KsaWorkspace;initialSupplier?:string|null}={}) {
  return <VisaExpenseContent key={props.workspace?.company??'alislah'} {...props}/>;
}
function VisaExpenseContent({workspace,initialSupplier}:{workspace?:KsaWorkspace;initialSupplier?:string|null}) {
  const queryInstance=useId();
  const supabase=workspace?.client??legacySupabase;
  const [selectedParty, setSelectedParty] = useState<PartyType>(initialSupplier&&workspace?.parties.includes(initialSupplier)?initialSupplier:workspace?.parties[0]??(workspace?"":"SANAULLAH"));
  const [ledger, setLedger] = useState<VisaLedgerRow[]>([]);
  const [partyCounts, setPartyCounts] = useState<Record<string,number>>({ SANAULLAH: 0, DHRUBO: 0 });
  const [loading, setLoading] = useState(true);
  const [ledgerFailed,setLedgerFailed]=useState(false);
  const generation=useRef(0);

  // Filters & Controls
  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [bankFilter, setBankFilter] = useState("ALL");
  const [viewMode, setViewMode] = useState<"table" | "card">("table");
  const [currentPage, setCurrentPage] = useState(1);
  const [sortOrder, setSortOrder] = useState<"desc" | "asc">("desc");

  // Modal States
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<VisaLedgerRow | null>(null);
  const [formData, setFormData] = useState({
    date: new Date().toISOString().split("T")[0],
    subject: "",
    send_by: "",
    received_by: "",
    amount: "",
    is_payment: true,
    note: ""
  });
  const [isSaving, setIsSaving] = useState(false);
  const printRef = useRef<HTMLDivElement>(null);

  if(workspace&&!workspace.parties.includes(selectedParty)&&selectedParty!==(workspace.parties[0]??""))setSelectedParty(workspace.parties[0]??"");
  // 1. Fetch Party Counts (for Tab Badges)
  const fetchCounts = useCallback(async () => {
    try {
      const { data } = await supabase
        .from("due_payment_ledger")
        .select("party");

      if (data) {
        const counts:Record<string,number> = {};
        data.forEach((row) => {
          if(typeof row.party!=='string')throw Error('Ledger party could not be verified.');
          counts[row.party]=(counts[row.party]??0)+1;
        });
        setPartyCounts(counts);
      }
    } catch (err) {
      console.error(err);
    }
  }, [supabase]);

  // 2. Fetch Ledger Data for Selected Party
  const fetchLedger = useCallback(async () => {
    const request=++generation.current;
    workspace?.client.refresh();
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("due_payment_ledger")
        .select("*")
        .eq("party", selectedParty)
        .order("date", { ascending: true })
        .order("id", { ascending: true });

      if (error||!data) throw error??Error("Ledger unavailable");
      if(request!==generation.current)return;
      setLedger(data.map(visaLedgerRow));setLedgerFailed(false);
      fetchCounts();
    } catch (err) {
      if(request!==generation.current)return;
      setLedgerFailed(true);
      console.error("Fetch Error:", err);
      toast.error("Failed to load records from database!");
    } finally {
      if(request===generation.current)setLoading(false);
    }
  }, [selectedParty, fetchCounts, supabase, workspace]);

  useQuery({queryKey:['ksa-visa-expense',queryInstance,workspace?.company??'alislah',selectedParty],queryFn:async()=>{await fetchLedger();return true;},retry:false,refetchOnWindowFocus:false});

  // 3. Overall Statistics Calculation
  const stats = useMemo(() => {
    let totalVisaBill = 0;
    let totalPaid = 0;
    let cancelledCount = 0;

    ledger.forEach((item) => {
      const amt = Number(item.amount) || 0;
      if (amt > 0) {
        totalVisaBill += amt;
      } else if (amt < 0) {
        totalPaid += Math.abs(amt);
      } else {
        cancelledCount++;
      }
    });

    const netDue = totalVisaBill - totalPaid;
    const advanceAmount = workspace?(workspace.advances[selectedParty]??0):selectedParty === "SANAULLAH" ? 2000000 : 0; // SANAULLAH's Advance: 20,00,000 BDT

    return {
      totalVisaBill,
      totalPaid,
      netDue,
      advanceAmount,
      totalEntries: ledger.length,
      cancelledCount
    };
  }, [ledger, selectedParty, workspace]);

  // 4. Filtering and Sorting Logic
  const filteredLedger = useMemo(() => {
    const result = ledger.filter((item) => {
      const amt = Number(item.amount) || 0;

      if (typeFilter === "VISA_BILL" && amt <= 0) return false;
      if (typeFilter === "PAYMENT" && amt >= 0) return false;
      if (typeFilter === "CANCELLED" && amt !== 0) return false;

      if (bankFilter !== "ALL") {
        const recv = (item.received_by || "").toUpperCase();
        if (!recv.includes(bankFilter.toUpperCase())) return false;
      }

      if (searchTerm.trim() !== "") {
        const term = searchTerm.toLowerCase();
        const dateStr = item.date || "";
        const subject = (item.subject || "").toLowerCase();
        const sendBy = (item.send_by || "").toLowerCase();
        const recvBy = (item.received_by || "").toLowerCase();
        const note = (item.note || "").toLowerCase();
        const amtStr = String(item.amount);

        return (
          dateStr.includes(term) ||
          subject.includes(term) ||
          sendBy.includes(term) ||
          recvBy.includes(term) ||
          note.includes(term) ||
          amtStr.includes(term)
        );
      }

      return true;
    });

    return result.sort((a, b) => {
      const dateA = new Date(a.date).getTime() || 0;
      const dateB = new Date(b.date).getTime() || 0;

      if (sortOrder === "desc") {
        if (dateB !== dateA) return dateB - dateA;
        return (b.id || 0) - (a.id || 0);
      } else {
        if (dateA !== dateB) return dateA - dateB;
        return (a.id || 0) - (b.id || 0);
      }
    });
  }, [ledger, typeFilter, bankFilter, searchTerm, sortOrder]);

  const filterKey=JSON.stringify([searchTerm,typeFilter,bankFilter,sortOrder,selectedParty]);
  const [previousFilterKey,setPreviousFilterKey]=useState(filterKey);
  if(previousFilterKey!==filterKey){setPreviousFilterKey(filterKey);setCurrentPage(1);}

  const totalPages = Math.ceil(filteredLedger.length / ITEMS_PER_PAGE) || 1;

  const paginatedData = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredLedger.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredLedger, currentPage]);

  const getPaginationNumbers = () => {
    const pages: (number | string)[] = [];
    const delta = 2;

    for (let i = Math.max(2, currentPage - delta); i <= Math.min(totalPages - 1, currentPage + delta); i++) {
      pages.push(i);
    }

    if (currentPage - delta > 2) pages.unshift("...");
    if (currentPage + delta < totalPages - 1) pages.push("...");

    pages.unshift(1);
    if (totalPages > 1) pages.push(totalPages);

    return pages;
  };

  const formatDisplayDate = (dStr: string) => {
    if (!dStr) return "-";
    const parts = dStr.split("-");
    if (parts.length === 3 && parts[0].length === 4) {
      return `${parts[2]}-${parts[1]}-${parts[0]}`;
    }
    return dStr;
  };

  // 5. Save Entry (Insert / Update)
  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedParty || !formData.subject || !formData.amount) {
      return toast.error("Subject and Amount are required!");
    }

    setIsSaving(true);
    const parsedAmt = Math.abs(parseFloat(formData.amount) || 0);
    const finalAmount = formData.is_payment ? -parsedAmt : parsedAmt;

    const defaultSend = workspace?(formData.is_payment?workspace.name:selectedParty):selectedParty === "SANAULLAH"
      ? (formData.is_payment ? "MIRJA CON" : "SANAULLAH")
      : "DHRUBO";

    const defaultRecv = workspace?(formData.is_payment?selectedParty:workspace.name):selectedParty === "SANAULLAH"
      ? (formData.is_payment ? "IBBL" : "MIRJA CON")
      : "AL ISLAH";

    const payload = {
      date: formData.date,
      subject: formData.subject.trim(),
      send_by: formData.send_by.trim() || defaultSend,
      received_by: formData.received_by.trim() || defaultRecv,
      amount: finalAmount,
      note: formData.note.trim(),
      party: selectedParty
    };

    try {
      if (editingItem) {
        const { error } = workspace?await workspace.client.save("due_payment_ledger","update",payload,editingItem.id,editingItem[visaLedgerSource]):await supabase.from("due_payment_ledger").update(payload).eq("id", editingItem.id);
        if (error) throw error;
        toast.success("Entry updated successfully!");
      } else {
        const { error } = await supabase.from("due_payment_ledger").insert([payload]);
        if (error) throw error;
        toast.success(`New entry saved to ${selectedParty}'s ledger!`);
      }
      closeModal();
      fetchLedger();
    } catch (err) {
      toast.error("Failed to save entry: " + (err instanceof Error ? err.message : 'The operation could not be confirmed.'));
    } finally {
      setIsSaving(false);
    }
  };



  const openAddModal = () => {
    setEditingItem(null);
    setFormData({
      date: new Date().toISOString().split("T")[0],
      subject: "",
      send_by: workspace?workspace.name:selectedParty === "SANAULLAH" ? "MIRJA CON" : "DHRUBO",
      received_by: workspace?selectedParty:selectedParty === "SANAULLAH" ? "IBBL" : "AL ISLAH",
      amount: "",
      is_payment: true,
      note: ""
    });
    setIsModalOpen(true);
  };

  const openEditModal = (item: VisaLedgerRow) => {
    setEditingItem(item);
    const amt = Number(item.amount) || 0;
    setFormData({
      date: item.date || new Date().toISOString().split("T")[0],
      subject: item.subject || "",
      send_by: item.send_by || "",
      received_by: item.received_by || "",
      amount: String(Math.abs(amt)),
      is_payment: amt < 0,
      note: item.note || ""
    });
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingItem(null);
  };

  // Dynamic Bank Options based on Party
  const bankOptions = workspace?["IBBL", "IFIC", "DBBL", "CITY", "BRAC",workspace.name]:selectedParty === "SANAULLAH"
    ? ["IBBL", "IFIC", "DBBL", "CITY", "ANIS", "RAKIB", "MIRJA CON"]
    : ["IBBL", "IFIC", "DBBL", "CITY", "BRAC", "AL ISLAH"];

  if(workspace && ledgerFailed)return <p role="alert">কোম্পানির ভিসা হিসাব যাচাই করা যায়নি। <button type="button" onClick={()=>void fetchLedger()}>আবার চেষ্টা করুন</button></p>;
  if(workspace && loading)return <p role="status">কোম্পানির ভিসা হিসাব লোড হচ্ছে…</p>;
  return (
    <div className="w-full flex flex-col min-h-screen bg-surface-f8fafc pb-24 font-sans text-ink-slate-800">

      {/* 🌟 Header Section */}
      <div className="bg-surface-white shadow-xs border-b sticky top-0 z-20 px-4 py-4 print:hidden">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs print:text-[10px] font-black uppercase text-ink-indigo-600 tracking-widest">
              <span>Accounts</span>
              <span>/</span>
              <span>Visa Due Ledger</span>
            </div>
            <h2 className="text-xl md:text-2xl font-black text-ink-slate-900 tracking-tight flex items-center gap-2 mt-0.5">
              <span>📑</span> KSA Visa Expense Ledger
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
            <button
              onClick={openAddModal}
              className="bg-action-indigo-600 hover:bg-indigo-700 text-white font-black text-xs md:text-sm px-4 py-2.5 rounded-xl shadow-md transition flex items-center gap-1.5 active:scale-95 cursor-pointer"
            >
              <Plus size={16} /> + New Entry ({selectedParty})
            </button>

            <button
              onClick={() => window.print()}
              className="bg-slate-800 hover:bg-black text-white font-bold text-xs md:text-sm px-4 py-2.5 rounded-xl shadow-xs transition flex items-center gap-1.5 active:scale-95 cursor-pointer"
            >
              <Printer size={16} /> Print Statement
            </button>

            <button
              onClick={fetchLedger}
              className="p-2.5 bg-surface-slate-100 hover:bg-surface-slate-200 text-ink-slate-700 rounded-xl transition cursor-pointer"
              title="Refresh Data"
            >
              <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto w-full px-4 pt-4 space-y-5">

        {/* 👤 Party Selector Tabs (SANAULLAH vs DHRUBO with Live Count Badges) */}
        <div className="flex bg-surface-white p-2 rounded-2xl border border-line-slate-200 shadow-xs gap-2 print:hidden">
          {(workspace?workspace.parties:["SANAULLAH", "DHRUBO"]).map((party) => {
            const isSelected = selectedParty === party;
            const count = partyCounts[party] || 0;

            return (
              <button
                key={party}
                onClick={() => {if(party!==selectedParty)setLoading(true);setSelectedParty(party);}}
                className={`flex-1 py-3 px-5 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center justify-between gap-3 cursor-pointer ${
                  isSelected
                    ? party === "SANAULLAH"
                      ? "bg-action-orange-500 text-white shadow-md shadow-line-orange-200 scale-100"
                      : "bg-action-blue-600 text-white shadow-md shadow-line-blue-200 scale-100"
                    : "text-ink-slate-700 hover:bg-surface-slate-100 border border-transparent"
                }`}
              >
                <div className="text-left">
                  <span className="text-sm font-black block">{party} VAI</span>
                  <span className={`text-xs print:text-[10px] font-medium block ${isSelected ? "text-white/80" : "text-ink-slate-600"}`}>
                    {party === "SANAULLAH" ? "Visa Supplier & MIRJA CON" : "Visa Supplier & Account"}
                  </span>
                </div>
                <span className={`px-2.5 py-1 rounded-full text-xs font-black ${
                  isSelected ? "bg-surface-white text-ink-slate-900" : "bg-surface-slate-100 text-ink-slate-700"
                }`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* 🧮 Financial Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 print:grid-cols-4">

          {/* Card 1: Net Due */}
          <div className="bg-gradient-to-br from-action-rose-600 to-action-red-600 text-white p-4 md:p-5 rounded-2xl shadow-md flex flex-col justify-between">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-xs print:text-[10px] md:text-xs font-bold uppercase tracking-widest text-white/80">
                  Final Net Due
                </p>
                <h3 className="text-xl md:text-3xl font-black mt-1 tracking-tight">
                  {stats.netDue.toLocaleString()} BDT
                </h3>
              </div>
              <span className="p-2.5 bg-white/20 rounded-xl">
                <Wallet size={20} />
              </span>
            </div>
            <p className="text-xs print:text-[10px] text-white/90 font-medium mt-2">
              Remaining balance for {selectedParty}
            </p>
          </div>

          {/* Card 2: Total Visa Bill (+) */}
          <div className="bg-surface-white border border-line-slate-200 p-4 md:p-5 rounded-2xl shadow-xs flex flex-col justify-between">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-xs print:text-[10px] md:text-xs font-bold uppercase tracking-wider text-ink-slate-600">
                  Total Visa Bill (+)
                </p>
                <h3 className="text-lg md:text-2xl font-black text-ink-emerald-700 mt-1 tracking-tight">
                  +{stats.totalVisaBill.toLocaleString()} BDT
                </h3>
              </div>
              <span className="p-2 bg-surface-emerald-50 text-ink-emerald-700 rounded-xl">
                <ArrowUpRight size={20} />
              </span>
            </div>
            <p className="text-xs print:text-[10px] text-ink-slate-500 font-semibold mt-2">
              Total visa invoices issued
            </p>
          </div>

          {/* Card 3: Total Paid (-) */}
          <div className="bg-surface-white border border-line-slate-200 p-4 md:p-5 rounded-2xl shadow-xs flex flex-col justify-between">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-xs print:text-[10px] md:text-xs font-bold uppercase tracking-wider text-ink-slate-600">
                  Total Paid to Bank (-)
                </p>
                <h3 className="text-lg md:text-2xl font-black text-ink-rose-600 mt-1 tracking-tight">
                  -{stats.totalPaid.toLocaleString()} BDT
                </h3>
              </div>
              <span className="p-2 bg-surface-rose-50 text-ink-rose-600 rounded-xl">
                <ArrowDownLeft size={20} />
              </span>
            </div>
            <p className="text-xs print:text-[10px] text-ink-slate-500 font-semibold mt-2">
              Total bank & cash settlements
            </p>
          </div>

          {/* Card 4: Party Specific Info (Advance for Sanaullah / Total Records for Dhrubo) */}
          {selectedParty === "SANAULLAH" ? (
            <div className="bg-surface-amber-50/60 border border-line-amber-200 p-4 md:p-5 rounded-2xl shadow-xs flex flex-col justify-between">
              <div className="flex justify-between items-start">
                <div>
                  <p className="text-xs print:text-[10px] md:text-xs font-bold uppercase tracking-wider text-ink-amber-800">
                    Advance Record
                  </p>
                  <h3 className="text-lg md:text-2xl font-black text-ink-amber-700 mt-1 tracking-tight">
                    {stats.advanceAmount.toLocaleString()} BDT
                  </h3>
                </div>
                <span className="p-2 bg-surface-amber-100 text-ink-amber-800 rounded-xl">
                  <Calendar size={20} />
                </span>
              </div>
              <p className="text-xs print:text-[10px] text-ink-amber-800 font-bold mt-2">
                ADVENCH: 01-01-2026
              </p>
            </div>
          ) : (
            <div className="bg-surface-blue-50/60 border border-line-blue-200 p-4 md:p-5 rounded-2xl shadow-xs flex flex-col justify-between">
              <div className="flex justify-between items-start">
                <div>
                  <p className="text-xs print:text-[10px] md:text-xs font-bold uppercase tracking-wider text-ink-blue-800">
                    Total Transactions
                  </p>
                  <h3 className="text-lg md:text-2xl font-black text-ink-blue-700 mt-1 tracking-tight">
                    {stats.totalEntries} Entries
                  </h3>
                </div>
                <span className="p-2 bg-surface-blue-100 text-ink-blue-800 rounded-xl">
                  <Building2 size={20} />
                </span>
              </div>
              <p className="text-xs print:text-[10px] text-ink-blue-700 font-bold mt-2">
                Cancelled: {stats.cancelledCount}
              </p>
            </div>
          )}
        </div>

        {/* 🔍 Search & Multi-Filters */}
        <div className="bg-surface-white border border-line-slate-200 p-3.5 rounded-2xl shadow-xs space-y-3 print:hidden">
          <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-3">

            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-slate-600" size={16} />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search Subject, Bank, Note, Amount..."
                className="w-full pl-10 pr-4 py-2.5 bg-surface-slate-50 border border-line-slate-200 rounded-xl text-xs md:text-sm font-bold outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-surface-white transition-all"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setSortOrder(prev => prev === "desc" ? "asc" : "desc")}
                className="px-3 py-2 bg-surface-slate-50 hover:bg-surface-slate-100 border border-line-slate-200 rounded-xl text-xs font-black text-ink-slate-700 flex items-center gap-1.5 transition-all cursor-pointer"
                title="Sort Order"
              >
                <ArrowUpDown size={14} className="text-ink-indigo-600" />
                <span>{sortOrder === "desc" ? "Latest First" : "Oldest First"}</span>
              </button>

              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="px-3 py-2 bg-surface-slate-50 border border-line-slate-200 rounded-xl text-xs font-black text-ink-slate-700 outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
              >
                <option value="ALL">All Entries ({ledger.length})</option>
                <option value="VISA_BILL">Visa Bills (+)</option>
                <option value="PAYMENT">Payments (-)</option>
                <option value="CANCELLED">Cancelled (0)</option>
              </select>

              <select
                value={bankFilter}
                onChange={(e) => setBankFilter(e.target.value)}
                className="px-3 py-2 bg-surface-slate-50 border border-line-slate-200 rounded-xl text-xs font-black text-ink-slate-700 outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
              >
                <option value="ALL">All Banks / Parties</option>
                {bankOptions.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>

              <div className="flex border border-line-slate-200 rounded-xl overflow-hidden bg-surface-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode("table")}
                  className={`px-3 py-1.5 text-xs font-black rounded-lg transition-all ${viewMode === "table" ? "bg-surface-white text-ink-slate-900 shadow-xs" : "text-ink-slate-500"}`}
                >
                  Table
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("card")}
                  className={`px-3 py-1.5 text-xs font-black rounded-lg transition-all ${viewMode === "card" ? "bg-surface-white text-ink-slate-900 shadow-xs" : "text-ink-slate-500"}`}
                >
                  Cards
                </button>
              </div>
            </div>
          </div>

          <div className="flex justify-between items-center text-xs print:text-[11px] font-bold text-ink-slate-600 px-1 border-t border-line-slate-100 pt-2">
            <span>
              Showing {paginatedData.length > 0 ? (currentPage - 1) * ITEMS_PER_PAGE + 1 : 0} - {Math.min(currentPage * ITEMS_PER_PAGE, filteredLedger.length)} of {filteredLedger.length} records ({selectedParty})
            </span>
            {(searchTerm || typeFilter !== "ALL" || bankFilter !== "ALL" || sortOrder !== "desc") && (
              <button
                onClick={() => { setSearchTerm(""); setTypeFilter("ALL"); setBankFilter("ALL"); setSortOrder("desc"); }}
                className="text-ink-indigo-600 font-bold hover:underline cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>
        </div>

        {/* 📋 Ledger Sheet Table View */}
        <div ref={printRef} className="bg-surface-white border border-line-slate-200 rounded-2xl shadow-xs overflow-hidden">

          <div className="hidden print:block p-6 text-center border-b-2 border-slate-800 mb-4">
            <h1 className="text-3xl font-black uppercase tracking-wider">{workspace?.name??"AL ISLAH INTERNATIONAL (RL-1628)"}</h1>
            <p className="text-sm font-bold text-ink-slate-600 mt-1">{selectedParty} VAI - VISA & PAYMENT DUE LEDGER SHEET</p>
            <p className="text-xs text-ink-slate-500 mt-0.5">Final Net Due: {stats.netDue.toLocaleString()} BDT • Total Records: {ledger.length}</p>
          </div>

          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3">
              <Loader2 className="animate-spin text-ink-indigo-600" size={36} />
              <p className="text-xs font-bold text-ink-slate-600 uppercase tracking-widest">Loading ledger records...</p>
            </div>
          ) : viewMode === "table" ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs whitespace-nowrap border-collapse">
                <thead className={`${selectedParty === "SANAULLAH" ? "bg-action-amber-500 text-white" : "bg-action-blue-600 text-white"} font-black text-xs print:text-[11px] uppercase tracking-wider border-b-2 border-slate-800`}>
                  <tr>
                    <th className="px-3 py-3 text-center w-12 border border-white/20">NO</th>
                    <th className="px-3 py-3 text-center w-28 border border-white/20">DATE</th>
                    <th className="px-4 py-3 min-w-[260px] border border-white/20">SUBJECT</th>
                    <th className="px-3 py-3 text-center border border-white/20">SEND BY</th>
                    <th className="px-3 py-3 text-center border border-white/20">RECEIVED BY</th>
                    <th className="px-4 py-3 text-right min-w-[130px] border border-white/20">AMOUNT (BDT)</th>
                    <th className="px-4 py-3 min-w-[200px] border border-white/20">NOTE</th>
                    <th className="px-3 py-3 text-center print:hidden w-16 border border-white/20">ACTION</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-slate-200">
                  {paginatedData.map((item, index) => {
                    const amt = Number(item.amount) || 0;
                    const isCredit = amt > 0;
                    const isDebit = amt < 0;
                    const isZero = amt === 0;

                    const displaySerial = sortOrder === "desc"
                        ? filteredLedger.length - ((currentPage - 1) * ITEMS_PER_PAGE + index)
                        : ((currentPage - 1) * ITEMS_PER_PAGE + index) + 1;

                    return (
                      <tr
                        key={item.id || index}
                        className={`transition-colors font-semibold ${
                          isZero
                            ? "bg-surface-slate-100/70 text-ink-slate-600 line-through"
                            : isCredit
                            ? "bg-surface-emerald-50/40 hover:bg-surface-emerald-50/70 border-l-4 border-l-emerald-500"
                            : "bg-surface-white hover:bg-surface-slate-50 border-l-4 border-l-rose-400"
                        }`}
                      >
                        <td className="border border-line-slate-200 px-3 py-2.5 text-center font-bold text-ink-slate-500">
                          {displaySerial}
                        </td>
                        <td className="border border-line-slate-200 px-3 py-2.5 text-center font-mono font-bold text-ink-slate-700">
                          {formatDisplayDate(item.date)}
                        </td>
                        <td className="border border-line-slate-200 px-4 py-2.5">
                          <span className={`font-bold ${isCredit ? "text-ink-emerald-900" : isDebit ? "text-ink-slate-800" : "text-ink-slate-500"}`}>
                            {item.subject}
                          </span>
                        </td>
                        <td className="border border-line-slate-200 px-3 py-2.5 text-center font-black text-ink-slate-700">
                          <span className="px-2 py-0.5 rounded bg-surface-slate-100 border border-line-slate-200 text-xs print:text-[10px]">
                            {item.send_by}
                          </span>
                        </td>
                        <td className="border border-line-slate-200 px-3 py-2.5 text-center font-black">
                          <span className={`px-2 py-0.5 rounded border text-xs print:text-[10px] ${
                            item.received_by?.includes("IBBL") ? "bg-surface-emerald-50 text-ink-emerald-800 border-line-emerald-200" :
                            item.received_by?.includes("IFIC") ? "bg-surface-blue-50 text-ink-blue-800 border-line-blue-200" :
                            item.received_by?.includes("DBBL") ? "bg-surface-purple-50 text-ink-purple-800 border-line-purple-200" :
                            "bg-surface-slate-100 text-ink-slate-700 border-line-slate-200"
                          }`}>
                            {item.received_by}
                          </span>
                        </td>
                        <td className="border border-line-slate-200 px-4 py-2.5 text-right font-mono font-black text-sm">
                          {isCredit && <span className="text-ink-emerald-700">+{amt.toLocaleString()}</span>}
                          {isDebit && <span className="text-ink-rose-600">{amt.toLocaleString()}</span>}
                          {isZero && <span className="text-ink-slate-600 font-bold">0</span>}
                        </td>
                        <td className="border border-line-slate-200 px-4 py-2.5 font-mono text-xs print:text-[11px] text-ink-slate-600">
                          {item.note ? (
                            <span className={item.note.includes("CANCEL") ? "text-ink-red-600 font-bold not-italic" : ""}>
                              {item.note}
                            </span>
                          ) : (
                            <span className="text-slate-300">-</span>
                          )}
                        </td>
                        <td className="border border-line-slate-200 px-3 py-2 text-center print:hidden">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              onClick={() => openEditModal(item)}
                              className="p-1.5 text-ink-blue-600 hover:bg-surface-blue-50 rounded-lg transition cursor-pointer"
                              title="Edit"
                            >
                              <Edit3 size={14} />
                            </button>

                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>

                <tfoot className="bg-slate-900 text-white font-black text-xs border-t-2 border-slate-900">
                  <tr>
                    <td colSpan={5} className="px-4 py-3.5 text-right uppercase tracking-wider text-slate-300">
                      Final Net Due for {selectedParty}:
                    </td>
                    <td className="px-4 py-3.5 text-right text-base text-ink-amber-400 font-mono tracking-tight">
                      {stats.netDue.toLocaleString()} BDT
                    </td>
                    <td colSpan={2} className="px-4 py-3.5 text-left font-mono text-xs text-ink-slate-400">
                      {selectedParty === "SANAULLAH" ? "ADVENCH-20,00,000/- 01-01-2026" : ""}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : (
            /* 📱 Mobile Card View */
            <div className="p-4 grid grid-cols-1 gap-3">
              {paginatedData.map((item, index) => {
                const amt = Number(item.amount) || 0;
                const isCredit = amt > 0;
                const isDebit = amt < 0;

                const displaySerial = sortOrder === "desc"
                    ? filteredLedger.length - ((currentPage - 1) * ITEMS_PER_PAGE + index)
                    : ((currentPage - 1) * ITEMS_PER_PAGE + index) + 1;

                return (
                  <div
                    key={item.id || index}
                    className={`p-4 rounded-2xl border transition-all ${
                      amt === 0
                        ? "bg-surface-slate-50 border-line-slate-200 opacity-60"
                        : isCredit
                        ? "bg-surface-emerald-50/40 border-line-emerald-200"
                        : "bg-surface-white border-line-slate-200"
                    }`}
                  >
                    <div className="flex justify-between items-start border-b border-line-slate-100 pb-2.5">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-black bg-surface-slate-200 text-ink-slate-800 px-2 py-0.5 rounded-md">
                          #{displaySerial}
                        </span>
                        <span className="text-xs font-bold text-ink-slate-500 font-mono">
                          {formatDisplayDate(item.date)}
                        </span>
                      </div>

                      <div className="text-right">
                        <span className={`text-base font-mono font-black ${
                          isCredit ? "text-ink-emerald-700" : isDebit ? "text-ink-red-600" : "text-ink-slate-600"
                        }`}>
                          {isCredit ? `+${amt.toLocaleString()}` : `${amt.toLocaleString()}`} BDT
                        </span>
                      </div>
                    </div>

                    <div className="py-2.5 space-y-1.5 text-xs">
                      <p className="font-extrabold text-ink-slate-900 leading-tight">
                        {item.subject}
                      </p>

                      <div className="flex items-center justify-between text-xs print:text-[11px] font-bold text-ink-slate-600 bg-surface-slate-50/80 p-2 rounded-xl">
                        <span>Send: <b className="text-ink-slate-800">{item.send_by}</b></span>
                        <span>Recv: <b className="text-ink-blue-700">{item.received_by}</b></span>
                      </div>

                      {item.note && (
                        <p className="text-xs print:text-[11px] font-mono text-ink-slate-500 bg-surface-amber-50/50 p-2 rounded-xl border border-line-amber-100">
                          {item.note}
                        </p>
                      )}
                    </div>

                    <div className="flex justify-end gap-2 border-t border-line-slate-100 pt-2 print:hidden">
                      <button
                        onClick={() => openEditModal(item)}
                        className="px-3 py-1.5 bg-surface-blue-50 text-ink-blue-700 font-bold text-xs rounded-lg hover:bg-surface-blue-100"
                      >
                        Edit
                      </button>

                    </div>
                  </div>
                );
              })}

              <div className="bg-slate-900 text-white p-4 rounded-2xl shadow-md mt-2 flex justify-between items-center">
                <div>
                  <p className="text-xs print:text-[10px] text-ink-slate-400 uppercase font-black tracking-widest">Final Net Due ({selectedParty})</p>
                  {selectedParty === "SANAULLAH" && (
                    <p className="text-xs text-ink-amber-400/80 font-mono mt-0.5">Advance: 20,00,000 BDT</p>
                  )}
                </div>
                <div className="text-right">
                  <span className="text-xl font-black text-ink-amber-400 font-mono">{stats.netDue.toLocaleString()} BDT</span>
                </div>
              </div>
            </div>
          )}

          {/* Pagination Bar */}
          <div className="flex flex-col sm:flex-row justify-between items-center gap-3 p-4 bg-surface-slate-50 border-t border-line-slate-200 print:hidden">
            <p className="text-xs font-bold text-ink-slate-500">
              Page <span className="text-ink-slate-900 font-black">{currentPage}</span> of <span className="text-ink-slate-900 font-black">{totalPages}</span> ({filteredLedger.length} items)
            </p>

            <div className="flex items-center gap-1.5 flex-wrap justify-center">
              <button
                disabled={currentPage === 1}
                onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                className="px-3 py-1.5 bg-surface-white border border-line-slate-200 rounded-lg text-xs font-bold disabled:opacity-40 hover:bg-surface-slate-100 transition flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft size={14} /> Prev
              </button>

              {getPaginationNumbers().map((pageNum, idx) => {
                if (pageNum === "...") {
                  return (
                    <span key={`ellipsis-${idx}`} className="px-2 py-1 text-ink-slate-600 text-xs font-bold">
                      ...
                    </span>
                  );
                }

                const isActive = pageNum === currentPage;
                return (
                  <button
                    key={`page-${pageNum}`}
                    onClick={() => setCurrentPage(Number(pageNum))}
                    className={`w-8 h-8 rounded-lg text-xs font-black transition-all cursor-pointer ${
                      isActive
                        ? "bg-action-indigo-600 text-white shadow-sm scale-105"
                        : "bg-surface-white border border-line-slate-200 text-ink-slate-700 hover:bg-surface-slate-100"
                    }`}
                  >
                    {pageNum}
                  </button>
                );
              })}

              <button
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                className="px-3 py-1.5 bg-surface-white border border-line-slate-200 rounded-lg text-xs font-bold disabled:opacity-40 hover:bg-surface-slate-100 transition flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
              >
                Next <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 🚀 Add / Edit Entry Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in">
          <div className="bg-surface-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95">
            <div className={`p-5 text-white flex justify-between items-center ${selectedParty === "SANAULLAH" ? "bg-amber-500" : "bg-blue-600"}`}>
              <div>
                <h3 className="font-black text-lg">
                  {editingItem ? `Edit Entry (${selectedParty})` : `New Entry for ${selectedParty}`}
                </h3>
                <p className="text-xs text-white/80 mt-0.5">Visa Due & Payment Ledger</p>
              </div>
              <button onClick={closeModal} className="p-2 hover:bg-white/20 rounded-full transition cursor-pointer">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveEntry} className="p-6 space-y-4 text-xs font-bold text-ink-slate-700">
              <div className="flex gap-2 p-1 bg-surface-slate-100 rounded-xl border border-line-slate-200">
                <button
                  type="button"
                  onClick={() => setFormData({
                    ...formData,
                    is_payment: true,
                    send_by: workspace?workspace.name:selectedParty === "SANAULLAH" ? "MIRJA CON" : "DHRUBO",
                    received_by: workspace?selectedParty:selectedParty === "SANAULLAH" ? "IBBL" : "AL ISLAH"
                  })}
                  className={`flex-1 py-2 rounded-lg font-black uppercase text-center transition-all cursor-pointer ${
                    formData.is_payment ? "bg-action-red-600 text-white shadow-xs" : "text-ink-slate-600 hover:bg-surface-white/60"
                  }`}
                >
                  Payment (-)
                </button>
                <button
                  type="button"
                  onClick={() => setFormData({
                    ...formData,
                    is_payment: false,
                    send_by: workspace?workspace.name:selectedParty === "SANAULLAH" ? "SANAULLAH" : "DHRUBO",
                    received_by: workspace?selectedParty:selectedParty === "SANAULLAH" ? "MIRJA CON" : "AL ISLAH"
                  })}
                  className={`flex-1 py-2 rounded-lg font-black uppercase text-center transition-all cursor-pointer ${
                    !formData.is_payment ? "bg-action-emerald-600 text-white shadow-xs" : "text-ink-slate-600 hover:bg-surface-white/60"
                  }`}
                >
                  Visa Bill (+)
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1 text-xs print:text-[11px] font-black uppercase text-ink-slate-500">Date</label>
                  <input
                    type="date"
                    required
                    value={formData.date}
                    onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                    className="w-full p-3 bg-surface-slate-50 border border-line-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold"
                  />
                </div>
                <div>
                  <label className="block mb-1 text-xs print:text-[11px] font-black uppercase text-ink-slate-500">Amount (BDT)</label>
                  <input
                    type="number"
                    required
                    placeholder="e.g. 200000"
                    value={formData.amount}
                    onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                    className="w-full p-3 bg-surface-slate-50 border border-line-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 font-black text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block mb-1 text-xs print:text-[11px] font-black uppercase text-ink-slate-500">Subject (Description / Visa No)</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. FREE VISA MONEY or 05 FREE VISA 1,15,000*5"
                  value={formData.subject}
                  onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                  className="w-full p-3 bg-surface-slate-50 border border-line-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1 text-xs print:text-[11px] font-black uppercase text-ink-slate-500">Send By</label>
                  <input
                    type="text"
                    required
                    value={formData.send_by}
                    onChange={(e) => setFormData({ ...formData, send_by: e.target.value })}
                    className="w-full p-3 bg-surface-slate-50 border border-line-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold"
                  />
                </div>
                <div>
                  <label className="block mb-1 text-xs print:text-[11px] font-black uppercase text-ink-slate-500">Received By</label>
                  <input
                    type="text"
                    required
                    value={formData.received_by}
                    onChange={(e) => setFormData({ ...formData, received_by: e.target.value })}
                    className="w-full p-3 bg-surface-slate-50 border border-line-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block mb-1 text-xs print:text-[11px] font-black uppercase text-ink-slate-500">Note (Reference or Remarks)</label>
                <input
                  type="text"
                  placeholder="e.g. Reference, Check No, or Cancel Note"
                  value={formData.note}
                  onChange={(e) => setFormData({ ...formData, note: e.target.value })}
                  className="w-full p-3 bg-surface-slate-50 border border-line-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="w-full py-3.5 bg-action-indigo-600 hover:bg-indigo-700 text-white font-black text-sm rounded-xl transition shadow-md flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isSaving ? "Saving..." : "Save Entry"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
