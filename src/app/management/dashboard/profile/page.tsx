"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";

export default function ProfilePage() {
  const router = useRouter();
  
  // === স্টেটস ===
  const [user, setUser] = useState<any>(null);
  const [formData, setFormData] = useState({ name: "", phone: "" });
  const [profilePic, setProfilePic] = useState<string | null>(null);

  // === ১. ডাটা লোড ও অথেনটিকেশন ===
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

  // === ২. ইনপুট হ্যান্ডলার ===
  const handleInputChange = (e: any) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  // === ৩. ছবি আপলোড হ্যান্ডলার ===
  const handleFileChange = (e: any) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => setProfilePic(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  // === ৪. প্রোফাইল আপডেট হ্যান্ডলার ===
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
    <div className="min-h-screen bg-gray-50 flex flex-col items-center py-10 px-4 font-sans">
      
      {/* ব্রেডক্রাম্ব / হেডার */}
      <div className="w-full max-w-3xl mb-6 flex items-center justify-between">
         <div>
            <p className="text-xs text-gray-500 font-bold uppercase tracking-widest">Dashboard / Settings</p>
            <h1 className="text-2xl font-bold text-gray-800">Account Profile</h1>
         </div>
      </div>

      {/* মেইন কার্ড */}
      <div className="w-full max-w-3xl bg-white rounded-3xl shadow-xl overflow-hidden border border-gray-100">
        
        {/* ব্যানার সেকশন */}
        <div className="h-32 bg-gradient-to-r from-blue-600 to-indigo-600 relative"></div>

        <div className="px-8 pb-8">
            <form onSubmit={handleUpdate}>
                
                {/* প্রোফাইল ছবি ও নাম */}
                <div className="relative flex flex-col md:flex-row items-center md:items-end -mt-12 mb-8 gap-4">
                    <div className="relative group">
                        <div className="w-32 h-32 rounded-full border-4 border-white shadow-lg overflow-hidden bg-gray-200">
                            <img 
                                src={profilePic || `https://ui-avatars.com/api/?name=${user.name}&background=0091ff&color=fff`} 
                                alt="Profile" 
                                className="w-full h-full object-cover"
                            />
                        </div>
                        {/* ক্যামেরা আইকন (হোভার এফেক্ট) */}
                        <label className="absolute bottom-0 right-0 bg-blue-600 text-white p-2 rounded-full cursor-pointer shadow-md hover:bg-blue-700 transition transform hover:scale-105 border-2 border-white">
                            📷
                            <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                        </label>
                    </div>
                    
                    <div className="text-center md:text-left mb-2">
                        <h2 className="text-2xl font-bold text-gray-800">{formData.name || "User Name"}</h2>
                        <p className="text-sm text-gray-500 font-medium">Manage your personal details</p>
                    </div>
                </div>

                {/* ইনপুট গ্রিড */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                    
                    {/* এডিটেবল সেকশন */}
                    <div className="space-y-4">
                        <div>
                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1 ml-1">Full Name</label>
                            <div className="relative">
                                <span className="absolute left-3 top-3 text-gray-400">👤</span>
                                <input 
                                    type="text" 
                                    name="name" 
                                    value={formData.name} 
                                    onChange={handleInputChange} 
                                    required 
                                    className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition bg-white" 
                                    placeholder="Enter your name"
                                />
                            </div>
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-gray-500 uppercase mb-1 ml-1">Phone Number</label>
                            <div className="relative">
                                <span className="absolute left-3 top-3 text-gray-400">📞</span>
                                <input 
                                    type="tel" 
                                    name="phone" 
                                    value={formData.phone} 
                                    onChange={handleInputChange} 
                                    className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition bg-white" 
                                    placeholder="01xxxxxxxxx" 
                                />
                            </div>
                        </div>
                    </div>

                    {/* রিড-অনলি সেকশন */}
                    <div className="bg-gray-50 p-6 rounded-2xl border border-gray-100 space-y-4">
                        <h3 className="text-sm font-bold text-gray-800 border-b pb-2 mb-2">Account Info (Read Only)</h3>
                        <div className="flex justify-between items-center">
                            <div>
                                <p className="text-xs text-gray-400 uppercase font-bold">Username</p>
                                <p className="font-mono text-gray-700 font-bold text-sm tracking-wide">{user.username}</p>
                            </div>
                            <span className="text-xl">🔒</span>
                        </div>
                        <div className="flex justify-between items-center">
                            <div>
                                <p className="text-xs text-gray-400 uppercase font-bold">Access Role</p>
                                <span className={`inline-block mt-1 px-3 py-1 rounded-full text-xs font-bold ${user.role === 'Admin' ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'}`}>
                                    {user.role}
                                </span>
                            </div>
                            <span className="text-xl">🛡️</span>
                        </div>
                    </div>
                </div>

                {/* অ্যাকশন বাটন */}
                <div className="flex justify-end pt-4 border-t">
                    <button 
                        type="submit" 
                        className="w-full md:w-auto bg-blue-600 text-white px-8 py-3 rounded-xl font-bold shadow-lg hover:bg-blue-700 hover:shadow-xl transition transform active:scale-95 flex items-center justify-center gap-2"
                    >
                        <span>💾</span> Save Changes
                    </button>
                </div>

            </form>
        </div>
      </div>
    </div>
  );
}