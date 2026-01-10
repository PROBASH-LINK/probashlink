"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [formData, setFormData] = useState({ name: "", phone: "" });
  const [profilePic, setProfilePic] = useState<string | null>(null);

  useEffect(() => {
    const storedUser = localStorage.getItem("currentUser");
    if (storedUser) {
      const parsedUser = JSON.parse(storedUser);
      setUser(parsedUser);
      setFormData({ name: parsedUser.name, phone: parsedUser.phone || "" });
      setProfilePic(parsedUser.image || null);
    } else {
        router.push("/management/login");
    }
  }, [router]);

  const handleInputChange = (e: any) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleFileChange = (e: any) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => setProfilePic(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  const handleUpdate = (e: any) => {
    e.preventDefault();
    const updatedUser = { ...user, ...formData, image: profilePic };
    
    // ১. কারেন্ট সেশন আপডেট
    localStorage.setItem("currentUser", JSON.stringify(updatedUser));
    setUser(updatedUser);

    // ২. স্টাফ লিস্ট আপডেট (যাতে পার্মানেন্টলি সেভ থাকে)
    const staffList = JSON.parse(localStorage.getItem("staffList") || "[]");
    const newStaffList = staffList.map((s: any) => 
        s.username === user.username ? { ...s, ...formData, image: profilePic } : s
    );
    localStorage.setItem("staffList", JSON.stringify(newStaffList));

    alert("Profile Updated Successfully!");
    window.location.reload(); // রিফ্রেশ দিলে হেডারে ছবি আপডেট হবে
  };

  if (!user) return null;

  return (
    <div className="max-w-2xl mx-auto mt-10 bg-white p-8 rounded-2xl shadow-lg border border-gray-100">
      <h1 className="text-2xl font-bold text-gray-800 mb-6 border-b pb-4">My Profile</h1>
      
      <form onSubmit={handleUpdate} className="space-y-6">
        
        {/* ছবি আপলোড */}
        <div className="flex flex-col items-center mb-6">
            <div className="w-28 h-28 rounded-full overflow-hidden border-4 border-blue-100 mb-4 shadow-md">
                <img 
                    src={profilePic || `https://ui-avatars.com/api/?name=${user.name}&background=0091ff&color=fff`} 
                    alt="Profile" 
                    className="w-full h-full object-cover"
                />
            </div>
            <label className="cursor-pointer bg-gray-100 px-4 py-2 rounded-lg text-sm font-bold text-gray-600 hover:bg-gray-200 transition">
                Change Photo
                <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
            </label>
        </div>

        {/* ইনপুট ফিল্ডস */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">Full Name</label>
                <input type="text" name="name" value={formData.name} onChange={handleInputChange} required className="w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" />
            </div>
            <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">Phone Number</label>
                <input type="tel" name="phone" value={formData.phone} onChange={handleInputChange} className="w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" placeholder="01xxxxxxxxx" />
            </div>
        </div>

        {/* Readonly Fields */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-gray-50 p-4 rounded-xl border border-gray-200">
            <div>
                <p className="text-xs font-bold text-gray-400 uppercase">Username</p>
                <p className="font-mono text-gray-800 font-bold">{user.username}</p>
            </div>
            <div>
                <p className="text-xs font-bold text-gray-400 uppercase">Role</p>
                <span className="bg-blue-100 text-blue-700 px-2 py-1 rounded text-xs font-bold">{user.role}</span>
            </div>
        </div>

        <button type="submit" className="w-full bg-blue-600 text-white py-3 rounded-xl font-bold hover:bg-blue-700 transition shadow-lg">
            Save Changes
        </button>
      </form>
    </div>
  );
}