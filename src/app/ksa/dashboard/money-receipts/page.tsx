"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import type {KsaServiceRequest} from '../../../../../types/ksa-service';
import { supabase } from "@/lib/supabase";
import toast from "react-hot-toast";
import { Toaster } from "@/components/theme/ThemedToaster";
import { Loader2, Search, Plus, Receipt, Printer, User, X, CheckCircle2, DollarSign } from "lucide-react";

interface MoneyReceipt {
  id: string;
  receipt_no: string;
  customer_id?: string;
  customer_name: string;
  iqama_or_cr?: string;
  customer_phone?: string;
  service_name: string;
  amount_paid: number;
  payment_method: "Cash" | "Bank Transfer" | "POS/Card" | "STC Pay" | "Urpay";
  transaction_ref?: string;
  received_by: string;
  receipt_date: string;
  remarks?: string;
  created_at?: string;
}

async function readReceipts(signal?: AbortSignal) {
  const queries = [
    supabase.from('ksa_money_receipts').select('*').order('created_at', {ascending:false}),
    supabase.from('ksa_customer_list').select('id, custom_id, customer_name, iqama_or_cr, customer_phone, category_name, due_amount, paid_amount, total_amount'),
    supabase.from('ksa_branch_staff_list').select('name, role').eq('status','Active'),
  ];
  const [receipts,customers,staff] = await Promise.all(queries.map(query => signal ? query.abortSignal(signal) : query));
  for(const result of [receipts,customers,staff]) if(result.error) throw result.error;
  return {receipts:(receipts.data ?? []) as MoneyReceipt[], customers:(customers.data ?? []) as KsaServiceRequest[], staff:(staff.data ?? []) as {name:string;role:string}[]};
}

