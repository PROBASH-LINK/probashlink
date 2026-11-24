"use client";
import {useState} from 'react';
import {passportScanPreview} from '@/lib/documents/scan-preview';
import {legacyDownloadUrl} from '@/lib/documents/legacy-reference';

export default function PassportScanPreview({source}:{source:unknown}) {
 const preview=passportScanPreview(source);
 const [failedSource,setFailedSource]=useState<unknown>(null);
 if(!preview)return <p role="status" className="rounded-xl bg-surface-white p-4 text-ink-slate-900">নথি পাওয়া যায়নি / Document unavailable</p>;
 const downloadUrl=legacyDownloadUrl(preview.url);
 return <div className="w-full flex flex-col items-center gap-3" onClick={event=>event.stopPropagation()}>
  {preview.kind==='pdf'
   ? <iframe title="Passport PDF" src={preview.url} referrerPolicy="no-referrer" sandbox="allow-same-origin allow-downloads" className="w-full h-[70vh] rounded-2xl bg-surface-white" />
   : failedSource===source
    ? <p role="status" className="rounded-xl bg-surface-white p-4 text-ink-slate-900">প্রিভিউ দেখা যাচ্ছে না। নিচের বাটনে নথি খুলুন / Open the document below.</p>
    // The signed-in browser must send its own session to the document gateway.
    // eslint-disable-next-line @next/next/no-img-element
    : <img src={preview.url} alt="Passport Scan" referrerPolicy="no-referrer" onError={()=>setFailedSource(source)} className="max-w-full max-h-[75vh] rounded-2xl shadow-2xl border-2 border-white/20 object-contain bg-surface-white" />}
  <a href={preview.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className="rounded-lg bg-surface-white px-4 py-2 text-sm font-bold text-ink-blue-700">নথি খুলুন / Open document</a>
  {downloadUrl&&<a href={downloadUrl} referrerPolicy="no-referrer" download className="rounded-lg bg-surface-white px-4 py-2 text-sm font-bold text-ink-blue-700">ডাউনলোড / Download</a>}
 </div>;
}
