"use client";
import ApplicationGateway, { ApplicationLink } from "@/components/ApplicationGateway";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CTA from "@/components/CTA";
import { useParams } from "next/navigation";
import { useState, useTransition } from "react";
import { supabase } from "@/lib/supabase";
import { createLeadWithStaffAssignment } from "@/app/actions"; // Server action import
import { Loader2 } from "lucide-react"; // Icon

// === ডাটাবেস: দেশ অনুযায়ী কোম্পানিগুলোর তালিকা ===
type CompanyCard = {name:string;industry:string;role:string};
const countryData: Record<string,{name:string;flag:string;description:string;companies:CompanyCard[]}> = {
  // 1. Saudi Arabia
  "saudi-arabia": {
    name: "Saudi Arabia",
    flag: "🇸🇦",
    description: "The largest labor market in the Middle East with massive opportunities in Mega Projects (NEOM, Red Sea), Oil & Gas, and Retail.",
    companies:[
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
    companies:[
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
    companies:[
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
    companies:[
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
    companies:[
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
    companies:[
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
    companies:[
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
    companies:[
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
    companies:[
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
    companies:[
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
    companies:[
      { name: "Brunei Shell", industry: "Oil & Gas", role: "Rigger" },
      { name: "Adinin Group", industry: "Construction", role: "General Worker" },
      { name: "Hua Ho Dept Store", industry: "Retail", role: "Sales Staff" },
    ]
  },
  // 12. Laos
  "laos": {
    name: "Laos",
    flag: "🇱🇦",
    description: "Emerging opportunities in Mining, Energy, and Manufacturing sectors.",
    companies:[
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
    companies:[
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
    companies:[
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
    companies:[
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
    companies:[
      { name: "Global Construction", industry: "Construction", role: "General Worker" },
      { name: "City Hospitality", industry: "Hotel & Tourism", role: "Housekeeping" },
      { name: "Metro Transport", industry: "Logistics", role: "Driver" },
    ]
  }
};

export default function CompanyListPage() {
  const params = useParams();
  const slug = params.country as string;
  const [isPending, startTransition] = useTransition();
  const [loading, setLoading] = useState(false);
  const[isSuccess, setIsSuccess] = useState(false); // To show WhatsApp redirect screen

  // === সেফলি ডাটা লোড করা ===
  let data = countryData[slug];

  if (!data) {
    data = { ...countryData["default"] };
    if (slug) {
        data.name = slug.replace(/-/g, " ").toUpperCase();
    }
  }

  const[selectedCompany, setSelectedCompany] = useState<CompanyCard|null>(null);
  const [showApplyForm, setShowApplyForm] = useState(false);

  const handleCheckEligibility = (company: CompanyCard) => {
    setSelectedCompany(company);
    setShowApplyForm(false);
    setIsSuccess(false); // Reset success state when a new modal opens
  };

  const handleClosePopup = () => {
    setSelectedCompany(null);
    setShowApplyForm(false);
    setIsSuccess(false);
  };

  // === Updated Submit Handler (WhatsApp Auto Redirect Logic) ===
  

  return (
    <main className="bg-surface-slate-50 min-h-screen relative font-sans text-ink-slate-800">
      <Navbar />

      {/* Hero Section */}
      <section className="bg-gradient-to-br from-surface-blue-50 to-surface-indigo-50 pt-36 pb-24 px-6 text-center border-b border-line-slate-200">
        <div className="text-7xl mb-6 animate-bounce inline-block">{data.flag}</div>
        <h1 className="text-4xl md:text-5xl font-extrabold text-ink-slate-900 mb-6">
          Top Employers in <span className="text-ink-blue-600">{data.name}</span>
        </h1>
        <p className="text-lg md:text-xl text-ink-slate-500 max-w-3xl mx-auto leading-relaxed">
          {data.description}
        </p>
      </section>

      {/* Companies Grid */}
      <section className="max-w-7xl mx-auto px-6 py-20">
        <div className="flex items-center justify-between mb-8 border-b border-line-slate-200 pb-4">
            <p className="text-sm font-bold text-ink-slate-600 uppercase tracking-widest">
                Partner Network
            </p>
            <span className="bg-surface-blue-100 text-ink-blue-700 text-xs font-bold px-3 py-1 rounded-full">
                {data.companies.length} Companies Listed
            </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {data.companies.map((company, index) => (
            <div key={index} className="bg-surface-white border border-line-slate-100 p-8 rounded-2xl shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 group flex flex-col justify-between h-full">

              <div>
                  <div className="flex items-center justify-between mb-6">
                    <div className="w-14 h-14 bg-surface-slate-50 rounded-xl flex items-center justify-center text-3xl group-hover:bg-surface-blue-50 transition border border-line-slate-100">
                      🏢
                    </div>
                    <span className="flex items-center gap-1.5 text-xs print:text-[10px] font-bold bg-surface-blue-50 text-ink-blue-700 px-3 py-1.5 rounded-full border border-line-blue-100 uppercase tracking-wide">
                      Confirm availability
                    </span>
                  </div>

                  <h3 className="text-xl font-bold text-ink-slate-900 mb-3 group-hover:text-ink-blue-600 transition">{company.name}</h3>

                  <div className="space-y-3 mb-6">
                    <div className="flex items-center gap-2 text-sm text-ink-slate-500 bg-surface-slate-50 p-2 rounded-lg">
                        <span className="text-lg">🏭</span>
                        <span className="font-medium">{company.industry}</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm text-ink-slate-500 bg-surface-slate-50 p-2 rounded-lg">
                        <span className="text-lg">👷</span>
                        <span className="font-medium">{company.role}</span>
                    </div>
                  </div>
              </div>

              <button
                onClick={() => handleCheckEligibility(company)}
                className="w-full bg-slate-900 text-white py-3 rounded-xl font-bold text-sm hover:bg-action-blue-600 transition shadow-lg active:scale-95 flex items-center justify-center gap-2"
              >
                Apply for Jobs 🚀
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* === MODAL FORM & REDIRECT SCREEN === */}
      {selectedCompany && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-surface-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden relative animate-in zoom-in-95 duration-300">

            <button onClick={handleClosePopup} className="absolute top-4 right-4 z-20 text-ink-slate-600 hover:text-ink-red-500 bg-surface-slate-100 hover:bg-surface-red-50 rounded-full w-8 h-8 flex items-center justify-center transition">✕</button>

            {!showApplyForm ? (
                // --- STEP 1: Details & Proceed ---
                <div className="p-10 text-center">
                    <div className="w-20 h-20 bg-surface-blue-50 rounded-full mx-auto flex items-center justify-center mb-6 border-4 border-white shadow-lg text-4xl">
                        <span className="font-bold text-ink-blue-700">{selectedCompany.name.charAt(0)}</span>
                    </div>
                    <h2 className="text-2xl font-bold text-ink-slate-900 mb-2">{selectedCompany.name}</h2>
                    <p className="text-sm text-ink-slate-500 mb-8 uppercase tracking-wide font-bold">{selectedCompany.industry}</p>

                    <div className="bg-surface-blue-50 border border-line-blue-100 rounded-xl p-5 mb-8">
                        <p className="text-ink-blue-800 font-semibold">
                            Confirm availability
                        </p>
                        <p className="text-sm text-ink-blue-800 mt-2 leading-relaxed" lang="bn">এই প্রতিষ্ঠানের বর্তমান শূন্যপদের সংখ্যা নিশ্চিত নয়। আবেদন করার আগে আমাদের প্রতিনিধির কাছ থেকে উপলব্ধ পদ ও সংখ্যা নিশ্চিত করুন।</p>
                        <p className="text-xs text-ink-blue-700 mt-3 uppercase font-bold tracking-wider">Role of interest: {selectedCompany.role}</p>
                    </div>

                    <div className="flex gap-3">
                        <button onClick={handleClosePopup} className="flex-1 bg-surface-slate-100 text-ink-slate-600 py-3.5 rounded-xl font-bold hover:bg-surface-slate-200 transition">Cancel</button>
                        <ApplicationLink className="flex-1 bg-action-blue-600 text-white py-3.5 rounded-xl font-bold hover:bg-blue-700 shadow-lg transition transform active:scale-95">Proceed to Apply</ApplicationLink>
                    </div>
                </div>
            ) : isSuccess ? (
                // --- STEP 3: Redirecting to WhatsApp ---
                <div className="p-12 text-center bg-surface-white min-h-[400px] flex flex-col items-center justify-center">
                    <div className="w-24 h-24 bg-[#25D366]/10 rounded-full flex items-center justify-center mx-auto mb-6 relative">
                        <Loader2 className="absolute inset-0 m-auto text-[#25D366] animate-spin" size={96} strokeWidth={1} />
                        <svg className="w-12 h-12 fill-[#25D366] animate-pulse" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.305-.883-.653-1.48-1.459-1.653-1.756-.173-.298-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 0 0-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/>
                        </svg>
                    </div>
                    <h2 className="text-2xl font-black text-ink-slate-800 mb-2">Connecting to WhatsApp...</h2>
                    <p className="text-ink-slate-500 font-medium">Please wait while we transfer you to our executive.</p>
                </div>
            ) : (
                // --- STEP 2: The Application Form ---
                <div className="flex flex-col h-full bg-surface-white">
                    <div className="bg-gradient-to-br from-[#075E54] to-[#128C7E] p-8 text-white text-center">
                        <h2 className="text-xl font-bold">Apply for {selectedCompany.name}</h2>
                        <p className="text-xs text-emerald-100 uppercase tracking-widest mt-1">Submit your details to connect</p>
                    </div>
                    <ApplicationGateway />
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