export default function MoneyReceiptsPage() {
  const [receipts, setReceipts] = useState<MoneyReceipt[]>([]);
  const [customers, setCustomers] = useState<KsaServiceRequest[]>([]);
  const [staffList, setStaffList] = useState<{name:string;role:string}[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [methodFilter, setMethodFilter] = useState("ALL");

  // মোডাল স্টেট
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState<MoneyReceipt | null>(null);
  const [saving, setSaving] = useState(false);

  // ফর্ম ডাটা
  const [formData, setFormData] = useState({
    customerId: "",
    customerName: "",
    iqamaOrCr: "",
    phone: "",
    serviceName: "",
    amountPaid: "",
    paymentMethod: "Cash" as MoneyReceipt["payment_method"],
    transactionRef: "",
    receivedBy: "",
    receiptDate: new Date().toISOString().split("T")[0],
    remarks: ""
  });

  const applySnapshot = useCallback((snapshot: Awaited<ReturnType<typeof readReceipts>>) => {
    setReceipts(snapshot.receipts); setCustomers(snapshot.customers); setStaffList(snapshot.staff); setLoading(false);
  }, []);
  const fetchData = async () => {
    setLoading(true);
    try { applySnapshot(await readReceipts()); }
    catch { toast.error("Unable to load receipts."); setLoading(false); }
  };
  useEffect(() => {
    const controller = new AbortController();
    readReceipts(controller.signal).then(snapshot => { if(!controller.signal.aborted) applySnapshot(snapshot); })
      .catch(() => { if(!controller.signal.aborted) { toast.error("Unable to load receipts."); setLoading(false); } });
    return () => controller.abort();
  }, [applySnapshot]);

  // 🏷️ কাস্টমার সিলেক্ট করলে ফর্মের বাকি তথ্য অটো-ফিল হওয়া
  const handleCustomerSelect = (customerId: string) => {
    const cust = customers.find(c => c.id === customerId);
    if (cust) {
      setFormData({
        ...formData,
        customerId: cust.id,
        customerName: cust.customer_name,
        iqamaOrCr: cust.iqama_or_cr || "",
        phone: cust.customer_phone || "",
        serviceName: cust.category_name || "General Service",
        amountPaid: Number(cust.due_amount) > 0 ? String(cust.due_amount) : ""
      });
    } else {
      setFormData({
        ...formData,
        customerId: "",
        customerName: "",
        iqamaOrCr: "",
        phone: "",
        serviceName: "",
        amountPaid: ""
      });
    }
  };

  // 💾 নতুন মানি রিসিপ্ট সেভ করা এবং কাস্টমার ডিউ অটো আপডেট করা
  const handleCreateReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);

    const paidAmt = parseFloat(formData.amountPaid || "0");
    if (paidAmt <= 0) {
      toast.error("Please enter a valid amount!");
      setSaving(false);
      return;
    }

    const currentYear = new Date().getFullYear();
    const nextSeq = String(receipts.length + 1).padStart(3, '0');
    const autoReceiptNo = `REC-${currentYear}-${nextSeq}`;

    const receiptPayload = {
      receipt_no: autoReceiptNo,
      customer_id: formData.customerId || null,
      customer_name: formData.customerName,
      iqama_or_cr: formData.iqamaOrCr || null,
      customer_phone: formData.phone || null,
      service_name: formData.serviceName || "General Payment",
      amount_paid: paidAmt,
      payment_method: formData.paymentMethod,
      transaction_ref: formData.transactionRef || null,
      received_by: formData.receivedBy || "Branch Cashier",
      receipt_date: formData.receiptDate,
      remarks: formData.remarks || null
    };

    // ১. ksa_money_receipts টেবিলে ইনসার্ট
    const { data: newRec, error: recError } = await supabase
      .from('ksa_money_receipts')
      .insert([receiptPayload])
      .select()
      .single();

    if (recError) {
      toast.error(`Error: ${recError.message}`);
      setSaving(false);
      return;
    }

    // ২. যদি লিঙ্কড কাস্টমার থাকে, তবে কাস্টমারের paid_amount ও due_amount অটো আপডেট হবে
    if (formData.customerId) {
      const selectedCust = customers.find(c => c.id === formData.customerId);
      if (selectedCust) {
        const newPaidTotal = (Number(selectedCust.paid_amount) || 0) + paidAmt;
        const newDueTotal = Math.max(0, (Number(selectedCust.total_amount) || 0) - newPaidTotal);

        await supabase
          .from('ksa_customer_list')
          .update({
            paid_amount: newPaidTotal,
            due_amount: newDueTotal,
            updated_at: new Date().toISOString()
          })
          .eq('id', formData.customerId);
      }
    }

    toast.success(`Receipt ${autoReceiptNo} Generated Successfully!`);
    setIsCreateModalOpen(false);

    // রিসেট ফর্ম
    setFormData({
      customerId: "",
      customerName: "",
      iqamaOrCr: "",
      phone: "",
      serviceName: "",
      amountPaid: "",
      paymentMethod: "Cash",
      transactionRef: "",
      receivedBy: "",
      receiptDate: new Date().toISOString().split("T")[0],
      remarks: ""
    });

    fetchData();
    setSaving(false);

    // সেভ হওয়ার পর সরাসরি প্রিন্ট ভাউচার ওপেন হওয়া
    if (newRec) {
      setSelectedReceipt(newRec);
      setIsPrintModalOpen(true);
    }
  };



  // 🖨️ প্রিন্ট ফাংশন
  const handlePrint = () => {
    window.print();
  };

  // 📊 মোট হিসাব ও পরিসংখ্যান
  const stats = useMemo(() => {
    const todayStr = new Date().toISOString().split("T")[0];
    const currentMonth = new Date().getMonth();
    const currentYear = new Date().getFullYear();

    let totalCollected = 0;
    let todayCollected = 0;
    let monthCollected = 0;

    receipts.forEach(r => {
      const amt = Number(r.amount_paid) || 0;
      totalCollected += amt;

      if (r.receipt_date === todayStr) {
        todayCollected += amt;
      }

      const d = new Date(r.receipt_date || r.created_at || "");
      if (d.getMonth() === currentMonth && d.getFullYear() === currentYear) {
        monthCollected += amt;
      }
    });

    return {
      totalReceipts: receipts.length,
      totalCollected,
      todayCollected,
      monthCollected
    };
  }, [receipts]);

  // ফিল্টার করা তালিকা
  const filteredReceipts = receipts.filter(r => {
    const matchSearch =
      r.receipt_no?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.customer_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.iqama_or_cr?.includes(searchTerm) ||
      r.service_name?.toLowerCase().includes(searchTerm.toLowerCase());

    const matchMethod = methodFilter === "ALL" || r.payment_method === methodFilter;
    return matchSearch && matchMethod;
  });

  return (
    <div className="w-full relative pb-20 space-y-6">
      <Toaster position="top-center" />

      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-surface-white p-5 rounded-2xl border border-line-gray-100 shadow-sm print:hidden">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-3 bg-surface-emerald-50 text-ink-emerald-700 rounded-2xl border border-line-emerald-100">
              <Receipt size={26}/>
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-ink-gray-900">Money Receipts & Invoices</h1>
              <p className="text-xs sm:text-sm text-ink-gray-500 mt-0.5">
                Official branch receipts & payment records in <span className="font-mono font-bold text-ink-emerald-700 bg-surface-emerald-50 px-2 py-0.5 rounded border border-line-emerald-200">ksa_money_receipts</span>
              </p>
            </div>
          </div>
        </div>

        <button
          onClick={() => setIsCreateModalOpen(true)}
          className="w-full sm:w-auto px-5 py-3 bg-action-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs sm:text-sm shadow-md transition flex items-center justify-center gap-2"
        >
          <Plus size={18}/> Generate Money Receipt
        </button>
      </div>

      {/* 📊 Financial Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 print:hidden">
        <div className="bg-gradient-to-br from-action-emerald-600 to-teal-700 text-white p-4 sm:p-5 rounded-2xl shadow-sm flex flex-col justify-between">
          <p className="text-xs print:text-[10px] sm:text-xs font-black uppercase text-emerald-100">Total Collection</p>
          <h3 className="text-2xl sm:text-3xl font-black mt-2">{stats.totalCollected.toLocaleString()} <span className="text-xs font-normal">SAR</span></h3>
          <p className="text-xs print:text-[11px] text-emerald-200 mt-1">💳 Lifetime branch revenue</p>
        </div>

        <div className="bg-surface-white border border-line-gray-100 p-4 sm:p-5 rounded-2xl shadow-sm flex flex-col justify-between">
          <p className="text-xs print:text-[10px] sm:text-xs font-black uppercase text-ink-gray-600">Today&apos;s Collection</p>
          <h3 className="text-2xl sm:text-3xl font-black text-ink-emerald-700 mt-2">{stats.todayCollected.toLocaleString()} <span className="text-xs font-normal text-ink-gray-600">SAR</span></h3>
          <p className="text-xs print:text-[11px] text-ink-gray-600 font-semibold mt-1">📅 Today&apos;s cash in</p>
        </div>

        <div className="bg-surface-white border border-line-gray-100 p-4 sm:p-5 rounded-2xl shadow-sm flex flex-col justify-between">
          <p className="text-xs print:text-[10px] sm:text-xs font-black uppercase text-ink-gray-600">This Month</p>
          <h3 className="text-2xl sm:text-3xl font-black text-ink-blue-700 mt-2">{stats.monthCollected.toLocaleString()} <span className="text-xs font-normal text-ink-gray-600">SAR</span></h3>
          <p className="text-xs print:text-[11px] text-ink-blue-700 font-semibold mt-1">📈 Monthly total</p>
        </div>

        <div className="bg-surface-white border border-line-gray-100 p-4 sm:p-5 rounded-2xl shadow-sm flex flex-col justify-between">
          <p className="text-xs print:text-[10px] sm:text-xs font-black uppercase text-ink-gray-600">Total Receipts</p>
          <h3 className="text-2xl sm:text-3xl font-black text-ink-gray-900 mt-2">{stats.totalReceipts}</h3>
          <p className="text-xs print:text-[11px] text-ink-gray-500 font-semibold mt-1">🧾 Issued vouchers</p>
        </div>
      </div>

      {/* 🔍 Search & Payment Method Filter */}
      <div className="bg-surface-white p-4 rounded-2xl border border-line-gray-100 shadow-sm flex flex-col sm:flex-row gap-3 print:hidden">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-gray-600" size={16} />
          <input
            type="text"
            placeholder="Search by Receipt No, Customer Name, Iqama or Service..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2.5 bg-surface-gray-50 border rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 text-xs sm:text-sm font-medium"
          />
        </div>

        <select
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value)}
          className="px-4 py-2.5 bg-surface-gray-50 border rounded-xl text-xs sm:text-sm font-bold text-ink-gray-700 outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
        >
          <option value="ALL">All Payment Methods</option>
          <option value="Cash">Cash</option>
          <option value="Bank Transfer">Bank Transfer</option>
          <option value="POS/Card">POS/Card</option>
          <option value="STC Pay">STC Pay</option>
          <option value="Urpay">Urpay</option>
        </select>
      </div>

      {/* 📱💻 Receipts List: Mobile Cards + Desktop Table View */}
      <div className="bg-surface-white rounded-2xl border border-line-gray-100 shadow-sm overflow-hidden print:hidden">
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-2">
            <Loader2 className="animate-spin text-ink-emerald-700" size={36}/>
            <span className="text-xs font-bold text-ink-gray-600">Loading Money Receipts...</span>
          </div>
        ) : filteredReceipts.length === 0 ? (
          <div className="py-16 text-center text-ink-gray-600 text-sm p-6">
            No money receipts found. Click &quot;Generate Money Receipt&quot; to issue one.
          </div>
        ) : (
          <>
            {/* 📱 Mobile Card View */}
            <div className="grid grid-cols-1 gap-3 p-3 md:hidden">
              {filteredReceipts.map((item) => (
                <div key={item.id} className="p-4 bg-surface-gray-50 rounded-2xl border border-line-gray-200 space-y-3">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="px-2 py-0.5 text-xs print:text-[10px] font-black font-mono bg-surface-emerald-100 text-ink-emerald-900 rounded">
                        {item.receipt_no}
                      </span>
                      <p className="font-black text-ink-gray-900 text-sm mt-1">{item.customer_name}</p>
                    </div>
                    <span className="text-xs font-black text-ink-emerald-700 bg-surface-white px-2.5 py-1 rounded-xl border border-line-emerald-200">
                      {item.amount_paid.toLocaleString()} SAR
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs print:text-[11px] font-mono text-ink-gray-600 bg-surface-white p-2.5 rounded-xl border border-line-gray-100">
                    <div><strong>Service:</strong> {item.service_name}</div>
                    <div><strong>Method:</strong> {item.payment_method}</div>
                    <div><strong>Date:</strong> {item.receipt_date}</div>
                    <div><strong>By:</strong> {item.received_by}</div>
                  </div>

                  <div className="flex justify-end gap-2 pt-1 border-t border-line-gray-200">
                    <button
                      onClick={() => { setSelectedReceipt(item); setIsPrintModalOpen(true); }}
                      className="p-2 bg-surface-emerald-50 text-ink-emerald-700 rounded-xl text-xs font-bold flex items-center gap-1 border border-line-emerald-200"
                    >
                      <Printer size={14}/> Print Receipt
                    </button>

                  </div>
                </div>
              ))}
            </div>

            {/* 💻 Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="bg-surface-gray-50 text-ink-gray-500 font-black border-b border-line-gray-200 uppercase text-xs print:text-[10px] tracking-widest">
                  <tr>
                    <th className="px-6 py-4">Receipt No & Date</th>
                    <th className="px-6 py-4">Customer & Iqama/CR</th>
                    <th className="px-6 py-4">Service Description</th>
                    <th className="px-6 py-4">Payment Method</th>
                    <th className="px-6 py-4">Amount Paid</th>
                    <th className="px-6 py-4">Received By</th>
                    <th className="px-6 py-4 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-gray-100">
                  {filteredReceipts.map((item) => (
                    <tr key={item.id} className="hover:bg-surface-emerald-50/20 transition">

                      {/* Receipt No & Date */}
                      <td className="px-6 py-4">
                        <span className="font-mono font-black text-xs bg-surface-emerald-100 text-ink-emerald-900 px-2 py-0.5 rounded border border-line-emerald-200">
                          {item.receipt_no}
                        </span>
                        <p className="text-xs print:text-[10px] text-ink-gray-600 font-semibold mt-1">
                          📅 {item.receipt_date}
                        </p>
                      </td>

                      {/* Customer Info */}
                      <td className="px-6 py-4">
                        <p className="font-black text-ink-gray-900 uppercase">{item.customer_name}</p>
                        {item.iqama_or_cr && (
                          <p className="text-xs print:text-[10px] font-mono text-ink-gray-500 mt-0.5">ID: {item.iqama_or_cr}</p>
                        )}
                      </td>

                      {/* Service Description */}
                      <td className="px-6 py-4 font-semibold text-ink-gray-700 max-w-[200px] truncate" title={item.service_name}>
                        {item.service_name}
                      </td>

                      {/* Payment Method */}
                      <td className="px-6 py-4">
                        <span className="px-2.5 py-1 text-xs font-bold rounded-lg bg-surface-gray-100 text-ink-gray-700 border border-line-gray-200">
                          {item.payment_method}
                        </span>
                        {item.transaction_ref && (
                          <p className="text-xs print:text-[9px] font-mono text-ink-gray-600 mt-0.5">Ref: {item.transaction_ref}</p>
                        )}
                      </td>

                      {/* Amount Paid */}
                      <td className="px-6 py-4">
                        <span className="font-black text-ink-emerald-700 text-base">
                          {item.amount_paid.toLocaleString()} SAR
                        </span>
                      </td>

                      {/* Received By */}
                      <td className="px-6 py-4 text-xs font-bold text-ink-gray-600">
                        <User size={12} className="inline mr-1 text-ink-emerald-700"/> {item.received_by}
                      </td>

                      {/* Actions */}
                      <td className="px-6 py-4 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => { setSelectedReceipt(item); setIsPrintModalOpen(true); }}
                            className="p-2 bg-surface-emerald-50 hover:bg-surface-emerald-100 text-ink-emerald-700 rounded-xl transition border border-line-emerald-200 flex items-center gap-1 text-xs font-bold"
                            title="Print Receipt"
                          >
                            <Printer size={15}/> Print
                          </button>

                        </div>
                      </td>

                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* 🚀 Create Receipt Modal */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm overflow-y-auto">
          <div className="bg-surface-white w-full max-w-2xl rounded-3xl shadow-2xl my-auto overflow-hidden animate-in zoom-in-95 max-h-[92vh] flex flex-col">

            <div className="bg-emerald-700 px-6 py-4 flex justify-between items-center text-white shrink-0">
              <div className="flex items-center gap-2">
                <Receipt size={22}/>
                <h3 className="font-black text-base sm:text-lg uppercase tracking-wider">Generate Money Receipt</h3>
              </div>
              <button onClick={() => setIsCreateModalOpen(false)} className="p-1 rounded-full hover:bg-white/20 transition">
                <X size={22}/>
              </button>
            </div>

            <form onSubmit={handleCreateReceipt} className="p-5 sm:p-6 space-y-4 overflow-y-auto custom-scrollbar flex-1">

              {/* ১. কাস্টমার ড্রপডাউন (সিলেক্ট করলে বাকি ডাটা অটো বসবে) */}
              <div>
                <label className="text-xs print:text-[10px] font-bold text-ink-gray-500 uppercase ml-1">Select Registered Customer (Optional Auto-fill)</label>
                <select
                  value={formData.customerId}
                  onChange={(e) => handleCustomerSelect(e.target.value)}
                  className="w-full border-2 border-line-emerald-200 p-2.5 rounded-xl text-xs sm:text-sm font-bold outline-none focus:border-emerald-500 bg-surface-emerald-50/50 cursor-pointer mt-1"
                >
                  <option value="">-- Or Enter Custom Customer Below --</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.custom_id || 'ID'} - {c.customer_name} (Due: {c.due_amount || 0} SAR)
                    </option>
                  ))}
                </select>
              </div>

              {/* কাস্টমার নাম ও মোবাইল */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs print:text-[10px] font-bold text-ink-gray-500 uppercase ml-1">Customer / Company Name <span className="text-ink-red-700">*</span></label>
                  <input
                    required
                    value={formData.customerName}
                    onChange={(e) => setFormData({...formData, customerName: e.target.value})}
                    className="w-full border-2 border-line-gray-200 p-2.5 rounded-xl text-xs sm:text-sm font-bold outline-none focus:border-emerald-500 bg-surface-gray-50"
                    placeholder="Full Customer Name"
                  />
                </div>
                <div>
                  <label className="text-xs print:text-[10px] font-bold text-ink-gray-500 uppercase ml-1">Iqama / CR No</label>
                  <input
                    value={formData.iqamaOrCr}
                    onChange={(e) => setFormData({...formData, iqamaOrCr: e.target.value})}
                    className="w-full border-2 border-line-gray-200 p-2.5 rounded-xl text-xs sm:text-sm font-bold font-mono outline-none focus:border-emerald-500 bg-surface-gray-50"
                    placeholder="2XXXXXXXXX / 1010XXXXXX"
                  />
                </div>
              </div>

              {/* মোবাইল ও সার্ভিস বিবরণ */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs print:text-[10px] font-bold text-ink-gray-500 uppercase ml-1">Phone Number</label>
                  <input
                    value={formData.phone}
                    onChange={(e) => setFormData({...formData, phone: e.target.value})}
                    className="w-full border-2 border-line-gray-200 p-2.5 rounded-xl text-xs sm:text-sm font-bold font-mono outline-none focus:border-emerald-500 bg-surface-gray-50"
                    placeholder="05XXXXXXXX"
                  />
                </div>
                <div>
                  <label className="text-xs print:text-[10px] font-bold text-ink-gray-500 uppercase ml-1">Service / Payment For <span className="text-ink-red-700">*</span></label>
                  <input
                    required
                    value={formData.serviceName}
                    onChange={(e) => setFormData({...formData, serviceName: e.target.value})}
                    className="w-full border-2 border-line-gray-200 p-2.5 rounded-xl text-xs sm:text-sm font-bold outline-none focus:border-emerald-500 bg-surface-gray-50"
                    placeholder="e.g. Kafala Transfer / Visa Fee"
                  />
                </div>
              </div>

              {/* পেমেন্ট এমাউন্ট ও মেথড */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-surface-emerald-50/80 p-4 rounded-2xl border border-line-emerald-200">
                <div>
                  <label className="text-xs print:text-[10px] font-black text-ink-emerald-900 uppercase ml-1 flex items-center gap-1">
                    <DollarSign size={12}/> Received Amount (SAR) <span className="text-ink-red-700">*</span>
                  </label>
                  <input
                    required
                    type="number"
                    value={formData.amountPaid}
                    onChange={(e) => setFormData({...formData, amountPaid: e.target.value})}
                    className="w-full border border-line-emerald-300 p-3 rounded-xl text-lg font-black outline-none text-ink-emerald-950 bg-surface-white focus:ring-2 focus:ring-emerald-500 mt-1"
                    placeholder="0 SAR"
                  />
                </div>

                <div>
                  <label className="text-xs print:text-[10px] font-black text-ink-emerald-900 uppercase ml-1">
                    Payment Method <span className="text-ink-red-700">*</span>
                  </label>
                  <select
                    value={formData.paymentMethod}
                    onChange={(e) => setFormData({...formData, paymentMethod: e.target.value as MoneyReceipt["payment_method"]})}
                    className="w-full border border-line-emerald-300 p-3 rounded-xl text-sm font-black outline-none focus:ring-2 focus:ring-emerald-500 bg-surface-white text-ink-gray-800 cursor-pointer mt-1"
                  >
                    <option value="Cash">Cash (نقدي)</option>
                    <option value="Bank Transfer">Bank Transfer (تحويل بنكي)</option>
                    <option value="POS/Card">POS / Card (شبكة)</option>
                    <option value="STC Pay">STC Pay</option>
                    <option value="Urpay">Urpay</option>
                  </select>
                </div>
              </div>

              {/* ট্রানজেকশন রেফারেন্স ও রিসিভিং অফিসার */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs print:text-[10px] font-bold text-ink-gray-500 uppercase ml-1">Transaction Ref / ID</label>
                  <input
                    value={formData.transactionRef}
                    onChange={(e) => setFormData({...formData, transactionRef: e.target.value})}
                    className="w-full border-2 border-line-gray-200 p-2.5 rounded-xl text-xs font-mono font-bold outline-none focus:border-emerald-500 bg-surface-gray-50"
                    placeholder="Bank Ref / Card No"
                  />
                </div>
                <div>
                  <label className="text-xs print:text-[10px] font-bold text-ink-gray-500 uppercase ml-1">Received By (Staff) <span className="text-ink-red-700">*</span></label>
                  <select
                    required
                    value={formData.receivedBy}
                    onChange={(e) => setFormData({...formData, receivedBy: e.target.value})}
                    className="w-full border-2 border-line-gray-200 p-2.5 rounded-xl text-xs font-bold outline-none focus:border-emerald-500 bg-surface-gray-50 cursor-pointer"
                  >
                    <option value="">Select Staff</option>
                    {staffList.map((s, i) => (
                      <option key={i} value={s.name}>{s.name} ({s.role})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs print:text-[10px] font-bold text-ink-gray-500 uppercase ml-1">Receipt Date</label>
                  <input
                    type="date"
                    value={formData.receiptDate}
                    onChange={(e) => setFormData({...formData, receiptDate: e.target.value})}
                    className="w-full border-2 border-line-gray-200 p-2.5 rounded-xl text-xs font-bold outline-none focus:border-emerald-500 bg-surface-gray-50 cursor-pointer"
                  />
                </div>
              </div>

              <button
                disabled={saving}
                type="submit"
                className="w-full mt-2 bg-action-emerald-600 hover:bg-emerald-700 disabled:bg-gray-600 text-white py-4 rounded-xl font-black uppercase tracking-wider text-xs sm:text-sm transition flex items-center justify-center gap-2 shadow-lg"
              >
                {saving ? <Loader2 className="animate-spin" size={18}/> : <CheckCircle2 size={18}/>}
                Save & Print Official Receipt
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 🖨️ Official Printable Money Receipt Modal (Saudi Standard Voucher Format) */}
      {isPrintModalOpen && selectedReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-sm overflow-y-auto print:p-0 print:bg-surface-white">
          <div className="bg-surface-white w-full max-w-xl rounded-3xl shadow-2xl overflow-hidden my-auto print:shadow-none print:w-full print:max-w-full">

            {/* Header buttons (hidden when printing) */}
            <div className="bg-slate-900 px-6 py-3 flex justify-between items-center text-white print:hidden">
              <span className="text-xs font-bold text-ink-emerald-400">Official Money Receipt Voucher</span>
              <div className="flex gap-2">
                <button onClick={handlePrint} className="px-4 py-1.5 bg-action-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1 shadow">
                  <Printer size={14}/> Print Now
                </button>
                <button onClick={() => setIsPrintModalOpen(false)} className="p-1.5 rounded-full hover:bg-white/20">
                  <X size={18}/>
                </button>
              </div>
            </div>

            {/* 🧾 Receipt Voucher Content (Print Ready) */}
            <div className="p-8 sm:p-10 space-y-6 text-ink-gray-900 font-sans border border-line-gray-100">

              {/* Branch Voucher Header */}
              <div className="flex justify-between items-start border-b-2 border-emerald-600 pb-4">
                <div>
                  <h2 className="text-2xl font-black tracking-wider text-ink-emerald-900">KSA PORTAL BRANCH</h2>
                  <p className="text-xs text-ink-gray-500 font-medium">Business Services & Manpower Solutions</p>
                  <p className="text-xs print:text-[11px] text-ink-gray-600 font-mono">Riyadh Main Office, Kingdom of Saudi Arabia</p>
                </div>
                <div className="text-right">
                  <span className="text-xs font-black bg-surface-emerald-100 text-ink-emerald-900 px-3 py-1 rounded-full uppercase">
                    Official Receipt
                  </span>
                  <p className="text-sm font-black font-mono mt-2 text-ink-emerald-700">{selectedReceipt.receipt_no}</p>
                  <p className="text-xs text-ink-gray-500">Date: {selectedReceipt.receipt_date}</p>
                </div>
              </div>

              {/* Amount Highlight Box */}
              <div className="bg-surface-emerald-50/70 border-2 border-dashed border-line-emerald-300 p-4 rounded-2xl flex justify-between items-center">
                <div>
                  <p className="text-xs font-bold text-ink-gray-500 uppercase">Received Amount (المبلغ المستلم)</p>
                  <h3 className="text-3xl font-black text-ink-emerald-800">{selectedReceipt.amount_paid.toLocaleString()} SAR</h3>
                </div>
                <div className="text-right font-mono text-xs font-bold text-ink-emerald-900">
                  <p className="bg-surface-white px-3 py-1 rounded-lg border border-line-emerald-200">
                    Paid via: {selectedReceipt.payment_method}
                  </p>
                  {selectedReceipt.transaction_ref && <p className="text-xs print:text-[10px] text-ink-gray-500 mt-1">Ref: {selectedReceipt.transaction_ref}</p>}
                </div>
              </div>

              {/* Customer & Service Details Table */}
              <div className="border border-line-gray-200 rounded-2xl overflow-hidden text-xs">
                <div className="grid grid-cols-3 p-3 bg-surface-gray-50 border-b font-bold text-ink-gray-500 uppercase">
                  <span>Customer Name</span>
                  <span>Iqama / CR No</span>
                  <span>Contact Phone</span>
                </div>
                <div className="grid grid-cols-3 p-3 font-semibold border-b">
                  <span className="font-black text-ink-gray-900">{selectedReceipt.customer_name}</span>
                  <span className="font-mono">{selectedReceipt.iqama_or_cr || "N/A"}</span>
                  <span className="font-mono">{selectedReceipt.customer_phone || "N/A"}</span>
                </div>
                <div className="p-3 bg-surface-gray-50/50">
                  <p className="font-bold text-ink-gray-500">Payment Description / Purpose:</p>
                  <p className="font-bold text-ink-gray-800 mt-0.5">{selectedReceipt.service_name}</p>
                </div>
              </div>

              {/* Signature & Stamp Section */}
              <div className="grid grid-cols-2 gap-8 pt-8 border-t border-line-gray-200 text-xs">
                <div>
                  <p className="font-bold text-ink-gray-500">Received By:</p>
                  <p className="font-black text-ink-gray-900 mt-1">{selectedReceipt.received_by}</p>
                  <div className="mt-8 border-b border-line-gray-300 w-36"></div>
                  <span className="text-xs print:text-[10px] text-ink-gray-600">Cashier / Staff Signature</span>
                </div>

                <div className="text-right flex flex-col items-end">
                  <p className="font-bold text-ink-gray-500">Branch Official Seal:</p>
                  <div className="w-20 h-20 border-2 border-dashed border-line-gray-300 rounded-full flex items-center justify-center text-xs print:text-[9px] text-ink-gray-600 font-bold mt-1">
                    SEAL / STAMP
                  </div>
                </div>
              </div>

              {/* Footer Note */}
              <p className="text-xs print:text-[10px] text-center text-ink-gray-600 pt-4 border-t">
                This is a computer-generated official money receipt voucher from KSA Portal Branch.
              </p>

            </div>
          </div>
        </div>
      )}

    </div>
  );
}
