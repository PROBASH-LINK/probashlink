"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CTA from "@/components/CTA";
import { useParams } from "next/navigation";
import { useState, useTransition } from "react";
import { supabase } from "@/lib/supabase"; 
import { createLeadWithStaffAssignment } from "@/app/actions"; // Server action import
import { Loader2 } from "lucide-react"; // Icon

// === ডাটাবেস: দেশ অনুযায়ী কোম্পানিগুলোর তালিকা ===
const countryData: any = {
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

  const[selectedCompany, setSelectedCompany] = useState<any>(null);
  const[hiringCount, setHiringCount] = useState(0);
  const [showApplyForm, setShowApplyForm] = useState(false);

  const handleCheckEligibility = (company: any) => {
    const randomCount = Math.floor(Math.random() * (50 - 10 + 1)) + 10;
    setHiringCount(randomCount);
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
  const handleFormSubmit = async (e: any) => {
    e.preventDefault();
    setLoading(true);
    
    const name = e.target.elements.name.value;
    const mobile = e.target.elements.mobile.value;
    const city = e.target.elements.address.value; // address field used as city

    startTransition(async () => {
      const cleanMobile = mobile.replace(/\D/g, "");
      const phoneRegex = /^01[3-9][0-9]{8}$/;

      if (!phoneRegex.test(cleanMobile)) {
        alert("Please enter a valid 11-digit mobile number.");
        setLoading(false);
        return;
      }

      try {
        // ডুপ্লিকেট চেক
        const { data: existingLead, error: checkError } = await supabase
            .from('leads')
            .select('mobile')
            .eq('mobile', cleanMobile)
            .maybeSingle();

        if (existingLead) {
            alert("This number is already registered.");
            setLoading(false);
            return;
        }

        // Server Action for Assignment (Web Leads / Country specific logic)
        const tradeRole = selectedCompany.role.split('/')[0];
        const result = await createLeadWithStaffAssignment({
          name: name,
          mobile: cleanMobile,
          city: city,
          country: data.name, 
          trade: tradeRole,
          source: "web", // This ensures it goes to Organic Web Leads Dashboard
        });

        if (!result.success) throw new Error(result.message);

        // Show Redirecting Screen
        setIsSuccess(true);
        setLoading(false);

        // WhatsApp Redirect Logic
        const assignedName = result.staffName || "Consultant";
        let assignedPhone = result.staffPhone || "01964716016";

        // Format phone number
        assignedPhone = assignedPhone.replace(/\D/g, "");
        if (assignedPhone.startsWith("0")) assignedPhone = "88" + assignedPhone;
        if (!assignedPhone.startsWith("880")) assignedPhone = "880" + assignedPhone;

        const msg = `আসসালামু আলাইকুম ${assignedName}।\nআমি আপনাদের ওয়েবসাইটে ${selectedCompany.name} (${data.name}) এর জন্য আবেদন করেছি।\nআমার তথ্য:\n👤 নাম: ${name}\n📞 মোবাইল: ${cleanMobile}\n🏙️ জেলা: ${city}\nআমি এই কাজটির বিষয়ে বিস্তারিত জানতে চাচ্ছি।`;

        const encodedMsg = encodeURIComponent(msg);
        const waUrl = `https://wa.me/${assignedPhone}?text=${encodedMsg}`;
        
        // Open WhatsApp instantly
        window.location.href = waUrl;

      } catch (err: any) {
        alert("Submission failed. Please check your connection.");
        console.error(err);
        setLoading(false);
      }
    });
  };

  return (
    <main className="bg-slate-50 min-h-screen relative font-sans text-slate-800">
      <Navbar />

      {/* Hero Section */}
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

      {/* === MODAL FORM & REDIRECT SCREEN === */}
      {selectedCompany && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden relative animate-in zoom-in-95 duration-300">
            
            <button onClick={handleClosePopup} className="absolute top-4 right-4 z-20 text-slate-400 hover:text-red-500 bg-slate-100 hover:bg-red-50 rounded-full w-8 h-8 flex items-center justify-center transition">✕</button>

            {!showApplyForm ? (
                // --- STEP 1: Details & Proceed ---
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
            ) : isSuccess ? (
                // --- STEP 3: Redirecting to WhatsApp ---
                <div className="p-12 text-center bg-white min-h-[400px] flex flex-col items-center justify-center">
                    <div className="w-24 h-24 bg-[#25D366]/10 rounded-full flex items-center justify-center mx-auto mb-6 relative">
                        <Loader2 className="absolute inset-0 m-auto text-[#25D366] animate-spin" size={96} strokeWidth={1} />
                        <svg className="w-12 h-12 fill-[#25D366] animate-pulse" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.305-.883-.653-1.48-1.459-1.653-1.756-.173-.298-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 0 0-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/>
                        </svg>
                    </div>
                    <h2 className="text-2xl font-black text-slate-800 mb-2">Connecting to WhatsApp...</h2>
                    <p className="text-slate-500 font-medium">Please wait while we transfer you to our executive.</p>
                </div>
            ) : (
                // --- STEP 2: The Application Form ---
                <div className="flex flex-col h-full bg-white">
                    <div className="bg-gradient-to-br from-[#075E54] to-[#128C7E] p-8 text-white text-center">
                        <h2 className="text-xl font-bold">Apply for {selectedCompany.name}</h2>
                        <p className="text-xs text-emerald-100 uppercase tracking-widest mt-1">Submit your details to connect</p>
                    </div>
                    <form onSubmit={handleFormSubmit} className="p-8 space-y-5">
                        <div className="space-y-1">
                            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest ml-1">Full Name</label>
                            <input required name="name" type="text" className="w-full px-5 py-4 bg-[#F0F2F5] border border-transparent rounded-2xl outline-none focus:bg-white focus:border-[#25D366] focus:ring-4 focus:ring-[#25D366]/10 transition text-sm font-bold text-slate-800" placeholder="e.g. Md. Rahim" />
                        </div>
                        <div className="space-y-1">
                            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest ml-1">Mobile Number</label>
                            <input required name="mobile" type="tel" maxLength={11} className="w-full px-5 py-4 bg-[#F0F2F5] border border-transparent rounded-2xl outline-none focus:bg-white focus:border-[#25D366] focus:ring-4 focus:ring-[#25D366]/10 transition text-sm font-bold font-mono text-slate-800" placeholder="017XXXXXXXX" />
                        </div>
                        <div className="space-y-1">
                            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest ml-1">City / District</label>
                            <input required name="address" type="text" className="w-full px-5 py-4 bg-[#F0F2F5] border border-transparent rounded-2xl outline-none focus:bg-white focus:border-[#25D366] focus:ring-4 focus:ring-[#25D366]/10 transition text-sm font-bold text-slate-800" placeholder="District / Thana" />
                        </div>
                        
                        <div className="pt-4">
                            <button type="submit" disabled={loading || isPending} className="w-full bg-[#25D366] hover:bg-[#128C7E] text-white py-4 rounded-2xl font-black shadow-xl shadow-[#25D366]/30 transition transform active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2 uppercase tracking-wide">
                                {loading || isPending ? (
                                    <><Loader2 className="animate-spin" size={18}/> Processing...</>
                                ) : (
                                    <>
                                        <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.305-.883-.653-1.48-1.459-1.653-1.756-.173-.298-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 0 0-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/></svg>
                                        Submit & Connect
                                    </>
                                )}
                            </button>
                            <button type="button" onClick={() => setShowApplyForm(false)} className="w-full mt-3 text-slate-400 hover:text-slate-600 text-xs font-bold uppercase tracking-widest py-2">Cancel</button>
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