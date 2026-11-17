"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import toast from "react-hot-toast";
import { Toaster } from "@/components/theme/ThemedToaster";
import { Loader2, Search, Plus, UserCheck, Phone, Mail, MapPin, ShieldCheck, X, Edit3, CheckCircle2 } from "lucide-react";

interface StaffRecord {
  id: string;
  name: string;
  role: "ADMIN" | "BRANCH MANAGER" | "HR" | "STAFF";
  phone: string;
  iqama_or_id: string;
  email?: string;
  branch_location?: string;
  status: "Active" | "Inactive";
  created_at?: string;
}

export default function KsaStaffListPage() {
  const [staffList, setStaffList] = useState<StaffRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: "",
    role: "STAFF" as StaffRecord["role"],
    phone: "",
    email: "",
    iqama_or_id: "",
    branch_location: "Riyadh Main Office",
    status: "Active" as StaffRecord["status"]
  });

  // 🔄 ksa_branch_staff_list টেবিল থেকে ডাটা ফেচ করা
  const fetchStaff = async () => {
    setLoading(true);
    try { setStaffList(await readRecords()); }
    catch { toast.error("Could not load records. Please retry."); }
    finally { setLoading(false); }
  };

  useEffect(() => {
    const controller = new AbortController();
    void readRecords(controller.signal).then(rows => {
      if (!controller.signal.aborted) { setStaffList(rows); setLoading(false); }
    }).catch(() => {
      if (!controller.signal.aborted) { toast.error("Could not load records. Please retry."); setLoading(false); }
    });
    return () => controller.abort();
  }, []);

  // 💾 ksa_branch_staff_list টেবিলে নতুন স্টাফ সেভ বা আপডেট করা
  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);

    const payload = {
      name: form.name,
      role: form.role,
      phone: form.phone,
      iqama_or_id: form.iqama_or_id,
      email: form.email,
      branch_location: form.branch_location,
      status: form.status,
      updated_at: new Date().toISOString()
    };

    let error;
    if (editingStaff) {
      const res = await supabase
        .from('ksa_branch_staff_list')
        .update(payload)
        .eq('id', editingStaff.id);
      error = res.error;
    } else {
      const res = await supabase
        .from('ksa_branch_staff_list')
        .insert([payload]);
      error = res.error;
    }

    if (error) {
      toast.error(`Failed to save: ${error.message}`);
    } else {
      toast.success(editingStaff ? "Staff Updated Successfully!" : "Staff Added to KSA BRANCH STAFF LIST!");
      closeModal();
      fetchStaff();
    }
    setSaving(false);
  };

  // স্ট্যাটাস টগল (Active <-> Inactive)
  const toggleStatus = async (staff: StaffRecord) => {
    const nextStatus = staff.status === "Active" ? "Inactive" : "Active";
    const { error } = await supabase
      .from('ksa_branch_staff_list')
      .update({ status: nextStatus, updated_at: new Date().toISOString() })
      .eq('id', staff.id);

    if (!error) {
      toast.success(`Status changed to ${nextStatus}`);
      setStaffList(staffList.map(s => s.id === staff.id ? { ...s, status: nextStatus } : s));
    } else {
      toast.error("Failed to update status");
    }
  };



  const openEditModal = (staff: StaffRecord) => {
    setEditingStaff(staff);
    setForm({
      name: staff.name,
      role: staff.role || "STAFF",
      phone: staff.phone,
      email: staff.email || "",
      iqama_or_id: staff.iqama_or_id,
      branch_location: staff.branch_location || "Riyadh Main Office",
      status: staff.status || "Active"
    });
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingStaff(null);
    setForm({
      name: "",
      role: "STAFF",
      phone: "",
      email: "",
      iqama_or_id: "",
      branch_location: "Riyadh Main Office",
      status: "Active"
    });
  };

  const filteredStaff = staffList.filter(s => {
    const matchSearch =
      s.name?.toLowerCase().includes(search.toLowerCase()) ||
      s.phone?.includes(search) ||
      s.iqama_or_id?.includes(search) ||
      s.email?.toLowerCase().includes(search.toLowerCase());

    const matchRole = roleFilter === "ALL" || s.role === roleFilter;
    return matchSearch && matchRole;
  });

  return (
    <div className="w-full relative pb-20 space-y-6">
      <Toaster position="top-center" />

      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-surface-white p-5 rounded-2xl border border-line-gray-100 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-2xl">🧑‍💼</span>
            <h1 className="text-xl sm:text-2xl font-black text-ink-gray-900">KSA BRANCH STAFF LIST</h1>
          </div>
          <p className="text-xs sm:text-sm text-ink-gray-500 mt-0.5">
            Connected Database Table: <span className="font-mono font-bold text-ink-cyan-700 bg-surface-cyan-50 px-2 py-0.5 rounded border border-line-cyan-200">ksa_branch_staff_list</span>
          </p>
        </div>

        <button
          onClick={() => { closeModal(); setIsModalOpen(true); }}
          className="w-full sm:w-auto px-5 py-2.5 bg-action-cyan-600 hover:bg-cyan-700 text-white rounded-xl font-bold text-xs sm:text-sm shadow-md transition flex items-center justify-center gap-2"
        >
          <Plus size={18}/> Add New Staff
        </button>
      </div>

      {/* Search & Role Filter Bar */}
      <div className="bg-surface-white p-4 rounded-2xl border border-line-gray-100 shadow-sm flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-gray-600" size={16} />
          <input
            type="text"
            placeholder="Search by name, phone, email or Iqama/ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2.5 bg-surface-gray-50 border rounded-xl focus:outline-none focus:ring-2 focus:ring-cyan-500 text-xs sm:text-sm font-medium"
          />
        </div>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="px-4 py-2.5 bg-surface-gray-50 border rounded-xl text-xs sm:text-sm font-bold text-ink-gray-700 outline-none focus:ring-2 focus:ring-cyan-500 cursor-pointer"
        >
          <option value="ALL">All Roles ({staffList.length})</option>
          <option value="ADMIN">ADMIN</option>
          <option value="BRANCH MANAGER">BRANCH MANAGER</option>
          <option value="HR">HR</option>
          <option value="STAFF">STAFF</option>
        </select>
      </div>

      {/* Staff Grid Cards */}
      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center gap-2">
          <Loader2 className="animate-spin text-ink-cyan-600" size={36}/>
          <span className="text-xs font-bold text-ink-gray-600">Loading ksa_branch_staff_list...</span>
        </div>
      ) : filteredStaff.length === 0 ? (
        <div className="py-16 text-center text-ink-gray-600 text-sm bg-surface-white rounded-2xl border border-line-gray-100 p-8">
          No staff records found in <span className="font-mono font-bold">ksa_branch_staff_list</span>. Click &quot;Add New Staff&quot; to create one.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredStaff.map((staff) => (
            <div key={staff.id} className="bg-surface-white rounded-2xl border border-line-gray-100 p-5 shadow-sm space-y-4 hover:shadow-md transition flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex justify-between items-start">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-surface-cyan-50 text-ink-cyan-700 font-black flex items-center justify-center text-lg border border-line-cyan-100">
                      {staff.name?.charAt(0)}
                    </div>
                    <div>
                      <h3 className="font-black text-ink-gray-900 text-base">{staff.name}</h3>
                      <span className={`inline-block text-xs print:text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md mt-1 border ${
                        staff.role === 'ADMIN' ? 'bg-surface-purple-50 text-ink-purple-700 border-line-purple-200' :
                        staff.role === 'BRANCH MANAGER' ? 'bg-surface-indigo-50 text-ink-indigo-700 border-line-indigo-200' :
                        staff.role === 'HR' ? 'bg-surface-amber-50 text-ink-amber-700 border-line-amber-200' :
                        'bg-surface-cyan-50 text-ink-cyan-700 border-line-cyan-200'
                      }`}>
                        {staff.role}
                      </span>
                    </div>
                  </div>

                  <button
                    onClick={() => toggleStatus(staff)}
                    className={`text-xs print:text-[10px] font-black uppercase px-2.5 py-1 rounded-full border transition cursor-pointer ${
                      staff.status === 'Active'
                        ? 'bg-surface-emerald-50 text-ink-emerald-700 border-line-emerald-200 hover:bg-surface-emerald-100'
                        : 'bg-surface-rose-50 text-ink-rose-700 border-line-rose-200 hover:bg-surface-rose-100'
                    }`}
                    title="Click to toggle status"
                  >
                    {staff.status || "Active"}
                  </button>
                </div>

                {/* Staff Info */}
                <div className="space-y-2 text-xs text-ink-gray-600 bg-surface-gray-50/80 p-3.5 rounded-xl border border-line-gray-100">
                  <p className="flex items-center gap-2">
                    <Phone size={13} className="text-ink-cyan-700"/> <span className="font-bold text-ink-gray-800">{staff.phone}</span>
                  </p>
                  {staff.email && (
                    <p className="flex items-center gap-2">
                      <Mail size={13} className="text-ink-cyan-700"/> <span className="font-medium text-ink-gray-800">{staff.email}</span>
                    </p>
                  )}
                  <p className="flex items-center gap-2">
                    <ShieldCheck size={13} className="text-ink-cyan-700"/> Iqama/ID: <span className="font-mono font-bold text-ink-gray-800">{staff.iqama_or_id}</span>
                  </p>
                  <p className="flex items-center gap-2">
                    <MapPin size={13} className="text-ink-cyan-700"/> <span className="font-medium text-ink-gray-800">{staff.branch_location || "Riyadh Main Office"}</span>
                  </p>
                </div>
              </div>

              {/* Actions */}
              <div className="flex justify-end gap-2 pt-2 border-t border-line-gray-100">
                <button
                  onClick={() => openEditModal(staff)}
                  className="p-2 bg-surface-amber-50 hover:bg-surface-amber-100 text-ink-amber-700 rounded-xl text-xs font-bold transition flex items-center gap-1 border border-line-amber-200"
                >
                  <Edit3 size={14}/> Edit
                </button>

              </div>
            </div>
          ))}
        </div>
      )}

      {/* 🚀 Modal Form */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm overflow-y-auto">
          <div className="bg-surface-white w-full max-w-md rounded-3xl shadow-2xl my-auto overflow-hidden animate-in zoom-in-95">

            <div className="bg-cyan-700 px-6 py-4 flex justify-between items-center text-white">
              <div className="flex items-center gap-2">
                <UserCheck size={20}/>
                <h3 className="font-black text-base uppercase tracking-wider">
                  {editingStaff ? "Edit Staff Member" : "Add to KSA Staff List"}
                </h3>
              </div>
              <button onClick={closeModal} className="p-1 rounded-full hover:bg-white/20 transition">
                <X size={20}/>
              </button>
            </div>

            <form onSubmit={handleSaveStaff} className="p-5 sm:p-6 space-y-3.5">
              <div>
                <label className="text-xs print:text-[10px] font-bold text-ink-gray-500 uppercase ml-1">Staff Full Name <span className="text-ink-red-700">*</span></label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({...form, name: e.target.value})}
                  className="w-full border-2 border-line-gray-200 p-2.5 rounded-xl text-xs sm:text-sm font-bold outline-none focus:border-cyan-500 bg-surface-gray-50"
                  placeholder="e.g. Ahmed Al-Harbi"
                />
              </div>

              <div>
                <label className="text-xs print:text-[10px] font-black text-ink-gray-700 uppercase ml-1">Role / Designation <span className="text-ink-red-700">*</span></label>
                <select
                  value={form.role}
                  onChange={(e) => setForm({...form, role: e.target.value as StaffRecord["role"]})}
                  className="w-full border-2 border-line-gray-200 p-2.5 rounded-xl text-xs sm:text-sm font-black outline-none focus:border-cyan-500 bg-surface-gray-50 cursor-pointer mt-1 text-ink-gray-800"
                >
                  <option value="ADMIN">ADMIN</option>
                  <option value="BRANCH MANAGER">BRANCH MANAGER</option>
                  <option value="HR">HR</option>
                  <option value="STAFF">STAFF</option>
                </select>
              </div>

              <div>
                <label className="text-xs print:text-[10px] font-bold text-ink-gray-500 uppercase ml-1">Saudi Mobile Number <span className="text-ink-red-700">*</span></label>
                <input
                  required
                  value={form.phone}
                  onChange={(e) => setForm({...form, phone: e.target.value})}
                  className="w-full border-2 border-line-gray-200 p-2.5 rounded-xl text-xs sm:text-sm font-bold font-mono outline-none focus:border-cyan-500 bg-surface-gray-50"
                  placeholder="05XXXXXXXX"
                />
              </div>

              <div>
                <label className="text-xs print:text-[10px] font-bold text-ink-gray-500 uppercase ml-1">Iqama / National ID <span className="text-ink-red-700">*</span></label>
                <input
                  required
                  value={form.iqama_or_id}
                  onChange={(e) => setForm({...form, iqama_or_id: e.target.value})}
                  className="w-full border-2 border-line-gray-200 p-2.5 rounded-xl text-xs sm:text-sm font-bold font-mono outline-none focus:border-cyan-500 bg-surface-gray-50"
                  placeholder="10XXXXXXXX / 24XXXXXXXX"
                />
              </div>

              <div>
                <label className="text-xs print:text-[10px] font-bold text-ink-gray-500 uppercase ml-1">Email Address</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({...form, email: e.target.value})}
                  className="w-full border-2 border-line-gray-200 p-2.5 rounded-xl text-xs sm:text-sm font-bold outline-none focus:border-cyan-500 bg-surface-gray-50"
                  placeholder="staff@ksaportal.com"
                />
              </div>

              <div>
                <label className="text-xs print:text-[10px] font-bold text-ink-gray-500 uppercase ml-1">Branch Location</label>
                <input
                  value={form.branch_location}
                  onChange={(e) => setForm({...form, branch_location: e.target.value})}
                  className="w-full border-2 border-line-gray-200 p-2.5 rounded-xl text-xs sm:text-sm font-bold outline-none focus:border-cyan-500 bg-surface-gray-50"
                  placeholder="Riyadh Main Office"
                />
              </div>

              <button
                disabled={saving}
                type="submit"
                className="w-full mt-2 bg-action-cyan-600 hover:bg-cyan-700 disabled:bg-gray-600 text-white py-3.5 rounded-xl font-black uppercase tracking-wider text-xs sm:text-sm transition flex items-center justify-center gap-2 shadow-lg"
              >
                {saving ? <Loader2 className="animate-spin" size={18}/> : <CheckCircle2 size={18}/>}
                {editingStaff ? "Update Staff" : "Save to KSA BRANCH STAFF LIST"}
              </button>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}

async function readRecords(signal?: AbortSignal): Promise<StaffRecord[]> {
  let query = supabase.from('ksa_branch_staff_list').select('*').order('created_at', {ascending: false});
  if (signal) query = query.abortSignal(signal);
  const {data, error} = await query;
  if (error) throw error;
  return (data ?? []) as StaffRecord[];
}
