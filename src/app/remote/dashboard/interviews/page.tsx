"use client";

import { useState, useEffect, useCallback } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activityLogger";
import { Loader2, CalendarClock, Building2, Stethoscope, CheckCircle2 } from "lucide-react";

const getTwoDaysLater = () => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

export default function CustomerArrivalsPage() {
  const [customers, setCustomers] = useState<any[]>([]);
  const[workCategories, setWorkCategories] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const[staffPhone, setStaffPhone] = useState(""); 
  const [loading, setLoading] = useState(true);

  const[isModalOpen, setIsModalOpen] = useState(false);
  const [isSuccessModalOpen, setIsSuccessModalOpen] = useState(false);

  const [selectedCountry, setSelectedCountry] = useState("Saudi Arabia");
  const [selectedJob, setSelectedJob] = useState("Food Delivery Car"); 
  const[availableJobs, setAvailableJobs] = useState<any[]>([]);
  
  const [appointmentDate, setAppointmentDate] = useState(getTwoDaysLater());
  const fixedTime = "10:00 AM"; 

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
    
    const staffName = user?.name || "Remote Staff"; 

    let phoneOfStaff = "";
    const { data: sData } = await supabase.from('staff_list').select('phone').eq('username', user?.username).maybeSingle();
    if (sData && sData.phone) phoneOfStaff = sData.phone;
    setStaffPhone(phoneOfStaff);

    // 🎯 Fetching from interview_list but treating it as Customer Arrivals
    const { data: iData, error } = await supabase
        .from('interview_list')
        .select('*')
        .eq('staff_ref', staffName)
        .order('id', { ascending: false });

    if (!error && iData) {
        setCustomers(iData);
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
  },[fetchData]);

  // 🎯 Office Appointment PDF Generator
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
    doc.text("OFFICE APPOINTMENT & MEDICAL PASS", pageWidth / 2, 60, { align: "center" }); // 🎯 Changed Title

    const submissionId = `AI-${data.id}-${new Date().getFullYear()}`;
    const tableBody =[
        ["SUBMISSION ID", submissionId],["CANDIDATE NAME", toUpper(data.name)],["MOBILE NUMBER", toUpper(data.mobile)],["PASSPORT NUMBER", toUpper(data.passport)],["COUNTRY", toUpper(data.country)],["JOB CATEGORY", toUpper(data.job)],["EXPECTED ARRIVAL DATE", toUpper(data.appointment_date)],["REPORTING TIME", "10:00 AM"],["STAFF REFERENCE", toUpper(data.staff_ref)]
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
    doc.text("OFFICE LOCATION:", 20, finalY + 8);
    doc.setFontSize(9); doc.setTextColor(0, 0, 0);
    const locationText = "DHAKA, KURIL BISHWA ROAD , 300 FEET ROAD, KURA TOLI, SARKER BARI AL-NOOR JAME MOSQUE NEAR OFFICE AL ISLAH INTERNATIONAL RL-1628";
    const splitText = doc.splitTextToSize(locationText, pageWidth - 45);
    doc.text(splitText, 20, finalY + 14);

    const footerY = pageHeight - 45;
    doc.setFontSize(10); doc.setFont("helvetica", "bold"); doc.text("IMPORTANT INSTRUCTIONS:", 15, footerY);
    doc.setFontSize(9); doc.setFont("helvetica", "normal");
    doc.text("1. PLEASE BRING THIS ENTRY PASS ALONG WITH YOUR ORIGINAL PASSPORT.", 15, footerY + 6);
    doc.text("2. YOU MUST BRING SUFFICIENT FUNDS FOR YOUR MEDICAL CHECKUP.", 15, footerY + 12); // 🎯 Updated Instruction
    const sigY = pageHeight - 15;
    doc.line(pageWidth - 70, sigY, pageWidth - 20, sigY);
    doc.text("AUTHORIZATION SIGNATURE", pageWidth - 45, sigY + 5, { align: "center" });

    doc.save(`APPOINTMENT_${toUpper(data.name)}.pdf`);
  };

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
    
    if (!error && data) { 
        await logActivity('ADD', 'Customer Scheduled', `Remote staff ${newData.staff_ref} scheduled arrival for ${newData.name}`);
        
        // 🚀 🎯 Updated WhatsApp Message for Office/Medical Arrival
        const confirmMsg = `🎉 *অফিস ভিজিট কনফার্মেশন!*\n\nহ্যালো *${newData.name}*,\nআপনার অফিস ভিজিট ও মেডিকেল প্রক্রিয়ার জন্য অ্যাপয়েন্টমেন্ট কনফার্ম করা হয়েছে। 🚀\n\n📌 *গন্তব্য:* ${newData.country}\n💼 *জব ক্যাটাগরি:* ${newData.job}\n📅 *আসার তারিখ:* ${newData.appointment_date}\n⏰ *রিপোর্টিং সময়:* সকাল ১০:০০ টা\n\n🏢 *আমাদের ঠিকানা:* KA-09, Kuratoli, Khilkhet, Dhaka-1229.\n🗺️ *গুগল ম্যাপ:* https://maps.app.goo.gl/uFhpk9eBA45J6cnY7\n\n⚠️ *জরুরি নির্দেশনা:*\nঅফিসে আসার সময় অবশ্যই আপনার *মূল পাসপোর্ট (Original Passport)* এবং মেডিকেলের টাকা সাথে নিয়ে আসবেন।\n\n📞 *আপনার যেকোনো প্রয়োজনে যোগাযোগ করুন:*\nনাম: ${newData.staff_ref}\nমোবাইল: ${staffPhone}\n\nধন্যবাদ!\nAL ISLAH INTERNATIONAL (RL-1628)`;
        
        await sendWhatsAppMessage(newData.mobile, confirmMsg);

        generateSinglePDF(data[0]); 
        
        setIsModalOpen(false); 
        setIsSuccessModalOpen(true); 
        fetchData(); 
    } else { 
        alert("Error: " + error?.message); 
    }
  };

  const handleSendToHQ = async (id: number) => {
    const customer = customers.find(c => c.id === id);
    if (confirm(`Is ${customer?.name} arriving or already at the Head Office? \n\nClicking 'OK' will notify HQ. Once they pass Medical, your commission will be unlocked.`)) {
      
      const { error } = await supabase.from('interview_list').update({ result: 'Sent to HQ' }).eq('id', id);
      
      if(!error) {
          await logActivity('UPDATE', 'HQ Handover', `Remote staff sent ${customer?.name} to Head Office for Medical.`);
          alert("✅ Successfully updated! Waiting for HQ to mark them as 'Medical Fit'.");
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

  const uniqueCountries = Array.from(new Set(workCategories.map((item: any) => item.country)));
  
  // 🎯 Simplified Stats
  const scheduledCount = customers.filter(c => c.result === "Pending").length;
  const arrivedCount = customers.filter(c => c.result === "Sent to HQ").length;
  const fitCount = customers.filter(c => c.result === "PASSED" || c.result === "Withdraw Requested" || c.result === "Commission Cleared").length;

  return (
    <div className="animate-in fade-in duration-500 font-sans pb-20 w-full relative">
      
      <div className="mb-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">WORKSPACE</p>
            <h1 className="text-2xl md:text-3xl font-black text-slate-800">
                Customer Arrivals <span className="bg-blue-100 text-blue-700 px-2 py-0.5 rounded-md text-sm ml-2">{customers.length}</span>
            </h1>
        </div>
        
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
            className="w-full sm:w-auto bg-blue-600 text-white px-6 py-3.5 rounded-2xl font-black shadow-lg shadow-blue-200 hover:bg-blue-700 transition active:scale-95 flex items-center justify-center gap-2 text-xs uppercase tracking-widest"
        >
            <span>📅</span> Schedule Arrival
        </button>
      </div>

      {/* 🎯 Updated Stats UI */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <div className="bg-white p-6 rounded-[1.5rem] shadow-sm border border-slate-100 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Scheduled to Arrive</p>
            <h2 className="text-3xl font-black text-slate-800 mt-1">{scheduledCount}</h2>
          </div>
          <div className="w-14 h-14 bg-orange-50 text-orange-500 rounded-2xl flex items-center justify-center text-3xl shadow-sm border border-orange-100"><CalendarClock size={28}/></div>
        </div>
        <div className="bg-white p-6 rounded-[1.5rem] shadow-sm border border-slate-100 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Sent to HQ</p>
            <h2 className="text-3xl font-black text-slate-800 mt-1">{arrivedCount}</h2>
          </div>
          <div className="w-14 h-14 bg-purple-50 text-purple-500 rounded-2xl flex items-center justify-center text-3xl shadow-sm border border-purple-100"><Building2 size={28}/></div>
        </div>
        <div className="bg-white p-6 rounded-[1.5rem] shadow-sm border border-slate-100 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Medical Fit (Commission)</p>
            <h2 className="text-3xl font-black text-slate-800 mt-1">{fitCount}</h2>
          </div>
          <div className="w-14 h-14 bg-green-50 text-green-500 rounded-2xl flex items-center justify-center text-3xl shadow-sm border border-green-100"><Stethoscope size={28}/></div>
        </div>
      </div>

      {/* Desktop Table View */}
      <div className="hidden md:block bg-white rounded-[2rem] shadow-[0_10px_40px_rgba(0,0,0,0.03)] border border-slate-100 overflow-hidden w-full">
        <div className="p-6 border-b border-slate-50 bg-slate-50/50">
            <h2 className="text-sm font-black text-slate-800 uppercase tracking-widest">Customer List</h2>
        </div>
        <div className="overflow-x-auto">
            <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="bg-white text-slate-400 font-black border-b border-slate-100 text-[10px] uppercase tracking-widest">
                    <tr>
                        <th className="px-6 py-5 w-16 text-center">SL</th>
                        <th className="px-6 py-5">Customer Info</th>
                        <th className="px-6 py-5">Job & Destination</th>
                        <th className="px-6 py-5 text-center">Arrival Date</th>
                        <th className="px-6 py-5 text-center">Status / Action</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                    {loading ? (
                        <tr><td colSpan={5} className="p-10 text-center text-slate-400 font-black tracking-widest uppercase animate-pulse">Loading Customers...</td></tr>
                    ) : customers.length === 0 ? (
                        <tr><td colSpan={5} className="p-10 text-center text-slate-400 font-black tracking-widest uppercase">No customers found.</td></tr>
                    ) : customers.map((item, index) => (
                        <tr key={item.id} className={`hover:bg-slate-50 transition duration-150 ${item.result === "Sent to HQ" || item.result === "PASSED" || item.result === "FAILED" ? "bg-slate-50/50" : ""}`}>
                            <td className="px-6 py-5 text-slate-300 font-mono font-black text-center">{index + 1}</td>
                            
                            <td className="px-6 py-5">
                                <div className="flex flex-col">
                                    <span className="font-black text-slate-800 uppercase">{item.name}</span>
                                    <span className="text-xs font-bold text-slate-500 mt-0.5">📱 {item.mobile}</span>
                                    <span className="text-[10px] font-mono font-bold text-blue-600 mt-0.5">🛂 {item.passport}</span>
                                </div>
                            </td>

                            <td className="px-6 py-5">
                                <div className="flex flex-col">
                                    <span className="font-bold text-slate-700">{item.job}</span>
                                    <span className="text-[10px] bg-slate-100 font-bold text-slate-500 px-2 py-0.5 rounded-md w-fit mt-1 uppercase tracking-widest">{item.country}</span>
                                </div>
                            </td>

                            <td className="px-6 py-5 text-center">
                                <div className="bg-white px-3 py-2 rounded-xl border border-slate-200 inline-block shadow-sm">
                                    <span className="block font-black text-slate-800">{item.appointment_date}</span>
                                </div>
                            </td>

                            <td className="px-6 py-5">
                                <div className="flex flex-col items-center gap-2">
                                    {item.result === "Sent to HQ" ? (
                                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-black tracking-widest uppercase bg-purple-50 text-purple-600 border border-purple-100">
                                            🏢 Sent to HQ
                                        </span>
                                    ) : item.result === "PASSED" || item.result === "Withdraw Requested" || item.result === "Commission Cleared" ? (
                                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-black tracking-widest uppercase bg-green-50 text-green-600 border border-green-100">
                                            ✅ Medical Fit (Commission Unlocked)
                                        </span>
                                    ) : (
                                        <>
                                            <button 
                                                onClick={() => handleSendToHQ(item.id)}
                                                className="bg-slate-900 hover:bg-slate-800 text-white px-5 py-2.5 rounded-xl text-xs font-black transition shadow-md active:scale-95 flex items-center justify-center gap-2 w-48 tracking-widest uppercase"
                                            >
                                                ✈️ Send to HQ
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

      {/* Mobile Card View */}
      <div className="md:hidden flex flex-col gap-4 mt-4">
          {loading ? (
              <div className="text-center py-20 text-slate-400 font-black tracking-widest uppercase flex flex-col items-center gap-3">
                  <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
                  Loading Customers...
              </div>
          ) : customers.length === 0 ? (
              <div className="text-center py-20 flex flex-col items-center gap-3 opacity-50 bg-white rounded-[2rem] border border-slate-100 border-dashed">
                  <span className="text-5xl mb-2">📭</span>
                  <p className="text-slate-500 font-black text-sm uppercase tracking-widest">No Customers</p>
              </div>
          ) : customers.map((item) => (
              <div key={item.id} className="bg-white p-6 rounded-[2rem] shadow-lg shadow-blue-900/5 border border-blue-50 relative flex flex-col gap-4">
                  
                  <div className="flex justify-between items-start">
                      <span className={`px-2.5 py-1 rounded-md text-[9px] font-black uppercase tracking-widest shadow-sm border ${item.result === 'Sent to HQ' ? 'bg-purple-50 text-purple-700 border-purple-100' : item.result === 'PASSED' || item.result === 'Withdraw Requested' || item.result === 'Commission Cleared' ? 'bg-green-50 text-green-700 border-green-100' : 'bg-orange-50 text-orange-700 border-orange-100'}`}>
                          {item.result === 'Sent to HQ' ? '🏢 Processing at HQ' : item.result === 'PASSED' || item.result === 'Withdraw Requested' || item.result === 'Commission Cleared' ? '✅ Medical Fit (Commissioned)' : '📅 Scheduled Arrival'}
                      </span>
                  </div>

                  <div>
                      <h3 className="font-black text-slate-800 uppercase text-xl leading-tight tracking-tight mb-1">{item.name}</h3>
                      <p className="text-blue-600 font-mono font-black text-sm">📱 {item.mobile}</p>
                      <p className="text-slate-500 font-mono font-bold text-xs mt-0.5">🛂 {item.passport}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                       <div className="flex flex-col">
                           <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Job & Dest.</span>
                           <span className="font-bold text-slate-700 text-xs truncate pr-2">{item.job}</span>
                           <span className="font-bold text-slate-500 text-[10px] uppercase mt-0.5 tracking-wider">{item.country}</span>
                       </div>
                       <div className="flex flex-col pl-3 border-l border-slate-200">
                           <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Arrival Date</span>
                           <span className="font-black text-slate-800 text-xs">{item.appointment_date}</span>
                       </div>
                  </div>

                  {item.result === 'Sent to HQ' || item.result === 'PASSED' || item.result === 'Withdraw Requested' || item.result === 'Commission Cleared' ? (
                       <button onClick={() => generateSinglePDF(item)} className="w-full text-blue-600 bg-blue-50 hover:bg-blue-100 py-3.5 rounded-xl text-xs font-black uppercase tracking-widest transition active:scale-95 flex items-center justify-center gap-2">
                          📄 Download Pass
                       </button>
                  ) : (
                      <div className="grid grid-cols-1 gap-2.5">
                          <button onClick={() => handleSendToHQ(item.id)} className="w-full bg-slate-900 hover:bg-slate-800 text-white py-4 rounded-xl text-xs font-black shadow-lg transition active:scale-95 flex items-center justify-center gap-2 uppercase tracking-widest">
                              ✈️ Send to HQ
                          </button>
                          <button onClick={() => generateSinglePDF(item)} className="w-full text-blue-600 bg-blue-50 hover:bg-blue-100 py-3.5 rounded-xl text-xs font-black uppercase tracking-widest transition active:scale-95 flex items-center justify-center gap-2 border border-blue-100">
                              📄 Download Entry Pass
                          </button>
                      </div>
                  )}
              </div>
          ))}
      </div>

      {/* Booking Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm overflow-y-auto">
            <div className="bg-white w-full max-w-lg rounded-[2rem] shadow-2xl overflow-hidden my-auto animate-in zoom-in duration-300">
                <div className="bg-blue-600 p-6 text-white flex justify-between items-center">
                    <span className="font-black uppercase tracking-widest text-xs">Schedule Customer Arrival</span>
                    <button onClick={() => setIsModalOpen(false)} className="text-white hover:text-red-200 transition text-2xl">✕</button>
                </div>
                <form onSubmit={handleSubmit} className="p-6 md:p-8 space-y-5 bg-white">
                    <div className="space-y-1.5">
                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Customer Name *</label>
                        <input required name="name" className="w-full border-2 border-slate-100 p-3.5 md:p-4 rounded-2xl outline-none focus:border-blue-500 bg-slate-50 focus:bg-white transition font-bold text-slate-700 text-sm" placeholder="Full Name" />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Mobile No *</label>
                            <input required name="mobile" className="w-full border-2 border-slate-100 p-3.5 md:p-4 rounded-2xl outline-none focus:border-blue-500 bg-slate-50 focus:bg-white transition font-bold text-slate-700 text-sm" placeholder="017..." />
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Passport No *</label>
                            <input required name="passport" className="w-full border-2 border-slate-100 p-3.5 md:p-4 rounded-2xl outline-none focus:border-blue-500 bg-slate-50 focus:bg-white transition font-mono font-bold text-slate-700 text-sm" placeholder="E0..." />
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
                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Expected Arrival Date *</label>
                        <input type="date" value={appointmentDate} onChange={(e) => setAppointmentDate(e.target.value)} className="w-full border-2 border-slate-100 p-3.5 md:p-4 rounded-2xl bg-slate-50 focus:bg-white transition font-black text-slate-800 outline-none cursor-pointer text-sm" />
                    </div>
                    <button type="submit" className="w-full bg-blue-600 text-white py-4 md:py-5 mt-2 rounded-2xl font-black shadow-lg shadow-blue-200 hover:bg-blue-700 transition uppercase tracking-widest text-xs active:scale-95">Confirm Customer Arrival</button>
                </form>
            </div>
        </div>
      )}

      {/* === API Success Modal === */}
      {isSuccessModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm">
            <div className="bg-white p-8 rounded-[2.5rem] text-center max-w-sm w-full shadow-2xl animate-in zoom-in duration-300">
                <div className="w-20 h-20 bg-green-50 text-green-500 rounded-full flex items-center justify-center mx-auto mb-6 border-4 border-white shadow-md"><span className="text-4xl">✅</span></div>
                <h3 className="text-2xl font-black mb-2 text-slate-800">Arrival Confirmed!</h3>
                <p className="text-sm text-slate-500 mb-8 font-medium">An automated WhatsApp confirmation message has been successfully sent to the customer.</p>
                <div className="flex flex-col gap-3">
                    <button onClick={() => setIsSuccessModalOpen(false)} className="bg-slate-100 text-slate-600 py-4 rounded-2xl w-full font-bold hover:bg-slate-200 transition uppercase text-[10px] tracking-widest">Close Window</button>
                </div>
            </div>
        </div>
      )}
    </div>
  );
}