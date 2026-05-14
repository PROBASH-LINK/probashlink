// ফাইল পাথ: src/app/management/dashboard/work-categories/page.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { useCountry } from "@/context/CountryContext"; // 🚀 ১. গ্লোবাল দেশ ইম্পোর্ট

export default function WorkCategoriesPage() {
  const { selectedCountry } = useCountry(); // 🚀 ২. টগলে সিলেক্ট করা দেশ

  // === ১. মাস্টার ডাটা (শুধুমাত্র সৌদি আরব এবং মালয়েশিয়া) ===
  const masterCountryList = [
    "Saudi Arabia", "Malaysia"
  ];

  // === ২. স্টেটস ===
  const [categories, setCategories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [currentEditId, setCurrentEditId] = useState<number | null>(null);
  const [searchTerm, setSearchTerm] = useState(""); // সার্চ স্টেট
  
  const [formData, setFormData] = useState({
    country: "",
    trade: "",
    rate: ""
  });

  // === ৩. ডাটাবেস থেকে ডাটা আনা ===
  const fetchCategories = useCallback(async () => {
    setLoading(true);
    // 🚀 ৩. ফিল্টারিং বাই কান্ট্রি
    const { data, error } = await supabase
      .from('work_categories')
      .select('*')
      .eq('country', selectedCountry) // 🚀 ম্যাজিক
      .order('id', { ascending: true });

    if (!error) {
      setCategories(data || []);
    }
    setLoading(false);
  }, [selectedCountry]);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]); // 🚀 দেশ চেঞ্জ হলে রিফ্রেশ হবে

  // ইনপুট হ্যান্ডলার
  const handleInputChange = (e: any) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
  };

  // মডাল ওপেন
  const openAddModal = () => {
    // 🚀 ৪. নতুন ক্যাটাগরি অ্যাড করার সময় ডিফল্টভাবে সিলেক্টেড দেশ বসবে
    setFormData({ country: selectedCountry, trade: "", rate: "" });
    setIsEditMode(false);
    setCurrentEditId(null);
    setIsModalOpen(true);
  };

  const openEditModal = (item: any) => {
    setFormData({
        country: item.country,
        trade: item.trade,
        rate: item.rate
    });
    setIsEditMode(true);
    setCurrentEditId(item.id);
    setIsModalOpen(true);
  };

  // === ৪. সাবমিট হ্যান্ডলার ===
  const handleSubmit = async (e: any) => {
    e.preventDefault();

    if (isEditMode && currentEditId !== null) {
        const { error } = await supabase
          .from('work_categories')
          .update({ 
            country: formData.country, 
            trade: formData.trade, 
            rate: formData.rate 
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

  // === ৫. ডিলিট হ্যান্ডলার ===
  const handleDelete = async (id: number) => {
    if(confirm("Are you sure you want to delete this category?")) {
        const { error } = await supabase
          .from('work_categories')
          .delete()
          .eq('id', id);

        if (error) alert("Delete failed: " + error.message);
        else fetchCategories();
    }
  };

  // ফিল্টারিং লজিক
  const filteredCategories = categories.filter(item => 
    item.country.toLowerCase().includes(searchTerm.toLowerCase()) || 
    item.trade.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-20 font-sans">
      
      {/* Header Section */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-20 px-4 py-4 mb-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
            <div className="w-full md:w-auto">
                <p className="text-gray-400 text-[10px] uppercase font-bold tracking-widest mb-1">System Settings</p>
                <h1 className="text-xl md:text-2xl font-bold text-gray-800 flex items-center gap-2">
                    Work Categories <span className="text-blue-600">({selectedCountry})</span>
                    <span className="bg-blue-100 text-blue-600 px-2 py-0.5 rounded-full text-xs align-middle ml-1">{categories.length}</span>
                </h1>
            </div>
            
            <div className="flex flex-col sm:flex-row w-full md:w-auto gap-3">
                <div className="relative w-full sm:w-64">
                    <span className="absolute left-3 top-2.5 text-gray-400">🔍</span>
                    <input 
                        type="text" 
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Search country or trade..." 
                        className="w-full border bg-gray-50 pl-10 pr-4 py-2 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 transition" 
                    />
                </div>
                <button 
                    onClick={openAddModal} 
                    className="bg-blue-600 text-white px-5 py-2 rounded-lg text-sm font-bold hover:bg-blue-700 shadow-lg transition flex items-center justify-center gap-2 active:scale-95"
                >
                    <span className="text-lg leading-none">+</span> Add Category
                </button>
            </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto w-full px-4">
        
        {/* Loading State */}
        {loading && <div className="text-center py-20 text-gray-500 animate-pulse font-medium">Loading Categories...</div>}

        {/* === Desktop Table View (Hidden on Mobile) === */}
        {!loading && (
            <div className="hidden md:block bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm text-gray-600 whitespace-nowrap">
                        <thead className="bg-gray-50 text-gray-800 font-bold border-b text-xs uppercase">
                            <tr>
                                <th className="px-6 py-4 w-12 text-center">SL</th>
                                <th className="px-6 py-4">Country Name</th>
                                <th className="px-6 py-4">Trade (Job Type)</th>
                                <th className="px-6 py-4 text-right">Rate (BDT)</th>
                                <th className="px-6 py-4 text-center">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {filteredCategories.length === 0 ? (
                                <tr><td colSpan={5} className="text-center py-10 text-gray-400">No categories found for {selectedCountry}.</td></tr>
                            ) : filteredCategories.map((item, index) => (
                                <tr key={item.id} className="hover:bg-blue-50 transition group">
                                    <td className="px-6 py-4 text-center text-gray-400 font-bold">{index + 1}</td>
                                    <td className="px-6 py-4 font-bold text-gray-700 flex items-center gap-2">
                                        <span className="text-xl">🌍</span> {item.country}
                                    </td>
                                    <td className="px-6 py-4">
                                        <span className="bg-gray-100 px-3 py-1 rounded-full text-xs font-semibold text-gray-600 border border-gray-200">
                                            {item.trade}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 text-right font-mono font-bold text-blue-600">
                                        {item.rate} ৳
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        <div className="flex justify-center gap-2">
                                            <button onClick={() => openEditModal(item)} className="p-2 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-600 hover:text-white transition shadow-sm" title="Edit">
                                                ✏️
                                            </button>
                                            <button onClick={() => handleDelete(item.id)} className="p-2 bg-red-50 text-red-600 rounded-lg hover:bg-red-600 hover:text-white transition shadow-sm" title="Delete">
                                                🗑️
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        )}

        {/* === Mobile Card View (Visible on Mobile) === */}
        {!loading && (
        <div className="md:hidden flex flex-col gap-4 mb-20">
            {filteredCategories.length === 0 ? (
                <div className="text-center py-10 bg-white rounded-2xl border text-slate-400 shadow-sm">No categories found for {selectedCountry}.</div>
            ) : filteredCategories.map((item) => (
                <div key={item.id} className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 relative">
                    <div className="flex justify-between items-start mb-3 border-b border-gray-50 pb-3">
                        <div className="flex items-center gap-2">
                            <span className="text-2xl">🌍</span>
                            <div>
                                <h3 className="font-bold text-gray-800 text-lg">{item.country}</h3>
                                <p className="text-xs text-gray-400 font-bold">Category ID: {item.id}</p>
                            </div>
                        </div>
                        <span className="bg-blue-50 text-blue-700 px-3 py-1 rounded-lg text-sm font-mono font-bold">
                            {item.rate} ৳
                        </span>
                    </div>

                    <div className="mb-4">
                        <p className="text-[10px] text-gray-400 uppercase font-bold mb-1">Trade / Job Type</p>
                        <p className="text-sm font-semibold text-gray-700 bg-gray-50 p-2 rounded-lg border border-gray-100">
                            {item.trade}
                        </p>
                    </div>

                    <div className="flex gap-3">
                        <button onClick={() => openEditModal(item)} className="flex-1 bg-blue-50 text-blue-600 py-2.5 rounded-xl font-bold text-sm hover:bg-blue-100 transition flex items-center justify-center gap-2">
                           ✏️ Edit
                        </button>
                        <button onClick={() => handleDelete(item.id)} className="flex-1 bg-red-50 text-red-600 py-2.5 rounded-xl font-bold text-sm hover:bg-red-100 transition flex items-center justify-center gap-2">
                           🗑️ Delete
                        </button>
                    </div>
                </div>
            ))}
        </div>
        )}

      </div>

      {/* === Modern Modal Form === */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in duration-200">
                <div className="bg-[#0f172a] p-5 text-white flex justify-between items-center">
                    <div>
                        <p className="text-[10px] text-gray-400 uppercase font-bold tracking-widest">Database Action</p>
                        <h2 className="font-bold text-lg">{isEditMode ? "Update Details" : "New Entry"} ({formData.country})</h2>
                    </div>
                    <button onClick={() => setIsModalOpen(false)} className="bg-white/10 hover:bg-white/20 w-8 h-8 rounded-full flex items-center justify-center transition text-sm">✕</button>
                </div>
                
                <form onSubmit={handleSubmit} className="p-6 space-y-5 bg-gray-50">
                    <div>
                        <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Country Name</label>
                        <select name="country" required value={formData.country} onChange={handleInputChange} className="w-full px-4 py-3 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 bg-white transition cursor-pointer">
                            <option value="">Select Country</option>
                            {masterCountryList.map((c, i) => <option key={i} value={c}>{c}</option>)}
                        </select>
                    </div>
                    
                    {/* === আপডেট: ট্রেড ফিল্ডটি এখন ম্যানুয়াল টেক্সট ইনপুট === */}
                    <div>
                        <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Trade (Job Type)</label>
                        <input 
                            type="text" 
                            name="trade" 
                            required 
                            value={formData.trade} 
                            onChange={handleInputChange} 
                            className="w-full px-4 py-3 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 bg-white transition"
                            placeholder="e.g. General Construction Worker"
                        />
                    </div>
                    
                    <div>
                        <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Rate (BDT)</label>
                        <div className="relative">
                            <span className="absolute left-4 top-3.5 text-gray-400 font-bold">৳</span>
                            <input type="text" name="rate" required value={formData.rate} onChange={handleInputChange} className="w-full pl-8 pr-4 py-3 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 bg-white transition font-mono" placeholder="e.g. 450,000" />
                        </div>
                    </div>

                    <button type="submit" className="w-full bg-blue-600 text-white py-4 rounded-xl font-bold hover:bg-blue-700 transition shadow-lg active:scale-95 transform uppercase tracking-wide text-sm">
                        {isEditMode ? "Save Changes" : "Add to Database"}
                    </button>
                </form>
            </div>
        </div>
      )}
    </div>
  );
}