"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CTA from "@/components/CTA";
import { useParams } from "next/navigation";
import { useState } from "react";
import { supabase } from "@/lib/supabase"; 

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
  // 12. Laos (New Added)
  "laos": {
    name: "Laos",
    flag: "🇱🇦",
    description: "Emerging opportunities in Mining, Energy, and Manufacturing sectors.",
    companies: [
      { name: "Vientiane Solar Power", industry: "Green Energy", role: "Solar Installation Company Work" },
      { name: "Lao-China Construction", industry: "Infrastructure", role: "Construction Worker" },
      { name: "Phu Bia Mining", industry: "Mining (Gold & Copper)", role: "Gold and Coal Miner" },
      { name: "Savan Export Zone", industry: "Manufacturing", role: "Factory Worker" },
      { name: "Xayaburi Hydro", industry: "Energy Project", role: "Construction Worker" },
      { name: "Lao Garment Corp", industry: "Production", role: "Factory Worker" },
    ]
  },
  // 13. Italy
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
  // 14. Romania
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
  // 15. Poland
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
  
  // === DEFAULT DATA ===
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
    <main className="bg-slate-50 min-h-screen relative font-sans text-slate-800">
      <Navbar />

      {/* Hero Section */}
      {/* UPDATE: Added padding-top (pt-36) so content isn't hidden behind the fixed navbar */}
      <section className="bg-gradient-to-br from-blue-50 to-indigo-50 pt-36 pb-24 px-6 text-center border-b border-slate-200">
        <div className="text-7xl mb-6 animate-bounce inline-block">{data.flag}</div>
        <h1 className="text-4xl md:text-5xl font-extrabold text-slate-900 mb-6">
          Top Employers in <span className="text-blue-600">{data.name}</span>
        </h1>
        <p className="text-lg md:text-xl text-slate-500 max-w-3xl mx-auto leading-relaxed">
          {data.description}
        </p>
      </section>

      {/* Companies Grid */}
      <section className="max-w-7xl mx-auto px-6 py-20">
        <div className="flex items-center justify-between mb-8 border-b border-slate-200 pb-4">
            <p className="text-sm font-bold text-slate-400 uppercase tracking-widest">
                Partner Network
            </p>
            <span className="bg-blue-100 text-blue-700 text-xs font-bold px-3 py-1 rounded-full">
                {data.companies.length} Companies Listed
            </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {data.companies.map((company: any, index: number) => (
            <div key={index} className="bg-white border border-slate-100 p-8 rounded-2xl shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 group flex flex-col justify-between h-full">
              
              <div>
                  <div className="flex items-center justify-between mb-6">
                    <div className="w-14 h-14 bg-slate-50 rounded-xl flex items-center justify-center text-3xl group-hover:bg-blue-50 transition border border-slate-100">
                      🏢
                    </div>
                    <span className="flex items-center gap-1.5 text-[10px] font-bold bg-green-50 text-green-600 px-3 py-1.5 rounded-full border border-green-100 uppercase tracking-wide">
                      <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span> Hiring
                    </span>
                  </div>
                  
                  <h3 className="text-xl font-bold text-slate-900 mb-3 group-hover:text-blue-600 transition">{company.name}</h3>
                  
                  <div className="space-y-3 mb-6">
                    <div className="flex items-center gap-2 text-sm text-slate-500 bg-slate-50 p-2 rounded-lg">
                        <span className="text-lg">🏭</span>
                        <span className="font-medium">{company.industry}</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm text-slate-500 bg-slate-50 p-2 rounded-lg">
                        <span className="text-lg">👷</span>
                        <span className="font-medium">{company.role}</span>
                    </div>
                  </div>
              </div>

              <button 
                onClick={() => handleCheckEligibility(company)}
                className="w-full bg-slate-900 text-white py-3 rounded-xl font-bold text-sm hover:bg-blue-600 transition shadow-lg active:scale-95 flex items-center justify-center gap-2"
              >
                Apply for Jobs 🚀
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* === MODAL FORM === */}
      {selectedCompany && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden relative animate-in zoom-in-95 duration-300">
            
            <button onClick={handleClosePopup} className="absolute top-4 right-4 z-20 text-slate-400 hover:text-red-500 bg-white/50 hover:bg-red-50 rounded-full w-8 h-8 flex items-center justify-center transition">✕</button>

            {!showApplyForm ? (
                <div className="p-10 text-center">
                    <div className="w-20 h-20 bg-blue-50 rounded-full mx-auto flex items-center justify-center mb-6 border-4 border-white shadow-lg text-4xl">
                        <span className="font-bold text-blue-600">{selectedCompany.name.charAt(0)}</span>
                    </div>
                    <h2 className="text-2xl font-bold text-slate-900 mb-2">{selectedCompany.name}</h2>
                    <p className="text-sm text-slate-500 mb-8 uppercase tracking-wide font-bold">{selectedCompany.industry}</p>
                    
                    <div className="bg-green-50 border border-green-100 rounded-xl p-5 mb-8">
                        <p className="text-green-800 font-medium">
                            Currently Hiring: <span className="font-black text-2xl ml-1">{hiringCount}</span> Roles
                        </p>
                        <p className="text-xs text-green-600 mt-1 uppercase font-bold tracking-wider">Position: {selectedCompany.role}</p>
                    </div>
                    
                    <div className="flex gap-3">
                        <button onClick={handleClosePopup} className="flex-1 bg-slate-100 text-slate-600 py-3.5 rounded-xl font-bold hover:bg-slate-200 transition">Cancel</button>
                        <button onClick={() => setShowApplyForm(true)} className="flex-1 bg-blue-600 text-white py-3.5 rounded-xl font-bold hover:bg-blue-700 shadow-lg transition transform active:scale-95">Proceed to Apply</button>
                    </div>
                </div>
            ) : (
                <div className="flex flex-col h-full">
                    <div className="bg-blue-600 p-6 text-white text-center">
                        <h2 className="text-lg font-bold">Apply for {selectedCompany.name}</h2>
                        <p className="text-xs opacity-80 uppercase tracking-widest mt-1">Quick Application Form</p>
                    </div>
                    <form onSubmit={handleFormSubmit} className="p-8 space-y-5">
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">Full Name</label>
                            <input required name="name" type="text" className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 transition text-sm font-medium" placeholder="e.g. Md. Rahim" />
                        </div>
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">Mobile Number</label>
                            <input required name="mobile" type="tel" className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 transition text-sm font-medium font-mono" placeholder="017XXXXXXXX" />
                        </div>
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">Current Location</label>
                            <input required name="address" type="text" className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 transition text-sm font-medium" placeholder="District / Thana" />
                        </div>
                        
                        <div className="flex gap-3 pt-4">
                            <button type="button" onClick={() => setShowApplyForm(false)} className="flex-1 bg-slate-100 text-slate-600 py-3.5 rounded-xl font-bold hover:bg-slate-200 transition">Back</button>
                            <button type="submit" className="flex-1 bg-green-600 text-white py-3.5 rounded-xl font-bold hover:bg-green-700 shadow-lg transition transform active:scale-95">Submit Request</button>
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