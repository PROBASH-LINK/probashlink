"use client";

import { useState, useEffect } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { supabase } from "@/lib/supabase"; 

export default function InterviewPage() {
  
  // === স্টেটস ===
  const [interviews, setInterviews] = useState<any[]>([]);
  const [workCategories, setWorkCategories] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSuccessModalOpen, setIsSuccessModalOpen] = useState(false);
  const [formData, setFormData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [selectedCountry, setSelectedCountry] = useState("");
  const [availableJobs, setAvailableJobs] = useState<any[]>([]);
  const [selectedJobRate, setSelectedJobRate] = useState("");

  // === তারিখ পরিবর্তন (ডাটাবেসের জন্য YYYY-MM-DD ফরম্যাট) ===
  const dbDate = "2026-01-14"; 
  const displayDate = "14-01-2026"; // শুধুমাত্র দেখানোর জন্য
  const fixedTime = "02:00 PM";

  // === ১. ডাটা লোড করা ===
  const fetchData = async () => {
    setLoading(true);
    const storedUser = localStorage.getItem("currentUser");
    if (storedUser) setCurrentUser(JSON.parse(storedUser));
    
    const { data: iData } = await supabase
      .from('interview_list')
      .select('*')
      .order('id', { ascending: false });
    setInterviews(iData || []);

    const { data: cData } = await supabase.from('work_categories').select('*');
    setWorkCategories(cData || []);
    
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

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

  // === ২. স্ট্যাটাস আপডেট হ্যান্ডলার (PASSED লজিক) ===
  const handleResultChange = async (id: number, result: string) => {
    const { error: updateError } = await supabase
        .from('interview_list')
        .update({ result: result })
        .eq('id', id);

    if (updateError) {
        alert("Update Error: " + updateError.message);
        return;
    }

    if (result === "PASSED") {
      const candidate = interviews.find(item => item.id === id);
      if (candidate) {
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
            amount: amount,
            paid: 0,
            due: amount,
            status: "Active" 
        };

        const { data: existing } = await supabase
            .from('passport_list')
            .select('passport_no')
            .eq('passport_no', candidate.passport)
            .maybeSingle();

        if (!existing) {
            await supabase.from('passport_list').insert([dbPassportData]);
            alert("Candidate PASSED! Automatically added to Passport List.");
        } else {
            alert("Candidate PASSED! (Already exists in Passport List)");
        }
      }
    }
    fetchData(); 
  };

  // === ৩. PDF জেনারেশন ফাংশন ===
  const generatePDF = (data: any) => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.width;
    const pageHeight = doc.internal.pageSize.height;

    const createPage = (copyType: string) => {
        doc.setFillColor(255, 107, 107);
        doc.rect(0, 0, pageWidth, 40, "F");
        doc.setFillColor(255, 255, 255); doc.circle(25, 20, 15, "F");
        doc.setFontSize(22); doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold");
        doc.text("AL ISLAH INTERNATIONAL", 105, 18, { align: "center" });
        doc.setFontSize(16); doc.setTextColor(0, 0, 0); doc.text("APPOINTMENT FORM", 105, 55, { align: "center" });
        doc.setFontSize(10); doc.text(copyType, 14, 80);
        doc.setFillColor(255, 245, 220); doc.rect(14, 85, pageWidth - 28, 12, "F");
        doc.text(`Submission ID: AI-1628-${data.id.toString().slice(-8)}`, 20, 92);
        
        autoTable(doc, {
            startY: 105,
            head: [['Field', 'Details']],
            body: [
                ["Client Name", data.name.toUpperCase()],
                ["Mobile", data.mobile],
                ["Passport", data.passport],
                ["Country", data.country],
                ["Job", data.job],
                ["Staff Ref", data.staff_ref],
                ["Appointment Date", displayDate], // 14-01-2026 দেখাবে
                ["Appointment Time", fixedTime],
                ["Interview Location", "Ka-09, Kuratoli, Khilkhet, Dhaka"]
            ],
            theme: 'grid',
            headStyles: { fillColor: [235, 87, 87] },
        });

        const sigY = pageHeight - 50;
        doc.text("OFFICE SEAL", 105, sigY, { align: "center" });
    };

    createPage("OFFICE COPY");
    doc.addPage();
    createPage("APPLICANT COPY");
    doc.save(`Appointment_${data.name}.pdf`);
  };

  // === ৪. নতুন ইন্টারভিউ সাবমিট (Database) ===
  const handleSubmit = async (e: any) => {
    e.preventDefault();
    const form = e.target;
    
    const newData = {
      name: form.name.value,
      mobile: form.mobile.value,
      passport: form.passport.value,
      country: form.country.value,
      job: form.job.value,
      staff_ref: currentUser?.name || "Admin",
      appointment_date: dbDate, // ডাটাবেসের জন্য 2026-01-14
      appointment_time: fixedTime,
      result: "Pending"
    };

    const { data, error } = await supabase.from('interview_list').insert([newData]).select();

    if (error) {
        alert("Error: " + error.message);
    } else {
        setFormData(data[0]);
        generatePDF(data[0]);
        setIsModalOpen(false);
        setIsSuccessModalOpen(true);
        fetchData();
    }
  };

  const handleDelete = async (id: number) => {
    if(confirm("Delete this appointment?")) {
      await supabase.from('interview_list').delete().eq('id', id);
      fetchData();
    }
  };

  const sendWhatsApp = () => {
    if (!formData) return;
    window.open(`https://wa.me/88${formData.mobile}?text=Appointment Confirmed: ${formData.name}`, '_blank');
    setIsSuccessModalOpen(false);
  };

  const uniqueCountries = Array.from(new Set(workCategories.map((item: any) => item.country)));

  return (
    <div className="w-full flex flex-col min-h-screen">
      <div className="mb-6 flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-800">Interview List (Cloud)</h1>
        <button onClick={() => setIsModalOpen(true)} className="bg-blue-600 text-white px-6 py-2 rounded-lg font-bold hover:bg-blue-700">+ Book Appointment</button>
      </div>

      <div className="bg-white rounded-lg shadow-sm border overflow-x-auto pb-10 text-center">
        {loading ? (
            <div className="p-10 text-center text-gray-400">Loading Interviews...</div>
        ) : (
            <table className="w-full text-sm text-gray-600 whitespace-nowrap">
                <thead className="bg-gray-50 text-gray-800 font-bold border-b uppercase text-xs">
                    <tr>
                        <th className="px-4 py-3 border-r">SL</th>
                        <th className="px-4 py-3 border-r">Client Name</th>
                        <th className="px-4 py-3 border-r">Mobile</th>
                        <th className="px-4 py-3 border-r">Passport</th>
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
                    {interviews.map((item, index) => (
                        <tr key={item.id} className="hover:bg-blue-50 transition text-xs">
                            <td className="px-4 py-3 border-r text-center">{index + 1}</td>
                            <td className="px-4 py-3 border-r font-bold text-gray-800 uppercase text-left pl-4">{item.name}</td>
                            <td className="px-4 py-3 border-r font-mono text-blue-600">{item.mobile}</td>
                            <td className="px-4 py-3 border-r font-mono">{item.passport}</td>
                            <td className="px-4 py-3 border-r text-center">
                                <button onClick={() => generatePDF(item)} className="text-white bg-green-500 px-2 py-1 rounded text-[10px] font-bold">⬇ PDF</button>
                            </td>
                            {(currentUser?.role === "Admin" || currentUser?.role === "HR") && (
                                <>
                                    <td className="px-4 py-3 border-r text-center">
                                        <select 
                                            value={item.result} 
                                            onChange={(e) => handleResultChange(item.id, e.target.value)}
                                            className="border px-2 py-1 rounded text-[10px] font-bold cursor-pointer outline-none bg-yellow-50 text-yellow-700"
                                        >
                                            <option value="Pending">Pending</option>
                                            <option value="PASSED">PASSED</option>
                                            <option value="FAILED">FAILED</option>
                                        </select>
                                    </td>
                                    <td className="px-4 py-3 text-center">
                                        <button onClick={() => handleDelete(item.id)} className="text-red-500 p-1 bg-red-50 rounded">🗑️</button>
                                    </td>
                                </>
                            )}
                        </tr>
                    ))}
                </tbody>
            </table>
        )}
      </div>

      {/* Booking Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
            <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden text-sm">
                <div className="bg-blue-600 p-5 text-center text-white font-bold uppercase tracking-wider">Book Appointment</div>
                <form onSubmit={handleSubmit} className="p-8 space-y-4 bg-gray-50">
                    <input required name="name" placeholder="Full Name *" className="w-full border p-2 rounded outline-none focus:ring-2 focus:ring-blue-500"/>
                    <div className="grid grid-cols-2 gap-4">
                        <input required name="mobile" placeholder="Mobile *" className="w-full border p-2 rounded outline-none focus:ring-2 focus:ring-blue-500"/>
                        <input required name="passport" placeholder="Passport No *" className="w-full border p-2 rounded outline-none focus:ring-2 focus:ring-blue-500"/>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <select required name="country" onChange={handleCountryChange} className="w-full border p-2 rounded bg-white outline-none">
                            <option value="">Select Country</option>
                            {uniqueCountries.map((c:any, i) => <option key={i} value={c}>{c}</option>)}
                        </select>
                        <select required name="job" onChange={handleJobChange} className="w-full border p-2 rounded bg-white outline-none">
                            <option value="">Select Job</option>
                            {availableJobs.map((j:any, i) => <option key={i} value={j.trade}>{j.trade}</option>)}
                        </select>
                    </div>
                    <div className="bg-gray-100 p-2 rounded text-gray-500">Selected Slot: <span className="font-bold">{displayDate} | {fixedTime}</span></div>
                    <button type="submit" className="w-full bg-blue-600 text-white py-3 rounded font-bold shadow-lg">SUBMIT & DOWNLOAD PDF</button>
                </form>
            </div>
        </div>
      )}

      {/* Success Modal */}
      {isSuccessModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80">
            <div className="bg-white p-8 rounded-xl text-center max-w-sm w-full">
                <h3 className="text-xl font-bold mb-4 text-green-600">SUCCESS!</h3>
                <p className="mb-6 text-sm text-gray-500 text-center">PDF has been downloaded. Now share with client.</p>
                <button onClick={sendWhatsApp} className="bg-[#25D366] text-white p-3 rounded-lg w-full font-bold shadow-lg">Send to WhatsApp</button>
            </div>
        </div>
      )}
    </div>
  );
}