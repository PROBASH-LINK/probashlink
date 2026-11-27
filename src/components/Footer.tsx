// ফাইল পাথ: src/components/Footer.tsx
"use client";

import {useBrowserLocation} from '@/components/useBrowserLocation';
import {isCompanyHome} from '@/components/market/routes';
import Link from 'next/link';
import {LogIn} from 'lucide-react';
import {PublicSocialLinks, FloatingContact} from '@/components/market/PublicChannels';
import BrandLogo from '@/components/branding/BrandLogo';

const Footer = () => {
  const {hostname}=useBrowserLocation();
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
              <BrandLogo surface="footer"/>
            </Link>

            <PublicSocialLinks/>
            {isCompanyHome(hostname,'/')&&<FloatingContact/>}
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
              <li><Link href="/services/maldives" className="hover:text-ink-blue-600 hover:translate-x-1 transition-all inline-block">Maldives</Link></li>
            </ul>
          </div>

          {/* 🚀 Updated Links */}
          <div className="col-span-1">
            <h4 className="font-bold text-ink-gray-900 mb-5 text-sm uppercase tracking-wide">Links</h4>
            <ul className="space-y-3 text-ink-slate-600 text-xs font-medium">
              <li><Link href="/apply" className="hover:text-ink-blue-600 hover:translate-x-1 transition-all inline-block">Apply KSA</Link></li>
              <li><Link href="/apply" className="hover:text-ink-blue-600 hover:translate-x-1 transition-all inline-block">Apply Now</Link></li>
            </ul>
          </div>

          <div className="col-span-1">
            <h4 className="font-bold text-ink-gray-900 mb-5 text-sm uppercase tracking-wide">Agency</h4>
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
             <Link href="/login" prefetch={false} className="inline-flex min-h-6 items-center gap-1.5 hover:underline"><LogIn size={16} aria-hidden="true"/>Login</Link>
          </div>

        </div>
      </div>

    </footer>
  );
};

export default Footer;
