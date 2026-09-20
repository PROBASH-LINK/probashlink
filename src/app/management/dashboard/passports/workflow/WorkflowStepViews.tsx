// ফাইল পাথ: src/app/management/dashboard/passports/workflow/WorkflowStepViews.tsx
"use client";

import { useState, useEffect } from "react";
import { Loader2, Save, AlertCircle, FileText } from "lucide-react";
import { UploadField, DateField, TimeField, StatusButtons, NoticeBox } from "./WorkflowForms";
import { ASSIGNED_PERSONS } from "./useWorkflowLogic";
import { supabase } from "@/lib/supabase";

export function ActionButton({ label, onClick, loading, color, disabled = false }: any) {
    const colorClasses: any = {
        blue: "bg-blue-600 hover:bg-blue-700",
        emerald: "bg-emerald-600 hover:bg-emerald-700",
        indigo: "bg-indigo-600 hover:bg-indigo-700",
        purple: "bg-purple-600 hover:bg-purple-700",
        slate: "bg-slate-900 hover:bg-black"
    };

    return (
        <button 
            onClick={onClick} 
            disabled={loading || disabled} 
            className={`w-full text-white py-4 rounded-xl font-black uppercase text-sm flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer active:scale-95 shadow-md ${colorClasses[color] || colorClasses.slate}`}
        >
            {loading ? <Loader2 size={18} className="animate-spin"/> : <Save size={18}/>} 
            {label}
        </button>
    );
}

