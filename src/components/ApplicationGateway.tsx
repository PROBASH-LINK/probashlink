import Link from 'next/link';
import type { ReactNode } from 'react';

export function ApplicationLink({children,className}:{children:ReactNode;className?:string}) {
  return <Link href="/apply" className={className}>{children}</Link>;
}

/** Public application entry points share the existing /apply submission flow. */
export default function ApplicationGateway() {
  return <div className="space-y-4 text-ink-slate-800">
    <p className="text-sm leading-relaxed text-ink-slate-600">আবেদন করতে মূল আবেদন ফর্মে আপনার নাম ও মোবাইল নম্বর দিন।</p>
    <ApplicationLink className="flex min-h-12 w-full items-center justify-center rounded-2xl bg-[#128C7E] px-6 py-4 text-center text-base font-bold text-white transition-colors hover:bg-[#0c6b60] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-600">আবেদন করুন →</ApplicationLink>
  </div>;
}
