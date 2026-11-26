"use client";

import { useState, useId, type ChangeEvent } from "react";
import {useQuery} from '@tanstack/react-query';
import type {CompanyPreviewReader} from '@/lib/companies/preview-reader';
import { supabase } from "@/lib/supabase";
import { useCountry } from "@/context/CountryContext";
import { isApprovedDestination } from "@/lib/countries/approved-destinations";
// 🚀 FIXED: Added Loader2 to the import
import { Settings, Search, Edit2, Plus, X, Globe, Tag, Loader2 } from "lucide-react";

type Category={id:number;country:string;trade:string;rate:string|number;type?:string};
function categoryRow(row:Record<string,unknown>):Category{const id=Number(row.id);if(!Number.isSafeInteger(id)||id<1)throw Error('INVALID_CATEGORY');return {id,country:String(row.country??''),trade:String(row.trade??''),rate:typeof row.rate==='string'||typeof row.rate==='number'?row.rate:'',type:typeof row.type==='string'?row.type:undefined};}

export default function WorkCategoriesPage({workspace}:{workspace?:CompanyPreviewReader}={}) {
  const { selectedCountry } = useCountry();

  // Owner decision (26 Nov 2026): only approved destinations are offered; existing rows stay as stored.
  const masterCountryList = ["Saudi Arabia", "Malaysia"].filter(isApprovedDestination);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [currentEditId, setCurrentEditId] = useState<number | null>(null);
  const [searchTerm, setSearchTerm] = useState("");

  // 🚀 New Tab State: Normal or B2B
  const [activeTab, setActiveTab] = useState<"Normal" | "B2B">("Normal");

  const [formData, setFormData] = useState({
    country: "",
    trade: "",
    rate: "",
    type: "Normal" // 🚀 New field to distinguish Normal / B2B
  });

  const instance=useId();
  const query=useQuery({queryKey:['work_categories',instance,workspace?.company??null,!!workspace,selectedCountry],retry:false,refetchOnWindowFocus:false,queryFn:async({signal}):Promise<Category[]>=>{
    if(workspace){const rows=await workspace.load('work_categories');return rows.filter(row=>row.country===selectedCountry).map(categoryRow);}
    const {data,error}=await supabase.from('work_categories').select('*').eq('country',selectedCountry).order('id',{ascending:true}).abortSignal(signal);
    if(error)throw error;return (data??[]).map(categoryRow);
  }});
  const categories=query.data??[],loading=query.isFetching,loadError=query.isError?'Could not load records. Please retry.':'';
  const fetchCategories=()=>query.refetch();

  const handleInputChange = (e: ChangeEvent<HTMLInputElement|HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
  };

  const openAddModal = () => {
    if(workspace)return;
    setFormData({ country: masterCountryList.includes(selectedCountry) ? selectedCountry : "", trade: "", rate: "", type: activeTab });
    setIsEditMode(false);
    setCurrentEditId(null);
    setIsModalOpen(true);
  };

  const openEditModal = (item: Category) => {
    if(workspace)return;
    setFormData({
        country: item.country,
        trade: item.trade,
        rate: String(item.rate),
        type: item.type || "Normal"
    });
    setIsEditMode(true);
    setCurrentEditId(item.id);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if(workspace)return;

    if (isEditMode && currentEditId !== null) {
        const { error } = await supabase
          .from('work_categories')
          .update({
            country: formData.country,
            trade: formData.trade,
            rate: formData.rate,
            type: formData.type // 🚀 Saving the Type
          })
          .eq('id', currentEditId);

        if (error) alert("Update failed: " + error.message);
        else alert("Category Updated Successfully!");
    } else {
        const { error } = await supabase
          .from('work_categories')
          .insert([formData]);

        if (error) alert("Failed to add: " + error.message);
        else alert("New Category Added Successfully!");
    }

    fetchCategories();
    setIsModalOpen(false);
  };



  // Editing keeps a row's stored country selectable, even a hidden one, so it can be saved unchanged.
  const countryOptions = isEditMode && formData.country && !masterCountryList.includes(formData.country) ? [...masterCountryList, formData.country] : masterCountryList;

  // 🚀 Logic to filter data by Search Term AND Active Tab (Normal/B2B)
  const filteredCategories = categories.filter(item => {
      const matchSearch = item.country.toLowerCase().includes(searchTerm.toLowerCase()) || item.trade.toLowerCase().includes(searchTerm.toLowerCase());
      const matchTab = (item.type || "Normal") === activeTab;
      return matchSearch && matchTab;
  });

  if(loadError)return <div role="alert" className="p-6"><p>{loadError}</p><button onClick={fetchCategories}>Try again</button></div>;
  return (
    <div className="w-full flex flex-col min-h-screen bg-surface-gray-50 pb-20 font-sans">

      {/* Header Section */}
      <div className="bg-surface-white shadow-sm border-b sticky top-0 z-20 px-4 py-4 mb-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
            <div className="w-full md:w-auto">
                <p className="text-ink-gray-600 text-xs print:text-[10px] uppercase font-bold tracking-widest mb-1 flex items-center gap-1"><Settings size={12}/> System Settings</p>
                <h2 className="text-xl md:text-2xl font-bold text-ink-gray-800 flex items-center gap-2">
                    Work Categories <span className="text-ink-blue-700">({selectedCountry})</span>
                </h2>
            </div>

            <div className="flex flex-col sm:flex-row w-full md:w-auto gap-3">
                <div className="relative w-full sm:w-64">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-gray-600" size={16} />
                    <input
                        type="text"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Search country or trade..."
                        className="w-full border bg-surface-gray-50 pl-10 pr-4 py-2.5 rounded-xl text-sm font-semibold outline-none focus:ring-2 focus:ring-blue-500 transition shadow-sm"
                    />
                </div>
                <button
                    disabled={Boolean(workspace)} onClick={openAddModal}
                    className="bg-action-blue-600 text-white px-5 py-2.5 rounded-xl text-sm font-bold hover:bg-blue-700 shadow-md transition flex items-center justify-center gap-2 active:scale-95"
                >
                    <Plus size={16} /> Add Category
                </button>
            </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto w-full px-4">

        {/* 🚀 Tabs for Normal & B2B Rates */}
        <div className="flex bg-surface-gray-200/50 p-1.5 rounded-xl w-full sm:w-fit mb-6 mx-auto sm:mx-0">
            <button
                onClick={() => setActiveTab('Normal')}
                className={`flex-1 sm:flex-none px-8 py-2.5 rounded-lg text-sm font-black tracking-wide transition-all ${activeTab === 'Normal' ? 'bg-surface-white text-ink-blue-600 shadow-sm border border-line-gray-200' : 'text-ink-gray-500 hover:text-ink-gray-800'}`}
            >
                Normal Rates
            </button>
            <button
                onClick={() => setActiveTab('B2B')}
                className={`flex-1 sm:flex-none px-8 py-2.5 rounded-lg text-sm font-black tracking-wide transition-all ${activeTab === 'B2B' ? 'bg-surface-white text-ink-purple-600 shadow-sm border border-line-gray-200' : 'text-ink-gray-500 hover:text-ink-gray-800'}`}
            >
                B2B Rates
            </button>
        </div>

        {/* Loading State */}
        {loading ? (
            <div className="text-center py-20 flex flex-col items-center gap-3 text-ink-blue-700"><Loader2 className="animate-spin" size={40}/> <span className="font-bold text-sm">Loading Data...</span></div>
        ) : (
            <>
                {/* === Desktop Table View === */}
                <div className="hidden md:block bg-surface-white rounded-2xl shadow-sm border border-line-gray-200 overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm text-ink-gray-600 whitespace-nowrap">
                            <thead className="bg-surface-gray-50 text-ink-gray-800 font-black border-b text-xs print:text-[11px] uppercase tracking-wider">
                                <tr>
                                    <th className="px-6 py-4 w-12 text-center">SL</th>
                                    <th className="px-6 py-4">Country Name</th>
                                    <th className="px-6 py-4">Trade (Job Type)</th>
                                    <th className="px-6 py-4 text-center">Rate Type</th>
                                    <th className="px-6 py-4 text-right">Rate (BDT)</th>
                                    <th className="px-6 py-4 text-center">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-line-gray-100">
                                {filteredCategories.length === 0 ? (
                                    <tr><td colSpan={6} className="text-center py-16 text-ink-gray-600 font-bold uppercase tracking-widest text-xs">No {activeTab} categories found.</td></tr>
                                ) : filteredCategories.map((item, index) => (
                                    <tr key={item.id} className="hover:bg-surface-blue-50/30 transition group">
                                        <td className="px-6 py-4 text-center text-ink-gray-600 font-bold">{index + 1}</td>
                                        <td className="px-6 py-4 font-black text-ink-gray-800 uppercase flex items-center gap-2">
                                            <Globe size={16} className="text-ink-gray-600"/> {item.country}
                                        </td>
                                        <td className="px-6 py-4">
                                            <span className="bg-surface-gray-100 px-3 py-1.5 rounded-lg text-xs print:text-[11px] font-bold text-ink-gray-700 border border-line-gray-200 uppercase">
                                                {item.trade}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 text-center">
                                            <span className={`px-2.5 py-1 rounded text-xs print:text-[10px] font-black uppercase tracking-widest border ${item.type === 'B2B' ? 'bg-surface-purple-50 text-ink-purple-700 border-line-purple-200' : 'bg-surface-blue-50 text-ink-blue-700 border-line-blue-200'}`}>
                                                {item.type || 'Normal'}
                                            </span>
                                        </td>
                                        <td className={`px-6 py-4 text-right font-black text-lg tracking-tight ${item.type === 'B2B' ? 'text-ink-purple-700' : 'text-ink-blue-700'}`}>
                                            {parseFloat(String(item.rate).replace(/,/g, '')).toLocaleString()} <span className="text-sm">৳</span>
                                        </td>
                                        <td className="px-6 py-4 text-center">
                                            <div className="flex justify-center gap-2">
                                                <button disabled={Boolean(workspace)} onClick={() => openEditModal(item)} className="p-2.5 bg-surface-gray-100 text-ink-gray-600 rounded-xl hover:bg-action-blue-600 hover:text-white transition shadow-sm" title="Edit">
                                                    <Edit2 size={16}/>
                                                </button>

                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* === Mobile Card View (Visible on Mobile) === */}
                <div className="md:hidden flex flex-col gap-4 mb-20">
                    {filteredCategories.length === 0 ? (
                        <div className="text-center py-16 bg-surface-white rounded-3xl border border-dashed border-line-gray-200 text-ink-slate-600 shadow-sm font-bold text-xs uppercase tracking-widest">No {activeTab} categories found.</div>
                    ) : filteredCategories.map((item, index) => (
                        <div key={item.id} className="bg-surface-white p-5 rounded-3xl shadow-sm border border-line-gray-100 relative overflow-hidden">

                            <div className="flex justify-between items-start mb-4 border-b border-line-gray-50 pb-4">
                                <div className="flex items-center gap-2">
                                    <span className="text-xs print:text-[10px] font-black bg-slate-800 text-white px-2 py-0.5 rounded align-middle">#{index + 1}</span>
                                    <h3 className="font-black text-ink-gray-800 uppercase text-lg leading-tight tracking-tight">{item.country}</h3>
                                </div>
                                <span className={`px-2 py-0.5 rounded text-xs print:text-[9px] font-black uppercase tracking-widest border ${item.type === 'B2B' ? 'bg-surface-purple-50 text-ink-purple-700 border-line-purple-200' : 'bg-surface-blue-50 text-ink-blue-700 border-line-blue-200'}`}>
                                    {item.type || 'Normal'}
                                </span>
                            </div>

                            <div className="mb-4">
                                <p className="text-xs print:text-[9px] text-ink-gray-600 uppercase font-bold mb-1.5 flex items-center gap-1"><Tag size={10}/> Trade / Job Type</p>
                                <p className="text-sm font-bold text-ink-gray-700 bg-surface-gray-50 p-3 rounded-xl border border-line-gray-200 uppercase leading-snug">
                                    {item.trade}
                                </p>
                            </div>

                            <div className="flex justify-between items-end mb-4">
                                <p className="text-xs print:text-[10px] text-ink-gray-600 uppercase font-bold tracking-widest">Rate (BDT)</p>
                                <span className={`font-black text-2xl tracking-tight ${item.type === 'B2B' ? 'text-ink-purple-700' : 'text-ink-blue-700'}`}>
                                    {parseFloat(String(item.rate).replace(/,/g, '')).toLocaleString()} ৳
                                </span>
                            </div>

                            <div className="flex gap-3 pt-3 border-t border-dashed border-line-gray-200">
                                <button disabled={Boolean(workspace)} onClick={() => openEditModal(item)} className="flex-1 bg-surface-gray-100 text-ink-gray-700 py-3 rounded-xl font-black uppercase tracking-widest text-xs hover:bg-action-blue-600 hover:text-white transition shadow-sm flex items-center justify-center gap-2 active:scale-95">
                                   <Edit2 size={16}/> Edit
                                </button>

                            </div>
                        </div>
                    ))}
                </div>
            </>
        )}
      </div>

      {/* === Modern Modal Form === */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-surface-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
                <div className="bg-slate-900 p-6 text-white flex justify-between items-center">
                    <div>
                        <h2 className="font-black text-lg uppercase tracking-wider">{isEditMode ? "Update Rate" : "New Trade Entry"}</h2>
                        <p className="text-xs print:text-[10px] text-ink-gray-400 uppercase font-bold tracking-widest mt-1">{formData.country}</p>
                    </div>
                    <button onClick={() => setIsModalOpen(false)} className="hover:text-ink-red-500 transition text-ink-gray-400"><X size={24}/></button>
                </div>

                <form onSubmit={handleSubmit} className="p-8 space-y-5 bg-surface-gray-50">

                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs print:text-[10px] font-black text-ink-gray-600 uppercase tracking-widest mb-1.5 ml-1">Country</label>
                            <select name="country" required value={formData.country} onChange={handleInputChange} className="w-full px-4 py-3 border-2 border-line-gray-200 rounded-xl outline-none focus:border-blue-500 bg-surface-white shadow-sm transition cursor-pointer text-sm font-bold text-ink-gray-700">
                                <option value="">Select...</option>
                                {countryOptions.map((c, i) => <option key={i} value={c}>{c}</option>)}
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs print:text-[10px] font-black text-ink-gray-600 uppercase tracking-widest mb-1.5 ml-1">Rate Type</label>
                            <select name="type" required value={formData.type} onChange={handleInputChange} className="w-full px-4 py-3 border-2 border-line-gray-200 rounded-xl outline-none focus:border-blue-500 bg-surface-white shadow-sm transition cursor-pointer text-sm font-black text-ink-gray-700">
                                <option value="Normal">Normal Rate</option>
                                <option value="B2B">B2B Rate</option>
                            </select>
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs print:text-[10px] font-black text-ink-gray-600 uppercase tracking-widest mb-1.5 ml-1">Trade (Job Type)</label>
                        <input
                            type="text"
                            name="trade"
                            required
                            value={formData.trade}
                            onChange={handleInputChange}
                            className="w-full px-4 py-3.5 border-2 border-line-gray-200 rounded-xl outline-none focus:border-blue-500 bg-surface-white shadow-sm transition text-sm font-bold uppercase"
                            placeholder="e.g. LOAD-UNLOAD WORKER"
                        />
                    </div>

                    <div>
                        <label className={`block text-xs print:text-[10px] font-black uppercase tracking-widest mb-1.5 ml-1 ${formData.type === 'B2B' ? 'text-ink-purple-600' : 'text-ink-blue-600'}`}>Total Rate (BDT)</label>
                        <div className="relative">
                            <span className={`absolute left-4 top-3.5 font-black text-lg ${formData.type === 'B2B' ? 'text-ink-purple-400' : 'text-ink-blue-400'}`}>৳</span>
                            <input
                                type="text"
                                name="rate"
                                required
                                value={formData.rate}
                                onChange={handleInputChange}
                                className={`w-full pl-9 pr-4 py-3.5 border-2 rounded-xl outline-none transition shadow-sm font-black text-xl tracking-tight ${formData.type === 'B2B' ? 'border-line-purple-200 focus:border-purple-500 text-ink-purple-800 bg-surface-purple-50' : 'border-line-blue-200 focus:border-blue-500 text-ink-blue-800 bg-surface-blue-50'}`}
                                placeholder="450000"
                            />
                        </div>
                    </div>

                    <div className="pt-4 border-t border-line-gray-200">
                        <button type="submit" className={`w-full text-white py-4 rounded-xl font-black uppercase tracking-widest text-sm transition shadow-lg active:scale-95 flex justify-center items-center gap-2 ${formData.type === 'B2B' ? 'bg-purple-600 hover:bg-purple-700 shadow-line-purple-200' : 'bg-blue-600 hover:bg-blue-700 shadow-line-blue-200'}`}>
                            {isEditMode ? "Save Changes" : "Add to Database"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
      )}
    </div>
  );
}
