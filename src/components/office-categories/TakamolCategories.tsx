// ফাইল পাথ: src/app/management/dashboard/takamol-categories/page.tsx
"use client";

import { useState, useId } from "react";
import {useQuery} from '@tanstack/react-query';
import type {CompanyPreviewReader} from '@/lib/companies/preview-reader';
import { supabase } from "@/lib/supabase";
import { Briefcase, Search, Edit2, Plus, X, Loader2, Tag } from "lucide-react";
import toast from "react-hot-toast";

interface TakamolCategory {
  id: number;
  name: string;
  normal_cost: number;
  contact_cost: number;
  is_non_takamol: boolean;
  status: string;
}

function categoryRow(row:Record<string,unknown>):TakamolCategory{const id=Number(row.id);if(!Number.isSafeInteger(id)||id<1)throw Error('INVALID_CATEGORY');return {id,name:String(row.name??''),normal_cost:Number(row.normal_cost??0),contact_cost:Number(row.contact_cost??0),is_non_takamol:row.is_non_takamol===true,status:String(row.status??'')};}

export default function TakamolCategoriesPage({workspace}:{workspace?:CompanyPreviewReader}={}) {
  const [searchTerm, setSearchTerm] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [currentEditId, setCurrentEditId] = useState<number | null>(null);

  const [formData, setFormData] = useState({
    name: "",
    normal_cost: "13000",
    contact_cost: "23000",
    is_non_takamol: false,
    status: "Active"
  });

  const instance=useId();
  const query=useQuery({queryKey:['takamol_categories',instance,workspace?.company??null,!!workspace],retry:false,refetchOnWindowFocus:false,queryFn:async({signal}):Promise<TakamolCategory[]>=>{
    if(workspace){const rows=await workspace.load('takamol_categories');return rows.map(categoryRow);}
    const {data,error}=await supabase.from('takamol_categories').select('*').order('id',{ascending:true}).abortSignal(signal);
    if(error)throw error;return (data??[]).map(categoryRow);
  }});
  const categories=query.data??[],loading=query.isFetching,loadError=query.isError?'Could not load records. Please retry.':'';
  const fetchCategories=()=>query.refetch();

  const openAddModal = () => {
    if(workspace?.readOnly)return;
    setFormData({
      name: "",
      normal_cost: "13000",
      contact_cost: "23000",
      is_non_takamol: false,
      status: "Active"
    });
    setIsEditMode(false);
    setCurrentEditId(null);
    setIsModalOpen(true);
  };

  const openEditModal = (item: TakamolCategory) => {
    if(workspace?.readOnly)return;
    setFormData({
      name: item.name,
      normal_cost: String(item.normal_cost || "0"),
      contact_cost: String(item.contact_cost || "0"),
      is_non_takamol: item.is_non_takamol || false,
      status: item.status || "Active"
    });
    setIsEditMode(true);
    setCurrentEditId(item.id);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if(workspace?.readOnly)return;
    if (!formData.name.trim()) {
      toast.error("অনুগ্রহ করে ক্যাটাগরির নাম লিখুন!");
      return;
    }

    const payload = {
      name: formData.name.trim().toUpperCase(),
      normal_cost: parseFloat(formData.normal_cost) || 0,
      contact_cost: parseFloat(formData.contact_cost) || 0,
      is_non_takamol: formData.is_non_takamol,
      status: formData.status
    };

    if (isEditMode && currentEditId !== null) {
      const { error } = await supabase
        .from("takamol_categories")
        .update(payload)
        .eq("id", currentEditId);

      if (error) toast.error("আপডেট ব্যর্থ হয়েছে: " + error.message);
      else toast.success("তাকামুল ক্যাটাগরি সফলভাবে আপডেট হয়েছে!");
    } else {
      const { error } = await supabase
        .from("takamol_categories")
        .insert([payload]);

      if (error) toast.error("যোগ করতে ব্যর্থ হয়েছে: " + error.message);
      else toast.success("নতুন তাকামুল ক্যাটাগরি সফলভাবে যোগ হয়েছে!");
    }

    fetchCategories();
    setIsModalOpen(false);
  };



  const filteredCategories = categories.filter(c =>
    c.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if(loadError)return <div role="alert" className="p-6"><p>{loadError}</p><button onClick={fetchCategories}>Try again</button></div>;
  return (
    <div className="w-full flex flex-col min-h-screen bg-surface-gray-50 pb-20 font-sans">

      {/* Header */}
      <div className="bg-surface-white shadow-sm border-b sticky top-0 z-20 px-4 py-4 mb-6">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
          <div>
            <p className="text-ink-gray-600 text-xs print:text-[10px] uppercase font-black tracking-widest mb-0.5 flex items-center gap-1">
              <Briefcase size={12} /> System Configuration
            </p>
            <h2 className="text-xl md:text-2xl font-black text-ink-gray-800 flex items-center gap-2">
              Takamol Categories
              <span className="text-xs font-bold bg-surface-indigo-100 text-ink-indigo-700 px-2.5 py-0.5 rounded-full">{categories.length}</span>
            </h2>
          </div>

          <div className="flex flex-col sm:flex-row w-full md:w-auto gap-3">
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-gray-600" size={16} />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search Takamol Category..."
                className="w-full border bg-surface-gray-50 pl-10 pr-4 py-2.5 rounded-xl text-sm font-semibold outline-none focus:ring-2 focus:ring-indigo-500 transition shadow-sm"
              />
            </div>
            <button
              disabled={workspace?.readOnly} onClick={openAddModal}
              className="bg-action-indigo-600 text-white px-5 py-2.5 rounded-xl text-sm font-bold hover:bg-indigo-700 shadow-md transition flex items-center justify-center gap-2 active:scale-95 cursor-pointer"
            >
              <Plus size={16} /> Add Category
            </button>
          </div>
        </div>
      </div>

      {/* Content Area */}
      <div className="max-w-7xl mx-auto w-full px-4">
        {loading ? (
          <div className="text-center py-20 flex flex-col items-center gap-3 text-ink-indigo-600">
            <Loader2 className="animate-spin" size={40} />
            <span className="font-bold text-sm">Loading Categories...</span>
          </div>
        ) : filteredCategories.length === 0 ? (
          <div className="text-center py-16 bg-surface-white rounded-3xl border border-dashed border-line-gray-200 text-ink-slate-600 shadow-sm font-bold text-xs uppercase tracking-widest">
            No Takamol categories found.
          </div>
        ) : (
          <>
            {/* Desktop Table View */}
            <div className="hidden md:block bg-surface-white rounded-2xl shadow-sm border border-line-gray-200 overflow-hidden">
              <table className="w-full text-left text-sm text-ink-gray-600 whitespace-nowrap">
                <thead className="bg-surface-gray-50 text-ink-gray-800 font-black border-b text-xs print:text-[11px] uppercase tracking-wider">
                  <tr>
                    <th className="px-6 py-4 w-12 text-center">SL</th>
                    <th className="px-6 py-4">Takamol Profession</th>
                    <th className="px-6 py-4 text-center">Auto Detected Type</th>
                    <th className="px-6 py-4 text-right">Normal Cost (৳)</th>
                    <th className="px-6 py-4 text-right">Contact Cost (৳)</th>
                    <th className="px-6 py-4 text-center">Non-Takamol</th>
                    <th className="px-6 py-4 text-center">Status</th>
                    <th className="px-6 py-4 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-gray-100">
                  {filteredCategories.map((cat, index) => {
                      const isNormalValid = Number(cat.normal_cost || 0) > 0;
                      const isContactValid = Number(cat.contact_cost || 0) > 0;
                      let typeBadge = "Both Active";
                      let typeClass = "bg-surface-blue-100 text-ink-blue-700";

                      if (isNormalValid && !isContactValid) {
                          typeBadge = "Normal Only";
                          typeClass = "bg-surface-emerald-100 text-ink-emerald-700";
                      } else if (!isNormalValid && isContactValid) {
                          typeBadge = "Contact Only";
                          typeClass = "bg-surface-purple-100 text-ink-purple-700";
                      } else if (!isNormalValid && !isContactValid) {
                          typeBadge = "Both (0৳)";
                          typeClass = "bg-surface-gray-100 text-ink-gray-500";
                      }

                      return (
                        <tr key={cat.id} className="hover:bg-surface-indigo-50/30 transition">
                        <td className="px-6 py-4 text-center font-bold text-ink-gray-600">{index + 1}</td>
                        <td className="px-6 py-4 font-black text-ink-gray-900 uppercase flex items-center gap-2">
                            <Tag size={15} className="text-ink-indigo-600" /> {cat.name}
                        </td>
                        <td className="px-6 py-4 text-center">
                            <span className={`px-2.5 py-1 rounded text-xs print:text-[9px] font-black uppercase tracking-widest border ${typeClass}`}>
                                {typeBadge}
                            </span>
                        </td>
                        <td className="px-6 py-4 text-right font-black text-ink-blue-700">
                            {Number(cat.normal_cost || 0).toLocaleString()} ৳
                        </td>
                        <td className="px-6 py-4 text-right font-black text-ink-purple-700">
                            {Number(cat.contact_cost || 0).toLocaleString()} ৳
                        </td>
                        <td className="px-6 py-4 text-center">
                            {cat.is_non_takamol ? (
                            <span className="bg-surface-amber-100 text-ink-amber-800 border border-line-amber-300 px-2 py-0.5 rounded text-xs print:text-[10px] font-black uppercase">Yes</span>
                            ) : (
                            <span className="text-ink-gray-600 text-xs font-bold">-</span>
                            )}
                        </td>
                        <td className="px-6 py-4 text-center">
                            <span className={`px-2.5 py-1 rounded text-xs print:text-[10px] font-black uppercase tracking-widest border ${
                            cat.status === 'Active' ? 'bg-surface-emerald-50 text-ink-emerald-700 border-line-emerald-200' : 'bg-surface-gray-100 text-ink-gray-500'
                            }`}>
                            {cat.status}
                            </span>
                        </td>
                        <td className="px-6 py-4 text-center">
                            <div className="flex justify-center gap-2">
                            <button
                                disabled={workspace?.readOnly} onClick={() => openEditModal(cat)}
                                className="p-2 bg-surface-gray-100 text-ink-gray-600 rounded-xl hover:bg-action-indigo-600 hover:text-white transition shadow-sm cursor-pointer"
                                title="Edit"
                            >
                                <Edit2 size={15}/>
                            </button>

                            </div>
                        </td>
                        </tr>
                      )
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards View */}
            <div className="md:hidden flex flex-col gap-4">
              {filteredCategories.map((cat, index) => (
                <div key={cat.id} className="bg-surface-white p-5 rounded-3xl shadow-sm border border-line-gray-100 space-y-3">
                  <div className="flex justify-between items-start border-b border-line-gray-100 pb-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xs print:text-[10px] font-black bg-slate-800 text-white px-2 py-0.5 rounded">#{index + 1}</span>
                      <h3 className="font-black text-ink-gray-800 uppercase text-base">{cat.name}</h3>
                    </div>
                    <span className={`px-2 py-0.5 rounded text-xs print:text-[9px] font-black uppercase tracking-widest border ${
                      cat.status === 'Active' ? 'bg-surface-emerald-50 text-ink-emerald-700 border-line-emerald-200' : 'bg-surface-gray-100 text-ink-gray-500'
                    }`}>
                      {cat.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs bg-surface-gray-50 p-3 rounded-2xl border border-line-gray-100">
                    <div>
                      <p className="text-ink-gray-600 text-xs print:text-[9px] uppercase font-bold">Normal Cost</p>
                      <p className="font-black text-ink-blue-700 text-sm mt-0.5">{Number(cat.normal_cost || 0).toLocaleString()} ৳</p>
                    </div>
                    <div>
                      <p className="text-ink-gray-600 text-xs print:text-[9px] uppercase font-bold">Contact Cost</p>
                      <p className="font-black text-ink-purple-700 text-sm mt-0.5">{Number(cat.contact_cost || 0).toLocaleString()} ৳</p>
                    </div>
                  </div>

                  {cat.is_non_takamol && (
                      <div className="bg-surface-amber-50 text-ink-amber-800 border border-line-amber-200 p-2 rounded-xl text-xs print:text-[10px] font-black uppercase text-center">
                          Marked as Non-Takamol Category
                      </div>
                  )}

                  <div className="flex gap-2 pt-1">
                    <button
                      disabled={workspace?.readOnly} onClick={() => openEditModal(cat)}
                      className="flex-1 bg-surface-gray-100 text-ink-gray-700 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5"
                    >
                      <Edit2 size={14}/> Edit
                    </button>

                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Modal Form */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-surface-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95">
            <div className="bg-slate-900 p-6 text-white flex justify-between items-center">
              <div>
                <h2 className="font-black text-lg uppercase tracking-wider">
                  {isEditMode ? "Edit Category" : "Add Takamol Category"}
                </h2>
                <p className="text-xs print:text-[10px] text-ink-gray-400 uppercase font-bold tracking-widest mt-1">
                  Profession & Cost Setup
                </p>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="hover:text-ink-red-500 transition text-ink-gray-400 cursor-pointer">
                <X size={24}/>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-4 bg-surface-gray-50">
              <div>
                <label className="block text-xs print:text-[10px] font-black text-ink-gray-500 uppercase tracking-widest mb-1.5 ml-1">
                  Profession / Category Name *
                </label>
                <input
                  required
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value.toUpperCase() })}
                  placeholder="e.g. LOAD-UNLOAD WORKER"
                  className="w-full px-4 py-3 border-2 border-line-gray-200 rounded-xl outline-none focus:border-indigo-500 bg-surface-white text-sm font-black uppercase"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs print:text-[10px] font-black text-ink-gray-500 uppercase tracking-widest mb-1.5 ml-1">
                    Normal Cost (৳)
                  </label>
                  <input
                    type="number"
                    value={formData.normal_cost}
                    onChange={(e) => setFormData({ ...formData, normal_cost: e.target.value })}
                    placeholder="13000"
                    className="w-full px-4 py-3 border-2 border-line-gray-200 rounded-xl outline-none focus:border-indigo-500 bg-surface-white text-sm font-bold"
                  />
                  <p className="text-xs print:text-[9px] text-ink-gray-600 font-bold mt-1 ml-1">Hide if 0</p>
                </div>
                <div>
                  <label className="block text-xs print:text-[10px] font-black text-ink-gray-500 uppercase tracking-widest mb-1.5 ml-1">
                    Contact Cost (৳)
                  </label>
                  <input
                    type="number"
                    value={formData.contact_cost}
                    onChange={(e) => setFormData({ ...formData, contact_cost: e.target.value })}
                    placeholder="23000"
                    className="w-full px-4 py-3 border-2 border-line-gray-200 rounded-xl outline-none focus:border-indigo-500 bg-surface-white text-sm font-bold"
                  />
                  <p className="text-xs print:text-[9px] text-ink-gray-600 font-bold mt-1 ml-1">Hide if 0</p>
                </div>
              </div>

              {/* NON-TAKAMOL CHECKBOX */}
              <div className="bg-surface-amber-50 border border-line-amber-200 p-4 rounded-xl flex items-center gap-3 cursor-pointer" onClick={() => setFormData({ ...formData, is_non_takamol: !formData.is_non_takamol })}>
                  <input
                    type="checkbox"
                    checked={formData.is_non_takamol}
                    onChange={(e) => setFormData({ ...formData, is_non_takamol: e.target.checked })}
                    className="w-5 h-5 text-ink-amber-800 rounded focus:ring-amber-500 cursor-pointer"
                  />
                  <div>
                      <p className="text-xs font-black text-ink-amber-900 uppercase">Mark as NON-TAKAMOL</p>
                      <p className="text-xs print:text-[10px] text-ink-amber-700 font-medium leading-tight mt-0.5">এই প্রফেশনে তাকামুল লাগে না (ফেল করার পর অটোমেটিক এই ক্যাটাগরিতে চলে যাবে)</p>
                  </div>
              </div>

              <div>
                <label className="block text-xs print:text-[10px] font-black text-ink-gray-500 uppercase tracking-widest mb-1.5 ml-1">Status</label>
                <select
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  className="w-full px-4 py-3 border-2 border-line-gray-200 rounded-xl outline-none focus:border-indigo-500 bg-surface-white text-sm font-black cursor-pointer"
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  className="w-full bg-action-indigo-600 hover:bg-indigo-700 text-white py-4 rounded-xl font-black uppercase tracking-widest text-sm transition shadow-lg active:scale-95 cursor-pointer"
                >
                  {isEditMode ? "Save Changes" : "Save Takamol Category"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
