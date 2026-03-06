"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { supabase } from "@/lib/supabase";
import Papa from "papaparse"; 
// === ১. Activity Logger ইম্পোর্ট করা হলো ===
import { logActivity } from "@/lib/activityLogger";

// পেজিনেশন কনফিগারেশন: প্রতি পেজে ১০টি ডাটা দেখাবে
const ITEMS_PER_PAGE = 10;

export default function InterviewPage() {
  const router = useRouter();
  
  // === আপনার অরিজিনাল সব স্টেটস (হুবহু রাখা হয়েছে) ===
  const [interviews, setInterviews] = useState<any[]>([]);
  const [workCategories, setWorkCategories] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState(""); 
  
  // পেজিনেশন স্টেট
  const [page, setPage] = useState(0); 
  const[totalCount, setTotalCount] = useState(0);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSuccessModalOpen, setIsSuccessModalOpen] = useState(false);
  const [formData, setFormData] = useState<any>(null);

  // ডিফল্ট কান্ট্রি ও জব সেট করা হলো
  const [selectedCountry, setSelectedCountry] = useState("Saudi Arabia");
  const[selectedJob, setSelectedJob] = useState("Food Delivery Car"); 
  const [availableJobs, setAvailableJobs] = useState<any[]>([]);
  const [selectedJobRate, setSelectedJobRate] = useState("");
  
  // === পরিবর্তন: ডিফল্ট ডেট সেট করা হয়েছে 26-01-2026 ===
  const [appointmentDate, setAppointmentDate] = useState("2026-01-26");
  const fixedTime = "10:00 AM"; 

  // === ১. ডাটা লোড করা (সুপার ফাস্ট করার জন্য অপ্টিমাইজড) ===
  const fetchData = useCallback(async () => {
    setLoading(true);
    const storedUser = localStorage.getItem("currentUser");
    const user = storedUser ? JSON.parse(storedUser) : null;
    setCurrentUser(user);
    
    const from = page * ITEMS_PER_PAGE;
    const to = from + ITEMS_PER_PAGE - 1;

    // শুধুমাত্র প্রয়োজনীয় টেক্সট কলাম আনা হচ্ছে (ছবি ছাড়া) যাতে স্পিড বাড়ে
    let query = supabase
      .from('interview_list')
      .select('id, name, mobile, passport, country, job, appointment_date, appointment_time, staff_ref, result', { count: 'exact' });

    if (searchTerm) {
        query = query.or(`name.ilike.%${searchTerm}%,passport.ilike.%${searchTerm}%,mobile.ilike.%${searchTerm}%`);
    }

    if (user && user.role !== "Admin" && user.role !== "HR") {
        query = query.eq('staff_ref', user.name);
    }

    const { data: iData, count, error } = await query
      .order('id', { ascending: false })
      .range(from, to); 

    if (!error) {
        setInterviews(iData ||[]);
        setTotalCount(count || 0); 
    }

    // ক্যাটাগরি ডাটা
    const { data: cData } = await supabase.from('work_categories').select('*');
    if (cData) {
        setWorkCategories(cData);
        const jobs = cData.filter((item: any) => item.country === selectedCountry);
        setAvailableJobs(jobs);
    }
    
    setLoading(false);
  }, [page, searchTerm, selectedCountry]);

  useEffect(() => { 
    const timer = setTimeout(() => {
        fetchData();
    }, 400);
    return () => clearTimeout(timer);
  }, [fetchData]); 

  // === পরিবর্তন: পেজ লোড হলে ডেট 26-01-2026 সেট হবে ===
  useEffect(() => {
    setAppointmentDate("2026-01-26");
    setSelectedJob("Food Delivery Car");
  },[]);

  // === ২. CSV জেনারেটর (আপনার অরিজিনাল Today's Data Fix লজিক) ===
  const generateCSV = async (filterType: 'all' | 'today') => {
    let dataToExport =[];

    if (filterType === 'today') {
        const today = new Date().toISOString().split('T')[0];
        const { data, error } = await supabase
            .from('interview_list')
            .select('*')
            .eq('appointment_date', today);
        
        if (error) { alert("Error fetching today's data"); return; }
        dataToExport = data ||[];
    } else {
        let query = supabase.from('interview_list').select('*');
        if (currentUser?.role !== "Admin" && currentUser?.role !== "HR") {
            query = query.eq('staff_ref', currentUser.name);
        }
        const { data } = await query.order('id', { ascending: false });
        dataToExport = data ||[];
    }

    if (dataToExport.length === 0) { alert("No data found to export!"); return; }

    const csvData = dataToExport.map((item, index) => ({
      SL: index + 1,
      Name: item.name.toUpperCase(),
      Mobile: item.mobile,
      Passport: item.passport,
      Country: item.country,
      Job: item.job,
      Date: item.appointment_date,
      Staff_Ref: item.staff_ref,
      Result: item.result || "Pending"
    }));

    const csv = Papa.unparse(csvData);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `Interview_List_${filterType}_${new Date().toLocaleDateString()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const generateListPDF = (filterType: 'all' | 'today') => {
    if (currentUser?.role === "Admin" || currentUser?.role === "HR") {
        generateCSV(filterType);
        return;
    }
    const doc = new jsPDF();
    doc.setFillColor(24, 119, 242); // Facebook Blue
    doc.rect(0, 0, 210, 25, 'F');
    doc.setFontSize(16);
    doc.setTextColor(255, 255, 255);
    const title = filterType === 'today' ? "Today's Interview List" : "All Interview Appointments";
    doc.text(title.toUpperCase(), 105, 16, { align: "center" });
    doc.setFontSize(10);
    doc.text(`GENERATED BY: ${currentUser?.name.toUpperCase()} | DATE: ${new Date().toLocaleDateString()}`, 105, 32, { align: "center", baseline: "bottom" });
    doc.setTextColor(0,0,0);
    
    const tableRows = interviews.map((item, index) =>[
      index + 1,
      item.name.toUpperCase(),
      item.mobile,
      item.passport.toUpperCase(),
      item.country.toUpperCase(),
      item.job.toUpperCase(),
      item.appointment_date,
      item.staff_ref.toUpperCase(),
      (item.result || "Pending").toUpperCase()
    ]);
    autoTable(doc, {
      head: [["SL", "NAME", "MOBILE", "PASSPORT", "COUNTRY", "JOB", "DATE", "STAFF", "RESULT"]],
      body: tableRows,
      startY: 35,
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor:[24, 119, 242], textColor: 255 }, 
    });
    doc.save(`${title.replace(/\s+/g, '_')}.pdf`);
  };

  // === ৩. অরিজিনাল Single PDF (Entry Pass) জেনারেটর ===
  const generateSinglePDF = (data: any) => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.width;
    const pageHeight = doc.internal.pageSize.height;
    const toUpper = (str: any) => (str ? String(str).toUpperCase() : "");

    const imgBn = new Image();
    const imgEn = new Image();
    imgBn.src = "/images/bn.png";
    imgEn.src = "/images/en.png";

    try {
        doc.addImage(imgBn, "PNG", 15, 10, 25, 25);
        doc.addImage(imgEn, "PNG", pageWidth - 40, 10, 25, 25);
    } catch (e) {
        doc.setDrawColor(200);
        doc.rect(15, 10, 25, 25); 
        doc.rect(pageWidth - 40, 10, 25, 25);
    }

    doc.setFont("helvetica", "bold");
    doc.setTextColor(24, 119, 242); 
    doc.setFontSize(24);
    doc.text("AL ISLAH INTERNATIONAL", pageWidth / 2, 22, { align: "center" });
    doc.setFontSize(18);
    doc.text("RL-1628", pageWidth / 2, 29, { align: "center" });
    doc.setTextColor(0, 0, 0); 
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text("KA-09, KURATOLI, KHILKHET, DHAKA -1229 BANGLADESH.", pageWidth / 2, 36, { align: "center" });
    doc.text("PHONE: 09647-160160 | E-MAIL: INFO@ALISLAHINT.COM", pageWidth / 2, 41, { align: "center" });
    doc.text("WEBSITE: ALISLAHINT.COM", pageWidth / 2, 46, { align: "center" });
    doc.setDrawColor(24, 119, 242);
    doc.setLineWidth(0.5);
    doc.line(15, 50, pageWidth - 15, 50);

    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(24, 119, 242);
    doc.text("INTERVIEW APPOINTMENT", pageWidth / 2, 60, { align: "center" });

    const submissionId = `AI-${data.id}-${new Date().getFullYear()}`;
    const tableBody = [["SUBMISSION ID", submissionId],
        ["CANDIDATE NAME", toUpper(data.name)],["MOBILE NUMBER", toUpper(data.mobile)],
        ["PASSPORT NUMBER", toUpper(data.passport)],["COUNTRY", toUpper(data.country)],
        ["JOB CATEGORY", toUpper(data.job)],
        ["APPOINTMENT DATE", toUpper(data.appointment_date)],["APPOINTMENT TIME", toUpper(data.appointment_time)],["STAFF REFERENCE", toUpper(data.staff_ref)]
    ];

    autoTable(doc, {
        startY: 65,
        body: tableBody,
        theme: 'grid',
        styles: { fontSize: 10, cellPadding: 4, lineColor: [200, 200, 200], textColor:[50, 50, 50] },
        columnStyles: { 
            0: { fontStyle: 'bold', cellWidth: 70, fillColor:[240, 245, 255], textColor: [24, 119, 242] },
            1: { textColor: [0, 0, 0], fontStyle: "bold" }
        },
    });

    const finalY = (doc as any).lastAutoTable.finalY + 10;
    doc.setFillColor(231, 243, 255); 
    doc.setDrawColor(24, 119, 242);  
    doc.roundedRect(15, finalY, pageWidth - 30, 25, 3, 3, "FD");
    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(24, 119, 242);
    doc.text("INTERVIEW LOCATION:", 20, finalY + 8);
    doc.setFontSize(9);
    doc.setTextColor(0, 0, 0);
    const locationText = "DHAKA, KURIL BISHWA ROAD , 300 FEET ROAD, KURA TOLI, SARKER BARI AL-NOOR JAME MOSQUE NEAR OFFICE AL ISLAH INTERNATIONAL RL-1628";
    const splitText = doc.splitTextToSize(locationText, pageWidth - 45);
    doc.text(splitText, 20, finalY + 14);

    const footerY = pageHeight - 45;
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.text("IMPORTANT INSTRUCTIONS:", 15, footerY);
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.text("1. PLEASE BRING THIS ENTRY PASS ALONG WITH YOUR ORIGINAL PASSPORT.", 15, footerY + 6);
    doc.text("2. ARRIVE AT THE OFFICE AT LEAST 15 MINUTES BEFORE YOUR SCHEDULED TIME.", 15, footerY + 12);
    const sigY = pageHeight - 15;
    doc.line(pageWidth - 70, sigY, pageWidth - 20, sigY);
    doc.text("AUTHORIZATION SIGNATURE", pageWidth - 45, sigY + 5, { align: "center" });

    doc.save(`APPOINTMENT_${toUpper(data.name)}.pdf`);
  };

  // === ৪. হ্যান্ডলার ফাংশনসমূহ (লগিং আপডেট করা হয়েছে) ===
  const handleCountryChange = (e: any) => {
    const country = e.target.value; 
    setSelectedCountry(country);
    const jobs = workCategories.filter(item => item.country === country);
    setAvailableJobs(jobs); 
    setSelectedJob(""); 
    setSelectedJobRate("");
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
    const newData = {
      name: form.name.value, mobile: form.mobile.value, passport: form.passport.value,
      country: form.country.value, job: form.job.value, staff_ref: currentUser?.name || "Admin",
      appointment_date: appointmentDate, appointment_time: fixedTime, result: "Pending"
    };
    const { data, error } = await supabase.from('interview_list').insert([newData]).select();
    if (!error) { 
        // === Activity Log: নতুন ডাটা অ্যাড করার লগ ===
        await logActivity('ADD', 'Interview', `Booked new interview for ${newData.name} (Passport: ${newData.passport}) to ${newData.country}`);

        setFormData(data[0]); 
        generateSinglePDF(data[0]); 
        setIsModalOpen(false); 
        setIsSuccessModalOpen(true); 
        fetchData(); 
    } else { alert("Error: " + error.message); }
  };

  const handleResultChange = async (id: number, result: string) => {
    const candidate = interviews.find(item => item.id === id); // ক্যান্ডিডেটের নাম বের করা হলো
    
    const { error } = await supabase.from('interview_list').update({ result: result }).eq('id', id);
    if (error) { alert("Error: " + error.message); return; }

    // === Activity Log: ডাটা আপডেট করার লগ ===
    if (candidate) {
        await logActivity('UPDATE', 'Interview', `Updated interview result of ${candidate.name} to ${result}`);
    }

    if (result === "PASSED" && candidate) {
      const categoryInfo = workCategories.find(c => c.country === candidate.country && c.trade === candidate.job);
      const amount = categoryInfo ? parseFloat(categoryInfo.rate) : 0;
      const dbPassportData = {
          unique_id: Math.floor(1000 + Math.random() * 9000).toString(),
          name: candidate.name,
          passport_no: candidate.passport,
          mobile: candidate.mobile,
          category: candidate.job,
          staff: candidate.staff_ref,
          date: new Date().toISOString().split('T')[0],
          amount: amount, paid: 0, due: amount, status: "Active" 
      };
      
      const { data: existing } = await supabase.from('passport_list').select('passport_no').eq('passport_no', candidate.passport).maybeSingle();
      
      if (!existing) {
          await supabase.from('passport_list').insert([dbPassportData]);
          
          // === Activity Log: অটোমেটিক পাসপোর্ট অ্যাড হওয়ার লগ ===
          await logActivity('ADD', 'Passport', `Auto-added ${candidate.name} to Passport List (Passed Interview)`);
          
          alert("Candidate PASSED! Added to Passport List automatically.");
      } else {
          alert("Candidate PASSED! (Passport already exists)");
      }
    }
    fetchData();
  };

  const handleDelete = async (id: number) => {
    if(confirm("Are you sure you want to delete this interview record?")) {
      const candidate = interviews.find(item => item.id === id); // ক্যান্ডিডেটের নাম বের করা হলো
      
      await supabase.from('interview_list').delete().eq('id', id);

      // === Activity Log: ডাটা ডিলিট করার লগ ===
      if (candidate) {
          await logActivity('DELETE', 'Interview', `Deleted interview record of ${candidate.name} (Passport: ${candidate.passport})`);
      }

      fetchData();
    }
  };

  const sendWhatsApp = () => {
    if (!formData) return;
    const message = `Assalamu Alaikum ${formData.name},\nYour Interview Appointment is Confirmed.\n\nDestination: ${formData.country}\nJob: ${formData.job}\nDate: ${formData.appointment_date}\nTime: ${formData.appointment_time}\n\nLocation: KA-09, Kuratoli, Khilkhet, Dhaka-1229.\nPlease bring your original passport.\n\nThank you,\nAl Islah International`;
    window.open(`https://wa.me/88${formData.mobile}?text=${encodeURIComponent(message)}`, '_blank');
    setIsSuccessModalOpen(false);
  };

  const uniqueCountries = Array.from(new Set(workCategories.map((item: any) => item.country)));

  // === ৫. আপনার অরিজিনাল ডিজাইন (JSX) হুবহু রাখা হয়েছে ===
  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-20 font-sans">
      
      {/* Header Section */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-20 px-4 py-4 mb-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
            <div className="w-full md:w-auto">
                <p className="text-gray-400 text-[10px] uppercase font-bold tracking-widest mb-1">Dashboard / Interview</p>
                <h1 className="text-xl md:text-2xl font-bold text-gray-800">
                    Interview Appointments <span className="bg-blue-100 text-blue-600 px-2 py-0.5 rounded-full text-xs align-middle ml-1">{totalCount}</span>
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
                        <button onClick={() => generateListPDF('today')} className="bg-gray-800 text-white px-3 py-2 rounded-lg text-xs font-bold shadow hover:bg-black transition whitespace-nowrap">⬇ Today's (CSV)</button>
                    )}
                    <button onClick={() => generateListPDF('all')} className="bg-gray-700 text-white px-3 py-2 rounded-lg text-xs font-bold shadow hover:bg-gray-900 transition whitespace-nowrap">
                        {currentUser?.role === "Admin" || currentUser?.role === "HR" ? "⬇ All Data (CSV)" : "⬇ My List (PDF)"}
                    </button>
                    <button 
                        onClick={() => { 
                            setIsModalOpen(true); 
                            setSelectedCountry("Saudi Arabia"); 
                            setSelectedJob("Food Delivery Car"); 
                            // === পরিবর্তন: বাটন ক্লিকের ডিফল্ট ডেট সেট 26-01-2026 ===
                            setAppointmentDate("2026-01-26");
                            const jobs = workCategories.filter((item:any) => item.country === "Saudi Arabia");
                            setAvailableJobs(jobs);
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
                                {interviews.map((item, index) => (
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
                                            <button onClick={() => generateSinglePDF(item)} className="p-2 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-600 hover:text-white transition shadow-sm text-xs font-bold">📄 PDF</button>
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
                                        {currentUser?.role === "Staff" && (
                                            <td className="px-6 py-4 text-center">
                                                <span className={`px-3 py-1 rounded-full text-[10px] font-bold ${item.result === 'PASSED' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>{item.result || "Pending"}</span>
                                            </td>
                                        )}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Mobile Card View */}
                <div className="md:hidden flex flex-col gap-4 mb-20">
                    {interviews.map((item) => (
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
                                <button onClick={() => generateSinglePDF(item)} className="text-blue-600 text-xs font-bold flex items-center gap-1 bg-blue-50 px-3 py-2 rounded-lg w-full justify-center uppercase">📄 DOWNLOAD PASS</button>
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
                            <select required name="country" value={selectedCountry} onChange={handleCountryChange} className="w-full border-gray-200 border p-3.5 rounded-2xl bg-white shadow-sm outline-none appearance-none">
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

      {/* WhatsApp Success Modal */}
      {isSuccessModalOpen && formData && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <div className="bg-white p-8 rounded-[2.5rem] text-center max-w-sm w-full shadow-2xl animate-in zoom-in duration-300">
                <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6 shadow-inner"><span className="text-4xl">✅</span></div>
                <h3 className="text-2xl font-black mb-2 text-gray-800">Booking Confirmed!</h3>
                <p className="text-sm text-gray-500 mb-8 font-medium">Entry pass has been generated and saved to database.</p>
                <div className="flex flex-col gap-3">
                    <button onClick={sendWhatsApp} className="bg-[#25D366] text-white py-4 rounded-2xl w-full font-black shadow-lg hover:bg-green-600 transition flex items-center justify-center gap-2 uppercase text-xs"><span>📲</span> Send to WhatsApp</button>
                    <button onClick={() => setIsSuccessModalOpen(false)} className="bg-gray-100 text-gray-600 py-4 rounded-2xl w-full font-bold hover:bg-gray-200 transition uppercase text-[10px] tracking-widest">Close</button>
                </div>
            </div>
        </div>
      )}
    </div>
  );
}