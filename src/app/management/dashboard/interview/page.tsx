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

  const fixedDate = "14-01-2026";
  const fixedTime = "02:00 PM";

  // === ১. ডাটা লোড ও ইউজার চেক ===
  useEffect(() => {
    const storedUser = localStorage.getItem("currentUser");
    if (storedUser) setCurrentUser(JSON.parse(storedUser));
    
    const storedInterviews = localStorage.getItem("interviewList");
    if (storedInterviews) setInterviews(JSON.parse(storedInterviews));

    const storedCategories = localStorage.getItem("workCategories");
    if (storedCategories) setWorkCategories(JSON.parse(storedCategories));
  }, []);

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
        const updatedPassports = [newPassport, ...existingPassports];
        localStorage.setItem("passportList", JSON.stringify(updatedPassports));
        alert("Candidate PASSED! Added to Passport List.");
      }
    }
  };

  // === PDF জেনারেশন ফাংশন (ফিক্সড) ===
  const generatePDF = (data: any) => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.width;
    const pageHeight = doc.internal.pageSize.height; // <-- এই লাইনটি মিসিং ছিল

    const createPage = (copyType: string) => {
        doc.setFillColor(255, 107, 107);
        doc.rect(0, 0, pageWidth, 40, "F");

        doc.setFillColor(255, 255, 255);
        doc.circle(25, 20, 15, "F");
        doc.setFontSize(10);
        doc.setTextColor(255, 107, 107);
        doc.text("AL ISLAH", 18, 19);
        
        doc.setFontSize(22);
        doc.setTextColor(255, 255, 255);
        doc.setFont("helvetica", "bold");
        doc.text("AL ISLAH INTERNATIONAL", 105, 18, { align: "center" });
        
        doc.setFontSize(10);
        doc.setFont("helvetica", "normal");
        doc.text("RL-1628", 105, 26, { align: "center" });

        doc.setFillColor(255, 255, 255);
        doc.rect(170, 5, 30, 30, "F"); 
        
        doc.setTextColor(0, 0, 0);
        doc.setFontSize(16);
        doc.setFont("helvetica", "bold");
        doc.text("APPOINTMENT FORM", 105, 55, { align: "center" });

        doc.setFontSize(9);
        doc.setFont("helvetica", "normal");
        doc.text("Ka-09, Kuratoli, Khilkhet, Dhaka -1229 Bangladesh.", 105, 62, { align: "center" });

        doc.setFontSize(10);
        doc.setFont("helvetica", "bold");
        doc.text(copyType, 14, 80);

        doc.setFillColor(255, 245, 220);
        doc.rect(14, 85, pageWidth - 28, 12, "F");
        doc.setTextColor(0, 0, 0);
        doc.text(`Submission ID: AI-1628-${data.id.toString().slice(-8)}`, 20, 92);
        doc.text(`Selected Slot: ${fixedDate} | ${fixedTime}`, pageWidth - 90, 92);

        const tableData = [
            ["Client Name", data.name.toUpperCase()],
            ["Mobile", data.mobile],
            ["Passport Number", data.passport],
            ["Country", data.country],
            ["Job Category", data.job],
            ["Appointment Date", fixedDate],
            ["Appointment Time", fixedTime],
            ["Staff Reference", data.staffRef],
            ["Interview Location", "Ka-09, Kuratoli, Khilkhet, Dhaka"]
        ];

        autoTable(doc, {
            startY: 105,
            head: [['Field', 'Details']],
            body: tableData,
            theme: 'grid',
            headStyles: { fillColor: [235, 87, 87], textColor: 255 },
        });

        const sigY = pageHeight - 50;
        doc.setFontSize(10);
        doc.text("Applicant Signature", 14, sigY);
        doc.text("Staff Signature", pageWidth - 40, sigY);
        doc.text("OFFICE SEAL", 105, sigY, { align: "center" });

        doc.setFontSize(8);
        doc.setTextColor(100);
        doc.text(`Generated: ${new Date().toLocaleString()}`, 14, pageHeight - 10);
        doc.text("This is a computer generated document.", pageWidth - 70, pageHeight - 10);
    };

    createPage("OFFICE COPY");
    doc.addPage();
    createPage("APPLICANT COPY");

    doc.save(`Appointment_${data.name}.pdf`);
  };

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
    generatePDF(newData);
    setIsModalOpen(false);
    setIsSuccessModalOpen(true);
  };

  const handleDelete = (id: number) => {
    if(confirm("Delete?")) {
      const updatedList = interviews.filter(item => item.id !== id);
      setInterviews(updatedList);
      localStorage.setItem("interviewList", JSON.stringify(updatedList));
    }
  };

  const sendWhatsApp = () => {
    if (!formData) return;
    const message = `Appointment Confirmed: ${formData.name}`;
    window.open(`https://wa.me/88${formData.mobile}?text=${encodeURIComponent(message)}`, '_blank');
    setIsSuccessModalOpen(false);
  };

  const uniqueCountries = Array.from(new Set(workCategories.map((item: any) => item.country)));

  return (
    <div className="w-full flex flex-col min-h-screen">
      <div className="mb-6 flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-800">Interview List</h1>
        <button 
            onClick={() => setIsModalOpen(true)}
            className="bg-blue-600 text-white px-6 py-2 rounded-lg font-bold hover:bg-blue-700"
        >
            + Book Appointment
        </button>
      </div>

      <div className="bg-white rounded-lg shadow-sm border overflow-x-auto pb-10">
        <table className="w-full text-left text-sm text-gray-600">
            <thead className="bg-gray-50 text-gray-800 font-bold border-b uppercase text-xs">
                <tr>
                    <th className="px-4 py-3 border-r">SL</th>
                    <th className="px-4 py-3 border-r">Client Name</th>
                    <th className="px-4 py-3 border-r">Mobile</th>
                    <th className="px-4 py-3 border-r">Passport No</th>
                    <th className="px-4 py-3 border-r">Country</th>
                    <th className="px-4 py-3 border-r">Job</th>
                    <th className="px-4 py-3 border-r">Staff</th>
                    <th className="px-4 py-3 border-r text-center">PDF</th>
                    {(currentUser?.role === "Admin" || currentUser?.role === "HR") && (
                        <>
                            <th className="px-4 py-3 border-r text-center">Result</th>
                            <th className="px-4 py-3 text-center">Action</th>
                        </>
                    )}
                </tr>
            </thead>
            <tbody className="divide-y">
                {interviews.map((item, index) => (
                    <tr key={item.id} className="hover:bg-blue-50 text-xs">
                        <td className="px-4 py-3 border-r text-center">{index + 1}</td>
                        <td className="px-4 py-3 border-r font-bold">{item.name}</td>
                        <td className="px-4 py-3 border-r">{item.mobile}</td>
                        <td className="px-4 py-3 border-r">{item.passport}</td>
                        <td className="px-4 py-3 border-r">{item.country}</td>
                        <td className="px-4 py-3 border-r">{item.job}</td>
                        <td className="px-4 py-3 border-r">{item.staffRef}</td>
                        <td className="px-4 py-3 border-r text-center">
                            <button onClick={() => generatePDF(item)} className="text-white bg-green-500 px-2 py-1 rounded text-[10px]">⬇ PDF</button>
                        </td>
                        {(currentUser?.role === "Admin" || currentUser?.role === "HR") && (
                            <>
                                <td className="px-4 py-3 border-r text-center">
                                    <select value={item.result} onChange={(e) => handleResultChange(item.id, e.target.value)} className="border rounded text-[10px]">
                                        <option value="Pending">Pending</option>
                                        <option value="PASSED">PASSED</option>
                                        <option value="FAILED">FAILED</option>
                                    </select>
                                </td>
                                <td className="px-4 py-3 text-center">
                                    <button onClick={() => handleDelete(item.id)} className="text-red-500">🗑️</button>
                                </td>
                            </>
                        )}
                    </tr>
                ))}
            </tbody>
        </table>
      </div>

      {/* Modals */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
            <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl relative overflow-hidden">
                <div className="bg-[#0f172a] p-5 text-center text-white font-bold">BOOK APPOINTMENT</div>
                <form onSubmit={handleSubmit} className="p-8 space-y-4">
                    <input required name="name" placeholder="Full Name" className="w-full border p-2 rounded"/>
                    <div className="grid grid-cols-2 gap-4">
                        <input required name="mobile" placeholder="Mobile" className="w-full border p-2 rounded"/>
                        <input required name="passport" placeholder="Passport No" className="w-full border p-2 rounded"/>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <select required name="country" onChange={handleCountryChange} className="w-full border p-2 rounded">
                            <option value="">Select Country</option>
                            {uniqueCountries.map((c:any, i) => <option key={i} value={c}>{c}</option>)}
                        </select>
                        <select required name="job" onChange={handleJobChange} className="w-full border p-2 rounded">
                            <option value="">Select Job</option>
                            {availableJobs.map((j:any, i) => <option key={i} value={j.trade}>{j.trade}</option>)}
                        </select>
                    </div>
                    <button type="submit" className="w-full bg-blue-600 text-white p-3 rounded font-bold">SUBMIT</button>
                </form>
            </div>
        </div>
      )}

      {isSuccessModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80">
            <div className="bg-white p-8 rounded-xl text-center max-w-sm w-full">
                <h3 className="text-xl font-bold mb-4">SUCCESS!</h3>
                <button onClick={sendWhatsApp} className="bg-[#25D366] text-white p-3 rounded-lg w-full font-bold">Send to WhatsApp</button>
            </div>
        </div>
      )}
    </div>
  );
}