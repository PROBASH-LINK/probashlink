import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CTA from "@/components/CTA";
import Link from "next/link"; 

export default function AsiaPage() {
  // এশিয়ার দেশগুলোর তালিকা
  const countries = [
    { 
      name: "Malaysia", 
      icon: "🇲🇾", 
      desc: "Factory & Plantation",
      slug: "malaysia",
      color: "text-blue-600"
    },
    { 
      name: "Singapore", 
      icon: "🇸🇬", 
      desc: "Construction & Shipyard",
      slug: "singapore",
      color: "text-red-600"
    },
    { 
      name: "South Korea", 
      icon: "🇰🇷", 
      desc: "Manufacturing (EPS)",
      slug: "south-korea",
      color: "text-blue-800"
    },
    { 
      name: "Maldives", 
      icon: "🇲🇻", 
      desc: "Resort & Hospitality",
      slug: "maldives",
      color: "text-teal-600"
    },
    { 
      name: "Brunei", 
      icon: "🇧🇳", 
      desc: "Oil & Construction",
      slug: "brunei",
      color: "text-yellow-600"
    },
  ];

  return (
    <main className="bg-white min-h-screen font-sans">
      <Navbar />
      
      {/* Hero Section */}
      <section className="text-center py-20 px-6 bg-green-50">
        <h1 className="text-4xl md:text-5xl font-bold text-gray-900 mb-6">
          Asia Opportunities
        </h1>
        <p className="text-gray-500 text-lg max-w-2xl mx-auto">
          Secure high-paying jobs in top Asian countries with guaranteed visa processing.
        </p>
      </section>

      {/* Cards Section */}
      <section className="max-w-6xl mx-auto px-6 mb-20 mt-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {countries.map((country, index) => (
            <Link 
              key={index} 
              href={`/services/${country.slug}`} // জব লিস্ট পেজে যাবে
              className="block h-full group"
            >
              <div className="border border-gray-100 p-10 rounded-xl text-center hover:shadow-xl hover:border-green-200 transition bg-white h-full flex flex-col justify-between cursor-pointer">
                <div>
                  <div className={`text-6xl mb-8 h-24 flex items-center justify-center transform group-hover:scale-110 transition duration-300`}>
                    {country.icon}
                  </div>
                  
                  <h3 className="font-bold text-gray-900 text-2xl mb-3">{country.name}</h3>
                  <p className="text-sm text-gray-400 mb-8 font-medium">{country.desc}</p>
                </div>
                
                <span className="text-green-600 text-sm font-bold flex items-center justify-center gap-1 group-hover:gap-2 transition-all">
                  View Available Jobs <span>→</span>
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <CTA />
      <Footer />
    </main>
  );
}