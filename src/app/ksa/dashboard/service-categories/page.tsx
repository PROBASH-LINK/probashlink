"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import toast, { Toaster } from "react-hot-toast";
import { 
  Loader2, 
  Search, 
  Plus, 
  Tag, 
  Edit3, 
  Trash2, 
  X, 
  CheckCircle2,
  Building,
  ShieldCheck,
  Plane,
  FileText
} from "lucide-react";

interface Category {
  id: string;
  name: string;
  name_ar?: string;
  service_type: "Kafala Services" | "Visa Services" | "Exit Services" | "Jawazat Services" | "General Services";
  gov_fee: number;
  service_charge: number;
  total_amount?: number;
  status: "Active" | "Inactive";
  created_at?: string;
}

const SERVICE_DEPARTMENTS = [
  { label: "🏢 Kafala Services", value: "Kafala Services" },
  { label: "🛂 Visa Services", value: "Visa Services" },
  { label: "✈️ Exit Services", value: "Exit Services" },
  { label: "📄 Jawazat Services", value: "Jawazat Services" },
  { label: "🌐 General Services", value: "General Services" },
];

export default function ServiceCategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedDeptFilter, setSelectedDeptFilter] = useState("ALL");
  
  const [showModal, setShowModal] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: "",
    name_ar: "",
    service_type: "Kafala Services" as Category["service_type"],
    gov_fee: "",
    service_charge: "",
    status: "Active" as Category["status"]
  });

  // 🔄 ksa_service_categories টেবিল থেকে ক্যাটাগরি ফেচ করা
  const fetchCategories = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('ksa_service_categories')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && data) {
        setCategories(data as Category[]);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCategories();
  }, []);

  // 💾 নতুন ক্যাটাগরি তৈরি বা আপডেট করা
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);

    const govFee = parseFloat(form.gov_fee || "0");
    const serviceCharge = parseFloat(form.service_charge || "0");

    const payload = {
      name: form.name,
      name_ar: form.name_ar,
      service_type: form.service_type,
      gov_fee: govFee,
      service_charge: serviceCharge,
      status: form.status,
      updated_at: new Date().toISOString()
    };

    let error;
    if (editingCategory) {
      const res = await supabase
        .from('ksa_service_categories')
        .update(payload)
        .eq('id', editingCategory.id);
      error = res.error;
    } else {
      const res = await supabase
        .from('ksa_service_categories')
        .insert([payload]);
      error = res.error;
    }

    if (error) {
      toast.error(`Error: ${error.message}`);
    } else {
      toast.success(editingCategory ? "Category Updated Successfully!" : `Category Added to ${form.service_type}!`);
      closeModal();
      fetchCategories();
    }
    setSaving(false);
  };

  // স্ট্যাটাস টগল (Active <-> Inactive)
  const toggleStatus = async (cat: Category) => {
    const nextStatus = cat.status === "Active" ? "Inactive" : "Active";
    const { error } = await supabase
      .from('ksa_service_categories')
      .update({ status: nextStatus, updated_at: new Date().toISOString() })
      .eq('id', cat.id);

    if (!error) {
      toast.success(`Status changed to ${nextStatus}`);
      setCategories(categories.map(c => c.id === cat.id ? { ...c, status: nextStatus } : c));
    } else {
      toast.error("Failed to update status");
    }
  };

  // ডিলিট ক্যাটাগরি
  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this service category?")) return;
    const { error } = await supabase.from('ksa_service_categories').delete().eq('id', id);
    if (!error) {
      toast.success("Category deleted from database");
      setCategories(categories.filter(c => c.id !== id));
    } else {
      toast.error("Failed to delete category");
    }
  };

  const openEditModal = (cat: Category) => {
    setEditingCategory(cat);
    setForm({
      name: cat.name,
      name_ar: cat.name_ar || "",
      service_type: cat.service_type,
      gov_fee: cat.gov_fee?.toString() || "0",
      service_charge: cat.service_charge?.toString() || "0",
      status: cat.status
    });
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingCategory(null);
    setForm({
      name: "",
      name_ar: "",
      service_type: "Kafala Services",
      gov_fee: "",
      service_charge: "",
      status: "Active"
    });
  };

  const filteredCategories = categories.filter(cat => {
    const matchSearch = 
      cat.name?.toLowerCase().includes(search.toLowerCase()) || 
      cat.name_ar?.includes(search) || 
      cat.service_type?.toLowerCase().includes(search.toLowerCase());
    
    const matchDept = selectedDeptFilter === "ALL" || cat.service_type === selectedDeptFilter;
    return matchSearch && matchDept;
  });

  return (
    <div className="w-full relative pb-20 space-y-6">
      <Toaster position="top-center" />

      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-2xl">🏷️</span>
            <h1 className="text-xl sm:text-2xl font-black text-gray-900">Service Categories Setup</h1>
          </div>
          <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
            Configure service rates for <span className="font-bold text-amber-700">Kafala, Visa, Exit & Jawazat</span> pages.
          </p>
        </div>
        
        <button 
          onClick={() => { closeModal(); setShowModal(true); }}
          className="w-full sm:w-auto px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold text-xs sm:text-sm shadow-md transition flex items-center justify-center gap-2"
        >
          <Plus size={18}/> Add Category
        </button>
      </div>

      {/* Department Quick Filter Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div 
          onClick={() => setSelectedDeptFilter(selectedDeptFilter === "Kafala Services" ? "ALL" : "Kafala Services")}
          className={`p-4 rounded-2xl border cursor-pointer transition ${selectedDeptFilter === "Kafala Services" ? 'bg-indigo-600 text-white shadow-md' : 'bg-indigo-50/70 border-indigo-100 text-indigo-950 hover:bg-indigo-100/50'}`}
        >
          <div className="flex justify-between items-center">
            <Building size={20} className={selectedDeptFilter === "Kafala Services" ? "text-indigo-200" : "text-indigo-600"}/>
            <span className="text-xs font-black">{categories.filter(c => c.service_type === 'Kafala Services').length}</span>
          </div>
          <p className="font-bold text-xs sm:text-sm mt-2">Kafala</p>
        </div>

        <div 
          onClick={() => setSelectedDeptFilter(selectedDeptFilter === "Visa Services" ? "ALL" : "Visa Services")}
          className={`p-4 rounded-2xl border cursor-pointer transition ${selectedDeptFilter === "Visa Services" ? 'bg-purple-600 text-white shadow-md' : 'bg-purple-50/70 border-purple-100 text-purple-950 hover:bg-purple-100/50'}`}
        >
          <div className="flex justify-between items-center">
            <ShieldCheck size={20} className={selectedDeptFilter === "Visa Services" ? "text-purple-200" : "text-purple-600"}/>
            <span className="text-xs font-black">{categories.filter(c => c.service_type === 'Visa Services').length}</span>
          </div>
          <p className="font-bold text-xs sm:text-sm mt-2">Visa</p>
        </div>

        <div 
          onClick={() => setSelectedDeptFilter(selectedDeptFilter === "Exit Services" ? "ALL" : "Exit Services")}
          className={`p-4 rounded-2xl border cursor-pointer transition ${selectedDeptFilter === "Exit Services" ? 'bg-orange-600 text-white shadow-md' : 'bg-orange-50/70 border-orange-100 text-orange-950 hover:bg-orange-100/50'}`}
        >
          <div className="flex justify-between items-center">
            <Plane size={20} className={selectedDeptFilter === "Exit Services" ? "text-orange-200" : "text-orange-600"}/>
            <span className="text-xs font-black">{categories.filter(c => c.service_type === 'Exit Services').length}</span>
          </div>
          <p className="font-bold text-xs sm:text-sm mt-2">Exit</p>
        </div>

        <div 
          onClick={() => setSelectedDeptFilter(selectedDeptFilter === "Jawazat Services" ? "ALL" : "Jawazat Services")}
          className={`p-4 rounded-2xl border cursor-pointer transition ${selectedDeptFilter === "Jawazat Services" ? 'bg-blue-600 text-white shadow-md' : 'bg-blue-50/70 border-blue-100 text-blue-950 hover:bg-blue-100/50'}`}
        >
          <div className="flex justify-between items-center">
            <FileText size={20} className={selectedDeptFilter === "Jawazat Services" ? "text-blue-200" : "text-blue-600"}/>
            <span className="text-xs font-black">{categories.filter(c => c.service_type === 'Jawazat Services').length}</span>
          </div>
          <p className="font-bold text-xs sm:text-sm mt-2">Jawazat</p>
        </div>
      </div>

      {/* Filter and Search */}
      <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
          <input
            type="text"
            placeholder="Search category name (EN / AR)..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2.5 bg-gray-50 border rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 text-xs sm:text-sm font-medium"
          />
        </div>

        <select
          value={selectedDeptFilter}
          onChange={(e) => setSelectedDeptFilter(e.target.value)}
          className="px-4 py-2.5 bg-gray-50 border rounded-xl text-xs sm:text-sm font-bold text-gray-700 outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer"
        >
          <option value="ALL">All Departments ({categories.length})</option>
          {SERVICE_DEPARTMENTS.map((d, i) => (
            <option key={i} value={d.value}>{d.label}</option>
          ))}
        </select>
      </div>

      {/* Table Area (Mobile Cards + Desktop Table View) */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-2">
            <Loader2 className="animate-spin text-amber-600" size={36}/>
            <span className="text-xs font-bold text-gray-400">Loading service categories...</span>
          </div>
        ) : filteredCategories.length === 0 ? (
          <div className="py-16 text-center text-gray-400 text-sm p-6">
            No categories found in <span className="font-mono font-bold">ksa_service_categories</span>.
          </div>
        ) : (
          <>
            {/* 📱 Mobile Card View */}
            <div className="grid grid-cols-1 gap-3 p-3 md:hidden">
              {filteredCategories.map((cat) => (
                <div key={cat.id} className="p-4 bg-gray-50 rounded-2xl border border-gray-200 space-y-3">
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="font-black text-gray-900 text-sm">{cat.name}</p>
                      {cat.name_ar && <p className="text-xs text-gray-400 font-arabic mt-0.5">{cat.name_ar}</p>}
                    </div>
                    <button 
                      onClick={() => toggleStatus(cat)}
                      className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-md border ${
                        cat.status === 'Active' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'
                      }`}
                    >
                      {cat.status}
                    </button>
                  </div>

                  <div className="flex justify-between items-center text-xs bg-white p-2.5 rounded-xl border border-gray-100">
                    <span className="text-[11px] font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded">
                      {cat.service_type}
                    </span>
                    <span className="font-black text-gray-900">
                      Total: {(Number(cat.gov_fee || 0) + Number(cat.service_charge || 0)).toLocaleString()} SAR
                    </span>
                  </div>

                  <div className="flex justify-between items-center text-xs text-gray-500 pt-1 border-t border-gray-200">
                    <span>Gov: <strong>{cat.gov_fee}</strong> | Service: <strong>{cat.service_charge}</strong></span>
                    <div className="flex gap-2">
                      <button onClick={() => openEditModal(cat)} className="p-1.5 bg-amber-50 text-amber-700 rounded-lg"><Edit3 size={14}/></button>
                      <button onClick={() => handleDelete(cat.id)} className="p-1.5 bg-rose-50 text-rose-700 rounded-lg"><Trash2 size={14}/></button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* 💻 Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="bg-gray-50 border-b text-gray-500 font-black uppercase text-[10px] tracking-widest">
                  <tr>
                    <th className="p-4">Category Name (EN & AR)</th>
                    <th className="p-4">Service Department</th>
                    <th className="p-4">Govt Fee (SAR)</th>
                    <th className="p-4">Service Charge (SAR)</th>
                    <th className="p-4">Total Package (SAR)</th>
                    <th className="p-4 text-center">Status</th>
                    <th className="p-4 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredCategories.map((cat) => (
                    <tr key={cat.id} className="hover:bg-amber-50/20 transition">
                      <td className="p-4">
                        <p className="font-bold text-gray-900">{cat.name}</p>
                        {cat.name_ar && <p className="text-xs text-gray-400 font-arabic mt-0.5">{cat.name_ar}</p>}
                      </td>
                      <td className="p-4">
                        <span className={`px-2.5 py-1 text-xs font-bold rounded-lg border ${
                          cat.service_type === 'Kafala Services' ? 'bg-indigo-50 text-indigo-700 border-indigo-200' :
                          cat.service_type === 'Visa Services' ? 'bg-purple-50 text-purple-700 border-purple-200' :
                          cat.service_type === 'Exit Services' ? 'bg-orange-50 text-orange-700 border-orange-200' :
                          cat.service_type === 'Jawazat Services' ? 'bg-blue-50 text-blue-700 border-blue-200' :
                          'bg-gray-50 text-gray-700 border-gray-200'
                        }`}>
                          {cat.service_type}
                        </span>
                      </td>
                      <td className="p-4 font-semibold text-gray-700">{Number(cat.gov_fee || 0).toLocaleString()} SAR</td>
                      <td className="p-4 font-semibold text-emerald-600">{Number(cat.service_charge || 0).toLocaleString()} SAR</td>
                      <td className="p-4 font-black text-gray-900 text-base">
                        {(Number(cat.gov_fee || 0) + Number(cat.service_charge || 0)).toLocaleString()} SAR
                      </td>
                      <td className="p-4 text-center">
                        <button 
                          onClick={() => toggleStatus(cat)} 
                          className={`text-xs font-black uppercase px-3 py-1 rounded-xl border transition cursor-pointer ${
                            cat.status === 'Active' ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100' : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                          }`}
                        >
                          {cat.status}
                        </button>
                      </td>
                      <td className="p-4 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button onClick={() => openEditModal(cat)} className="p-2 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-xl transition border border-amber-200" title="Edit">
                            <Edit3 size={15}/>
                          </button>
                          <button onClick={() => handleDelete(cat.id)} className="p-2 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-xl transition border border-rose-200" title="Delete">
                            <Trash2 size={15}/>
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
      {showModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-in zoom-in-95">
            <div className="flex justify-between items-center border-b pb-3">
              <h2 className="text-lg font-black text-gray-800 flex items-center gap-2">
                <Tag size={18} className="text-amber-600"/>
                {editingCategory ? "Edit Service Category" : "Add Service Category"}
              </h2>
              <button onClick={closeModal} className="text-gray-400 hover:text-gray-600"><X size={20}/></button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5">
              <div>
                <label className="text-[10px] font-bold text-gray-500 uppercase ml-1">Category Name (English) <span className="text-red-500">*</span></label>
                <input 
                  required 
                  type="text" 
                  value={form.name} 
                  onChange={e => setForm({...form, name: e.target.value})} 
                  placeholder="e.g. Sponsorship Transfer (1st Time)"
                  className="w-full mt-1 p-2.5 border-2 border-gray-200 rounded-xl text-xs sm:text-sm font-bold outline-none focus:border-amber-500 bg-gray-50" 
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-gray-500 uppercase ml-1">Category Name (Arabic)</label>
                <input 
                  type="text" 
                  dir="rtl" 
                  value={form.name_ar} 
                  onChange={e => setForm({...form, name_ar: e.target.value})} 
                  placeholder="مثال: نقل كفالة للمرة الأولى"
                  className="w-full mt-1 p-2.5 border-2 border-gray-200 rounded-xl text-xs sm:text-sm font-bold outline-none focus:border-amber-500 bg-gray-50 font-arabic" 
                />
              </div>

              <div>
                <label className="text-[10px] font-black text-amber-800 uppercase ml-1">Service Department <span className="text-red-500">*</span></label>
                <select 
                  value={form.service_type} 
                  onChange={e => setForm({...form, service_type: e.target.value as Category["service_type"]})} 
                  className="w-full mt-1 p-2.5 border-2 border-amber-200 rounded-xl text-xs sm:text-sm font-black outline-none focus:border-amber-500 bg-amber-50 text-amber-950 cursor-pointer"
                >
                  {SERVICE_DEPARTMENTS.map((dept, i) => (
                    <option key={i} value={dept.value}>{dept.label}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3 bg-amber-50/50 p-3 rounded-2xl border border-amber-200/60">
                <div>
                  <label className="text-[10px] font-bold text-gray-600 uppercase ml-1">Govt Fee (SAR)</label>
                  <input 
                    required 
                    type="number" 
                    value={form.gov_fee} 
                    onChange={e => setForm({...form, gov_fee: e.target.value})} 
                    placeholder="0"
                    className="w-full mt-1 p-2.5 border border-amber-200 rounded-xl text-sm font-bold bg-white text-gray-800 outline-none focus:ring-2 focus:ring-amber-500" 
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-gray-600 uppercase ml-1">Service Charge (SAR)</label>
                  <input 
                    required 
                    type="number" 
                    value={form.service_charge} 
                    onChange={e => setForm({...form, service_charge: e.target.value})} 
                    placeholder="0"
                    className="w-full mt-1 p-2.5 border border-amber-200 rounded-xl text-sm font-bold bg-white text-emerald-700 outline-none focus:ring-2 focus:ring-amber-500" 
                  />
                </div>
                <div className="col-span-2 text-right text-[11px] font-black text-gray-700">
                  Total Rate: {(Number(form.gov_fee || 0) + Number(form.service_charge || 0)).toLocaleString()} SAR
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button type="button" onClick={closeModal} className="flex-1 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold text-xs sm:text-sm">Cancel</button>
                <button disabled={saving} type="submit" className="flex-1 py-3 bg-amber-600 hover:bg-amber-700 disabled:bg-gray-400 text-white rounded-xl font-bold text-xs sm:text-sm shadow-md transition flex items-center justify-center gap-1">
                  {saving ? <Loader2 className="animate-spin" size={16}/> : <CheckCircle2 size={16}/>}
                  {editingCategory ? "Update" : "Save Category"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}