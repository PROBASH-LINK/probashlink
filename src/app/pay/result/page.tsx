import type {Metadata} from 'next';
export const dynamic = 'force-dynamic';
export const metadata: Metadata = {title: {absolute: 'Payment result | PROBASH LINK'}, robots: {index: false, follow: false}};
const copy: Record<string, {bn: string; en: string}> = {
  paid: {bn: 'পেমেন্ট সম্পন্ন হয়েছে। ধন্যবাদ।', en: 'Payment completed. Thank you.'},
  pending: {bn: 'পেমেন্টের অবস্থা যাচাই চলছে। কিছুক্ষণ পর স্টাফের সঙ্গে যোগাযোগ করুন।', en: 'Payment status is being verified. Contact staff shortly.'},
  cancelled: {bn: 'পেমেন্ট বাতিল হয়েছে। আবার চেষ্টা করতে লিংকটি খুলুন।', en: 'Payment cancelled. Open the link again to retry.'},
  failed: {bn: 'পেমেন্ট ব্যর্থ হয়েছে। আবার চেষ্টা করুন।', en: 'Payment failed. Please try again.'},
  review: {bn: 'পেমেন্ট গৃহীত হয়েছে কিন্তু যাচাই প্রয়োজন। আবার টাকা পাঠাবেন না; স্টাফের সঙ্গে যোগাযোগ করুন।', en: 'Payment received but needs review. Do not pay again; contact staff.'},
  error: {bn: 'পেমেন্টের ফল নিশ্চিত হয়নি। আবার টাকা পাঠাবেন না; স্টাফের সঙ্গে যোগাযোগ করুন।', en: 'The result could not be confirmed. Do not pay again; contact staff.'},
};
export default async function Page({searchParams}: {searchParams: Promise<{state?: string}>}) {
  const {state = 'error'} = await searchParams;
  const c = copy[state] ?? copy.error;
  return <main className="min-h-screen flex items-center justify-center bg-[#0B1533] text-white p-6"><div className="max-w-md w-full rounded-2xl bg-white/5 border border-white/10 p-8 text-center space-y-3">
    <div className="text-sm uppercase tracking-widest text-[#00C8E8]">PROBASH LINK</div>
    <p className="text-lg font-semibold">{c.bn}</p><p className="text-sm text-[#A6BED1]">{c.en}</p></div></main>;
}
