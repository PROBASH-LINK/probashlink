"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase"; // Supabase কানেকশন

export default function StaffListPage() {
  
  const masterDepartments = [
    "Management", "Administration", "Visa Processing", "Marketing", 
    "HR & Accounts", "IT & Technical", "Support", "Operations"
  ].sort(); 

  const [staffList, setStaffList] = useState<any[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  
  const [formData, setFormData] = useState({
    name: "", department: "", phone: "", username: "", password: "", role: "Staff"
  });

  // === ১. ডাটাবেস থেকে স্টাফ লিস্ট আনা ===
  const fetchStaff = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('staff_list')
      .select('*')
      .order('id', { ascending: true });

    if (error) {
      console.error("Error fetching staff:", error);
    } else {
      setStaffList(data || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchStaff();
  }, []);

  const handleInputChange = (e: any) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
  };

  // === ২. নতুন স্টাফ সেভ করা (Database) ===
  const handleSubmit = async (e: any) => {
    e.preventDefault();

    const { data, error } = await supabase
      .from('staff_list')
      .insert([formData])
      .select();

    if (error) {
      alert("Error: " + error.message);
    } else {
      alert("New Staff Member Created Successfully!");
      fetchStaff(); // টেবিল রিফ্রেশ
      setIsModalOpen(false);
      setFormData({ name: "", department: "", phone: "", username: "", password: "", role: "Staff" });
    }
  };

  // === ৩. স্টাফ ডিলিট করা (Database) ===
  const handleDelete = async (id: number) => {
    if (confirm("Are you sure? This staff member will be permanently removed.")) {
      const { error } = await supabase
        .from('staff_list')
        .delete()
        .eq('id', id);

      if (error) {
        alert("Error deleting staff: " + error.message);
      } else {
        fetchStaff();
      }
    }
  };

  return (
    <div className="w-full flex flex-col min-h-screen">
      <div className="mb-6 flex justify-between items-center">
        <h1 className="text-xl font-bold text-gray-800">Staff List & Access Control</h1>
        <button onClick={() => setIsModalOpen(true)} className="bg-blue-600 text-white px-4 py-2 rounded text-sm font-bold hover:bg-blue-700 shadow-md">
            + Add New Staff
        </button>
      </div>

      <div className="bg-white rounded-lg shadow border overflow-x-auto">
        {loading ? (
            <div className="p-10 text-center text-gray-500 animate-pulse">Loading Staff Data...</div>
        ) : (
            <table className="w-full text-left text-sm text-gray-600">
                <thead className="bg-gray-100 text-gray-800 font-bold uppercase text-xs">
                    <tr>
                        <th className="px-6 py-3">Name</th>
                        <th className="px-6 py-3">Department</th>
                        <th className="px-6 py-3">Username</th>
                        <th className="px-6 py-3">Role</th>
                        <th className="px-6 py-3 text-center">Action</th>
                    </tr>
                </thead>
                <tbody>
                    {staffList.map((staff, index) => (
                        <tr key={index} className="border-b hover:bg-gray-50">
                            <td className="px-6 py-3 font-bold text-gray-800">{staff.name}</td>
                            <td className="px-6 py-3">{staff.department}</td>
                            <td className="px-6 py-3 text-blue-600 font-mono font-bold">{staff.username}</td>
                            <td className="px-6 py-3">
                                <span className={`px-2 py-1 rounded text-[10px] font-bold ${
                                    staff.role === 'Admin' ? 'bg-purple-100 text-purple-700' :
                                    staff.role === 'HR' ? 'bg-orange-100 text-orange-700' : 
                                    'bg-gray-100 text-gray-700'
                                }`}>
                                    {staff.role}
                                </span>
                            </td>
                            <td className="px-6 py-3 text-center">
                                <button onClick={() => handleDelete(staff.id)} className="text-red-500 hover:text-red-700 transition scale-110">🗑️</button>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        )}
      </div>

      {/* === Modal Form === */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="bg-white w-full max-w-lg rounded-xl shadow-2xl overflow-hidden">
                <div className="bg-blue-600 p-4 text-white flex justify-between items-center">
                    <h2 className="font-bold uppercase tracking-wide">Register New Staff</h2>
                    <button onClick={() => setIsModalOpen(false)} className="hover:text-red-200 font-bold">✕</button>
                </div>
                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    <div>
                        <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Full Name</label>
                        <input required name="name" value={formData.name} onChange={handleInputChange} type="text" className="w-full px-3 py-2 border rounded outline-none focus:ring-2 focus:ring-blue-500" placeholder="Staff Full Name" />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Mobile</label>
                            <input required name="phone" value={formData.phone} onChange={handleInputChange} type="text" className="w-full px-3 py-2 border rounded outline-none focus:ring-2 focus:ring-blue-500" placeholder="01xxxxxxxxx" />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Department</label>
                            <select name="department" value={formData.department} onChange={handleInputChange} className="w-full px-3 py-2 border rounded bg-white outline-none focus:ring-2 focus:ring-blue-500">
                                <option value="">Select Dept.</option>
                                {masterDepartments.map((d, i) => <option key={i} value={d}>{d}</option>)}
                            </select>
                        </div>
                    </div>
                    
                    <div className="bg-blue-50 p-4 rounded-xl border border-blue-100">
                        <p className="text-xs font-bold text-blue-800 mb-3 uppercase tracking-wider">Login Access Configuration</p>
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-xs font-bold text-gray-500 mb-1 uppercase">Username</label>
                                <input required name="username" value={formData.username} onChange={handleInputChange} type="text" className="w-full px-3 py-2 border rounded bg-white outline-none focus:ring-2 focus:ring-blue-500" placeholder="Unique ID" />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-gray-500 mb-1 uppercase">Password</label>
                                <input required name="password" value={formData.password} onChange={handleInputChange} type="text" className="w-full px-3 py-2 border rounded bg-white outline-none focus:ring-2 focus:ring-blue-500" placeholder="********" />
                            </div>
                        </div>
                        <div className="mt-4">
                             <label className="block text-xs font-bold text-gray-500 mb-1 uppercase">Role (Permission Level)</label>
                             <select name="role" value={formData.role} onChange={handleInputChange} className="w-full px-3 py-2 border rounded bg-white outline-none focus:ring-2 focus:ring-blue-500">
                                <option value="Staff">Staff (View own data only)</option>
                                <option value="HR">HR (View/Edit all, No Delete)</option>
                                <option value="Admin">Admin (Full Access Control)</option>
                             </select>
                        </div>
                    </div>

                    <button type="submit" className="w-full bg-blue-600 text-white py-3 rounded-lg font-bold hover:bg-blue-700 transition shadow-lg active:scale-95 transform">
                        Create Database Account
                    </button>
                </form>
            </div>
        </div>
      )}
    </div>
  );
}