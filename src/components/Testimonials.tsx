"use client";

import { useState, useEffect } from "react";

const Testimonials = () => {
  // === ১২টি আন্তর্জাতিক কোম্পানির রিভিউ ডাটা (সৌদি আরবের বেশি) ===
  const reviews = [
    {
      id: 1,
      name: "Ahmed Al-Zahrani",
      company: "Saudi Aramco",
      role: "HR Operations Manager",
      text: "We have been sourcing technical staff through AL ISLAH for years. Their candidates are well-trained and highly disciplined. Best in the region!",
      flag: "🇸🇦",
      country: "KSA"
    },
    {
      id: 2,
      name: "Khalid Bin Fahad",
      company: "NEOM Project Office",
      role: "Recruitment Lead",
      text: "Recruiting for a futuristic city like NEOM requires a specific skill set. AL ISLAH provided us with the perfect workforce for our infrastructure needs.",
      flag: "🇸🇦",
      country: "KSA"
    },
    {
      id: 3,
      name: "John Richards",
      company: "Emaar Properties",
      role: "Project Director",
      text: "The construction workers provided by AL ISLAH are hardworking and safety-conscious. They are a reliable partner for Dubai's real estate growth.",
      flag: "🇦🇪",
      country: "UAE"
    },
    {
      id: 4,
      name: "Mohammed Al-Saeed",
      company: "Almarai Food Systems",
      role: "Plant Manager",
      text: "Managing a large food production line requires punctuality. The workers from Bangladesh are extremely reliable and honest. Thank you AL ISLAH!",
      flag: "🇸🇦",
      country: "KSA"
    },
    {
      id: 5,
      name: "Tan Sri Dato' Zain",
      company: "Top Glove Corp.",
      role: "HR Director",
      text: "We received excellent factory operators. AL ISLAH takes full responsibility for the medical and documentation process, making it easy for us.",
      flag: "🇲🇾",
      country: "Malaysia"
    },
    {
      id: 6,
      name: "Faisal Bin Saud",
      company: "Saudi Binladin Group",
      role: "Senior Project Manager",
      text: "For large-scale construction, we need thousands of skilled masons and fitters. AL ISLAH has never failed to deliver quality staff on time.",
      flag: "🇸🇦",
      country: "KSA"
    },
    {
      id: 7,
      name: "Hamad Al-Thani",
      company: "UCC Holding",
      role: "Managing Director",
      text: "We used their services during the stadium construction projects. Their professional approach to recruitment is commendable.",
      flag: "🇶🇦",
      country: "Qatar"
    },
    {
      id: 8,
      name: "Majed Al-Ghamdi",
      company: "Saudia (Saudi Arabian Airlines)",
      role: "Ground Operations Lead",
      text: "The cargo and ground handling staff provided are very efficient. They follow all international aviation safety standards.",
      flag: "🇸🇦",
      country: "KSA"
    },
    {
      id: 9,
      name: "Cristian Popescu",
      company: "Erbasu Construction",
      role: "CEO",
      text: "Opening up the Romanian market for Bangladeshi workers was easy with AL ISLAH. They are our primary partner for Europe recruitment.",
      flag: "🇷🇴",
      country: "Romania"
    },
    {
      id: 10,
      name: "Sami Al-Harbi",
      company: "Al-Baik Food Systems",
      role: "Regional HR Manager",
      text: "Service quality is everything at Al-Baik. The service crew we hired through AL ISLAH are polite and hardworking. Highly recommended!",
      flag: "🇸🇦",
      country: "KSA"
    },
    {
      id: 11,
      name: "Marco Rossi",
      company: "Agri-Coop Italia",
      role: "Operations Head",
      text: "The seasonal agricultural workers we hired are very skilled. AL ISLAH ensures all visa protocols are strictly followed.",
      flag: "🇮🇹",
      country: "Italy"
    },
    {
      id: 12,
      name: "Omar Bin Abdulaziz",
      company: "Riyadh Metro Project",
      role: "Maintenance Director",
      text: "Our maintenance team is now stronger with the technicians provided by AL ISLAH. They have a great eye for talent.",
      flag: "🇸🇦",
      country: "KSA"
    }
  ];

  // === অটো স্লাইডার লজিক ===
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentIndex((prev) => (prev === reviews.length - 1 ? 0 : prev + 1));
    }, 4000); // ৪ সেকেন্ড পর পর স্লাইড হবে
    return () => clearInterval(interval);
  }, [reviews.length]);

  return (
    <section className="bg-white py-16 md:py-24 px-4 md:px-6 overflow-hidden border-t border-gray-50">
      <div className="max-w-6xl mx-auto text-center">
        
        {/* হেডিং */}
        <h2 className="text-3xl md:text-5xl font-extrabold text-gray-900 mb-4 tracking-tight">
          Trusted by Top Global Employers
        </h2>
        <p className="text-base md:text-lg text-gray-500 max-w-2xl mx-auto mb-16 px-4">
          See what top companies and HR managers from Saudi Arabia and around the world say about our workforce solutions.
        </p>

        {/* === স্লাইডার কন্টেইনার === */}
        <div className="relative w-full max-w-4xl mx-auto h-[450px] sm:h-[350px] md:h-[300px]">
          {reviews.map((review, index) => {
            // অ্যানিমেশন পজিশন
            let position = "translate-x-full opacity-0"; 
            if (index === currentIndex) position = "translate-x-0 opacity-100 scale-100";
            else if (index === currentIndex - 1 || (currentIndex === 0 && index === reviews.length - 1)) {
              position = "-translate-x-full opacity-0 scale-95";
            }

            return (
              <div
                key={review.id}
                className={`absolute top-0 left-0 w-full h-full transition-all duration-700 ease-in-out transform ${position}`}
              >
                <div className="bg-white border border-gray-100 p-6 md:p-10 rounded-3xl shadow-xl shadow-blue-50/50 mx-2 md:mx-4 flex flex-col items-center justify-center h-full text-center">
                  
                  {/* কোট আইকন */}
                  <div className="text-5xl text-blue-100 mb-2 md:mb-4">❝</div>
                  
                  {/* রিভিউ টেক্সট */}
                  <p className="text-base md:text-xl text-gray-700 font-medium italic mb-6 leading-relaxed">
                    "{review.text}"
                  </p>

                  {/* প্রোফাইল ইনফো */}
                  <div className="flex items-center gap-4 border-t border-gray-50 pt-6 w-full justify-center">
                    {/* আভাটার (কোম্পানির প্রথম অক্ষর দিয়ে) */}
                    <div className="w-12 h-12 bg-blue-600 rounded-full flex items-center justify-center text-white font-bold text-lg shadow-inner">
                      {review.company.charAt(0)}
                    </div>
                    
                    <div className="text-left">
                      <h4 className="font-bold text-gray-900 text-sm md:text-base flex items-center gap-2">
                        {review.name} <span className="text-xl" title={review.country}>{review.flag}</span>
                      </h4>
                      <p className="text-[10px] md:text-xs text-blue-600 font-bold uppercase tracking-widest">
                        {review.role}, {review.company}
                      </p>
                    </div>
                  </div>

                </div>
              </div>
            );
          })}
        </div>

        {/* ডট ইন্ডিকেটর (নিচে ছোট গোল বাটন) */}
        <div className="flex justify-center gap-2 mt-12 md:mt-8">
          {reviews.map((_, index) => (
            <button
              key={index}
              onClick={() => setCurrentIndex(index)}
              className={`h-2 rounded-full transition-all duration-300 ${
                index === currentIndex ? "bg-blue-600 w-8" : "bg-gray-200 w-2 hover:bg-gray-300"
              }`}
            ></button>
          ))}
        </div>

      </div>
    </section>
  );
};

export default Testimonials;