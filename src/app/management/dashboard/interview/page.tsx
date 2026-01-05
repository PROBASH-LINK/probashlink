"use client";

import { useState, useEffect } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export default function InterviewPage() {
  
  // === স্টেটস ===
  const [interviews, setInterviews] = useState<any[]>([]);
  const [workCategories, setWorkCategories] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSuccessModalOpen, setIsSuccessModalOpen] = useState(false);
  const [formData, setFormData] = useState<any>(null);

  const [selectedCountry, setSelectedCountry] = useState("");
  const [availableJobs, setAvailableJobs] = useState<any[]>([]);
  const [selectedJobRate, setSelectedJobRate] = useState("");

  const fixedDate = "2026-01-03";
  const fixedTime = "10:00 AM";

  // === ১. ডাটা লোড ও ইউজার চেক ===
  useEffect(() => {
    // কারেন্ট ইউজার লোড
    const storedUser = localStorage.getItem("currentUser");
    if (storedUser) setCurrentUser(JSON.parse(storedUser));
    
    // ইন্টারভিউ লিস্ট লোড
    const storedInterviews = localStorage.getItem("interviewList");
    if (storedInterviews) setInterviews(JSON.parse(storedInterviews));

    // ওয়ার্ক ক্যাটাগরি লোড
    const storedCategories = localStorage.getItem("workCategories");
    if (storedCategories) setWorkCategories(JSON.parse(storedCategories));
    else {
      // ফলব্যাক ডাটা
      setWorkCategories([
        { country: "Saudi Arabia", trade: "Driver", rate: "450000" },
        { country: "Malaysia", trade: "Factory Worker", rate: "400000" }
      ]);
    }
  }, []);

  // === ২. ড্রপডাউন হ্যান্ডলার ===
  const handleCountryChange = (e: any) => {
    const country = e.target.value;
    setSelectedCountry(country);
    const jobs = workCategories.filter(item => item.country === country);
    setAvailableJobs(jobs);
    setSelectedJobRate("");
  };

  const handleJobChange = (e: any) => {
    const jobTitle = e.target.value;
    const jobInfo = availableJobs.find(j => j.trade === jobTitle);
    if (jobInfo) setSelectedJobRate(jobInfo.rate);
  };

  // === ৩. স্ট্যাটাস আপডেট হ্যান্ডলার (PASSED/FAILED) ===
  const handleResultChange = (id: number, result: string) => {
    const updatedList = interviews.map(item => 
        item.id === id ? { ...item, result: result } : item
    );
    setInterviews(updatedList);
    localStorage.setItem("interviewList", JSON.stringify(updatedList));

    if (result === "PASSED") {
      const candidate = interviews.find(item => item.id === id);
      if (candidate) {
        const categoryInfo = workCategories.find(c => c.country === candidate.country && c.trade === candidate.job);
        const amount = categoryInfo ? categoryInfo.rate : "0";

        const newPassport = {
            id: Date.now(),
            uniqueId: Math.floor(1000 + Math.random() * 9000).toString(),
            name: candidate.name,
            passportNo: candidate.passport,
            mobile: candidate.mobile,
            category: candidate.job,
            staff: candidate.staffRef,
            age: "", 
            date: new Date().toISOString().split('T')[0],
            amount: amount,
            paid: "0",
            due: amount,
            status: "Active" 
        };

        const existingPassports = JSON.parse(localStorage.getItem("passportList") || "[]");
        const isExist = existingPassports.some((p: any) => p.passportNo === candidate.passport);
            
        if (!isExist) {
          const updatedPassports = [newPassport, ...existingPassports];
          localStorage.setItem("passportList", JSON.stringify(updatedPassports));
          alert("Candidate PASSED! Added to Passport List automatically.");
        } else {
          alert("Candidate PASSED! (Note: Passport already exists in list)");
        }
      }
    }
  };

  // === ৪. PDF জেনারেশন ===
  const generatePDF = (data: any) => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.width;
    
    // Header
    doc.setFillColor(255, 255, 255);
    doc.setFontSize(26);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(243, 112, 33);
    doc.text("AL ISLAH", 15, 25);
    const textWidth = doc.getTextWidth("AL ISLAH");
    doc.setTextColor(33, 50, 94);
    doc.text("INTERNATIONAL", 15 + textWidth + 2, 25);

    // Table
    const tableData = [
      ["Client Name", data.name.toUpperCase()],
      ["Mobile", data.mobile],
      ["Passport No", data.passport],
      ["Country", data.country],
      ["Job", data.job],
      ["Date", fixedDate + " | " + fixedTime],
      ["Staff Ref", data.staffRef],
    ];

    autoTable(doc, {
      startY: 50,
      head: [['Field', 'Details']],
      body: tableData,
      theme: 'grid',
    });

    doc.save(`Appointment_${data.name}.pdf`);
  };

  // === ৫. সাবমিট হ্যান্ডলার (লিস্টে সেভ) ===
  const handleSubmit = (e: any) => {
    e.preventDefault();
    const form = e.target;
    
    const newData = {
      id: Date.now(),
      name: form.name.value,
      mobile: form.mobile.value,
      passport: form.passport.value,
      country: form.country.value,
      job: form.job.value,
      staffRef: currentUser?.name || "Admin",
      appointmentDate: fixedDate,
      appointmentTime: fixedTime,
      result: "Pending"
    };

    const updatedList = [newData, ...interviews];
    setInterviews(updatedList);
    localStorage.setItem("interviewList", JSON.stringify(updatedList));

    setFormData(newData);
    setIsModalOpen(false);
    setIsSuccessModalOpen(true);
  };

  // === ৬. ডিলিট হ্যান্ডলার ===
  const handleDelete = (id: number) => {
    if(confirm("Delete this appointment?")) {
      const updatedList = interviews.filter(item => item.id !== id);
      setInterviews(updatedList);
      localStorage.setItem("interviewList", JSON.stringify(updatedList));
    }
  };

  // === ৭. হোয়াটসঅ্যাপ সেন্ড ===
  const sendWhatsApp = () => {
    if (!formData) return;
    const message = `Appointment Form\nName: ${formData.name}\nMobile: ${formData.mobile}\nJob: ${formData.job}`;
    const url = `https://wa.me/88${formData.mobile}?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank');
    setIsSuccessModalOpen(false);
  };

  const uniqueCountries = Array.from(new Set(workCategories.map((item: any) => item.country)));

  return (
    <div className="w-full flex flex-col min-h-screen">
      
      {/* Header */}
      <div className="mb-6 flex justify-between items-center">
        <div>
            <p className="text-gray-500 text-xs mb-1">Dashboard / Interview</p>
            <h1 className="text-2xl font-bold text-gray-800">Interview List</h1>
        </div>
        <button onClick={() => { setIsModalOpen(true); setSelectedCountry(""); setAvailableJobs([]); }} className="bg-blue-600 text-white px-6 py-2 rounded-lg font-bold hover:bg-blue-700 shadow-lg transition">
            + Book Appointment
        </button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-x-auto pb-10">
        <table className="w-full text-left text-sm text-gray-600 whitespace-nowrap">
            <thead className="bg-gray-50 text-gray-800 font-bold border-b border-gray-200 uppercase text-xs">
                <tr>
                    <th className="px-4 py-3 border-r w-10 text-center">SL</th>
                    <th className="px-4 py-3 border-r">Client Name</th>
                    <th className="px-4 py-3 border-r">Passport No</th>
                    <th className="px-4 py-3 border-r">Country</th>
                    <th className="px-4 py-3 border-r">Job</th>
                    <th className="px-4 py-3 border-r">Staff Ref</th>
                    <th className="px-4 py-3 border-r text-center">PDF</th>
                    {(currentUser?.role === "Admin" || currentUser?.role === "HR") && (
                        <>
                            <th className="px-4 py-3 border-r text-center">Result</th>
                            <th className="px-4 py-3 text-center">Action</th>
                        </>
                    )}
                </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
                {interviews.length > 0 ? (
                    interviews.map((item, index) => (
                        <tr key={item.id} className="hover:bg-blue-50 transition text-xs">
                            <td className="px-4 py-3 border-r border-gray-100 text-center font-bold">{index + 1}</td>
                            <td className="px-4 py-3 border-r border-gray-100 font-bold text-gray-800 uppercase">{item.name}</td>
                            <td className="px-4 py-3 border-r border-gray-100 font-mono">{item.passport}</td>
                            <td className="px-4 py-3 border-r border-gray-100">{item.country}</td>
                            <td className="px-4 py-3 border-r border-gray-100">{item.job}</td>
                            <td className="px-4 py-3 border-r border-gray-100 text-blue-600">{item.staffRef}</td>
                            <td className="px-4 py-3 border-r border-gray-100 text-center">
                                <button onClick={() => generatePDF(item)} className="text-white bg-green-500 hover:bg-green-600 px-2 py-1 rounded text-[10px] font-bold">⬇ PDF</button>
                            </td>

                            {(currentUser?.role === "Admin" || currentUser?.role === "HR") && (
                                <>
                                    <td className="px-4 py-3 border-r border-gray-100 text-center">
                                        <select 
                                            value={item.result || "Pending"} 
                                            onChange={(e) => handleResultChange(item.id, e.target.value)}
                                            className={`border px-2 py-1 rounded text-[10px] font-bold cursor-pointer outline-none ${item.result === 'PASSED' ? 'bg-green-100 text-green-700' : item.result === 'FAILED' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'}`}
                                        >
                                            <option value="Pending">Pending</option>
                                            <option value="PASSED">PASSED</option>
                                            <option value="FAILED">FAILED</option>
                                        </select>
                                    </td>
                                    <td className="px-4 py-3 text-center">
                                        {currentUser?.role === "Admin" && (
                                            <button onClick={() => handleDelete(item.id)} className="text-red-500 hover:bg-red-100 p-1.5 rounded transition">🗑️</button>
                                        )}
                                    </td>
                                </>
                            )}
                        </tr>
                    ))
                ) : (
                    <tr><td colSpan={currentUser?.role === "Admin" || currentUser?.role === "HR" ? 9 : 7} className="text-center py-10 text-gray-400">No interviews scheduled.</td></tr>
                )}
            </tbody>
        </table>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl relative overflow-hidden">
                <div className="bg-[#0f172a] p-5 text-center relative border-b-4 border-[#0091ff]"><h2 className="text-2xl font-bold text-white uppercase tracking-wider">Book Appointment</h2><button onClick={() => setIsModalOpen(false)} className="absolute top-4 right-4 text-gray-400 hover:text-white text-xl">✕</button></div>
                <form onSubmit={handleSubmit} className="p-8 space-y-5 bg-gray-50">
                    <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1 uppercase">Full Name *</label>
                        <input required name="name" type="text" className="w-full px-4 py-2 border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 outline-none text-sm bg-white" placeholder="Enter Full Name" />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-bold text-gray-700 mb-1 uppercase">Mobile *</label>
                            <input required name="mobile" type="tel" className="w-full px-4 py-2 border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 outline-none text-sm bg-white" placeholder="01xxxxxxxxx" />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-gray-700 mb-1 uppercase">Passport No *</label>
                            <input required name="passport" type="text" className="w-full px-4 py-2 border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 outline-none text-sm bg-white" placeholder="Passport Number" />
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-bold text-gray-700 mb-1 uppercase">Country</label>
                            <select required name="country" onChange={handleCountryChange} className="w-full px-4 py-2 border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 outline-none text-sm bg-white">
                                <option value="">Select</option>
                                {uniqueCountries.map((c: any, i: number) => <option key={i} value={c}>{c}</option>)}
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-gray-700 mb-1 uppercase">Job Category</label>
                            <select required name="job" onChange={handleJobChange} className="w-full px-4 py-2 border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 outline-none text-sm bg-white">
                                <option value="">Select</option>
                                {availableJobs.map((j: any, i: number) => <option key={i} value={j.trade}>{j.trade}</option>)}
                            </select>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                         <div>
                             <label className="block text-xs font-bold text-gray-500 mb-1 uppercase">Rate (Auto)</label>
                             <input type="text" readOnly value={selectedJobRate} className="w-full px-4 py-2 border bg-gray-200 text-gray-600 font-mono font-bold text-sm cursor-not-allowed" />
                         </div>
                         <div>
                             <label className="block text-xs font-bold text-gray-500 mb-1 uppercase">Staff Ref (Auto)</label>
                             <input type="text" readOnly value={currentUser?.name || "Admin"} className="w-full px-4 py-2 border bg-gray-200 text-gray-600 font-bold text-sm cursor-not-allowed" />
                         </div>
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1 uppercase">Appointment Schedule</label>
                        <input type="text" readOnly value={`${fixedDate} | ${fixedTime}`} className="w-full px-4 py-2 border border-gray-300 rounded bg-gray-200 text-gray-600 text-sm font-mono cursor-not-allowed" />
                    </div>
                    <div className="flex gap-4 pt-2">
                        <button type="button" onClick={() => setIsModalOpen(false)} className="flex-1 bg-gray-200 text-gray-700 py-3 rounded font-bold hover:bg-gray-300 transition text-sm">Cancel</button>
                        <button type="submit" className="flex-1 bg-[#00e3cd] text-black py-3 rounded font-bold hover:bg-[#00c4b0] transition shadow-md text-sm">Submit Appointment</button>
                    </div>
                </form>
            </div>
        </div>
      )}

       {isSuccessModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <div className="bg-white p-8 rounded-xl shadow-2xl text-center max-w-sm w-full">
                <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4 border-2 border-green-200">
                    <span className="text-3xl">✅</span>
                </div>
                <h3 className="text-xl font-bold text-gray-900 mb-2">Done!</h3>
                <p className="text-gray-500 text-xs mb-6 px-4">PDF downloaded. Send details to client via WhatsApp.</p>
                <button onClick={sendWhatsApp} className="w-full bg-[#25D366] text-white py-2.5 rounded-lg font-bold hover:bg-green-600 transition flex items-center justify-center gap-2 shadow-md text-sm">
                    <span>💬</span> Send to WhatsApp
                </button>
            </div>
        </div>
      )}
    </div>
  );
}