import { Calendar, FileText, Clock, CheckCircle } from "lucide-react";

export function UploadField({ label, file, setFile, accept = "application/pdf", iconColor = "text-ink-blue-500" }: {label: string; file: File | null; setFile: (file: File | null) => void; accept?: string; iconColor?: string}) {
  return (
    <div className="space-y-1.5">
        <label className="text-xs print:text-[10px] font-black text-ink-gray-500 uppercase tracking-widest ml-1">{label}</label>
        <label className={`flex flex-col items-center justify-center p-6 border-2 border-dashed rounded-xl cursor-pointer text-center transition-all ${file ? `border-${iconColor.split('-')[1]}-400 bg-${iconColor.split('-')[1]}-50` : 'border-line-gray-200 bg-surface-gray-50 hover:bg-surface-gray-100'}`}>
            <FileText size={28} className={`mb-2 ${file ? iconColor : 'text-ink-gray-600'}`} />
            <span className={`text-xs print:text-[11px] font-black truncate w-full px-2 ${file ? iconColor : 'text-ink-gray-700'}`}>
                {file ? file.name : "Tap to Upload"}
            </span>
            <input type="file" accept={accept} onChange={(e) => { if(e.target.files) setFile(e.target.files[0]) }} className="hidden" />
        </label>
    </div>
  );
}

export function DateField({ label, value, setValue }: {label: string; value: string; setValue: (value: string) => void}) {
  return (
    <div className="space-y-1.5">
        <label className="text-xs print:text-[10px] font-black text-ink-gray-500 uppercase tracking-widest ml-1">{label}</label>
        <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-gray-400"><Calendar size={16}/></span>
            <input type="date" required value={value} onChange={(e) => setValue(e.target.value)} className="w-full pl-12 pr-4 py-3.5 bg-surface-gray-50 border border-line-gray-200 rounded-xl focus:border-blue-500 focus:bg-surface-white outline-none font-bold text-sm cursor-pointer"/>
        </div>
    </div>
  );
}

export function TimeField({ label, value, setValue }: {label: string; value: string; setValue: (value: string) => void}) {
  return (
    <div className="space-y-1.5">
        <label className="text-xs print:text-[10px] font-black text-ink-gray-500 uppercase tracking-widest ml-1">{label}</label>
        <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-gray-400"><Clock size={14}/></span>
            <input type="time" required value={value} onChange={(e) => setValue(e.target.value)} className="w-full pl-9 pr-3 py-3 bg-surface-gray-50 border border-line-gray-200 rounded-xl outline-none font-bold text-sm cursor-pointer" />
        </div>
    </div>
  );
}

export function StatusButtons({ options = [], selectedStatus, setSelectedStatus, isMedical = false }: {options?: string[]; selectedStatus: string; setSelectedStatus: (value: string) => void; isMedical?: boolean}) {
    if (isMedical) {
        return (
            <button onClick={() => setSelectedStatus("FIT")} className={`w-full p-4 rounded-2xl text-xs print:text-[10px] font-black uppercase tracking-wider transition-all border-2 ${selectedStatus === "FIT" ? 'bg-action-green-600 text-white border-green-700 shadow-md' : 'bg-surface-white text-ink-black border-line-gray-200 hover:border-black'}`}>
                <div className="flex justify-between items-center text-left">
                    <span className="leading-snug pr-2">FIT</span>
                    {selectedStatus === "FIT" && <CheckCircle size={18} className="shrink-0"/>}
                </div>
            </button>
        )
    }

    return (
        <>
            {options.map((opt: string, i: number) => {
                // 🚀 Update: নতুন তাকামুল স্ট্যাটাসগুলো গ্রিন বাটন কালারের জন্য যুক্ত করা হয়েছে
                const isPositive = opt.startsWith("PASSED") || ["FIT", "DONE", "YES", "UPDATED", "COMPLETE", "ISSUE", "LOAD-UNLOAD WORKER", "WAREHOUSE WORKER", "TRANSPORT CAR WORKER"].includes(opt);
                const isWarning = ["IN-PROGRESS", "PROCESSING", "UNDER REVIEW"].includes(opt);

                const activeClass = isPositive ? 'bg-action-green-600 text-white border-green-700 shadow-md' : isWarning ? 'bg-action-yellow-500 text-white border-yellow-600 shadow-md' : 'bg-action-red-600 text-white border-red-700 shadow-md';
                const inactiveClass = 'bg-surface-white text-ink-black border-line-gray-200 hover:border-black';

                return (
                  <button key={i} onClick={() => setSelectedStatus(opt)} className={`w-full p-4 rounded-2xl text-xs print:text-[10px] font-black uppercase tracking-wider transition-all border-2 ${selectedStatus === opt ? activeClass : inactiveClass}`}>
                      <div className="flex justify-between items-center text-left">
                          <span className="leading-snug pr-2">{opt}</span>
                          {selectedStatus === opt && <CheckCircle size={18} className="shrink-0"/>}
                      </div>
                  </button>
                );
            })}
        </>
    );
}

export function NoticeBox({ color, text }: { color: string, text: string }) {
    return (
        <div className={`bg-${color}-50 border border-${color}-100 p-4 rounded-xl text-${color}-800 text-xs font-bold leading-relaxed mb-4`}>
            {text}
        </div>
    );
}
