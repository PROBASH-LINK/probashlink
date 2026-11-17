"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CTA from "@/components/CTA";
import Testimonials from "@/components/Testimonials"; // স্ক্রিনশটে টেস্টিমোনিয়াল আছে
import { useParams } from "next/navigation";
import Link from "next/link";

// === ডাটাবেস: ১৪টি দেশের আলাদা আলাদা কাজের তালিকা ===
const countryJobData: Record<string, {name:string;flag:string;description:string;bgColor:string;accentColor?:string;jobs:{title:string;icon:string;color:string;slug:string}[]}> = {

  // 1. Saudi Arabia
  "saudi-arabia": {
    name: "Saudi Arabia",
    flag: "🇸🇦",
    description: "We provide guaranteed visa processing and job placement for various sectors in Saudi Arabia.",
    bgColor: "bg-surface-green-50", // সৌদির জন্য হালকা সবুজ ব্যাকগ্রাউন্ড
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

  // 2. Dubai (UAE)
  "dubai": {
    name: "Dubai (UAE)",
    flag: "🇦🇪",
    description: "Leading hub for Construction, Real Estate, Tourism, and Security jobs.",
    bgColor: "bg-surface-orange-50",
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
    bgColor: "bg-surface-red-50",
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
    bgColor: "bg-surface-blue-50",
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
    bgColor: "bg-surface-teal-50",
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
    bgColor: "bg-surface-yellow-50",
    jobs: [
      { title: "Oil Field Rigger", icon: "🏗️", color: "text-ink-black", slug: "rigger" },
      { title: "Scaffolder", icon: "🪜", color: "text-ink-gray-500", slug: "scaffolder-bn" },
      { title: "General Labor", icon: "👷", color: "text-ink-yellow-600", slug: "labor-bn" },
      { title: "Mason / Tiles", icon: "🧱", color: "text-ink-orange-600", slug: "mason-bn" },
      { title: "Restaurant Staff", icon: "🍽️", color: "text-ink-red-500", slug: "restaurant-bn" },
    ]
  },

  // 12. Italy
  "italy": {
    name: "Italy",
    flag: "🇮🇹",
    description: "Seasonal Work Visas (Agri & Tourism).",
    bgColor: "bg-surface-green-50",
    jobs: [
      { title: "Agriculture (Farm)", icon: "🍇", color: "text-ink-green-600", slug: "agri-italy" },
      { title: "Shipyard Welder", icon: "🚢", color: "text-ink-blue-700", slug: "shipyard-italy" },
      { title: "Hotel Housekeeping", icon: "🧹", color: "text-ink-indigo-500", slug: "hotel-italy" },
      { title: "Restaurant Chef", icon: "🍕", color: "text-ink-red-600", slug: "chef-italy" },
      { title: "Construction Worker", icon: "🏗️", color: "text-ink-yellow-600", slug: "construction-it" },
    ]
  },

  // 13. Romania
  "romania": {
    name: "Romania",
    flag: "🇷🇴",
    description: "Huge demand for Food Delivery Riders and Construction.",
    bgColor: "bg-surface-blue-50",
    jobs: [
      { title: "Food Delivery (Bike)", icon: "🚴", color: "text-ink-yellow-500", slug: "delivery-romania" },
      { title: "General Construction", icon: "🏗️", color: "text-ink-orange-600", slug: "construction-ro" },
      { title: "Steel Fixer", icon: "🔩", color: "text-ink-gray-600", slug: "steel-fixer-ro" },
      { title: "Mason / Bricklayer", icon: "🧱", color: "text-ink-red-700", slug: "mason-ro" },
      { title: "Meat Factory", icon: "🥩", color: "text-ink-red-500", slug: "meat-factory" },
      { title: "Warehouse Sorter", icon: "📦", color: "text-ink-blue-600", slug: "warehouse-ro" },
    ]
  },

  // 14. Poland
  "poland": {
    name: "Poland",
    flag: "🇵🇱",
    description: "Factory, Warehouse, and Meat Processing jobs.",
    bgColor: "bg-surface-red-50",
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
    jobs: [
      { title: "General Worker", icon: "👷", color: "text-ink-blue-600", slug: "general-worker" },
      { title: "Factory Worker", icon: "🏭", color: "text-ink-gray-600", slug: "factory-worker" },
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
    <main className="bg-surface-white min-h-screen">
      <Navbar />

      {/* Hero Section */}
      <section className={`text-center py-20 px-6 ${data.bgColor}`}>
        <div className="flex justify-center mb-4 text-6xl">{data.flag}</div>
        <h1 className="text-4xl md:text-5xl font-bold text-ink-gray-900 mb-6">
          Work Opportunities in {data.name}
        </h1>
        <p className="text-ink-gray-500 text-lg max-w-2xl mx-auto">
          {data.description}
        </p>
      </section>

      {/* Job Cards Section */}
      <section className="max-w-7xl mx-auto px-6 mb-20 mt-12">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {data.jobs.map((job, index) => (
            <Link
              key={index}
              href={`/services/details/${job.slug}`}
              className="block h-full"
            >
              <div className="border border-line-gray-100 p-8 rounded-xl text-center hover:shadow-xl hover:border-line-green-100 transition bg-surface-white h-full flex flex-col justify-between cursor-pointer group">
                <div>
                  <div className={`text-5xl mb-6 h-20 flex items-center justify-center transform group-hover:scale-110 transition duration-300`}>
                    {job.icon}
                  </div>
                  <h3 className="font-bold text-ink-gray-900 text-lg mb-2">{job.title}</h3>
                  <p className="text-xs text-ink-gray-600 mb-6 font-semibold">High Demand</p>
                </div>

                <span className="text-ink-green-700 text-sm font-bold flex items-center justify-center gap-1 group-hover:gap-2 transition-all">
                  View Details <span>→</span>
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Testimonials (স্ক্রিনশটের মতো) */}
      <Testimonials />

      <CTA />
      <Footer />
    </main>
  );
}
