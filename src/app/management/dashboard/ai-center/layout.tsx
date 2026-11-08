import { requireAiOwner } from '@/lib/ai-center/server';
export default async function Layout({ children }: { children: React.ReactNode }) {
  try { await requireAiOwner(); }
  catch { return <section className="rounded-2xl border border-line-slate-200 bg-surface-white p-6"><h1 className="text-xl font-bold">AI Center access</h1><p className="mt-2 text-ink-slate-600">এই অংশে মালিকের যাচাইকৃত অ্যাকাউন্ট প্রয়োজন।</p></section>; }
  return children;
}
