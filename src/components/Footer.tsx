// ফাইল পাথ: src/components/Footer.tsx
"use client";

import Link from 'next/link';
import Image from 'next/image';

const Footer = () => {
  return (
    <footer className="bg-surface-slate-50 pt-16 pb-8 border-t border-line-slate-200 font-sans text-sm relative overflow-hidden">

      {/* Background Pattern (Subtle) */}
      <div className="absolute top-0 left-0 w-full h-full opacity-[0.03] pointer-events-none"
           style={{ backgroundImage: 'radial-gradient(#4b5563 1px, transparent 1px)', backgroundSize: '20px 20px' }}>
      </div>

      <div className="max-w-7xl mx-auto px-6 relative z-10">

        {/* === মেইন গ্রিড === */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-y-10 gap-x-6 mb-12">

          {/* === ১. ব্র্যান্ডিং ও সোশ্যাল === */}
          <div className="col-span-2 md:col-span-1 lg:col-span-1 flex flex-col items-start">
            <Link href="/" className="inline-block mb-6 cursor-pointer hover:opacity-80 transition">
              <Image
                src="/images/logo.png"
                alt="AL ISLAH INT. Logo"
                width={180}
                height={70}
                className="h-12 w-auto object-contain"
              />
              <span className="mt-2 block text-xs font-bold tracking-wider text-ink-slate-700">PROBASHLINK</span>
            </Link>

            {/* Social Media Links */}
            <div className="flex flex-wrap gap-2">
               {/* FB Page 1 */}
               <a href="https://facebook.com/alislahint" target="_blank" rel="noopener noreferrer" className="w-8 h-8 bg-surface-white border border-line-slate-200 rounded-full flex items-center justify-center text-ink-blue-700 hover:bg-action-blue-600 hover:text-white hover:border-blue-600 transition shadow-sm group" title="Facebook Page">
                 <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M18 2h-3a5 5 0 00-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 011-1h3z"></path></svg>
               </a>
               {/* FB Page 2 */}
               <a href="https://facebook.com/alislah1628" target="_blank" rel="noopener noreferrer" className="w-8 h-8 bg-surface-white border border-line-slate-200 rounded-full flex items-center justify-center text-ink-blue-700 hover:bg-action-blue-600 hover:text-white hover:border-blue-600 transition shadow-sm group" title="Facebook Page (1628)">
                 <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M18 2h-3a5 5 0 00-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 011-1h3z"></path></svg>
               </a>
               {/* YouTube 1 */}
               <a href="https://youtube.com/@alislah1628" target="_blank" rel="noopener noreferrer" className="w-8 h-8 bg-surface-white border border-line-slate-200 rounded-full flex items-center justify-center text-ink-red-700 hover:bg-action-red-600 hover:text-white hover:border-red-600 transition shadow-sm" title="YouTube Channel (1628)">
                 <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"></path></svg>
               </a>
               {/* YouTube 2 */}
               <a href="https://youtube.com/@alislahint" target="_blank" rel="noopener noreferrer" className="w-8 h-8 bg-surface-white border border-line-slate-200 rounded-full flex items-center justify-center text-ink-red-700 hover:bg-action-red-600 hover:text-white hover:border-red-600 transition shadow-sm" title="YouTube Channel">
                 <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"></path></svg>
               </a>
               {/* Instagram */}
               <a href="https://instagram.com/alislahint/" target="_blank" rel="noopener noreferrer" className="w-8 h-8 bg-surface-white border border-line-slate-200 rounded-full flex items-center justify-center text-ink-pink-600 hover:bg-action-pink-600 hover:text-white hover:border-pink-600 transition shadow-sm" title="Instagram">
                 <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"></path></svg>
               </a>
               {/* TikTok */}
               <a href="https://tiktok.com/@alislahint" target="_blank" rel="noopener noreferrer" className="w-8 h-8 bg-surface-white border border-line-slate-200 rounded-full flex items-center justify-center text-ink-slate-800 hover:bg-slate-800 hover:text-white hover:border-slate-800 transition shadow-sm" title="TikTok">
                 <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M12.53.02C13.84 0 15.14.01 16.44 0c.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.12-3.44-3.17-3.61-5.46-.21-2.91.95-5.91 3.17-7.9 1.83-1.64 4.38-2.3 6.81-2.06V12c-1.2-.12-2.45.14-3.48.78-1.36.85-2.26 2.37-2.22 3.97.02 1.34.71 2.65 1.81 3.39 1.13.75 2.63.95 3.93.53 1.25-.41 2.21-1.43 2.58-2.67.14-.49.2-.99.2-1.5 0-4.08-.01-8.15 0-12.23 0-.08.01-.16.02-.25z"></path></svg>
               </a>
            </div>
          </div>

          {/* === ২. Navigation Groups === */}
          <div className="col-span-1">
            <h4 className="font-bold text-ink-gray-900 mb-5 text-sm uppercase tracking-wide">Middle East</h4>
            <ul className="space-y-3 text-ink-slate-600 text-xs font-medium">
              <li><Link href="/services/saudi-arabia" className="hover:text-ink-blue-600 hover:translate-x-1 transition-all inline-block">Saudi Arabia</Link></li>
              <li><Link href="/services/qatar" className="hover:text-ink-blue-600 hover:translate-x-1 transition-all inline-block">Qatar</Link></li>
              <li><Link href="/services/kuwait" className="hover:text-ink-blue-600 hover:translate-x-1 transition-all inline-block">Kuwait</Link></li>
            </ul>
          </div>

          <div className="col-span-1">
            <h4 className="font-bold text-ink-gray-900 mb-5 text-sm uppercase tracking-wide">Asia Pacific</h4>
            <ul className="space-y-3 text-ink-slate-600 text-xs font-medium">
              <li><Link href="/services/malaysia" className="hover:text-ink-blue-600 hover:translate-x-1 transition-all inline-block">Malaysia</Link></li>
              <li><Link href="/services/laos" className="hover:text-ink-blue-600 hover:translate-x-1 transition-all inline-block">Laos</Link></li>
              <li><Link href="/services/maldives" className="hover:text-ink-blue-600 hover:translate-x-1 transition-all inline-block">Maldives</Link></li>
            </ul>
          </div>

          {/* 🚀 Updated Links */}
          <div className="col-span-1">
            <h4 className="font-bold text-ink-gray-900 mb-5 text-sm uppercase tracking-wide">Links</h4>
            <ul className="space-y-3 text-ink-slate-600 text-xs font-medium">
              <li><Link href="/apply" className="hover:text-ink-blue-600 hover:translate-x-1 transition-all inline-block">Apply KSA</Link></li>
              <li><Link href="/apply" className="hover:text-ink-blue-600 hover:translate-x-1 transition-all inline-block">Apply Malaysia</Link></li>
              <li><Link href="/apply" className="hover:text-ink-blue-600 hover:translate-x-1 transition-all inline-block">Apply Now</Link></li>
            </ul>
          </div>

          <div className="col-span-1">
            <h4 className="font-bold text-ink-gray-900 mb-5 text-sm uppercase tracking-wide">Company</h4>
            <ul className="space-y-3 text-ink-slate-600 text-xs font-medium">
              <li><Link href="/company/about" className="hover:text-ink-blue-600 hover:translate-x-1 transition-all inline-block">About Us</Link></li>
              <li><Link href="/company/reviews" className="hover:text-ink-blue-600 hover:translate-x-1 transition-all inline-block">Success Stories</Link></li>
              <li><Link href="/company/careers" className="hover:text-ink-blue-600 hover:translate-x-1 transition-all inline-block">Careers</Link></li>
            </ul>
          </div>

          {/* === ৬. Sister Concerns === */}
          <div className="col-span-2 md:col-span-1 lg:col-span-1">
            <h4 className="font-bold text-ink-gray-900 mb-5 text-sm uppercase tracking-wide">Sister Concerns</h4>
            <div className="space-y-3">
              <div className="bg-surface-white p-3 rounded-lg border border-line-slate-100 shadow-sm">
                <p className="font-bold text-ink-blue-900 text-xs uppercase mb-1">Al Islah International</p>
                <div className="flex items-center gap-1.5 text-xs print:text-[10px] text-ink-slate-600 bg-surface-blue-50 w-fit px-2 py-0.5 rounded">
                  <span>📜</span> Recruiting License: RL-1628
                </div>
              </div>

              <div className="bg-surface-white p-3 rounded-lg border border-line-slate-100 shadow-sm">
                <p className="font-bold text-ink-orange-800 text-xs uppercase mb-1">Al Wafi International</p>
                <div className="flex items-center gap-1.5 text-xs print:text-[10px] text-ink-slate-600 bg-surface-orange-50 w-fit px-2 py-0.5 rounded">
                  <span>✈️</span> Travel License No: 15623
                </div>
              </div>
            </div>
          </div>

        </div>
      </div>

      {/* === কপিরাইট সেকশন === */}
      <div className="border-t border-line-slate-200 bg-surface-white">
        <div className="max-w-7xl mx-auto px-6 py-6 flex flex-col md:flex-row justify-between items-center gap-4 text-xs print:text-[10px] md:text-xs text-ink-slate-600">

          <div className="text-center md:text-left">
            <p className="font-bold text-ink-slate-700 uppercase tracking-widest mb-1">&copy; {new Date().getFullYear()} AL ISLAH INT. All rights reserved.</p>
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
