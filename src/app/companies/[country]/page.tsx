"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CTA from "@/components/CTA";
import { useParams } from "next/navigation";
import { useState } from "react";
import { supabase } from "@/lib/supabase"; // ইম্পোর্ট নিশ্চিত করা হয়েছে

// === ডাটাবেস: দেশ অনুযায়ী কোম্পানিগুলোর তালিকা ===
const countryData: any = {
  // 1. Saudi Arabia
  "saudi-arabia": {
    name: "Saudi Arabia",
    flag: "🇸🇦",
    description: "The largest labor market in the Middle East with massive opportunities in Mega Projects (NEOM, Red Sea), Oil & Gas, and Retail.",
    companies: [
      { name: "Saudi Aramco", industry: "Oil & Gas", role: "Technician / Labor" },
      { name: "Saudi Binladin Group", industry: "Construction", role: "Mason / Carpenter" },
      { name: "Almarai", industry: "Food Production", role: "Driver / Packaging" },
      { name: "El Seif Engineering", industry: "Construction", role: "Steel Fixer / Foreman" },
      { name: "Nesma & Partners", industry: "Infrastructure", role: "Electrician / Plumber" },
      { name: "Al Baik", industry: "Restaurant Chain", role: "Service Crew / Cleaner" },
      { name: "Jarir Bookstore", industry: "Retail", role: "Sales / Stocker" },
      { name: "Panda Retail Company", industry: "Supermarket", role: "Merchandiser" },
      { name: "Abdullah Al Othaim Markets", industry: "Retail", role: "Cashier / Helper" },
      { name: "Saudi Oger", industry: "Construction", role: "General Worker" },
      { name: "Al Khozama Management", industry: "Hospitality", role: "Hotel Staff" },
      { name: "Zamil Industrial", industry: "Manufacturing", role: "Factory Worker" },
      { name: "STC (Saudi Telecom)", industry: "Telecom", role: "Technician Support" },
    ]
  },
  // 2. Dubai / UAE
  "dubai": {
    name: "Dubai (UAE)",
    flag: "🇦🇪",
    description: "Leading hub for Construction, Real Estate, Tourism, and Security jobs.",
    companies: [
      { name: "Emaar Properties", industry: "Real Estate", role: "Construction / Maintenance" },
      { name: "Emirates Group", industry: "Aviation", role: "Airport Loader / Cleaner" },
      { name: "Al Futtaim Group", industry: "Automotive/Retail", role: "Mechanic / Sales" },
      { name: "DP World", industry: "Logistics", role: "Port Operator" },
      { name: "Transguard Group", industry: "Security/Facilities", role: "Security Guard / Cleaner" },
      { name: "Arabtec Construction", industry: "Construction", role: "Mason / Welder" },
      { name: "Lulu Group International", industry: "Retail", role: "Sales / Helper" },
      { name: "Landmark Group", industry: "Retail", role: "Store Keeper" },
      { name: "Damac Properties", industry: "Real Estate", role: "Site Worker" },
      { name: "Aster DM Healthcare", industry: "Healthcare", role: "Cleaner / Ward Boy" },
      { name: "Azadea Group", industry: "Retail/Fashion", role: "Sales Associate" },
      { name: "Sobha Realty", industry: "Construction", role: "Civil Worker" },
    ]
  },
  // 3. Malaysia
  "malaysia": {
    name: "Malaysia",
    flag: "🇲🇾",
    description: "Huge demand for Factory Workers, Plantation, and Construction sectors.",
    companies: [
      { name: "Top Glove", industry: "Manufacturing", role: "Factory Worker" },
      { name: "Petronas", industry: "Oil & Gas", role: "General Worker" },
      { name: "Sime Darby Plantation", industry: "Agriculture", role: "Plantation Worker" },
      { name: "Genting Group", industry: "Tourism/Casino", role: "Hotel Staff / Cleaner" },
      { name: "Gamuda Berhad", industry: "Construction", role: "Civil Labor" },
      { name: "IJM Corporation", industry: "Construction", role: "Site Worker" },
      { name: "Hartalega", industry: "Manufacturing", role: "Production Operator" },
      { name: "Supermax Corp", industry: "Manufacturing", role: "Packer" },
      { name: "IOI Corporation", industry: "Plantation", role: "Harvester" },
      { name: "YTL Corporation", industry: "Infrastructure", role: "Construction Worker" },
      { name: "Panasonic Malaysia", industry: "Electronics", role: "Assembler" },
      { name: "Sony EMCS", industry: "Electronics", role: "Operator" },
    ]
  },
  // 4. Qatar
  "qatar": {
    name: "Qatar",
    flag: "🇶🇦",
    description: "High demand in Infrastructure, Hospitality, and Oil sectors.",
    companies: [
      { name: "Qatar Airways", industry: "Aviation", role: "Cargo Handler" },
      { name: "Qatar Petroleum", industry: "Oil & Gas", role: "Field Worker" },
      { name: "UCC Holding", industry: "Construction", role: "General Labor" },
      { name: "Ashghal", industry: "Infrastructure", role: "Road Worker" },
      { name: "Hamad Medical Corp", industry: "Healthcare", role: "Support Staff" },
      { name: "Al Jaber Group", industry: "Construction", role: "Heavy Driver" },
      { name: "Woqod", industry: "Fuel/Retail", role: "Pump Attendant" },
      { name: "Carrefour Qatar", industry: "Retail", role: "Sales / Stocker" },
    ]
  },
  // 5. Oman
  "oman": {
    name: "Oman",
    flag: "🇴🇲",
    description: "Opportunities in Oil, Construction, and Service sectors.",
    companies: [
      { name: "PDO", industry: "Oil & Gas", role: "Rig Helper" },
      { name: "Galfar Engineering", industry: "Construction", role: "Civil Worker" },
      { name: "Oman Air", industry: "Aviation", role: "Ground Staff" },
      { name: "Lulu Oman", industry: "Retail", role: "Counter Staff" },
      { name: "Bahwan Engineering", industry: "Engineering", role: "AC Technician" },
    ]
  },
  // 6. Kuwait
  "kuwait": {
    name: "Kuwait",
    flag: "🇰🇼",
    description: "Recruiting for Maintenance, Oil Fields, and Retail.",
    companies: [
      { name: "Alghanim Industries", industry: "Diversified", role: "Warehouse" },
      { name: "Kuwait Oil Company", industry: "Oil & Gas", role: "Field Labor" },
      { name: "Sultan Center", industry: "Retail", role: "Shelf Stacker" },
      { name: "Combined Group", industry: "Construction", role: "Road Worker" },
    ]
  },
  // 7. Bahrain
  "bahrain": {
    name: "Bahrain",
    flag: "🇧🇭",
    description: "Jobs available in Aluminum, Construction, and Services.",
    companies: [
      { name: "Bapco", industry: "Oil & Gas", role: "Plant Operator" },
      { name: "Alba", industry: "Manufacturing", role: "Factory Worker" },
      { name: "Nass Corporation", industry: "Construction", role: "Scaffolder" },
      { name: "Al Rashid Group", industry: "Retail", role: "Sales Assistant" },
    ]
  },
  // 8. Singapore
  "singapore": {
    name: "Singapore",
    flag: "🇸🇬",
    description: "Strictly regulated market for Shipyards and Construction.",
    companies: [
      { name: "Keppel O&M", industry: "Shipyard", role: "Welder / Fitter" },
      { name: "Sembcorp Marine", industry: "Shipyard", role: "Marine Trades" },
      { name: "Woh Hup", industry: "Construction", role: "Construction Worker" },
      { name: "Certis Cisco", industry: "Security", role: "Auxiliary Police" },
    ]
  },
  // 9. South Korea
  "south-korea": {
    name: "South Korea",
    flag: "🇰🇷",
    description: "Government to Government (EPS) opportunities.",
    companies: [
      { name: "Samsung Heavy Ind", industry: "Shipbuilding", role: "Welder" },
      { name: "Hyundai Engineering", industry: "Construction", role: "Site Worker" },
      { name: "LG Electronics", industry: "Manufacturing", role: "Assembly Line" },
      { name: "SMEs", industry: "Manufacturing", role: "Factory Worker" },
    ]
  },
  // 10. Maldives
  "maldives": {
    name: "Maldives",
    flag: "🇲🇻",
    description: "Famous for Resort, Hotel, and Tourism jobs.",
    companies: [
      { name: "Villa Group", industry: "Hospitality", role: "Room Attendant" },
      { name: "Universal Resorts", industry: "Hospitality", role: "Kitchen Helper" },
      { name: "MTCC", industry: "Transport", role: "Driver / Crew" },
    ]
  },
  // 11. Brunei
  "brunei": {
    name: "Brunei",
    flag: "🇧🇳",
    description: "Construction and Oil field services.",
    companies: [
      { name: "Brunei Shell", industry: "Oil & Gas", role: "Rigger" },
      { name: "Adinin Group", industry: "Construction", role: "General Worker" },
      { name: "Hua Ho Dept Store", industry: "Retail", role: "Sales Staff" },
    ]
  },
  // 12. Italy
  "italy": {
    name: "Italy",
    flag: "🇮🇹",
    description: "Seasonal Work Visas in Agriculture and Shipyards.",
    companies: [
      { name: "Fincantieri", industry: "Shipbuilding", role: "Welder" },
      { name: "Webuild", industry: "Construction", role: "Civil Worker" },
      { name: "Ferrero", industry: "Food Production", role: "Factory Worker" },
    ]
  },
  // 13. Romania
  "romania": {
    name: "Romania",
    flag: "🇷🇴",
    description: "Hiring for Construction and Food Delivery.",
    companies: [
      { name: "Erbasu", industry: "Construction", role: "General Worker" },
      { name: "Glovo Romania", industry: "Delivery", role: "Delivery Rider" },
      { name: "Kaufland", industry: "Retail", role: "Warehouse Worker" },
    ]
  },
  // 14. Poland
  "poland": {
    name: "Poland",
    flag: "🇵🇱",
    description: "Factory, Warehouse, and Meat Processing jobs.",
    companies: [
      { name: "Budimex", industry: "Construction", role: "General Builder" },
      { name: "Animex Foods", industry: "Food Processing", role: "Meat Cutter" },
      { name: "Amazon Fulfillment", industry: "Logistics", role: "Warehouse Associate" },
    ]
  },
  
  // === DEFAULT DATA (এরর ফিক্সের জন্য জরুরি) ===
  "default": {
    name: "Global Partners",
    flag: "🌍",
    description: "We work with top-tier companies worldwide ensuring safe migration.",
    companies: [
      { name: "Global Construction", industry: "Construction", role: "General Worker" },
      { name: "City Hospitality", industry: "Hotel & Tourism", role: "Housekeeping" },
      { name: "Metro Transport", industry: "Logistics", role: "Driver" },
    ]
  }
};

