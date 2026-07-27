import { Loader2, Save, AlertCircle } from "lucide-react";
import { UploadField, DateField, TimeField, StatusButtons, NoticeBox } from "./WorkflowForms";
import { ASSIGNED_PERSONS } from "./useWorkflowLogic";

export function ActionButton({ label, onClick, loading, color, disabled = false }: any) {
    const colorClasses: any = {
        blue: "bg-blue-600 hover:bg-blue-700", emerald: "bg-emerald-600 hover:bg-emerald-700",
        indigo: "bg-indigo-600 hover:bg-indigo-700", purple: "bg-purple-600 hover:bg-purple-700",
        slate: "bg-slate-900 hover:bg-black"
    };
    return (
        <button onClick={onClick} disabled={loading || disabled} className={`w-full text-white py-4 rounded-xl font-black uppercase text-sm flex justify-center gap-2 transition disabled:opacity-70 ${colorClasses[color]}`}>
            {loading ? <Loader2 size={18} className="animate-spin"/> : <Save size={18}/>} {label}
        </button>
    );
}

export default function WorkflowStepViews({ states, setters, handlers, calculations, passport, editingField, currentStatus, currentOptions }: any) {
    const {
        selectedStatus, uploading, flightDate, ticketPdf, assignedPersonKey, tasheerDate, tasheerTime, tasheerPdf,
        takamolTicketDate, takamolTicketTime, takamolTicketCenter, takamolTicketPdf, takamolPdf, trainingFile,
        fingerFile, manpowerDate, manpowerPdf, visaDate, visaPdf, requestMofa, medicalDate, mofaOffice // 🚀 Imported mofaOffice
    } = states;

    const {
        setSelectedStatus, setFlightDate, setTicketPdf, setAssignedPersonKey, setTasheerDate, setTasheerTime, setTasheerPdf,
        setTakamolTicketDate, setTakamolTicketTime, setTakamolTicketCenter, setTakamolTicketPdf, setTakamolPdf, setTrainingFile,
        setFingerFile, setManpowerDate, setManpowerPdf, setVisaDate, setVisaPdf, setRequestMofa, setMedicalDate, setMofaOffice // 🚀 Imported setMofaOffice
    } = setters;

    const {
        updateDB, handleSaveMedical, handleSaveTakamolTicket, handleSaveTakamol, handleSaveTasheer, handleSaveVisa,
        handleSaveTrainingFinger, handleSaveManpower, handleSaveTicket
    } = handlers;

    return (
        <>
          {editingField === 'ticket_status' && (
            <div className="space-y-4">
                <NoticeBox color="blue" text="PDF ticket will be sent to both Staff and Assigned Manager via WhatsApp." />
                <DateField label="Flight Date" value={flightDate} setValue={setFlightDate} />
                <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest ml-1">Assigned Person (Airport Receive)</label>
                    <select
                        value={assignedPersonKey} onChange={(e) => setAssignedPersonKey(e.target.value)}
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

          {editingField === 'visa_status' && (
            <div className="space-y-4">
                <NoticeBox color="emerald" text={currentStatus === 'DONE' ? "Re-upload Visa PDF to update." : "Visa PDF will be saved and sent to the assigned staff via WhatsApp."} />
                <DateField label="Visa Issue Date" value={visaDate} setValue={setVisaDate} />
                <UploadField label="Upload Visa (PDF)" file={visaPdf} setFile={setVisaPdf} iconColor="text-emerald-500" />
                <ActionButton label={currentStatus === 'DONE' ? "Update Visa PDF" : "Confirm & Issue Visa"} onClick={handleSaveVisa} loading={uploading} disabled={!visaPdf || !visaDate} color="emerald" />
            </div>
          )}

          {editingField === 'takamol_ticket_status' && (
            <div className="space-y-4">
                <NoticeBox color="indigo" text="Takamol PDF test ticket and details will be sent to the staff." />
                <StatusButtons options={currentOptions} selectedStatus={selectedStatus} setSelectedStatus={setSelectedStatus} />
                <div className="grid grid-cols-2 gap-4 mt-2">
                    <DateField label="Exam Date" value={takamolTicketDate} setValue={setTakamolTicketDate} />
                    <TimeField label="Exam Time" value={takamolTicketTime} setValue={setTakamolTicketTime} />
                </div>
                <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest ml-1">Center Name</label>
                    <select
                        value={takamolTicketCenter} onChange={(e) => setTakamolTicketCenter(e.target.value)}
                        className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold text-gray-800 outline-none focus:ring-2 focus:ring-indigo-500 transition-all cursor-pointer"
                    >
                        <option value="">Select Center...</option>
                        <option value="Noakhali Technical Training Centre">Noakhali Technical Training Centre.</option>
                        <option value="Bogura Technical Training Centre">Bogura Technical Training Centre.</option>
                        <option value="Narsingdi Technical Training Center">Narsingdi Technical Training Center.</option>
                        <option value="Bangladesh German TTC. Mirpur -2">Bangladesh German TTC. Mirpur -2,</option>
                        <option value="Bangladesh Korea TTC Chattogram">Bangladesh Korea TTC Chattogram.</option>
                    </select>
                </div>
                <UploadField label="Upload Test Ticket (PDF)" file={takamolTicketPdf} setFile={setTakamolTicketPdf} iconColor="text-indigo-500" />
                <ActionButton label="Submit & Send Ticket" onClick={handleSaveTakamolTicket} loading={uploading} color="indigo" />
            </div>
          )}

          {editingField === 'tasheer_status' && (
            <div className="space-y-4">
                <NoticeBox color="indigo" text="Tasheer schedule will be sent to the assigned staff." />
                <div className="grid grid-cols-2 gap-4">
                    <DateField label="Date" value={tasheerDate} setValue={setTasheerDate} />
                    <TimeField label="Time" value={tasheerTime} setValue={setTasheerTime} />
                </div>
                <UploadField label="Upload Schedule (PDF)" file={tasheerPdf} setFile={setTasheerPdf} iconColor="text-indigo-500" />
                <ActionButton label="Send Schedule" onClick={handleSaveTasheer} loading={uploading} color="indigo" />
                <button onClick={() => updateDB("MISSED")} className="w-full bg-red-50 text-red-600 border border-red-100 py-3 rounded-xl font-black uppercase text-xs flex justify-center gap-2"><AlertCircle size={16}/> Mark as MISSED</button>
            </div>
          )}

          {editingField === 'bmet_training_status' && (
            <div className="space-y-4">
                <NoticeBox color="purple" text="Please upload Training and Fingerprint documents." />
                <div className="grid grid-cols-2 gap-4">
                    <UploadField label="Training Card" file={trainingFile} setFile={setTrainingFile} accept="image/*,application/pdf" iconColor="text-purple-500" />
                    <UploadField label="Fingerprint" file={fingerFile} setFile={setFingerFile} accept="image/*,application/pdf" iconColor="text-purple-500" />
                </div>
                <ActionButton label="Submit Documents" onClick={handleSaveTrainingFinger} loading={uploading} color="purple" />
            </div>
          )}

          {editingField === 'bmet_status' && (
            <div className="space-y-4">
                <NoticeBox color="emerald" text="Manpower PDF will be sent to the staff via WhatsApp." />
                <DateField label="Manpower Date" value={manpowerDate} setValue={setManpowerDate} />
                <UploadField label="Upload Manpower (PDF)" file={manpowerPdf} setFile={setManpowerPdf} iconColor="text-emerald-500" />
                <ActionButton label="Confirm & Issue Manpower" onClick={handleSaveManpower} loading={uploading} color="emerald" />
            </div>
          )}

          {/* 🚀 Updated Takamol Status Field */}
          {editingField === 'takamol_status' && (
            <div className="space-y-4">
                <StatusButtons options={currentOptions} selectedStatus={selectedStatus} setSelectedStatus={setSelectedStatus} />
                {["LOAD-UNLOAD WORKER", "WAREHOUSE WORKER", "TRANSPORT CAR WORKER", "PACKAGING WORKER"].includes(selectedStatus) && (
                    <div className="space-y-3">
                        <UploadField label="Upload Takamol Result PDF (Optional)" file={takamolPdf} setFile={setTakamolPdf} iconColor="text-blue-500" />
                        
                        <label className="flex items-center gap-3 text-sm font-bold text-gray-700 cursor-pointer bg-blue-50 p-3.5 rounded-xl border border-blue-100 transition-all hover:bg-blue-100">
                            <input type="checkbox" checked={requestMofa} onChange={(e) => setRequestMofa(e.target.checked)} className="w-5 h-5 text-blue-600 rounded border-gray-300 focus:ring-blue-500" />
                            Request MOFA & Finger (মেসেজ পাঠান)
                        </label>

                        {/* 🚀 New Radio Buttons for MOFA Office */}
                        {requestMofa && (
                            <div className="flex flex-col gap-2 p-3.5 bg-gray-50 border border-gray-200 rounded-xl mt-2 animate-in fade-in">
                                <label className="flex items-center gap-3 text-xs font-bold text-gray-700 cursor-pointer">
                                    <input 
                                        type="radio" 
                                        name="mofaOffice" 
                                        value="AL ISLAH INT." 
                                        checked={mofaOffice === "AL ISLAH INT."} 
                                        onChange={(e) => setMofaOffice(e.target.value)} 
                                        className="w-4 h-4 text-blue-600 focus:ring-blue-500"
                                    />
                                    MOFA FOR AL ISLAH INT.
                                </label>
                                <label className="flex items-center gap-3 text-xs font-bold text-gray-700 cursor-pointer mt-1">
                                    <input 
                                        type="radio" 
                                        name="mofaOffice" 
                                        value="THAWABET" 
                                        checked={mofaOffice === "THAWABET"} 
                                        onChange={(e) => setMofaOffice(e.target.value)} 
                                        className="w-4 h-4 text-blue-600 focus:ring-blue-500"
                                    />
                                    MOFA FOR THAWABET.
                                </label>
                            </div>
                        )}
                    </div>
                )}
                <ActionButton label="Save Takamol Result" onClick={handleSaveTakamol} loading={uploading} disabled={!selectedStatus} color="slate" />
            </div>
          )}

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

          {!['ticket_status','visa_status','tasheer_status','bmet_training_status','bmet_status','takamol_status','medical_status','takamol_ticket_status'].includes(editingField) && (
            <div className="space-y-4">
                <StatusButtons options={currentOptions} selectedStatus={selectedStatus} setSelectedStatus={setSelectedStatus} />
                <ActionButton label="Save Status" onClick={() => updateDB(selectedStatus)} loading={uploading} disabled={!selectedStatus} color="slate" />
            </div>
          )}
        </>
    );
}