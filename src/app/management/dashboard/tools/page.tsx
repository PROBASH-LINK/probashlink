import Link from 'next/link';
import { ArrowRight, ClipboardList, FileText, LockKeyhole, Search, Wrench } from 'lucide-react';

const tools = [
  {
    title: 'Fit Card Summary',
    subtitle: 'AL ISLAH-এর নিজস্ব মেডিকেল সারাংশ',
    description: 'অনুমোদিত পাসপোর্টের তথ্য ও Wafid-এ দেখে লেখা ফল একত্র করে AL ISLAH-এর নিজস্ব summary PDF তৈরি করুন।',
    detail: 'অফিসের সারাংশ · মেডিকেল সনদ নয়',
    href: '/management/dashboard/tools/fit-card',
    action: 'Summary প্রস্তুত করুন',
    icon: FileText,
    detailIcon: ClipboardList,
  },
  {
    title: 'Passport Progress',
    subtitle: 'পাসপোর্টের কাজের অগ্রগতি',
    description: 'পাসপোর্ট নম্বর দিয়ে বর্তমান tracking পেজে মেডিকেল, ভিসা, BMET ও অন্যান্য ধাপের অবস্থা দেখুন।',
    detail: 'বিদ্যমান Passport Tracking',
    href: '/smart-tracking',
    action: 'অগ্রগতি খুঁজুন',
    icon: Search,
    detailIcon: ClipboardList,
  },
];

export default function ToolsPage() {
  return <div className="mx-auto max-w-6xl py-2 pb-8 text-[var(--cc-ink)]">
    <header className="mb-7 flex items-start gap-4">
      <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[var(--cc-mint)] text-[var(--cc-teal)]"><Wrench size={23} aria-hidden="true" /></span>
      <div><p className="text-[10px] font-bold tracking-[0.17em] text-[var(--cc-muted)]">WORKSPACE TOOLS</p><h1 className="mt-1 text-[27px] font-bold leading-snug">Tools</h1><p className="mt-2 text-sm leading-7 text-[var(--cc-muted)]">প্রয়োজনীয় নথি ও পাসপোর্টের অগ্রগতি—এক জায়গায়।</p></div>
    </header>

    <section className="grid gap-5 md:grid-cols-2" aria-label="পাসপোর্ট ও নথির টুলস">
      {tools.map(({ title, subtitle, description, detail, href, action, icon: Icon, detailIcon: DetailIcon }) => <article key={href} className="flex min-w-0 flex-col rounded-[20px] border border-[var(--cc-line)] bg-[var(--cc-card)] p-6 sm:p-8">
        <div className="mb-6 flex items-center justify-between gap-3"><span className="grid size-14 place-items-center rounded-2xl border border-[var(--cc-line)] bg-[var(--cc-soft)] text-[var(--cc-teal)]"><Icon size={25} strokeWidth={1.7} aria-hidden="true" /></span><span className="text-[10px] font-semibold tracking-[0.11em] text-[var(--cc-muted)]">AL ISLAH</span></div>
        <h2 className="text-xl font-bold leading-snug">{title}</h2><p className="mt-2 text-sm font-semibold text-[var(--cc-teal)]">{subtitle}</p>
        <p className="mb-6 mt-4 text-sm leading-8 text-[var(--cc-muted)]">{description}</p>
        <div className="mt-auto border-t border-[var(--cc-line)] pt-5"><p className="mb-5 flex items-center gap-2 text-xs leading-6 text-[var(--cc-muted)]"><DetailIcon size={15} className="shrink-0" aria-hidden="true" />{detail}</p><Link href={href} className="flex min-h-11 items-center justify-between gap-4 rounded-xl border border-[var(--cc-line)] bg-[var(--cc-mint)] px-4 py-3 text-sm font-semibold text-[var(--cc-teal)] transition-colors hover:border-[var(--cc-teal)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--cc-teal)] motion-reduce:transition-none"><span>{action}</span><ArrowRight size={17} className="shrink-0" aria-hidden="true" /></Link></div>
      </article>)}
    </section>

    <aside className="mt-6 flex items-start gap-3 rounded-2xl border border-[var(--cc-line)] bg-[var(--cc-soft)] px-5 py-4 text-[var(--cc-muted)]"><LockKeyhole size={18} className="mt-1 shrink-0 text-[var(--cc-teal)]" aria-hidden="true" /><p className="text-xs leading-7">আপনার অনুমোদিত পাসপোর্টের তথ্য ব্যবহার করুন। Summary তৈরির আগে Wafid-এর ফল মিলিয়ে নিন; অফিসিয়াল কাজে মূল মেডিকেল রিপোর্ট ব্যবহার করুন।</p></aside>
  </div>;
}
