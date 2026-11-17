"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CTA from "@/components/CTA";
import Testimonials from "@/components/Testimonials";
import { useParams } from "next/navigation";
import Link from "next/link";

// ... (countryJobData অবজেক্টটি আগের মতোই থাকবে, এখানে জায়গা বাঁচানোর জন্য স্কিপ করলাম। আপনার আগের ডাটাই ব্যবহার করবেন) ...
// আপনার আগের countryJobData কোডটি এখানে বসবে...
const countryJobData: Record<string, {name:string;flag:string;description:string;bgColor:string;accentColor?:string;jobs:{title:string;icon:string;color:string;slug:string}[]}> = {
  // 1. Saudi Arabia
  "saudi-arabia": {
    name: "Saudi Arabia",
    flag: "🇸🇦",
    description: "We provide guaranteed visa processing and job placement for various sectors in Saudi Arabia.",
    bgColor: "bg-surface-emerald-50",
    accentColor: "text-ink-emerald-700",
    jobs: [
      { title: "Food Delivery Bike", icon: "🏍️", color: "text-ink-red-600", slug: "food-delivery-bike" },
      { title: "Food Delivery Car", icon: "🚗", color: "text-ink-blue-600", slug: "food-delivery-car" },
      { title: "Indoor Cleaner", icon: "🧹", color: "text-ink-teal-600", slug: "indoor-cleaner" },
      { title: "Hospital Cleaner", icon: "🏥", color: "text-ink-green-600", slug: "hospital-cleaner" },
      { title: "Petrol Pump", icon: "⛽", color: "text-ink-orange-600", slug: "petrol-pump" },
      { title: "Construction", icon: "🏗️", color: "text-ink-yellow-600", slug: "construction-worker" },
      { title: "Factory Worker", icon: "🏭", color: "text-ink-gray-600", slug: "factory-worker" },
      { title: "Restaurant", icon: "🍽️", color: "text-ink-red-500", slug: "restaurant-worker" },
      { title: "Coffee Shop", icon: "☕", color: "text-brown-600", slug: "coffee-shop" },
      { title: "Barber", icon: "💈", color: "text-ink-indigo-600", slug: "barber" },
      { title: "Tailor", icon: "🧵", color: "text-ink-purple-600", slug: "tailor" },
      { title: "Residential Hotel", icon: "🏨", color: "text-ink-blue-500", slug: "residential-hotel-worker" },
      { title: "Warehouse Worker", icon: "📦", color: "text-ink-orange-500", slug: "warehouse-worker" },
      { title: "Free Visa", icon: "✈️", color: "text-ink-sky-600", slug: "free-visa" },
    ]
  },
  // 2. Dubai
  "dubai": {
    name: "Dubai (UAE)",
    flag: "🇦🇪",
    description: "Leading hub for Construction, Real Estate, Tourism, and Security jobs.",
    bgColor: "bg-surface-orange-50",
    accentColor: "text-ink-orange-600",
    jobs: [
      { title: "Food Delivery Bike", icon: "🏍️", color: "text-ink-red-600", slug: "food-delivery-bike" },
      { title: "Security Guard", icon: "👮", color: "text-ink-blue-800", slug: "security-guard" },
      { title: "Airport Loader", icon: "✈️", color: "text-ink-sky-600", slug: "airport-loader" },
      { title: "Shopping Mall Sales", icon: "🛍️", color: "text-ink-pink-600", slug: "mall-sales" },
      { title: "Taxi Driver", icon: "🚖", color: "text-ink-yellow-500", slug: "taxi-driver" },
      { title: "Indoor Cleaner", icon: "🧹", color: "text-ink-teal-600", slug: "indoor-cleaner" },
      { title: "Hotel Waiter", icon: "🍽️", color: "text-ink-orange-500", slug: "waiter" },
      { title: "Car Wash", icon: "🚗", color: "text-ink-blue-500", slug: "car-wash" },
      { title: "Packing Helper", icon: "📦", color: "text-brown-600", slug: "packaging" },
    ]
  },
  // 3. Qatar
  "qatar": {
    name: "Qatar",
    flag: "🇶🇦",
    description: "Opportunities in Hospitality, Stadium Maintenance, and Transport.",
    bgColor: "bg-surface-purple-50",
    accentColor: "text-ink-purple-600",
    jobs: [
      { title: "Limo Car Driver", icon: "🚘", color: "text-ink-purple-600", slug: "limo-driver" },
      { title: "Hospital Cleaner", icon: "🏥", color: "text-ink-green-600", slug: "hospital-cleaner" },
      { title: "Heavy Truck Driver", icon: "🚛", color: "text-ink-blue-700", slug: "heavy-driver" },
      { title: "Office Boy", icon: "☕", color: "text-brown-500", slug: "office-boy" },
      { title: "Chef / Cook", icon: "👨‍🍳", color: "text-ink-orange-500", slug: "chef" },
      { title: "Warehouse Worker", icon: "🏭", color: "text-ink-gray-600", slug: "warehouse" },
      { title: "Scaffolder", icon: "🪜", color: "text-ink-gray-500", slug: "scaffolder" },
      { title: "Steel Fixer", icon: "🏗️", color: "text-ink-yellow-600", slug: "steel-fixer" },
    ]
  },
  // 4. Oman
  "oman": {
    name: "Oman",
    flag: "🇴🇲",
    description: "Looking for Skilled Technicians, Shop Assistants, and Farm workers.",
    bgColor: "bg-surface-red-50",
    accentColor: "text-ink-red-600",
    jobs: [
      { title: "Supermarket Helper", icon: "🛒", color: "text-ink-green-600", slug: "supermarket-helper" },
      { title: "Fish Cutter", icon: "🐟", color: "text-ink-blue-500", slug: "fish-cutter" },
      { title: "AC Repair Tech", icon: "❄️", color: "text-ink-blue-400", slug: "ac-repair" },
      { title: "Date Farm Worker", icon: "🌴", color: "text-ink-green-700", slug: "date-farm" },
      { title: "Coffee Shop", icon: "☕", color: "text-brown-600", slug: "coffee-shop" },
      { title: "Shuttering Carpenter", icon: "🔨", color: "text-ink-yellow-700", slug: "carpenter" },
      { title: "Gypsum Carpenter", icon: "🏠", color: "text-ink-gray-500", slug: "gypsum" },
    ]
  },
  // 5. Kuwait
  "kuwait": {
    name: "Kuwait",
    flag: "🇰🇼",
    description: "High salary jobs in Oil sector, Restaurants, and Salons.",
    bgColor: "bg-surface-green-50",
    accentColor: "text-ink-green-600",
    jobs: [
      { title: "Oil Field Labor", icon: "🛢️", color: "text-ink-black", slug: "oil-field" },
      { title: "Restaurant Crew", icon: "🍔", color: "text-ink-red-500", slug: "restaurant-crew" },
      { title: "Barber / Salon", icon: "💇", color: "text-ink-purple-600", slug: "salon-worker" },
      { title: "Heavy Equipment Op", icon: "🚜", color: "text-ink-yellow-600", slug: "heavy-equip" },
      { title: "Bakery Chef", icon: "🥐", color: "text-ink-orange-400", slug: "bakery" },
      { title: "Gardener", icon: "🌻", color: "text-ink-green-500", slug: "gardener" },
      { title: "Laundry Man", icon: "👕", color: "text-ink-blue-400", slug: "laundry" },
    ]
  },
  // 6. Bahrain
  "bahrain": {
    name: "Bahrain",
    flag: "🇧🇭",
    description: "Hiring for Aluminum Factory, Hotel, and Construction.",
    bgColor: "bg-surface-rose-50",
    accentColor: "text-ink-rose-600",
    jobs: [
      { title: "Aluminum Factory", icon: "🏭", color: "text-ink-gray-600", slug: "aluminum-factory" },
      { title: "Hotel Cleaner", icon: "🧹", color: "text-ink-teal-600", slug: "hotel-cleaner" },
      { title: "Pipe Fitter", icon: "🔧", color: "text-ink-red-600", slug: "pipe-fitter" },
      { title: "General Helper", icon: "👷", color: "text-ink-yellow-600", slug: "helper" },
      { title: "Security Guard", icon: "🛡️", color: "text-ink-blue-800", slug: "security" },
      { title: "Furniture Carpenter", icon: "🪚", color: "text-brown-500", slug: "furniture-carpenter" },
    ]
  },
  // 7. Malaysia
  "malaysia": {
    name: "Malaysia",
    flag: "🇲🇾",
    description: "Huge demand in Glove Factory, Plantation, and Electronics.",
    bgColor: "bg-surface-blue-50",
    accentColor: "text-ink-blue-600",
    jobs: [
      { title: "Glove Factory", icon: "🧤", color: "text-ink-blue-500", slug: "glove-factory" },
      { title: "Plantation (Palm Oil)", icon: "🌴", color: "text-ink-green-700", slug: "plantation" },
      { title: "Construction 6P", icon: "🏗️", color: "text-ink-yellow-600", slug: "construction-my" },
      { title: "Electronics Factory", icon: "📟", color: "text-ink-gray-600", slug: "electronics" },
      { title: "Resort Cleaner", icon: "🧹", color: "text-ink-teal-600", slug: "resort-cleaner" },
      { title: "General Gardener", icon: "🌱", color: "text-ink-green-500", slug: "gardener-my" },
      { title: "Cargo Loader", icon: "📦", color: "text-ink-orange-500", slug: "cargo" },
    ]
  },
  // 8. Singapore
  "singapore": {
    name: "Singapore",
    flag: "🇸🇬",
    description: "Strictly regulated market for Shipyards and Construction.",
    bgColor: "bg-surface-red-50",
    accentColor: "text-ink-red-600",
    jobs: [
      { title: "Shipyard Welder (3G/4G)", icon: "🔥", color: "text-ink-orange-600", slug: "ship-welder" },
      { title: "Marine Fitter", icon: "🚢", color: "text-ink-blue-700", slug: "marine-fitter" },
      { title: "Construction Worker", icon: "🏗️", color: "text-ink-yellow-600", slug: "construction-sg" },
      { title: "General Supervisor", icon: "📋", color: "text-ink-gray-700", slug: "supervisor" },
      { title: "Electrical Technician", icon: "⚡", color: "text-ink-yellow-500", slug: "electrical-sg" },
      { title: "Pipe Fitter", icon: "🔧", color: "text-ink-gray-600", slug: "pipe-fitter-sg" },
    ]
  },
  // 9. South Korea
  "south-korea": {
    name: "South Korea",
    flag: "🇰🇷",
    description: "Government (EPS) opportunities in Manufacturing & Fishing.",
    bgColor: "bg-surface-indigo-50",
    accentColor: "text-ink-indigo-600",
    jobs: [
      { title: "Manufacturing (EPS)", icon: "🏭", color: "text-ink-gray-600", slug: "manufacturing-eps" },
      { title: "Agriculture / Farming", icon: "🌾", color: "text-ink-green-600", slug: "farming-eps" },
      { title: "Fishery / Fishing", icon: "🎣", color: "text-ink-blue-500", slug: "fishery-eps" },
      { title: "Shipbuilding Welder", icon: "🚢", color: "text-ink-blue-800", slug: "ship-welder-kr" },
      { title: "Plastic Factory", icon: "🥤", color: "text-ink-purple-600", slug: "plastic-factory" },
    ]
  },
  // 10. Maldives
  "maldives": {
    name: "Maldives",
    flag: "🇲🇻",
    description: "Famous for Resort, Hotel, and Tourism jobs.",
    bgColor: "bg-surface-cyan-50",
    accentColor: "text-ink-cyan-600",
    jobs: [
      { title: "Resort Room Boy", icon: "🛏️", color: "text-ink-indigo-500", slug: "room-boy" },
      { title: "Resort Waiter", icon: "🍹", color: "text-ink-orange-500", slug: "resort-waiter" },
      { title: "Kitchen Helper", icon: "👨‍🍳", color: "text-ink-red-500", slug: "kitchen-helper" },
      { title: "Dhoni (Boat) Crew", icon: "🛥️", color: "text-ink-blue-600", slug: "boat-crew" },
      { title: "Maintenance Staff", icon: "🔧", color: "text-ink-gray-600", slug: "maintenance-mv" },
      { title: "Beach Cleaner", icon: "🏖️", color: "text-ink-yellow-500", slug: "beach-cleaner" },
    ]
  },
  // 11. Brunei
  "brunei": {
    name: "Brunei",
    flag: "🇧🇳",
    description: "Construction and Oil field services.",
    bgColor: "bg-surface-amber-50",
    accentColor: "text-ink-amber-600",
    jobs: [
      { title: "Oil Field Rigger", icon: "🏗️", color: "text-ink-black", slug: "rigger" },
      { title: "Scaffolder", icon: "🪜", color: "text-ink-gray-500", slug: "scaffolder-bn" },
      { title: "General Labor", icon: "👷", color: "text-ink-yellow-600", slug: "labor-bn" },
      { title: "Mason / Tiles", icon: "🧱", color: "text-ink-orange-600", slug: "mason-bn" },
      { title: "Restaurant Staff", icon: "🍽️", color: "text-ink-red-500", slug: "restaurant-bn" },
    ]
  },
  // 12. Laos (Updated)
  "laos": {
    name: "Laos",
    flag: "🇱🇦",
    description: "Emerging opportunities in Mining, Energy, and Construction sectors.",
    bgColor: "bg-surface-red-50",
    accentColor: "text-ink-red-600",
    jobs: [
      { title: "Solar Installation Company", icon: "☀️", color: "text-ink-yellow-500", slug: "solar-installation" },
      { title: "Construction Worker", icon: "🏗️", color: "text-ink-orange-600", slug: "construction-laos" },
      { title: "Gold and Coal Miner", icon: "⛏️", color: "text-ink-zinc-600", slug: "gold-coal-miner" },
      { title: "Factory Worker", icon: "🏭", color: "text-ink-blue-600", slug: "factory-worker-laos" },
    ]
  },
  // 13. Italy
  "italy": {
    name: "Italy",
    flag: "🇮🇹",
    description: "Seasonal Work Visas (Agri & Tourism).",
    bgColor: "bg-surface-lime-50",
    accentColor: "text-ink-lime-700",
    jobs: [
      { title: "Agriculture (Farm)", icon: "🍇", color: "text-ink-green-600", slug: "agri-italy" },
      { title: "Shipyard Welder", icon: "🚢", color: "text-ink-blue-700", slug: "shipyard-italy" },
      { title: "Hotel Housekeeping", icon: "🧹", color: "text-ink-indigo-500", slug: "hotel-italy" },
      { title: "Restaurant Chef", icon: "🍕", color: "text-ink-red-600", slug: "chef-italy" },
      { title: "Construction Worker", icon: "🏗️", color: "text-ink-yellow-600", slug: "construction-it" },
    ]
  },
  // 14. Romania
  "romania": {
    name: "Romania",
    flag: "🇷🇴",
    description: "Huge demand for Food Delivery Riders and Construction.",
    bgColor: "bg-surface-blue-50",
    accentColor: "text-ink-blue-700",
    jobs: [
      { title: "Food Delivery (Bike)", icon: "🚴", color: "text-ink-yellow-500", slug: "delivery-romania" },
      { title: "General Construction", icon: "🏗️", color: "text-ink-orange-600", slug: "construction-ro" },
      { title: "Steel Fixer", icon: "🔩", color: "text-ink-gray-600", slug: "steel-fixer-ro" },
      { title: "Mason / Bricklayer", icon: "🧱", color: "text-ink-red-700", slug: "mason-ro" },
      { title: "Meat Factory", icon: "🥩", color: "text-ink-red-500", slug: "meat-factory" },
      { title: "Warehouse Sorter", icon: "📦", color: "text-ink-blue-600", slug: "warehouse-ro" },
    ]
  },
  // 15. Poland
  "poland": {
    name: "Poland",
    flag: "🇵🇱",
    description: "Factory, Warehouse, and Meat Processing jobs.",
    bgColor: "bg-surface-rose-50",
    accentColor: "text-ink-rose-600",
    jobs: [
      { title: "Meat Processing", icon: "🔪", color: "text-ink-red-600", slug: "meat-poland" },
      { title: "Fish Factory", icon: "🐟", color: "text-ink-blue-500", slug: "fish-poland" },
      { title: "Warehouse Packer", icon: "📦", color: "text-brown-600", slug: "packer-pl" },
      { title: "Forklift Operator", icon: "🚜", color: "text-ink-yellow-600", slug: "forklift" },
      { title: "Construction Helper", icon: "👷", color: "text-ink-orange-500", slug: "helper-pl" },
      { title: "Truck Driver (Europe)", icon: "🚛", color: "text-ink-blue-800", slug: "truck-driver-eu" },
    ]
  },
  // Default fallback
  "default": {
    name: "Overseas",
    flag: "🌏",
    description: "International job opportunities.",
    bgColor: "bg-surface-gray-50",
    accentColor: "text-ink-blue-600",
    jobs: [
      { title: "General Worker", icon: "👷", color: "text-ink-blue-600", slug: "general-worker" },
    ]
  }
};

