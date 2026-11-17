// ফাইল পাথ: src/app/management/dashboard/passports/workflow/WorkflowStepViews.tsx
"use client";

import { useState, useEffect } from "react";
import { Loader2, Save, AlertCircle, CheckCircle2, XCircle, Check, Lock, ArrowRight, RefreshCw } from "lucide-react";
import { UploadField, DateField, TimeField, StatusButtons, NoticeBox } from "./WorkflowForms";
import type {WorkflowPassport} from './workflow-types';
import type {OperationsAdapter} from '@/lib/companies/srp-operations';
import { ASSIGNED_PERSONS, type useWorkflowLogic } from "./useWorkflowLogic";
import { supabase } from "@/lib/supabase";

export function ActionButton({ label, onClick, loading, color, disabled = false }: {label: string; onClick: () => unknown; loading?: boolean; color: string; disabled?: boolean}) {
    const colorClasses: Record<string, string> = {
        blue: "bg-blue-600 hover:bg-blue-700",
        emerald: "bg-emerald-700 hover:bg-emerald-800",
        indigo: "bg-indigo-600 hover:bg-indigo-700",
        purple: "bg-purple-600 hover:bg-purple-700",
        slate: "bg-slate-900 hover:bg-black",
        red: "bg-rose-600 hover:bg-rose-700"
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
    states, setters, handlers, passport, editingField, currentStatus, currentOptions,workspace
}: {states: ReturnType<typeof useWorkflowLogic>['states']; setters: ReturnType<typeof useWorkflowLogic>['setters']; handlers: ReturnType<typeof useWorkflowLogic>['handlers']; calculations: ReturnType<typeof useWorkflowLogic>['calculations']; passport: WorkflowPassport; editingField: string; currentStatus: string; currentOptions: string[]; workspace?: OperationsAdapter}) {
    const {
        selectedStatus, uploading, flightDate, ticketPdf, assignedPersonKey, tasheerDate, tasheerTime, tasheerPdf,
        takamolFee, takamolType, manpowerType, manpowerFee,
        takamolPdf, trainingFile, fingerFile, manpowerDate, manpowerPdf, visaDate, visaPdf, requestMofa, medicalDate, mofaOffice
    } = states;

    const {
        setSelectedStatus: setRawSelectedStatus, setFlightDate, setTicketPdf, setAssignedPersonKey, setTasheerDate, setTasheerTime, setTasheerPdf,
        setTakamolFee, setTakamolType, setManpowerType, setManpowerFee,
        setTakamolPdf, setTrainingFile, setFingerFile, setManpowerDate, setManpowerPdf, setVisaDate, setVisaPdf, setRequestMofa, setMedicalDate, setMofaOffice
    } = setters;

    const {
        updateDB, handleSaveMedical, handleSaveTakamolTicket, handleSaveTakamol, handleSaveTasheer, handleSaveVisa,
        handleSaveTrainingFinger, handleSaveManpower, handleSaveTicket, handleFailTakamol
    } = handlers;

    const [assignedStaff,setAssignedStaff]=useState<{name: string}[]>([]);

    const [availableOffices, setAvailableOffices] = useState<{name: string; license_no: string}[]>([]);
    const [loadingOffices, setLoadingOffices] = useState(false);
    const [fullTakamolCategories, setFullTakamolCategories] = useState<{id: string; name: string; normal_cost: number; contact_cost: number; is_non_takamol: boolean}[]>([]);
    const [loadingTakamol, setLoadingTakamol] = useState(false);

    // 🚀 তাকামুল রেজাল্ট মোড: "SELECT" | "PASS" | "FAIL"
    const [evalMode, setEvalMode] = useState<"SELECT" | "PASS" | "FAIL">("SELECT");
    const [selectedNonTakamolCategory, setSelectedNonTakamolCategory] = useState<string>("");

    // 🔍 প্রার্থী কি পূর্বে নরমাল তাকামুলে ফেল করেছে?
    const isPreviousNormalFailed = passport?.takamol_status?.includes("FAILED");

    // 🚀 ব্যাকগ্রাউন্ডে টাইপ নির্ণয় (যেটা রিকোয়েস্টের সময় সেভ হয়েছিল সেটাই এখানে রিড-অনলি হিসেবে কাজ করবে)
    const activeTakamolType = (takamolType || passport?.takamol_type || "Normal").trim();
    const isContactType = activeTakamolType.toLowerCase() === "contact";

    useEffect(() => {
        let cancelled = false;
        const loadDynamicConfigs = async () => {
            if(workspace){try{const config=await workspace.config();if(cancelled)return;setAvailableOffices(config.offices.map(o=>({name:String(o.name??''),license_no:String(o.license_no??'')})));setFullTakamolCategories(config.takamol.map(c=>({id:String(c.id),name:String(c.name??''),normal_cost:Number(c.normal_cost??0),contact_cost:Number(c.contact_cost??0),is_non_takamol:c.is_non_takamol===true})));const nonTak=config.takamol.find((c)=>c.is_non_takamol);if(nonTak)setSelectedNonTakamolCategory(String(nonTak.name));setAssignedStaff(config.staff.map(s=>({name:String(s.name??'')})));}catch{if(!cancelled){setAvailableOffices([]);setFullTakamolCategories([]);}}return;}

            setLoadingOffices(true);
            setLoadingTakamol(true);
            try {
                const [officesRes, takamolRes] = await Promise.all([
                    supabase.from("processing_offices").select("id, name, license_no, contact_phone").eq("status", "Active").order("serial_no", { ascending: true }),
                    supabase.from("takamol_categories").select("id, name, normal_cost, contact_cost, is_non_takamol, status").eq("status", "Active").order("id", { ascending: true })
                ]);
                if (cancelled) return;

                if (!officesRes.error && officesRes.data) {
                    setAvailableOffices(officesRes.data);
                    if (officesRes.data.length > 0) {const firstOffice=officesRes.data[0].name;setMofaOffice(current => current || firstOffice);}
                }

                if (!takamolRes.error && takamolRes.data) {
                    setFullTakamolCategories(takamolRes.data.map(c=>({...c,id:String(c.id)})));
                    const nonTak = takamolRes.data.find((c) => c.is_non_takamol);
                    if (nonTak) setSelectedNonTakamolCategory(nonTak.name);
                }
            } catch (e) {
                console.error("Dynamic load error:", e);
            } finally {
                if (!cancelled) {setLoadingOffices(false); setLoadingTakamol(false);}
            }
        };

        void loadDynamicConfigs();
        return () => {cancelled = true;};
    }, [setMofaOffice, workspace]);

    // Config errors leave options empty; no writes can be selected.
    const activeSelectedCatObj = fullTakamolCategories.find((c) => c.name === selectedStatus);

    const isNormalCostValid = Number(activeSelectedCatObj?.normal_cost ?? 13000) > 0;
    const isContactCostValid = Number(activeSelectedCatObj?.contact_cost ?? 23000) > 0;
    const isBothCostZero = !isNormalCostValid && !isContactCostValid;

    const setSelectedStatus = (status: string) => {
        setRawSelectedStatus(status);
        const category = fullTakamolCategories.find(category => category.name === status);
        if (editingField !== 'takamol_ticket_status' || !category) return;
        const type = isPreviousNormalFailed || (category.normal_cost <= 0 && category.contact_cost > 0) ? 'Contact' : 'Normal';
        setTakamolType(type);
        setTakamolFee(String(type === 'Contact' ? category.contact_cost : category.normal_cost));
    };

    const requestCategoriesList = isPreviousNormalFailed
        ? fullTakamolCategories.filter((c) => c.is_non_takamol)
        : fullTakamolCategories.filter((c) => Number(c.normal_cost || 0) > 0 || Number(c.contact_cost || 0) > 0);

    const nonTakamolCategoriesList = fullTakamolCategories.filter((c) => c.is_non_takamol);
    const todayDate = new Date().toLocaleDateString('en-GB');

    return (
        <>
          {/* ================= 1. FLIGHT TICKET ================= */}
          {editingField === 'ticket_status' && (
            <div className="space-y-4">
                <NoticeBox color="blue" text={workspace?"The ticket will be saved to this passport. WhatsApp notifications are not connected yet.":"PDF ticket will be sent to both Staff and Assigned Manager via WhatsApp."} />
                <DateField label="Flight Date" value={flightDate} setValue={setFlightDate} />
                <div className="space-y-1.5">
                    <label className="text-xs print:text-[11px] font-bold text-ink-slate-500 uppercase tracking-widest ml-1">Assigned Person (Airport Receive)</label>
                    <select
                        value={assignedPersonKey}
                        onChange={(e) => setAssignedPersonKey(e.target.value)}
                        className="w-full px-4 py-3 bg-surface-gray-50 border border-line-gray-200 rounded-xl text-sm font-bold text-ink-gray-800 outline-none focus:ring-2 focus:ring-blue-500 transition-all cursor-pointer"
                    >
                        <option value="">Select Assigned Person...</option>
                        {(workspace?assignedStaff.map(s=>s.name):Object.keys(ASSIGNED_PERSONS)).map(key => (
                            <option key={key} value={key}>{workspace?key:ASSIGNED_PERSONS[key].label}</option>
                        ))}
                    </select>
                </div>
                <UploadField label="Upload Ticket (PDF)" file={ticketPdf} setFile={setTicketPdf} iconColor="text-ink-blue-500" />
                <ActionButton label="Confirm & Issue Ticket" onClick={handleSaveTicket} loading={uploading} color="blue" />
            </div>
          )}

          {/* ================= 2. VISA STAMPING ================= */}
          {editingField === 'visa_status' && (
            <div className="space-y-4">
                <NoticeBox
                    color="emerald"
                    text={workspace?'The visa PDF and issue date will be saved to this passport.':currentStatus === 'DONE'
                        ? "নতুন ভিসা PDF আপলোড করলে পূর্বের ফাইলটি স্বয়ংক্রিয়ভাবে রিপ্লেস হয়ে যাবে।"
                        : "ভিসা PDF সেভ হবে এবং স্টাফের WhatsApp-এ [নাম_পাসপোর্টনং.pdf] ফরম্যাটে পাঠানো হবে।"}
                />
                <DateField label="Visa Issue Date" value={visaDate} setValue={setVisaDate} />
                <UploadField label="Upload Visa (PDF)" file={visaPdf} setFile={setVisaPdf} iconColor="text-ink-emerald-500" />
                <ActionButton
                    label={currentStatus === 'DONE' ? "Update Visa PDF" : "Confirm & Issue Visa"}
                    onClick={handleSaveVisa}
                    loading={uploading}
                    disabled={!visaPdf || !visaDate}
                    color="emerald"
                />
            </div>
          )}

          {/* ================= 3. TAKAMOL REQUEST (With Visible Category Type) ================= */}
          {editingField === 'takamol_ticket_status' && (
            <div className="space-y-4">
                {isPreviousNormalFailed ? (
                    <div className="p-3.5 bg-surface-amber-50 border-2 border-line-amber-300 rounded-2xl space-y-1">
                        <p className="text-xs font-black text-ink-amber-950 flex items-center gap-1.5">
                            <AlertCircle size={16} className="text-ink-amber-800 shrink-0"/>
                            পূর্ববর্তী পরীক্ষায় অকৃতকার্য (Normal Fail)
                        </p>
                        <p className="text-xs print:text-[11px] font-bold text-ink-amber-800 leading-relaxed">
                            নিয়ম অনুযায়ী MOFA আনলক করার পূর্বে এই প্রার্থীর জন্য নতুন পেশা সিলেক্ট করে <b>Contact</b> ফি পরিশোধ করা বাধ্যতামূলক।
                        </p>
                    </div>
                ) : (
                    <NoticeBox color="indigo" text="Select profession and Takamol Type to submit request." />
                )}

                {loadingTakamol ? (
                    <div className="flex justify-center py-4 text-ink-indigo-600">
                        <Loader2 size={24} className="animate-spin" />
                    </div>
                ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                        {requestCategoriesList.map((cat, i: number) => {
                            const isSelected = selectedStatus === cat.name;

                            return (
                                <button
                                    key={i}
                                    type="button"
                                    onClick={() => setSelectedStatus(cat.name)}
                                    className={`w-full p-3.5 rounded-2xl text-xs print:text-[11px] font-black uppercase tracking-wider transition-all border-2 flex items-center justify-between cursor-pointer ${
                                        isSelected
                                            ? 'bg-action-indigo-600 text-white border-indigo-700 shadow-md scale-101'
                                            : 'bg-surface-white text-ink-slate-800 border-line-gray-200 hover:border-indigo-400'
                                    }`}
                                >
                                    <span>{cat.name}</span>
                                    {isSelected && <Check size={16} strokeWidth={3} />}
                                </button>
                            );
                        })}
                    </div>
                )}

                <div className="grid grid-cols-2 gap-4 mt-2">
                    <div className="space-y-1.5">
                        <label className="text-xs print:text-[11px] font-bold text-ink-slate-500 uppercase tracking-widest ml-1">Takamol Type</label>
                        <select
                            value={takamolType}
                            disabled={isPreviousNormalFailed || (isNormalCostValid && !isContactCostValid) || (!isNormalCostValid && isContactCostValid)}
                            onChange={(e) => {
                                const newType = e.target.value;
                                setTakamolType(newType);
                                if (activeSelectedCatObj) {
                                    setTakamolFee(newType === "Contact" ? String(activeSelectedCatObj.contact_cost || "0") : String(activeSelectedCatObj.normal_cost || "0"));
                                }
                            }}
                            className={`w-full px-4 py-3 border border-line-gray-200 rounded-xl text-sm font-bold text-ink-gray-800 outline-none focus:ring-2 focus:ring-indigo-500 transition-all cursor-pointer ${
                                isPreviousNormalFailed ? 'bg-surface-amber-100/70 border-line-amber-300 cursor-not-allowed font-black text-ink-amber-950' : 'bg-surface-gray-50'
                            }`}
                        >
                            {isPreviousNormalFailed ? (
                                <option value="Contact">Contact (বাধ্যতামূলক)</option>
                            ) : (
                                <>
                                    {isBothCostZero && (
                                        <>
                                            <option value="Normal">Normal (০৳)</option>
                                            <option value="Contact">Contact (০৳)</option>
                                        </>
                                    )}
                                    {isNormalCostValid && (
                                        <option value="Normal">Normal ({activeSelectedCatObj?.normal_cost || 13000} ৳)</option>
                                    )}
                                    {isContactCostValid && (
                                        <option value="Contact">Contact ({activeSelectedCatObj?.contact_cost || 23000} ৳)</option>
                                    )}
                                </>
                            )}
                        </select>
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-xs print:text-[11px] font-bold text-ink-slate-500 uppercase tracking-widest ml-1">Takamol Fee (৳)</label>
                        <input
                            type="number"
                            value={takamolFee}
                            onChange={(e) => setTakamolFee(e.target.value)}
                            placeholder="e.g. 15000"
                            className="w-full px-4 py-3 bg-surface-gray-50 border border-line-gray-200 rounded-xl text-sm font-bold text-ink-gray-800 outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                        />
                    </div>
                </div>

                <ActionButton
                    label={isPreviousNormalFailed ? "Contact ফি পরিশোধ ও MOFA আনলক করুন" : "Submit Request & Send WA"}
                    onClick={handleSaveTakamolTicket}
                    loading={uploading}
                    color={isPreviousNormalFailed ? "emerald" : "indigo"}
                    disabled={!selectedStatus}
                />
            </div>
          )}

          {/* ================= 4. TASHEER BIOMETRIC ================= */}
          {editingField === 'tasheer_status' && (
            <div className="space-y-4">
                <NoticeBox color="indigo" text={workspace?"The schedule and document will be saved to this passport.":"Tasheer schedule will be sent to the assigned staff."} />
                <div className="grid grid-cols-2 gap-4">
                    <DateField label="Date" value={tasheerDate} setValue={setTasheerDate} />
                    <TimeField label="Time" value={tasheerTime} setValue={setTasheerTime} />
                </div>
                <UploadField label="Upload Schedule (PDF)" file={tasheerPdf} setFile={setTasheerPdf} iconColor="text-ink-indigo-500" />
                <ActionButton label="Send Schedule" onClick={handleSaveTasheer} loading={uploading} color="indigo" />
                <button
                    onClick={() => updateDB("MISSED")}
                    className="w-full bg-surface-red-50 text-ink-red-700 border border-line-red-100 py-3 rounded-xl font-black uppercase text-xs flex justify-center items-center gap-2 cursor-pointer active:scale-95 transition"
                >
                    <AlertCircle size={16}/> Mark as MISSED
                </button>
            </div>
          )}

          {/* ================= 5. MANPOWER REQUEST / TRAINING ================= */}
          {editingField === 'bmet_training_status' && (
            <div className="space-y-4">
                <NoticeBox color="purple" text={workspace?"The request and documents will be saved to this passport.":"The request will be saved. Attached documents will be queued for the assigned staff via WhatsApp."} />

                <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                        <label className="text-xs print:text-[11px] font-bold text-ink-slate-500 uppercase tracking-widest ml-1">Manpower Type</label>
                        <select
                            value={manpowerType}
                            onChange={(e) => setManpowerType(e.target.value)}
                            className="w-full px-4 py-3 bg-surface-gray-50 border border-line-gray-200 rounded-xl text-sm font-bold text-ink-gray-800 outline-none focus:ring-2 focus:ring-purple-500 transition-all cursor-pointer"
                        >
                            <option value="Contact">Contact</option>
                        </select>
                    </div>
                    <div className="space-y-1.5">
                        <label className="text-xs print:text-[11px] font-bold text-ink-slate-500 uppercase tracking-widest ml-1">Contact Fee (৳)</label>
                        <input
                            type="number"
                            value={manpowerFee}
                            onChange={(e) => setManpowerFee(e.target.value)}
                            placeholder="e.g. 5000"
                            className="w-full px-4 py-3 bg-surface-gray-50 border border-line-gray-200 rounded-xl text-sm font-bold text-ink-gray-800 outline-none focus:ring-2 focus:ring-purple-500 transition-all"
                        />
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-4 mt-2">
                    <UploadField label="Training Card" file={trainingFile} setFile={setTrainingFile} accept={workspace?"image/*,application/pdf":"image/jpeg,image/png,application/pdf"} iconColor="text-ink-purple-500" />
                    <UploadField label="Fingerprint" file={fingerFile} setFile={setFingerFile} accept={workspace?"image/*,application/pdf":"image/jpeg,image/png,application/pdf"} iconColor="text-ink-purple-500" />
                </div>

                <ActionButton label="Save Request" onClick={handleSaveTrainingFinger} loading={uploading} color="purple" />
            </div>
          )}

          {/* ================= 6. MANPOWER ISSUE ================= */}
          {editingField === 'bmet_status' && (
            <div className="space-y-4">
                <NoticeBox color="emerald" text={workspace?"The Manpower PDF will be saved to this passport.":"Manpower PDF will be sent to the staff via WhatsApp."} />
                <DateField label="Manpower Date" value={manpowerDate} setValue={setManpowerDate} />
                <UploadField label="Upload Manpower (PDF)" file={manpowerPdf} setFile={setManpowerPdf} iconColor="text-ink-emerald-500" />
                <ActionButton label="Confirm & Issue Manpower" onClick={handleSaveManpower} loading={uploading} color="emerald" />
            </div>
          )}

          {/* ================= 7. TAKAMOL EVALUATION (PASS / FAIL বাটন ও অটোমেশন) ================= */}
          {editingField === 'takamol_status' && (
            <div className="space-y-4">

                {/* 🎯 PASS ও FAIL বাটন */}
                <div className="grid grid-cols-2 gap-3">
                    <button
                        type="button"
                        onClick={() => {
                            setEvalMode("PASS");
                            if (!selectedStatus || selectedStatus.includes("FAILED")) {
                                setSelectedStatus(passport?.takamol_ticket_status || passport?.category || "PASSED");
                            }
                        }}
                        className={`p-4 rounded-2xl border-2 font-black uppercase text-xs sm:text-sm flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer shadow-sm ${
                            evalMode === "PASS"
                                ? "bg-emerald-700 text-white border-emerald-700 shadow-line-emerald-200 scale-102"
                                : "bg-surface-emerald-50/70 text-ink-emerald-800 border-line-emerald-200 hover:bg-surface-emerald-100"
                        }`}
                    >
                        <CheckCircle2 size={24} className={evalMode === "PASS" ? "text-white" : "text-ink-emerald-600"} />
                        <span>✅ PASS (পাস করেছে)</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setEvalMode("FAIL")}
                        className={`p-4 rounded-2xl border-2 font-black uppercase text-xs sm:text-sm flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer shadow-sm ${
                            evalMode === "FAIL"
                                ? "bg-action-rose-600 text-white border-rose-700 shadow-line-rose-200 scale-102"
                                : "bg-surface-rose-50/70 text-ink-rose-800 border-line-rose-200 hover:bg-surface-rose-100"
                        }`}
                    >
                        <XCircle size={24} className={evalMode === "FAIL" ? "text-white" : "text-ink-rose-600"} />
                        <span>❌ FAIL (ফেল করেছে)</span>
                    </button>
                </div>

                {/* 🟢 পাস (PASS) শাখা */}
                {evalMode === "PASS" && (
                    <div className="space-y-4 bg-surface-emerald-50/50 p-4 rounded-2xl border border-line-emerald-200 animate-in fade-in">
                        <div className="space-y-1">
                            <label className="text-xs print:text-[10px] font-black uppercase text-ink-emerald-900 tracking-wider">Passed Trade / Profession</label>
                            <select
                                value={selectedStatus}
                                onChange={(e) => setSelectedStatus(e.target.value)}
                                className="w-full p-3 bg-surface-white border border-line-emerald-300 rounded-xl font-black text-xs uppercase text-ink-slate-800 outline-none"
                            >
                                <option value="PASSED">PASSED (GENERAL)</option>
                                {fullTakamolCategories.map((c) => (
                                    <option key={c.name} value={c.name}>{c.name}</option>
                                ))}
                            </select>
                        </div>

                        <UploadField label="Upload Takamol Result PDF (Optional)" file={takamolPdf} setFile={setTakamolPdf} iconColor="text-ink-emerald-500" />

                        {isPreviousNormalFailed && passport?.takamol_type === "Normal" ? (
                            <div className="p-3 bg-surface-rose-100 border border-line-rose-300 rounded-xl text-xs font-bold text-ink-rose-800 flex items-center gap-2">
                                <Lock size={16} className="text-ink-rose-600 shrink-0" />
                                <span>⛔ মোফা ব্লকড: কন্টাক্ট ফি পরিশোধ ছাড়া মোফা রিকোয়েস্ট করা যাবে না।</span>
                            </div>
                        ) : (
                            <>
                                <label className="flex items-center gap-3 text-sm font-bold text-ink-gray-700 cursor-pointer bg-surface-white p-3 rounded-xl border border-line-emerald-200 transition-all hover:bg-surface-emerald-50">
                                    <input
                                        type="checkbox"
                                        checked={requestMofa}
                                        onChange={(e) => setRequestMofa(e.target.checked)}
                                        className="w-5 h-5 text-ink-emerald-700 rounded border-line-gray-300 focus:ring-emerald-500 cursor-pointer"
                                    />
                                    Request MOFA
                                </label>

                                {requestMofa && (
                                    <div className="flex flex-col gap-2 p-3 bg-surface-white border border-line-emerald-200 rounded-xl">
                                        <span className="text-xs print:text-[10px] font-black uppercase tracking-wider text-ink-slate-500 mb-1">
                                            Select MOFA Office:
                                        </span>
                                        {availableOffices.map((off) => (
                                            <label key={off.name} className="flex items-center gap-3 text-xs font-bold text-ink-gray-700 cursor-pointer p-1.5 rounded-lg hover:bg-surface-slate-100">
                                                <input
                                                    type="radio"
                                                    name="mofaOffice"
                                                    value={off.name}
                                                    checked={mofaOffice === off.name}
                                                    onChange={(e) => setMofaOffice(e.target.value)}
                                                    className="w-4 h-4 text-ink-emerald-700"
                                                />
                                                <span className="font-black text-ink-slate-800 uppercase">{off.name}</span>
                                                {off.license_no && <span className="text-xs print:text-[10px] font-semibold text-ink-slate-600">({off.license_no})</span>}
                                            </label>
                                        ))}
                                    </div>
                                )}
                            </>
                        )}

                        <ActionButton label="Confirm Pass & Proceed" onClick={handleSaveTakamol} loading={uploading} color="emerald" />
                    </div>
                )}

                {/* 🔴 ফেল (FAIL) শাখা (No Toggle Buttons) */}
                {evalMode === "FAIL" && (
                    <div className="space-y-4 bg-surface-rose-50/70 p-4 rounded-2xl border-2 border-line-rose-200 animate-in fade-in">

                        {/* 🚀 Fixed Info Header without toggle buttons */}
                        <div className="flex items-center justify-between bg-surface-white p-3 rounded-xl border border-line-rose-200">
                            <div className="flex items-center gap-2">
                                <AlertCircle size={18} className="text-ink-rose-600 shrink-0" />
                                <div>
                                    <span className="text-xs print:text-[10px] font-bold text-ink-gray-500 uppercase block leading-none">বর্তমান তাকামুল টাইপ</span>
                                    <span className={`text-sm font-black uppercase ${isContactType ? "text-ink-purple-700" : "text-ink-blue-700"}`}>
                                        {activeTakamolType}
                                    </span>
                                </div>
                            </div>
                            <div className="bg-surface-slate-100 text-ink-slate-500 text-xs print:text-[9px] px-2 py-1 rounded font-black uppercase">
                                Fixed (Auto)
                            </div>
                        </div>

                        {isContactType ? (
                            <div className="bg-surface-white p-3.5 rounded-xl border border-line-rose-200 space-y-3">
                                <span className="bg-surface-purple-100 text-ink-purple-800 text-xs print:text-[10px] font-black px-2 py-0.5 rounded uppercase">
                                    Auto Switch Enabled
                                </span>
                                <p className="text-xs font-bold text-ink-slate-800 leading-relaxed">
                                    ✅ প্রার্থীর পেশা স্বয়ংক্রিয়ভাবে <span className="text-ink-amber-800 font-black">NON-TAKAMOL</span> ক্যাটাগরিতে পরিবর্তন হয়ে যাবে এবং সরাসরি MOFA রিকোয়েস্ট করা যাবে।
                                </p>

                                <div className="space-y-1 pt-1 border-t border-line-slate-100">
                                    <label className="text-xs print:text-[10px] font-black uppercase text-ink-slate-500">
                                        Target Non-Takamol Profession:
                                    </label>
                                    <select
                                        value={selectedNonTakamolCategory}
                                        onChange={(e) => setSelectedNonTakamolCategory(e.target.value)}
                                        className="w-full p-2.5 bg-surface-amber-50 border border-line-amber-300 rounded-xl text-xs font-black uppercase text-ink-amber-950 outline-none"
                                    >
                                        {nonTakamolCategoriesList.map((c) => (
                                            <option key={c.id} value={c.name}>{c.name}</option>
                                        ))}
                                        {nonTakamolCategoriesList.length === 0 && (
                                            <option value="CLEANER">CLEANER</option>
                                        )}
                                    </select>
                                </div>

                                <div className="space-y-1 pt-1 border-t border-line-slate-100">
                                    <label className="text-xs print:text-[10px] font-black uppercase text-ink-slate-500">
                                        Select MOFA Office:
                                    </label>
                                    <select
                                        value={mofaOffice}
                                        onChange={(e) => setMofaOffice(e.target.value)}
                                        className="w-full p-2.5 bg-surface-slate-50 border border-line-slate-300 rounded-xl text-xs font-black uppercase text-ink-slate-900 outline-none"
                                    >
                                        {availableOffices.map((off) => (
                                            <option key={off.name} value={off.name}>{off.name}</option>
                                        ))}
                                    </select>
                                </div>

                                <button
                                    type="button"
                                    disabled={uploading}
                                    onClick={() => handleFailTakamol(activeTakamolType, selectedNonTakamolCategory, true, mofaOffice)}
                                    className="w-full bg-emerald-700 hover:bg-emerald-800 text-white py-3.5 rounded-xl font-black uppercase text-xs shadow-md transition flex items-center justify-center gap-2 cursor-pointer mt-2"
                                >
                                    {uploading ? <Loader2 size={16} className="animate-spin"/> : <CheckCircle2 size={16} />}
                                    পেশা পরিবর্তন করুন ও MOFA পাঠান
                                </button>
                            </div>
                        ) : (
                            <div className="bg-surface-white p-3.5 rounded-xl border border-line-rose-200 space-y-2.5">
                                <p className="text-xs font-bold text-ink-slate-800 leading-relaxed">
                                    🚨 প্রার্থী পরীক্ষায় ফেল করায় <span className="text-ink-red-700 font-black">MOFA রিকোয়েস্ট ব্লক</span> থাকবে এবং তাকে পুনরায় রিকোয়েস্ট করতে হবে।
                                </p>

                                <button
                                    type="button"
                                    disabled={uploading}
                                    onClick={() => handleFailTakamol(activeTakamolType)}
                                    className="w-full bg-action-rose-600 hover:bg-rose-700 text-white py-3.5 rounded-xl font-black uppercase text-xs shadow-md transition flex items-center justify-center gap-2 cursor-pointer mt-2"
                                >
                                    {uploading ? <Loader2 size={16} className="animate-spin"/> : <Lock size={16} />}
                                    ফেল নিশ্চিত ও MOFA ব্লক করুন
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </div>
          )}

          {/* ================= 8. MEDICAL STATUS ================= */}
          {editingField === 'medical_status' && (
            <div className="space-y-4">
                <StatusButtons isMedical={true} selectedStatus={selectedStatus} setSelectedStatus={setSelectedStatus} />
                {selectedStatus === 'FIT' && (
                    <div className="animate-in fade-in zoom-in duration-200">
                        <DateField label="Medical Examination Date" value={medicalDate} setValue={setMedicalDate} />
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
        </>
    );
}
