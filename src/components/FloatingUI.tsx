"use client";
import { usePublicWidgetsAllowed } from '@/components/usePublicWidgetsAllowed';

import { useRouter, usePathname } from "next/navigation";

const FloatingUI = () => {
  const router = useRouter();
  const pathname = usePathname();
  const widgetsAllowed = usePublicWidgetsAllowed();
  const hidden = /^\/takamol-(?:pay|account)(?:\/|$)/.test(pathname) || /^\/admin(?:\/|$)/.test(pathname) || pathname.startsWith('/management/agencies') || pathname.startsWith("/upgrade-preview") || /(?:^|\/)login$/.test(pathname) || /\/(management|ksa|agent|remote)\/dashboard/.test(pathname);
  if (/^\/(?:medical|marketing-dashboard\/medical)(?:\/|$)/.test(pathname) || pathname.startsWith('/medical-reports') || !widgetsAllowed || pathname === '/app-download' || pathname === '/mobile/notifications' || hidden || pathname === '/srp' || pathname.startsWith('/srp/') || pathname === '/workspace' || pathname === '/privacy-policy' || pathname === '/reset-password' || pathname.startsWith('/auth/')) return null;
  return (
    <>
      {/* বাম পাশের Arrow (সবসময় থাকবে) */}
      <button
        aria-label="আগের পৃষ্ঠায় যান"
        onClick={() => router.back()}
        className="fixed left-2 sm:left-4 top-1/2 transform -translate-y-1/2 z-50 bg-surface-white/80 backdrop-blur-sm text-ink-gray-800 p-2 sm:p-3 rounded-full shadow-lg border border-line-gray-100 hover:bg-surface-white hover:scale-110 transition duration-300"
      >
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-5 h-5 sm:w-6 sm:h-6">
          <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
        </svg>
      </button>

      {/* ডান পাশের Arrow (সবসময় থাকবে) */}
      <button
        aria-label="পরের পৃষ্ঠায় যান"
        onClick={() => router.forward()}
        className="fixed right-2 sm:right-4 top-1/2 transform -translate-y-1/2 z-50 bg-surface-white/80 backdrop-blur-sm text-ink-gray-800 p-2 sm:p-3 rounded-full shadow-lg border border-line-gray-100 hover:bg-surface-white hover:scale-110 transition duration-300"
      >
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-5 h-5 sm:w-6 sm:h-6">
          <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
        </svg>
      </button>

    </>
  );
};

export default FloatingUI;
