import { Calendar, FileText, Clock, CheckCircle } from "lucide-react";

export function UploadField({ label, file, setFile, accept = "application/pdf", iconColor = "text-blue-500" }: any) {
  return (
    <div className="space-y-1.5">
        <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest ml-1">{label}</label>
        <label className={`flex flex-col items-center justify-center p-6 border-2 border-dashed rounded-xl cursor-pointer text-center transition-all ${file ? `border-${iconColor.split('-')[1]}-400 bg-${iconColor.split('-')[1]}-50` : 'border-gray-200 bg-gray-50 hover:bg-gray-100'}`}>
            <FileText size={28} className={`mb-2 ${file ? iconColor : 'text-gray-400'}`} />
            <span className={`text-[11px] font-black truncate w-full px-2 ${file ? iconColor : 'text-gray-700'}`}>
                {file ? file.name : "Tap to Upload"}
            </span>
            <input type="file" accept={accept} onChange={(e) => { if(e.target.files) setFile(e.target.files[0]) }} className="hidden" />
        </label>
    </div>
  );
}

export function DateField({ label, value, setValue }: any) {
  return (
    <div className="space-y-1.5">
        <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest ml-1">{label}</label>
        <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"><Calendar size={16}/></span>
            <input type="date" required value={value} onChange={(e) => setValue(e.target.value)} className="w-full pl-12 pr-4 py-3.5 bg-gray-50 border border-gray-200 rounded-xl focus:border-blue-500 focus:bg-white outline-none font-bold text-sm cursor-pointer"/>
        </div>
    </div>
  );
}

export function TimeField({ label, value, setValue }: any) {
  return (
    <div className="space-y-1.5">
        <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest ml-1">{label}</label>
        <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"><Clock size={14}/></span>
            <input type="time" required value={value} onChange={(e) => setValue(e.target.value)} className="w-full pl-9 pr-3 py-3 bg-gray-50 border border-gray-200 rounded-xl outline-none font-bold text-sm cursor-pointer" />
        </div>
    </div>
  );
}

export function StatusButtons({ options, selectedStatus, setSelectedStatus, isMedical = false }: any) {
    if (isMedical) {
        return (
            <button onClick={() => setSelectedStatus("FIT")} className={`w-full p-4 rounded-2xl text-[10px] font-black uppercase tracking-wider transition-all border-2 ${selectedStatus === "FIT" ? 'bg-green-600 text-white border-green-700 shadow-md' : 'bg-white text-black border-gray-200 hover:border-black'}`}>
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
                
                const activeClass = isPositive ? 'bg-green-600 text-white border-green-700 shadow-md' : isWarning ? 'bg-yellow-500 text-white border-yellow-600 shadow-md' : 'bg-red-600 text-white border-red-700 shadow-md';
                const inactiveClass = 'bg-white text-black border-gray-200 hover:border-black';

                return (
                  <button key={i} onClick={() => setSelectedStatus(opt)} className={`w-full p-4 rounded-2xl text-[10px] font-black uppercase tracking-wider transition-all border-2 ${selectedStatus === opt ? activeClass : inactiveClass}`}>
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