"use client";

const CTA = () => {
  // === আপনার দেওয়া ২০টি নাম্বারের তালিকা (৮৮০ সহ) ===
  const contactNumbers = [
    "8801901883400", "8801901883401", "8801901883402", "8801901883403",
    "8801901883404", "8801901883405", "8801901883406", "8801901883407",
    "8801901883408", "8801901883409", "8801901883410", "8801901883411",
    "8801901883412", "8801901883413", "8801901883414", "8801901883415",
    "8801901883416", "8801901883417", "8801901883418", "8801901883419"
  ];

  // ১. ডাইনামিক কল ফাংশন (ফিক্সড)
  const handleBookCall = () => {
    try {
      const randomIndex = Math.floor(Math.random() * contactNumbers.length);
      const selectedNumber = contactNumbers[randomIndex];
      // সরাসরি উইন্ডো লোকেশন চেঞ্জ করে কল ডায়াল করা
      window.location.href = `tel:+${selectedNumber}`;
    } catch (error) {
      console.error("Call failed:", error);
    }
  };

  // ২. ডাইনামিক WhatsApp ফাংশন (ফিক্সড)
  const handleWhatsAppChat = () => {
    try {
      const randomIndex = Math.floor(Math.random() * contactNumbers.length);
      const selectedNumber = contactNumbers[randomIndex];
      const message = encodeURIComponent("Hello, I want to know about your Visa & Manpower services.");
      // নতুন ট্যাবে হোয়াটসঅ্যাপ ওপেন করা
      window.open(`https://wa.me/${selectedNumber}?text=${message}`, '_blank');
    } catch (error) {
      console.error("WhatsApp failed:", error);
    }
  };

  return (
    <section className="bg-gradient-to-b from-blue-50 to-white py-12 md:py-16 px-4 md:px-6 border-t border-blue-100">
      <div className="max-w-6xl mx-auto text-center">
        
        {/* Headline */}
        <h2 className="text-2xl md:text-4xl font-extrabold text-gray-900 mb-4 leading-tight">
          Ready to Fly? <span className="text-blue-600">Let's Make It Happen!</span> ✈️
        </h2>
        
        {/* Highlight Card */}
        <div className="inline-block bg-white border border-red-100 shadow-sm rounded-full px-5 py-2 mb-10">
          <p className="text-red-600 font-bold text-xs md:text-sm flex items-center gap-2 animate-pulse">
            <span>🔥</span> No Visa, No Payment — 100% Legal Process.
          </p>
        </div>

        {/* 4 Premium Features Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6 mb-10">
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 hover:shadow-md transition group">
              <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center text-2xl mb-4 mx-auto group-hover:scale-110 transition">🚀</div>
              <h4 className="font-bold text-gray-900 text-sm md:text-base">Fast Processing</h4>
              <p className="text-[10px] md:text-xs text-gray-500 mt-1">Visa + Flight in 30 Days</p>
          </div>

          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 hover:shadow-md transition group">
              <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center text-2xl mb-4 mx-auto group-hover:scale-110 transition">💰</div>
              <h4 className="font-bold text-gray-900 text-sm md:text-base">Zero Advance</h4>
              <p className="text-[10px] md:text-xs text-gray-500 mt-1">Pay after Visa success</p>
          </div>

          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 hover:shadow-md transition group">
              <div className="w-12 h-12 bg-purple-100 rounded-full flex items-center justify-center text-2xl mb-4 mx-auto group-hover:scale-110 transition">📜</div>
              <h4 className="font-bold text-gray-900 text-sm md:text-base">Legal Guarantee</h4>
              <p className="text-[10px] md:text-xs text-gray-500 mt-1">Written Agreement</p>
          </div>

          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 hover:shadow-md transition group">
              <div className="w-12 h-12 bg-orange-100 rounded-full flex items-center justify-center text-2xl mb-4 mx-auto group-hover:scale-110 transition">🤝</div>
              <h4 className="font-bold text-gray-900 text-sm md:text-base">24/7 Support</h4>
              <p className="text-[10px] md:text-xs text-gray-500 mt-1">Full Flight Guidance</p>
          </div>
        </div>
        
        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row justify-center gap-4">
          <button 
            onClick={handleBookCall}
            className="bg-[#0091ff] text-white px-8 py-3.5 rounded-xl font-bold text-base hover:bg-blue-600 transition shadow-lg w-full sm:w-auto active:scale-95"
          >
            📞 Book a Call
          </button>
          
          <button 
            onClick={handleWhatsAppChat}
            className="bg-white border border-gray-200 text-gray-800 px-8 py-3.5 rounded-xl font-bold text-base hover:bg-gray-50 transition shadow-sm w-full sm:w-auto flex items-center justify-center gap-2 active:scale-95"
          >
            <span>💬</span> Chat with us
          </button>
        </div>

      </div>
    </section>
  );
};

export default CTA;