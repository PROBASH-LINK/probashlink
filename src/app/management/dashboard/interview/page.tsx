// ফাইল পাথ: src/app/management/dashboard/interviews/page.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activityLogger";
import { generateListPDF, generateSinglePDF } from "@/utils/pdfGenerator";
import { useCountry } from "@/context/CountryContext"; // 🚀 ১. গ্লোবাল দেশ ইম্পোর্ট

const ITEMS_PER_PAGE = 10;

// 🎯 ডিফল্ট ডেট ফিক্সড করে 09 April 2026 করে দেওয়া হয়েছে
const getDefaultDate = () => {
    return "2026-04-09";
};

export default function InterviewPage() {
  const router = useRouter();
  const { selectedCountry } = useCountry(); // 🚀 ২. টগলে সিলেক্ট করা দেশ
  
  const [interviews, setInterviews] = useState<any[]>([]);
  const [workCategories, setWorkCategories] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState(""); 
  const [staffPhoneMap, setStaffPhoneMap] = useState<Record<string, string>>({});
  
  const [page, setPage] = useState(0); 
  const [totalCount, setTotalCount] = useState(0);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSuccessModalOpen, setIsSuccessModalOpen] = useState(false);
  const [formData, setFormData] = useState<any>(null);

  // Modal States
  const [newCountry, setNewCountry] = useState(selectedCountry); // 🚀 ৩. মডালের জন্য দেশ
  const [selectedJob, setSelectedJob] = useState("Food Delivery Car"); 
  const [availableJobs, setAvailableJobs] = useState<any[]>([]);
  const [selectedJobRate, setSelectedJobRate] = useState("");
  
  const [appointmentDate, setAppointmentDate] = useState(getDefaultDate());
  const fixedTime = "10:00 AM"; 

  // 🚀 দেশ পরিবর্তন হলে মডালের ডিফল্ট দেশও পরিবর্তন হবে
  useEffect(() => {
      setNewCountry(selectedCountry);
  }, [selectedCountry]);

  // === ইনস্ট্যান্ট হোয়াটসঅ্যাপ মেসেজ ফাংশন ===
  const sendWhatsAppMessage = async (phone: string, text: string) => {
    let cleanPhone = phone.replace(/\D/g, "");
    if (cleanPhone.startsWith("01")) cleanPhone = "88" + cleanPhone;
    if (!cleanPhone.startsWith("+")) cleanPhone = "+" + cleanPhone;

    if (cleanPhone.length >= 13) {
        const instanceId = "instance165608";
        const token = "u5vg1nipbiuzwz34";
        try {
            await fetch(`https://api.ultramsg.com/${instanceId}/messages/chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token: token, to: cleanPhone, body: text })
            });
        } catch (err) {
            console.error("WA API Error:", err);
        }
    }
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    const storedUser = localStorage.getItem("currentUser");
    const user = storedUser ? JSON.parse(storedUser) : null;
    setCurrentUser(user);
    
    const { data: staffData } = await supabase.from('staff_list').select('name, phone');
    const newStaffMap: Record<string, string> = {};
    if (staffData) {
        staffData.forEach(s => {
            if (s.name && s.phone) {
                newStaffMap[s.name] = s.phone.replace(/\D/g, "");
            }
        });
    }
    setStaffPhoneMap(newStaffMap);

    const from = page * ITEMS_PER_PAGE;
    const to = from + ITEMS_PER_PAGE - 1;

    // 🚀 ৪. Magic Filter: সিলেক্ট করা দেশের ডাটাই শুধু আনবে
    let query = supabase
      .from('interview_list')
      .select('id, name, mobile, passport, country, job, appointment_date, appointment_time, staff_ref, result, reminder_24h_sent, reminder_16h_sent', { count: 'exact' })
      .eq('country', selectedCountry); 

    if (searchTerm) {
        query = query.or(`name.ilike.%${searchTerm}%,passport.ilike.%${searchTerm}%,mobile.ilike.%${searchTerm}%`);
    }

    if (user && user.role !== "Admin" && user.role !== "HR") {
        query = query.eq('staff_ref', user.name);
    }

    const { data: iData, count, error } = await query
      .order('id', { ascending: false })
      .range(from, to); 

    if (!error && iData) {
        setInterviews(iData);
        setTotalCount(count || 0); 
    }

    const { data: cData } = await supabase.from('work_categories').select('*');
    if (cData) {
        setWorkCategories(cData);
        // মডালের জন্য বর্তমান দেশের জবগুলো ফিল্টার করে রাখছি
        const jobs = cData.filter((item: any) => item.country === selectedCountry);
        setAvailableJobs(jobs);
    }
    
    setLoading(false);
  }, [page, searchTerm, selectedCountry]); // 🚀 ডিপেন্ডেন্সিতে selectedCountry

  useEffect(() => { 
    const timer = setTimeout(() => {
        fetchData();
    }, 400);
    return () => clearTimeout(timer);
  }, [fetchData]); 

  useEffect(() => {
    setAppointmentDate(getDefaultDate());
    setSelectedJob("Food Delivery Car");
  }, []);

  const handleCountryChange = (e: any) => {
    const country = e.target.value; 
    setNewCountry(country);
    const jobs = workCategories.filter(item => item.country === country);
    setAvailableJobs(jobs); 
    const hasFoodDelivery = jobs.some(j => j.trade === "Food Delivery Car");
    setSelectedJob(hasFoodDelivery ? "Food Delivery Car" : (jobs.length > 0 ? jobs[0].trade : "")); 
  };

  const handleJobChange = (e: any) => {
    const jobTitle = e.target.value;
    setSelectedJob(jobTitle); 
    const jobInfo = availableJobs.find(j => j.trade === jobTitle);
    if (jobInfo) setSelectedJobRate(jobInfo.rate);
  };

  const handleSubmit = async (e: any) => {
    e.preventDefault();
    const form = e.target;
    const staffName = currentUser?.name || "Admin";
    const staffPhone = staffPhoneMap[staffName] || "01964716016";
    const passportNo = form.passport.value;

    const { data: existingPassport } = await supabase
      .from('interview_list')
      .select('passport')
      .eq('passport', passportNo)
      .maybeSingle();

    if (existingPassport) {
      alert("দুঃখিত! এই পাসপোর্ট নাম্বার দিয়ে ইতিমধ্যে একটি অ্যাপয়েন্টমেন্ট নেওয়া হয়েছে।");
      return; 
    }

    const newData = {
      name: form.name.value, mobile: form.mobile.value, passport: passportNo,
      country: newCountry, job: form.job.value, staff_ref: staffName,
      appointment_date: appointmentDate, appointment_time: fixedTime, result: "Pending"
    };
    
    const { data, error } = await supabase.from('interview_list').insert([newData]).select();
    
    if (!error) { 
        await logActivity('ADD', 'Interview', `Booked new interview for ${newData.name} (Passport: ${newData.passport}) to ${newData.country}`);
        setFormData(data[0]); 
        
        const confirmMsg = `🎉 *ইন্টারভিউ কনফার্মেশন!*\n\nহ্যালো *${newData.name}*,\n*AL ISLAH INTERNATIONAL (RL-1628)*-এ আপনার ইন্টারভিউ অ্যাপয়েন্টমেন্ট সফলভাবে কনফার্ম করা হয়েছে। 🚀\n\n📌 *গন্তব্য:* ${newData.country}\n💼 *জব ক্যাটাগরি:* ${newData.job}\n📅 *তারিখ:* ${newData.appointment_date}\n⏰ *সময়:* সকাল ১০টা\n\n🏢 *অফিসের ঠিকানা:* KA-09, Kuratoli, Khilkhet, Dhaka-1229.\n🗺️ *গুগল ম্যাপ:* https://maps.app.goo.gl/uFhpk9eBA45J6cnY7\n\n⚠️ *বিশেষ দ্রষ্টব্য:* ইন্টারভিউয়ের সময় অবশ্যই আপনার *মূল পাসপোর্ট (Original Passport)* সাথে নিয়ে আসবেন。\n\n📞 *বিস্তারিত জানতে যোগাযোগ করুন:*\nনাম: ${staffName}\nমোবাইল: ${staffPhone}\n\nধন্যবাদ!`;
        
        await sendWhatsAppMessage(newData.mobile, confirmMsg);

        generateSinglePDF(data[0]); 
        
        setIsModalOpen(false); 
        setIsSuccessModalOpen(true); 
        fetchData(); 
    } else { alert("Error: " + error.message); }
  };

  const handleResultChange = async (id: number, result: string) => {
    const candidate = interviews.find(item => item.id === id);
    const { error } = await supabase.from('interview_list').update({ result: result }).eq('id', id);
    if (error) { alert("Error: " + error.message); return; }

    if (candidate) {
        await logActivity('UPDATE', 'Interview', `Updated interview result of ${candidate.name} to ${result}`);
    }

    if (result === "PASSED" && candidate) {
      const categoryInfo = workCategories.find(c => c.country === candidate.country && c.trade === candidate.job);
      const amount = categoryInfo ? parseFloat(categoryInfo.rate) : 0;
      const dbPassportData = {
          unique_id: Math.floor(1000 + Math.random() * 9000).toString(),
          name: candidate.name, passport_no: candidate.passport, mobile: candidate.mobile,
          category: candidate.job, staff: candidate.staff_ref,
          country: candidate.country, // 🚀 পাসপোর্টের দেশ
          date: new Date().toISOString().split('T')[0],
          amount: amount, paid: 0, due: amount, status: "Active" 
      };
      
      const { data: existing } = await supabase.from('passport_list').select('passport_no').eq('passport_no', candidate.passport).maybeSingle();
      
      if (!existing) {
          await supabase.from('passport_list').insert([dbPassportData]);
          await logActivity('ADD', 'Passport', `Auto-added ${candidate.name} to Passport List`);
          alert("Candidate PASSED! Added to Passport List automatically.");
      } else {
          alert("Candidate PASSED! (Passport already exists)");
      }
    }
    fetchData();
  };

  const handleDelete = async (id: number) => {
    if(confirm("Are you sure you want to delete this interview record?")) {
      const candidate = interviews.find(item => item.id === id);
      await supabase.from('interview_list').delete().eq('id', id);
      if (candidate) {
          await logActivity('DELETE', 'Interview', `Deleted interview record of ${candidate.name}`);
      }
      fetchData();
    }
  };

  const uniqueCountries = Array.from(new Set(workCategories.map((item: any) => item.country)));

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-20 font-sans">
      
      <div className="bg-white shadow-sm border-b sticky top-0 z-20 px-4 py-4 mb-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
            <div className="w-full md:w-auto">
                <p className="text-gray-400 text-[10px] uppercase font-bold tracking-widest mb-1">Dashboard / Interview</p>
                <h1 className="text-xl md:text-2xl font-bold text-gray-800 flex items-center gap-2">
                    Interview Appointments <span className="text-blue-600">({selectedCountry})</span>
                    <span className="bg-blue-100 text-blue-600 px-2 py-0.5 rounded-full text-xs align-middle">{totalCount}</span>
                </h1>
            </div>
            
            <div className="flex flex-col sm:flex-row w-full md:w-auto gap-3">
                <div className="relative w-full sm:w-64">
                    <span className="absolute left-3 top-2.5 text-gray-400">🔍</span>
                    <input 
                        type="text" 
                        value={searchTerm}
                        onChange={(e) => {setSearchTerm(e.target.value); setPage(0);}}
                        placeholder="Search Name or Passport..." 
                        className="w-full border bg-gray-50 pl-10 pr-4 py-2 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 transition" 
                    />
                </div>
                
                <div className="flex gap-2">
                     {(currentUser?.role === "Admin" || currentUser?.role === "HR") && (
                        <button 
                            onClick={() => generateListPDF('today', currentUser, interviews)} 
                            className="bg-gray-800 text-white px-3 py-2 rounded-lg text-xs font-bold shadow hover:bg-black transition whitespace-nowrap"
                        >
                            ⬇ Today's (CSV)
                        </button>
                    )}
                    <button 
                        onClick={() => generateListPDF('all', currentUser, interviews)} 
                        className="bg-gray-700 text-white px-3 py-2 rounded-lg text-xs font-bold shadow hover:bg-gray-900 transition whitespace-nowrap"
                    >
                        {currentUser?.role === "Admin" || currentUser?.role === "HR" ? "⬇ All Data (CSV)" : "⬇ My List (PDF)"}
                    </button>
                    <button 
                        onClick={() => { 
                            setIsModalOpen(true); 
                            // 🚀 5. নতুন বুকিংয়ে অটোমেটিক সিলেক্টেড দেশ থাকবে
                            setNewCountry(selectedCountry); 
                            
                            const jobs = workCategories.filter((item:any) => item.country === selectedCountry);
                            setAvailableJobs(jobs);
                            
                            const hasFoodDelivery = jobs.some(j => j.trade === "Food Delivery Car");
                            setSelectedJob(hasFoodDelivery ? "Food Delivery Car" : (jobs.length > 0 ? jobs[0].trade : ""));
                            
                            setAppointmentDate(getDefaultDate());
                        }} 
                        className="bg-blue-600 text-white px-4 py-2 rounded-lg font-bold hover:bg-blue-700 shadow-lg transition flex items-center justify-center gap-2 text-xs whitespace-nowrap"
                    >
                        <span>📅</span> Book New
                    </button>
                </div>
            </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto w-full px-4">
        {loading && interviews.length === 0 ? (
            <div className="text-center py-20 text-gray-500 animate-pulse font-bold uppercase tracking-widest">Optimizing View...</div>
        ) : (
            <>
                <div className="hidden md:block bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm text-gray-600 whitespace-nowrap">
                            <thead className="bg-gray-50 text-gray-800 font-bold border-b text-xs uppercase">
                                <tr>
                                    <th className="px-6 py-4 w-10 text-center">SL</th>
                                    <th className="px-6 py-4">Candidate Details</th>
                                    <th className="px-6 py-4">Job Info</th>
                                    <th className="px-6 py-4 text-center">Appointment</th>
                                    <th className="px-6 py-4 text-center">Action</th>
                                    {(currentUser?.role === "Admin" || currentUser?.role === "HR") && (
                                        <>
                                            <th className="px-6 py-4 text-center">Result</th>
                                            <th className="px-6 py-4 text-center">Admin</th>
                                        </>
                                    )}
                                    {currentUser?.role === "Staff" && <th className="px-6 py-4 text-center">Status</th>}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {interviews.length === 0 ? (
                                    <tr><td colSpan={7} className="text-center py-10 text-gray-400">No interviews found for {selectedCountry}.</td></tr>
                                ) : interviews.map((item, index) => (
                                    <tr key={item.id} className="hover:bg-blue-50 transition group">
                                        <td className="px-6 py-4 font-bold text-gray-400 text-center">{(page * ITEMS_PER_PAGE) + index + 1}</td>
                                        <td className="px-6 py-4">
                                            <div className="flex flex-col">
                                                <span className="font-bold text-gray-900 uppercase">{item.name}</span>
                                                <span className="font-mono text-xs text-blue-600 font-bold">{item.passport}</span>
                                                <span className="text-xs text-gray-400">📱 {item.mobile}</span>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex flex-col">
                                                <span className="font-semibold text-gray-700">{item.job}</span>
                                                <span className="text-xs bg-gray-100 text-gray-500 px-1 py-0.5 rounded w-fit">{item.country}</span>
                                                <span className="text-[10px] text-gray-400 mt-0.5">Ref: {item.staff_ref}</span>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 text-center">
                                            <div className="bg-gray-50 p-2 rounded border border-gray-100 inline-block">
                                                <span className="block font-bold text-gray-800">{item.appointment_date}</span>
                                                <span className="block text-xs text-gray-500">{item.appointment_time}</span>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 text-center">
                                            <button 
                                                onClick={() => generateSinglePDF(item)} 
                                                className="p-2 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-600 hover:text-white transition shadow-sm text-xs font-bold"
                                            >
                                                📄 PDF
                                            </button>
                                        </td>
                                        {(currentUser?.role === "Admin" || currentUser?.role === "HR") && (
                                            <>
                                                <td className="px-6 py-4 text-center">
                                                    <select value={item.result || "Pending"} onChange={(e) => handleResultChange(item.id, e.target.value)} className={`border px-3 py-1 rounded-full text-[10px] font-bold outline-none cursor-pointer appearance-none text-center bg-yellow-50 text-yellow-700 border-yellow-200`}>
                                                        <option value="Pending">Pending</option>
                                                        <option value="PASSED">PASSED</option>
                                                        <option value="FAILED">FAILED</option>
                                                    </select>
                                                </td>
                                                <td className="px-6 py-4 text-center">
                                                    {currentUser?.role === "Admin" ? <button onClick={() => handleDelete(item.id)} className="text-red-400 hover:text-red-600 bg-red-50 p-2 rounded-lg transition">🗑️</button> : "-"}
                                                </td>
                                            </>
                                        )}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Mobile Card View */}
                <div className="md:hidden flex flex-col gap-4 mb-20">
                    {interviews.length === 0 ? (
                        <div className="text-center py-10 text-gray-400 bg-white rounded-xl shadow-sm">No interviews found.</div>
                    ) : interviews.map((item) => (
                        <div key={item.id} className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 relative overflow-hidden">
                            <div className={`absolute top-0 left-0 w-1.5 h-full ${item.result === 'PASSED' ? 'bg-green-500' : item.result === 'FAILED' ? 'bg-red-500' : 'bg-yellow-500'}`}></div>
                            <div className="flex justify-between items-start mb-3 pl-2">
                                <div>
                                    <h3 className="font-bold text-gray-800 text-sm uppercase">{item.name}</h3>
                                    <p className="text-blue-600 font-mono text-xs font-bold">{item.passport}</p>
                                </div>
                                <span className={`text-[10px] font-bold px-2 py-1 rounded-lg ${item.result === 'PASSED' ? 'bg-green-100 text-green-700' : item.result === 'FAILED' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'}`}>{item.result || "Pending"}</span>
                            </div>
                            <div className="grid grid-cols-2 gap-3 text-xs text-gray-600 mb-4 pl-2">
                                <div className="bg-gray-50 p-2.5 rounded-lg border border-gray-100">
                                    <p className="font-semibold text-gray-700 truncate">{item.job}</p>
                                    <p className="text-[10px] text-gray-500">{item.country}</p>
                                </div>
                                <div className="bg-gray-50 p-2.5 rounded-lg border border-gray-100">
                                    <p className="font-semibold text-gray-700">{item.appointment_date}</p>
                                    <p className="text-[10px] text-gray-500">{item.appointment_time}</p>
                                </div>
                            </div>
                            <div className="flex justify-between items-center border-t pt-3 pl-2">
                                <button 
                                    onClick={() => generateSinglePDF(item)} 
                                    className="text-blue-600 text-xs font-bold flex items-center gap-1 bg-blue-50 px-3 py-2 rounded-lg w-full justify-center uppercase"
                                >
                                    📄 DOWNLOAD PASS
                                </button>
                            </div>
                        </div>
                    ))}
                </div>

                {/* Pagination Controls */}
                <div className="flex justify-between items-center bg-gray-50 p-4 rounded-xl mt-4 border border-gray-200">
                    <button disabled={page === 0} onClick={() => setPage(prev => Math.max(0, prev - 1))} className={`px-4 py-2 rounded-lg text-xs font-bold ${page === 0 ? "bg-gray-200 text-gray-400" : "bg-white border text-gray-700 shadow-sm"}`}>⬅ Previous</button>
                    <span className="text-xs font-bold text-gray-500 uppercase tracking-widest">Page {page + 1}</span>
                    <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage(prev => prev + 1)} className={`px-4 py-2 rounded-lg text-xs font-bold ${ (page + 1) * ITEMS_PER_PAGE >= totalCount ? "bg-gray-200 text-gray-400" : "bg-blue-600 text-white shadow-md"}`}>Next ➡</button>
                </div>
            </>
        )}
      </div>

      {/* Booking Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm overflow-y-auto">
            <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden my-auto animate-in zoom-in duration-200">
                <div className="bg-[#0f172a] p-6 text-white flex justify-between items-center">
                    <span className="font-bold uppercase tracking-[0.1em] text-sm">Book New Interview</span>
                    <button onClick={() => setIsModalOpen(false)} className="text-white hover:opacity-70 transition text-2xl">✕</button>
                </div>
                <form onSubmit={handleSubmit} className="p-8 space-y-5 bg-gray-50">
                    <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Candidate Name *</label>
                        <input required name="name" className="w-full border-gray-200 border p-3.5 rounded-2xl outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 bg-white shadow-sm transition" placeholder="Full Name" />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Mobile No *</label>
                            <input required name="mobile" className="w-full border-gray-200 border p-3.5 rounded-2xl outline-none focus:border-blue-500 bg-white shadow-sm" placeholder="017..." />
                        </div>
                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Passport No *</label>
                            <input required name="passport" className="w-full border-gray-200 border p-3.5 rounded-2xl outline-none focus:border-blue-500 bg-white shadow-sm font-mono" placeholder="E0..." />
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Destination *</label>
                            <select required name="country" value={newCountry} onChange={handleCountryChange} className="w-full border-gray-200 border p-3.5 rounded-2xl bg-white shadow-sm outline-none appearance-none">
                                {uniqueCountries.map((c:any, i:number) => <option key={i} value={c}>{c}</option>)}
                            </select>
                        </div>
                        <div className="space-y-1">
                            <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Job Trade *</label>
                            <select required name="job" value={selectedJob} onChange={handleJobChange} className="w-full border-gray-200 border p-3.5 rounded-2xl bg-white shadow-sm outline-none appearance-none">
                                {availableJobs.map((j:any, i:number) => <option key={i} value={j.trade}>{j.trade}</option>)}
                            </select>
                        </div>
                    </div>
                    <div className="space-y-1">
                        <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Appointment Date *</label>
                        <input type="date" value={appointmentDate} onChange={(e) => setAppointmentDate(e.target.value)} className="w-full border-gray-200 border p-3.5 rounded-2xl bg-white shadow-sm font-bold text-gray-700 outline-none" />
                    </div>
                    <button type="submit" className="w-full bg-blue-600 text-white py-4 rounded-2xl font-black shadow-xl shadow-blue-200 hover:bg-blue-700 transition uppercase tracking-widest text-xs active:scale-95">Confirm & Download Pass</button>
                </form>
            </div>
        </div>
      )}

      {/* === API Success Modal === */}
      {isSuccessModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <div className="bg-white p-8 rounded-[2.5rem] text-center max-w-sm w-full shadow-2xl animate-in zoom-in duration-300">
                <div className="w-20 h-20 bg-green-50 text-green-500 rounded-full flex items-center justify-center mx-auto mb-6 border-4 border-white shadow-md"><span className="text-4xl">✅</span></div>
                <h3 className="text-2xl font-black mb-2 text-slate-800">Booking Confirmed!</h3>
                <p className="text-sm text-slate-500 mb-8 font-medium">An automated WhatsApp confirmation message has been successfully sent to the candidate.</p>
                <div className="flex flex-col gap-3">
                    <button onClick={() => setIsSuccessModalOpen(false)} className="bg-slate-100 text-slate-600 py-4 rounded-2xl w-full font-bold hover:bg-slate-200 transition uppercase text-[10px] tracking-widest">Close Window</button>
                </div>
            </div>
        </div>
      )}
    </div>
  );
}