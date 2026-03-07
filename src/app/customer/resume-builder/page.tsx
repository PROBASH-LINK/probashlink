"use client";

import { useState, useRef } from "react";

export default function ResumeBuilder() {
  // === স্টেটস ===
  const [inputMode, setInputMode] = useState<'voice' | 'manual'>('voice'); // 'voice' or 'manual'
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [resumeData, setResumeData] = useState<any>(null);
  
  // ম্যানুয়াল ইনপুট স্টেট
  const [manualData, setManualData] = useState({
    name: "",
    age: "",
    profession: "",
    experience: ""
  });

  // অডিও ফায়াল হ্যান্ডলিং
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // === ভয়েস ফাংশনালিটি ===
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };

      mediaRecorder.onstop = handleAudioStop;
      mediaRecorder.start();
      setIsRecording(true);
    } catch (error: any) {
      alert("মাইক্রোফোন চালু করা যায়নি। পারমিশন চেক করুন অথবা 'লিখে দিন' অপশন ব্যবহার করুন।");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      setIsProcessing(true);
    }
  };

  const handleAudioStop = async () => {
    const audioBlob = new Blob(audioChunksRef.current, { type: "audio/webm" });
    const formData = new FormData();
    formData.append("audio", audioBlob, "voice.webm");
    formData.append("type", "voice"); // টাইপ বলে দিচ্ছি

    await generateCV(formData);
  };

  // === ম্যানুয়াল সাবমিট ফাংশন ===
  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsProcessing(true);

    const formData = new FormData();
    formData.append("manualData", JSON.stringify(manualData));
    formData.append("type", "manual"); // টাইপ বলে দিচ্ছি

    await generateCV(formData);
  };

  // === কমন API কল ফাংশন (আপডেটেড ডিবাগিং ভার্সন) ===
  const generateCV = async (formData: FormData) => {
    try {
      console.log("🚀 Sending request to API..."); // কনসোলে চেক করুন
      
      const response = await fetch("/api/generate-cv", {
        method: "POST",
        body: formData,
      });

      console.log("📡 Response Status:", response.status); // স্ট্যাটাস কোড দেখুন (200, 404, 500?)

      // যদি সার্ভার এরর দেয় (যেমন 404 বা 500)
      if (!response.ok) {
        const errorText = await response.text(); // সার্ভার কী এরর দিল তা টেক্সট আকারে দেখা
        throw new Error(`Server Error (${response.status}): ${errorText}`);
      }

      const data = await response.json();
      
      if (data.success) {
        setResumeData(data.resume);
      } else {
        alert("API Error: " + data.message);
      }

    } catch (error: any) {
      // 🔴 এখানে আমরা আসল এররটি দেখতে পাবো
      console.error("❌ FRONTEND CRASH:", error);
      alert(`সমস্যা ধরা পড়েছে:\n${error.message}`);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto p-4 bg-white min-h-screen sm:min-h-0 sm:rounded-3xl sm:shadow-sm sm:border border-gray-100">
      
      {/* হেডার */}
      <div className="text-center mb-6">
        <h2 className="text-2xl font-extrabold text-gray-900">📝 স্মার্ট সিভি বিল্ডার</h2>
        <p className="text-sm text-gray-500">আপনার তথ্য দিন, আমরা ৩ ভাষায় সিভি বানিয়ে দিব।</p>
      </div>

      {/* টগল বাটন (Card Style) */}
      {!resumeData && (
        <div className="flex bg-gray-100 p-1.5 rounded-2xl mb-8">
          <button 
            onClick={() => setInputMode('voice')}
            className={`flex-1 py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all ${
              inputMode === 'voice' ? 'bg-white text-blue-600 shadow-md' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            🎙️ মুখে বলুন
          </button>
          <button 
            onClick={() => setInputMode('manual')}
            className={`flex-1 py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all ${
              inputMode === 'manual' ? 'bg-white text-blue-600 shadow-md' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            ✍️ লিখে দিন
          </button>
        </div>
      )}

      {/* ১. ভয়েস মোড */}
      {!resumeData && inputMode === 'voice' && (
        <div className="flex flex-col items-center justify-center py-6 animate-in fade-in zoom-in duration-300">
          <button
            onClick={isRecording ? stopRecording : startRecording}
            disabled={isProcessing}
            className={`relative flex items-center justify-center w-28 h-28 rounded-full shadow-2xl transition-all duration-300 ${
              isRecording 
                ? "bg-red-500 ring-4 ring-red-200 animate-pulse" 
                : "bg-gradient-to-tr from-blue-600 to-blue-500 ring-4 ring-blue-100"
            }`}
          >
            {isProcessing ? (
               <svg className="animate-spin h-10 w-10 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
            ) : (
              <svg className="w-10 h-10 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" /></svg>
            )}
          </button>
          <p className="mt-5 text-gray-600 font-medium text-center">
            {isProcessing ? "সিভি তৈরি হচ্ছে..." : isRecording ? "রেকর্ডিং চলছে..." : "রেকর্ড করতে বাটনে চাপ দিন"}
          </p>
        </div>
      )}

      {/* ২. ম্যানুয়াল ফর্ম (কার্ড ভিউ) */}
      {!resumeData && inputMode === 'manual' && (
        <form onSubmit={handleManualSubmit} className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-300">
          
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1 ml-1 uppercase">আপনার নাম</label>
            <input 
              type="text" required
              value={manualData.name}
              onChange={(e) => setManualData({...manualData, name: e.target.value})}
              placeholder="যেমন: মোঃ করিম মিয়া"
              className="w-full px-4 py-3.5 rounded-xl border border-gray-200 bg-gray-50 focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1 ml-1 uppercase">বয়স</label>
              <input 
                type="number" required
                value={manualData.age}
                onChange={(e) => setManualData({...manualData, age: e.target.value})}
                placeholder="25"
                className="w-full px-4 py-3.5 rounded-xl border border-gray-200 bg-gray-50 focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1 ml-1 uppercase">অভিজ্ঞতা (বছর)</label>
              <input 
                type="text" required
                value={manualData.experience}
                onChange={(e) => setManualData({...manualData, experience: e.target.value})}
                placeholder="৩ বছর"
                className="w-full px-4 py-3.5 rounded-xl border border-gray-200 bg-gray-50 focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1 ml-1 uppercase">পেশা / কী কাজ জানেন</label>
            <input 
              type="text" required
              value={manualData.profession}
              onChange={(e) => setManualData({...manualData, profession: e.target.value})}
              placeholder="যেমন: ইলেকট্রিশিয়ান, ড্রাইভার"
              className="w-full px-4 py-3.5 rounded-xl border border-gray-200 bg-gray-50 focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          <button 
            type="submit"
            disabled={isProcessing}
            className="w-full bg-blue-600 text-white font-bold py-4 rounded-xl shadow-lg shadow-blue-200 hover:bg-blue-700 active:scale-95 transition mt-2 flex justify-center items-center gap-2"
          >
            {isProcessing ? "তৈরি হচ্ছে..." : "সিভি তৈরি করুন ✨"}
          </button>
        </form>
      )}

      {/* ৩. তৈরি হওয়া সিভি (রেজাল্ট) */}
      {resumeData && (
        <div className="animate-in fade-in slide-in-from-bottom-6 duration-500">
          <div className="bg-gradient-to-br from-white to-gray-50 border border-gray-200 rounded-2xl p-6 relative overflow-hidden shadow-sm">
            <div className="absolute top-0 right-0 bg-blue-100 text-blue-700 text-[10px] font-bold px-3 py-1 rounded-bl-lg uppercase">
              Al Islah Verified
            </div>

            <div className="space-y-6 mt-2">
              {/* English Section */}
              <div className="border-b border-gray-200 pb-4">
                <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">English Profile</h3>
                <div className="grid grid-cols-2 gap-y-2">
                    <div className="col-span-2">
                        <p className="text-2xl font-extrabold text-gray-900">{resumeData.english.name}</p>
                        <p className="text-blue-600 font-bold">{resumeData.english.profession}</p>
                    </div>
                    <div>
                        <p className="text-xs text-gray-500 uppercase">Age</p>
                        <p className="font-semibold text-gray-800">{resumeData.english.age}</p>
                    </div>
                    <div>
                        <p className="text-xs text-gray-500 uppercase">Experience</p>
                        <p className="font-semibold text-gray-800">{resumeData.english.experience}</p>
                    </div>
                </div>
              </div>

              {/* Arabic Section */}
              <div className="text-right" dir="rtl">
                <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3 text-left">Arabic Profile</h3>
                <p className="text-xl font-bold text-gray-900">{resumeData.arabic.name}</p>
                <p className="text-green-600 font-bold mb-2">{resumeData.arabic.profession}</p>
                <div className="flex justify-start gap-6 text-sm">
                   <p className="text-gray-700">العمر: <b>{resumeData.arabic.age}</b></p>
                   <p className="text-gray-700">الخبرة: <b>{resumeData.arabic.experience}</b></p>
                </div>
              </div>

              {/* Bengali Section */}
              <div className="bg-blue-50 rounded-xl p-4 border border-blue-100">
                <h3 className="text-xs font-bold text-blue-400 uppercase tracking-widest mb-2">বাংলা প্রোফাইল</h3>
                <p className="font-bold text-gray-900">{resumeData.bengali.name}</p>
                <p className="text-sm text-gray-600">{resumeData.bengali.profession} • {resumeData.bengali.experience} অভিজ্ঞতা</p>
              </div>
            </div>
          </div>

          <button onClick={() => setResumeData(null)} className="w-full mt-4 bg-gray-100 text-gray-700 py-3.5 rounded-xl font-bold hover:bg-gray-200 transition">
            নতুন সিভি বানান 🔄
          </button>
        </div>
      )}
    </div>
  );
}