export default function CompanyListPage() {
  const params = useParams();
  const slug = params.country as string;
  
  // === সেফলি ডাটা লোড করা ===
  let data = countryData[slug];

  // যদি স্ল্যাগ অনুযায়ী ডাটা না পাওয়া যায়, তবে ডিফল্ট ডাটা ব্যবহার করা হবে
  if (!data) {
    data = { ...countryData["default"] };
    if (slug) {
        data.name = slug.replace(/-/g, " ").toUpperCase();
    }
  }

  const [selectedCompany, setSelectedCompany] = useState<any>(null);
  const [hiringCount, setHiringCount] = useState(0);
  const [showApplyForm, setShowApplyForm] = useState(false);

  const handleCheckEligibility = (company: any) => {
    const randomCount = Math.floor(Math.random() * (50 - 10 + 1)) + 10;
    setHiringCount(randomCount);
    setSelectedCompany(company);
    setShowApplyForm(false);
  };

  const handleClosePopup = () => {
    setSelectedCompany(null);
    setShowApplyForm(false);
  };

  // src/app/companies/[country]/page.tsx এঁর handleFormSubmit ফাংশনটি রিপ্লেস করুন

  const handleFormSubmit = async (e: any) => {
    e.preventDefault();
    
    // ডাটাবেসের জন্য অবজেক্ট তৈরি
    const leadData = {
      name: e.target.elements.name.value,
      mobile: e.target.elements.mobile.value,
      city: e.target.elements.address.value, // address ফিল্ডকে city হিসেবে ধরা হয়েছে
      country: data.name, // কোন দেশের পেজ থেকে আসছে
      trade: selectedCompany.role.split('/')[0], // কোন কাজের জন্য
      status: "New",
      source: "web" // সোর্স আইডেন্টিফায়ার
    };

    try {
      const { error } = await supabase.from('leads').insert([leadData]);
      if (error) throw error;
      
      alert(`Request Received! We will contact you soon for ${selectedCompany.name}.`);
      handleClosePopup();
    } catch (err: any) {
      alert("Error: " + err.message);
    }
  };

  return (
    <main className="bg-white min-h-screen relative">
      <Navbar />

      {/* Hero Section */}
      <section className="bg-blue-50 py-20 px-6 text-center">
        <div className="text-6xl mb-4">{data.flag}</div>
        <h1 className="text-4xl md:text-5xl font-bold text-gray-900 mb-4">
          Top Employers in {data.name}
        </h1>
        <p className="text-xl text-gray-500 max-w-2xl mx-auto">
          {data.description}
        </p>
      </section>

      {/* Companies Grid */}
      <section className="max-w-6xl mx-auto px-6 py-20">
        <div className="text-sm text-gray-400 font-bold uppercase mb-6 tracking-wider">
            Displaying {data.companies.length} Companies
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {data.companies.map((company: any, index: number) => (
            <div key={index} className="bg-white border border-gray-100 p-8 rounded-xl hover:shadow-xl transition group hover:border-blue-200">
              <div className="flex items-center justify-between mb-4">
                <div className="w-12 h-12 bg-gray-50 rounded-lg flex items-center justify-center text-2xl group-hover:bg-blue-100 transition">
                  🏢
                </div>
                <span className="text-xs font-bold bg-green-50 text-green-700 px-3 py-1 rounded-full border border-green-100 uppercase tracking-wide">
                  Hiring
                </span>
              </div>
              
              <h3 className="text-xl font-bold text-gray-900 mb-2">{company.name}</h3>
              <div className="space-y-2">
                <p className="text-sm text-gray-500 flex items-center gap-2">
                    <span className="text-gray-400">Industry:</span> {company.industry}
                </p>
                <div className="border-t border-gray-50 pt-3 mt-3">
                    <p className="text-xs text-gray-400 font-bold uppercase mb-1 tracking-wider">Most Common Role</p>
                    <p className="font-semibold text-blue-600">{company.role}</p>
                </div>
              </div>

              <button 
                onClick={() => handleCheckEligibility(company)}
                className="w-full mt-6 bg-gray-900 text-white py-2.5 rounded-lg font-bold hover:bg-blue-600 transition shadow-md"
              >
                Check Eligibility
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* === MODAL FORM === */}
      {selectedCompany && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-lg rounded-2xl p-0 relative shadow-2xl overflow-hidden">
            
            <button onClick={handleClosePopup} className="absolute top-4 right-4 z-10 text-gray-500 hover:text-red-600 bg-gray-100 rounded-full w-8 h-8 flex items-center justify-center transition">✕</button>

            {!showApplyForm ? (
                <div className="p-8 text-center">
                    <div className="w-20 h-20 bg-blue-50 rounded-full mx-auto flex items-center justify-center mb-4 border-4 border-blue-100 text-4xl shadow-inner">
                        <span className="font-bold text-blue-600">{selectedCompany.name.charAt(0)}</span>
                    </div>
                    <h2 className="text-2xl font-bold text-gray-900 mb-1">{selectedCompany.name}</h2>
                    <p className="text-sm text-gray-500 mb-6">{selectedCompany.industry}</p>
                    <div className="bg-green-50 border border-green-100 rounded-xl p-4 mb-6">
                        <p className="text-green-800 font-medium">
                        We are hiring <span className="font-extrabold text-2xl">{hiringCount}</span> people for this role.
                        </p>
                        <p className="text-xs text-green-600 mt-1">Role: {selectedCompany.role}</p>
                    </div>
                    <div className="flex gap-3 mt-6">
                        <button onClick={handleClosePopup} className="flex-1 bg-gray-100 text-gray-700 py-3 rounded-xl font-bold">Close</button>
                        <button onClick={() => setShowApplyForm(true)} className="flex-1 bg-[#0091ff] text-white py-3 rounded-xl font-bold hover:bg-blue-600 shadow-lg">Apply Now</button>
                    </div>
                </div>
            ) : (
                <div className="p-0">
                    <div className="bg-blue-600 p-6 text-white text-center">
                        <h2 className="text-xl font-bold">Apply for {selectedCompany.name}</h2>
                        <p className="text-sm opacity-90">Fill the form to request a call</p>
                    </div>
                    <form onSubmit={handleFormSubmit} className="p-6 space-y-4">
                        <div>
                            <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Full Name</label>
                            <input required name="name" type="text" className="w-full px-4 py-2 border rounded-lg outline-none text-sm" placeholder="Your Name" />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Mobile Number</label>
                            <input required name="mobile" type="tel" className="w-full px-4 py-2 border rounded-lg outline-none text-sm" placeholder="01xxxxxxxxx" />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Address</label>
                            <input required name="address" type="text" className="w-full px-4 py-2 border rounded-lg outline-none text-sm" placeholder="District / Thana" />
                        </div>
                        
                        <div className="flex gap-3 pt-2">
                            <button type="button" onClick={() => setShowApplyForm(false)} className="flex-1 bg-gray-100 text-gray-700 py-3 rounded-lg font-bold">Back</button>
                            <button type="submit" className="flex-1 bg-green-600 text-white py-3 rounded-lg font-bold hover:bg-green-700 shadow-lg">Submit Request</button>
                        </div>
                    </form>
                </div>
            )}
          </div>
        </div>
      )}
      <CTA />
      <Footer />
    </main>
  );
}