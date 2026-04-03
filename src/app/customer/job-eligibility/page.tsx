"use client";

import { useState } from "react";

export default function JobEligibility() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);

  // ফর্ম ডাটা
  const [formData, setFormData] = useState({
    age: "",
    height: "",
    weight: "",
    skill: ""
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setResult(null);

    try {
      const res = await fetch("/api/job-eligibility", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });
      const data = await res.json();

      if (data.success) {
        setResult(data.data);
      } else {
        alert("সমস্যা হয়েছে: " + data.message);
      }
    } catch (error) {
      alert("ইন্টারনেট কানেকশন চেক করুন।");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto p-4 min-h-screen bg-white sm:rounded-3xl sm:shadow-sm sm:border border-gray-100">
      
      {/* হেডার */}
      <div className="text-center mb-8">
        <h1 className="text-2xl font-extrabold text-gray-900">📋 চাকরির যোগ্যতা যাচাই</h1>
        <p className="text-sm text-gray-500 mt-1">আপনার তথ্য দিন, AI বলে দিবে আপনি কোন ভিসার জন্য পারফেক্ট।</p>
      </div>

      {/* ইনপুট ফর্ম */}
      <form onSubmit={handleSubmit} className="space-y-4 animate-in slide-in-from-bottom-2">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1 ml-1 uppercase">বয়স (বছর)</label>
            <input 
              type="number" required
              placeholder="২৫"
              value={formData.age}
              onChange={(e) => setFormData({...formData, age: e.target.value})}
              className="w-full px-4 py-3 rounded-xl border border-gray-200 bg-gray-50 focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1 ml-1 uppercase">উচ্চতা (ফুট.ইঞ্চি)</label>
            <input 
              type="number" step="0.1" required
              placeholder="৫.৬"
              value={formData.height}
              onChange={(e) => setFormData({...formData, height: e.target.value})}
              className="w-full px-4 py-3 rounded-xl border border-gray-200 bg-gray-50 focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1 ml-1 uppercase">ওজন (কেজি)</label>
            <input 
              type="number" required
              placeholder="৬০"
              value={formData.weight}
              onChange={(e) => setFormData({...formData, weight: e.target.value})}
              className="w-full px-4 py-3 rounded-xl border border-gray-200 bg-gray-50 focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1 ml-1 uppercase">কোন কাজ জানেন?</label>
            <select 
              required
              value={formData.skill}
              onChange={(e) => setFormData({...formData, skill: e.target.value})}
              className="w-full px-4 py-3 rounded-xl border border-gray-200 bg-gray-50 focus:ring-2 focus:ring-blue-500 outline-none appearance-none"
            >
              <option value="">বাছাই করুন...</option>
              <option value="Nothing">কিছুই জানি না (হেল্পার)</option>
              <option value="Driver">ড্রাইভিং</option>
              <option value="Electrician">ইলেকট্রিশিয়ান</option>
              <option value="Cleaner">ক্লিনার/হাউজবয়</option>
              <option value="Construction">রাজমিস্ত্রি/রড মিস্ত্রি</option>
              <option value="Farmer">কৃষি কাজ</option>
            </select>
          </div>
        </div>

        <button 
          type="submit"
          disabled={loading}
          className="w-full bg-blue-600 text-white font-bold py-4 rounded-xl shadow-lg shadow-blue-200 hover:bg-blue-700 active:scale-95 transition flex justify-center items-center gap-2 mt-4"
        >
          {loading ? (
            <>
              <svg className="animate-spin h-5 w-5 text-white" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
              যাচাই করা হচ্ছে...
            </>
          ) : (
            "🔍 যোগ্যতা যাচাই করুন"
          )}
        </button>
      </form>

      {/* রেজাল্ট কার্ড */}
      {result && (
        <div className="mt-8 animate-in fade-in zoom-in duration-500">
          <div className="bg-white border border-blue-100 rounded-2xl shadow-xl overflow-hidden">
            
            {/* রেজাল্ট হেডার */}
            <div className="bg-blue-600 p-6 text-white text-center relative">
               <div className="absolute top-4 right-4 bg-white/20 px-3 py-1 rounded-full text-xs font-bold backdrop-blur-sm">
                 AI Verified
               </div>
               <p className="text-blue-100 text-sm font-medium uppercase tracking-wider mb-1">আপনার জন্য সেরা কাজ</p>
               <h2 className="text-3xl font-extrabold">{result.role}</h2>
            </div>

            {/* বডি */}
            <div className="p-6">
              
              {/* ম্যাচ পার্সেন্টেজ */}
              <div className="flex items-center justify-between mb-6 bg-blue-50 p-4 rounded-xl">
                 <div>
                   <p className="text-sm text-gray-500 font-bold uppercase">ম্যাচিং স্কোর</p>
                   <p className="text-3xl font-extrabold text-blue-600">{result.match_percentage}</p>
                 </div>
                 <div className="text-right">
                   <p className="text-sm text-gray-500 font-bold uppercase">সম্ভাব্য বেতন</p>
                   <p className="text-xl font-bold text-green-600">{result.salary_range}</p>
                 </div>
              </div>

              {/* ব্যাখ্যা */}
              <div className="space-y-4">
                <div>
                  <h4 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                    ✅ কেন আপনি এটার উপযুক্ত?
                  </h4>
                  <p className="text-gray-600 text-sm mt-1 leading-relaxed bg-gray-50 p-3 rounded-lg border border-gray-100">
                    {result.reasoning}
                  </p>
                </div>

                <div>
                  <h4 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                    💡 AI-এর পরামর্শ
                  </h4>
                  <p className="text-gray-600 text-sm mt-1 leading-relaxed bg-yellow-50 p-3 rounded-lg border border-yellow-100 text-yellow-800">
                    {result.advice}
                  </p>
                </div>
              </div>

              {/* অ্যাকশন বাটন */}
              <button className="w-full mt-6 bg-gray-900 text-white py-3.5 rounded-xl font-bold hover:bg-black transition shadow-lg">
                এই কাজের জন্য আবেদন করুন →
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}