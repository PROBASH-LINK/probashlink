"use client";

import { useState, useEffect, useCallback } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activityLogger";
import { Loader2 } from "lucide-react";

// === ২ দিন পরের ডিফল্ট ডেট বের করার ফাংশন ===
const getTwoDaysLater = () => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

export default function RemoteInterviewsPage() {
  const [interviews, setInterviews] = useState<any[]>([]);
  const[workCategories, setWorkCategories] = useState<any[]>([]);
  const[currentUser, setCurrentUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // মোডাল ও ফর্ম স্টেটস
  const [isModalOpen, setIsModalOpen] = useState(false);
  const[isSuccessModalOpen, setIsSuccessModalOpen] = useState(false);
  const [formData, setFormData] = useState<any>(null);

  const [selectedCountry, setSelectedCountry] = useState("Saudi Arabia");
  const [selectedJob, setSelectedJob] = useState("Food Delivery Car"); 
  const[availableJobs, setAvailableJobs] = useState<any[]>([]);
  
  const [appointmentDate, setAppointmentDate] = useState(getTwoDaysLater());
  const fixedTime = "10:00 AM"; 

  // ==========================================
  // ১. LOGIC & DATA FETCHING (Unchanged)
  // ==========================================
  const fetchData = useCallback(async () => {
    setLoading(true);
    const storedUser = localStorage.getItem("currentUser");
    const user = storedUser ? JSON.parse(storedUser) : null;
    setCurrentUser(user);
    
    const staffName = user?.name || "Remote Staff"; 

    const { data: iData, error } = await supabase
        .from('interview_list')
        .select('*')
        .eq('staff_ref', staffName)
        .order('id', { ascending: false });

    if (!error) {
        setInterviews(iData ||[]);
    } else {
        console.error("Error fetching interviews:", error);
    }

    const { data: cData } = await supabase.from('work_categories').select('*');
    if (cData) {
        setWorkCategories(cData);
        const jobs = cData.filter((item: any) => item.country === selectedCountry);
        setAvailableJobs(jobs);
    }
    
    setLoading(false);
  }, [selectedCountry]);

  useEffect(() => { 
    fetchData(); 
  }, [fetchData]);

  // === ২. PDF জেনারেটর ===
  const generateSinglePDF = (data: any) => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.width;
    const pageHeight = doc.internal.pageSize.height;
    const toUpper = (str: any) => (str ? String(str).toUpperCase() : "");

    const imgBn = new Image(); const imgEn = new Image();
    imgBn.src = "/images/bn.png"; imgEn.src = "/images/en.png";
    try {
        doc.addImage(imgBn, "PNG", 15, 10, 25, 25);
        doc.addImage(imgEn, "PNG", pageWidth - 40, 10, 25, 25);
    } catch (e) {
        doc.setDrawColor(200); doc.rect(15, 10, 25, 25); doc.rect(pageWidth - 40, 10, 25, 25);
    }

    doc.setFont("helvetica", "bold"); doc.setTextColor(24, 119, 242); doc.setFontSize(24);
    doc.text("AL ISLAH INTERNATIONAL", pageWidth / 2, 22, { align: "center" });
    doc.setFontSize(18); doc.text("RL-1628", pageWidth / 2, 29, { align: "center" });
    doc.setTextColor(0, 0, 0); doc.setFontSize(10); doc.setFont("helvetica", "normal");
    doc.text("KA-09, KURATOLI, KHILKHET, DHAKA -1229 BANGLADESH.", pageWidth / 2, 36, { align: "center" });
    doc.text("PHONE: 09647-160160 | E-MAIL: INFO@ALISLAHINT.COM", pageWidth / 2, 41, { align: "center" });
    doc.text("WEBSITE: ALISLAHINT.COM", pageWidth / 2, 46, { align: "center" });
    doc.setDrawColor(24, 119, 242); doc.setLineWidth(0.5); doc.line(15, 50, pageWidth - 15, 50);

    doc.setFontSize(14); doc.setFont("helvetica", "bold"); doc.setTextColor(24, 119, 242);
    doc.text("INTERVIEW APPOINTMENT", pageWidth / 2, 60, { align: "center" });

    const submissionId = `AI-${data.id}-${new Date().getFullYear()}`;
    const tableBody =[
        ["SUBMISSION ID", submissionId],["CANDIDATE NAME", toUpper(data.name)],["MOBILE NUMBER", toUpper(data.mobile)],["PASSPORT NUMBER", toUpper(data.passport)],["COUNTRY", toUpper(data.country)],["JOB CATEGORY", toUpper(data.job)],["APPOINTMENT DATE", toUpper(data.appointment_date)],["APPOINTMENT TIME", toUpper(data.appointment_time)],["STAFF REFERENCE", toUpper(data.staff_ref)]
    ];

    autoTable(doc, {
        startY: 65, body: tableBody, theme: 'grid',
        styles: { fontSize: 10, cellPadding: 4, lineColor:[200, 200, 200], textColor:[50, 50, 50] },
        columnStyles: { 0: { fontStyle: 'bold', cellWidth: 70, fillColor:[240, 245, 255], textColor:[24, 119, 242] }, 1: { textColor:[0, 0, 0], fontStyle: "bold" } },
    });

    const finalY = (doc as any).lastAutoTable.finalY + 10;
    doc.setFillColor(231, 243, 255); doc.setDrawColor(24, 119, 242);  
    doc.roundedRect(15, finalY, pageWidth - 30, 25, 3, 3, "FD");
    doc.setFontSize(11); doc.setFont("helvetica", "bold"); doc.setTextColor(24, 119, 242);
    doc.text("INTERVIEW LOCATION:", 20, finalY + 8);
    doc.setFontSize(9); doc.setTextColor(0, 0, 0);
    const locationText = "DHAKA, KURIL BISHWA ROAD , 300 FEET ROAD, KURA TOLI, SARKER BARI AL-NOOR JAME MOSQUE NEAR OFFICE AL ISLAH INTERNATIONAL RL-1628";
    const splitText = doc.splitTextToSize(locationText, pageWidth - 45);
    doc.text(splitText, 20, finalY + 14);

    const footerY = pageHeight - 45;
    doc.setFontSize(10); doc.setFont("helvetica", "bold"); doc.text("IMPORTANT INSTRUCTIONS:", 15, footerY);
    doc.setFontSize(9); doc.setFont("helvetica", "normal");
    doc.text("1. PLEASE BRING THIS ENTRY PASS ALONG WITH YOUR ORIGINAL PASSPORT.", 15, footerY + 6);
    doc.text("2. ARRIVE AT THE OFFICE AT LEAST 15 MINUTES BEFORE YOUR SCHEDULED TIME.", 15, footerY + 12);
    const sigY = pageHeight - 15;
    doc.line(pageWidth - 70, sigY, pageWidth - 20, sigY);
    doc.text("AUTHORIZATION SIGNATURE", pageWidth - 45, sigY + 5, { align: "center" });

    doc.save(`APPOINTMENT_${toUpper(data.name)}.pdf`);
  };

  // === ৩. ডাটাবেসে নতুন ইন্টারভিউ সেভ করা ===
  const handleSubmit = async (e: any) => {
    e.preventDefault();
    const form = e.target;
    const newData = {
      name: form.name.value, 
      mobile: form.mobile.value, 
      passport: form.passport.value,
      country: form.country.value, 
      job: form.job.value, 
      staff_ref: currentUser?.name || "Remote Staff",
      appointment_date: appointmentDate, 
      appointment_time: fixedTime, 
      result: "Pending" 
    };
    
    const { data, error } = await supabase.from('interview_list').insert([newData]).select();
    
    if (!error) { 
        await logActivity('ADD', 'Remote Interview', `Remote staff ${newData.staff_ref} booked interview for ${newData.name}`);
        setFormData(data[0]); 
        generateSinglePDF(data[0]); 
        setIsModalOpen(false); 
        setIsSuccessModalOpen(true); 
        fetchData(); 
    } else { 
        alert("Error: " + error.message); 
    }
  };

  // === ৪. হেড অফিসে হ্যান্ডওভার (Send to HQ) ===
  const handleSendToHQ = async (id: number) => {
    const candidate = interviews.find(i => i.id === id);
    if (confirm(`Is ${candidate?.name} currently present at the Head Office? \n\nClicking 'OK' will transfer it to the HQ Front Desk.`)) {
      
      const { error } = await supabase.from('interview_list').update({ result: 'Sent to HQ' }).eq('id', id);
      
      if(!error) {
          await logActivity('UPDATE', 'HQ Handover', `Remote staff sent ${candidate?.name} to Head Office.`);
          alert("✅ Successfully transferred to Head Office! The record is now locked.");
          fetchData(); 
      } else {
          alert("Error: " + error.message);
      }
    }
  };

  const handleCountryChange = (e: any) => {
    const country = e.target.value; 
    setSelectedCountry(country);
    
    const jobs = workCategories.filter(item => item.country === country);
    setAvailableJobs(jobs); 
    
    const hasFoodDelivery = jobs.some(j => j.trade === "Food Delivery Car");
    setSelectedJob(hasFoodDelivery ? "Food Delivery Car" : (jobs.length > 0 ? jobs[0].trade : "")); 
  };

  const sendWhatsApp = () => {
    if (!formData) return;
    const message = `Assalamu Alaikum ${formData.name},\nYour Interview Appointment is Confirmed.\n\nDestination: ${formData.country}\nJob: ${formData.job}\nDate: ${formData.appointment_date}\nTime: ${formData.appointment_time}\n\nLocation: KA-09, Kuratoli, Khilkhet, Dhaka-1229.\nPlease bring your original passport.\n\nThank you,\nAl Islah International`;
    window.open(`https://wa.me/88${formData.mobile}?text=${encodeURIComponent(message)}`, '_blank');
    setIsSuccessModalOpen(false);
  };

  const uniqueCountries = Array.from(new Set(workCategories.map((item: any) => item.country)));

  const scheduledCount = interviews.filter(i => i.result !== "Sent to HQ" && i.result !== "PASSED" && i.result !== "FAILED").length;
  const sentCount = interviews.filter(i => i.result === "Sent to HQ" || i.result === "PASSED" || i.result === "FAILED").length;

  // ==========================================
  // RESPONSIVE UI
  // ==========================================
  return (
    <div className="animate-in fade-in duration-500 font-sans pb-20 w-full relative">
      
      {/* === পেজ হেডার === */}
      <div className="mb-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">WORKSPACE</p>
            <h1 className="text-2xl md:text-3xl font-black text-slate-800">
                My Interviews <span className="bg-purple-100 text-purple-700 px-2 py-0.5 rounded-md text-sm ml-2">{interviews.length}</span>
            </h1>
        </div>
        
        {/* Book New Button */}
        <button 
            onClick={() => { 
                setIsModalOpen(true); 
                setSelectedCountry("Saudi Arabia"); 
                
                const jobs = workCategories.filter((item:any) => item.country === "Saudi Arabia");
                setAvailableJobs(jobs);
                
                const hasFoodDelivery = jobs.some(j => j.trade === "Food Delivery Car");
                setSelectedJob(hasFoodDelivery ? "Food Delivery Car" : (jobs.length > 0 ? jobs[0].trade : ""));
                
                setAppointmentDate(getTwoDaysLater());
            }} 
            className="w-full sm:w-auto bg-purple-600 text-white px-6 py-3.5 rounded-2xl font-black shadow-lg shadow-purple-200 hover:bg-purple-700 transition active:scale-95 flex items-center justify-center gap-2 text-xs uppercase tracking-widest"
        >
            <span>📅</span> Book New Interview
        </button>
      </div>

      {/* === স্ট্যাটাস সামারি কার্ড === */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
        <div className="bg-white p-6 rounded-[1.5rem] shadow-sm border border-slate-100 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Upcoming / Scheduled</p>
            <h2 className="text-3xl font-black text-slate-800 mt-1">{scheduledCount} <span className="text-sm text-slate-400 font-bold">Candidates</span></h2>
          </div>
          <div className="w-14 h-14 bg-orange-50 text-orange-500 rounded-2xl flex items-center justify-center text-3xl shadow-sm border border-orange-100">📅</div>
        </div>
        <div className="bg-white p-6 rounded-[1.5rem] shadow-sm border border-slate-100 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Sent to Head Office</p>
            <h2 className="text-3xl font-black text-slate-800 mt-1">{sentCount} <span className="text-sm text-slate-400 font-bold">Candidates</span></h2>
          </div>
          <div className="w-14 h-14 bg-green-50 text-green-500 rounded-2xl flex items-center justify-center text-3xl shadow-sm border border-green-100">🏢</div>
        </div>
      </div>

      {/* ==========================================
          DESKTOP VIEW TABLE
      ========================================== */}
      <div className="hidden md:block bg-white rounded-[2rem] shadow-[0_10px_40px_rgba(0,0,0,0.03)] border border-slate-100 overflow-hidden">
        <div className="p-6 border-b border-slate-50 bg-slate-50/50">
            <h2 className="text-sm font-black text-slate-800 uppercase tracking-widest">Appointment List</h2>
        </div>
        <div className="overflow-x-auto">
            <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="bg-white text-slate-400 font-black border-b border-slate-100 text-[10px] uppercase tracking-widest">
                    <tr>
                        <th className="px-6 py-5 w-16 text-center">SL</th>
                        <th className="px-6 py-5">Candidate Info</th>
                        <th className="px-6 py-5">Job & Destination</th>
                        <th className="px-6 py-5 text-center">Schedule Details</th>
                        <th className="px-6 py-5 text-center">Action / HQ Handover</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                    {loading ? (
                        <tr><td colSpan={5} className="p-10 text-center text-slate-400 font-black tracking-widest uppercase animate-pulse">Loading Appointments...</td></tr>
                    ) : interviews.length === 0 ? (
                        <tr><td colSpan={5} className="p-10 text-center text-slate-400 font-black tracking-widest uppercase">No appointments found.</td></tr>
                    ) : interviews.map((item, index) => (
                        <tr key={item.id} className={`hover:bg-slate-50 transition duration-150 ${item.result === "Sent to HQ" || item.result === "PASSED" || item.result === "FAILED" ? "bg-slate-50/50" : ""}`}>
                            <td className="px-6 py-5 text-slate-300 font-mono font-black text-center">{index + 1}</td>
                            
                            {/* ১. কাস্টমার ইনফো */}
                            <td className="px-6 py-5">
                                <div className="flex flex-col">
                                    <span className="font-black text-slate-800 uppercase">{item.name}</span>
                                    <span className="text-xs font-bold text-slate-500 mt-0.5">📱 {item.mobile}</span>
                                    <span className="text-[10px] font-mono font-bold text-purple-600 mt-0.5">🛂 {item.passport}</span>
                                </div>
                            </td>

                            {/* ২. জব এবং কান্ট্রি */}
                            <td className="px-6 py-5">
                                <div className="flex flex-col">
                                    <span className="font-bold text-slate-700">{item.job}</span>
                                    <span className="text-[10px] bg-slate-100 font-bold text-slate-500 px-2 py-0.5 rounded-md w-fit mt-1 uppercase tracking-widest">{item.country}</span>
                                </div>
                            </td>

                            {/* ৩. শিডিউল ডেট ও টাইম */}
                            <td className="px-6 py-5 text-center">
                                <div className="bg-white px-3 py-2 rounded-xl border border-slate-200 inline-block shadow-sm">
                                    <span className="block font-black text-slate-800">{item.appointment_date}</span>
                                    <span className="block text-[10px] font-bold text-slate-400 mt-0.5 uppercase tracking-widest">{item.appointment_time}</span>
                                </div>
                            </td>

                            {/* ৪. হেড অফিস হ্যান্ডওভার বাটন */}
                            <td className="px-6 py-5">
                                <div className="flex flex-col items-center gap-2">
                                    {item.result === "Sent to HQ" || item.result === "PASSED" || item.result === "FAILED" ? (
                                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-black tracking-widest uppercase bg-green-50 text-green-600 border border-green-100">
                                            🔒 Handed over to HQ
                                        </span>
                                    ) : (
                                        <>
                                            <button 
                                                onClick={() => handleSendToHQ(item.id)}
                                                className="bg-slate-900 hover:bg-slate-800 text-white px-5 py-2.5 rounded-xl text-xs font-black transition shadow-md active:scale-95 flex items-center justify-center gap-2 w-36 tracking-widest uppercase"
                                            >
                                                🏢 Send to HQ
                                            </button>
                                            <button 
                                                onClick={() => generateSinglePDF(item)}
                                                className="text-blue-600 bg-blue-50 px-3 py-1.5 rounded-lg text-[10px] font-bold hover:bg-blue-100 transition tracking-widest uppercase"
                                            >
                                                📄 Download Pass
                                            </button>
                                        </>
                                    )}
                                </div>
                            </td>

                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
      </div>

      {/* ==========================================
          MOBILE CARD VIEW (PREMIUM UI)
      ========================================== */}
      <div className="md:hidden flex flex-col gap-4">
        {loading ? (
             <div className="text-center py-20 text-slate-400 font-black tracking-widest uppercase flex flex-col items-center gap-3">
                 <Loader2 className="w-8 h-8 animate-spin text-purple-600" />
                 Loading Appointments...
             </div>
        ) : interviews.length === 0 ? (
            <div className="text-center py-20 flex flex-col items-center gap-3 opacity-50 bg-white rounded-[2rem] border border-slate-100 border-dashed">
                <span className="text-5xl mb-2">📭</span>
                <p className="text-slate-500 font-black text-lg uppercase tracking-widest">No Appointments</p>
            </div>
        ) : interviews.map((item) => (
            <div key={item.id} className="bg-white p-6 rounded-[2rem] shadow-lg shadow-purple-900/5 border border-purple-50 relative flex flex-col gap-4">
                
                {/* Top: Status Badge */}
                <div className="flex justify-between items-start">
                    <span className={`px-2.5 py-1 rounded-md text-[9px] font-black uppercase tracking-widest shadow-sm border ${item.result === 'Sent to HQ' || item.result === 'PASSED' || item.result === 'FAILED' ? 'bg-green-50 text-green-700 border-green-100' : 'bg-orange-50 text-orange-700 border-orange-100'}`}>
                        {item.result === 'Sent to HQ' || item.result === 'PASSED' || item.result === 'FAILED' ? '🔒 Handed Over to HQ' : '📅 Scheduled Interview'}
                    </span>
                </div>

                {/* Middle: Candidate Info */}
                <div>
                    <h3 className="font-black text-slate-800 uppercase text-xl leading-tight tracking-tight mb-1">{item.name}</h3>
                    <p className="text-purple-600 font-mono font-black text-sm">📱 {item.mobile}</p>
                    <p className="text-slate-500 font-mono font-bold text-xs mt-0.5">🛂 {item.passport}</p>
                </div>

                {/* Info Grid (Job & Schedule) */}
                <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                     <div className="flex flex-col">
                         <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Job & Dest.</span>
                         <span className="font-bold text-slate-700 text-xs truncate pr-2">{item.job}</span>
                         <span className="font-bold text-slate-500 text-[10px] uppercase mt-0.5 tracking-wider">{item.country}</span>
                     </div>
                     <div className="flex flex-col pl-3 border-l border-slate-200">
                         <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Schedule</span>
                         <span className="font-black text-slate-800 text-xs">{item.appointment_date}</span>
                         <span className="font-bold text-slate-500 text-[10px] uppercase mt-0.5 tracking-wider">{item.appointment_time}</span>
                     </div>
                </div>

                {/* Action Buttons */}
                <div className="mt-1 flex flex-col gap-2.5">
                    {item.result === "Sent to HQ" || item.result === "PASSED" || item.result === "FAILED" ? (
                         <button onClick={() => generateSinglePDF(item)} className="w-full text-blue-600 bg-blue-50 hover:bg-blue-100 py-3.5 rounded-xl text-xs font-black uppercase tracking-widest transition active:scale-95 flex items-center justify-center gap-2">
                            📄 Download Pass
                         </button>
                    ) : (
                        <div className="grid grid-cols-1 gap-2.5">
                            <button onClick={() => handleSendToHQ(item.id)} className="w-full bg-slate-900 hover:bg-slate-800 text-white py-4 rounded-xl text-xs font-black shadow-lg transition active:scale-95 flex items-center justify-center gap-2 uppercase tracking-widest">
                                🏢 Send to Head Office
                            </button>
                            <button onClick={() => generateSinglePDF(item)} className="w-full text-blue-600 bg-blue-50 hover:bg-blue-100 py-3.5 rounded-xl text-xs font-black uppercase tracking-widest transition active:scale-95 flex items-center justify-center gap-2 border border-blue-100">
                                📄 Download Entry Pass
                            </button>
                        </div>
                    )}
                </div>
            </div>
        ))}
      </div>

      {/* ==========================================
          MODALS
      ========================================== */}
      
      {/* === Booking Modal === */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
            <div className="bg-white w-full max-w-lg rounded-[2rem] shadow-2xl overflow-hidden my-auto animate-in zoom-in duration-300">
                <div className="bg-slate-900 p-6 text-white flex justify-between items-center">
                    <span className="font-black uppercase tracking-widest text-xs">Book New Interview</span>
                    <button onClick={() => setIsModalOpen(false)} className="text-white hover:text-red-400 transition text-2xl">✕</button>
                </div>
                <form onSubmit={handleSubmit} className="p-6 md:p-8 space-y-5 bg-white">
                    <div className="space-y-1.5">
                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Candidate Name *</label>
                        <input required name="name" className="w-full border-2 border-slate-100 p-3.5 md:p-4 rounded-2xl outline-none focus:border-purple-500 bg-slate-50 focus:bg-white transition font-bold text-slate-700 text-sm" placeholder="Full Name" />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Mobile No *</label>
                            <input required name="mobile" className="w-full border-2 border-slate-100 p-3.5 md:p-4 rounded-2xl outline-none focus:border-purple-500 bg-slate-50 focus:bg-white transition font-bold text-slate-700 text-sm" placeholder="017..." />
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Passport No *</label>
                            <input required name="passport" className="w-full border-2 border-slate-100 p-3.5 md:p-4 rounded-2xl outline-none focus:border-purple-500 bg-slate-50 focus:bg-white transition font-mono font-bold text-slate-700 text-sm" placeholder="E0..." />
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Destination *</label>
                            <select required name="country" value={selectedCountry} onChange={handleCountryChange} className="w-full border-2 border-slate-100 p-3.5 md:p-4 rounded-2xl bg-slate-50 focus:bg-white font-bold text-slate-700 outline-none appearance-none cursor-pointer transition text-sm">
                                {uniqueCountries.map((c:any, i:number) => <option key={i} value={c}>{c}</option>)}
                            </select>
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Job Trade *</label>
                            <select required name="job" value={selectedJob} onChange={(e) => setSelectedJob(e.target.value)} className="w-full border-2 border-slate-100 p-3.5 md:p-4 rounded-2xl bg-slate-50 focus:bg-white font-bold text-slate-700 outline-none appearance-none cursor-pointer transition text-sm">
                                {availableJobs.map((j:any, i:number) => <option key={i} value={j.trade}>{j.trade}</option>)}
                            </select>
                        </div>
                    </div>
                    <div className="space-y-1.5">
                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Appointment Date *</label>
                        <input type="date" value={appointmentDate} onChange={(e) => setAppointmentDate(e.target.value)} className="w-full border-2 border-slate-100 p-3.5 md:p-4 rounded-2xl bg-slate-50 focus:bg-white transition font-black text-slate-800 outline-none cursor-pointer text-sm" />
                    </div>
                    <button type="submit" className="w-full bg-purple-600 text-white py-4 md:py-5 mt-2 rounded-2xl font-black shadow-lg shadow-purple-200 hover:bg-purple-700 transition uppercase tracking-widest text-xs active:scale-95">Confirm & Download Pass</button>
                </form>
            </div>
        </div>
      )}

      {/* === WhatsApp Success Modal === */}
      {isSuccessModalOpen && formData && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm">
            <div className="bg-white p-8 rounded-[2.5rem] text-center max-w-sm w-full shadow-2xl animate-in zoom-in duration-300">
                <div className="w-20 h-20 bg-green-50 text-green-500 rounded-full flex items-center justify-center mx-auto mb-6 border-4 border-white shadow-md"><span className="text-4xl">✅</span></div>
                <h3 className="text-2xl font-black mb-2 text-slate-800">Booking Confirmed!</h3>
                <p className="text-sm text-slate-500 mb-8 font-medium">Entry pass has been generated and saved to the database.</p>
                <div className="flex flex-col gap-3">
                    <button onClick={sendWhatsApp} className="bg-[#25D366] text-white py-4 rounded-2xl w-full font-black shadow-lg hover:bg-[#1DA851] transition flex items-center justify-center gap-2 uppercase text-xs active:scale-95"><span>📲</span> Send to WhatsApp</button>
                    <button onClick={() => setIsSuccessModalOpen(false)} className="bg-slate-100 text-slate-600 py-4 rounded-2xl w-full font-bold hover:bg-slate-200 transition uppercase text-[10px] tracking-widest">Close Menu</button>
                </div>
            </div>
        </div>
      )}
    </div>
  );
}