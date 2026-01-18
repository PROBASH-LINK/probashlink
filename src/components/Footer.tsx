"use client";

import Link from 'next/link';
import Image from 'next/image';

const Footer = () => {
  return (
    <footer className="bg-slate-50 pt-16 pb-8 border-t border-slate-200 font-sans text-sm relative overflow-hidden">
      
      {/* Background Pattern (Subtle) */}
      <div className="absolute top-0 left-0 w-full h-full opacity-[0.03] pointer-events-none" 
           style={{ backgroundImage: 'radial-gradient(#4b5563 1px, transparent 1px)', backgroundSize: '20px 20px' }}>
      </div>

      <div className="max-w-7xl mx-auto px-6 relative z-10">
        
        {/* === মেইন গ্রিড === */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-y-10 gap-x-6 mb-12">
          
          {/* === ১. ব্র্যান্ডিং ও সোশ্যাল (ডেস্কটপে ১ কলাম) === */}
          <div className="col-span-2 md:col-span-1 lg:col-span-1 flex flex-col items-start">
            <Link href="/" className="inline-block mb-6 cursor-pointer hover:opacity-80 transition">
              <Image 
                src="/images/logo.png" 
                alt="AL ISLAH INT. Logo" 
                width={180} 
                height={70} 
                className="h-12 w-auto object-contain"
              />
            </Link>
            <p className="text-xs text-slate-500 mb-5 leading-relaxed">
              Your trusted partner for safe migration and travel solutions since established.
            </p>
            
            <div className="flex gap-3">
               {/* FB Page 1 */}
               <a href="https://www.facebook.com/alislah1628/" target="_blank" rel="noopener noreferrer" className="w-8 h-8 bg-white border border-slate-200 rounded-full flex items-center justify-center text-blue-600 hover:bg-blue-600 hover:text-white hover:border-blue-600 transition shadow-sm group" title="Facebook Page 1">
                 <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M18 2h-3a5 5 0 00-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 011-1h3z"></path></svg>
               </a>
               {/* FB Page 2 */}
               <a href="https://www.facebook.com/profile.php?id=61571797610328" target="_blank" rel="noopener noreferrer" className="w-8 h-8 bg-white border border-slate-200 rounded-full flex items-center justify-center text-blue-600 hover:bg-blue-600 hover:text-white hover:border-blue-600 transition shadow-sm" title="Facebook Page 2">
                 <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M18 2h-3a5 5 0 00-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 011-1h3z"></path></svg>
               </a>
               {/* YouTube */}
               <a href="https://youtube.com/@alislahint?si=kmbH2NIYXZMugs3h" target="_blank" rel="noopener noreferrer" className="w-8 h-8 bg-white border border-slate-200 rounded-full flex items-center justify-center text-red-600 hover:bg-red-600 hover:text-white hover:border-red-600 transition shadow-sm">
                 <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"></path></svg>
               </a>
               {/* Instagram */}
               <a href="https://www.instagram.com/alwafint/" target="_blank" rel="noopener noreferrer" className="w-8 h-8 bg-white border border-slate-200 rounded-full flex items-center justify-center text-pink-600 hover:bg-pink-600 hover:text-white hover:border-pink-600 transition shadow-sm">
                 <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"></path></svg>
               </a>
            </div>
          </div>

          {/* === ২. Navigation Groups === */}
          <div className="col-span-1">
            <h4 className="font-bold text-gray-900 mb-5 text-sm uppercase tracking-wide">Middle East</h4>
            <ul className="space-y-3 text-slate-500 text-xs font-medium">
              <li><Link href="/services/saudi-arabia" className="hover:text-blue-600 hover:translate-x-1 transition-all inline-block">Saudi Arabia</Link></li>
              <li><Link href="/services/qatar" className="hover:text-blue-600 hover:translate-x-1 transition-all inline-block">Qatar</Link></li>
              <li><Link href="/services/kuwait" className="hover:text-blue-600 hover:translate-x-1 transition-all inline-block">Kuwait</Link></li>
            </ul>
          </div>

          <div className="col-span-1">
            <h4 className="font-bold text-gray-900 mb-5 text-sm uppercase tracking-wide">Asia</h4>
            <ul className="space-y-3 text-slate-500 text-xs font-medium">
              <li><Link href="/services/malaysia" className="hover:text-blue-600 hover:translate-x-1 transition-all inline-block">Malaysia</Link></li>
              <li><Link href="/services/maldives" className="hover:text-blue-600 hover:translate-x-1 transition-all inline-block">Maldives</Link></li>
              <li><Link href="/services/brunei" className="hover:text-blue-600 hover:translate-x-1 transition-all inline-block">Brunei</Link></li>
            </ul>
          </div>

          <div className="col-span-1">
            <h4 className="font-bold text-gray-900 mb-5 text-sm uppercase tracking-wide">Links</h4>
            <ul className="space-y-3 text-slate-500 text-xs font-medium">
              <li><Link href="/apply" className="hover:text-blue-600 hover:translate-x-1 transition-all inline-block">Apply Now</Link></li>
              <li><Link href="/services/saudi-arabia" className="hover:text-blue-600 hover:translate-x-1 transition-all inline-block">KSA Apply</Link></li>
              <li><Link href="/services/laos" className="hover:text-blue-600 hover:translate-x-1 transition-all inline-block">Laos Apply</Link></li>
            </ul>
          </div>

          <div className="col-span-1">
            <h4 className="font-bold text-gray-900 mb-5 text-sm uppercase tracking-wide">Company</h4>
            <ul className="space-y-3 text-slate-500 text-xs font-medium">
              <li><Link href="/company/about" className="hover:text-blue-600 hover:translate-x-1 transition-all inline-block">About Us</Link></li>
              <li><Link href="/company/reviews" className="hover:text-blue-600 hover:translate-x-1 transition-all inline-block">Success Stories</Link></li>
              <li><Link href="/company/careers" className="hover:text-blue-600 hover:translate-x-1 transition-all inline-block">Careers</Link></li>
            </ul>
          </div>

          {/* === ৬. Sister Concerns (কার্ড স্টাইল) === */}
          <div className="col-span-2 md:col-span-1 lg:col-span-1">
            <h4 className="font-bold text-gray-900 mb-5 text-sm uppercase tracking-wide">Sister Concerns</h4>
            <div className="space-y-3">
              <div className="bg-white p-3 rounded-lg border border-slate-100 shadow-sm">
                <p className="font-bold text-blue-900 text-xs uppercase mb-1">Al Islah International</p>
                <div className="flex items-center gap-1.5 text-[10px] text-slate-500 bg-blue-50 w-fit px-2 py-0.5 rounded">
                  <span>📜</span> Recruiting License: RL-1628
                </div>
              </div>
              
              <div className="bg-white p-3 rounded-lg border border-slate-100 shadow-sm">
                <p className="font-bold text-orange-800 text-xs uppercase mb-1">Al Wafi International</p>
                <div className="flex items-center gap-1.5 text-[10px] text-slate-500 bg-orange-50 w-fit px-2 py-0.5 rounded">
                  <span>✈️</span> Travel License No: 15623
                </div>
              </div>
            </div>
          </div>

        </div>
      </div>

      {/* === কপিরাইট সেকশন === */}
      <div className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-6 py-6 flex flex-col md:flex-row justify-between items-center gap-4 text-[10px] md:text-xs text-slate-500">
          
          <div className="text-center md:text-left">
            <p className="font-bold text-slate-700 uppercase tracking-widest mb-1">&copy; 2026 AL ISLAH INT. All rights reserved.</p>
            <p>Govt. Approved Recruiting Agent (RL-1628)</p>
          </div>

          <div className="text-center md:text-right flex flex-col items-center md:items-end gap-1">
             <div className="flex items-center gap-2">
                <span>📍</span>
                <span>Ka-09, Kuratoli, Khilkhet, Dhaka, Bangladesh 1229</span>
             </div>
             <p className="opacity-70">Powered by Al Islah IT Dept.</p>
          </div>

        </div>
      </div>

    </footer>
  );
};

export default Footer;