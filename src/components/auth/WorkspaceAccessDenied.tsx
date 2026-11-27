import Link from 'next/link';
import BrandLogo from '@/components/branding/BrandLogo';

export default function WorkspaceAccessDenied({home,workspace}:{home:string;workspace:string}) {
 return <main className="grid min-h-dvh place-items-center bg-surface-white px-5 text-ink-slate-700">
  <section aria-labelledby="workspace-access-title" className="w-full max-w-lg rounded-2xl border border-line-slate-200 p-6 text-center shadow-sm sm:p-8">
   <BrandLogo surface="header"/>
   <h1 id="workspace-access-title" className="mt-3 text-xl font-semibold" lang="bn">ওয়ার্কস্পেসে প্রবেশাধিকার নেই</h1>
   <p className="mt-2 text-sm">{workspace} requires an active assignment for this account.</p>
   <Link href={home} className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-[#102443] px-5 font-semibold text-white" prefetch={false}>ফিরে যান · Go back</Link>
  </section>
 </main>;
}
