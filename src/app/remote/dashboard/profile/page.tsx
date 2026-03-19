"use client";

import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import toast, { Toaster } from "react-hot-toast";
import { Loader2 } from "lucide-react";

export default function RemoteProfilePage() {
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const[saving, setSaving] = useState(false);

  // ফর্মের ডেটা স্টেট
  const [formData, setFormData] = useState({
    name: "",
    phone: "",
    password: "", // ব্ল্যাংক রাখলে চেঞ্জ হবে না
  });

  const fetchProfile = useCallback(async () => {
    setLoading(true);
    const session = localStorage.getItem("currentUser");
    
    if (session) {
        const user = JSON.parse(session);
        setCurrentUser(user);

        // ডাটাবেস থেকে ফ্রেশ ডাটা আনা
        const { data, error } = await supabase
            .from('staff_list')
            .select('*')
            .eq('username', user.username)
            .single();

        if (data && !error) {
            setFormData({
                name: data.name || "",
                phone: data.phone || "",
                password: "", // সিকিউরিটির জন্য পাসওয়ার্ড দেখানো হয় না, শুধু আপডেট করা যাবে
            });
        }
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchProfile();
  },[fetchProfile]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);

    try {
        const updateData: any = {
            name: formData.name,
            phone: formData.phone,
        };

        // যদি নতুন পাসওয়ার্ড দেয়, তবেই সেটি আপডেট হবে
        if (formData.password.trim() !== "") {
            updateData.password = formData.password;
        }

        // staff_list টেবিল আপডেট
        const { error } = await supabase
            .from('staff_list')
            .update(updateData)
            .eq('username', currentUser.username);

        if (error) throw error;

        // লোকাল স্টোরেজ আপডেট করা (যাতে হেডারে নাম চেঞ্জ হয়)
        const updatedSession = { ...currentUser, name: formData.name };
        localStorage.setItem("currentUser", JSON.stringify(updatedSession));
        setCurrentUser(updatedSession);

        toast.success("✅ Profile updated successfully!");
        
        // পাসওয়ার্ড ঘর আবার ব্ল্যাংক করে দেওয়া
        setFormData(prev => ({ ...prev, password: "" }));

        // পেজ রিলোড দিয়ে হেডার আপডেট করার জন্য
        setTimeout(() => {
            window.location.reload();
        }, 1500);

    } catch (err: any) {
        toast.error("Error updating profile: " + err.message);
    } finally {
        setSaving(false);
    }
  };

  return (
    <div className="w-full animate-in fade-in duration-500 pb-20 font-sans">
      <Toaster position="top-center" />

      {/* === পেজ হেডার === */}
      <div className="mb-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">DASHBOARD / SETTINGS</p>
            <h1 className="text-2xl font-black text-slate-800">
                My Profile
            </h1>
        </div>
      </div>

      {loading ? (
          <div className="flex items-center justify-center py-20">
              <Loader2 className="w-10 h-10 animate-spin text-blue-600" />
          </div>
      ) : (
          <div className="max-w-4xl mx-auto">
              {/* === Mobile Friendly Profile Card === */}
              <div className="bg-white rounded-[2rem] shadow-[0_10px_40px_rgba(0,0,0,0.04)] border border-slate-100 overflow-hidden flex flex-col md:flex-row">
                  
                  {/* Left Side: Avatar & Info (Purple/Blue Gradient) */}
                  <div className="w-full md:w-1/3 bg-gradient-to-br from-blue-600 to-indigo-700 p-10 text-center text-white flex flex-col items-center justify-center relative overflow-hidden">
                      <div className="absolute top-[-20%] right-[-20%] w-48 h-48 bg-white/10 rounded-full blur-3xl pointer-events-none"></div>
                      
                      <div className="w-28 h-28 bg-white/20 backdrop-blur-md rounded-full border-4 border-white/30 shadow-xl flex items-center justify-center text-5xl font-black uppercase tracking-widest mb-6 relative z-10">
                          {currentUser?.name ? currentUser.name.charAt(0) : "S"}
                      </div>
                      
                      <h2 className="text-2xl font-black mb-1 relative z-10">{currentUser?.name}</h2>
                      <p className="text-blue-200 text-xs font-bold uppercase tracking-widest relative z-10">Remote Partner</p>
                      
                      <div className="mt-8 bg-white/10 backdrop-blur-sm border border-white/20 rounded-xl p-4 w-full text-left relative z-10">
                          <p className="text-[10px] text-blue-200 font-bold uppercase tracking-widest mb-1">Username ID</p>
                          <p className="text-sm font-mono font-bold">{currentUser?.username}</p>
                      </div>
                  </div>

                  {/* Right Side: Edit Form */}
                  <div className="w-full md:w-2/3 p-8 md:p-12">
                      <div className="mb-8 border-b border-slate-100 pb-4">
                          <h3 className="text-lg font-black text-black">Edit Information</h3>
                          <p className="text-slate-500 text-sm font-medium mt-1">Update your personal details and security settings.</p>
                      </div>

                      <form onSubmit={handleSaveProfile} className="space-y-6">
                          
                          <div className="grid grid-cols-1 gap-6">
                              {/* Full Name */}
                              <div className="space-y-1.5 group">
                                  <label className="text-[10px] font-black text-black uppercase tracking-widest ml-1 transition-colors group-focus-within:text-blue-600">
                                      Full Name <span className="text-red-500">*</span>
                                  </label>
                                  <div className="relative">
                                      <span className="absolute left-5 top-1/2 -translate-y-1/2 text-lg opacity-40 grayscale">👤</span>
                                      <input 
                                          type="text" 
                                          name="name"
                                          required
                                          value={formData.name}
                                          onChange={handleInputChange}
                                          placeholder="e.g. Md. Rahim" 
                                          className="w-full pl-14 pr-6 py-4 bg-slate-50 border border-slate-200 rounded-2xl focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50 outline-none transition-all text-black font-bold text-sm md:text-base placeholder:text-slate-300"
                                      />
                                  </div>
                              </div>

                              {/* Phone Number */}
                              <div className="space-y-1.5 group">
                                  <label className="text-[10px] font-black text-black uppercase tracking-widest ml-1 transition-colors group-focus-within:text-blue-600">
                                      Mobile / WhatsApp Number <span className="text-red-500">*</span>
                                  </label>
                                  <div className="relative">
                                      <span className="absolute left-5 top-1/2 -translate-y-1/2 text-lg opacity-40 grayscale">📞</span>
                                      <input 
                                          type="tel" 
                                          name="phone"
                                          required
                                          value={formData.phone}
                                          onChange={handleInputChange}
                                          placeholder="017XXXXXXXX" 
                                          className="w-full pl-14 pr-6 py-4 bg-slate-50 border border-slate-200 rounded-2xl focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50 outline-none transition-all text-black font-bold font-mono tracking-wider text-sm md:text-base placeholder:text-slate-300 placeholder:font-sans placeholder:tracking-normal"
                                      />
                                  </div>
                              </div>

                              {/* Password Change */}
                              <div className="space-y-1.5 group mt-4">
                                  <label className="text-[10px] font-black text-black uppercase tracking-widest ml-1 transition-colors group-focus-within:text-red-500">
                                      New Password (Optional)
                                  </label>
                                  <div className="relative">
                                      <span className="absolute left-5 top-1/2 -translate-y-1/2 text-lg opacity-40 grayscale">🔒</span>
                                      <input 
                                          type="password" 
                                          name="password"
                                          value={formData.password}
                                          onChange={handleInputChange}
                                          placeholder="Leave blank to keep current password" 
                                          className="w-full pl-14 pr-6 py-4 bg-slate-50 border border-slate-200 rounded-2xl focus:border-red-400 focus:bg-white focus:ring-4 focus:ring-red-50 outline-none transition-all text-black font-bold text-sm md:text-base placeholder:text-slate-400 placeholder:font-medium"
                                      />
                                  </div>
                                  <p className="text-[10px] font-bold text-slate-400 ml-2 mt-1">Only fill this if you want to change your login password.</p>
                              </div>
                          </div>

                          <div className="pt-6 border-t border-slate-100 flex justify-end">
                              <button 
                                  type="submit" 
                                  disabled={saving}
                                  className="w-full md:w-auto bg-blue-600 text-white px-10 py-4 rounded-2xl font-black text-sm shadow-xl shadow-blue-200 hover:bg-blue-700 hover:shadow-blue-300 transition-all active:scale-95 flex items-center justify-center gap-2 disabled:opacity-70 disabled:active:scale-100 uppercase tracking-widest"
                              >
                                  {saving ? <><Loader2 className="w-5 h-5 animate-spin" /> Saving...</> : "💾 Save Changes"}
                              </button>
                          </div>

                      </form>
                  </div>
              </div>
          </div>
      )}
    </div>
  );
}