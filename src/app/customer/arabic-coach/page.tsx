"use client";

import { useState } from "react";

export default function ArabicCoach() {
  const [loading, setLoading] = useState(false);
  const [lessonData, setLessonData] = useState<any>(null);
  const [quizData, setQuizData] = useState<any>(null);
  const [selectedTopic, setSelectedTopic] = useState("");
  const [view, setView] = useState<'home' | 'lesson' | 'quiz'>('home');
  const [quizResult, setQuizResult] = useState<string | null>(null);

  const topics = [
    { id: "intro", label: "🤝 পরিচিতি ও কুশল বিনিময়", icon: "👋" },
    { id: "mudir", label: "👷‍♂️ মালিক/ম্যানেজারের সাথে কথা", icon: "boss" },
    { id: "driving", label: "🚗 ড্রাইভিং ও রাস্তাঘাট", icon: "🚦" },
    { id: "shopping", label: "🛒 দোকান ও কেনাকাটা", icon: "💰" },
    { id: "medical", label: "🏥 অসুস্থতা ও ডাক্তার", icon: "💊" },
  ];

  // পাঠ বা কুইজ লোড করার ফাংশন
  const loadContent = async (topic: string, type: 'lesson' | 'quiz') => {
    setLoading(true);
    setSelectedTopic(topic);
    setLessonData(null);
    setQuizData(null);
    setQuizResult(null);

    try {
      const res = await fetch("/api/arabic-coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, type }),
      });
      const data = await res.json();

      if (data.success) {
        if (type === 'lesson') setLessonData(data.data);
        if (type === 'quiz') setQuizData(data.data);
        setView(type);
      } else {
        alert("সমস্যা হয়েছে: " + data.message);
      }
    } catch (error) {
      alert("নেটওয়ার্ক সমস্যা। আবার চেষ্টা করুন।");
    } finally {
      setLoading(false);
    }
  };

  // আরবি পড়ে শোনানোর ফাংশন (Text to Speech)
  const playAudio = (text: string) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "ar-SA"; // Saudi Arabic Locale
    window.speechSynthesis.speak(utterance);
  };

  // কুইজ চেক করা
  const checkAnswer = (selected: string) => {
    if (selected === quizData.correct_answer) {
      setQuizResult("✅ সঠিক উত্তর! মাশাআল্লাহ!");
    } else {
      setQuizResult(`❌ ভুল হয়েছে। সঠিক উত্তর: ${quizData.correct_answer}`);
    }
  };

  return (
    <div className="max-w-2xl mx-auto p-4 min-h-screen bg-white sm:rounded-3xl sm:shadow-sm sm:border border-gray-100">
      
      {/* হেডার */}
      <div className="text-center mb-6 bg-gradient-to-r from-green-600 to-emerald-600 p-6 rounded-2xl text-white shadow-lg">
        <h1 className="text-3xl font-extrabold mb-1">🇸🇦 আমার আরবি টিউটর</h1>
        <p className="text-green-100 text-sm opacity-90">সৌদি আরবের আঞ্চলিক ভাষা শিখুন সহজে</p>
      </div>

      {/* লোডিং স্ক্রিন */}
      {loading && (
        <div className="text-center py-20">
          <div className="animate-spin text-4xl mb-2">⏳</div>
          <p className="text-gray-500 font-medium">AI টিউটর আপনার জন্য লেসন তৈরি করছে...</p>
        </div>
      )}

      {/* ১. হোম স্ক্রিন (টপিক সিলেক্টর) */}
      {!loading && view === 'home' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 animate-in slide-in-from-bottom-4">
          {topics.map((t) => (
            <button
              key={t.id}
              onClick={() => loadContent(t.label, 'lesson')}
              className="p-5 border border-gray-100 rounded-2xl bg-white hover:bg-green-50 hover:border-green-200 hover:shadow-md transition text-left group"
            >
              <span className="text-2xl mb-2 block">{t.icon}</span>
              <h3 className="font-bold text-gray-800 group-hover:text-green-700">{t.label}</h3>
              <p className="text-xs text-gray-400 mt-1">ক্লিক করে শিখুন →</p>
            </button>
          ))}
        </div>
      )}

      {/* ২. লেসন স্ক্রিন */}
      {!loading && view === 'lesson' && lessonData && (
        <div className="space-y-6 animate-in fade-in">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-xl font-bold text-gray-800">📖 আজকের পাঠ</h2>
            <button onClick={() => setView('home')} className="text-sm text-gray-500 bg-gray-100 px-3 py-1 rounded-full">← হোম</button>
          </div>

          <div className="space-y-4">
            {lessonData.sentences.map((item: any, idx: number) => (
              <div key={idx} className="bg-gray-50 border border-gray-200 rounded-xl p-4 shadow-sm relative overflow-hidden">
                <div className="absolute top-0 right-0 bg-green-100 text-green-700 text-xs px-2 py-1 rounded-bl-lg font-bold">
                  বাক্য {idx + 1}
                </div>
                
                {/* আরবি বাক্য */}
                <div className="flex justify-between items-start mt-2">
                   <p className="text-2xl font-bold text-right w-full text-gray-900 font-serif leading-loose" dir="rtl">
                     {item.arabic}
                   </p>
                </div>

                {/* বাংলা উচ্চারণ ও অর্থ */}
                <div className="mt-3 border-t border-gray-200 pt-3">
                  <p className="text-blue-600 font-semibold text-lg">{item.bangla_pronunciation}</p>
                  <p className="text-gray-600 text-sm mt-1">{item.bangla_meaning}</p>
                </div>

                {/* অডিও বাটন */}
                <button 
                  onClick={() => playAudio(item.arabic)}
                  className="mt-3 flex items-center gap-2 bg-white border border-gray-300 px-3 py-1.5 rounded-full text-sm font-bold text-gray-700 hover:bg-green-50 hover:text-green-700 hover:border-green-200 transition"
                >
                  🔊 উচ্চারণ শুনুন
                </button>
              </div>
            ))}
          </div>

          {/* কুইজ বাটন */}
          <div className="pt-6">
            <button 
              onClick={() => loadContent(selectedTopic, 'quiz')}
              className="w-full bg-indigo-600 text-white py-4 rounded-xl font-bold shadow-lg shadow-indigo-200 hover:bg-indigo-700 transition flex justify-center items-center gap-2"
            >
              🧠 মেধা যাচাই করুন (কুইজ)
            </button>
          </div>
        </div>
      )}

      {/* ৩. কুইজ স্ক্রিন */}
      {!loading && view === 'quiz' && quizData && (
        <div className="animate-in zoom-in duration-300">
           <div className="flex justify-between items-center mb-6">
            <h2 className="text-xl font-bold text-gray-800">🎯 কুইজ টাইম</h2>
            <button onClick={() => setView('home')} className="text-sm text-gray-500 bg-gray-100 px-3 py-1 rounded-full">← হোম</button>
          </div>

          <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-md text-center">
            <p className="text-lg font-bold text-gray-800 mb-6">{quizData.question}</p>
            
            <div className="space-y-3">
              {quizData.options.map((option: string, idx: number) => (
                <button
                  key={idx}
                  onClick={() => checkAnswer(option)}
                  disabled={!!quizResult}
                  className={`w-full py-3 px-4 rounded-xl border text-sm font-semibold transition-all ${
                    quizResult 
                      ? option === quizData.correct_answer 
                        ? "bg-green-500 text-white border-green-500" 
                        : "bg-gray-100 text-gray-400"
                      : "bg-white border-gray-300 hover:bg-blue-50 hover:border-blue-300 text-gray-700"
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>

            {/* রেজাল্ট শো */}
            {quizResult && (
              <div className={`mt-6 p-4 rounded-xl animate-in slide-in-from-bottom-2 ${quizResult.includes("সঠিক") ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
                <p className="font-bold text-lg">{quizResult}</p>
                <p className="text-xs text-gray-500 mt-2 border-t border-gray-200 pt-2">
                  ব্যাখ্যা: {quizData.explanation}
                </p>
                <button 
                   onClick={() => setView('home')}
                   className="mt-4 px-6 py-2 bg-gray-800 text-white text-sm rounded-lg font-bold"
                >
                  অন্য টপিক শিখুন
                </button>
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
}