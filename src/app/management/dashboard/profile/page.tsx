"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase"; 

export default function ProfilePage() {
  const router = useRouter();
  
  // === স্টেটস ===
  const [user, setUser] = useState<any>(null);
  
  // প্রোফাইল ডাটা স্টেট
  const [formData, setFormData] = useState({ name: "", phone: "" });
  const [profilePic, setProfilePic] = useState<string | null>(null);

  // === NEW: Digital Assets State ===
  const [signatureUrl, setSignatureUrl] = useState<string | null>(null);
  const [sealUrl, setSealUrl] = useState<string | null>(null);

  // পাসওয়ার্ড স্টেট
  const [passData, setPassData] = useState({ current: "", new: "", confirm: "" });
  const [showPasswordSection, setShowPasswordSection] = useState(false); // টগল স্টেট

  // লোডিং স্টেটস
  const [loading, setLoading] = useState(true);
  const[saving, setSaving] = useState(false);

  // === ১. ডাটা ফেচিং ===
  useEffect(() => {
    const fetchUserData = async () => {
      const sessionData = localStorage.getItem("currentUser");
      if (!sessionData) {
        router.push("/management/login");
        return;
      }
      
      const parsedSession = JSON.parse(sessionData);

      const { data, error } = await supabase
        .from('staff_list')
        .select('*')
        .eq('username', parsedSession.username)
        .single();

      if (error) {
        console.error("Error fetching profile:", error);
        setUser(parsedSession);
        setFormData({ name: parsedSession.name, phone: parsedSession.phone || "" });
        setProfilePic(parsedSession.image || null);
        setSignatureUrl(parsedSession.signature_url || null); // Load Signature
        setSealUrl(parsedSession.seal_url || null); // Load Seal
      } else {
        setUser(data);
        setFormData({ name: data.name, phone: data.phone || "" });
        setProfilePic(data.image || null);
        setSignatureUrl(data.signature_url || null); // Load Signature
        setSealUrl(data.seal_url || null); // Load Seal
      }
      
      setLoading(false);
    };

    fetchUserData();
  }, [router]);

  // === ২. ইনপুট হ্যান্ডলার ===
  const handleInputChange = (e: any) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handlePassChange = (e: any) => {
    setPassData({ ...passData,[e.target.name]: e.target.value });
  };

  // === ৩. ছবি আপলোড হ্যান্ডলার ===
  const handleFileChange = (e: any) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 1024 * 1024) { // 1MB Limit
        alert("Image size must be less than 1MB");
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => setProfilePic(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  // === NEW: সিগনেচার ও সীল আপলোড হ্যান্ডলার ===
  const handleDigitalAssetChange = (e: any, type: 'signature' | 'seal') => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) { // 2MB Limit
        alert("Image size must be less than 2MB");
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
          if(type === 'signature') setSignatureUrl(reader.result as string);
          if(type === 'seal') setSealUrl(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  // === ৪. প্রোফাইল ও পাসওয়ার্ড আপডেট হ্যান্ডলার ===
  const handleUpdate = async (e: any) => {
    e.preventDefault();
    setSaving(true);

    let updates: any = {
      name: formData.name,
      phone: formData.phone,
      image: profilePic,
      signature_url: signatureUrl, // === NEW: Save Signature
      seal_url: sealUrl,           // === NEW: Save Seal
    };

    // --- পাসওয়ার্ড চেঞ্জ লজিক ---
    // যদি সেকশন ওপেন থাকে এবং ইউজার নতুন পাসওয়ার্ড দিয়ে থাকে
    if (showPasswordSection && passData.new) {
      if (!passData.current) {
        alert("⚠️ Please enter your current password.");
        setSaving(false); return;
      }
      if (passData.new !== passData.confirm) {
        alert("⚠️ Passwords do not match!");
        setSaving(false); return;
      }

      // ডাটাবেজ থেকে চেক করা
      const { data: dbUser, error: fetchError } = await supabase
        .from('staff_list')
        .select('password')
        .eq('username', user.username)
        .single();

      if (fetchError || !dbUser) {
        alert("System Error: Verify failed.");
        setSaving(false); return;
      }

      if (dbUser.password !== passData.current) {
        alert("❌ Current password incorrect!");
        setSaving(false); return;
      }

      updates.password = passData.new;
    }

    // ৫. ডাটাবেজ আপডেট
    const { error } = await supabase
      .from('staff_list')
      .update(updates)
      .eq('username', user.username);

    if (error) {
      alert("Failed: " + error.message);
      setSaving(false); return;
    }

    // ৬. সেশন আপডেট
    const updatedUserSession = { ...user, ...updates };
    localStorage.setItem("currentUser", JSON.stringify(updatedUserSession));

    setSaving(false);
    alert("✅ Profile Updated Successfully!");
    window.location.reload();
  };

  if (loading) {
    return <div className="h-screen flex justify-center items-center text-blue-600 font-bold animate-pulse">Loading Profile...</div>;
  }

  if (!user) return null;

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center py-6 px-3 md:py-10 md:px-4 font-sans">
      
      {/* হেডার */}
      <div className="w-full max-w-3xl mb-4 md:mb-6 flex items-center justify-between">
         <div>
            <p className="text-[10px] md:text-xs text-gray-500 font-bold uppercase tracking-widest">Dashboard</p>
            <h1 className="text-xl md:text-2xl font-bold text-gray-800">My Profile</h1>
         </div>
      </div>

      {/* মেইন কার্ড */}
      <div className="w-full max-w-3xl bg-white rounded-3xl shadow-xl overflow-hidden border border-gray-100 flex flex-col">
        
        {/* ব্যানার */}
        <div className="h-24 md:h-32 bg-gradient-to-r from-blue-600 to-indigo-600 relative"></div>

        <div className="px-5 pb-8 md:px-8">
            <form onSubmit={handleUpdate}>
                
                {/* প্রোফাইল ছবি সেকশন */}
                <div className="relative flex flex-col md:flex-row items-center md:items-end -mt-10 md:-mt-12 mb-6 gap-4">
                    <div className="relative group">
                        <div className="w-24 h-24 md:w-32 md:h-32 rounded-full border-4 border-white shadow-lg overflow-hidden bg-gray-200">
                            <img 
                                src={profilePic || `https://ui-avatars.com/api/?name=${user.name}&background=0091ff&color=fff`} 
                                alt="Profile" 
                                className="w-full h-full object-cover"
                            />
                        </div>
                        <label className="absolute bottom-0 right-0 bg-blue-600 text-white p-1.5 md:p-2 rounded-full cursor-pointer shadow-md hover:bg-blue-700 transition border-2 border-white">
                            <span className="text-xs md:text-sm">📷</span>
                            <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                        </label>
                    </div>
                    
                    <div className="text-center md:text-left">
                        <h2 className="text-xl md:text-2xl font-bold text-gray-800">{formData.name || "User Name"}</h2>
                        <span className={`inline-block px-3 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${user.role === 'Admin' ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'}`}>
                            {user.role}
                        </span>
                    </div>
                </div>

                {/* সাধারণ তথ্য (মোবাইলে স্ট্যাক হবে) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-6">
                    <div className="space-y-4">
                        <div className="bg-gray-50 p-3 rounded-xl border border-gray-100">
                            <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Full Name</label>
                            <input 
                                type="text" 
                                name="name" 
                                value={formData.name} 
                                onChange={handleInputChange} 
                                required 
                                className="w-full bg-transparent font-bold text-gray-700 outline-none text-sm" 
                            />
                        </div>
                        <div className="bg-gray-50 p-3 rounded-xl border border-gray-100">
                            <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Phone Number</label>
                            <input 
                                type="tel" 
                                name="phone" 
                                value={formData.phone} 
                                onChange={handleInputChange} 
                                className="w-full bg-transparent font-bold text-gray-700 outline-none text-sm" 
                                placeholder="Add phone number"
                            />
                        </div>
                        <div className="bg-gray-50 p-3 rounded-xl border border-gray-100 opacity-70">
                            <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Username (Locked)</label>
                            <p className="font-mono text-gray-500 font-bold text-sm">{user.username}</p>
                        </div>
                    </div>

                    {/* Security Toggle Section */}
                    <div className="flex flex-col justify-end">
                        <div className="bg-white border border-dashed border-gray-300 rounded-xl p-4">
                            <div className="flex justify-between items-center">
                                <div>
                                    <h3 className="text-sm font-bold text-gray-800">Security</h3>
                                    <p className="text-[10px] text-gray-500">Update your password</p>
                                </div>
                                <button 
                                    type="button"
                                    onClick={() => setShowPasswordSection(!showPasswordSection)}
                                    className={`px-4 py-2 rounded-lg text-xs font-bold transition ${showPasswordSection ? 'bg-red-50 text-red-600' : 'bg-gray-800 text-white shadow-lg'}`}
                                >
                                    {showPasswordSection ? "Close ✕" : "Change Password"}
                                </button>
                            </div>

                            {/* Collapsible Password Form */}
                            {showPasswordSection && (
                                <div className="mt-4 space-y-3 pt-3 border-t border-dashed animate-in fade-in slide-in-from-top-2">
                                    <div>
                                        <input 
                                            type="password" 
                                            name="current" 
                                            value={passData.current} 
                                            onChange={handlePassChange} 
                                            placeholder="Current Password"
                                            className="w-full px-3 py-2 bg-gray-50 border rounded-lg text-sm outline-none focus:ring-1 focus:ring-blue-500" 
                                        />
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                        <input 
                                            type="password" 
                                            name="new" 
                                            value={passData.new} 
                                            onChange={handlePassChange} 
                                            placeholder="New Pass"
                                            className="w-full px-3 py-2 bg-gray-50 border rounded-lg text-sm outline-none focus:ring-1 focus:ring-blue-500" 
                                        />
                                        <input 
                                            type="password" 
                                            name="confirm" 
                                            value={passData.confirm} 
                                            onChange={handlePassChange} 
                                            placeholder="Confirm"
                                            className="w-full px-3 py-2 bg-gray-50 border rounded-lg text-sm outline-none focus:ring-1 focus:ring-blue-500" 
                                        />
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* === NEW: Digital Assets Section (Signature & Seal) === */}
                <div className="pt-6 mt-2 border-t border-gray-100 mb-8">
                    <h3 className="text-sm font-bold text-gray-800 mb-4">Digital Assets (For Automated Ledger Stamping)</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        
                        {/* Signature Upload */}
                        <div className="bg-gray-50 border border-dashed border-gray-300 rounded-xl p-4 text-center hover:bg-gray-100 transition relative group">
                            <h4 className="text-[10px] font-bold text-gray-400 uppercase mb-2">Digital Signature</h4>
                            <div className="h-16 flex items-center justify-center">
                                {signatureUrl ? (
                                    <img src={signatureUrl} alt="Signature" className="h-full object-contain mix-blend-multiply" />
                                ) : (
                                    <span className="text-2xl opacity-50">✍️</span>
                                )}
                            </div>
                            <input type="file" accept="image/*" onChange={(e) => handleDigitalAssetChange(e, 'signature')} className="absolute inset-0 opacity-0 cursor-pointer" />
                            <p className="text-[10px] text-blue-600 font-bold mt-2 group-hover:underline">Click to upload transparent PNG</p>
                        </div>

                        {/* Seal Upload (Admin Only) */}
                        {user.role === 'Admin' && (
                            <div className="bg-gray-50 border border-dashed border-gray-300 rounded-xl p-4 text-center hover:bg-gray-100 transition relative group">
                                <h4 className="text-[10px] font-bold text-gray-400 uppercase mb-2">Office Seal</h4>
                                <div className="h-16 flex items-center justify-center">
                                    {sealUrl ? (
                                        <img src={sealUrl} alt="Seal" className="h-full object-contain mix-blend-multiply" />
                                    ) : (
                                        <span className="text-2xl opacity-50">🏢</span>
                                    )}
                                </div>
                                <input type="file" accept="image/*" onChange={(e) => handleDigitalAssetChange(e, 'seal')} className="absolute inset-0 opacity-0 cursor-pointer" />
                                <p className="text-[10px] text-blue-600 font-bold mt-2 group-hover:underline">Click to upload office seal</p>
                            </div>
                        )}
                    </div>
                </div>
                {/* === END NEW SECTION === */}

                {/* সাবমিট বাটন */}
                <button 
                    type="submit" 
                    disabled={saving}
                    className={`w-full bg-blue-600 text-white py-3.5 rounded-xl font-bold shadow-lg shadow-blue-200 flex items-center justify-center gap-2 transition transform active:scale-95 ${saving ? 'opacity-70 cursor-not-allowed' : 'hover:bg-blue-700'}`}
                >
                    {saving ? (
                        <><span>🔄</span> Saving...</>
                    ) : (
                        <><span>💾</span> Save All Changes</>
                    )}
                </button>

            </form>
        </div>
      </div>
    </div>
  );
}