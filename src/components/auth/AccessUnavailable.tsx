'use client';
import BrandLogo from '@/components/branding/BrandLogo';
import {useTransition} from 'react';
import {useRouter} from 'next/navigation';
/** No protected children are rendered until server authorization succeeds. */
export default function AccessUnavailable({onRetry}:{onRetry?:()=>void}={}) {
 const router=useRouter();
 const [pending,startTransition]=useTransition();
 return <main className="flex min-h-dvh items-center justify-center bg-surface-white px-6 text-ink-slate-700">
  <section role="alert" className="w-full max-w-md rounded-2xl border border-line-slate-200 p-8 text-center shadow-sm">
   <BrandLogo surface="header"/>
   <h1 className="mt-3 text-xl font-semibold">Could not open your workspace</h1>
   <p className="mt-3 text-sm">We could not check your connection. Please try again.</p>
   <button disabled={pending} onClick={()=>startTransition(()=>onRetry?onRetry():router.refresh())} className="mt-6 inline-flex rounded-lg bg-emerald-700 px-5 py-3 text-sm font-semibold text-white disabled:opacity-60">{pending?'Checking connection…':'Try again'}</button>
  </section>
 </main>;
}