export default function WorkflowStepViews({ 
    states, 
    setters, 
    handlers, 
    calculations, 
    passport, 
    editingField, 
    currentStatus, 
    currentOptions 
}: any) {
    const {
        selectedStatus, uploading, flightDate, ticketPdf, assignedPersonKey, tasheerDate, tasheerTime, tasheerPdf,
        takamolFee, takamolType, manpowerType, manpowerFee, 
        takamolPdf, trainingFile, fingerFile, manpowerDate, manpowerPdf, visaDate, visaPdf, requestMofa, medicalDate, mofaOffice,
        takamolReceiptRef, manpowerReceiptRef
    } = states;

    const {
        setSelectedStatus, setFlightDate, setTicketPdf, setAssignedPersonKey, setTasheerDate, setTasheerTime, setTasheerPdf,
        setTakamolFee, setTakamolType, setManpowerType, setManpowerFee, 
        setTakamolPdf, setTrainingFile, setFingerFile, setManpowerDate, setManpowerPdf, setVisaDate, setVisaPdf, setRequestMofa, setMedicalDate, setMofaOffice 
    } = setters;

    const {
        updateDB, handleSaveMedical, handleSaveTakamolTicket, handleSaveTakamol, handleSaveTasheer, handleSaveVisa,
        handleSaveTrainingFinger, handleSaveManpower, handleSaveTicket
    } = handlers;

    // 🚀 ১. ডায়নামিক প্রসেসিং অফিস ও তাকামুল ক্যাটাগরি স্টেটস
    const [availableOffices, setAvailableOffices] = useState<any[]>([]);
    const [loadingOffices, setLoadingOffices] = useState(false);
    const [takamolCategories, setTakamolCategories] = useState<string[]>([]);
    const [loadingTakamol, setLoadingTakamol] = useState(false);

    useEffect(() => {
        const loadDynamicConfigs = async () => {
            setLoadingOffices(true);
            setLoadingTakamol(true);
            try {
                // দুটি টেবিল থেকে একসাথে ডাটা আনা
                const [officesRes, takamolRes] = await Promise.all([
                    supabase
                        .from("processing_offices")
                        .select("id, name, license_no, contact_phone")
                        .eq("status", "Active")
                        .order("serial_no", { ascending: true }),
                    supabase
                        .from("takamol_categories")
                        .select("id, name")
                        .eq("status", "Active")
                        .order("id", { ascending: true })
                ]);

                // অফিস সেট করা
                if (!officesRes.error && officesRes.data && officesRes.data.length > 0) {
                    setAvailableOffices(officesRes.data);
                    if (!mofaOffice || !officesRes.data.some((o: any) => o.name === mofaOffice)) {
                        setMofaOffice(officesRes.data[0].name);
                    }
                } else {
                    setAvailableOffices([
                        { id: 1, name: "AL ISLAH INT", license_no: "RL-1628" },
                        { id: 2, name: "THAWABET", license_no: "RL-1439" }
                    ]);
                    if (!mofaOffice) setMofaOffice("AL ISLAH INT");
                }

                // তাকামুল ক্যাটাগরি সেট করা
                if (!takamolRes.error && takamolRes.data && takamolRes.data.length > 0) {
                    setTakamolCategories(takamolRes.data.map((c: any) => c.name));
                } else {
                    setTakamolCategories([
                        "LOAD-UNLOAD WORKER",
                        "WAREHOUSE WORKER",
                        "TRANSPORT CAR WORKER",
                        "PACKAGING WORKER"
                    ]);
                }
            } catch (e) {
                console.error("WorkflowStepViews dynamic load error:", e);
            } finally {
                setLoadingOffices(false);
                setLoadingTakamol(false);
            }
        };

        loadDynamicConfigs();
    }, []);

    const todayDate = new Date().toLocaleDateString('en-GB');

    // তাকামুল ক্যাটাগরির বিকল্প অপশন
    const activeTakamolOptions = takamolCategories.length > 0 ? takamolCategories : currentOptions;

    return (
        <>
          {/* ================= 1. FLIGHT TICKET ================= */}
          {editingField === 'ticket_status' && (
            <div className="space-y-4">
                <NoticeBox color="blue" text="PDF ticket will be sent to both Staff and Assigned Manager via WhatsApp." />
                <DateField label="Flight Date" value={flightDate} setValue={setFlightDate} />
                <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest ml-1">Assigned Person (Airport Receive)</label>
                    <select
                        value={assignedPersonKey} 
                        onChange={(e) => setAssignedPersonKey(e.target.value)}
                        className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold text-gray-800 outline-none focus:ring-2 focus:ring-blue-500 transition-all cursor-pointer"
                    >
                        <option value="">Select Assigned Person...</option>
                        {Object.keys(ASSIGNED_PERSONS).map(key => (
                            <option key={key} value={key}>{ASSIGNED_PERSONS[key].label}</option>
                        ))}
                    </select>
                </div>
                <UploadField label="Upload Ticket (PDF)" file={ticketPdf} setFile={setTicketPdf} iconColor="text-blue-500" />
                <ActionButton label="Confirm & Issue Ticket" onClick={handleSaveTicket} loading={uploading} color="blue" />
            </div>
          )}

          {/* ================= 2. VISA STAMPING ================= */}
          {editingField === 'visa_status' && (
            <div className="space-y-4">
                <NoticeBox 
                    color="emerald" 
                    text={currentStatus === 'DONE' 
                        ? "নতুন ভিসা PDF আপলোড করলে পূর্বের ফাইলটি স্বয়ংক্রিয়ভাবে রিপ্লেস হয়ে যাবে।" 
                        : "ভিসা PDF সেভ হবে এবং স্টাফের WhatsApp-এ [নাম_পাসপোর্টনং.pdf] ফরম্যাটে পাঠানো হবে।"} 
                />
                <DateField label="Visa Issue Date" value={visaDate} setValue={setVisaDate} />
                <UploadField label="Upload Visa (PDF)" file={visaPdf} setFile={setVisaPdf} iconColor="text-emerald-500" />
                <ActionButton 
                    label={currentStatus === 'DONE' ? "Update Visa PDF" : "Confirm & Issue Visa"} 
                    onClick={handleSaveVisa} 
                    loading={uploading} 
                    disabled={!visaPdf || !visaDate} 
                    color="emerald" 
                />
            </div>
          )}

          {/* ================= 3. TAKAMOL REQUEST ================= */}
          {editingField === 'takamol_ticket_status' && (
            <div className="space-y-4">
                <NoticeBox color="indigo" text="Digital Receipt and details will be sent to the candidate via WhatsApp." />
                
                {loadingTakamol ? (
                    <div className="flex justify-center py-4 text-indigo-600">
                        <Loader2 size={24} className="animate-spin" />
                    </div>
                ) : (
                    <StatusButtons 
                        options={activeTakamolOptions} 
                        selectedStatus={selectedStatus} 
                        setSelectedStatus={setSelectedStatus} 
                    />
                )}
                
                <div className="grid grid-cols-2 gap-4 mt-2">
                    <div className="space-y-1.5">
                        <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest ml-1">Takamol Type</label>
                        <select
                            value={takamolType} 
                            onChange={(e) => setTakamolType(e.target.value)}
                            className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold text-gray-800 outline-none focus:ring-2 focus:ring-indigo-500 transition-all cursor-pointer"
                        >
                            <option value="Normal">Normal</option>
                            <option value="Contact">Contact</option>
                        </select>
                    </div>
                    <div className="space-y-1.5">
                        <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest ml-1">Takamol Fee (৳)</label>
                        <input
                            type="number"
                            value={takamolFee} 
                            onChange={(e) => setTakamolFee(e.target.value)}
                            placeholder="e.g. 15000"
                            className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold text-gray-800 outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                        />
                    </div>
                </div>

                <ActionButton label="Submit Request & Send WA" onClick={handleSaveTakamolTicket} loading={uploading} color="indigo" />
            </div>
          )}

          {/* ================= 4. TASHEER BIOMETRIC ================= */}
          {editingField === 'tasheer_status' && (
            <div className="space-y-4">
                <NoticeBox color="indigo" text="Tasheer schedule will be sent to the assigned staff." />
                <div className="grid grid-cols-2 gap-4">
                    <DateField label="Date" value={tasheerDate} setValue={setTasheerDate} />
                    <TimeField label="Time" value={tasheerTime} setValue={setTasheerTime} />
                </div>
                <UploadField label="Upload Schedule (PDF)" file={tasheerPdf} setFile={setTasheerPdf} iconColor="text-indigo-500" />
                <ActionButton label="Send Schedule" onClick={handleSaveTasheer} loading={uploading} color="indigo" />
                <button 
                    onClick={() => updateDB("MISSED")} 
                    className="w-full bg-red-50 text-red-600 border border-red-100 py-3 rounded-xl font-black uppercase text-xs flex justify-center items-center gap-2 cursor-pointer active:scale-95 transition"
                >
                    <AlertCircle size={16}/> Mark as MISSED
                </button>
            </div>
          )}

          {/* ================= 5. MANPOWER REQUEST / TRAINING ================= */}
          {editingField === 'bmet_training_status' && (
            <div className="space-y-4">
                <NoticeBox color="purple" text="Digital Receipt and details will be sent to the candidate via WhatsApp." />
                
                <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                        <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest ml-1">Manpower Type</label>
                        <select
                            value={manpowerType} 
                            onChange={(e) => setManpowerType(e.target.value)}
                            className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold text-gray-800 outline-none focus:ring-2 focus:ring-purple-500 transition-all cursor-pointer"
                        >
                            <option value="Contact">Contact</option>
                        </select>
                    </div>
                    <div className="space-y-1.5">
                        <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest ml-1">Contact Fee (৳)</label>
                        <input
                            type="number"
                            value={manpowerFee} 
                            onChange={(e) => setManpowerFee(e.target.value)}
                            placeholder="e.g. 5000"
                            className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold text-gray-800 outline-none focus:ring-2 focus:ring-purple-500 transition-all"
                        />
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-4 mt-2">
                    <UploadField label="Training Card" file={trainingFile} setFile={setTrainingFile} accept="image/*,application/pdf" iconColor="text-purple-500" />
                    <UploadField label="Fingerprint" file={fingerFile} setFile={setFingerFile} accept="image/*,application/pdf" iconColor="text-purple-500" />
                </div>
                
                <ActionButton label="Submit Request & Send WA" onClick={handleSaveTrainingFinger} loading={uploading} color="purple" />
            </div>
          )}

          {/* ================= 6. MANPOWER ISSUE ================= */}
          {editingField === 'bmet_status' && (
            <div className="space-y-4">
                <NoticeBox color="emerald" text="Manpower PDF will be sent to the staff via WhatsApp." />
                <DateField label="Manpower Date" value={manpowerDate} setValue={setManpowerDate} />
                <UploadField label="Upload Manpower (PDF)" file={manpowerPdf} setFile={setManpowerPdf} iconColor="text-emerald-500" />
                <ActionButton label="Confirm & Issue Manpower" onClick={handleSaveManpower} loading={uploading} color="emerald" />
            </div>
          )}

          {/* ================= 7. TAKAMOL RESULT & DYNAMIC MOFA OFFICE ================= */}
          {editingField === 'takamol_status' && (
            <div className="space-y-4">
                {loadingTakamol ? (
                    <div className="flex justify-center py-4 text-indigo-600">
                        <Loader2 size={24} className="animate-spin" />
                    </div>
                ) : (
                    <StatusButtons 
                        options={activeTakamolOptions} 
                        selectedStatus={selectedStatus} 
                        setSelectedStatus={setSelectedStatus} 
                    />
                )}
                
                {/* 🚀 যেকোনো সক্রিয় তাকামুল ট্রেড সিলেক্ট হলেই মোফা ও ফাইল অপশন দেখাবে */}
                {(activeTakamolOptions.includes(selectedStatus) || selectedStatus.startsWith("PASSED")) && (
                    <div className="space-y-3">
                        <UploadField label="Upload Takamol Result PDF (Optional)" file={takamolPdf} setFile={setTakamolPdf} iconColor="text-blue-500" />
                        
                        <label className="flex items-center gap-3 text-sm font-bold text-gray-700 cursor-pointer bg-blue-50 p-3.5 rounded-xl border border-blue-100 transition-all hover:bg-blue-100">
                            <input 
                                type="checkbox" 
                                checked={requestMofa} 
                                onChange={(e) => setRequestMofa(e.target.checked)} 
                                className="w-5 h-5 text-blue-600 rounded border-gray-300 focus:ring-blue-500 cursor-pointer" 
                            />
                            Request MOFA & Finger (মেসেজ পাঠান)
                        </label>

                        {/* 🚀 ডাইনামিক প্রসেসিং অফিস ড্রপডাউন/রেডিও লিস্ট */}
                        {requestMofa && (
                            <div className="flex flex-col gap-2 p-3.5 bg-gray-50 border border-gray-200 rounded-xl mt-2 animate-in fade-in">
                                <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
                                    Select MOFA Office:
                                </span>
                                {loadingOffices ? (
                                    <div className="flex items-center gap-2 text-xs font-bold text-slate-400 py-1">
                                        <Loader2 size={14} className="animate-spin" /> Loading Offices...
                                    </div>
                                ) : availableOffices.length === 0 ? (
                                    <p className="text-xs text-slate-400 font-bold">কোনো সক্রিয় অফিস পাওয়া যায়নি।</p>
                                ) : (
                                    availableOffices.map((off: any) => (
                                        <label 
                                            key={off.name} 
                                            className="flex items-center gap-3 text-xs font-bold text-gray-700 cursor-pointer p-1.5 rounded-lg hover:bg-slate-100 transition"
                                        >
                                            <input 
                                                type="radio" 
                                                name="mofaOffice" 
                                                value={off.name} 
                                                checked={mofaOffice === off.name} 
                                                onChange={(e) => setMofaOffice(e.target.value)} 
                                                className="w-4 h-4 text-blue-600 focus:ring-blue-500 cursor-pointer"
                                            />
                                            <span className="font-black text-slate-800 uppercase">
                                                MOFA FOR {off.name}
                                            </span>
                                            {off.license_no && (
                                                <span className="text-[10px] font-semibold text-slate-400 font-mono">
                                                    ({off.license_no})
                                                </span>
                                            )}
                                        </label>
                                    ))
                                )}
                            </div>
                        )}
                    </div>
                )}
                <ActionButton label="Save Takamol Result" onClick={handleSaveTakamol} loading={uploading} disabled={!selectedStatus} color="slate" />
            </div>
          )}

          {/* ================= 8. MEDICAL STATUS ================= */}
          {editingField === 'medical_status' && (
            <div className="space-y-4">
                <StatusButtons isMedical={true} selectedStatus={selectedStatus} setSelectedStatus={setSelectedStatus} />
                {selectedStatus === 'FIT' && (
                    <div className="animate-in fade-in zoom-in duration-200">
                        <DateField label="Medical Issue Date" value={medicalDate} setValue={setMedicalDate} />
                    </div>
                )}
                <ActionButton 
                    label="Save Medical" 
                    onClick={handleSaveMedical} 
                    loading={uploading} 
                    disabled={!selectedStatus || (selectedStatus === 'FIT' && !medicalDate)} 
                    color="slate" 
                />
            </div>
          )}

          {/* ================= OTHER DEFAULT FIELDS ================= */}
          {!['ticket_status','visa_status','tasheer_status','bmet_training_status','bmet_status','takamol_status','medical_status','takamol_ticket_status'].includes(editingField) && (
            <div className="space-y-4">
                <StatusButtons options={currentOptions} selectedStatus={selectedStatus} setSelectedStatus={setSelectedStatus} />
                <ActionButton label="Save Status" onClick={() => updateDB(selectedStatus)} loading={uploading} disabled={!selectedStatus} color="slate" />
            </div>
          )}

          {/* ================= HIDDEN TAKAMOL RECEIPT TEMPLATE (FOR PNG) ================= */}
          <div className="fixed top-[-9999px] left-[-9999px] pointer-events-none print:hidden">
              <div ref={takamolReceiptRef} className="w-[850px] bg-white relative p-12 font-sans text-black overflow-hidden" style={{ fontFamily: "'Inter', sans-serif" }}>
                  <div className="absolute top-0 left-0 w-32 h-32 overflow-hidden">
                      <div className="w-4 h-[120px] bg-[#00AEEF] absolute left-0 top-0"></div>
                      <div className="h-4 w-[120px] bg-[#00AEEF] absolute left-0 top-0"></div>
                  </div>
                  <div className="absolute top-0 right-0 w-8 h-32 overflow-hidden">
                      <div className="w-2 h-[80px] bg-[#ED1C24] absolute right-0 top-10"></div>
                  </div>

                  <div className="flex justify-between items-start mb-10 pl-6 relative z-10">
                      <div className="pt-4 flex flex-col items-center">
                          <h1 className="text-5xl font-black tracking-tighter text-black leading-none">
                              <span className="text-[#00AEEF]">AL</span> <span className="text-[#ED1C24]">ISLAH</span>
                          </h1>
                          <p className="text-xs font-bold tracking-widest uppercase text-black mt-1 text-center w-full">INTERNATIONAL RL-1628</p>
                      </div>
                      <div className="text-right pt-2 text-sm leading-relaxed text-black">
                          <h2 className="text-2xl font-bold text-[#ED1C24] uppercase mb-1">AL ISLAH INT</h2>
                          <p className="font-semibold text-black">KA-9, KURATOLI</p>
                          <p className="font-semibold text-black">KHILKHET, DHAKA-1229</p>
                          <p className="text-black underline font-semibold">info@alislahint.com</p>
                          <p className="font-bold text-black">09647-160160</p>
                      </div>
                  </div>

                  <div className="flex justify-center mb-10 relative z-10">
                      <div className="bg-[#4f46e5] text-white px-12 py-2.5 rounded-full shadow-sm border-2 border-white outline outline-1 outline-[#4f46e5]">
                          <h2 className="text-xl font-bold uppercase tracking-widest">Digital Takamol Receipt</h2>
                      </div>
                  </div>

                  <div className="space-y-6 px-4 relative z-10 text-lg font-medium text-black">
                      <div className="flex justify-between items-end">
                          <div className="flex items-end gap-2 w-1/2">
                              <span className="whitespace-nowrap font-bold text-black">Takamol Type:</span>
                              <div className="border-b-2 border-dotted border-black flex-1 text-center font-black text-indigo-700 text-xl uppercase">{takamolType || "Normal"}</div>
                          </div>
                          <div className="flex items-end gap-2 w-1/3 justify-end">
                              <span className="whitespace-nowrap font-bold text-black">Date :</span>
                              <div className="border-b-2 border-dotted border-black w-36 text-center font-bold text-black">{todayDate}</div>
                          </div>
                      </div>
                      <div className="flex items-end gap-2">
                          <span className="whitespace-nowrap font-bold text-black">Candidate Name :</span>
                          <div className="border-b-2 border-dotted border-black flex-1 px-4 font-black uppercase text-xl text-black">{passport?.name || "N/A"}</div>
                      </div>
                      <div className="flex items-end gap-2">
                          <span className="whitespace-nowrap font-bold text-black">Passport No :</span>
                          <div className="border-b-2 border-dotted border-black flex-1 px-4 font-bold tracking-widest text-black">{passport?.passport_no || "N/A"}</div>
                      </div>
                      <div className="flex items-end gap-2">
                          <span className="whitespace-nowrap font-bold text-black">Trade Request :</span>
                          <div className="border-b-2 border-dotted border-black flex-1 px-4 font-black uppercase text-black">{selectedStatus || "N/A"}</div>
                      </div>
                      <div className="mt-10 border-2 border-black p-6 bg-slate-50 flex justify-between items-center">
                          <span className="font-black uppercase text-indigo-700 text-xl">Takamol Fee Received</span>
                          <span className="font-black text-4xl text-indigo-700">{Number(takamolFee || 0).toLocaleString()} ৳</span>
                      </div>
                  </div>

                  <div className="mt-8 px-4 text-sm font-bold text-red-600">
                      * This is a system generated digital receipt for Takamol processing records.
                  </div>
                  <div className="mt-28 px-4 flex justify-between items-end relative z-10 pb-8">
                      <div className="text-center flex flex-col items-center">
                          <div className="w-60 border-t-2 border-black mt-1 mb-1"></div>
                          <p className="text-sm font-bold text-black uppercase tracking-wider">Candidate Signature</p>
                      </div>
                      <div className="text-center relative flex flex-col items-center">
                          <div className="w-60 border-t-2 border-black mb-1 relative z-10"></div>
                          <p className="text-sm font-black text-black uppercase tracking-wider">Authorized Signature</p>
                          <p className="text-xs font-semibold text-gray-600 uppercase mt-0.5">Al Islah International</p>
                      </div>
                  </div>

                  <div className="absolute bottom-0 left-0 right-0 h-4 flex">
                      <div className="w-1/3 bg-[#00AEEF]"></div>
                      <div className="w-1/3 bg-slate-700"></div>
                      <div className="w-1/3 bg-[#ED1C24]"></div>
                  </div>
              </div>
          </div>

          {/* ================= HIDDEN MANPOWER RECEIPT TEMPLATE (FOR PNG) ================= */}
          <div className="fixed top-[-9999px] left-[-9999px] pointer-events-none print:hidden">
              <div ref={manpowerReceiptRef} className="w-[850px] bg-white relative p-12 font-sans text-black overflow-hidden" style={{ fontFamily: "'Inter', sans-serif" }}>
                  <div className="absolute top-0 left-0 w-32 h-32 overflow-hidden">
                      <div className="w-4 h-[120px] bg-[#00AEEF] absolute left-0 top-0"></div>
                      <div className="h-4 w-[120px] bg-[#00AEEF] absolute left-0 top-0"></div>
                  </div>
                  <div className="absolute top-0 right-0 w-8 h-32 overflow-hidden">
                      <div className="w-2 h-[80px] bg-[#ED1C24] absolute right-0 top-10"></div>
                  </div>

                  <div className="flex justify-between items-start mb-10 pl-6 relative z-10">
                      <div className="pt-4 flex flex-col items-center">
                          <h1 className="text-5xl font-black tracking-tighter text-black leading-none">
                              <span className="text-[#00AEEF]">AL</span> <span className="text-[#ED1C24]">ISLAH</span>
                          </h1>
                          <p className="text-xs font-bold tracking-widest uppercase text-black mt-1 text-center w-full">INTERNATIONAL RL-1628</p>
                      </div>
                      <div className="text-right pt-2 text-sm leading-relaxed text-black">
                          <h2 className="text-2xl font-bold text-[#ED1C24] uppercase mb-1">AL ISLAH INT</h2>
                          <p className="font-semibold text-black">KA-9, KURATOLI</p>
                          <p className="font-semibold text-black">KHILKHET, DHAKA-1229</p>
                          <p className="text-black underline font-semibold">info@alislahint.com</p>
                          <p className="font-bold text-black">09647-160160</p>
                      </div>
                  </div>

                  <div className="flex justify-center mb-10 relative z-10">
                      <div className="bg-[#9333ea] text-white px-12 py-2.5 rounded-full shadow-sm border-2 border-white outline outline-1 outline-[#9333ea]">
                          <h2 className="text-xl font-bold uppercase tracking-widest">Digital Manpower Receipt</h2>
                      </div>
                  </div>

                  <div className="space-y-6 px-4 relative z-10 text-lg font-medium text-black">
                      <div className="flex justify-between items-end">
                          <div className="flex items-end gap-2 w-1/2">
                              <span className="whitespace-nowrap font-bold text-black">Request Type:</span>
                              <div className="border-b-2 border-dotted border-black flex-1 text-center font-black text-purple-700 text-xl uppercase">{manpowerType || "Contact"}</div>
                          </div>
                          <div className="flex items-end gap-2 w-1/3 justify-end">
                              <span className="whitespace-nowrap font-bold text-black">Date :</span>
                              <div className="border-b-2 border-dotted border-black w-36 text-center font-bold text-black">{todayDate}</div>
                          </div>
                      </div>
                      <div className="flex items-end gap-2">
                          <span className="whitespace-nowrap font-bold text-black">Candidate Name :</span>
                          <div className="border-b-2 border-dotted border-black flex-1 px-4 font-black uppercase text-xl text-black">{passport?.name || "N/A"}</div>
                      </div>
                      <div className="flex items-end gap-2">
                          <span className="whitespace-nowrap font-bold text-black">Passport No :</span>
                          <div className="border-b-2 border-dotted border-black flex-1 px-4 font-bold tracking-widest text-black">{passport?.passport_no || "N/A"}</div>
                      </div>
                      <div className="mt-10 border-2 border-black p-6 bg-slate-50 flex justify-between items-center">
                          <span className="font-black uppercase text-purple-700 text-xl">Contact Fee Received</span>
                          <span className="font-black text-4xl text-purple-700">{Number(manpowerFee || 0).toLocaleString()} ৳</span>
                      </div>
                  </div>

                  <div className="mt-8 px-4 text-sm font-bold text-red-600">
                      * This is a system generated digital receipt for Manpower processing records.
                  </div>
                  <div className="mt-28 px-4 flex justify-between items-end relative z-10 pb-8">
                      <div className="text-center flex flex-col items-center">
                          <div className="w-60 border-t-2 border-black mt-1 mb-1"></div>
                          <p className="text-sm font-bold text-black uppercase tracking-wider">Candidate Signature</p>
                      </div>
                      <div className="text-center relative flex flex-col items-center">
                          <div className="w-60 border-t-2 border-black mb-1 relative z-10"></div>
                          <p className="text-sm font-black text-black uppercase tracking-wider">Authorized Signature</p>
                          <p className="text-xs font-semibold text-gray-600 uppercase mt-0.5">Al Islah International</p>
                      </div>
                  </div>

                  <div className="absolute bottom-0 left-0 right-0 h-4 flex">
                      <div className="w-1/3 bg-[#00AEEF]"></div>
                      <div className="w-1/3 bg-slate-700"></div>
                      <div className="w-1/3 bg-[#ED1C24]"></div>
                  </div>
              </div>
          </div>
        </>
    );
}