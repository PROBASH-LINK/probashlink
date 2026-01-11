"use client";

import { useState, useEffect } from "react";

const Testimonials = () => {
  // === ১২টি আন্তর্জাতিক কোম্পানির রিভিউ ডাটা (আপনার দেওয়া ডাটা অপরিবর্তিত) ===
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
    }, 5000); // ৫ সেকেন্ড পর পর স্লাইড হবে (একটু ধীর গতির জন্য)
    return () => clearInterval(interval);
  }, [reviews.length]);

  return (
    <section className="bg-slate-50 py-20 md:py-28 px-4 md:px-6 relative overflow-hidden">
      
      {/* Background Pattern */}
      <div className="absolute top-0 left-0 w-full h-full opacity-30 pointer-events-none" 
           style={{ backgroundImage: 'radial-gradient(#cbd5e1 1px, transparent 1px)', backgroundSize: '30px 30px' }}>
      </div>

      <div className="max-w-7xl mx-auto text-center relative z-10">
        
        {/* Header Section */}
        <div className="mb-16">
          <span className="text-blue-600 font-bold tracking-wider uppercase text-xs md:text-sm bg-blue-50 px-3 py-1 rounded-full">
            Client Success Stories
          </span>
          <h2 className="text-3xl md:text-5xl font-extrabold text-gray-900 mt-4 mb-6 leading-tight">
            Trusted by Global Leaders
          </h2>
          <p className="text-base md:text-lg text-gray-500 max-w-2xl mx-auto leading-relaxed">
            Hear from industry giants across the Middle East, Europe, and Asia who trust AL ISLAH for their manpower needs.
          </p>
        </div>

        {/* === Testimonial Slider Container === */}
        <div className="relative w-full max-w-4xl mx-auto h-[400px] sm:h-[350px] md:h-[320px]">
          {reviews.map((review, index) => {
            let position = "translate-x-full opacity-0 pointer-events-none"; 
            if (index === currentIndex) position = "translate-x-0 opacity-100 scale-100 z-20";
            else if (index === currentIndex - 1 || (currentIndex === 0 && index === reviews.length - 1)) {
              position = "-translate-x-full opacity-0 scale-95 z-10"; // Previous slide exits left
            }

            return (
              <div
                key={review.id}
                className={`absolute top-0 left-0 w-full h-full transition-all duration-700 ease-in-out transform ${position} flex items-center justify-center`}
              >
                <div className="bg-white p-8 md:p-12 rounded-3xl shadow-xl border border-gray-100 max-w-3xl mx-4 relative overflow-hidden">
                  
                  {/* Decorative Quote Icon */}
                  <div className="absolute top-4 left-6 text-9xl text-blue-50 font-serif opacity-50 -z-10">“</div>

                  <p className="text-lg md:text-2xl text-gray-700 font-medium italic mb-8 leading-relaxed">
                    "{review.text}"
                  </p>

                  <div className="flex flex-col md:flex-row items-center justify-center gap-4 border-t border-gray-100 pt-6">
                    {/* Avatar with Initials */}
                    <div className="w-14 h-14 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-full flex items-center justify-center text-white font-bold text-xl shadow-md">
                      {review.name.charAt(0)}
                    </div>
                    
                    <div className="text-center md:text-left">
                      <h4 className="font-bold text-gray-900 text-base md:text-lg flex items-center justify-center md:justify-start gap-2">
                        {review.name} 
                        <span className="text-2xl drop-shadow-sm" title={review.country}>{review.flag}</span>
                      </h4>
                      <p className="text-xs md:text-sm text-gray-500 font-medium mt-1">
                        <span className="text-blue-600 font-bold">{review.role}</span> at {review.company}
                      </p>
                    </div>
                  </div>

                </div>
              </div>
            );
          })}
        </div>

        {/* Navigation Dots */}
        <div className="flex justify-center gap-3 mt-8">
          {reviews.map((_, index) => (
            <button
              key={index}
              onClick={() => setCurrentIndex(index)}
              className={`h-2.5 rounded-full transition-all duration-300 ${
                index === currentIndex ? "bg-blue-600 w-10 shadow-md" : "bg-gray-300 w-2.5 hover:bg-blue-300"
              }`}
              aria-label={`Go to slide ${index + 1}`}
            ></button>
          ))}
        </div>

      </div>
    </section>
  );
};

export default Testimonials;