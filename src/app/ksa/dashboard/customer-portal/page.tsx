"use client";
import type {KsaServiceRequest} from '../../../../../types/ksa-service';
import {legacyDocumentUrl} from '@/lib/documents/legacy-client';

import { useState, useEffect, useMemo, useCallback, ChangeEvent } from "react";
import { supabase } from "@/lib/supabase";
import toast from "react-hot-toast";
import { Toaster } from "@/components/theme/ThemedToaster";
import {
  Loader2,
  Search,
  Plus,
  User,
  X,
  CheckCircle2,
  Eye,
  Edit3,
  UploadCloud,
  Phone,
  CreditCard,
  Lock,
  PhoneCall
} from "lucide-react";

interface ServiceCategoryItem {
  id: string;
  name: string;
  name_ar?: string;
  service_type: string;
  gov_fee: number;
  service_charge: number;
  total_amount?: number;
}

export default function CustomerPortalPage() {
  const [loading, setLoading] = useState(true);
  const [dataList, setDataList] = useState<KsaServiceRequest[]>([]);
  const [searchTerm, setSearchTerm] = useState("");

  // 🧑‍💼 KSA Staff List State (ksa_branch_staff_list টেবিল থেকে আসবে)
  const [staffList, setStaffList] = useState<{ name: string; role?: string }[]>([]);
  const [selectedStaffFilter, setSelectedStaffFilter] = useState("All");

  // 🏷️ Service Categories State (ksa_service_categories টেবিল থেকে আসবে)
  const [categoriesList, setCategoriesList] = useState<ServiceCategoryItem[]>([]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<KsaServiceRequest | null>(null);
  const [viewingItem, setViewingItem] = useState<KsaServiceRequest | null>(null);
  const [saving, setSaving] = useState(false);

  // ফাইল আপলোড স্টেট
  const [passportFile, setPassportFile] = useState<string | null>(null);
  const [iqamaFile, setIqamaFile] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    name: "",
    passportNo: "",
    mobile: "",
    whatsapp: "",
    emergencyMobile: "",
    iqamaNo: "",
    iqamaExpiry: "",
    serviceType: "General",
    categoryName: "",
    staffName: "",
    serviceAmount: "", // ম্যানুয়ালি লেখা যাবে
    serviceCharge: "0", // এডিট করা যাবে না (Read-only)
    paidAmount: "",    // ম্যানুয়ালি লেখা যাবে
    status: "Pending"
  });

  const [loadedAt, setLoadedAt] = useState(() => Date.now());
  const applySnapshot = useCallback((snapshot: Awaited<ReturnType<typeof readPortalSnapshot>>) => {
    setDataList(snapshot.customers);
    setStaffList(snapshot.staff);
    setCategoriesList(snapshot.categories);
    setLoadedAt(Date.now());
    setLoading(false);
  }, []);
  const fetchData = async () => {
    setLoading(true);
    try { applySnapshot(await readPortalSnapshot()); }
    catch { toast.error("Could not load customer records. Please retry."); setLoading(false); }
  };
  useEffect(() => {
    const controller = new AbortController();
    void readPortalSnapshot(controller.signal).then(snapshot => {
      if (!controller.signal.aborted) applySnapshot(snapshot);
    }).catch(() => {
      if (!controller.signal.aborted) { toast.error("Could not load customer records. Please retry."); setLoading(false); }
    });
    return () => controller.abort();
  }, [applySnapshot]);

  // ফাইল কনভার্সন
  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>, type: 'passport' | 'iqama') => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        toast.error("ফাইল সাইজ সর্বোচ্চ 2MB হতে হবে!");
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        if (type === 'passport') setPassportFile(reader.result as string);
        if (type === 'iqama') setIqamaFile(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  // 🏷️ ক্যাটাগরি পরিবর্তনের সাথে সাথে Service Amount এবং ফিক্সড Service Charge অটো সেট হওয়া
  const handleCategoryChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const selectedName = e.target.value;
    const foundCat = categoriesList.find(c => c.name === selectedName);

    if (foundCat) {
      setFormData({
        ...formData,
        categoryName: foundCat.name,
        serviceType: foundCat.service_type || "General",
        serviceAmount: foundCat.gov_fee ? foundCat.gov_fee.toString() : "0",
        serviceCharge: foundCat.service_charge ? foundCat.service_charge.toString() : "0"
      });
    } else {
      setFormData({
        ...formData,
        categoryName: selectedName,
        serviceType: "General",
        serviceAmount: "",
        serviceCharge: "0"
      });
    }
  };

  // কুইক স্ট্যাটাস চেঞ্জ
  const handleQuickStatusChange = async (id: string, newStatus: string) => {
    const { error } = await supabase
      .from('ksa_customer_list')
      .update({ status: newStatus, updated_at: new Date().toISOString() })
      .eq('id', id);

    if (!error) {
      toast.success(`Status updated to ${newStatus}`);
      setDataList(dataList.map(item => item.id === id ? { ...item, status: newStatus } : item));
    } else {
      toast.error("Failed to update status");
    }
  };

  // কাস্টম আইডি জেনারেশন (KSA-001, KSA-002...)
  const generateCustomId = () => {
    const nextNum = dataList.length + 1;
    return `KSA-${String(nextNum).padStart(3, '0')}`;
  };

  // 💾 ksa_customer_list টেবিলে ডাটা সেভ বা আপডেট
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);

    const sAmount = parseFloat(formData.serviceAmount || "0");
    const sCharge = parseFloat(formData.serviceCharge || "0");
    const total = sAmount + sCharge;
    const paid = parseFloat(formData.paidAmount || "0");
    const due = Math.max(0, total - paid);

    const submittedAt = new Date();
    const payload = {
      ...(editingItem ? {} : {custom_id: generateCustomId()}),
      customer_name: formData.name,
      passport_no: formData.passportNo || null,
      customer_phone: formData.mobile,
      whatsapp: formData.whatsapp || null,
      iqama_or_cr: formData.iqamaNo || `TEMP-${submittedAt.getTime().toString().slice(-5)}`,
      iqama_expiry: formData.iqamaExpiry || null,
      category_name: formData.categoryName || "General Registration",
      service_type: formData.serviceType || "General",
      assigned_staff: formData.staffName,
      gov_fee: sAmount, // Service Amount
      service_charge: sCharge, // Fixed Service Charge
      total_amount: total, // Service Amount + Service Charge
      paid_amount: paid,
      due_amount: due,
      status: formData.status || "Pending",
      passport_copy_url: passportFile,
      iqama_copy_url: iqamaFile,
      remarks: formData.emergencyMobile ? `Emergency: ${formData.emergencyMobile}` : null,
      updated_at: new Date().toISOString()
    };

    let error;
    if (editingItem) {
      const res = await supabase.from('ksa_customer_list').update(payload).eq('id', editingItem.id);
      error = res.error;
    } else {
      const res = await supabase.from('ksa_customer_list').insert([payload]);
      error = res.error;
    }

    if (error) {
      toast.error(`Failed to save: ${error.message}`);
    } else {
      toast.success(editingItem ? "Customer Updated Successfully!" : "Customer Saved to KSA CUSTOMER LIST!");
      closeModal();
      fetchData();
    }
    setSaving(false);
  };

  const openEditModal = (item: KsaServiceRequest) => {
    setEditingItem(item);

    // Remarks থেকে emergency mobile ফিল্টার করা
    let emPhone = "";
    if (item.remarks && item.remarks.includes("Emergency: ")) {
      emPhone = item.remarks.replace("Emergency: ", "");
    }

    setFormData({
      name: item.customer_name || "",
      passportNo: item.passport_no || "",
      mobile: item.customer_phone || "",
      whatsapp: item.whatsapp || "",
      emergencyMobile: emPhone,
      iqamaNo: item.iqama_or_cr || "",
      iqamaExpiry: item.iqama_expiry || "",
      categoryName: item.category_name || "",
      serviceType: item.service_type || "General",
      staffName: item.assigned_staff || "",
      serviceAmount: item.gov_fee?.toString() || item.total_amount?.toString() || "0",
      serviceCharge: item.service_charge?.toString() || "0",
      paidAmount: item.paid_amount?.toString() || "",
      status: item.status || "Pending"
    });
    setPassportFile(item.passport_copy_url || null);
    setIqamaFile(item.iqama_copy_url || null);
    setIsModalOpen(true);
  };

  const openViewModal = (item: KsaServiceRequest) => {
    setViewingItem(item);
    setIsViewModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingItem(null);
    setPassportFile(null);
    setIqamaFile(null);
    setFormData({
      name: "", passportNo: "", mobile: "", whatsapp: "", emergencyMobile: "",
      iqamaNo: "", iqamaExpiry: "", serviceType: "General", categoryName: "",
      staffName: "", serviceAmount: "", serviceCharge: "0", paidAmount: "", status: "Pending"
    });
  };

  const stats = useMemo(() => {
    const now = new Date(loadedAt);
    const currentMonth = now.getMonth(), currentYear = now.getFullYear();
    let thisMonth = 0; let lastMonth = 0;
    dataList.forEach(item => {
      if (!item.created_at) return;
      const date = new Date(item.created_at);
      if (date.getFullYear() === currentYear && date.getMonth() === currentMonth) thisMonth++;
      if (date.getFullYear() === currentYear && date.getMonth() === currentMonth - 1) lastMonth++;
    });
    return { total: dataList.length, thisMonth, lastMonth };
  }, [dataList, loadedAt]);

  const filteredData = dataList.filter(item => {
    const matchSearch =
      item.customer_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.passport_no?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.iqama_or_cr?.includes(searchTerm) ||
      item.custom_id?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.customer_phone?.includes(searchTerm);
    const matchStaff = selectedStaffFilter === "All" || item.assigned_staff === selectedStaffFilter;
    return matchSearch && matchStaff;
  });

  return (
    <div className="w-full relative pb-20 space-y-6">
      <Toaster position="top-center" />

      {/* Stats Section */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-surface-teal-50 border border-line-teal-200 p-5 rounded-2xl flex justify-between items-center shadow-sm">
          <div><p className="text-xs print:text-[10px] font-black text-ink-teal-700 uppercase">Total Customers</p><h3 className="text-2xl font-black text-ink-teal-800">{stats.total}</h3></div>
        </div>
        <div className="bg-surface-blue-50 border border-line-blue-200 p-5 rounded-2xl flex justify-between items-center shadow-sm">
          <div><p className="text-xs print:text-[10px] font-black text-ink-blue-700 uppercase">This Month</p><h3 className="text-2xl font-black text-ink-blue-800">{stats.thisMonth}</h3></div>
        </div>
        <div className="bg-surface-orange-50 border border-line-orange-200 p-5 rounded-2xl flex justify-between items-center shadow-sm">
          <div><p className="text-xs print:text-[10px] font-black text-ink-orange-700 uppercase">Last Month</p><h3 className="text-2xl font-black text-ink-orange-800">{stats.lastMonth}</h3></div>
        </div>
      </div>

      {/* Header & Filters */}
      <div className="bg-surface-white shadow-sm border border-line-gray-200 rounded-2xl p-4 flex flex-col md:flex-row justify-between items-center gap-4">
        <div className="flex flex-col sm:flex-row w-full md:w-auto gap-3">

          {/* 🧑‍💼 KSA Staff Filter */}
          <select
            value={selectedStaffFilter}
            onChange={(e) => setSelectedStaffFilter(e.target.value)}
            className="w-full sm:w-56 border border-line-gray-300 p-2.5 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-teal-500 bg-surface-gray-50 cursor-pointer"
          >
            <option value="All">All KSA Staff ({staffList.length})</option>
            {staffList.map((s, i) => (
              <option key={i} value={s.name}>
                {s.name} {s.role ? `(${s.role})` : ''}
              </option>
            ))}
          </select>

          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-gray-600" size={16} />
            <input type="text" placeholder="Search ID, Name, Iqama..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="w-full pl-9 pr-3 py-2.5 border border-line-gray-300 rounded-xl text-xs outline-none focus:ring-2 focus:ring-teal-500 font-bold bg-surface-gray-50" />
          </div>
        </div>

        <button onClick={() => { closeModal(); setIsModalOpen(true); }} className="w-full md:w-auto bg-action-teal-600 hover:bg-teal-700 text-white px-6 py-3 rounded-xl text-xs font-black uppercase tracking-widest shadow-md transition flex items-center justify-center gap-2">
          <Plus size={18}/> New Registration
        </button>
      </div>

      {/* Table Area (Mobile Cards + Desktop Table View) */}
      <div className="bg-surface-white rounded-2xl shadow-sm border border-line-gray-200 overflow-hidden">
        {loading ? (
          <div className="py-20 flex justify-center"><Loader2 className="animate-spin text-ink-teal-700" size={40}/></div>
        ) : filteredData.length === 0 ? (
          <div className="py-16 text-center text-ink-gray-600 text-sm">
            No records found in <span className="font-mono font-bold">ksa_customer_list</span>.
          </div>
        ) : (
          <>
            {/* 📱 Mobile Card View */}
            <div className="grid grid-cols-1 gap-3 p-3 md:hidden">
              {filteredData.map((item, index) => (
                <div key={item.id} className="p-4 bg-surface-gray-50 rounded-2xl border border-line-gray-200 space-y-3">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="px-2 py-0.5 text-xs print:text-[10px] font-black font-mono bg-surface-teal-100 text-ink-teal-800 rounded">
                        {item.custom_id || `KSA-${String(filteredData.length - index).padStart(3, '0')}`}
                      </span>
                      <p className="font-black text-ink-gray-900 text-sm mt-1">{item.customer_name}</p>
                    </div>

                    <select
                      value={item.status || "Pending"}
                      onChange={(e) => handleQuickStatusChange(item.id, e.target.value)}
                      className={`text-xs print:text-[10px] font-black uppercase rounded-lg px-2 py-1 outline-none border cursor-pointer ${
                        item.status === 'Completed' ? 'bg-surface-emerald-50 text-ink-emerald-700 border-line-emerald-300' :
                        item.status === 'Processing' ? 'bg-surface-blue-50 text-ink-blue-700 border-line-blue-300' :
                        'bg-surface-amber-50 text-ink-amber-700 border-line-amber-300'
                      }`}
                    >
                      <option value="Pending">Pending</option>
                      <option value="Processing">Processing</option>
                      <option value="Completed">Completed</option>
                    </select>
                  </div>

                  <p className="text-xs font-bold text-ink-teal-700 bg-surface-white p-2 rounded-xl border border-line-gray-100">
                    🏷️ {item.category_name || item.service_type}
                  </p>

                  <div className="grid grid-cols-2 gap-2 text-xs print:text-[11px] font-mono text-ink-gray-600 bg-surface-white p-2.5 rounded-xl border border-line-gray-100">
                    <div><strong>IQ:</strong> {item.iqama_or_cr || "N/A"}</div>
                    <div><strong>PP:</strong> {item.passport_no || "N/A"}</div>
                    <div><strong>📱:</strong> {item.customer_phone || "N/A"}</div>
                    <div><strong>👤 Staff:</strong> {item.assigned_staff || "N/A"}</div>
                  </div>

                  <div className="flex justify-between items-center text-xs pt-1 border-t border-line-gray-200">
                    <div>
                      <span className="font-black text-ink-gray-900">{item.total_amount || 0} SAR</span>
                      <div className="text-xs print:text-[10px]">
                        <span className="text-ink-emerald-700 font-bold">Paid: {item.paid_amount || 0}</span>
                        {Number(item.due_amount) > 0 && <span className="text-ink-rose-600 font-bold ml-2">Due: {item.due_amount}</span>}
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <button onClick={() => openViewModal(item)} className="p-2 bg-surface-blue-50 text-ink-blue-700 rounded-xl hover:bg-surface-blue-100 transition">
                        <Eye size={16}/>
                      </button>
                      <button onClick={() => openEditModal(item)} className="p-2 bg-surface-amber-50 text-ink-amber-800 rounded-xl hover:bg-surface-amber-100 transition">
                        <Edit3 size={16}/>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* 💻 Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="bg-surface-gray-50 text-ink-gray-500 font-black border-b border-line-gray-200 uppercase text-xs print:text-[10px] tracking-widest">
                  <tr>
                    <th className="px-6 py-4">ID, Date & Category</th>
                    <th className="px-6 py-4">Client & Info</th>
                    <th className="px-6 py-4">Contact & Staff</th>
                    <th className="px-6 py-4">Total / Paid / Due</th>
                    <th className="px-6 py-4 text-center">Status</th>
                    <th className="px-6 py-4 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-gray-100">
                  {filteredData.map((item, index) => (
                    <tr key={item.id} className="hover:bg-surface-teal-50/30 transition">

                      {/* ID, Date & Category */}
                      <td className="px-6 py-4">
                        <span className="font-mono font-black text-xs bg-surface-teal-100 text-ink-teal-900 px-2 py-0.5 rounded border border-line-teal-200">
                          {item.custom_id || `KSA-${String(filteredData.length - index).padStart(3, '0')}`}
                        </span>
                        <p className="text-xs print:text-[10px] text-ink-gray-600 font-semibold mt-1">
                          📅 {item.created_at ? new Date(item.created_at).toLocaleDateString() : '—'}
                        </p>
                        <p className="text-xs print:text-[11px] font-bold text-ink-teal-700 mt-1 max-w-[200px] truncate" title={item.category_name}>
                          🏷️ {item.category_name || item.service_type}
                        </p>
                      </td>

                      {/* Client & Info */}
                      <td className="px-6 py-4">
                        <p className="font-black text-ink-gray-900 uppercase">{item.customer_name}</p>
                        <div className="flex gap-2 mt-1 text-xs print:text-[11px] font-mono">
                          <span className="text-ink-gray-600 bg-surface-gray-100 px-1.5 py-0.5 rounded">IQ: {item.iqama_or_cr || "N/A"}</span>
                          {item.passport_no && <span className="text-ink-gray-600 bg-surface-gray-100 px-1.5 py-0.5 rounded">PP: {item.passport_no}</span>}
                        </div>
                      </td>

                      {/* Contact & Staff */}
                      <td className="px-6 py-4">
                        <p className="text-xs font-bold text-ink-gray-800 flex items-center gap-1">
                          <Phone size={12} className="text-ink-teal-700"/> {item.customer_phone || "N/A"}
                        </p>
                        <p className="text-xs font-bold text-ink-blue-700 mt-1 flex items-center gap-1">
                          <User size={12}/> {item.assigned_staff || "Unassigned"}
                        </p>
                      </td>

                      {/* Total / Paid / Due */}
                      <td className="px-6 py-4">
                        <p className="font-black text-ink-gray-900">{Number(item.total_amount || 0).toLocaleString()} SAR</p>
                        <div className="flex gap-2 mt-1 text-xs print:text-[11px]">
                          <span className="font-bold text-ink-emerald-700">Paid: {Number(item.paid_amount || 0).toLocaleString()}</span>
                          {Number(item.due_amount) > 0 && (
                            <span className="font-bold text-ink-rose-600">Due: {Number(item.due_amount).toLocaleString()}</span>
                          )}
                        </div>
                      </td>

                      {/* Status */}
                      <td className="px-6 py-4 text-center">
                        <select
                          value={item.status || "Pending"}
                          onChange={(e) => handleQuickStatusChange(item.id, e.target.value)}
                          className={`text-xs font-black uppercase rounded-xl px-3 py-1.5 outline-none border cursor-pointer ${
                            item.status === 'Completed' ? 'bg-surface-emerald-50 text-ink-emerald-700 border-line-emerald-300' :
                            item.status === 'Processing' ? 'bg-surface-blue-50 text-ink-blue-700 border-line-blue-300' :
                            'bg-surface-amber-50 text-ink-amber-700 border-line-amber-300'
                          }`}
                        >
                          <option value="Pending">Pending</option>
                          <option value="Processing">Processing</option>
                          <option value="Completed">Completed</option>
                        </select>
                      </td>

                      {/* Actions */}
                      <td className="px-6 py-4 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => openViewModal(item)}
                            className="p-2 bg-surface-blue-50 hover:bg-surface-blue-100 text-ink-blue-700 rounded-xl transition border border-line-blue-200"
                            title="View Details"
                          >
                            <Eye size={16}/>
                          </button>
                          <button
                            onClick={() => openEditModal(item)}
                            className="p-2 bg-surface-amber-50 hover:bg-surface-amber-100 text-ink-amber-800 rounded-xl transition border border-line-amber-200"
                            title="Edit Details"
                          >
                            <Edit3 size={16}/>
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

      {/* 🚀 Modal Form */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm overflow-y-auto">
          <div className="bg-surface-white w-full max-w-2xl rounded-3xl shadow-2xl my-auto mt-10 mb-10 overflow-hidden animate-in zoom-in-95">
            <div className="bg-action-teal-600 px-6 py-4 flex justify-between items-center text-white">
              <h3 className="font-black text-lg uppercase tracking-wider">
                {editingItem ? "Edit Customer Details" : "New Customer Registration"}
              </h3>
              <button onClick={closeModal} className="hover:opacity-70 transition"><X size={24}/></button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto custom-scrollbar">

              {/* Name & Passport */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs print:text-[10px] font-bold text-ink-gray-500 uppercase ml-1">Name <span className="text-ink-red-700">*</span></label>
                  <input required value={formData.name} onChange={(e) => setFormData({...formData, name: e.target.value})} className="w-full border-2 p-3 rounded-xl text-sm font-bold outline-none focus:border-teal-500 bg-surface-gray-50" placeholder="Full Name" />
                </div>
                <div>
                  <label className="text-xs print:text-[10px] font-bold text-ink-gray-500 uppercase ml-1">Passport No</label>
                  <input value={formData.passportNo} onChange={(e) => setFormData({...formData, passportNo: e.target.value.toUpperCase()})} className="w-full border-2 p-3 rounded-xl text-sm font-bold font-mono outline-none focus:border-teal-500 bg-surface-gray-50" placeholder="A12345678" />
                </div>
              </div>

              {/* Mobile & WhatsApp */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs print:text-[10px] font-bold text-ink-gray-500 uppercase ml-1">Mobile No <span className="text-ink-red-700">*</span></label>
                  <input required value={formData.mobile} onChange={(e) => setFormData({...formData, mobile: e.target.value})} className="w-full border-2 p-3 rounded-xl text-sm font-bold font-mono outline-none focus:border-teal-500 bg-surface-gray-50" placeholder="05XXXXXXXX" />
                </div>
                <div>
                  <label className="text-xs print:text-[10px] font-bold text-ink-green-700 uppercase ml-1">WhatsApp <span className="text-ink-red-700">*</span></label>
                  <input required value={formData.whatsapp} onChange={(e) => setFormData({...formData, whatsapp: e.target.value})} className="w-full border-2 border-line-green-200 p-3 rounded-xl text-sm font-bold font-mono outline-none focus:border-green-500 bg-surface-green-50" placeholder="05XXXXXXXX" />
                </div>
              </div>

              {/* 🎯 Iqama No (Optional) এর সাথে Emergency Mobile No (Optional) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs print:text-[10px] font-bold text-ink-gray-500 uppercase ml-1">Iqama No (Optional)</label>
                  <input value={formData.iqamaNo} onChange={(e) => setFormData({...formData, iqamaNo: e.target.value})} className="w-full border-2 p-3 rounded-xl text-sm font-bold font-mono outline-none focus:border-teal-500 bg-surface-gray-50" placeholder="Iqama Number" />
                </div>
                <div>
                  <label className="text-xs print:text-[10px] font-bold text-ink-amber-700 uppercase ml-1 flex items-center gap-1">
                    <PhoneCall size={10}/> Emergency Mobile No (Optional)
                  </label>
                  <input
                    value={formData.emergencyMobile}
                    onChange={(e) => setFormData({...formData, emergencyMobile: e.target.value})}
                    className="w-full border-2 border-line-amber-200 p-3 rounded-xl text-sm font-bold font-mono outline-none focus:border-amber-500 bg-surface-amber-50/40"
                    placeholder="Emergency Contact"
                  />
                </div>
              </div>

              {/* Iqama Expiry (যদি ইকামা থাকে) */}
              {formData.iqamaNo && (
                <div className="animate-in fade-in zoom-in">
                  <label className="text-xs print:text-[10px] font-bold text-ink-orange-700 uppercase ml-1">Iqama Expiry <span className="text-ink-red-700">*</span></label>
                  <select required value={formData.iqamaExpiry} onChange={(e) => setFormData({...formData, iqamaExpiry: e.target.value})} className="w-full border-2 border-line-orange-200 p-3 rounded-xl text-sm font-bold outline-none focus:border-orange-500 bg-surface-orange-50 cursor-pointer">
                    <option value="">Select Expiry</option>
                    <option value="Expired">Expired</option>
                    {Array.from({length: 11}, (_, i) => <option key={i+1} value={`${i+1} Month`}>{i+1} Month{i>0?'s':''}</option>)}
                    <option value="1 Year">1 Year</option>
                    <option value="2 Years">2 Years</option>
                  </select>
                </div>
              )}

              {/* 🏷️ Service Categories & Assigned Staff */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-line-gray-100 pt-4">
                <div>
                  <label className="text-xs print:text-[10px] font-black text-ink-amber-700 uppercase ml-1">🏷️ Service Categories <span className="text-ink-red-700">*</span></label>
                  <select
                    required
                    value={formData.categoryName}
                    onChange={handleCategoryChange}
                    className="w-full border-2 border-line-amber-200 p-3 rounded-xl text-xs font-bold outline-none focus:border-amber-500 bg-surface-amber-50 text-ink-amber-900 cursor-pointer mt-1"
                  >
                    <option value="">-- Select Work Category --</option>
                    {categoriesList.map((cat) => {
                      const totalRate = (Number(cat.gov_fee || 0) + Number(cat.service_charge || 0));
                      return (
                        <option key={cat.id} value={cat.name}>
                          {cat.name} {totalRate > 0 ? `(${totalRate} SAR)` : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* 🧑‍💼 Assigned Staff Selection */}
                <div>
                  <label className="text-xs print:text-[10px] font-bold text-ink-gray-500 uppercase ml-1">Assigned Staff <span className="text-ink-red-700">*</span></label>
                  <select
                    required
                    value={formData.staffName}
                    onChange={(e) => setFormData({...formData, staffName: e.target.value})}
                    className="w-full border-2 p-3 rounded-xl text-sm font-bold outline-none focus:border-teal-500 bg-surface-gray-50 cursor-pointer mt-1"
                  >
                    <option value="">Select KSA Staff</option>
                    {staffList.map((s, i) => (
                      <option key={i} value={s.name}>
                        {s.name} {s.role ? `(${s.role})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 💰 Financial Section: Service Amount (Editable) + Service Charge (Non-editable) + Paid Amount */}
              <div className="bg-gradient-to-br from-surface-teal-50/80 to-surface-emerald-50/60 p-4 rounded-2xl border border-line-teal-200/80 shadow-sm space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">

                  {/* ১. Service Amount (ম্যানুয়ালি লেখা যাবে) */}
                  <div>
                    <label className="text-xs print:text-[10px] font-black text-ink-teal-800 uppercase ml-1 flex items-center gap-1">
                      <CreditCard size={12}/> Service Amount (SAR) <span className="text-ink-red-500">*</span>
                    </label>
                    <input
                      required
                      type="number"
                      value={formData.serviceAmount}
                      onChange={(e) => setFormData({...formData, serviceAmount: e.target.value})}
                      className="w-full border border-line-teal-200 p-2.5 rounded-xl text-sm font-black outline-none text-ink-teal-950 bg-surface-white focus:ring-2 focus:ring-teal-500 mt-1 shadow-inner"
                      placeholder="0 SAR"
                    />
                    <span className="text-xs print:text-[9px] text-ink-teal-600 font-semibold block mt-0.5">Editable base amount</span>
                  </div>

                  {/* ২. Service Charge (ফিক্সড - এডিট করা যাবে না) */}
                  <div>
                    <label className="text-xs print:text-[10px] font-black text-ink-gray-500 uppercase ml-1 flex items-center gap-1">
                      <Lock size={11} className="text-ink-amber-600"/> Service Charge (SAR)
                    </label>
                    <input
                      readOnly
                      disabled
                      type="number"
                      value={formData.serviceCharge}
                      className="w-full border border-line-gray-200 p-2.5 rounded-xl text-sm font-black outline-none text-ink-gray-500 bg-surface-gray-100/90 mt-1 cursor-not-allowed"
                      placeholder="0 SAR"
                    />
                    <span className="text-xs print:text-[9px] text-ink-gray-600 font-semibold block mt-0.5">Fixed rate (Locked)</span>
                  </div>

                  {/* ৩. Paid Amount (ম্যানুয়ালি লেখা যাবে) */}
                  <div>
                    <label className="text-xs print:text-[10px] font-black text-ink-teal-800 uppercase ml-1">
                      Paid Amount (Advance SAR)
                    </label>
                    <input
                      type="number"
                      value={formData.paidAmount}
                      onChange={(e) => setFormData({...formData, paidAmount: e.target.value})}
                      className="w-full border border-line-teal-200 p-2.5 rounded-xl text-sm font-black outline-none text-ink-emerald-700 bg-surface-white focus:ring-2 focus:ring-emerald-500 mt-1 shadow-inner"
                      placeholder="0 SAR"
                    />
                    <span className="text-xs print:text-[9px] text-ink-emerald-600 font-semibold block mt-0.5">Advance deposit</span>
                  </div>

                </div>

                {/* ক্যালকুলেটেড Total এবং Due সামারি */}
                <div className="pt-2 border-t border-line-teal-200/60 flex justify-between items-center text-xs font-black">
                  <span className="text-ink-teal-950">
                    Total Package: {(Number(formData.serviceAmount || 0) + Number(formData.serviceCharge || 0)).toLocaleString()} SAR
                  </span>
                  <span className="text-ink-rose-600 bg-surface-rose-50 px-2.5 py-1 rounded-lg border border-line-rose-200">
                    Due: {Math.max(0, (Number(formData.serviceAmount || 0) + Number(formData.serviceCharge || 0)) - (Number(formData.paidAmount) || 0)).toLocaleString()} SAR
                  </span>
                </div>
              </div>

              {/* 📂 Passport & Iqama Copy Upload Box */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-surface-gray-50/90 p-4 rounded-2xl border border-line-gray-200">
                <div className="space-y-1.5">
                  <label className="text-xs print:text-[10px] font-black uppercase text-ink-teal-800 flex items-center gap-1">
                    <UploadCloud size={14}/> Passport Copy Upload
                  </label>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    onChange={(e) => handleFileUpload(e, 'passport')}
                    className="w-full text-xs text-ink-gray-500 file:mr-2 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-action-teal-600 file:text-white hover:file:bg-teal-700 cursor-pointer bg-surface-white border border-line-gray-200 p-1.5 rounded-xl"
                  />
                  {passportFile && <span className="text-xs print:text-[10px] text-ink-emerald-700 font-bold block">✓ Passport Copy Attached</span>}
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs print:text-[10px] font-black uppercase text-ink-teal-800 flex items-center gap-1">
                    <UploadCloud size={14}/> Iqama Copy Upload
                  </label>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    onChange={(e) => handleFileUpload(e, 'iqama')}
                    className="w-full text-xs text-ink-gray-500 file:mr-2 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-action-teal-600 file:text-white hover:file:bg-teal-700 cursor-pointer bg-surface-white border border-line-gray-200 p-1.5 rounded-xl"
                  />
                  {iqamaFile && <span className="text-xs print:text-[10px] text-ink-emerald-700 font-bold block">✓ Iqama Copy Attached</span>}
                </div>
              </div>

              <button disabled={saving} type="submit" className="w-full mt-4 bg-action-teal-600 hover:bg-teal-700 disabled:bg-gray-600 text-white py-4 rounded-xl font-black uppercase tracking-widest transition flex items-center justify-center gap-2 shadow-md">
                {saving ? <Loader2 className="animate-spin" size={18}/> : <CheckCircle2 size={18}/>}
                {editingItem ? "Update Customer" : "Save to ksa_customer_list"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 👁️ View Modal */}
      {isViewModalOpen && viewingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-surface-white w-full max-w-xl rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 max-h-[90vh] flex flex-col">
            <div className="bg-teal-700 px-6 py-4 flex justify-between items-center text-white">
              <div>
                <span className="text-xs print:text-[10px] font-mono bg-white/20 text-white px-2 py-0.5 rounded font-bold">
                  {viewingItem.custom_id || "KSA Record"}
                </span>
                <h3 className="font-black text-lg uppercase mt-1">{viewingItem.customer_name}</h3>
              </div>
              <button onClick={() => setIsViewModalOpen(false)} className="p-1 rounded-full hover:bg-white/20 transition">
                <X size={22}/>
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto custom-scrollbar">
              <div className="grid grid-cols-2 gap-3 text-xs bg-surface-gray-50 p-4 rounded-2xl">
                <div><span className="text-ink-gray-600 block font-bold">Iqama / CR:</span> <strong className="text-ink-gray-900">{viewingItem.iqama_or_cr}</strong></div>
                <div><span className="text-ink-gray-600 block font-bold">Passport No:</span> <strong className="text-ink-gray-900">{viewingItem.passport_no || "N/A"}</strong></div>
                <div><span className="text-ink-gray-600 block font-bold">Mobile Phone:</span> <strong className="text-ink-gray-900">{viewingItem.customer_phone}</strong></div>
                <div><span className="text-ink-gray-600 block font-bold">WhatsApp:</span> <strong className="text-ink-emerald-700">{viewingItem.whatsapp || "N/A"}</strong></div>
                <div><span className="text-ink-gray-600 block font-bold">Emergency Phone:</span> <strong className="text-ink-amber-700">{viewingItem.remarks?.replace("Emergency: ", "") || "N/A"}</strong></div>
                <div><span className="text-ink-gray-600 block font-bold">Assigned Staff:</span> <strong className="text-ink-blue-700">{viewingItem.assigned_staff}</strong></div>
                <div className="col-span-2"><span className="text-ink-gray-600 block font-bold">Category:</span> <strong className="text-ink-teal-700">{viewingItem.category_name}</strong></div>
              </div>

              {/* Financial Box */}
              <div className="grid grid-cols-4 gap-2 text-center bg-surface-teal-50 border border-line-teal-200 text-ink-teal-900 p-3.5 rounded-2xl">
                <div><span className="text-xs print:text-[9px] text-ink-gray-500 font-bold block">Service Amt</span><strong className="text-sm">{viewingItem.gov_fee || viewingItem.total_amount}</strong></div>
                <div><span className="text-xs print:text-[9px] text-ink-gray-500 font-bold block">Charge</span><strong className="text-sm">{viewingItem.service_charge || 0}</strong></div>
                <div><span className="text-xs print:text-[9px] text-ink-emerald-700 font-bold block">Paid</span><strong className="text-sm text-ink-emerald-700">{viewingItem.paid_amount}</strong></div>
                <div><span className="text-xs print:text-[9px] text-ink-rose-700 font-bold block">Due</span><strong className="text-sm text-ink-rose-600">{viewingItem.due_amount}</strong></div>
              </div>

              {/* Documents Preview */}
              <div className="space-y-3 pt-2">
                <h4 className="text-xs font-black uppercase text-ink-gray-600">Attached Documents</h4>
                <div className="grid grid-cols-2 gap-3">
                  <div className="border border-line-gray-200 rounded-xl p-3 text-center bg-surface-gray-50">
                    <p className="text-xs print:text-[11px] font-bold text-ink-gray-700 mb-2">Passport Copy</p>
                    {viewingItem.passport_copy_url ? (
                      <a href={legacyDocumentUrl(viewingItem.passport_copy_url)} target="_blank" rel="noreferrer" className="text-xs font-bold text-ink-teal-700 underline">
                        📄 View Passport
                      </a>
                    ) : (
                      <span className="text-xs print:text-[10px] text-ink-gray-600">No Copy Uploaded</span>
                    )}
                  </div>

                  <div className="border border-line-gray-200 rounded-xl p-3 text-center bg-surface-gray-50">
                    <p className="text-xs print:text-[11px] font-bold text-ink-gray-700 mb-2">Iqama Copy</p>
                    {viewingItem.iqama_copy_url ? (
                      <a href={legacyDocumentUrl(viewingItem.iqama_copy_url)} target="_blank" rel="noreferrer" className="text-xs font-bold text-ink-teal-700 underline">
                        📄 View Iqama
                      </a>
                    ) : (
                      <span className="text-xs print:text-[10px] text-ink-gray-600">No Copy Uploaded</span>
                    )}
                  </div>
                </div>
              </div>

            </div>
          </div>
        </div>
      )}

    </div>
  );
}

async function readPortalSnapshot(signal?: AbortSignal) {
  let customersQuery = supabase.from('ksa_customer_list').select('*').order('created_at', {ascending: false});
  let staffQuery = supabase.from('ksa_branch_staff_list').select('name,role').eq('status', 'Active').order('name', {ascending: true});
  let categoryQuery = supabase.from('ksa_service_categories').select('*').eq('status', 'Active').order('created_at', {ascending: false});
  if (signal) { customersQuery = customersQuery.abortSignal(signal); staffQuery = staffQuery.abortSignal(signal); categoryQuery = categoryQuery.abortSignal(signal); }
  const [customers, staff, categories] = await Promise.all([customersQuery, staffQuery, categoryQuery]);
  if (customers.error || staff.error || categories.error) throw Error('KSA_SNAPSHOT_UNAVAILABLE');
  return {customers: (customers.data ?? []) as KsaServiceRequest[], staff: (staff.data ?? []) as {name: string; role?: string}[], categories: (categories.data ?? []) as ServiceCategoryItem[]};
}
