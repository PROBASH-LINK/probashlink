"use client";

import { useState, useEffect } from "react";

export default function StaffListPage() {
  
  const masterDepartments = [
    "Management", "Administration", "Visa Processing", "Marketing", 
    "HR & Accounts", "IT & Technical", "Support", "Operations"
  ].sort(); 

  const [staffList, setStaffList] = useState<any[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  
  const [formData, setFormData] = useState({
    name: "",
    department: "",
    phone: "",
    username: "",
    password: "",
    role: "Staff"
  });

  useEffect(() => {
    const storedData = localStorage.getItem("staffList");
    if (storedData) {
      setStaffList(JSON.parse(storedData));
    } else {
        const defaultAdmin = [{ 
            id: 1, name: "Super Admin", department: "Management", phone: "01700000000", 
            username: "admin", password: "123", role: "Admin" 
        }];
        setStaffList(defaultAdmin);
        localStorage.setItem("staffList", JSON.stringify(defaultAdmin));
    }
  }, []);

  const handleInputChange = (e: any) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
  };

  const handleSubmit = (e: any) => {
    e.preventDefault();

    const isExist = staffList.some(s => s.username === formData.username);
    if(isExist) {
        alert("Username already exists! Please try another one.");
        return;
    }

    const newStaff = {
      id: Date.now(),
      ...formData
    };

    const updatedStaffList = [...staffList, newStaff];
    setStaffList(updatedStaffList);
    localStorage.setItem("staffList", JSON.stringify(updatedStaffList));

    setFormData({ name: "", department: "", phone: "", username: "", password: "", role: "Staff" });
    setIsModalOpen(false);
    alert("New Staff Created! Now they can login.");
  };

  const handleDelete = (id: number) => {
    if(confirm("Delete this staff? He/She won't be able to login anymore.")) {
        const updated = staffList.filter(item => item.id !== id);
        setStaffList(updated);
        localStorage.setItem("staffList", JSON.stringify(updated));
    }
  };

  return (
    <div className="w-full flex flex-col min-h-screen">
      <div className="mb-6 flex justify-between items-center">
        <h1 className="text-xl font-bold text-gray-800">Staff List & Access Control</h1>
        <button onClick={() => setIsModalOpen(true)} className="bg-blue-600 text-white px-4 py-2 rounded text-sm font-bold hover:bg-blue-700">
            + Add New Staff
        </button>
      </div>

      <div className="bg-white rounded-lg shadow border overflow-x-auto">
        <table className="w-full text-left text-sm text-gray-600">
            <thead className="bg-gray-100 text-gray-800 font-bold uppercase text-xs">
                <tr>
                    <th className="px-6 py-3">Name</th>
                    <th className="px-6 py-3">Department</th>
                    <th className="px-6 py-3">Username</th>
                    <th className="px-6 py-3">Password</th>
                    <th className="px-6 py-3">Role</th>
                    <th className="px-6 py-3 text-center">Action</th>
                </tr>
            </thead>
            <tbody>
                {staffList.map((staff, index) => (
                    <tr key={index} className="border-b hover:bg-gray-50">
                        <td className="px-6 py-3 font-bold">{staff.name}</td>
                        <td className="px-6 py-3">{staff.department}</td>
                        <td className="px-6 py-3 text-blue-600 font-mono">{staff.username}</td>
                        <td className="px-6 py-3 font-mono text-gray-400">******</td>
                        <td className="px-6 py-3">
                            <span className={`px-2 py-1 rounded text-xs font-bold ${
                                staff.role === 'Admin' ? 'bg-purple-100 text-purple-700' :
                                staff.role === 'HR' ? 'bg-orange-100 text-orange-700' : 
                                'bg-gray-100 text-gray-700'
                            }`}>
                                {staff.role}
                            </span>
                        </td>
                        <td className="px-6 py-3 text-center">
                            <button onClick={() => handleDelete(staff.id)} className="text-red-500 hover:text-red-700">🗑️</button>
                        </td>
                    </tr>
                ))}
            </tbody>
        </table>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="bg-white w-full max-w-lg rounded-xl shadow-2xl overflow-hidden">
                <div className="bg-blue-600 p-4 text-white flex justify-between">
                    <h2 className="font-bold">Register New Staff</h2>
                    <button onClick={() => setIsModalOpen(false)}>✕</button>
                </div>
                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    <div>
                        <label className="block text-xs font-bold mb-1">Full Name</label>
                        <input required name="name" value={formData.name} onChange={handleInputChange} type="text" className="w-full px-3 py-2 border rounded" placeholder="Staff Name" />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-bold mb-1">Mobile</label>
                            <input required name="phone" value={formData.phone} onChange={handleInputChange} type="text" className="w-full px-3 py-2 border rounded" />
                        </div>
                        <div>
                            <label className="block text-xs font-bold mb-1">Department</label>
                            <select name="department" value={formData.department} onChange={handleInputChange} className="w-full px-3 py-2 border rounded bg-white">
                                <option value="">Select</option>
                                {masterDepartments.map((d, i) => <option key={i} value={d}>{d}</option>)}
                            </select>
                        </div>
                    </div>
                    
                    <div className="bg-yellow-50 p-3 rounded border border-yellow-200">
                        <p className="text-xs font-bold text-yellow-800 mb-2">Login Credentials</p>
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-xs font-bold mb-1">Username</label>
                                <input required name="username" value={formData.username} onChange={handleInputChange} type="text" className="w-full px-3 py-2 border rounded" placeholder="Unique ID" />
                            </div>
                            <div>
                                <label className="block text-xs font-bold mb-1">Password</label>
                                <input required name="password" value={formData.password} onChange={handleInputChange} type="text" className="w-full px-3 py-2 border rounded" placeholder="********" />
                            </div>
                        </div>
                        <div className="mt-2">
                             <label className="block text-xs font-bold mb-1">Role (Permission)</label>
                             <select name="role" value={formData.role} onChange={handleInputChange} className="w-full px-3 py-2 border rounded bg-white">
                                <option value="Staff">Staff (Sees own data only)</option>
                                <option value="HR">HR (View/Edit all, No Delete)</option>
                                <option value="Admin">Admin (Full Access)</option>
                             </select>
                        </div>
                    </div>

                    <button type="submit" className="w-full bg-blue-600 text-white py-2 rounded font-bold hover:bg-blue-700">Create Account</button>
                </form>
            </div>
        </div>
      )}
    </div>
  );
}