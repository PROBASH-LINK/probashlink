"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase"; // ডাটাবেস কানেকশন ইম্পোর্ট

export default function WorkCategoriesPage() {
  
  // === ১. মাস্টার ডাটা (আগের মতোই আছে) ===
  const masterCountryList = [
    "Saudi Arabia", "Dubai (UAE)", "Qatar", "Oman", "Kuwait", "Bahrain",
    "Malaysia", "Singapore", "South Korea", "Maldives", "Brunei",
    "Italy", "Romania", "Poland"
  ];

  const masterTradeList = [
    "Food Delivery Bike", "Food Delivery Car", "Indoor Cleaner", "Hospital Cleaner", 
    "Petrol Pump Attendant", "Construction Worker", "Factory Worker", "Restaurant Crew", 
    "Coffee Shop Barista", "Barber", "Tailor", "Residential Hotel Staff", 
    "Warehouse Worker", "Free Visa (Amil Idia)", "House Driver", "Masjid Cleaner", 
    "Electrician", "Plumber", "AC Technician", "Mason (Rajmistri)", "Welder", 
    "Security Guard", "Airport Loader", "Shopping Mall Sales", "Taxi Driver", 
    "Car Wash", "Packing Helper", "Limo Car Driver", "Heavy Truck Driver", 
    "Office Boy", "Chef / Cook", "Scaffolder", "Steel Fixer", "Supermarket Helper", 
    "Fish Cutter", "Date Farm Worker", "Shuttering Carpenter", "Gypsum Carpenter", 
    "Oil Field Labor", "Heavy Equipment Op", "Bakery Chef", "Gardener", "Laundry Man", 
    "Aluminum Factory", "Pipe Fitter", "Furniture Carpenter", "Glove Factory", 
    "Plantation (Palm Oil)", "Electronics Factory", "Resort Cleaner", "Cargo Loader", 
    "Shipyard Welder", "Marine Fitter", "General Supervisor", "Manufacturing (EPS)", 
    "Agriculture / Farming", "Fishery / Fishing", "Plastic Factory", "Resort Room Boy", 
    "Dhoni (Boat) Crew", "Maintenance Staff", "Beach Cleaner", "Oil Field Rigger", 
    "Meat Processing", "Fish Factory", "Forklift Operator"
  ].sort();

  // === ২. স্টেটস (States) ===
  const [categories, setCategories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [currentEditId, setCurrentEditId] = useState<number | null>(null);
  
  const [formData, setFormData] = useState({
    country: "",
    trade: "",
    rate: ""
  });

  // === ৩. ডাটাবেস থেকে ডাটা নিয়ে আসার ফাংশন ===
  const fetchCategories = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('work_categories')
      .select('*')
      .order('id', { ascending: true });

    if (!error) {
      setCategories(data || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchCategories();
  }, []);

  // ইনপুট হ্যান্ডলার
  const handleInputChange = (e: any) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
  };

  // ADD মডাল ওপেন
  const openAddModal = () => {
    setFormData({ country: "", trade: "", rate: "" });
    setIsEditMode(false);
    setCurrentEditId(null);
    setIsModalOpen(true);
  };

  // EDIT মডাল ওপেন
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

  // === ৪. সাবমিট হ্যান্ডলার (Database Add & Update) ===
  const handleSubmit = async (e: any) => {
    e.preventDefault();

    if (isEditMode && currentEditId !== null) {
        // --- আপডেট লজিক ---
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
        // --- নতুন অ্যাড লজিক ---
        const { error } = await supabase
          .from('work_categories')
          .insert([formData]);

        if (error) alert("Failed to add: " + error.message);
        else alert("New Category Added Successfully!");
    }

    fetchCategories(); // ডাটা রিফ্রেশ
    setIsModalOpen(false);
  };

  // === ৫. ডিলিট হ্যান্ডলার (Database Delete) ===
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

  return (
    <div className="w-full flex flex-col min-h-screen">
      
      <div className="mb-6">
        <p className="text-gray-500 text-xs mb-1">Dashboard / System / Work Categories</p>
        <h1 className="text-xl font-bold text-gray-800">Work Categories List</h1>
      </div>

      <div className="bg-white p-4 rounded-t-lg shadow-sm border border-gray-200 border-b-0 flex justify-end items-center gap-2">
        <button 
            onClick={openAddModal} 
            className="bg-blue-600 text-white px-4 py-2 rounded text-sm font-bold hover:bg-blue-700 transition"
        >
            + Add New Category
        </button>
        <div className="relative">
            <input 
                type="text" 
                placeholder="Search category ..." 
                className="border border-gray-300 rounded-l px-3 py-2 text-sm focus:outline-none focus:border-blue-500 w-64"
            />
            <button className="bg-blue-600 text-white px-3 py-2 rounded-r absolute right-0 top-0 h-full hover:bg-blue-700">
                🔍
            </button>
        </div>
      </div>

      <div className="bg-white rounded-b-lg shadow-sm border border-gray-200 overflow-x-auto pb-20">
        {loading ? (
            <div className="p-10 text-center text-gray-400">Loading Categories...</div>
        ) : (
            <table className="w-full text-left text-sm text-gray-600 whitespace-nowrap">
                <thead className="bg-gray-50 text-gray-800 font-semibold border-b border-gray-200 uppercase text-xs">
                    <tr>
                        <th className="px-6 py-3 border-r w-16 text-center">SL</th>
                        <th className="px-6 py-3 border-r">Country Name</th>
                        <th className="px-6 py-3 border-r">Trade (Job Type)</th>
                        <th className="px-6 py-3 border-r text-right">Rate (BDT)</th>
                        <th className="px-6 py-3 text-center">Action</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                    {categories.map((item, index) => (
                        <tr key={item.id} className="hover:bg-blue-50 transition duration-150">
                            <td className="px-6 py-3 border-r border-gray-100 text-center font-bold text-gray-500">{index + 1}</td>
                            <td className="px-6 py-3 border-r border-gray-100 font-medium text-gray-800 flex items-center gap-2">
                                <span className="text-lg">🌍</span> {item.country}
                            </td>
                            <td className="px-6 py-3 border-r border-gray-100">
                                <span className="bg-gray-100 text-gray-700 px-3 py-1 rounded-full text-xs font-semibold border border-gray-200">
                                    {item.trade}
                                </span>
                            </td>
                            <td className="px-6 py-3 border-r border-gray-100 text-right font-mono font-bold text-gray-700">
                                {item.rate}
                            </td>
                            <td className="px-6 py-3 text-center flex justify-center gap-2">
                                <button onClick={() => openEditModal(item)} className="text-blue-500 hover:bg-blue-100 p-2 rounded transition">✏️</button>
                                <button onClick={() => handleDelete(item.id)} className="text-red-500 hover:bg-red-100 p-2 rounded transition">🗑️</button>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        )}
      </div>

      <div className="mt-4 bg-gray-100 py-3 px-4 rounded text-xs font-bold text-gray-600 flex justify-between">
        <span>Total Categories: {categories.length}</span>
        <span>Connected to Cloud Database</span>
      </div>

      {/* === MODAL POPUP FORM === */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white w-full max-w-md rounded-xl shadow-2xl relative overflow-hidden">
                <div className="bg-blue-600 p-4 flex justify-between items-center text-white">
                    <h2 className="text-lg font-bold">{isEditMode ? "Update Category" : "Add New Category"}</h2>
                    <button onClick={() => setIsModalOpen(false)} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-blue-700 transition">✕</button>
                </div>
                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    <div>
                        <label className="block text-sm font-bold text-gray-700 mb-1">Country Name</label>
                        <select name="country" required value={formData.country} onChange={handleInputChange} className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm bg-white">
                            <option value="">Select Country</option>
                            {masterCountryList.map((c, i) => <option key={i} value={c}>{c}</option>)}
                        </select>
                    </div>
                    <div>
                        <label className="block text-sm font-bold text-gray-700 mb-1">Trade (Job Type)</label>
                        <select name="trade" required value={formData.trade} onChange={handleInputChange} className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm bg-white">
                            <option value="">Select Trade/Job</option>
                            {masterTradeList.map((t, i) => <option key={i} value={t}>{t}</option>)}
                        </select>
                    </div>
                    <div>
                        <label className="block text-sm font-bold text-gray-700 mb-1">Rate (BDT)</label>
                        <input type="text" name="rate" required value={formData.rate} onChange={handleInputChange} className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm" placeholder="e.g. 450,000" />
                    </div>
                    <div className="flex gap-3 pt-4">
                        <button type="button" onClick={() => setIsModalOpen(false)} className="flex-1 bg-gray-100 text-gray-700 py-2 rounded-lg font-bold">Cancel</button>
                        <button type="submit" className="flex-1 bg-blue-600 text-white py-2 rounded-lg font-bold hover:bg-blue-700 shadow-md">
                            {isEditMode ? "Update Changes" : "Save to Database"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
      )}
    </div>
  );
}