"use client";

import Link from 'next/link';
import Image from 'next/image';

const Footer = () => {
  return (
    <footer className="bg-white pt-12 pb-6 px-4 md:px-6 border-t border-gray-100 font-sans text-sm">
      
      {/* মেইন গ্রিড: মোবাইলে ২ কলাম, ট্যাবলেটে ৩ কলাম, ডেস্কটপে ৬ কলাম */}
      <div className="max-w-7xl mx-auto grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-8 mb-10 text-center md:text-left">
        
        {/* === ১. লোগো ও সোশ্যাল আইকন (মোবাইলে ফুল উইডথ) === */}
        <div className="col-span-2 md:col-span-1 lg:col-span-1 flex flex-col items-center md:items-start">
          <Link href="/" className="inline-block mb-6 cursor-pointer">
            <Image 
              src="/images/logo.png" 
              alt="AL ISLAH INT. Logo" 
              width={180} 
              height={70} 
              className="h-14 w-auto object-contain"
            />
          </Link>
          
          <div className="flex gap-3 justify-center md:justify-start">
             <a href="https://www.facebook.com/alislah1628/" target="_blank" rel="noopener noreferrer" className="w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center hover:bg-blue-600 hover:text-white transition font-bold text-[10px]">FB1</a>
             <a href="https://www.facebook.com/profile.php?id=61571797610328" target="_blank" rel="noopener noreferrer" className="w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center hover:bg-blue-600 hover:text-white transition font-bold text-[10px]">FB2</a>
             <a href="https://youtube.com/@alislahint?si=kmbH2NIYXZMugs3h" target="_blank" rel="noopener noreferrer" className="w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center hover:bg-red-600 hover:text-white transition font-bold text-[10px]">YT</a>
             <a href="https://www.instagram.com/alwafint/" target="_blank" rel="noopener noreferrer" className="w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center hover:bg-pink-600 hover:text-white transition font-bold text-[10px]">IG</a>
          </div>
        </div>

        {/* === ২. Middle East (মোবাইলে হাফ উইডথ) === */}
        <div className="col-span-1 flex flex-col">
          <h4 className="font-bold text-gray-900 mb-4 text-base">Middle East</h4>
          <ul className="space-y-2 text-gray-500 text-xs">
            <li><Link href="/services/saudi-arabia" className="hover:text-blue-600 transition">Saudi Arabia</Link></li>
            <li><Link href="/services/qatar" className="hover:text-blue-600 transition">Qatar</Link></li>
            <li><Link href="/services/kuwait" className="hover:text-blue-600 transition">Kuwait</Link></li>
          </ul>
        </div>

        {/* === ৩. Asia (মোবাইলে হাফ উইডথ) === */}
        <div className="col-span-1 flex flex-col">
          <h4 className="font-bold text-gray-900 mb-4 text-base">Asia</h4>
          <ul className="space-y-2 text-gray-500 text-xs">
            <li><Link href="/services/malaysia" className="hover:text-blue-600 transition">Malaysia</Link></li>
            <li><Link href="/services/maldives" className="hover:text-blue-600 transition">Maldives</Link></li>
            <li><Link href="/services/brunei" className="hover:text-blue-600 transition">Brunei</Link></li>
          </ul>
        </div>

        {/* === ৪. Europe (মোবাইলে হাফ উইডথ) === */}
        <div className="col-span-1 flex flex-col">
          <h4 className="font-bold text-gray-900 mb-4 text-base">Europe</h4>
          <ul className="space-y-2 text-gray-500 text-xs">
            <li><Link href="/services/romania" className="hover:text-blue-600 transition">Romania</Link></li>
            <li><Link href="/services/italy" className="hover:text-blue-600 transition">Italy</Link></li>
            <li><Link href="/services/poland" className="hover:text-blue-600 transition">Poland</Link></li>
          </ul>
        </div>

        {/* === ৫. Company (মোবাইলে হাফ উইডথ) === */}
        <div className="col-span-1 flex flex-col">
          <h4 className="font-bold text-gray-900 mb-4 text-base">Company</h4>
          <ul className="space-y-2 text-gray-500 text-xs">
            <li><Link href="/company/about" className="hover:text-blue-600 transition">About us</Link></li>
            <li><Link href="/company/reviews" className="hover:text-blue-600 transition">Reviews</Link></li>
            <li><Link href="/company/careers" className="hover:text-blue-600 transition">Careers</Link></li>
          </ul>
        </div>

        {/* === ৬. Our Sister Concerns (মোবাইলে ফুল উইডথ) === */}
        <div className="col-span-2 md:col-span-1 lg:col-span-1 flex flex-col">
          <h4 className="font-bold text-gray-900 mb-4 text-base">Sister Concerns</h4>
          <ul className="space-y-5 text-gray-600 text-[10px] leading-relaxed">
            <li className="flex flex-col border-l-2 border-blue-100 pl-2 items-center md:items-start">
              <span className="font-bold text-gray-800 uppercase">AL ISLAH INTERNATIONAL</span>
              <span className="text-gray-500 font-medium">Recruiting License: RL-1628</span>
            </li>
            <li className="flex flex-col border-l-2 border-orange-100 pl-2 items-center md:items-start">
              <span className="font-bold text-gray-800 uppercase">AL WAFI INTERNATIONAL</span>
              <span className="text-gray-500 font-medium">Travel License No: 15623</span>
            </li>
          </ul>
        </div>

      </div>

      {/* কপিরাইট সেকশন */}
      <div className="max-w-7xl mx-auto text-center text-[10px] md:text-xs text-gray-500 leading-relaxed border-t border-gray-100 pt-6 px-4">
        <p className="mb-2 font-bold text-gray-700 uppercase tracking-widest">&copy; 2026 AL ISLAH INT. All rights reserved.</p>
        <p className="mb-1">AL ISLAH INTERNATIONAL is a recruiting agency registered in Dhaka, Bangladesh with RL-1628</p>
        <p>Office Address: Ka-09, Kuratoli, Khilkhet, Dhaka, Bangladesh 1229</p>
      </div>

    </footer>
  );
};

export default Footer;