export default function VisaCountryPage() {
  const params = useParams();
  const slug = params.slug as string;

  const data = countryJobData[slug] ?? {
    ...countryJobData.default,
    name: slug ? slug.replace(/-/g, " ").toUpperCase() : "Job List",
  };

  return (
    <main className="bg-surface-slate-50 min-h-screen font-sans text-ink-slate-800">
      <Navbar />

      {/* Hero Section */}
      <section className={`text-center pt-32 pb-20 px-6 ${data.bgColor} border-b border-line-slate-200 relative overflow-hidden`}>
        {/* Background Decor */}
        <div className="absolute top-0 left-0 w-full h-full opacity-30 pointer-events-none"
             style={{ backgroundImage: 'radial-gradient(circle, rgba(0,0,0,0.05) 1px, transparent 1px)', backgroundSize: '20px 20px' }}>
        </div>

        <div className="relative z-10 max-w-4xl mx-auto">
            <div className="flex justify-center mb-6">
                <span className="text-7xl drop-shadow-md animate-bounce">{data.flag}</span>
            </div>
            <h1 className="text-4xl md:text-6xl font-extrabold text-ink-slate-900 mb-6 leading-tight">
              Jobs in <span className={`${data.accentColor}`}>{data.name}</span>
            </h1>
            <p className="text-ink-slate-600 text-lg md:text-xl max-w-2xl mx-auto leading-relaxed">
              {data.description}
            </p>
        </div>
      </section>

      {/* Job Cards Section */}
      <section className="max-w-7xl mx-auto px-6 mb-20 mt-16">
        <div className="flex items-center justify-between mb-8 border-b border-line-slate-200 pb-4">
            <p className="text-sm font-bold text-ink-slate-600 uppercase tracking-widest">
                Available Positions
            </p>
            <span className={`bg-surface-white border border-line-slate-200 text-xs font-bold px-3 py-1 rounded-full ${data.accentColor}`}>
                {data.jobs.length} Roles Found
            </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6 md:gap-8">
          {data.jobs.map((job, index) => (
            // UPDATE: Link এখন দেশের নাম query parameter হিসেবে পাঠাবে
            <Link
              key={index}
              href={`/services/details/${job.slug}?country=${encodeURIComponent(data.name)}`}
              className="block h-full group"
            >
              <div className="bg-surface-white p-8 rounded-2xl shadow-sm border border-line-slate-100 hover:shadow-xl hover:border-line-slate-200 transition-all duration-300 transform hover:-translate-y-2 h-full flex flex-col justify-between cursor-pointer relative overflow-hidden">

                {/* Decorative Blob */}
                <div className={`absolute -top-10 -right-10 w-24 h-24 rounded-full opacity-10 transition-all group-hover:scale-150 ${job.color.replace('text-', 'bg-')}`}></div>

                <div className="relative z-10 text-center">
                  <div className="bg-surface-slate-50 w-20 h-20 rounded-full mx-auto flex items-center justify-center text-4xl mb-6 shadow-inner border border-line-slate-100 group-hover:bg-surface-white group-hover:shadow-md transition">
                    {job.icon}
                  </div>
                  <h3 className="font-bold text-ink-slate-900 text-lg mb-2 group-hover:text-ink-blue-600 transition">{job.title}</h3>
                  <p className="text-xs text-ink-slate-600 font-semibold uppercase tracking-wider bg-surface-slate-50 inline-block px-2 py-1 rounded">
                    High Demand
                  </p>
                </div>

                <div className="mt-8 pt-6 border-t border-line-slate-50">
                    <button className="w-full bg-surface-slate-50 text-ink-slate-600 py-2.5 rounded-xl font-bold text-sm hover:bg-slate-900 hover:text-white transition shadow-sm flex items-center justify-center gap-2 group-hover:bg-action-blue-600 group-hover:text-white">
                        See Details <span>→</span>
                    </button>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <Testimonials />
      <CTA />
      <Footer />
    </main>
  );
}
