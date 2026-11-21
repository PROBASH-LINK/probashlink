import BrandLogo from '@/components/branding/BrandLogo';
import Link from 'next/link';
import {Bell,MessageCircle,ClipboardList,CalendarClock,ShieldCheck} from 'lucide-react';

export const metadata={title:'App notification settings',robots:{index:false,follow:false}};

/** Android opens its own controls when this ordinary link is tapped in the app. */
export default function NotificationSettingsPage(){
 return <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-6 bg-slate-950 px-5 py-8 text-slate-100">
  <BrandLogo theme="dark" surface="header"/>
  <header className="flex items-center gap-3"><Bell size={28}/><h1 className="text-2xl font-semibold">App notifications</h1></header>
  <p className="leading-7">PROBASHLINK Android app-এ Chats → Settings → App notifications খুলে আপনার ফোনের alert নিয়ন্ত্রণ করুন।</p>
  <ul className="space-y-5 text-sm leading-6">
   <li className="flex gap-3"><MessageCircle className="shrink-0" size={22}/><span><strong className="block text-base">Messages</strong>একই chat-এর নতুন message একসঙ্গে দেখাবে।</span></li>
   <li className="flex gap-3"><ClipboardList className="shrink-0" size={22}/><span><strong className="block text-base">New assigned leads</strong>Alert চাপলে আপনার assigned lead খুলবে।</span></li>
   <li className="flex gap-3"><Bell className="shrink-0" size={22}/><span><strong className="block text-base">Office notices</strong>অনুমোদিত এজেন্সির নতুন নোটিশ আসলে alert পাবেন। নির্দিষ্ট নোটিশ খুললে পড়ার তথ্য সিঙ্ক হবে।</span></li>
   <li className="flex gap-3"><CalendarClock className="shrink-0" size={22}/><span><strong className="block text-base">Follow-up reminders</strong>শুধু তারিখ দেওয়া থাকলে আগের দিন সন্ধ্যা ৬টায়, বাংলাদেশের সময়; সময় দেওয়া থাকলে সেই সময়েই reminder আসবে।</span></li>
   <li className="flex gap-3"><ShieldCheck className="shrink-0" size={22}/><span><strong className="block text-base">Privacy</strong>Message preview ও lock-screen preview আলাদা করে নিয়ন্ত্রণ করুন। Preview ডিফল্টভাবে বন্ধ থাকবে।</span></li>
  </ul>
  <p className="rounded-xl bg-slate-900 p-4 text-sm leading-6">প্রতিটি alert-এর জন্য mute, sound ও vibration আপনার পছন্দ অনুযায়ী বদলাতে পারবেন। ফোনে Android notification permission-ও চালু থাকতে হবে।</p>
  <Link className="mt-auto rounded-xl bg-emerald-700 px-4 py-3 text-center font-medium" href="/login?app=probashlink">Return to your workspace</Link>
 </main>;
}
